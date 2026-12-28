/**
 * Veille RH : sources suivies, articles et vidéos, favoris et sujets suivis.
 *
 * MAQUETTE : les articles ci-dessous sont des exemples rédigés pour juger
 * l'organisation de l'écran. La récupération réelle des flux (RSS des sites,
 * flux des chaînes YouTube, Google Actualités pour la recherche) sera faite
 * par l'application Windows, sans serveur, une fois la maquette validée.
 */

export type Theme = 'droit' | 'paie' | 'recrutement' | 'qvt' | 'formation' | 'management';
export type SourceKind = 'officiel' | 'presse' | 'blog' | 'youtube';

export const THEMES: { id: Theme; label: string; color: string }[] = [
  { id: 'droit', label: 'Droit du travail', color: 'var(--coral)' },
  { id: 'paie', label: 'Paie et URSSAF', color: 'var(--yellow)' },
  { id: 'recrutement', label: 'Recrutement', color: 'var(--blue)' },
  { id: 'qvt', label: 'QVT et santé', color: 'var(--mint)' },
  { id: 'formation', label: 'Formation', color: 'var(--lavender)' },
  { id: 'management', label: 'Management', color: 'var(--blue)' },
];

export const KIND_LABEL: Record<SourceKind, string> = { officiel: 'Officiel', presse: 'Presse RH', blog: 'Blog', youtube: 'YouTube' };

export interface Source {
  id: string;
  name: string;
  kind: SourceKind;
  url: string;
  themes: Theme[];
  /** Fournie avec le logiciel (on peut la masquer, pas la supprimer). */
  builtin?: boolean;
  /** Une partie des articles est réservée aux abonnés. */
  paywall?: boolean;
}

export interface Item {
  id: string;
  sourceId: string;
  title: string;
  date: string;
  theme: Theme;
  summary: string;
  /** Article : paragraphes (« ## » = intertitre). Vidéo : description. */
  body: string[];
  video?: { minutes: number };
  /** Article en partie réservé aux abonnés : seul le début est lisible. */
  truncated?: boolean;
  url: string;
}

export const BUILTIN_SOURCES: Source[] = [
  { id: 'service-public', name: 'Service-Public.fr', kind: 'officiel', url: 'https://www.service-public.fr/particuliers/actualites', themes: ['droit', 'paie'], builtin: true },
  { id: 'travail-gouv', name: 'Ministère du Travail', kind: 'officiel', url: 'https://travail-emploi.gouv.fr/actualites', themes: ['droit', 'formation'], builtin: true },
  { id: 'urssaf', name: 'Urssaf', kind: 'officiel', url: 'https://www.urssaf.fr/accueil/actualites.html', themes: ['paie'], builtin: true },
  { id: 'actuel-rh', name: 'ActuEL RH', kind: 'presse', url: 'https://www.actuel-rh.fr', themes: ['droit', 'paie', 'management'], builtin: true, paywall: true },
  { id: 'village-justice', name: 'Village de la Justice', kind: 'presse', url: 'https://www.village-justice.com/articles/droit-travail', themes: ['droit'], builtin: true },
  { id: 'parlons-rh', name: 'Parlons RH', kind: 'blog', url: 'https://www.parlonsrh.com', themes: ['recrutement', 'qvt', 'management'], builtin: true },
  { id: 'focus-rh', name: 'Focus RH', kind: 'blog', url: 'https://www.focusrh.com', themes: ['recrutement', 'formation', 'qvt'], builtin: true },
  { id: 'yt-exemple', name: 'Chaîne YouTube RH (exemple)', kind: 'youtube', url: 'https://www.youtube.com', themes: ['droit', 'management'], builtin: true },
];

const P = (s: string) => s.trim();

