import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { tr } from './lib/i18n';

/**
 * Liste de tous les outils, rangés par catégories numérotées. L'accueil, la
 * barre latérale, la recherche et les pages de catégorie s'en servent.
 */

export type CatId = 'rh' | 'modeles' | 'agenda' | 'organiser' | 'convertir' | 'modifier' | 'images' | 'securite';

export interface Category {
  id: CatId;
  num: string;
  title: () => string;
  description: () => string;
  /** Couleur pastel de la catégorie (variable CSS). */
  color: string;
}

export interface Tool {
  path: string;
  cat: CatId;
  /** Deux lettres affichées dans le badge de l'outil. */
  abbr: string;
  title: () => string;
  short?: () => string;
  description: () => string;
  /** Mots en plus pour la recherche. */
  keywords?: string;
  isNew?: boolean;
  /** Types de fichiers acceptés, pour proposer l'outil quand on dépose un fichier. */
  accepts?: ('pdf' | 'image' | 'sheet' | 'docx' | 'any' | 'zip')[];
  Component: LazyExoticComponent<ComponentType>;
}

const load = <M,>(p: () => Promise<M>, name: keyof M, props?: Record<string, unknown>) =>
  lazy(() => p().then((m) => {
    const C = m[name] as unknown as ComponentType<Record<string, unknown>>;
    return { default: props ? () => <C {...props} /> : (C as ComponentType) };
  }));

/** Toutes les catégories, y compris l'espace Agenda (affiché à part, sous Accueil). */
export const ALL_CATEGORIES: Category[] = [
  { id: 'rh', num: '01', color: 'var(--coral)', title: () => tr('Espace RH', 'HR space'), description: () => tr('Bulletins par salarié, CV anonymes, courriers en série, dossiers, caviardage, signature et calculs RH.', 'Payslips per employee, anonymous CVs, mail merge, employee files, redaction, signature and HR calculations.') },
  { id: 'modeles', num: '02', color: 'var(--mint)', title: () => tr('Modèles', 'Templates'), description: () => tr('44 mails, lettres et documents RH prêts à remplir : recrutement, intégration, congés, discipline, départ, attestations.', '44 ready-to-fill HR emails, letters and documents.') },
  { id: 'agenda', num: '', color: 'var(--lavender)', title: () => tr('Agenda', 'Calendar'), description: () => tr('Votre agenda Outlook ou Gmail dans le logiciel, et les échéances RH calculées automatiquement.', 'Your Outlook or Gmail calendar, plus HR deadlines computed automatically.') },
  { id: 'organiser', num: '03', color: 'var(--yellow)', title: () => tr('Organiser', 'Organize'), description: () => tr('Fusionner, diviser, réordonner, extraire, pivoter et nettoyer les pages d’un PDF.', 'Merge, split, reorder, extract, rotate and clean up the pages of a PDF.') },
  { id: 'convertir', num: '04', color: 'var(--blue)', title: () => tr('Convertir', 'Convert'), description: () => tr('Transformer un PDF en Word, en images ou en texte, et des photos en PDF.', 'Turn a PDF into Word, images or text, and photos into a PDF.') },
  { id: 'modifier', num: '05', color: 'var(--mint)', title: () => tr('Modifier', 'Edit'), description: () => tr('Alléger, numéroter, ajouter un filigrane ou un en-tête, figer un formulaire.', 'Shrink, number, add a watermark or a header, lock a form.') },
  { id: 'images', num: '06', color: 'var(--lavender)', title: () => tr('Images', 'Images'), description: () => tr('Photos d’identité recadrées et photos nettoyées de leurs données cachées.', 'Cropped ID photos and photos cleaned of their hidden data.') },
  { id: 'securite', num: '07', color: 'var(--yellow)', title: () => tr('Fichiers et sécurité', 'Files and security'), description: () => tr('Verrouiller un fichier par mot de passe, effacer les infos cachées, ZIP et QR code.', 'Lock a file with a password, remove hidden info, ZIP and QR code.') },
];

