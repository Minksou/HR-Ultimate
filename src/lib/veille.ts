/**
 * Veille RH : sources suivies, articles et vidéos, favoris et sujets suivis.
 *
 * MAQUETTE : les articles ci-dessous sont des exemples rédigés pour juger
 * l'organisation de l'écran. La récupération réelle des flux (RSS des sites,
 * flux des chaînes YouTube, Google Actualités pour la recherche) sera faite
 * par l'application Windows, sans serveur, une fois la maquette validée.
 */

/** Identifiant de thème : ceux fournis, ou ceux créés par l'utilisateur (« perso-… »). */
export type Theme = string;
export type SourceKind = 'officiel' | 'presse' | 'blog' | 'youtube';

export interface ThemeDef { id: Theme; label: string; color: string; custom?: boolean; keywords?: string }
export const THEMES: ThemeDef[] = [
  { id: 'droit', label: 'Droit du travail', color: 'var(--coral)', keywords: 'droit du travail, licenciement, rupture conventionnelle, contrat, cdd, cdi, démission, prud, cassation, code du travail, période d’essai, préavis, sanction, faute, harcèlement, temps de travail, forfait jours, heures supplémentaires, télétravail' },
  { id: 'paie', label: 'Paie et URSSAF', color: 'var(--yellow)', keywords: 'paie, urssaf, cotisation, smic, salaire, bulletin, dsn, net, brut, prime, indemnité, titre-restaurant, taxe, exonération, avantage en nature' },
  { id: 'recrutement', label: 'Recrutement', color: 'var(--blue)', keywords: 'recrutement, recruter, candidat, embauche, entretien, offre d’emploi, sourcing, onboarding, intégration, marque employeur, alternance, stage' },
  { id: 'qvt', label: 'QVT et santé', color: 'var(--mint)', keywords: 'qvt, qvct, santé, sécurité, risques psychosociaux, rps, burn-out, stress, prévention, accident du travail, maladie professionnelle, bien-être, inrs, médecine du travail' },
  { id: 'formation', label: 'Formation', color: 'var(--lavender)', keywords: 'formation, compétences, cpf, opco, plan de développement, apprentissage, certification, entretien professionnel, reconversion' },
  { id: 'management', label: 'Management', color: 'var(--blue)', keywords: 'management, manager, leadership, équipe, drh, engagement, feedback, organisation, transformation, ia' },
  { id: 'cse', label: 'CSE et dialogue social', color: 'var(--coral)', keywords: 'cse, élus, représentants du personnel, dialogue social, négociation, accord collectif, syndicat, convention collective, nao' },
  { id: 'protection', label: 'Retraite et prévoyance', color: 'var(--yellow)', keywords: 'retraite, prévoyance, mutuelle, complémentaire santé, arrêt maladie, indemnités journalières, invalidité, assurance chômage' },
  { id: 'egalite', label: 'Égalité et handicap', color: 'var(--lavender)', keywords: 'égalité, index, handicap, agefiph, discrimination, diversité, inclusion, parité, rqth, femmes' },
  { id: 'rgpd', label: 'Données et RGPD', color: 'var(--mint)', keywords: 'rgpd, cnil, données personnelles, vidéosurveillance, cybersécurité, données, intelligence artificielle' },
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
  /** Adresse du flux RSS/Atom (ou recherche Google Actualités) ; trouvée toute seule pour les sources ajoutées. */
  feed?: string;
  /** Site très généraliste : on ne garde que les articles qui parlent de RH. */
  filter?: boolean;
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
  /** Le flux ne donne que le début : le texte complet se lit sur la page de l'article. */
  partial?: boolean;
  url: string;
}

