/** Export d'un modèle rempli en PDF (A4) ou en Word. */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Template } from './data';
import { display, layout, resolveLines, type Line, type Override, type Values } from './engine';

const BLANK = '______________';

type Piece = { text: string; box?: boolean };

function resolver(t: Template, values: Values, o?: Override) {
  return (ls: Line[]) => resolveLines(ls, (k) => display(k, values, t, o), () => BLANK)
    .map((l) => l.map((r): Piece => ({ text: r.text, box: r.box })));
}

// ───────────────────────── PDF ─────────────────────────

export async function templatePdf(t: Template, values: Values, o?: Override) {
  const doc = await PDFDocument.create();
  const F = {
    reg: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    it: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  const [W, H] = [595.28, 841.89];
  const M = 64;
  const size = 10.5;
  const lead = size * 1.5;
  const ink = rgb(0.1, 0.1, 0.1);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const newPage = () => {
    page = doc.addPage([W, H]);
    y = H - M;
  };
  const safe = (font: PDFFont, s: string) => {
    const ok = new Set(font.getCharacterSet());
    return Array.from(s).map((c) => (ok.has(c.codePointAt(0)!) ? c : c === '\t' ? '    ' : c === '☐' ? '' : '?')).join('');
  };

  /** Écrit une ligne logique, avec retour à la ligne automatique. */
  const write = (pieces: Piece[], x: number, width: number, font: PDFFont, sz = size, indentFirst = 0) => {
    // Découpe en mots en gardant les cases à cocher
    const words: { text: string; box?: boolean; space: boolean }[] = [];
    for (const p of pieces) {
      if (p.box) {
        words.push({ text: '', box: true, space: true });
        continue;
      }
      const parts = safe(font, p.text).split(/(\s+)/);
      for (const w of parts) {
        if (!w) continue;
        if (/^\s+$/.test(w)) {
          if (words.length) words[words.length - 1].space = true;
          // Plusieurs espaces de suite : on les garde (colonnes de signature)
          if (w.length > 1) words.push({ text: w.slice(1), space: false });
        } else words.push({ text: w, space: false });
      }
    }
    const wOf = (w: { text: string; box?: boolean }) => (w.box ? sz * 0.85 : font.widthOfTextAtSize(w.text, sz));
    const space = font.widthOfTextAtSize(' ', sz);
    let lineWords: typeof words = [];
    let lineW = 0;
    let first = true;
    const flush = () => {
      if (y < M) newPage();
      let cx = x + (first ? indentFirst : 0);
      for (const w of lineWords) {
        if (w.box) page.drawRectangle({ x: cx, y: y - 1, width: sz * 0.75, height: sz * 0.75, borderColor: ink, borderWidth: 0.8 });
        else if (w.text.trim()) page.drawText(w.text, { x: cx, y, size: sz, font, color: ink });
        cx += wOf(w) + (w.space ? space : 0);
      }
      y -= sz * 1.5;
      lineWords = [];
      lineW = 0;
      first = false;
    };
    if (!words.length) {
      y -= sz * 1.5;
      return;
    }
    for (const w of words) {
      const need = wOf(w);
      const avail = width - (first ? indentFirst : 0);
      if (lineWords.length && lineW + need > avail) flush();
      lineWords.push(w);
      lineW += need + (w.space ? space : 0);
    }
    if (lineWords.length) flush();
  };

  const L = layout(t, o);
  const R = resolver(t, values, o);
  const full = W - 2 * M;
  const right = 320;

  if (L.kind === 'lettre') {
    R(L.sender!).forEach((l, i) => write(l, M, 240, i === 0 ? F.bold : F.reg));
    y = Math.min(y, H - M - 80) - 6;
    for (const l of R(L.recipient!)) write(l, right, W - M - right, F.reg);
    y -= lead;
    write(R([L.dateLine!])[0], right, W - M - right, F.reg);
    y -= lead;
    if (L.mention) write([{ text: L.mention }], M, full, F.it, 9.5);
    if (L.subject) {
      y -= 4;
      write([{ text: 'Objet : ' }, ...R([L.subject])[0]], M, full, F.bold);
    }
    y -= lead * 0.8;
  } else if (L.subject) {
    if (L.kind === 'document') {
      const title = R([L.subject])[0].map((p) => p.text).join('');
      const tw = F.bold.widthOfTextAtSize(safe(F.bold, title), 15);
      if (tw <= full) {
        page.drawText(safe(F.bold, title), { x: (W - tw) / 2, y, size: 15, font: F.bold, color: ink });
        y -= 15 * 2;
      } else write([{ text: title }], M, full, F.bold, 15);
    } else write([{ text: 'Objet : ' }, ...R([L.subject])[0]], M, full, F.bold);
    y -= lead * 0.6;
  }

  for (const b of L.blocks) {
    const lines = R(b.lines);
    if (b.type === 'h') {
      y -= lead * 0.4;
      if (y < M + 3 * lead) newPage();
      for (const l of lines) write(l, M, full, F.bold, 12);
      y -= 2;
    } else if (b.type === 'li') {
      if (y < M) newPage();
      page.drawText('•', { x: M + 4, y, size, font: F.reg, color: ink });
      for (const l of lines) write(l, M + 16, full - 16, F.reg);
    } else {
      for (const l of lines) write(l, M, full, F.reg);
      y -= lead * 0.5;
    }
  }

  if (L.signature) {
    y -= lead;
    if (y < M + 3 * lead) newPage();
    const x = L.kind === 'lettre' ? right : M;
    for (const l of R(L.signature)) write(l, x, W - M - x, F.reg);
  }
  return doc.save();
}

// ───────────────────────── Word ─────────────────────────

export async function templateDocx(t: Template, values: Values, o?: Override) {
  const { Document, Packer, Paragraph, TextRun, AlignmentType } = await import('docx');
  const L = layout(t, o);
  const R = resolver(t, values, o);
  const FONT = 'Calibri';
  const runs = (pieces: Piece[], opts: { bold?: boolean; italics?: boolean; size?: number } = {}) =>
    pieces.map((p) => (p.box
      ? new TextRun({ text: '☐ ', font: 'Segoe UI Symbol', size: opts.size ?? 22 })
      : new TextRun({ text: p.text, font: FONT, size: opts.size ?? 22, bold: opts.bold, italics: opts.italics })));
  const para = (pieces: Piece[], opts: { bold?: boolean; italics?: boolean; size?: number; indent?: number; after?: number; bullet?: boolean; center?: boolean } = {}) =>
    new Paragraph({
      children: runs(pieces, opts),
      indent: opts.indent ? { left: opts.indent } : undefined,
      spacing: { after: opts.after ?? 0, line: 276 },
      bullet: opts.bullet ? { level: 0 } : undefined,
      alignment: opts.center ? AlignmentType.CENTER : undefined,
    });
  const IND = 5100; // ≈ 9 cm : bloc destinataire et signature
  const out: InstanceType<typeof Paragraph>[] = [];

  if (L.kind === 'lettre') {
    R(L.sender!).forEach((l, i) => out.push(para(l, { bold: i === 0 })));
    out.push(para([], { after: 400 }));
    for (const l of R(L.recipient!)) out.push(para(l, { indent: IND }));
    out.push(para([], { after: 200 }));
    out.push(para(R([L.dateLine!])[0], { indent: IND, after: 400 }));
    if (L.mention) out.push(para([{ text: L.mention }], { italics: true, size: 19, after: 120 }));
    if (L.subject) out.push(para([{ text: 'Objet : ' }, ...R([L.subject])[0]], { bold: true, after: 300 }));
  } else if (L.subject) {
    out.push(L.kind === 'document'
      ? para(R([L.subject])[0], { bold: true, size: 30, center: true, after: 360 })
      : para([{ text: 'Objet : ' }, ...R([L.subject])[0]], { bold: true, after: 240 }));
  }

  for (const b of L.blocks) {
    const lines = R(b.lines);
    if (b.type === 'h') lines.forEach((l) => out.push(para(l, { bold: true, size: 24, after: 80 })));
    else if (b.type === 'li') lines.forEach((l, i) => out.push(para(l, { bullet: i === 0, indent: i ? 720 : undefined, after: 40 })));
    else lines.forEach((l, i) => out.push(para(l, { after: i === lines.length - 1 ? 200 : 0 })));
  }

  if (L.signature) {
    out.push(para([], { after: 200 }));
    for (const l of R(L.signature)) out.push(para(l, { indent: L.kind === 'lettre' ? IND : undefined }));
  }

  const docx = new Document({
    creator: 'HR Ultimate',
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: out }],
  });
  return Packer.toBlob(docx);
}