export const TOOLS: Tool[] = [
  // 01 Espace RH
  { path: 'bulletins-de-paie', cat: 'rh', abbr: 'BP', accepts: ['pdf'], title: () => tr('Bulletins de paie par salarié', 'Payslips per employee'), short: () => tr('Bulletins', 'Payslips'), description: () => tr('Découpez le PDF de paie en un fichier par salarié, nommé automatiquement, avec mot de passe si besoin.', 'Split the payroll PDF into one file per employee, named automatically, with a password if needed.'), keywords: 'paie fiche salaire', Component: load(() => import('./tools/PayslipTool'), 'PayslipTool') },
  { path: 'transcription', cat: 'rh', abbr: 'TR', isNew: true, title: () => tr('Transcription d’entretien', 'Interview transcription'), short: () => tr('Transcription', 'Transcription'), description: () => tr('L’enregistrement d’un entretien devient du texte sur votre PC, puis un compte rendu clair, point par point.', 'Turn an interview recording into text, then a clear report.'), keywords: 'transcrire audio texte enregistrement entretien recrutement compte rendu resume dictee voix mp3', Component: load(() => import('./tools/TranscriptionTool'), 'TranscriptionTool') },
  { path: 'anonymiser-cv', cat: 'rh', abbr: 'AN', isNew: true, accepts: ['pdf'], title: () => tr('Anonymiser des CV', 'Anonymise CVs'), short: () => tr('CV anonymes', 'Anonymous CVs'), description: () => tr('Masquez nom, photo, âge, adresse et coordonnées de plusieurs CV d’un coup.', 'Hide name, photo, age, address and contact details of several CVs at once.'), keywords: 'recrutement candidat discrimination rgpd', Component: load(() => import('./tools/AnonymizeTool'), 'AnonymizeTool') },
  { path: 'courriers-en-serie', cat: 'rh', abbr: 'CS', isNew: true, accepts: ['sheet', 'docx'], title: () => tr('Courriers en série', 'Mail merge'), description: () => tr('Un modèle + un tableau Excel = un document par salarié : attestations, convocations, avenants.', 'One template + one Excel table = one document per employee: certificates, invitations, amendments.'), keywords: 'publipostage excel modele attestation convocation lettre', Component: load(() => import('./tools/MailMergeTool'), 'MailMergeTool') },
  { path: 'comparer', cat: 'rh', abbr: 'CO', isNew: true, accepts: ['pdf'], title: () => tr('Comparer deux versions', 'Compare two versions'), short: () => tr('Comparer', 'Compare'), description: () => tr('Voyez ce qui a changé entre deux versions d’un contrat ou du règlement intérieur.', 'See what changed between two versions of a contract or the company rules.'), keywords: 'difference contrat avenant reglement', Component: load(() => import('./tools/CompareTool'), 'CompareTool') },
  { path: 'dossier-salarie', cat: 'rh', abbr: 'DS', isNew: true, accepts: ['pdf', 'image'], title: () => tr('Dossier du salarié', 'Employee file'), short: () => tr('Dossier salarié', 'Employee file'), description: () => tr('Réunissez les pièces d’un salarié en un PDF avec sommaire cliquable et signets.', 'Gather an employee’s documents into one PDF with a clickable contents page and bookmarks.'), keywords: 'dossier personnel embauche pieces sommaire', Component: load(() => import('./tools/DossierTool'), 'DossierTool') },
  { path: 'remplir-formulaire', cat: 'rh', abbr: 'RF', isNew: true, accepts: ['pdf'], title: () => tr('Remplir un formulaire PDF', 'Fill in a PDF form'), short: () => tr('Remplir', 'Fill in'), description: () => tr('Tapez dans les cases d’un Cerfa ou d’un formulaire, ou écrivez où vous voulez sur un PDF.', 'Type into the boxes of a form, or write anywhere on a PDF.'), keywords: 'cerfa formulaire ecrire texte annoter', Component: load(() => import('./tools/FillFormTool'), 'FillFormTool') },
  { path: 'calculateurs-rh', cat: 'rh', abbr: 'CR', isNew: true, title: () => tr('Calculateurs RH', 'HR calculators'), short: () => tr('Calculateurs', 'Calculators'), description: () => tr('Ancienneté, préavis, indemnité légale de licenciement, congés payés, jours ouvrés.', 'Seniority, notice, legal severance pay, paid leave, working days.'), keywords: 'calcul anciennete preavis indemnite licenciement conges jours feries', Component: load(() => import('./tools/HrCalcTool'), 'HrCalcTool') },
  { path: 'caviarder', cat: 'rh', abbr: 'CV', accepts: ['pdf'], title: () => tr('Caviarder un document', 'Redact a document'), short: () => tr('Caviarder', 'Redact'), description: () => tr('Noircissez définitivement noms, salaires, n° de sécu… avant de transmettre un dossier.', 'Permanently black out names, salaries, ID numbers… before sharing a file.'), keywords: 'noircir masquer rgpd prudhommes', Component: load(() => import('./tools/RedactTool'), 'RedactTool') },
  { path: 'bordereau', cat: 'rh', abbr: 'BO', accepts: ['pdf', 'image'], title: () => tr('Bordereau de pièces', 'Exhibit list'), short: () => tr('Bordereau', 'Exhibits'), description: () => tr('Numérotez vos pièces et générez le bordereau pour un contentieux ou un contrôle.', 'Number your exhibits and generate the list for a dispute or an audit.'), keywords: 'pieces contentieux prudhommes tampon', Component: load(() => import('./tools/ExhibitsTool'), 'ExhibitsTool') },
  { path: 'signer', cat: 'rh', abbr: 'SI', accepts: ['pdf'], title: () => tr('Signer un PDF', 'Sign a PDF'), short: () => tr('Signer', 'Sign'), description: () => tr('Dessinez, écrivez ou importez votre signature et placez-la sur un contrat ou une attestation.', 'Draw, type or import your signature and place it on a contract or certificate.'), keywords: 'signature contrat', Component: load(() => import('./tools/SignTool'), 'SignTool') },
  { path: 'proteger', cat: 'rh', abbr: 'MP', accepts: ['pdf'], title: () => tr('Protéger par mot de passe', 'Password-protect'), short: () => tr('Protéger', 'Protect'), description: () => tr('Verrouillez un document confidentiel avec un mot de passe (AES-256).', 'Lock a confidential document with a password (AES-256).'), keywords: 'mot de passe chiffrer verrouiller', Component: load(() => import('./tools/ProtectTool'), 'ProtectTool') },

  // 02 Modèles
  { path: 'modeles/recrutement', cat: 'modeles', abbr: 'RE', isNew: true, title: () => tr('Recrutement', 'Recruitment'), description: () => tr('Candidatures, entretiens, réponses, promesse et proposition d’embauche.', 'Candidatures, entretiens, réponses, promesse et proposition d’embauche.'), keywords: 'modele template lettre mail courrier candidat candidature entretien embauche refus promesse references grille', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'recrutement' }) },
  { path: 'modeles/integration', cat: 'modeles', abbr: 'IN', isNew: true, title: () => tr('Intégration', 'Onboarding'), description: () => tr('Bienvenue, annonce d’arrivée, pièces à fournir, checklist et livret d’accueil.', 'Bienvenue, annonce d’arrivée, pièces à fournir, checklist et livret d’accueil.'), keywords: 'modele template lettre mail courrier onboarding accueil arrivee bienvenue livret checklist pieces', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'integration' }) },
  { path: 'modeles/contrat', cat: 'modeles', abbr: 'CT', isNew: true, title: () => tr('Contrat et période d’essai', 'Contract and probation'), description: () => tr('Renouvellement ou fin de période d’essai, avenant, renouvellement de CDD.', 'Renouvellement ou fin de période d’essai, avenant, renouvellement de CDD.'), keywords: 'modele template lettre mail courrier periode essai avenant cdd renouvellement contrat rupture', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'contrat' }) },
  { path: 'modeles/absences', cat: 'modeles', abbr: 'AB', isNew: true, title: () => tr('Absences et congés', 'Absences and leave'), description: () => tr('Congés, justificatifs, absence injustifiée, retour d’arrêt maladie.', 'Congés, justificatifs, absence injustifiée, retour d’arrêt maladie.'), keywords: 'modele template lettre mail courrier conges absence arret maladie justificatif abandon poste reprise mise en demeure', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'absences' }) },
  { path: 'modeles/suivi', cat: 'modeles', abbr: 'SU', isNew: true, title: () => tr('Suivi et entretiens', 'Reviews'), description: () => tr('Entretien annuel, entretien professionnel, visite médicale.', 'Entretien annuel, entretien professionnel, visite médicale.'), keywords: 'modele template lettre mail courrier entretien annuel professionnel evaluation visite medicale trame', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'suivi' }) },
  { path: 'modeles/discipline', cat: 'modeles', abbr: 'DI', isNew: true, title: () => tr('Discipline', 'Discipline'), description: () => tr('Rappel à l’ordre, avertissement, convocation, mise à pied.', 'Rappel à l’ordre, avertissement, convocation, mise à pied.'), keywords: 'modele template lettre mail courrier sanction avertissement mise a pied rappel ordre disciplinaire convocation', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'discipline' }) },
  { path: 'modeles/depart', cat: 'modeles', abbr: 'DE', isNew: true, title: () => tr('Départ', 'Leaving'), description: () => tr('Démission, préavis, licenciement, rupture conventionnelle, certificat de travail.', 'Démission, préavis, licenciement, rupture conventionnelle, certificat de travail.'), keywords: 'modele template lettre mail courrier demission licenciement rupture conventionnelle preavis certificat travail depart checklist', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'depart' }) },
  { path: 'modeles/attestations', cat: 'modeles', abbr: 'AT', isNew: true, title: () => tr('Attestations et vie courante', 'Certificates'), description: () => tr('Attestation employeur ou de salaire, note au personnel, réunion du CSE.', 'Attestation employeur ou de salaire, note au personnel, réunion du CSE.'), keywords: 'modele template lettre mail courrier attestation employeur salaire note personnel cse reunion', Component: load(() => import('./tools/TemplatesTool'), 'TemplatesTool', { group: 'attestations' }) },

  // 03 Agenda
  { path: 'agenda', cat: 'agenda', abbr: 'AG', isNew: true, title: () => tr('Mon agenda', 'My calendar'), short: () => tr('Mon agenda', 'My calendar'), description: () => tr('Votre agenda Outlook ou Gmail dans le logiciel : consultez, ajoutez et supprimez vos rendez-vous, avec vos échéances RH.', 'Your Outlook or Gmail calendar: view, add and delete events, with HR deadlines.'), keywords: 'calendrier rendez-vous outlook gmail google agenda planning', Component: load(() => import('./tools/AgendaTool'), 'AgendaTool') },
  { path: 'veille', cat: 'agenda', abbr: 'VE', isNew: true, title: () => tr('Actualités RH', 'HR news'), description: () => tr('L’actualité RH de vos sources (sites officiels, presse, blogs, YouTube), à lire dans le logiciel, avec recherche et favoris.', 'HR news from your sources, read in the app.'), keywords: 'veille actualite news nouveautes juridique droit du travail youtube blog presse rss', Component: load(() => import('./tools/VeilleTool'), 'VeilleTool') },
  { path: 'recherche', cat: 'agenda', abbr: 'RA', isNew: true, title: () => tr('Recherche approfondie', 'In-depth research'), description: () => tr('Un cas précis ? Décrivez-le avec le contexte de l’entreprise : textes, jurisprudence, convention collective et dossier rédigé, noms protégés.', 'Research a specific HR case.'), keywords: 'recherche cas juridique jurisprudence convention collective legifrance dossier ia question', Component: load(() => import('./tools/ResearchTool'), 'ResearchTool') },
  { path: 'reglages', cat: 'agenda', abbr: 'RG', title: () => tr('Réglages', 'Settings'), description: () => tr('IA incluse sur votre PC, abonnement Claude ou ChatGPT, transcription.', 'AI settings.'), keywords: 'reglages parametres ia intelligence artificielle cle api claude chatgpt modele', Component: load(() => import('./tools/AiSettingsTool'), 'AiSettingsTool') },
  { path: 'echeances', cat: 'agenda', abbr: 'EC', isNew: true, title: () => tr('Échéances RH', 'HR deadlines'), description: () => tr('Fins de période d’essai et de CDD, entretiens professionnels, visites médicales : calculés pour chaque salarié.', 'Probation and fixed-term ends, reviews, medical visits: computed for each employee.'), keywords: 'echeance rappel periode essai cdd entretien professionnel visite medicale alerte date', Component: load(() => import('./tools/AgendaTool'), 'DeadlinesTool') },

  // 04 Organiser
  { path: 'fusionner', cat: 'organiser', abbr: 'FU', accepts: ['pdf'], title: () => tr('Fusionner PDF', 'Merge PDF'), description: () => tr('Combinez plusieurs PDF et placez chaque page où vous voulez.', 'Combine several PDFs and place every page where you want.'), keywords: 'assembler combiner joindre', Component: load(() => import('./tools/MergeTool'), 'MergeTool') },
  { path: 'diviser', cat: 'organiser', abbr: 'DI', accepts: ['pdf'], title: () => tr('Diviser PDF', 'Split PDF'), description: () => tr('Séparez un PDF en plusieurs fichiers, par plages ou page par page.', 'Split a PDF into several files, by ranges or page by page.'), keywords: 'separer couper', Component: load(() => import('./tools/SplitTool'), 'SplitTool') },
  { path: 'organiser', cat: 'organiser', abbr: 'OR', isNew: true, accepts: ['pdf'], title: () => tr('Organiser les pages', 'Organize pages'), short: () => tr('Organiser', 'Organize'), description: () => tr('Réordonnez, supprimez, dupliquez ou tournez les pages, en miniatures.', 'Reorder, delete, duplicate or rotate pages, as thumbnails.'), keywords: 'reordonner supprimer pages dupliquer ordre', Component: load(() => import('./tools/MergeTool'), 'MergeTool', { mode: 'organize' }) },
  { path: 'extraire', cat: 'organiser', abbr: 'EX', isNew: true, accepts: ['pdf'], title: () => tr('Extraire des pages', 'Extract pages'), short: () => tr('Extraire', 'Extract'), description: () => tr('Gardez seulement certaines pages dans un nouveau PDF.', 'Keep only some pages in a new PDF.'), keywords: 'garder pages selection', Component: load(() => import('./tools/PageTools'), 'ExtractTool') },
  { path: 'pages-blanches', cat: 'organiser', abbr: 'PB', isNew: true, accepts: ['pdf'], title: () => tr('Supprimer les pages blanches', 'Remove blank pages'), short: () => tr('Pages blanches', 'Blank pages'), description: () => tr('Repérez et retirez les pages vides d’un scan recto verso.', 'Find and remove the empty pages of a double-sided scan.'), keywords: 'vide scan recto verso', Component: load(() => import('./tools/BlankPagesTool'), 'BlankPagesTool') },
  { path: 'pivoter', cat: 'organiser', abbr: 'PI', accepts: ['pdf'], title: () => tr('Pivoter PDF', 'Rotate PDF'), short: () => tr('Pivoter', 'Rotate'), description: () => tr('Tournez toutes les pages ou seulement celles à l’envers.', 'Rotate all pages or only the upside-down ones.'), keywords: 'tourner rotation', Component: load(() => import('./tools/RotateTool'), 'RotateTool') },

  // 03 Convertir
  { path: 'pdf-en-word', cat: 'convertir', abbr: 'WD', accepts: ['pdf'], title: () => tr('PDF en Word', 'PDF to Word'), description: () => tr('Transformez un PDF en document Word modifiable, avec la même mise en page.', 'Turn a PDF into an editable Word document with the same layout.'), keywords: 'docx convertir modifier', Component: load(() => import('./tools/WordTool'), 'WordTool') },
  { path: 'images-en-pdf', cat: 'convertir', abbr: 'IP', accepts: ['image'], title: () => tr('Images en PDF', 'Images to PDF'), short: () => tr('Images → PDF', 'Images → PDF'), description: () => tr('Réunissez vos photos JPG ou PNG dans un seul PDF.', 'Combine your JPG or PNG photos into a single PDF.'), keywords: 'photo jpg png scan', Component: load(() => import('./tools/ImagesToPdfTool'), 'ImagesToPdfTool') },
  { path: 'pdf-en-images', cat: 'convertir', abbr: 'PJ', accepts: ['pdf'], title: () => tr('PDF en images', 'PDF to images'), short: () => tr('PDF → Images', 'PDF → Images'), description: () => tr('Transformez chaque page en image JPG ou PNG.', 'Turn every page into a JPG or PNG image.'), keywords: 'jpg png photo', Component: load(() => import('./tools/PdfToImagesTool'), 'PdfToImagesTool') },
  { path: 'pdf-en-texte', cat: 'convertir', abbr: 'TX', isNew: true, accepts: ['pdf'], title: () => tr('PDF en texte', 'PDF to text'), short: () => tr('PDF → Texte', 'PDF → Text'), description: () => tr('Récupérez tout le texte d’un PDF pour le copier-coller.', 'Get all the text of a PDF to copy and paste it.'), keywords: 'txt copier extraire texte', Component: load(() => import('./tools/PageTools'), 'PdfTextTool') },

  // 04 Modifier
  { path: 'compresser', cat: 'modifier', abbr: 'CP', accepts: ['pdf'], title: () => tr('Compresser PDF', 'Compress PDF'), short: () => tr('Compresser', 'Compress'), description: () => tr('Réduisez le poids de votre PDF pour l’envoyer plus facilement.', 'Make your PDF smaller so it is easier to send.'), keywords: 'reduire alleger poids taille', Component: load(() => import('./tools/CompressTool'), 'CompressTool') },
  { path: 'numeroter', cat: 'modifier', abbr: 'NU', accepts: ['pdf'], title: () => tr('Numéroter les pages', 'Add page numbers'), short: () => tr('Numéroter', 'Numbers'), description: () => tr('Ajoutez des numéros de page où vous voulez.', 'Add page numbers wherever you want.'), keywords: 'numero pagination', Component: load(() => import('./tools/NumbersTool'), 'NumbersTool') },
  { path: 'filigrane', cat: 'modifier', abbr: 'FI', accepts: ['pdf', 'image'], title: () => tr('Filigrane', 'Watermark'), description: () => tr('Écrivez « CONFIDENTIEL » ou un autre texte sur un PDF ou une photo.', 'Write "CONFIDENTIAL" or another text on a PDF or a photo.'), keywords: 'confidentiel copie tampon', Component: load(() => import('./tools/WatermarkTool'), 'WatermarkTool') },
  { path: 'en-tete-pied-de-page', cat: 'modifier', abbr: 'EP', isNew: true, accepts: ['pdf'], title: () => tr('En-tête et pied de page', 'Header and footer'), short: () => tr('En-tête', 'Header'), description: () => tr('Ajoutez « Confidentiel », la date ou le numéro de page en haut ou en bas de chaque page.', 'Add "Confidential", the date or the page number at the top or bottom of every page.'), keywords: 'entete pied confidentiel date', Component: load(() => import('./tools/PageTools'), 'HeaderFooterTool') },
  { path: 'aplatir', cat: 'modifier', abbr: 'AP', isNew: true, accepts: ['pdf'], title: () => tr('Figer un formulaire rempli', 'Lock a filled-in form'), short: () => tr('Figer un formulaire', 'Lock a form'), description: () => tr('Figez les champs remplis pour qu’on ne puisse plus les modifier.', 'Lock filled-in fields so they can no longer be changed.'), keywords: 'figer formulaire archiver aplatir flatten', Component: load(() => import('./tools/PageTools'), 'FlattenTool') },

  // 05 Images
  { path: 'photos-identite', cat: 'images', abbr: 'PH', isNew: true, accepts: ['image'], title: () => tr('Photos d’identité', 'ID photos'), short: () => tr('Photos', 'Photos'), description: () => tr('Recadrez en rond, en carré ou au format identité, floutez le fond et allégez vos photos.', 'Crop to round, square or ID format, blur the background and shrink your photos.'), keywords: 'trombinoscope badge flou flouter fond arriere-plan cv portrait recadrer redimensionner rond carre avatar', Component: load(() => import('./tools/ImageTools'), 'PhotosTool') },
  { path: 'nettoyer-photos', cat: 'images', abbr: 'NP', isNew: true, accepts: ['image'], title: () => tr('Nettoyer les photos', 'Clean photos'), short: () => tr('Nettoyer photos', 'Clean photos'), description: () => tr('Retirez le lieu GPS, l’appareil et la date cachés dans une photo.', 'Remove the GPS location, device and date hidden in a photo.'), keywords: 'exif gps metadonnees localisation', Component: load(() => import('./tools/ImageTools'), 'ExifTool') },

  // 06 Fichiers et sécurité
  { path: 'chiffrer-fichier', cat: 'securite', abbr: 'CH', isNew: true, accepts: ['any'], title: () => tr('Verrouiller un fichier', 'Lock a file'), short: () => tr('Verrouiller un fichier', 'Lock a file'), description: () => tr('Protégez par mot de passe n’importe quel fichier : Excel de paie, export, archive.', 'Password-protect any file: payroll Excel, export, archive.'), keywords: 'mot de passe excel securiser aes chiffrer crypter', Component: load(() => import('./tools/FileTools'), 'EncryptTool') },
  { path: 'metadonnees', cat: 'securite', abbr: 'MD', isNew: true, accepts: ['pdf'], title: () => tr('Effacer les infos cachées', 'Remove hidden info'), short: () => tr('Infos cachées', 'Hidden info'), description: () => tr('Effacez l’auteur, le logiciel et l’historique cachés dans un PDF.', 'Erase the author, software and history hidden in a PDF.'), keywords: 'auteur proprietes cache nettoyer metadonnees', Component: load(() => import('./tools/PageTools'), 'MetadataTool') },
  { path: 'zip', cat: 'securite', abbr: 'ZI', isNew: true, accepts: ['zip', 'any'], title: () => tr('Créer ou ouvrir un ZIP', 'Create or open a ZIP'), short: () => 'ZIP', description: () => tr('Regroupez plusieurs fichiers en une pièce jointe, ou ouvrez un ZIP reçu.', 'Bundle several files into one attachment, or open a ZIP you received.'), keywords: 'archive compresser dossier extraire', Component: load(() => import('./tools/FileTools'), 'ZipTool') },
  { path: 'qr-code', cat: 'securite', abbr: 'QR', isNew: true, title: () => tr('QR code', 'QR code'), description: () => tr('Un QR code vers un lien, le Wi-Fi ou le contact RH, à imprimer en affiche.', 'A QR code to a link, the Wi-Fi or the HR contact, printable as a poster.'), keywords: 'qrcode affiche wifi lien livret accueil', Component: load(() => import('./tools/FileTools'), 'QrTool') },
];

