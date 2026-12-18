import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { fold } from './pdftext';

/**
 * Courriers en série : un modèle (Word ou texte) dont les champs {Nom},
 * {Prénom}… sont remplacés par les colonnes d'un tableau Excel, une ligne
 * par salarié.
 */

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const FIELD = /\{\{?\s*([^{}\n]{1,60}?)\s*\}\}?|«\s*([^»\n]{1,60}?)\s*»/g;

const key = (s: string) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();

export type Row = Record<string, string>;

/** Lignes du tableau → objets { colonne: valeur }, la 1re ligne donnant les noms de colonnes. */
export function toRows(sheet: string[][]): { columns: string[]; rows: Row[] } {
  const columns = (sheet[0] ?? []).map((c, i) => c || `${i + 1}`);
  const rows = sheet.slice(1).map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ''])));
  return { columns, rows };
}

/** Valeur d'un champ du modèle, en ignorant accents, majuscules et espaces. */
export function valueFor(row: Row, field: string): string | undefined {
  const k = key(field);
  for (const [c, v] of Object.entries(row)) if (key(c) === k) return v;
  return undefined;
}

/** Remplace les champs dans un texte ; les champs inconnus sont notés dans `missing`. */
export function fillText(text: string, row: Row, missing?: Set<string>) {
  return text.replace(FIELD, (m, a, b) => {
    const v = valueFor(row, a ?? b);
    if (v === undefined) {
      missing?.add(a ?? b);
      return m;
    }
    return v;
  });
}

/** Champs présents dans un texte. */
export function fieldsIn(text: string) {
  return [...new Set([...text.matchAll(FIELD)].map((m) => (m[1] ?? m[2]).trim()))];
}

const PARTS = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;

/** Texte brut des parties d'un .docx, pour lister les champs du modèle. */
export async function docxFields(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  let all = '';
  for (const name of Object.keys(zip.files).filter((n) => PARTS.test(n))) {
    const doc = new DOMParser().parseFromString(await zip.file(name)!.async('string'), 'application/xml');
    for (const p of Array.from(doc.getElementsByTagNameNS(W, 'p'))) all += Array.from(p.getElementsByTagNameNS(W, 't')).map((t) => t.textContent ?? '').join('') + '\n';
  }
  return fieldsIn(all);
}

/**
 * Remplit un modèle Word. Word coupe souvent un champ en plusieurs morceaux
 * (« {No » + « m} ») : on travaille donc sur le texte de chaque paragraphe
 * entier, puis on répartit le résultat dans les morceaux d'origine pour
 * garder la mise en forme.
 */
export async function fillDocx(template: Uint8Array, row: Row, missing?: Set<string>) {
  const zip = await JSZip.loadAsync(template);
  for (const name of Object.keys(zip.files).filter((n) => PARTS.test(n))) {
    const xml = await zip.file(name)!.async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    let changed = false;
    for (const p of Array.from(doc.getElementsByTagNameNS(W, 'p'))) {
      const nodes = Array.from(p.getElementsByTagNameNS(W, 't'));
      if (!nodes.length) continue;
      const texts = nodes.map((t) => t.textContent ?? '');
      const full = texts.join('');
      const matches = [...full.matchAll(FIELD)];
      if (!matches.length) continue;
      const starts: number[] = [];
      texts.reduce((acc, t, i) => ((starts[i] = acc), acc + t.length), 0);
      const locate = (pos: number, end: boolean) => {
        for (let i = 0; i < texts.length; i++) {
          const s = starts[i];
          const e = s + texts[i].length;
          if (end ? pos > s && pos <= e : pos >= s && pos < e) return { i, off: pos - s };
        }
        return { i: texts.length - 1, off: texts[texts.length - 1].length };
      };
      for (const m of matches.reverse()) {
        const field = (m[1] ?? m[2]).trim();
        const value = valueFor(row, field);
        if (value === undefined) {
          missing?.add(field);
          continue;
        }
        const a = locate(m.index!, false);
        const b = locate(m.index! + m[0].length, true);
        if (a.i === b.i) {
          texts[a.i] = texts[a.i].slice(0, a.off) + value + texts[a.i].slice(b.off);
        } else {
          texts[a.i] = texts[a.i].slice(0, a.off) + value;
          for (let k = a.i + 1; k < b.i; k++) texts[k] = '';
          texts[b.i] = texts[b.i].slice(b.off);
        }
        changed = true;
      }
      nodes.forEach((t, i) => {
        if (t.textContent !== texts[i]) {
          t.textContent = texts[i];
          t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
        }
      });
    }
    if (changed) zip.file(name, new XMLSerializer().serializeToString(doc));
  }
  return zip.generateAsync({ type: 'uint8array' });
}

function wrap(font: PDFFont, text: string, size: number, width: number) {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      const next = line + word;
      if (font.widthOfTextAtSize(next.trimEnd(), size) > width && line.trim()) {
        out.push(line.trimEnd());
        line = word.trimStart();
      } else line = next;
    }
    out.push(line.trimEnd());
  }
  return out;
}

const safe = (font: PDFFont, s: string) => {
  const ok = new Set(font.getCharacterSet());
  return Array.from(s).map((c) => (ok.has(c.codePointAt(0)!) ? c : c === '’' ? "'" : c === '\t' ? '    ' : '?')).join('');
};

/** Écrit une lettre (texte déjà rempli) sur des pages A4 du document. */
export async function addLetter(doc: PDFDocument, text: string, size = 11) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const [W4, H4] = [595.28, 841.89];
  const margin = 70;
  const lead = size * 1.45;
  const lines = wrap(font, text.split('\n').map((l) => safe(font, l)).join('\n'), size, W4 - 2 * margin);
  let page = doc.addPage([W4, H4]);
  let y = H4 - margin;
  for (const l of lines) {
    if (y < margin) {
      page = doc.addPage([W4, H4]);
      y = H4 - margin;
    }
    if (l) page.drawText(l, { x: margin, y, size, font, color: rgb(0.1, 0.1, 0.1) });
    y -= lead;
  }
}

export async function letterPdf(text: string, size = 11) {
  const doc = await PDFDocument.create();
  await addLetter(doc, text, size);
  return doc.save();
}