export const BUILTIN_SOURCES: Source[] = [
  // Officiel
  { id: 'service-public', name: 'Service-Public.fr (Entreprendre)', kind: 'officiel', url: 'https://entreprendre.service-public.gouv.fr/actualites', themes: ['droit', 'paie', 'protection'], feed: 'https://www.service-public.gouv.fr/abonnements/rss/actu-actu-pro.rss', builtin: true },
  { id: 'travail-gouv', name: 'Ministère du Travail', kind: 'officiel', url: 'https://travail-emploi.gouv.fr/actualites', themes: ['droit', 'formation', 'egalite'], feed: 'https://travail-emploi.gouv.fr/rss.xml', builtin: true },
  { id: 'urssaf', name: 'Urssaf', kind: 'officiel', url: 'https://www.urssaf.fr/accueil/actualites.html', themes: ['paie', 'protection'], feed: 'https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=site%3Aurssaf.fr%20when%3A30d', filter: true, builtin: true },
  { id: 'cnil', name: 'CNIL', kind: 'officiel', url: 'https://www.cnil.fr/fr/actualites', themes: ['rgpd', 'recrutement'], feed: 'https://www.cnil.fr/rss', builtin: true },
  { id: 'inrs', name: 'INRS (santé et sécurité au travail)', kind: 'officiel', url: 'https://www.inrs.fr/actualites.html', themes: ['qvt'], feed: 'https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=site%3Ainrs.fr%20when%3A30d', filter: true, builtin: true },
  { id: 'france-travail', name: 'France Travail – actualité employeurs', kind: 'presse', url: 'https://www.francetravail.fr/employeur', themes: ['recrutement', 'formation'], feed: 'https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=%22France%20Travail%22%20employeurs%20when%3A30d', builtin: true },
  { id: 'cassation', name: 'Jurisprudence sociale (Cour de cassation)', kind: 'presse', url: 'https://www.courdecassation.fr/recherche-judilibre?search_api_fulltext=&chamber[]=soc', themes: ['droit', 'cse'], feed: 'https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=%22chambre%20sociale%22%20%22Cour%20de%20cassation%22%20when%3A30d', builtin: true },
  { id: 'agefiph', name: 'Handicap et emploi (Agefiph, OETH)', kind: 'presse', url: 'https://www.agefiph.fr/actualites', themes: ['egalite'], feed: 'https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=%28Agefiph%20OR%20OETH%20OR%20%22travailleurs%20handicap%C3%A9s%22%29%20employeur%20when%3A30d', filter: true, builtin: true },
  // Presse RH
  { id: 'actuel-rh', name: 'ActuEL RH', kind: 'presse', url: 'https://www.actuel-rh.fr', themes: ['droit', 'paie', 'management'], feed: 'https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=site%3Aactuel-rh.fr%20when%3A30d', builtin: true, paywall: true },
  { id: 'village-justice', name: 'Village de la Justice', kind: 'presse', url: 'https://www.village-justice.com/articles/droit-travail', themes: ['droit', 'cse'], feed: 'https://www.village-justice.com/articles/spip.php?page=backend', filter: true, builtin: true },
  { id: 'legisocial', name: 'Legisocial', kind: 'presse', url: 'https://www.legisocial.fr', themes: ['paie', 'droit', 'protection'], feed: 'https://www.legisocial.fr/rss.xml', builtin: true },
  { id: 'tissot', name: 'Éditions Tissot', kind: 'presse', url: 'https://www.editions-tissot.fr/actualite', themes: ['droit', 'cse', 'qvt'], feed: 'https://www.editions-tissot.fr/actualite/feeds/droit-du-travail/last_news.atom', builtin: true, paywall: true },
  { id: 'myrhline', name: 'myRHline', kind: 'presse', url: 'https://myrhline.com', themes: ['recrutement', 'management', 'formation'], feed: 'https://myrhline.com/feed/', builtin: true },
  { id: 'rhmag', name: 'RHmag', kind: 'presse', url: 'https://rhmag.fr', themes: ['management', 'qvt'], feed: 'https://rhmag.fr/feed/', builtin: true },
  { id: 'wttj', name: 'Welcome to the Jungle – Pros', kind: 'presse', url: 'https://www.welcometothejungle.com/fr/collections/welcome-for-pros-fr', themes: ['recrutement', 'management'], feed: 'https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=site%3Awelcometothejungle.com/fr/articles%20when%3A30d', builtin: true },
  // Blogs
  { id: 'parlons-rh', name: 'Parlons RH', kind: 'blog', url: 'https://www.parlonsrh.com', themes: ['recrutement', 'qvt', 'management'], feed: 'https://www.parlonsrh.com/feed/', builtin: true },
  { id: 'focus-rh', name: 'Focus RH', kind: 'blog', url: 'https://www.focusrh.com', themes: ['recrutement', 'formation', 'qvt'], feed: 'https://www.focusrh.com/rss.xml', builtin: true },
  { id: 'blog-rh', name: 'Blog RH', kind: 'blog', url: 'https://www.blog-rh.com', themes: ['droit', 'paie', 'management'], feed: 'https://www.blog-rh.com/feed/', builtin: true },
  { id: 'culture-rh', name: 'Culture RH', kind: 'blog', url: 'https://culture-rh.com', themes: ['formation', 'droit'], feed: 'https://culture-rh.com/feed/', builtin: true },
  // YouTube
  { id: 'yt-travail', name: 'Ministère du Travail (YouTube)', kind: 'youtube', url: 'https://www.youtube.com/@ministeredutravail', themes: ['droit', 'formation'], feed: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCfQpT8ebZlk8PndKVNTiAvA', builtin: true },
  { id: 'yt-inrs', name: 'INRS (YouTube)', kind: 'youtube', url: 'https://www.youtube.com/@INRSfrance', themes: ['qvt'], feed: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCAChfMGhZCNh7fV0N33NW1g', builtin: true },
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
    id: 'd3', sourceId: 'yt-travail', theme: 'droit', date: '2026-12-26', url: 'https://www.youtube.com', video: { minutes: 12 },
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
  ...([
    ['d9', 'cnil', 'rgpd', '2026-12-27', 'Recrutement : combien de temps garder les CV des candidats ?', 'Durée de conservation, information des candidats, vivier : ce que recommande la CNIL pour les données de recrutement.', ['Les données d’un candidat non retenu ne peuvent pas être conservées indéfiniment. Il faut fixer une durée et l’annoncer au candidat.', 'Si vous souhaitez garder un CV pour un futur poste, informez le candidat et laissez-lui la possibilité de s’y opposer.', 'Pensez à supprimer aussi les copies : boîte mail, dossiers partagés et tableurs de suivi.']],
    ['d10', 'inrs', 'qvt', '2026-12-26', 'Document unique : les points à revoir en début d’année', 'Mise à jour du DUERP, risques psychosociaux, travail sur écran : une liste de contrôle pour l’employeur.', ['Le document unique d’évaluation des risques doit être tenu à jour et accessible aux salariés.', 'Le début d’année est un bon moment pour intégrer les accidents et les changements d’organisation de l’année passée.', 'Associez les représentants du personnel et le service de prévention et de santé au travail à cette mise à jour.']],
    ['d11', 'legisocial', 'paie', '2026-12-26', 'Avantages en nature : repas, véhicule, logement, les évaluations à appliquer', 'Comment évaluer et déclarer les avantages en nature sur le bulletin de paie, avec des exemples chiffrés.', ['Un avantage en nature est un bien ou un service fourni gratuitement ou à prix réduit par l’employeur. Il entre dans l’assiette des cotisations.', 'Chaque avantage suit une méthode d’évaluation : forfait ou valeur réelle selon les cas.', 'Vérifiez chaque année les montants forfaitaires, qui sont revalorisés au 1er janvier.']],
    ['d12', 'france-travail', 'recrutement', '2026-12-24', 'Aides à l’embauche : le point sur les dispositifs pour les employeurs', 'Alternance, emplois francs, demandeurs d’emploi seniors : les aides disponibles et comment les demander.', ['Plusieurs aides peuvent réduire le coût d’un recrutement, selon le profil du candidat et le type de contrat.', 'La plupart doivent être demandées dans un délai précis après l’embauche : ne tardez pas.', 'Votre conseiller entreprise peut vous aider à vérifier l’éligibilité avant de signer le contrat.']],
    ['d13', 'cassation', 'droit', '2026-12-23', 'Heures supplémentaires : qui doit prouver quoi devant le juge ?', 'La chambre sociale rappelle le partage de la preuve entre salarié et employeur en matière de temps de travail.', ['En cas de litige sur les heures de travail, le salarié présente des éléments suffisamment précis sur les heures qu’il dit avoir faites.', 'L’employeur doit alors répondre avec ses propres éléments de contrôle du temps de travail.', 'D’où l’intérêt d’un suivi fiable des horaires, même pour les salariés en forfait.']],
    ['d14', 'tissot', 'cse', '2026-12-22', 'Consultations annuelles du CSE : le calendrier à préparer', 'Orientations stratégiques, situation économique, politique sociale : organiser les trois grandes consultations.', ['Le CSE des entreprises d’au moins 50 salariés est consulté chaque année sur trois grands sujets.', 'Un accord d’entreprise peut adapter le calendrier et le contenu de ces consultations.', 'Alimentez la base de données économiques, sociales et environnementales avant chaque consultation.']],
    ['d15', 'agefiph', 'egalite', '2026-12-21', 'Obligation d’emploi des travailleurs handicapés : préparer la déclaration', 'Effectif d’assujettissement, bénéficiaires, contribution : comment se passe la déclaration via la DSN.', ['Les entreprises d’au moins 20 salariés doivent employer des travailleurs handicapés à hauteur de 6 % de leur effectif.', 'La déclaration se fait chaque année dans la DSN.', 'Des actions comme la sous-traitance au secteur adapté ou protégé peuvent réduire la contribution.']],
    ['d16', 'myrhline', 'management', '2026-12-21', 'Onboarding : les 30 premiers jours qui font rester un salarié', 'Préparer l’arrivée, désigner un référent, faire un point à un mois : les pratiques qui réduisent les départs précoces.', ['Beaucoup de départs pendant la période d’essai s’expliquent par une intégration ratée.', 'Préparez le poste et les accès avant le premier jour, et désignez un référent.', 'Un point à un mois permet de corriger le tir avant qu’il soit trop tard.']],
    ['d17', 'yt-urssaf', 'paie', '2026-12-20', 'Comprendre la DSN en 5 minutes (vidéo)', 'Une vidéo courte pour expliquer à quoi sert la déclaration sociale nominative et comment corriger une erreur.', ['La DSN remplace la plupart des déclarations sociales par une transmission mensuelle unique issue de la paie.', 'La vidéo montre comment repérer une anomalie et envoyer une déclaration rectificative.'], 5],
    ['d18', 'blog-rh', 'droit', '2026-12-19', 'Arrêt maladie pendant les congés payés : ce qui a changé', 'Report des congés, information du salarié, délais : les règles à appliquer et un modèle de courrier.', ['Un salarié malade pendant ses congés peut demander le report des jours de congés concernés.', 'L’employeur doit informer le salarié de ses droits à congés et de la date limite pour les prendre.', 'Gardez une trace écrite de cette information pour pouvoir la prouver.']],
    ['d19', 'wttj', 'recrutement', '2026-12-19', 'Offre d’emploi : afficher le salaire attire-t-il plus de candidats ?', 'Transparence salariale, fourchettes, attentes des candidats : ce que montrent les retours d’expérience.', ['De plus en plus d’offres affichent une fourchette de salaire dès l’annonce.', 'Les recruteurs constatent souvent des candidatures plus ciblées et des entretiens plus efficaces.', 'La future directive européenne sur la transparence salariale va renforcer cette tendance.']],
    ['d20', 'service-public', 'protection', '2026-12-18', 'Prévoyance et mutuelle : les obligations de l’employeur', 'Complémentaire santé collective, dispenses d’adhésion, portabilité : rappel des règles.', ['L’employeur doit proposer une complémentaire santé collective à ses salariés et en financer au moins la moitié.', 'Certains salariés peuvent demander à être dispensés d’adhésion, sous conditions et par écrit.', 'À la fin du contrat, le salarié peut garder ses garanties pendant une durée limitée : c’est la portabilité.']],
    ['d21', 'culture-rh', 'formation', '2026-12-17', 'Entretien professionnel : le bilan à 6 ans approche ?', 'Ce que doit contenir l’état des lieux récapitulatif et le risque d’abondement correctif du CPF.', ['Tous les 6 ans, l’entretien professionnel fait un état des lieux du parcours du salarié.', 'Dans les entreprises d’au moins 50 salariés, un oubli peut entraîner un abondement du CPF du salarié.', 'Tenez un tableau de suivi des entretiens pour ne rater aucune échéance.']],
    ['d22', 'rhmag', 'qvt', '2026-12-16', 'Droit à la déconnexion : passer de la charte aux pratiques', 'Messagerie, horaires, managers : comment rendre la déconnexion réelle au quotidien.', ['Beaucoup d’entreprises ont une charte de déconnexion, mais elle reste souvent théorique.', 'Les managers donnent le ton : éviter les mails tard le soir change vraiment les habitudes.', 'Des outils simples, comme l’envoi différé des messages, aident à respecter les temps de repos.']],
    ['d23', 'travail-gouv', 'egalite', '2026-12-15', 'Index de l’égalité professionnelle : rappel des échéances', 'Calcul, publication et mesures de correction : ce que doivent faire les entreprises d’au moins 50 salariés.', ['Les entreprises d’au moins 50 salariés calculent et publient chaque année leur index de l’égalité entre les femmes et les hommes.', 'Si la note est insuffisante, des mesures de correction doivent être définies.', 'Les résultats sont aussi transmis au CSE et à l’administration.']],
    ['d24', 'yt-inrs', 'qvt', '2026-12-14', 'Prévenir les troubles musculosquelettiques au bureau (vidéo)', 'Réglage du poste, pauses, organisation : une vidéo pratique à partager avec les équipes.', ['Les troubles musculosquelettiques sont la première cause de maladie professionnelle.', 'La vidéo montre comment régler un poste de travail sur écran et organiser des pauses actives.'], 8],
    ['d25', 'village-justice', 'cse', '2026-12-13', 'Élections du CSE : les erreurs qui font annuler le scrutin', 'Protocole préélectoral, listes, représentation équilibrée : les points de vigilance pour l’employeur.', ['Le protocole d’accord préélectoral fixe les règles du scrutin : il doit être négocié avec les syndicats invités.', 'Les listes de candidats doivent respecter la représentation équilibrée entre femmes et hommes.', 'Une erreur peut entraîner l’annulation de l’élection et l’obligation de la refaire.']],
    ['d26', 'legisocial', 'protection', '2026-12-12', 'Retraite progressive : ce que l’employeur doit savoir', 'Demande du salarié, passage à temps partiel, motif de refus : les règles applicables.', ['La retraite progressive permet à un salarié de travailler à temps partiel tout en touchant une partie de sa retraite.', 'L’employeur qui refuse le passage à temps partiel doit justifier sa réponse.', 'Prévoyez un avenant au contrat pour fixer la nouvelle durée du travail.']],
  ] as [string, string, Theme, string, string, string, string[], number?][]).map(([id, sourceId, theme, date, title, summary, body, minutes]) => ({
    id, sourceId, theme, date, title, summary, body, url: BUILTIN_SOURCES.find((x) => x.id === sourceId)?.url ?? '', ...(minutes ? { video: { minutes } } : {}),
  } as Item)),
];

/** Articles plus anciens : l'historique est gardé sur l'ordinateur, sans limite de durée. */
const ARCHIVE: Item[] = ([
  ['a1', 'urssaf', 'paie', '2026-11-27', 'Taux de cotisations : ce qui pourrait changer l’an prochain', 'Les pistes en discussion pour les cotisations patronales et les allègements généraux.', ['Plusieurs évolutions des cotisations patronales sont en discussion pour l’année prochaine.', 'Les allègements généraux sur les bas salaires pourraient être recalculés selon une nouvelle formule.']],
  ['a2', 'cassation', 'droit', '2026-11-25', 'Licenciement pour faute grave : le délai pour agir rappelé par les juges', 'L’employeur doit engager la procédure dans un délai restreint après avoir connu les faits.', ['La faute grave suppose une réaction rapide de l’employeur après la découverte des faits.', 'Attendre trop longtemps peut faire perdre la qualification de faute grave.']],
  ['a3', 'myrhline', 'recrutement', '2026-11-22', 'Entretien d’embauche : les questions interdites à éviter', 'Situation familiale, santé, opinions : ce que le recruteur ne peut pas demander.', ['Les questions posées en entretien doivent avoir un lien direct avec le poste.', 'Interroger un candidat sur sa situation familiale ou sa santé expose à un risque de discrimination.']],
  ['a4', 'tissot', 'cse', '2026-11-20', 'Budget de fonctionnement du CSE : comment le calculer', 'Masse salariale de référence, taux applicables et versement : les règles de calcul.', ['Le budget de fonctionnement du CSE est calculé sur la masse salariale brute de l’entreprise.', 'Le taux dépend de l’effectif de l’entreprise.']],
  ['a5', 'inrs', 'qvt', '2026-11-18', 'Risques psychosociaux : repérer les signaux d’alerte', 'Absentéisme, conflits, turnover : les indicateurs à suivre et les premières actions.', ['Certains indicateurs comme l’absentéisme ou le turnover peuvent révéler des risques psychosociaux.', 'Un plan d’action se construit avec les représentants du personnel et le service de santé au travail.']],
  ['a6', 'legisocial', 'paie', '2026-11-15', 'Indemnité de rupture conventionnelle : régime social et fiscal', 'Plafonds d’exonération, forfait social, cas du salarié pouvant partir à la retraite.', ['L’indemnité de rupture conventionnelle suit un régime social particulier.', 'Le calcul dépend notamment de la situation du salarié vis-à-vis de la retraite.']],
  ['a7', 'service-public', 'droit', '2026-11-12', 'Congé de naissance : les nouvelles règles expliquées', 'Durée, indemnisation et démarches pour le salarié et l’employeur.', ['Le congé de naissance permet au parent salarié de s’arrêter après l’arrivée de l’enfant.', 'L’employeur doit être prévenu dans les délais prévus par le Code du travail.']],
  ['a8', 'cnil', 'rgpd', '2026-11-10', 'Vidéosurveillance au travail : ce qui est autorisé', 'Finalité, information des salariés, durée de conservation des images.', ['Les caméras ne peuvent pas filmer les salariés en permanence à leur poste sauf circonstances particulières.', 'Les salariés et le CSE doivent être informés avant la mise en place du dispositif.']],
  ['a9', 'focus-rh', 'formation', '2026-11-06', 'Plan de développement des compétences : construire celui de l’année', 'Recenser les besoins, prioriser, budgéter : une méthode simple pour les PME.', ['Le plan de développement des compétences rassemble les formations prévues pour les salariés.', 'Les entretiens professionnels sont une source précieuse pour recenser les besoins.']],
  ['a10', 'agefiph', 'egalite', '2026-11-03', 'Aménagement de poste : les aides disponibles', 'Matériel, organisation, accompagnement : comment financer l’adaptation d’un poste.', ['Un aménagement de poste peut être financé en partie par des aides dédiées.', 'Le médecin du travail est un interlocuteur clé pour définir les adaptations nécessaires.']],
  ['a11', 'travail-gouv', 'droit', '2026-10-29', 'Travail le dimanche : les dérogations possibles', 'Dérogations permanentes, temporaires ou par zones : les règles à connaître.', ['Le repos dominical est la règle, mais plusieurs dérogations existent selon l’activité.', 'Les salariés concernés bénéficient de contreparties prévues par la loi ou par accord.']],
  ['a12', 'parlons-rh', 'management', '2026-10-24', 'Entretiens annuels : former les managers en une demi-journée', 'Les points clés à transmettre pour des entretiens utiles et équitables.', ['Des managers formés mènent des entretiens plus utiles et plus équitables.', 'Une demi-journée suffit pour transmettre la méthode et les grilles d’évaluation.']],
  ['a13', 'yt-travail', 'droit', '2026-10-20', 'Le contrat de travail à durée déterminée en 6 minutes (vidéo)', 'Cas de recours, durée, renouvellement et fin du CDD expliqués simplement.', ['Le CDD ne peut être conclu que dans des cas précis prévus par la loi.', 'La vidéo rappelle les règles de renouvellement et l’indemnité de fin de contrat.'], 6],
  ['a14', 'village-justice', 'cse', '2026-10-15', 'Heures de délégation : utilisation et contrôle par l’employeur', 'Crédit d’heures, report, mutualisation et contestation.', ['Les élus du CSE disposent d’un crédit d’heures de délégation pour exercer leur mandat.', 'L’employeur peut contester l’usage des heures devant le juge, mais doit d’abord les payer.']],
  ['a15', 'blog-rh', 'protection', '2026-10-09', 'Arrêt de travail : comment fonctionne la subrogation', 'L’employeur maintient le salaire et perçoit les indemnités journalières à la place du salarié.', ['Avec la subrogation, l’employeur verse le salaire et perçoit directement les indemnités journalières.', 'Elle peut être obligatoire selon la convention collective.']],
  ['a16', 'wttj', 'recrutement', '2026-10-03', 'Marque employeur : les petites entreprises aussi peuvent se démarquer', 'Témoignages de salariés, transparence, réactivité : des leviers à moindre coût.', ['Une petite entreprise peut attirer des candidats sans gros budget.', 'Répondre vite et montrer les vraies conditions de travail fait déjà la différence.']],
] as [string, string, Theme, string, string, string, string[], number?][]).map(([id, sourceId, theme, date, title, summary, body, minutes]) => ({
  id, sourceId, theme, date, title, summary, body, url: BUILTIN_SOURCES.find((x) => x.id === sourceId)?.url ?? '', ...(minutes ? { video: { minutes } } : {}),
} as Item));

/** Tout l'historique, du plus récent au plus ancien. */
export const ALL_ITEMS: Item[] = [...DEMO_ITEMS, ...ARCHIVE].sort((a, b) => b.date.localeCompare(a.date));
/** Date de référence de la maquette (la plus récente). */
export const REF_DATE = ALL_ITEMS[0].date;

/* ───────────── Préférences (gardées sur cet ordinateur) ───────────── */

const K_SOURCES = 'hr-veille-sources';
const K_HIDDEN = 'hr-veille-hidden';
const K_FAVS = 'hr-veille-favs';
const K_READ = 'hr-veille-read';
const K_TOPICS = 'hr-veille-topics';
const K_REMOVED = 'hr-veille-removed';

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
/** Sources fournies que l'utilisateur a supprimées. */
export const loadRemoved = () => read<string[]>(K_REMOVED, []);
export const saveRemoved = (l: string[]) => write(K_REMOVED, l);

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

const STOP = new Set('le la les un une des de du d l au aux et ou en à a est sont pour par sur dans avec ce cet cette ces qui que quoi dont il elle ils elles on se sa son ses leur leurs ne pas plus vous nous votre vos notre nos être avoir fait faire peut doit été comme mais aussi tout tous toute toutes si y lui même entre après avant chaque très comment quoi points règles regles savoir faut video vidéo minutes ceux nouvelles nouveau preparer temps debut annee etapes faire point quels quelles ce comment'.split(' '));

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

/* ───────────── Récap de la semaine / du mois (sans IA) ───────────── */

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Bornes de la période (lundi → dimanche, ou mois), décalée de `offset` périodes. */
export function periodBounds(kind: 'semaine' | 'mois', ref: string, offset: number) {
  const d = new Date(`${ref}T12:00:00`);
  if (kind === 'semaine') {
    const day = (d.getDay() + 6) % 7;
    const from = new Date(d); from.setDate(d.getDate() - day + offset * 7);
    const to = new Date(from); to.setDate(from.getDate() + 6);
    return { from: isoDay(from), to: isoDay(to), label: `Semaine du ${from.getDate()} ${from.toLocaleDateString('fr-FR', { month: 'long' })} au ${to.getDate()} ${to.toLocaleDateString('fr-FR', { month: 'long' })}` };
  }
  const from = new Date(d.getFullYear(), d.getMonth() + offset, 1, 12);
  const to = new Date(d.getFullYear(), d.getMonth() + offset + 1, 0, 12);
  const m = from.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return { from: isoDay(from), to: isoDay(to), label: m.charAt(0).toUpperCase() + m.slice(1) };
}

/** Sujets qui reviennent le plus dans les titres de la période. */
export function topSubjects(items: Item[], n = 6): string[] {
  const freq = new Map<string, { w: string; c: number }>();
  items.forEach((it) => {
    const seen = new Set<string>();
    it.title.split(/[^A-Za-zÀ-ÿ'’-]+/).forEach((raw) => {
      const w = raw.replace(/^[ldLD]['’]/, '');
      const k = fold(w);
      if (k.length < 4 || STOP.has(k) || seen.has(k)) return;
      seen.add(k);
      const e = freq.get(k) ?? { w: w.toLowerCase(), c: 0 };
      e.c += 1; freq.set(k, e);
    });
  });
  return [...freq.values()].filter((e) => e.c > 1).sort((a, b) => b.c - a.c).slice(0, n).map((e) => e.w);
}

/* ───────────── Thèmes personnalisables ───────────── */

const K_THEMES = 'hr-veille-themes';
const K_THEMES_OFF = 'hr-veille-themes-removed';
const PALETTE = ['var(--coral)', 'var(--yellow)', 'var(--blue)', 'var(--mint)', 'var(--lavender)'];
export const loadCustomThemes = () => read<ThemeDef[]>(K_THEMES, []);
export const saveCustomThemes = (l: ThemeDef[]) => write(K_THEMES, l);
export const loadRemovedThemes = () => read<string[]>(K_THEMES_OFF, []);
export const saveRemovedThemes = (l: string[]) => write(K_THEMES_OFF, l);
/** Thèmes affichés : ceux fournis (sauf supprimés) puis ceux de l'utilisateur. */
export const activeThemes = (): ThemeDef[] => [...THEMES.filter((t) => !loadRemovedThemes().includes(t.id)), ...loadCustomThemes()];
export function themeDef(id: Theme): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? loadCustomThemes().find((t) => t.id === id) ?? { id, label: id, color: 'var(--line-mid)' };
}
export function addCustomTheme(label: string, keywords: string) {
  const list = loadCustomThemes();
  saveCustomThemes([...list, { id: `perso-${Date.now()}`, label, keywords: keywords || label, color: PALETTE[list.length % PALETTE.length], custom: true }]);
}
/** Un article appartient-il au thème ? (thèmes perso : par mots-clés, séparés par des virgules) */
export function inTheme(it: Item, t: ThemeDef) {
  if (!t.custom) return it.theme === t.id;
  return (t.keywords ?? t.label).split(',').map((k) => k.trim()).filter(Boolean).some((k) => matches(it, k));
}

/* ───────────── L'essentiel : les actualités importantes (sans IA) ───────────── */

/** Mots qui signalent un vrai changement pour l'entreprise, avec l'explication affichée. */
const SIGNALS: { re: RegExp; why: string; w: number }[] = [
  { re: /\b(decret|arrete|ordonnance|loi|projet de loi|plfss|budget 20\d\d|circulaire|instruction)\b/, why: 'Nouveau texte', w: 3 },
  { re: /\b(entre en vigueur|entree en vigueur|a compter du|a partir du|des le|1er (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)|au \d{1,2} \w+ 20\d\d)\b/, why: 'Date à retenir', w: 3 },
  { re: /\b(obligation|obligatoire|interdit|interdiction|sanction|amende|penalite|mise en demeure|controle)\b/, why: 'Obligation employeur', w: 2 },
  { re: /\b(smic|plafond|taux|bareme|cotisation|contribution|exoneration|revalorisation|indemnite|titres?-restaurant|avantage en nature|dsn)\b/, why: 'Paie et cotisations', w: 2 },
  { re: /\b(cour de cassation|chambre sociale|conseil d.etat|jurisprudence|prud.?hom|arret du)\b/, why: 'Jurisprudence', w: 2 },
  { re: /\b(reforme|nouveau|nouvelle|nouveaux|change|changement|fin de|suppression|supprime|remplace|simplification)\b/, why: 'Ce qui change', w: 1 },
];
const SOFT = /\b(comment|conseils?|astuces?|idees?|pourquoi|temoignage|portrait|podcast|webinaire|quiz|top \d+|\d+ (choses|questions|erreurs|conseils))\b|\?$/;

const GENERIC = new Set('employeur employeurs salarie salaries salariee entreprise entreprises travail travailleurs obligation obligations obligatoire droit droits emploi france nouvelle nouveau nouveaux 2026 2027 2028 ressources humaines guide quoi'.split(' '));
const titleWords = (t: string) => new Set(fold(t).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w) && !GENERIC.has(w)));

export interface Important { it: Item; score: number; reasons: string[]; also: number; near: Set<number>; idx: number }

/**
 * Classe les articles d'une période par importance :
 * source officielle, nouvelle règle ou date d'effet, paie, jurisprudence,
 * et surtout le même sujet repris par plusieurs sources différentes.
 */
export function importantItems(items: Item[], kindOf: (sourceId: string) => SourceKind | undefined, n = 5): Important[] {
  const words = items.map((it) => titleWords(it.title));
  const scored: Important[] = items.map((it, i) => {
    const t = fold(`${it.title} ${it.summary}`);
    const reasons: string[] = [];
    let score = 0;
    const kind = kindOf(it.sourceId);
    if (kind === 'officiel') { score += 3; reasons.push('Source officielle'); }
    if (kind === 'youtube') score -= 1;
    for (const s of SIGNALS) if (s.re.test(t)) { score += s.w; if (reasons.length < 3) reasons.push(s.why); }
    if (SOFT.test(fold(it.title))) score -= 2;
    // Même sujet repris ailleurs : au moins 2 mots importants du titre en commun, autre source
    const others = new Set<string>();
    const near = new Set<number>();
    items.forEach((o, j) => {
      if (j === i) return;
      let common = 0;
      words[i].forEach((w) => { if (words[j].has(w)) common++; });
      if (common < 2) return;
      near.add(j);
      if (o.sourceId !== it.sourceId) others.add(o.sourceId);
    });
    const also = others.size;
    if (also) { score += Math.min(also, 3) * 2; reasons.unshift(`Repris par ${also + 1} sources`); }
    return { it, score, reasons: [...new Set(reasons)].slice(0, 3), also, near, idx: i };
  });
  scored.sort((a, b) => b.score - a.score || b.it.date.localeCompare(a.it.date));
  // Un seul article par sujet
  const out: Important[] = [];
  for (const s of scored) {
    if (s.score < 3) break;
    // Même sujet qu'un article déjà retenu (directement ou par un article commun) : on passe
    if (out.some((o) => o.near.has(s.idx) || [...o.near].some((j) => s.near.has(j)))) continue;
    out.push(s);
    if (out.length >= n) break;
  }
  return out;
}
