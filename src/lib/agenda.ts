/**
 * Agenda et échéances RH.
 * - Salariés suivis et rendez-vous RH : gardés sur cet ordinateur (localStorage).
 * - Agenda Google / Outlook : lu en direct par l'application de bureau, rien n'est stocké.
 */
import { isDesktopApp } from './files';

/* ───────────── Types ───────────── */

export interface Employee {
  id: string;
  prenom: string;
  nom: string;
  poste?: string;
  /** Date d'entrée (AAAA-MM-JJ). */
  entree: string;
  contrat: 'CDI' | 'CDD';
  finCdd?: string;
  /** Durée de la période d'essai, en mois (0 = pas de période d'essai). */
  essaiMois: number;
  /** Durée du renouvellement accepté, en mois (0 = pas renouvelée). */
  essaiRenouvMois?: number;
  dernierEntretienPro?: string;
  derniereVisite?: string;
  /** Périodicité des visites médicales, en années. */
  visiteAns?: number;
}

export interface RhEvent {
  id: string;
  title: string;
  date: string;
  time?: string;
  note?: string;
}

export type Source = 'google' | 'outlook' | 'echeance' | 'rh';

export interface CalItem {
  id: string;
  source: Source;
  title: string;
  /** Début local. */
  start: Date;
  end?: Date;
  allDay: boolean;
  location?: string;
  detail?: string;
  /** Modèles proposés (chemins #/modeles/...). */
  templates?: { label: string; path: string }[];
  employeeId?: string;
  urgent?: boolean;
  meetLink?: string;
  attendees?: string[];
}

/* ───────────── Dates ───────────── */

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function parseIso(s?: string): Date | null {
  const m = s && /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

export function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Ajoute des mois « de date à date » (31 janvier + 1 mois = 28/29 février). */
export function addMonths(d: Date, n: number) {
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(d.getDate(), last));
  return r;
}

