import { openPdf, pdfjs, type PdfDoc } from './pdfjs';
import { PATTERNS, findInBoxes, pageText, type TextBox } from './pdftext';
import type { Area } from './redact';

/**
 * Anonymisation de CV : repère sur chaque page le nom du candidat, ses
 * coordonnées, son âge, sa photo… et renvoie les zones à noircir. Le
 * noircissement lui-même est fait par `redactPdf` (pages redessinées en
 * image, rien ne reste sous les rectangles).
 */

export type Kind = 'name' | 'email' | 'phone' | 'address' | 'age' | 'link' | 'photo' | 'civil' | 'custom';

export interface Hit extends Area {
  kind: Kind;
  text: string;
}

export interface CvAnalysis {
  pages: number;
  /** Nom repéré (modifiable par l'utilisateur). */
  name: string;
  hits: Map<number, Hit[]>;
}

export interface AnonymizeOptions {
  name: boolean;
  contact: boolean;
  address: boolean;
  age: boolean;
  photo: boolean;
  links: boolean;
  /** Termes ajoutés à la main (ancien employeur, école…). */
  extra: string[];
}

const STREET = /\b\d{1,4}\s?(bis|ter)?,?\s+(rue|avenue|av\.?|bd|boulevard|chemin|allée|allee|impasse|place|route|quai|cours|square|résidence|residence|lotissement|lieu-dit|chaussée|chaussee)\b.*$/i;
const POSTCODE_CITY = /\b(?:F-)?\d{5}\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' -]{1,40}/;
const AGE = /\b\d{2}\s?ans\b/i;
const BIRTH = /\b(née?|n[ée]e?\(e\))\s+le\s+.+$/i;
const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-](19|20)\d{2}\b/;
const CIVIL_LABEL = /^(date de naissance|né\(e\)|née? le|âge|age|nationalit[ée]|situation familiale|[ée]tat civil|sexe|lieu de naissance)\b/i;
const CIVIL_WORDS = /\b(mari[ée]e?|c[ée]libataire|pacs[ée]e?|divorc[ée]e?|\d+\s+enfants?)\b/i;
const LINK = /\b(?:https?:\/\/|www\.)\S+|\blinkedin\.com\/\S+|\bgithub\.com\/\S+/gi;
const NOT_A_NAME = /curriculum|vitae|\bcv\b|profil|exp[ée]rience|formation|comp[ée]tences|contact|resume|candidat|poste|d[ée]veloppeu|ing[ée]nieu|assistant|charg[ée]|responsable|manager|directeur|stage|alternance/i;

/** Lignes de texte : morceaux regroupés par hauteur. */
function lines(boxes: TextBox[]) {
  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: TextBox[][] = [];
  for (const b of sorted) {
    const l = out.find((x) => Math.abs(x[0].y - b.y) < Math.max(2, b.h * 0.35));
    if (l) l.push(b);
    else out.push([b]);
  }
  return out.map((l) => l.sort((a, b) => a.x - b.x));
}

const box = (l: TextBox[]): Area => {
  const x = Math.min(...l.map((b) => b.x));
  const y = Math.min(...l.map((b) => b.y));
  return { x: x - 2, y: y - 1, w: Math.max(...l.map((b) => b.x + b.w)) - x + 4, h: Math.max(...l.map((b) => b.y + b.h)) - y + 2 };
};

/**
 * Devine le nom du candidat : sur la 1re page, dans le haut, le texte écrit
 * le plus gros qui ressemble à un nom (2 à 4 mots, sans chiffres).
 */
