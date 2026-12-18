import { PDFDocument, PDFName } from 'pdf-lib';
import { openPdf } from './pdfjs';
import { drawCentered, encodable, isolate, loadEditable, openForStamp, visualSize } from './stamp';
import { tr } from './i18n';

/**
 * Petites opérations sur un PDF : extraire des pages, repérer les pages
 * blanches, en-tête et pied de page, texte brut, formulaire figé, propriétés
 * cachées effacées. Tout se fait sur l'appareil.
 */

/** Nouveau PDF avec seulement les pages demandées (base 1), dans cet ordre. */
export async function extractPages(bytes: Uint8Array, pages: number[]) {
  const src = await loadEditable(bytes);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

/** Nouveau PDF sans les pages indiquées (base 1). */
export async function removePages(bytes: Uint8Array, remove: number[]) {
  const doc = await loadEditable(bytes);
  const keep = doc.getPageIndices().filter((i) => !remove.includes(i + 1)).map((i) => i + 1);
  return extractPages(bytes, keep);
}

/**
 * Part d'encre de chaque page (0 = toute blanche). Une page est jugée blanche
 * quand presque aucun pixel n'est plus foncé que le gris très clair d'un scan.
 */
export async function inkPerPage(bytes: Uint8Array, onProgress?: (d: number, t: number) => void) {
  const doc = await openPdf(bytes);
  const ink: number[] = [];
  const thumbs: string[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 160 / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      // On ignore une marge de 4 % : les bords d'un scan sont souvent grisés
      const mx = Math.floor(canvas.width * 0.04);
      const my = Math.floor(canvas.height * 0.04);
      const data = ctx.getImageData(mx, my, canvas.width - 2 * mx, canvas.height - 2 * my).data;
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum < 200) dark++;
      }
      ink.push(dark / (data.length / 4));
      thumbs.push(canvas.toDataURL('image/jpeg', 0.7));
      page.cleanup();
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return { ink, thumbs };
}

export interface HeaderFooterOptions {
  header: { left: string; center: string; right: string };
  footer: { left: string; center: string; right: string };
  size: number;
  margin: number;
  color: [number, number, number];
  /** Ne rien écrire sur la première page (page de garde). */
  skipFirst: boolean;
}

/** Remplace {page}, {total}, {date} et {fichier} dans un texte d'en-tête. */
export function fillTemplate(text: string, page: number, total: number, fileName: string) {
  const date = new Date().toLocaleDateString(tr('fr-FR', 'en-GB'));
  return text
    .replaceAll('{page}', String(page))
    .replaceAll('{total}', String(total))
    .replaceAll('{date}', date)
    .replaceAll('{fichier}', fileName)
    .replaceAll('{file}', fileName);
}

export async function addHeaderFooter(bytes: Uint8Array, fileName: string, o: HeaderFooterOptions) {
  const { doc, font } = await openForStamp(bytes);
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    if (o.skipFirst && i === 0) return;
    const { w, h } = visualSize(page);
    isolate(doc, page);
    const rows: [typeof o.header, number][] = [
      [o.header, h - o.margin - o.size / 2],
      [o.footer, o.margin + o.size / 2],
    ];
    for (const [row, cy] of rows) {
      (['left', 'center', 'right'] as const).forEach((pos) => {
        const raw = row[pos].trim();
        if (!raw) return;
        const text = encodable(font, fillTemplate(raw, i + 1, pages.length, fileName));
        const width = font.widthOfTextAtSize(text, o.size);
        const cx = pos === 'left' ? o.margin + width / 2 : pos === 'right' ? w - o.margin - width / 2 : w / 2;
        drawCentered(page, font, text, cx, cy, { size: o.size, color: o.color });
      });
    }
  });
  return doc.save();
}

/**
 * Texte du PDF, page par page, en remettant les morceaux dans l'ordre de
 * lecture (de haut en bas, puis de gauche à droite).
 */
export async function pdfToText(bytes: Uint8Array, onProgress?: (d: number, t: number) => void) {
  const doc = await openPdf(bytes);
  const pages: string[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      type Bit = { s: string; x: number; y: number; w: number; h: number };
      const bits: Bit[] = [];
      for (const it of content.items) {
        if (!('str' in it) || !it.str) continue;
        bits.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.transform[3]) || 10 });
      }
      bits.sort((a, b) => b.y - a.y || a.x - b.x);
      const lines: Bit[][] = [];
      for (const b of bits) {
        const line = lines[lines.length - 1];
        if (line && Math.abs(line[0].y - b.y) < Math.max(2, b.h * 0.4)) line.push(b);
        else lines.push([b]);
      }
      let prevY: number | null = null;
      const out: string[] = [];
      for (const line of lines) {
        line.sort((a, b) => a.x - b.x);
        let text = '';
        let end: number | null = null;
        for (const b of line) {
          if (end !== null && b.x - end > b.h * 0.25 && !text.endsWith(' ') && !b.s.startsWith(' ')) text += b.x - end > b.h * 2 ? '\t' : ' ';
          text += b.s;
          end = b.x + b.w;
        }
        // Une ligne vide quand l'écart vertical trahit un nouveau paragraphe
        if (prevY !== null && prevY - line[0].y > line[0].h * 1.9) out.push('');
        out.push(text.replace(/\s+$/, ''));
        prevY = line[0].y;
      }
      pages.push(out.join('\n'));
      page.cleanup();
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return pages;
}

/** Fige les champs d'un formulaire : leur contenu devient du texte normal. */
export async function flattenPdf(bytes: Uint8Array) {
  const doc = await loadEditable(bytes);
  const form = doc.getForm();
  const count = form.getFields().length;
  if (count) {
    form.updateFieldAppearances();
    form.flatten();
  }
  return { bytes: await doc.save(), count };
}

export interface MetaInfo {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  created?: Date;
  modified?: Date;
}

/** Propriétés enregistrées dans le fichier (auteur, logiciel, dates…). */
export async function readMeta(bytes: Uint8Array): Promise<MetaInfo> {
  const doc = await loadEditable(bytes);
  return {
    title: doc.getTitle(),
    author: doc.getAuthor(),
    subject: doc.getSubject(),
    keywords: doc.getKeywords(),
    creator: doc.getCreator(),
    producer: doc.getProducer(),
    created: doc.getCreationDate(),
    modified: doc.getModificationDate(),
  };
}

/** Efface les propriétés et les métadonnées XMP (historique d'édition compris). */
export async function stripMeta(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (doc.isEncrypted) throw new Error(tr('Ce PDF est protégé par un mot de passe.', 'This PDF is password-protected.'));
  const info = doc.context.trailerInfo;
  const infoRef = info.Info;
  if (infoRef) {
    doc.context.delete(infoRef as never);
    info.Info = undefined;
  }
  doc.catalog.delete(PDFName.of('Metadata'));
  doc.catalog.delete(PDFName.of('PieceInfo'));
  for (const page of doc.getPages()) {
    page.node.delete(PDFName.of('Metadata'));
    page.node.delete(PDFName.of('PieceInfo'));
  }
  // pdf-lib remet un « Producer » par défaut : on le vide
  const saved = await doc.save({ updateFieldAppearances: false });
  const again = await PDFDocument.load(saved, { updateMetadata: false });
  again.setProducer('');
  again.setCreator('');
  return again.save({ updateFieldAppearances: false });
}