export const today = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const longDate = (d: Date) => `${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const monthTitle = (d: Date) => `${MONTHS[d.getMonth()].charAt(0).toUpperCase()}${MONTHS[d.getMonth()].slice(1)} ${d.getFullYear()}`;

/* ───────────── Stockage local ───────────── */

const K_EMP = 'hr-agenda-employees';
const K_EVT = 'hr-agenda-events';

function read<T>(k: string, f: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : f;
  } catch {
    return f;
  }
}
function write(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    window.dispatchEvent(new CustomEvent('agenda-data'));
  } catch { /* stockage indisponible */ }
}

export const loadEmployees = () => read<Employee[]>(K_EMP, []);
export const saveEmployees = (l: Employee[]) => write(K_EMP, l);
export const loadRhEvents = () => read<RhEvent[]>(K_EVT, []);
export const saveRhEvents = (l: RhEvent[]) => write(K_EVT, l);
export const newId = () => Math.random().toString(36).slice(2, 10);

/* ───────────── Échéances RH ───────────── */

const T = {
  renouvEssai: { label: 'Renouvellement de la période d’essai', path: 'modeles/contrat/renouvellement-essai' },
  finEssai: { label: 'Fin de période d’essai (employeur)', path: 'modeles/contrat/fin-essai-employeur' },
  essaiOk: { label: 'Période d’essai réussie', path: 'modeles/contrat/confirmation-essai' },
  cdd: { label: 'Renouvellement de CDD', path: 'modeles/contrat/renouvellement-cdd' },
  depart: { label: 'Checklist de départ', path: 'modeles/depart/checklist-depart' },
  certif: { label: 'Certificat de travail', path: 'modeles/depart/certificat-travail' },
  entretienPro: { label: 'Convocation à l’entretien professionnel', path: 'modeles/suivi/convocation-entretien-pro' },
  tramePro: { label: 'Trame de l’entretien professionnel', path: 'modeles/suivi/trame-entretien-pro' },
  visite: { label: 'Convocation à la visite médicale', path: 'modeles/suivi/convocation-visite-medicale' },
};

/** Délai de prévenance de l'employeur selon le temps de présence (Code du travail, L. 1221-25). */
function prevenance(presenceDays: number): { label: string; days: number } {
  if (presenceDays > 92) return { label: '1 mois', days: 30 };
  if (presenceDays > 31) return { label: '2 semaines', days: 14 };
  if (presenceDays >= 8) return { label: '48 heures', days: 2 };
  return { label: '24 heures', days: 1 };
}

/** Toutes les échéances d'un salarié (passées récentes et à venir). */
export function deadlinesFor(e: Employee): CalItem[] {
  const out: CalItem[] = [];
  const entry = parseIso(e.entree);
  if (!entry) return out;
  const who = `${e.prenom} ${e.nom}`.trim();
  const add = (id: string, date: Date, title: string, detail: string, templates: { label: string; path: string }[]) =>
    out.push({ id: `${e.id}-${id}`, source: 'echeance', title: `${title} – ${who}`, start: date, allDay: true, detail, templates, employeeId: e.id });

  // Période d'essai
  if (e.essaiMois > 0) {
    const totalMois = e.essaiMois + (e.essaiRenouvMois ?? 0);
    const fin = addDays(addMonths(entry, totalMois), -1);
    const presence = daysBetween(entry, fin) + 1;
    const pv = prevenance(presence);
    const decide = addDays(fin, -pv.days);
    add('essai-decision', decide, 'Décider de la suite de la période d’essai',
      `La période d’essai se termine le ${longDate(fin)}. Pour y mettre fin en respectant le délai de prévenance (${pv.label}), prévenez le salarié au plus tard à cette date.`,
      e.essaiRenouvMois ? [T.finEssai] : [T.renouvEssai, T.finEssai]);
    add('essai-fin', fin, 'Fin de la période d’essai',
      e.essaiRenouvMois ? 'Fin de la période d’essai renouvelée.' : 'Un renouvellement doit être proposé et signé avant cette date, s’il est prévu par l’accord de branche et le contrat.',
      [T.essaiOk]);
  }

  // CDD
  if (e.contrat === 'CDD' && e.finCdd) {
    const fin = parseIso(e.finCdd);
    if (fin) {
      add('cdd-anticiper', addDays(fin, -15), 'Préparer la fin du CDD',
        `Le CDD se termine le ${longDate(fin)}. Un renouvellement doit être signé avant cette date.`, [T.cdd]);
      add('cdd-fin', fin, 'Fin du CDD', 'Dernier jour du contrat : documents de fin de contrat à remettre.', [T.certif, T.depart]);
    }
  }

  // Entretien professionnel : tous les 2 ans, état des lieux tous les 6 ans
  const lastPro = parseIso(e.dernierEntretienPro) ?? entry;
  add('entretien-pro', addMonths(lastPro, 24), 'Entretien professionnel',
    'L’entretien professionnel a lieu tous les 2 ans (perspectives d’évolution, formation).', [T.entretienPro, T.tramePro]);
  const now = today();
  for (let k = 1; k <= 8; k++) {
    const d = addMonths(entry, 72 * k);
    if (d >= addMonths(now, -12)) {
      add(`bilan-${k}`, d, 'État des lieux à 6 ans (entretien professionnel)',
        'Tous les 6 ans, l’entretien professionnel fait un état des lieux récapitulatif du parcours du salarié.', [T.tramePro]);
      break;
    }
  }

  // Médecine du travail
  const visite = parseIso(e.derniereVisite);
  if (!visite) {
    add('vip', addMonths(entry, 3), 'Visite d’information et de prévention',
      'À organiser dans les 3 mois suivant la prise de poste (cas général).', [T.visite]);
  } else {
    add('visite', addMonths(visite, 12 * (e.visiteAns ?? 5)), 'Visite médicale périodique',
      `Visite de suivi tous les ${e.visiteAns ?? 5} ans (selon le suivi applicable au poste).`, [T.visite]);
  }

  // Les échéances proches ou dépassées sont mises en avant
  for (const it of out) {
    const d = daysBetween(now, it.start);
    it.urgent = d <= 14 && d >= -30;
  }
  return out;
}

export const allDeadlines = (list: Employee[]) => list.flatMap(deadlinesFor).sort((a, b) => a.start.getTime() - b.start.getTime());

export function rhItems(list: RhEvent[]): CalItem[] {
  return list.flatMap((r) => {
    const d = parseIso(r.date);
    if (!d) return [];
    let start = d;
    if (r.time) {
      const [h, m] = r.time.split(':').map(Number);
      start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
    }
    return [{ id: `rh-${r.id}`, source: 'rh' as const, title: r.title, start, allDay: !r.time, detail: r.note }];
  });
}

/* ───────────── Fichier .ics (« Ajouter à mon agenda ») ───────────── */

function icsEscape(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

const icsDate = (d: Date) => iso(d).replace(/-/g, '');
const icsDateTime = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function toIcs(items: CalItem[]) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HR Ultimate//Agenda RH//FR', 'CALSCALE:GREGORIAN'];
  const stamp = icsDateTime(new Date());
  for (const it of items) {
    lines.push('BEGIN:VEVENT', `UID:${it.id}@hr-ultimate`, `DTSTAMP:${stamp}`);
    if (it.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${icsDate(it.start)}`, `DTEND;VALUE=DATE:${icsDate(addDays(it.start, 1))}`);
    } else {
      lines.push(`DTSTART:${icsDateTime(it.start)}`, `DTEND:${icsDateTime(it.end ?? new Date(it.start.getTime() + 3600000))}`);
    }
    lines.push(`SUMMARY:${icsEscape(it.title)}`);
    if (it.detail) lines.push(`DESCRIPTION:${icsEscape(it.detail)}`);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(it.title)}`, 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/* ───────────── Agenda connecté (application de bureau) ───────────── */

export interface ProviderStatus {
  provider: 'google' | 'outlook';
  available: boolean;
  connected: boolean;
  account?: string | null;
}

interface RawEvent { id: string; provider: 'google' | 'outlook'; title: string; start: string; end: string; all_day: boolean; location?: string | null; description?: string | null; meet_link?: string | null; attendees?: string[] }

async function invoke<T>(cmd: string, args?: Record<string, unknown>) {
  const { invoke: inv } = await import('@tauri-apps/api/core');
  return inv<T>(cmd, args);
}

export const canConnect = () => isDesktopApp();

export async function providerStatus(): Promise<ProviderStatus[]> {
  if (!isDesktopApp()) return [];
  return invoke<ProviderStatus[]>('calendar_status');
}

export const connectProvider = (provider: 'google' | 'outlook') => invoke<ProviderStatus>('calendar_connect', { provider });
export const disconnectProvider = (provider: 'google' | 'outlook') => invoke<void>('calendar_disconnect', { provider });

export type Provider = 'google' | 'outlook';

/** Ajoute un rendez-vous dans Google Agenda ou Outlook. `time`/`endTime` vides = journée entière. */
export async function createRemoteEvent(provider: Provider, e: { title: string; date: string; time?: string; endTime?: string; location?: string; note?: string; attendees?: string[]; meet?: boolean; reminderMin?: number | null; busy?: boolean }) {
  const allDay = !e.time;
  let start: string;
  let end: string;
  if (allDay) {
    start = e.date;
    end = iso(addDays(parseIso(e.date)!, 1));
  } else {
    start = `${e.date}T${e.time}:00`;
    let endTime = e.endTime && e.endTime > e.time! ? e.endTime : '';
    if (!endTime) {
      // Une heure par défaut (sans dépasser minuit)
      const [h, m] = e.time!.split(':').map(Number);
      endTime = h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    end = `${e.date}T${endTime}:00`;
  }
  const time_zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  return invoke<string>('calendar_create', { provider, event: { title: e.title, start, end, all_day: allDay, time_zone, location: e.location || null, note: e.note || null, attendees: e.attendees ?? [], meet: !!e.meet, reminder_min: e.reminderMin ?? null, busy: e.busy ?? true } });
}

export const openMeetLink = (url: string) => invoke<void>('calendar_open_link', { url });

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Supprime un rendez-vous de Google Agenda ou Outlook (identifiant `google-…` ou `outlook-…`). */
export function deleteRemoteEvent(item: CalItem) {
  const provider = item.source as Provider;
  return invoke<void>('calendar_delete', { provider, id: item.id.slice(provider.length + 1) });
}

/** Message clair pour les erreurs d'ajout ou de suppression. */
export function remoteError(provider: Provider, e: unknown) {
  const name = provider === 'google' ? 'Gmail' : 'Outlook';
  const msg = String(e);
  if (msg === 'droits') return `${name} : la connexion actuelle ne permet que la lecture. Cliquez sur « Déconnecter » puis reconnectez ${name} pour autoriser l'ajout et la suppression.`;
  return `${name} : ${msg}`;
}