function guessName(boxes: TextBox[], height: number) {
  const candidates = lines(boxes)
    .map((l) => ({ text: l.map((b) => b.str).join(' ').replace(/\s+/g, ' ').trim(), h: Math.max(...l.map((b) => b.h)), y: l[0].y }))
    .filter((c) => c.y < height * 0.45)
    .filter((c) => /^[A-Za-zÀ-ÿ' .-]+$/.test(c.text) && !NOT_A_NAME.test(c.text))
    .filter((c) => { const w = c.text.split(/\s+/).filter((x) => x.length > 1); return w.length >= 2 && w.length <= 4; })
    .sort((a, b) => b.h - a.h || a.y - b.y);
  return candidates[0]?.text ?? '';
}

/** Zones des images dessinées sur la page (photos), en points depuis le haut. */
async function imageAreas(doc: PdfDoc, n: number): Promise<Area[]> {
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale: 1 });
  const ops = await page.getOperatorList();
  const OPS = pdfjs.OPS;
  const out: Area[] = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const mul = (m: number[], n2: number[]) => [
    m[0] * n2[0] + m[2] * n2[1], m[1] * n2[0] + m[3] * n2[1],
    m[0] * n2[2] + m[2] * n2[3], m[1] * n2[2] + m[3] * n2[3],
    m[0] * n2[4] + m[2] * n2[5] + m[4], m[1] * n2[4] + m[3] * n2[5] + m[5],
  ];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i] as unknown[];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = mul(ctm, args as number[]);
    else if (fn === OPS.paintFormXObjectBegin && Array.isArray(args?.[0])) { stack.push(ctm); ctm = mul(ctm, args[0] as number[]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageXObjectRepeat) {
      const m = mul(vp.transform, ctm);
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const a = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      // Une image qui couvre presque toute la page est un fond (ou un scan) : on ne la masque pas
      if (a.w * a.h > vp.width * vp.height * 0.4 || a.w < 20 || a.h < 20) continue;
      out.push({ x: a.x - 1, y: a.y - 1, w: a.w + 2, h: a.h + 2 });
    }
  }
  page.cleanup();
  return out;
}

export async function analyzeCv(bytes: Uint8Array, o: AnonymizeOptions, forcedName?: string): Promise<CvAnalysis> {
  const doc = await openPdf(bytes);
  const hits = new Map<number, Hit[]>();
  let name = forcedName ?? '';
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const { boxes, height } = await pageText(doc, n);
      if (n === 1 && forcedName === undefined) name = guessName(boxes, height);
      const list: Hit[] = [];
      const add = (kind: Kind, a: Area, text: string) => list.push({ kind, text, ...a });
      const find = (kind: Kind, q: string | RegExp) => findInBoxes(boxes, q).forEach((b) => add(kind, b, b.str));

      if (o.name && name) {
        find('name', name);
        // Chaque partie du nom, partout (« Mme DUPONT », signature, en-tête…)
        for (const part of name.split(/[\s-]+/).filter((p) => p.length >= 3)) {
          const esc = part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          find('name', new RegExp(`(?<!\\p{L})${esc}(?!\\p{L})`, 'giu'));
        }
      }
      if (o.contact) {
        find('email', PATTERNS.email);
        find('phone', PATTERNS.phone);
        find('phone', /(?:\+\d{2,3}[\s.]?)?\(?0?\d\)?(?:[\s.-]?\d{2}){4}\b/g);
      }
      if (o.links) find('link', LINK);
      for (const l of lines(boxes)) {
        const text = l.map((b) => b.str).join(' ').replace(/\s+/g, ' ').trim();
        if (o.address && (STREET.test(text) || POSTCODE_CITY.test(text))) add('address', box(l), text);
        if (o.age) {
          if (CIVIL_LABEL.test(text) || BIRTH.test(text) || (DATE.test(text) && /naiss|n[ée]e?\b/i.test(text))) add('civil', box(l), text);
          else if (AGE.test(text) && text.length < 40) add('age', box(l), text);
          else if (CIVIL_WORDS.test(text) && text.length < 60) add('civil', box(l), text);
        }
      }
      for (const t of o.extra) if (t.trim()) find('custom', t.trim());
      if (o.photo) (await imageAreas(doc, n)).forEach((a) => add('photo', a, ''));
      if (list.length) hits.set(n, list);
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return { pages: hits.size ? Math.max(...hits.keys()) : 0, name, hits };
}

/** Compte des éléments masqués par type, pour le récapitulatif. */
export function countKinds(a: CvAnalysis) {
  const c: Partial<Record<Kind, number>> = {};
  for (const list of a.hits.values()) for (const h of list) c[h.kind] = (c[h.kind] ?? 0) + 1;
  return c;
}