export const toolByPath = (p: string) => TOOLS.find((t) => t.path === p) ?? TOOLS.find((t) => t.path.includes('/') && p.startsWith(t.path + '/'));
/** Nombre d'outils, sans compter les rubriques de modèles. */
export const TOOL_COUNT = TOOLS.filter((t) => t.cat !== 'modeles' && t.cat !== 'agenda').length;
export const TEMPLATE_COUNT = 44;

/** Catégories listées dans la barre latérale (l'Agenda a ses propres liens sous Accueil). */
export const CATEGORIES: Category[] = ALL_CATEGORIES.filter((c) => c.id !== 'agenda');
export const catById = (id: CatId) => ALL_CATEGORIES.find((c) => c.id === id)!;
export const toolsIn = (id: CatId) => TOOLS.filter((t) => t.cat === id);

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Recherche tolérante (accents, majuscules) dans les titres, descriptions et mots-clés. */
export function searchTools(q: string) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return TOOLS.map((t) => {
    const title = fold(t.title());
    const hay = `${title} ${fold(t.description())} ${fold(t.keywords ?? '')} ${fold(catById(t.cat).title())}`;
    if (!words.every((w) => hay.includes(w))) return null;
    const score = words.reduce((s, w) => s + (title.startsWith(w) ? 3 : title.includes(w) ? 2 : 1), 0);
    return { t, score };
  })
    .filter((x): x is { t: Tool; score: number } => !!x)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.t);
}