/** Google renvoie parfois la description en HTML simple (<br>, liens) : on garde le texte. */
function htmlToText(s: string) {
  if (!/<[a-z][^>]*>/i.test(s)) return s.trim();
  const doc = new DOMParser().parseFromString(s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n'), 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

function toLocal(s: string, allDay: boolean): Date {
  return allDay ? parseIso(s)! : new Date(s);
}

export async function fetchEvents(provider: 'google' | 'outlook', from: Date, to: Date): Promise<CalItem[]> {
  const raw = await invoke<RawEvent[]>('calendar_events', { provider, from: from.toISOString(), to: to.toISOString() });
  return raw.map((r) => ({
    id: `${r.provider}-${r.id}`,
    source: r.provider,
    title: r.title,
    start: toLocal(r.start, r.all_day),
    end: r.end ? toLocal(r.end, r.all_day) : undefined,
    allDay: r.all_day,
    location: r.location ?? undefined,
    detail: r.description ? htmlToText(r.description) : undefined,
    meetLink: r.meet_link ?? undefined,
    attendees: r.attendees?.length ? r.attendees : undefined,
  }));
}

/** Rendez-vous d'exemple pour la version d'essai en ligne (pas de connexion possible). */
export function demoEvents(month: Date): CalItem[] {
  const y = month.getFullYear();
  const m = month.getMonth();
  const at = (d: number, h: number, min = 0) => new Date(y, m, d, h, min);
  const mk = (id: string, d: number, h: number, title: string, loc?: string): CalItem => ({ id: `demo-${id}`, source: 'outlook', title, start: at(d, h), end: at(d, h + 1), allDay: false, location: loc });
  return [
    mk('1', 4, 9, 'Point hebdo équipe RH', 'Salle Rivoli'),
    mk('2', 6, 14, 'Entretien candidat – Chargé de paie', 'Visio'),
    mk('3', 11, 10, 'Réunion CSE', 'Salle du conseil'),
    mk('4', 13, 9, 'Point hebdo équipe RH', 'Salle Rivoli'),
    mk('5', 18, 16, 'Comité de direction'),
    mk('6', 20, 11, 'Entretien annuel – Léa Martin'),
    mk('7', 25, 9, 'Point hebdo équipe RH', 'Salle Rivoli'),
  ].filter((e) => e.start.getMonth() === m);
}
