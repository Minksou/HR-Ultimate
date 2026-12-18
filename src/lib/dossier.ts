import { PDFDocument, PDFHexString, PDFName, PDFNumber, StandardFonts, rgb, type PDFPage, type PDFRef } from 'pdf-lib';
import { isolate, loadEditable } from './stamp';

/**
 * Dossier du salarié : une page de garde avec un sommaire cliquable, puis
 * chaque pièce, avec des signets (le panneau « Signets » du lecteur PDF).
 */

export interface DossierPiece {
  title: string;
  bytes: Uint8Array;
}

export interface DossierOptions {
  heading: string;
  employee: string;
  info: [string, string][];
  contentsLabel: string;
  pageLabel: string;
  numberPages: boolean;
}

const A4: [number, number] = [595.28, 841.89];

export async function buildDossier(pieces: DossierPiece[], o: DossierOptions) {
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const ok = new Set(font.getCharacterSet());
  const clean = (s: string) => Array.from(s).map((c) => (ok.has(c.codePointAt(0)!) ? c : c === '’' ? "'" : '?')).join('');

  // Une page de sommaire tient environ 28 lignes : on en prévoit assez
  const perPage = 28;
  const tocPages = Math.max(1, Math.ceil(pieces.length / perPage));
  const toc: PDFPage[] = Array.from({ length: tocPages }, () => out.addPage(A4));

  const starts: { page: PDFPage; number: number }[] = [];
  for (const piece of pieces) {
    const src = await loadEditable(piece.bytes);
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
    starts.push({ page: copied[0], number: out.getPageCount() - copied.length + 1 });
  }

  // Page de garde + sommaire
  const ink = rgb(0.16, 0.15, 0.14);
  const muted = rgb(0.43, 0.42, 0.38);
  let tp = 0;
  let y = A4[1] - 80;
  const first = toc[0];
  first.drawText(clean(o.heading), { x: 60, y, size: 22, font: bold, color: ink });
  y -= 34;
  first.drawText(clean(o.employee), { x: 60, y, size: 16, font, color: ink });
  y -= 26;
  for (const [k, v] of o.info) {
    if (!v.trim()) continue;
    first.drawText(clean(`${k} : ${v}`), { x: 60, y, size: 11, font, color: muted });
    y -= 17;
  }
  y -= 20;
  first.drawText(clean(o.contentsLabel), { x: 60, y, size: 13, font: bold, color: ink });
  y -= 10;
  first.drawLine({ start: { x: 60, y }, end: { x: A4[0] - 60, y }, thickness: 0.8, color: muted });
  y -= 24;

  const annots = new Map<PDFPage, PDFRef[]>();
  pieces.forEach((piece, i) => {
    if (y < 70) {
      tp++;
      y = A4[1] - 80;
    }
    const page = toc[tp];
    const label = clean(`${i + 1}. ${piece.title}`).slice(0, 80);
    const num = `${o.pageLabel} ${starts[i].number}`;
    const numW = font.widthOfTextAtSize(num, 11);
    page.drawText(label, { x: 60, y, size: 11, font, color: ink });
    // Points de conduite entre le titre et le numéro de page
    const from = 60 + font.widthOfTextAtSize(label, 11) + 6;
    const to = A4[0] - 60 - numW - 6;
    if (to > from) page.drawText('.'.repeat(Math.floor((to - from) / font.widthOfTextAtSize('.', 11))), { x: from, y, size: 11, font, color: muted });
    page.drawText(num, { x: A4[0] - 60 - numW, y, size: 11, font, color: ink });
    // Lien cliquable vers la première page de la pièce
    const link = out.context.register(
      out.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [56, y - 4, A4[0] - 56, y + 13],
        Border: [0, 0, 0],
        Dest: [starts[i].page.ref, 'Fit'],
      }),
    );
    annots.set(page, [...(annots.get(page) ?? []), link]);
    y -= 21;
  });
  for (const [page, refs] of annots) page.node.set(PDFName.of('Annots'), out.context.obj(refs));

  // Signets : un par pièce
  const outlineRef = out.context.nextRef();
  const itemRefs = pieces.map(() => out.context.nextRef());
  pieces.forEach((piece, i) => {
    const item = out.context.obj({
      Title: PDFHexString.fromText(piece.title.slice(0, 120)),
      Parent: outlineRef,
      Dest: [starts[i].page.ref, 'Fit'],
      ...(i > 0 ? { Prev: itemRefs[i - 1] } : {}),
      ...(i < pieces.length - 1 ? { Next: itemRefs[i + 1] } : {}),
    });
    out.context.assign(itemRefs[i], item);
  });
  if (pieces.length) {
    out.context.assign(outlineRef, out.context.obj({ Type: 'Outlines', First: itemRefs[0], Last: itemRefs[itemRefs.length - 1], Count: PDFNumber.of(pieces.length) }));
    out.catalog.set(PDFName.of('Outlines'), outlineRef);
    out.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  }

  if (o.numberPages) {
    const total = out.getPageCount();
    out.getPages().forEach((p, i) => {
      const t = `${i + 1} / ${total}`;
      const { width } = p.getSize();
      if (p.getRotation().angle % 360 !== 0) return;
      isolate(out, p);
      p.drawText(t, { x: width - 40 - font.widthOfTextAtSize(t, 9), y: 20, size: 9, font, color: muted });
    });
  }
  out.setTitle(o.heading + ' - ' + o.employee);
  return out.save();
}