/** Articles d'exemple de la maquette. */
export const DEMO_ITEMS: Item[] = [
  {
    id: 'd1', sourceId: 'service-public', theme: 'paie', date: '2026-12-28', url: 'https://www.service-public.fr',
    title: 'Ce qui change au 1er janvier pour les salariés et les employeurs',
    summary: 'Revalorisation du SMIC, plafond de la Sécurité sociale, nouvelles règles de bulletin de paie : le point sur les changements de début d’année.',
    body: [
      P('Comme chaque année, plusieurs montants et règles évoluent au 1er janvier. Voici les principaux points à vérifier dans votre paie.'),
      '## Le SMIC',
      P('Le montant horaire brut du SMIC est revalorisé. Pensez à mettre à jour les salaires de base inférieurs au nouveau minimum, ainsi que les éléments calculés à partir du SMIC.'),
      '## Le plafond de la Sécurité sociale',
      P('Le plafond mensuel sert au calcul de plusieurs cotisations. Votre logiciel de paie l’intègre en général automatiquement ; vérifiez-le sur le premier bulletin de l’année.'),
      '## À retenir',
      P('Contrôlez le premier bulletin de janvier de chaque catégorie de salariés avant de le diffuser.'),
    ],
  },
  {
    id: 'd2', sourceId: 'village-justice', theme: 'droit', date: '2026-12-27', url: 'https://www.village-justice.com',
    title: 'Rupture conventionnelle : les étapes à ne pas manquer',
    summary: 'Entretien, convention, délai de rétractation, homologation : rappel de la procédure et des erreurs fréquentes qui font refuser la demande.',
    body: [
      P('La rupture conventionnelle permet à l’employeur et au salarié en CDI de mettre fin au contrat d’un commun accord. La procédure est encadrée.'),
      '## 1. Un ou plusieurs entretiens',
      P('Les parties se rencontrent pour fixer les conditions de la rupture. Le salarié peut se faire assister.'),
      '## 2. La convention et le délai de rétractation',
      P('La convention est signée par les deux parties. Chacune dispose ensuite d’un délai de 15 jours calendaires pour se rétracter.'),
      '## 3. L’homologation',
      P('La demande est ensuite transmise à l’administration, qui dispose d’un délai pour l’homologuer. Le contrat ne peut pas être rompu avant.'),
    ],
  },
  {
    id: 'd3', sourceId: 'yt-exemple', theme: 'droit', date: '2026-12-26', url: 'https://www.youtube.com', video: { minutes: 12 },
    title: 'Congés payés et arrêt maladie : ce qu’il faut savoir (vidéo)',
    summary: 'En 12 minutes, une juriste explique l’acquisition des congés pendant un arrêt maladie et le report des congés non pris.',
    body: [P('Dans cette vidéo : l’acquisition de congés pendant un arrêt, l’information du salarié à son retour, le report des congés non pris et les questions fréquentes.')],
  },
  {
    id: 'd4', sourceId: 'parlons-rh', theme: 'recrutement', date: '2026-12-24', url: 'https://www.parlonsrh.com',
    title: 'Recrutement : 5 idées pour réduire le temps de réponse aux candidats',
    summary: 'Accusé de réception automatique, grille d’entretien commune, créneaux partagés : des pistes simples pour ne plus laisser les candidats sans nouvelles.',
    body: [
      P('Un candidat sans réponse est un candidat qui part ailleurs. Quelques habitudes suffisent à améliorer l’expérience.'),
      '## Répondre à chaque candidature',
      P('Un accusé de réception, puis une réponse claire, même négative, dans un délai annoncé.'),
      '## Préparer une grille d’entretien commune',
      P('Elle accélère le débrief entre recruteur et manager et rend les décisions plus justes.'),
    ],
  },
  {
    id: 'd5', sourceId: 'actuel-rh', theme: 'management', date: '2026-12-23', url: 'https://www.actuel-rh.fr', truncated: true,
    title: 'Entretiens annuels : comment les préparer avec les managers',
    summary: 'Calendrier, supports, formation des managers : retour d’expérience de trois entreprises sur la campagne d’entretiens.',
    body: [
      P('La campagne d’entretiens annuels approche. Trois responsables RH partagent leur organisation, du calendrier jusqu’au suivi des objectifs.'),
      P('Premier enseignement : prévenir les managers suffisamment tôt et leur donner un support simple…'),
    ],
  },
  {
    id: 'd6', sourceId: 'urssaf', theme: 'paie', date: '2026-12-22', url: 'https://www.urssaf.fr',
    title: 'Déclarations sociales : le calendrier des échéances de début d’année',
    summary: 'Dates de dépôt de la DSN, paiement des cotisations et déclarations annuelles : les échéances de janvier et février.',
    body: [
      P('Le début d’année concentre plusieurs échéances déclaratives. Notez-les dès maintenant.'),
      '## DSN mensuelle',
      P('Elle doit être déposée au plus tard le 5 ou le 15 du mois suivant, selon l’effectif et la date de versement des salaires.'),
    ],
  },
  {
    id: 'd7', sourceId: 'focus-rh', theme: 'qvt', date: '2026-12-20', url: 'https://www.focusrh.com',
    title: 'Télétravail : faire le point sur l’accord ou la charte',
    summary: 'Jours autorisés, frais, droit à la déconnexion : les points à revoir dans votre accord ou votre charte de télétravail.',
    body: [
      P('Beaucoup d’accords de télétravail ont été signés dans l’urgence. C’est le bon moment pour les relire.'),
      '## Les points à vérifier',
      P('Nombre de jours, matériel fourni, prise en charge des frais, horaires de joignabilité et droit à la déconnexion.'),
    ],
  },
  {
    id: 'd8', sourceId: 'travail-gouv', theme: 'formation', date: '2026-12-18', url: 'https://travail-emploi.gouv.fr',
    title: 'Entretien professionnel : rappel des obligations de l’employeur',
    summary: 'Tous les 2 ans, état des lieux récapitulatif tous les 6 ans : ce que doit contenir l’entretien et les risques en cas d’oubli.',
    body: [
      P('L’entretien professionnel est consacré aux perspectives d’évolution du salarié. Il est distinct de l’entretien annuel d’évaluation.'),
      '## La fréquence',
      P('Il a lieu tous les 2 ans, et un état des lieux récapitulatif est fait tous les 6 ans.'),
      P('Astuce : l’onglet Échéances RH du logiciel calcule ces dates pour chacun de vos salariés.'),
    ],
  },
];

