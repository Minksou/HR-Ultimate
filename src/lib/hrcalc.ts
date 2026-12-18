/**
 * Calculs RH courants (droit français, minimum légal). Les résultats sont
 * indicatifs : une convention collective ou le contrat peuvent prévoir mieux.
 */

export function parseDate(s: string): Date | null {
  if (!s) return null;
  const d = new Date(s + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Années, mois et jours complets entre deux dates. */
export function seniority(from: Date, to: Date) {
  let y = to.getFullYear() - from.getFullYear();
  let m = to.getMonth() - from.getMonth();
  let d = to.getDate() - from.getDate();
  if (d < 0) {
    m--;
    d += new Date(to.getFullYear(), to.getMonth(), 0).getDate();
  }
  if (m < 0) {
    y--;
    m += 12;
  }
  return { years: y, months: m, days: d, totalMonths: y * 12 + m };
}

/** Préavis légal de licenciement (hors faute grave ou lourde). */
export function noticeMonths(totalMonths: number): number | null {
  if (totalMonths < 6) return null; // fixé par la convention collective ou les usages
  if (totalMonths < 24) return 1;
  return 2;
}

export function addMonths(d: Date, n: number) {
  const r = new Date(d);
  const day = r.getDate();
  r.setMonth(r.getMonth() + n);
  if (r.getDate() < day) r.setDate(0);
  return r;
}

/**
 * Indemnité légale de licenciement : 1/4 de mois de salaire par année
 * jusqu'à 10 ans, 1/3 de mois par année au-delà, au prorata des mois
 * complets. Il faut au moins 8 mois d'ancienneté ininterrompue.
 */
export function legalSeverance(salary: number, years: number, months: number) {
  const total = years + months / 12;
  const upTo10 = Math.min(total, 10);
  const over10 = Math.max(total - 10, 0);
  const a = salary * 0.25 * upTo10;
  const b = (salary / 3) * over10;
  return { total, upTo10, over10, a, b, amount: a + b };
}

/** Congés payés acquis : 2,5 jours ouvrables par mois (30 max), arrondi au jour supérieur. */
export function paidLeave(months: number) {
  const ouvrables = Math.min(30, Math.ceil(Math.min(months, 12) * 2.5 - 1e-9));
  const ouvres = Math.min(25, Math.ceil((Math.min(months, 12) * 25) / 12 - 1e-9));
  return { ouvrables, ouvres };
}

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher). */
function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Jours fériés en France (métropole), avec l'option Alsace-Moselle. */
export function holidays(year: number, alsace = false) {
  const e = easter(year);
  const plus = (n: number) => new Date(e.getFullYear(), e.getMonth(), e.getDate() + n, 12);
  const list: [Date, string][] = [
    [new Date(year, 0, 1, 12), 'Jour de l’an'],
    [plus(1), 'Lundi de Pâques'],
    [new Date(year, 4, 1, 12), 'Fête du Travail'],
    [new Date(year, 4, 8, 12), 'Victoire 1945'],
    [plus(39), 'Ascension'],
    [plus(50), 'Lundi de Pentecôte'],
    [new Date(year, 6, 14, 12), 'Fête nationale'],
    [new Date(year, 7, 15, 12), 'Assomption'],
    [new Date(year, 10, 1, 12), 'Toussaint'],
    [new Date(year, 10, 11, 12), 'Armistice'],
    [new Date(year, 11, 25, 12), 'Noël'],
  ];
  if (alsace) list.push([plus(-2), 'Vendredi saint'], [new Date(year, 11, 26, 12), 'Saint-Étienne']);
  return new Map(list.map(([d, n]) => [iso(d), n]));
}

/** Jours ouvrés (lundi-vendredi) et ouvrables (lundi-samedi) entre deux dates incluses, fériés exclus. */
export function workingDays(from: Date, to: Date, alsace = false) {
  let ouvres = 0;
  let ouvrables = 0;
  const off: { date: Date; name: string }[] = [];
  const cache = new Map<number, Map<string, string>>();
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear();
    if (!cache.has(y)) cache.set(y, holidays(y, alsace));
    const dow = d.getDay();
    const name = cache.get(y)!.get(iso(d));
    if (name) {
      if (dow !== 0) off.push({ date: new Date(d), name });
      continue;
    }
    if (dow >= 1 && dow <= 5) ouvres++;
    if (dow >= 1 && dow <= 6) ouvrables++;
  }
  return { ouvres, ouvrables, off };
}
