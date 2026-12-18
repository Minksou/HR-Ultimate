/**
 * Moteur des modèles : liste des champs, remplissage, mise en page
 * commune à l'aperçu, au PDF, au Word et au copier-coller.
 */
import { FIELDS, formatDate, formatTime, todayIso, type FieldDef } from './fields';
import type { Template } from './data';

export type Values = Record<string, string>;

/** Modifications faites par l'utilisateur sur un modèle. */
export interface Override {
  subject?: string;
  body: string;
  /** Champs ajoutés à la main : clé → libellé. */
  extra?: Record<string, string>;
}

export type Run = { t: string } | { f: string } | { box: true };
export type Line = Run[];
export type Block = { type: 'p' | 'h' | 'li'; lines: Line[] };

export interface Layout {
  kind: Template['kind'];
  subject?: Line;
  sender?: Line[];
  recipient?: Line[];
  dateLine?: Line;
  mention?: string;
  blocks: Block[];
  signature?: Line[];
}

const FIELD_RE = /\{([a-z0-9_]+)\}/g;

const LETTER_HEAD = '{entreprise}\n{adresse_entreprise}';
const LETTER_TO = '{civilite} {prenom} {nom}\n{adresse_salarie}';
const LETTER_DATE = 'À {ville}, le {date_courrier}';
const SIGNATURE = '{signataire}\n{fonction_signataire}';
const MAIL_SIGNATURE = '{signataire}\n{fonction_signataire} – {entreprise}';

export function textOf(t: Template, o?: Override) {
  return { subject: o?.subject ?? t.subject ?? '', body: o?.body ?? t.body };
}

export function fieldDef(key: string, t: Template, o?: Override): FieldDef {
  return t.fields?.[key] ?? FIELDS[key] ?? { label: o?.extra?.[key] ?? humanize(key) };
}

function humanize(key: string) {
  const s = key.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Tous les champs du modèle, dans l'ordre où ils apparaissent. */
export function fieldsOf(t: Template, o?: Override) {
  const { subject, body } = textOf(t, o);
  const parts = t.kind === 'lettre'
    ? [LETTER_TO, subject, body, LETTER_HEAD, LETTER_DATE, SIGNATURE]
    : t.kind === 'mail'
      ? [subject, body, MAIL_SIGNATURE]
      : [subject, body];
  const keys: string[] = [];
  for (const p of parts) for (const m of p.matchAll(FIELD_RE)) if (!keys.includes(m[1])) keys.push(m[1]);
  return keys;
}

/** Valeur affichée d'un champ (dates en toutes lettres), ou undefined si vide. */
export function display(key: string, values: Values, t: Template, o?: Override): string | undefined {
  let v = values[key];
  if (key === 'date_courrier' && !v) v = todayIso();
  if (!v || !v.trim()) return undefined;
  const type = fieldDef(key, t, o).type;
  if (type === 'date') return formatDate(v);
  if (type === 'day') return formatDate(v, true);
  if (type === 'time') return formatTime(v);
  return v.trim();
}

/** Découpe un texte en lignes de morceaux : texte, champ, case à cocher. */
function toLines(text: string): Line[] {
  const lines: Line[] = [];
  for (const raw of text.split('\n')) {
    const line: Line = [];
    let last = 0;
    const re = /\{([a-z0-9_]+)\}|\[ \]/g;
    for (const m of raw.matchAll(re)) {
      if (m.index! > last) line.push({ t: raw.slice(last, m.index) });
      line.push(m[1] ? { f: m[1] } : { box: true });
      last = m.index! + m[0].length;
    }
    if (last < raw.length) line.push({ t: raw.slice(last) });
    lines.push(line);
  }
  return lines;
}

function toBlocks(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', lines: toLines(para.join('\n')) });
    para = [];
  };
  for (const l of body.replace(/\r/g, '').split('\n')) {
    if (!l.trim()) flush();
    else if (l.startsWith('## ')) {
      flush();
      blocks.push({ type: 'h', lines: toLines(l.slice(3)) });
    } else if (l.startsWith('- ')) {
      flush();
      blocks.push({ type: 'li', lines: toLines(l.slice(2)) });
    } else para.push(l);
  }
  flush();
  return blocks;
}

export function layout(t: Template, o?: Override): Layout {
  const { subject, body } = textOf(t, o);
  const L: Layout = { kind: t.kind, blocks: toBlocks(body) };
  if (subject) L.subject = toLines(subject)[0];
  if (t.kind === 'lettre') {
    L.sender = toLines(LETTER_HEAD);
    L.recipient = toLines(LETTER_TO);
    L.dateLine = toLines(LETTER_DATE)[0];
    if (t.recommande) L.mention = 'Lettre recommandée avec accusé de réception ou remise en main propre contre décharge';
    L.signature = toLines(SIGNATURE);
  } else if (t.kind === 'mail') {
    L.signature = toLines(MAIL_SIGNATURE);
  }
  return L;
}

/**
 * Remplace les champs par leur valeur. Une valeur sur plusieurs lignes
 * (adresse…) découpe la ligne. `missing` dit quoi écrire pour un champ vide.
 */