/* ───────────── Préférences (gardées sur cet ordinateur) ───────────── */

const K_SOURCES = 'hr-veille-sources';
const K_HIDDEN = 'hr-veille-hidden';
const K_FAVS = 'hr-veille-favs';
const K_READ = 'hr-veille-read';
const K_TOPICS = 'hr-veille-topics';

function read<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
}
function write(k: string, v: unknown) {
  localStorage.setItem(k, JSON.stringify(v));
  window.dispatchEvent(new Event('veille-data'));
}

export const loadCustomSources = () => read<Source[]>(K_SOURCES, []);
export const saveCustomSources = (l: Source[]) => write(K_SOURCES, l);
export const loadHidden = () => read<string[]>(K_HIDDEN, []);
export const saveHidden = (l: string[]) => write(K_HIDDEN, l);
export const loadFavs = () => read<string[]>(K_FAVS, []);
export const saveFavs = (l: string[]) => write(K_FAVS, l);
export const loadRead = () => read<string[]>(K_READ, []);
export const saveRead = (l: string[]) => write(K_READ, l);
export const loadTopics = () => read<string[]>(K_TOPICS, ['rupture conventionnelle', 'congés payés']);
export const saveTopics = (l: string[]) => write(K_TOPICS, l);

/** Devine le type et le nom d'une source à partir du lien collé. */
export function guessSource(link: string): { kind: SourceKind; name: string; url: string } | null {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`);
  } catch {
    return null;
  }
  if (!u.hostname.includes('.')) return null;
  const host = u.hostname.replace(/^www\./, '');
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    const handle = u.pathname.split('/').find((p) => p.startsWith('@'));
    return { kind: 'youtube', name: handle ? handle.slice(1) : 'Chaîne YouTube', url: u.href };
  }
  if (host === 'linkedin.com') return null;
  const gov = host.endsWith('.gouv.fr') || host === 'service-public.fr' || host === 'urssaf.fr';
  return { kind: gov ? 'officiel' : 'blog', name: host, url: u.href };
}

/** Recherche simple (sans accents ni majuscules) dans le titre, le résumé et le texte. */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function matches(it: Item, q: string) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold(`${it.title} ${it.summary} ${it.body.join(' ')}`);
  return words.every((w) => hay.includes(w));
}

export const linkedinSearch = (q: string) => `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(q)}&sortBy=%22date_posted%22`;

/* ───────────── Résumé « En bref » (gratuit, sur l'ordinateur) ───────────── */

const STOP = new Set('le la les un une des de du d l au aux et ou en à a est sont pour par sur dans avec ce cet cette ces qui que quoi dont il elle ils elles on se sa son ses leur leurs ne pas plus vous nous votre vos notre nos être avoir fait faire peut doit été comme mais aussi tout tous toute toutes si y lui même entre après avant chaque très'.split(' '));

/** Garde les 3 phrases les plus représentatives de l'article, dans l'ordre du texte. */
export function quickSummary(body: string[], max = 3): string[] {
  const text = body.filter((p) => !p.startsWith('## ')).join(' ');
  const sentences = text.match(/[^.!?…]+[.!?…]+/g)?.map((s) => s.trim()).filter((s) => s.length > 30) ?? [];
  if (sentences.length <= max) return sentences;
  const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
  const freq = new Map<string, number>();
  sentences.forEach((s) => words(s).forEach((w) => freq.set(w, (freq.get(w) ?? 0) + 1)));
  const scored = sentences.map((s, i) => {
    const ws = words(s);
    const score = ws.reduce((t, w) => t + (freq.get(w) ?? 0), 0) / Math.max(4, ws.length) + (i === 0 ? 1 : 0);
    return { s, i, score };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, max).sort((a, b) => a.i - b.i).map((x) => x.s);
}

/** Statistiques d'une source pour la page « Mes sources ». */
export function sourceStats(id: string, items: Item[]) {
  const mine = items.filter((it) => it.sourceId === id);
  const last = mine.map((it) => it.date).sort().pop();
  return { count: mine.length, last };
}

export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
