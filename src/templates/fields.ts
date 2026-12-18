/**
 * Champs des modèles : libellé, type et regroupement.
 * Dans le texte d'un modèle, un champ s'écrit {cle}. L'éditeur l'affiche
 * sous la forme «Libellé» pour qu'on puisse modifier le texte sans code.
 */

export type FieldType = 'text' | 'textarea' | 'date' | 'day' | 'time' | 'number' | 'select' | 'email';

export interface FieldDef {
  label: string;
  type?: FieldType;
  options?: string[];
  placeholder?: string;
  /** Champs « Mon entreprise » : retenus d'un modèle à l'autre. */
  company?: boolean;
}

export const FIELDS: Record<string, FieldDef> = {
  // Mon entreprise (mémorisés)
  entreprise: { label: 'Entreprise', company: true, placeholder: 'Société Exemple SAS' },
  adresse_entreprise: { label: 'Adresse de l’entreprise', type: 'textarea', company: true, placeholder: '12 rue de la Paix\n75002 Paris' },
  ville: { label: 'Ville (lieu de signature)', company: true, placeholder: 'Paris' },
  signataire: { label: 'Signataire', company: true, placeholder: 'Camille Martin' },
  fonction_signataire: { label: 'Fonction du signataire', company: true, placeholder: 'Responsable RH' },
  email_rh: { label: 'E-mail RH', type: 'email', company: true, placeholder: 'rh@exemple.fr' },
  tel_rh: { label: 'Téléphone RH', company: true, placeholder: '01 23 45 67 89' },

  // La personne
  civilite: { label: 'Civilité', type: 'select', options: ['Madame', 'Monsieur'] },
  prenom: { label: 'Prénom' },
  nom: { label: 'Nom' },
  adresse_salarie: { label: 'Adresse du salarié', type: 'textarea', placeholder: '5 avenue des Lilas\n69003 Lyon' },
  poste: { label: 'Poste' },
  service: { label: 'Service' },
  manager: { label: 'Manager' },
  type_contrat: { label: 'Type de contrat', type: 'select', options: ['CDI', 'CDD', 'contrat d’apprentissage', 'contrat de professionnalisation', 'stage'] },

  // Dates et lieux
  date_courrier: { label: 'Date du courrier', type: 'date' },
  date_entretien: { label: 'Date de l’entretien', type: 'day' },
  heure_entretien: { label: 'Heure de l’entretien', type: 'time' },
  lieu_entretien: { label: 'Lieu de l’entretien', placeholder: 'Bureau RH, 2e étage' },
  date_embauche: { label: 'Date d’entrée', type: 'date' },
  date_arrivee: { label: 'Date d’arrivée', type: 'day' },
  heure_arrivee: { label: 'Heure d’arrivée', type: 'time' },
  date_sortie: { label: 'Date de sortie', type: 'date' },
  date_debut: { label: 'Date de début', type: 'date' },
  date_fin: { label: 'Date de fin', type: 'date' },
  date_reponse: { label: 'Réponse attendue avant le', type: 'date' },
  date_limite: { label: 'Date limite', type: 'date' },

  // Divers
  remuneration: { label: 'Rémunération', placeholder: '32 000 € bruts annuels' },
  duree_essai: { label: 'Durée de la période d’essai', placeholder: '2 mois' },
  lieu_travail: { label: 'Lieu de travail' },
  motif: { label: 'Faits reprochés / motif', type: 'textarea' },
  date_faits: { label: 'Date des faits', type: 'date' },
  duree_preavis: { label: 'Durée du préavis', placeholder: '1 mois' },
  contact_arrivee: { label: 'Personne qui accueille' },
  documents: { label: 'Documents joints', type: 'textarea' },
  sujet: { label: 'Sujet', type: 'textarea' },
};

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « 2027-01-05 » → « 5 janvier 2027 » (ou « mardi 5 janvier 2027 »). */
export function formatDate(iso: string, withDay = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const day = d.getDate() === 1 ? '1er' : String(d.getDate());
  return `${withDay ? DAYS[d.getDay()] + ' ' : ''}${day} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** « 14:30 » → « 14 h 30 ». */
export function formatTime(t: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return t;
  return m[2] === '00' ? `${+m[1]} h` : `${+m[1]} h ${m[2]}`;
}

export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