export function resolveLines(lines: Line[], get: (key: string) => string | undefined, missing: (key: string) => string) {
  const out: { text: string; box?: boolean; field?: string; empty?: boolean }[][] = [];
  for (const line of lines) {
    let cur: { text: string; box?: boolean; field?: string; empty?: boolean }[] = [];
    for (const r of line) {
      if ('t' in r) cur.push({ text: r.t });
      else if ('box' in r) cur.push({ text: '', box: true });
      else {
        const v = get(r.f);
        if (v === undefined) cur.push({ text: missing(r.f), field: r.f, empty: true });
        else {
          const parts = v.split('\n');
          parts.forEach((p, i) => {
            if (i > 0) {
              out.push(cur);
              cur = [];
            }
            cur.push({ text: p, field: r.f });
          });
        }
      }
    }
    out.push(cur);
  }
  // Lignes devenues vides (adresse non remplie…) : on les retire dans les en-têtes
  return out;
}

/** Texte brut, pour copier-coller dans une messagerie. */
export function plainText(t: Template, values: Values, o?: Override) {
  const L = layout(t, o);
  const get = (k: string) => display(k, values, t, o);
  const miss = (k: string) => `[${fieldDef(k, t, o).label}]`;
  const lines = (ls: Line[]) => resolveLines(ls, get, miss).map((l) => l.map((r) => (r.box ? '☐' : r.text)).join(''));
  const parts: string[] = [];
  if (L.sender) parts.push(lines(L.sender).join('\n'));
  if (L.recipient) parts.push(lines(L.recipient).join('\n'));
  if (L.dateLine) parts.push(lines([L.dateLine]).join(''));
  if (L.mention) parts.push(L.mention);
  if (L.subject && t.kind === 'lettre') parts.push(`Objet : ${lines([L.subject]).join('')}`);
  if (L.subject && t.kind === 'document') parts.push(lines([L.subject]).join('').toUpperCase());
  for (const b of L.blocks) {
    const txt = lines(b.lines).join('\n');
    parts.push(b.type === 'li' ? `- ${txt}` : txt);
  }
  if (L.signature) parts.push(lines(L.signature).join('\n'));
  // Les puces consécutives restent groupées
  return parts.join('\n\n').replace(/\n\n- /g, '\n- ').replace(/^- /, '- ');
}

export function subjectText(t: Template, values: Values, o?: Override) {
  const L = layout(t, o);
  if (!L.subject) return '';
  return resolveLines([L.subject], (k) => display(k, values, t, o), (k) => `[${fieldDef(k, t, o).label}]`)[0].map((r) => r.text).join('');
}

/** Texte éditable : {cle} devient [Libellé]. */
export function toEditable(text: string, t: Template, o?: Override) {
  return text.replace(FIELD_RE, (_, k: string) => `[${fieldDef(k, t, o).label}]`);
}

/** Retour du texte éditable vers {cle}. Un [Libellé] inconnu crée un nouveau champ. */
export function fromEditable(text: string, t: Template, o?: Override) {
  const byLabel = new Map<string, string>();
  const known = new Set([...Object.keys(FIELDS), ...Object.keys(t.fields ?? {}), ...Object.keys(o?.extra ?? {}), ...fieldsOf(t, o)]);
  for (const k of known) byLabel.set(fold(fieldDef(k, t, o).label), k);
  const extra: Record<string, string> = { ...(o?.extra ?? {}) };
  const out = text.replace(/\[([^[\]\n]*[^\s[\]][^[\]\n]*)\]/g, (_, label: string) => {
    const k = byLabel.get(fold(label));
    if (k) return `{${k}}`;
    let key = 'perso_' + fold(label).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
    if (key === 'perso_') key = 'perso_champ';
    extra[key] = label.trim();
    byLabel.set(fold(label), key);
    return `{${key}}`;
  });
  return { text: out, extra };
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// ───────── Mémoire locale (rien ne quitte l'appareil) ─────────

const K_COMPANY = 'hr-tpl-company';
const K_VALUES = 'hr-tpl-values';
const K_EDIT = 'hr-tpl-edit:';

function read<T>(store: Storage, key: string, fallback: T): T {
  try {
    const v = store.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Valeurs mémorisées : « Mon entreprise » durablement, le reste pour la session. */
export function loadValues(): Values {
  return { ...read<Values>(sessionStorage, K_VALUES, {}), ...read<Values>(localStorage, K_COMPANY, {}) };
}

export function saveValues(values: Values) {
  const company: Values = {};
  const other: Values = {};
  for (const [k, v] of Object.entries(values)) (FIELDS[k]?.company ? company : other)[k] = v;
  try {
    localStorage.setItem(K_COMPANY, JSON.stringify(company));
    sessionStorage.setItem(K_VALUES, JSON.stringify(other));
  } catch { /* stockage indisponible : tant pis */ }
}

export function loadOverride(id: string): Override | undefined {
  return read<Override | undefined>(localStorage, K_EDIT + id, undefined);
}

export function saveOverride(id: string, o: Override | undefined) {
  try {
    if (o) localStorage.setItem(K_EDIT + id, JSON.stringify(o));
    else localStorage.removeItem(K_EDIT + id);
  } catch { /* idem */ }
}
