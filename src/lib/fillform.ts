import { PDFCheckBox, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFRef, PDFTextField, StandardFonts, rgb, type PDFDocument } from 'pdf-lib';
import { encodable, isolate, loadEditable } from './stamp';

/**
 * Remplir un formulaire PDF : les champs existants (Cerfa, formulaires de
 * mutuelle…) et, pour un PDF sans champs, du texte posé où l'on clique.
 */

export type FieldKind = 'text' | 'check' | 'select' | 'radio';

export interface FormField {
  name: string;
  kind: FieldKind;
  value: string | boolean;
  options: string[];
  multiline: boolean;
  /** Emplacements (page base 0, rectangle en fractions de la page, origine en haut à gauche). */
  spots: { page: number; x: number; y: number; w: number; h: number }[];
}

export interface FreeText {
  page: number;
  /** Position en fractions de la page, origine en haut à gauche. */
  x: number;
  y: number;
  text: string;
  size: number;
}

function widgetPages(doc: PDFDocument) {
  const map = new Map<string, number>();
  doc.getPages().forEach((p, i) => {
    const annots = p.node.Annots();
    if (!annots) return;
    for (let k = 0; k < annots.size(); k++) {
      const r = annots.get(k);
      if (r instanceof PDFRef) map.set(r.toString(), i);
    }
  });
  return map;
}

export async function readForm(bytes: Uint8Array): Promise<FormField[]> {
  const doc = await loadEditable(bytes);
  const pages = doc.getPages();
  const where = widgetPages(doc);
  const out: FormField[] = [];
  for (const f of doc.getForm().getFields()) {
    let kind: FieldKind | null = null;
    let value: string | boolean = '';
    let options: string[] = [];
    let multiline = false;
    if (f instanceof PDFTextField) {
      kind = 'text';
      value = f.getText() ?? '';
      multiline = f.isMultiline();
    } else if (f instanceof PDFCheckBox) {
      kind = 'check';
      value = f.isChecked();
    } else if (f instanceof PDFDropdown || f instanceof PDFOptionList) {
      kind = 'select';
      options = f.getOptions();
      value = f.getSelected()[0] ?? '';
    } else if (f instanceof PDFRadioGroup) {
      kind = 'radio';
      options = f.getOptions();
      value = f.getSelected() ?? '';
    }
    if (!kind || f.isReadOnly()) continue;
    const spots: FormField['spots'] = [];
    for (const w of f.acroField.getWidgets()) {
      const ref = doc.context.getObjectRef(w.dict);
      let page = ref ? where.get(ref.toString()) : undefined;
      const pRef = w.P();
      if (page === undefined && pRef) page = pages.findIndex((p) => p.ref === pRef);
      if (page === undefined || page < 0) continue;
      const box = pages[page].getMediaBox();
      const r = w.getRectangle();
      spots.push({ page, x: (r.x - box.x) / box.width, y: (box.y + box.height - r.y - r.height) / box.height, w: r.width / box.width, h: r.height / box.height });
    }
    out.push({ name: f.getName(), kind, value, options, multiline, spots });
  }
  return out;
}

export async function fillForm(bytes: Uint8Array, values: Map<string, string | boolean>, texts: FreeText[], flatten: boolean) {
  const doc = await loadEditable(bytes);
  const form = doc.getForm();
  for (const [name, v] of values) {
    const f = form.getFieldMaybe(name);
    if (!f) continue;
    try {
      if (f instanceof PDFTextField) f.setText(String(v));
      else if (f instanceof PDFCheckBox) (v ? f.check() : f.uncheck());
      else if ((f instanceof PDFDropdown || f instanceof PDFOptionList) && v) f.select(String(v));
      else if (f instanceof PDFRadioGroup && v) f.select(String(v));
    } catch {
      /* valeur refusée par le champ (longueur maximale…) : on la laisse */
    }
  }
  if (texts.length) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const touched = new Set<number>();
    for (const t of texts) {
      const page = pages[t.page];
      if (!page || !t.text.trim()) continue;
      if (!touched.has(t.page)) {
        isolate(doc, page);
        touched.add(t.page);
      }
      const box = page.getMediaBox();
      const lines = encodable(font, t.text).split('\n');
      lines.forEach((line, k) => {
        page.drawText(line, { x: box.x + t.x * box.width, y: box.y + box.height - t.y * box.height - t.size * (0.85 + k * 1.2), size: t.size, font, color: rgb(0.05, 0.05, 0.2) });
      });
    }
  }
  if (flatten && form.getFields().length) {
    form.updateFieldAppearances();
    form.flatten();
  } else if (form.getFields().length) {
    // Les lecteurs affichent la valeur saisie même sans recalcul
    form.acroForm.dict.set(PDFName.of('NeedAppearances'), doc.context.obj(true));
  }
  return doc.save();
}
