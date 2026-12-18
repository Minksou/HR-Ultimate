/**
 * Bibliothèque de modèles RH (mails, lettres, documents).
 *
 * Mise en forme du texte : une ligne vide sépare les paragraphes,
 * « ## » commence un intertitre, « - » une puce, « [ ] » une case à cocher.
 * Les champs s'écrivent {cle} (voir fields.ts).
 *
 * Ces modèles sont indicatifs : la convention collective ou un accord
 * d'entreprise peuvent prévoir d'autres délais ou mentions.
 */
import type { FieldDef } from './fields';

export type Kind = 'mail' | 'lettre' | 'document';

export type GroupId = 'recrutement' | 'integration' | 'contrat' | 'absences' | 'suivi' | 'discipline' | 'depart' | 'attestations';

export interface Template {
  id: string;
  group: GroupId;
  kind: Kind;
  title: string;
  description: string;
  /** Objet du mail ou de la lettre. */
  subject?: string;
  body: string;
  /** Lettre : ajoute « Lettre recommandée avec AR ou remise en main propre contre décharge ». */
  recommande?: boolean;
  /** Champs propres à ce modèle (libellé, type). */
  fields?: Record<string, FieldDef>;
  /** Point d'attention juridique affiché au-dessus de l'éditeur. */
  note?: string;
}

export const GROUPS: { id: GroupId; title: string; abbr: string; description: string; keywords: string }[] = [
  { id: 'recrutement', title: 'Recrutement', abbr: 'RE', description: 'Candidatures, entretiens, réponses, promesse et proposition d’embauche.', keywords: 'candidat candidature entretien embauche refus promesse references' },
  { id: 'integration', title: 'Intégration', abbr: 'IN', description: 'Bienvenue, annonce d’arrivée, pièces à fournir, checklist et livret d’accueil.', keywords: 'onboarding accueil arrivee bienvenue livret checklist' },
  { id: 'contrat', title: 'Contrat et période d’essai', abbr: 'CT', description: 'Renouvellement ou fin de période d’essai, avenant, renouvellement de CDD.', keywords: 'periode essai avenant cdd renouvellement contrat' },
  { id: 'absences', title: 'Absences et congés', abbr: 'AB', description: 'Congés, justificatifs, absence injustifiée, retour d’arrêt maladie.', keywords: 'conges absence arret maladie justificatif abandon de poste reprise' },
  { id: 'suivi', title: 'Suivi et entretiens', abbr: 'SU', description: 'Entretien annuel, entretien professionnel, visite médicale.', keywords: 'entretien annuel professionnel evaluation visite medicale' },
  { id: 'discipline', title: 'Discipline', abbr: 'DI', description: 'Rappel à l’ordre, avertissement, convocation, mise à pied.', keywords: 'sanction avertissement mise a pied rappel ordre disciplinaire' },
  { id: 'depart', title: 'Départ', abbr: 'DE', description: 'Démission, préavis, licenciement, rupture conventionnelle, certificat de travail.', keywords: 'demission licenciement rupture conventionnelle preavis certificat travail depart' },
  { id: 'attestations', title: 'Attestations et vie courante', abbr: 'AT', description: 'Attestation employeur ou de salaire, note au personnel, réunion du CSE.', keywords: 'attestation employeur salaire note personnel cse reunion' },
];

export const TEMPLATES: Template[] = [
  // ───────────── 1. Recrutement ─────────────
  {
    id: 'accuse-candidature', group: 'recrutement', kind: 'mail',
    title: 'Accusé de réception de candidature',
    description: 'Confirmer au candidat que sa candidature a bien été reçue.',
    subject: 'Votre candidature au poste de {poste}',
    body: `Bonjour {prenom} {nom},

Nous avons bien reçu votre candidature au poste de {poste} et nous vous remercions de l’intérêt que vous portez à {entreprise}.

Votre dossier va être étudié avec attention. Si votre profil correspond à nos attentes, nous reviendrons vers vous d’ici le {date_reponse} pour convenir d’un entretien.

Bien cordialement,`,
  },
  {
    id: 'invitation-entretien', group: 'recrutement', kind: 'mail',
    title: 'Invitation à un entretien',
    description: 'Proposer une date d’entretien d’embauche au candidat.',
    subject: 'Entretien pour le poste de {poste}',
    body: `Bonjour {prenom} {nom},

Votre candidature au poste de {poste} a retenu notre attention et nous serions ravis de vous rencontrer.

Nous vous proposons un entretien le {date_entretien} à {heure_entretien}, à l’adresse suivante : {lieu_entretien}.

Vous rencontrerez {manager}. L’entretien durera environ {duree}.

Merci de nous confirmer votre présence en répondant à ce message. Si ce créneau ne vous convient pas, n’hésitez pas à nous proposer d’autres disponibilités.

Bien cordialement,`,
    fields: { duree: { label: 'Durée de l’entretien', placeholder: '1 heure' }, manager: { label: 'Personne rencontrée' } },
  },
  {
    id: 'refus-candidature', group: 'recrutement', kind: 'mail',
    title: 'Réponse négative après candidature',
    description: 'Refuser une candidature sans entretien, avec tact.',
    subject: 'Votre candidature au poste de {poste}',
    body: `Bonjour {prenom} {nom},

Nous vous remercions pour l’intérêt que vous portez à {entreprise} et pour votre candidature au poste de {poste}.

Après une étude attentive de votre dossier, nous sommes au regret de vous informer que nous ne pouvons pas y donner une suite favorable. Ce choix ne remet pas en cause la qualité de votre parcours.

Avec votre accord, nous conservons votre candidature afin de pouvoir vous recontacter si une opportunité correspondant à votre profil se présentait.

Nous vous souhaitons pleine réussite dans vos recherches.

Bien cordialement,`,
  },
  {
    id: 'refus-apres-entretien', group: 'recrutement', kind: 'mail',
    title: 'Réponse négative après entretien',
    description: 'Annoncer au candidat rencontré qu’il n’est pas retenu.',
    subject: 'Suite à notre entretien pour le poste de {poste}',
    body: `Bonjour {prenom} {nom},

Nous vous remercions pour le temps que vous nous avez accordé lors de notre entretien du {date_entretien}.

Nous avons rencontré plusieurs candidats aux profils de grande qualité et, après réflexion, nous avons choisi de retenir une candidature plus proche de nos besoins actuels.

Nous avons apprécié notre échange et vous souhaitons pleine réussite pour la suite de votre parcours.

Bien cordialement,`,
    fields: { date_entretien: { label: 'Date de l’entretien', type: 'date' } },
  },
  {
    id: 'demande-references', group: 'recrutement', kind: 'mail',
    title: 'Demande de références',
    description: 'Contacter un ancien employeur avec l’accord du candidat.',
    subject: 'Demande de références concernant {prenom} {nom}',
    body: `Bonjour {nom_referent},

{prenom} {nom} est actuellement candidat(e) au poste de {poste} au sein de {entreprise} et nous a communiqué vos coordonnées, avec son accord, en tant que référent.

Accepteriez-vous de nous consacrer une quinzaine de minutes, par téléphone, pour échanger sur votre collaboration ? Nos questions porteraient sur les missions confiées, la manière de travailler et les points forts observés.

Vous pouvez me joindre au {tel_rh} ou m’indiquer vos disponibilités en réponse à ce message.

Je vous remercie par avance pour votre aide.

Bien cordialement,`,
    fields: { nom_referent: { label: 'Nom du référent', placeholder: 'Madame Durand' } },
  },
  {
    id: 'promesse-embauche', group: 'recrutement', kind: 'lettre',
    title: 'Promesse d’embauche',
    description: 'Engagement écrit à embaucher, avec les éléments essentiels du contrat.',
    subject: 'Promesse d’embauche',
    recommande: true,
    note: 'Une promesse qui précise le poste, la rémunération et la date d’entrée engage l’entreprise dès que le candidat l’accepte. Ne l’envoyez que lorsque la décision est définitive.',
    body: `{civilite},

Suite à nos différents entretiens, nous avons le plaisir de vous confirmer notre engagement à vous embaucher au sein de {entreprise}, aux conditions suivantes :

- Poste : {poste}
- Type de contrat : {type_contrat}
- Date d’entrée : {date_debut}
- Lieu de travail : {lieu_travail}
- Rémunération : {remuneration}
- Durée du travail : {duree_travail}
- Période d’essai : {duree_essai}

Le contrat de travail reprenant ces éléments vous sera remis au plus tard le jour de votre arrivée.

Nous vous remercions de nous retourner un exemplaire de ce courrier, daté et signé avec la mention « Bon pour accord », avant le {date_reponse}. Passé ce délai, cette proposition sera considérée comme caduque.

Nous nous réjouissons de vous accueillir prochainement et vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: { duree_travail: { label: 'Durée du travail', placeholder: '35 heures par semaine' } },
  },
  {
    id: 'proposition-embauche', group: 'recrutement', kind: 'mail',
    title: 'Proposition d’embauche',
    description: 'Annoncer la bonne nouvelle et proposer les conditions par mail.',
    subject: 'Proposition d’embauche – {poste}',
    body: `Bonjour {prenom},

J’ai le plaisir de vous annoncer que votre candidature au poste de {poste} a été retenue !

Voici les conditions que nous vous proposons :

- Type de contrat : {type_contrat}
- Date d’arrivée envisagée : {date_debut}
- Rémunération : {remuneration}
- Lieu de travail : {lieu_travail}

Pouvez-vous me faire part de votre réponse avant le {date_reponse} ? Je reste à votre disposition pour toute question, par mail ou au {tel_rh}.

Au plaisir de vous compter bientôt parmi nous,`,
  },
  {
    id: 'grille-entretien', group: 'recrutement', kind: 'document',
    title: 'Grille d’évaluation d’entretien',
    description: 'Trame pour noter un candidat de façon homogène.',
    subject: 'Grille d’évaluation – {poste}',
    body: `Candidat : {prenom} {nom}
Poste : {poste}
Date de l’entretien : {date_entretien}
Évaluateur : {manager}

## Notation (de 1 à 5)

- Compréhension du poste et motivation : ___ / 5
- Compétences techniques : ___ / 5
- Expérience en lien avec le poste : ___ / 5
- Communication et aisance relationnelle : ___ / 5
- Organisation et autonomie : ___ / 5
- Adéquation avec l’équipe et les valeurs : ___ / 5

Total : ___ / 30

## Points forts

______________________________________________

## Points de vigilance

______________________________________________

## Avis

[ ] Favorable   [ ] À revoir   [ ] Défavorable

Commentaire : ______________________________________________`,
    fields: { date_entretien: { label: 'Date de l’entretien', type: 'date' }, manager: { label: 'Évaluateur' } },
  },

  // ───────────── 2. Intégration ─────────────
  {
    id: 'bienvenue', group: 'integration', kind: 'mail',
    title: 'Bienvenue avant l’arrivée',
    description: 'Le programme du premier jour, envoyé quelques jours avant.',
    subject: 'Bienvenue chez {entreprise} ! Votre premier jour',
    body: `Bonjour {prenom},

Toute l’équipe se réjouit de vous accueillir le {date_arrivee} !

Voici quelques informations pour bien préparer votre premier jour :

- Heure d’arrivée : {heure_arrivee}
- Adresse : {lieu_travail}
- Vous serez accueilli(e) par : {contact_arrivee}
- Au programme : {programme}

Pensez à apporter les documents demandés pour votre dossier administratif s’ils ne nous ont pas encore été transmis.

Si vous avez la moindre question d’ici là, je reste joignable au {tel_rh}.

À très bientôt,`,
    fields: { programme: { label: 'Programme du 1er jour', type: 'textarea', placeholder: 'accueil, visite des locaux, remise du matériel, déjeuner avec l’équipe' } },
  },
  {
    id: 'annonce-arrivee', group: 'integration', kind: 'mail',
    title: 'Annonce d’arrivée à l’équipe',
    description: 'Présenter le nouveau collaborateur à ses collègues.',
    subject: 'Bienvenue à {prenom} {nom} !',
    body: `Bonjour à toutes et à tous,

J’ai le plaisir de vous annoncer l’arrivée de {prenom} {nom} le {date_arrivee}, au poste de {poste} au sein du service {service}.

{presentation}

N’hésitez pas à passer lui dire bonjour et à lui réserver le meilleur accueil !

Bien cordialement,`,
    fields: { presentation: { label: 'Quelques mots de présentation', type: 'textarea', placeholder: 'Après 5 ans chez…, il/elle rejoint l’équipe pour…' } },
  },
  {
    id: 'pieces-embauche', group: 'integration', kind: 'document',
    title: 'Liste des pièces à fournir à l’embauche',
    description: 'Les documents à demander au nouveau salarié.',
    subject: 'Documents à fournir pour votre embauche',
    body: `Nom : {prenom} {nom}
Date d’entrée : {date_embauche}

Merci de nous transmettre les documents suivants avant le {date_limite} :

[ ] Copie d’une pièce d’identité en cours de validité (ou titre de séjour autorisant à travailler)
[ ] Copie de la carte Vitale ou attestation de droits à l’Assurance maladie
[ ] Relevé d’identité bancaire (RIB)
[ ] Justificatif de domicile récent
[ ] Copie des diplômes ou certificats exigés pour le poste
[ ] Copie du permis de conduire (si le poste le demande)
[ ] Coordonnées d’une personne à prévenir en cas d’urgence
[ ] Justificatif de mutuelle si vous demandez une dispense d’adhésion

Ces documents sont utilisés uniquement pour la gestion de votre dossier et conservés de façon confidentielle.

Contact : {signataire}, {email_rh}`,
  },
  {
    id: 'checklist-integration', group: 'integration', kind: 'document',
    title: 'Checklist d’intégration',
    description: 'Tout ce qu’il faut préparer avant, le jour J et le premier mois.',
    subject: 'Checklist d’intégration – {prenom} {nom}',
    body: `Salarié : {prenom} {nom}
Poste : {poste} – Service : {service}
Date d’arrivée : {date_embauche}
Manager : {manager}

## Avant l’arrivée

[ ] Contrat de travail préparé et signé
[ ] Déclaration préalable à l’embauche (DPAE) effectuée
[ ] Poste de travail, matériel et accès informatiques prêts
[ ] Badge, clés et carte de parking commandés
[ ] Mail de bienvenue envoyé
[ ] Équipe informée de l’arrivée

## Le premier jour

[ ] Accueil et visite des locaux
[ ] Présentation à l’équipe et aux interlocuteurs clés
[ ] Remise du matériel et du livret d’accueil
[ ] Consignes de sécurité et règlement intérieur
[ ] Documents administratifs collectés

## Le premier mois

[ ] Inscription à la mutuelle et à la prévoyance
[ ] Visite d’information et de prévention organisée
[ ] Point d’étape avec le manager à 15 jours
[ ] Point d’étape RH à un mois
[ ] Bilan avant la fin de la période d’essai`,
  },
  {
    id: 'livret-accueil', group: 'integration', kind: 'document',
    title: 'Livret d’accueil (trame)',
    description: 'La structure d’un livret d’accueil à compléter.',
    subject: 'Bienvenue chez {entreprise}',
    body: `## Le mot de bienvenue

Bienvenue chez {entreprise} ! Ce livret rassemble les informations utiles pour bien démarrer.

## Qui sommes-nous ?

{presentation}

## Vos interlocuteurs

- Ressources humaines : {signataire}, {email_rh}, {tel_rh}
- Votre manager : à compléter
- Informatique : à compléter

## Infos pratiques

- Horaires : à compléter
- Accès et parking : à compléter
- Restauration : à compléter
- Télétravail : à compléter

## Votre rémunération et vos avantages

- Date de versement du salaire : à compléter
- Mutuelle et prévoyance : à compléter
- Tickets restaurant, transport : à compléter

## Congés et absences

- Comment poser vos congés : à compléter
- En cas d’arrêt maladie, prévenez votre manager et envoyez l’arrêt sous 48 heures.

## Sécurité

- Consignes d’évacuation et numéros d’urgence : à compléter
- Règlement intérieur : disponible auprès des RH`,
    fields: { presentation: { label: 'Présentation de l’entreprise', type: 'textarea' } },
  },

  // ───────────── 3. Contrat et période d'essai ─────────────
  {
    id: 'renouvellement-essai', group: 'contrat', kind: 'lettre',
    title: 'Renouvellement de la période d’essai',
    description: 'Proposer le renouvellement, avec accord écrit du salarié.',
    subject: 'Renouvellement de votre période d’essai',
    recommande: true,
    note: 'Le renouvellement n’est possible que si un accord de branche étendu le prévoit et si le contrat le mentionne. Il doit être proposé et accepté par écrit avant la fin de la période d’essai initiale.',
    body: `{civilite},

Vous avez rejoint notre entreprise le {date_embauche} en qualité de {poste}. Votre période d’essai initiale prend fin le {date_fin}.

Conformément à votre contrat de travail et à l’accord de branche applicable, nous vous proposons de renouveler cette période d’essai pour une durée de {duree_essai}, soit jusqu’au {nouvelle_fin}.

Ce renouvellement nous permettra de poursuivre l’évaluation de vos compétences sur {objectif}.

Ce renouvellement ne peut intervenir qu’avec votre accord. Si vous l’acceptez, merci de nous retourner un exemplaire de ce courrier, daté et signé, précédé de la mention manuscrite « Bon pour accord pour le renouvellement de la période d’essai », avant le {date_reponse}.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.

Fait à {ville}, le ____________

Signature du salarié, précédée de la mention « Bon pour accord » :`,
    fields: {
      date_fin: { label: 'Fin de la période d’essai initiale', type: 'date' },
      nouvelle_fin: { label: 'Nouvelle date de fin', type: 'date' },
      duree_essai: { label: 'Durée du renouvellement', placeholder: '2 mois' },
      objectif: { label: 'Ce qui reste à évaluer', placeholder: 'la gestion autonome des dossiers clients' },
    },
  },
  {
    id: 'fin-essai-employeur', group: 'contrat', kind: 'lettre',
    title: 'Fin de période d’essai (employeur)',
    description: 'Mettre fin au contrat pendant la période d’essai.',
    subject: 'Rupture de votre période d’essai',
    recommande: true,
    note: 'Respectez le délai de prévenance : 24 heures en dessous de 8 jours de présence, 48 heures entre 8 jours et 1 mois, 2 semaines après 1 mois et 1 mois après 3 mois de présence.',
    body: `{civilite},

Vous avez été engagé(e) le {date_embauche} en qualité de {poste}, avec une période d’essai de {duree_essai}.

Nous avons le regret de vous informer que nous mettons fin à votre période d’essai.

Compte tenu du délai de prévenance de {delai_prevenance} applicable, votre contrat de travail prendra fin le {date_fin} au soir.

Vous recevrez à cette date votre solde de tout compte, votre certificat de travail et votre attestation France Travail.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: { delai_prevenance: { label: 'Délai de prévenance', type: 'select', options: ['24 heures', '48 heures', '2 semaines', '1 mois'] }, date_fin: { label: 'Dernier jour du contrat', type: 'date' } },
  },
  {
    id: 'confirmation-essai', group: 'contrat', kind: 'mail',
    title: 'Fin de période d’essai réussie',
    description: 'Confirmer au salarié que sa période d’essai est validée.',
    subject: 'Votre période d’essai est validée',
    body: `Bonjour {prenom},

J’ai le plaisir de vous confirmer que votre période d’essai au poste de {poste} s’est achevée avec succès le {date_fin}.

Votre engagement se poursuit donc dans le cadre de votre {type_contrat}. Toute l’équipe se réjouit de continuer à travailler avec vous.

Je reste à votre disposition pour toute question.

Bien cordialement,`,
    fields: { date_fin: { label: 'Fin de la période d’essai', type: 'date' } },
  },
  {
    id: 'avenant', group: 'contrat', kind: 'document',
    title: 'Avenant au contrat de travail',
    description: 'Modifier un élément du contrat : salaire, horaires, poste…',
    subject: 'Avenant n° {numero} au contrat de travail',
    note: 'Un avenant qui modifie un élément essentiel du contrat (rémunération, durée du travail, fonctions) doit être accepté et signé par le salarié.',
    body: `Entre les soussignés :

{entreprise}, {adresse_entreprise}, représentée par {signataire}, {fonction_signataire},
ci-après « l’employeur »,

et

{civilite} {prenom} {nom}, demeurant {adresse_salarie},
ci-après « le salarié »,

il est convenu ce qui suit.

## Article 1 – Objet

Le présent avenant modifie le contrat de travail conclu le {date_embauche}.

## Article 2 – Modification

À compter du {date_debut}, {modification}.

## Article 3 – Autres dispositions

Toutes les autres clauses du contrat de travail restent inchangées.

Fait à {ville}, le {date_courrier}, en deux exemplaires originaux.

L’employeur                                        Le salarié
(signature)                                         (signature précédée de « Lu et approuvé »)`,
    fields: { numero: { label: 'Numéro de l’avenant', placeholder: '1' }, modification: { label: 'Ce qui change', type: 'textarea', placeholder: 'la rémunération brute mensuelle du salarié est portée à 2 600 €' } },
  },
  {
    id: 'renouvellement-cdd', group: 'contrat', kind: 'lettre',
    title: 'Proposition de renouvellement de CDD',
    description: 'Proposer de prolonger un CDD avant son terme.',
    subject: 'Proposition de renouvellement de votre contrat à durée déterminée',
    note: 'Le renouvellement doit être signé avant le terme du CDD. Sauf accord de branche, un CDD peut être renouvelé deux fois et ne doit pas dépasser 18 mois au total.',
    body: `{civilite},

Votre contrat à durée déterminée en qualité de {poste} prend fin le {date_fin}.

Nous avons le plaisir de vous proposer de le renouveler pour une durée de {duree}, soit jusqu’au {nouvelle_fin}, aux mêmes conditions.

Si cette proposition vous convient, un avenant de renouvellement vous sera remis pour signature avant le terme de votre contrat actuel. Merci de nous faire connaître votre réponse avant le {date_reponse}.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: { duree: { label: 'Durée du renouvellement', placeholder: '3 mois' }, nouvelle_fin: { label: 'Nouvelle date de fin', type: 'date' }, date_fin: { label: 'Fin du CDD actuel', type: 'date' } },
  },

  // ───────────── 4. Absences et congés ─────────────
  {
    id: 'validation-conges', group: 'absences', kind: 'mail',
    title: 'Validation des congés',
    description: 'Confirmer une demande de congés.',
    subject: 'Validation de vos congés du {date_debut} au {date_fin}',
    body: `Bonjour {prenom},

Je vous confirme que votre demande de congés du {date_debut} au {date_fin} inclus est acceptée.

Votre retour est donc prévu le {date_retour}.

Bonnes vacances !

Bien cordialement,`,
    fields: { date_retour: { label: 'Date de retour', type: 'day' } },
  },
  {
    id: 'refus-conges', group: 'absences', kind: 'mail',
    title: 'Refus ou report des congés',
    description: 'Refuser une demande de congés ou proposer d’autres dates.',
    subject: 'Votre demande de congés du {date_debut} au {date_fin}',
    note: 'Une fois les dates validées, l’employeur ne peut plus les modifier moins d’un mois avant le départ, sauf circonstances exceptionnelles.',
    body: `Bonjour {prenom},

Nous avons bien reçu votre demande de congés du {date_debut} au {date_fin}.

Nous ne pouvons malheureusement pas l’accepter en l’état, pour la raison suivante : {motif}.

Nous vous proposons à la place les dates suivantes : {dates_proposees}. N’hésitez pas à revenir vers nous pour en discuter.

Bien cordialement,`,
    fields: { motif: { label: 'Raison du refus', type: 'textarea', placeholder: 'plusieurs membres de l’équipe sont déjà absents sur cette période' }, dates_proposees: { label: 'Dates proposées' } },
  },
  {
    id: 'rappel-conges', group: 'absences', kind: 'mail',
    title: 'Rappel de la pose des congés',
    description: 'Rappeler à tous de poser leurs congés avant la date limite.',
    subject: 'Rappel : posez vos congés avant le {date_limite}',
    body: `Bonjour à toutes et à tous,

Pour organiser au mieux la période du {date_debut} au {date_fin}, merci de transmettre vos demandes de congés avant le {date_limite}.

Pour rappel, les congés acquis doivent être pris avant le {fin_periode}. Les jours non pris à cette date risquent d’être perdus, sauf accord particulier.

Les demandes se font {procedure}.

Merci à toutes et à tous,`,
    fields: { fin_periode: { label: 'Fin de la période de prise des congés', type: 'date' }, procedure: { label: 'Comment poser ses congés', placeholder: 'dans le logiciel de gestion des temps' } },
  },
  {
    id: 'justificatif-absence', group: 'absences', kind: 'lettre',
    title: 'Demande de justificatif d’absence',
    description: 'Demander au salarié de justifier une absence.',
    subject: 'Demande de justificatif d’absence',
    body: `{civilite},

Nous constatons que vous étiez absent(e) de votre poste {periode_absence}, sans que nous ayons reçu de justificatif à ce jour.

Nous vous remercions de bien vouloir nous transmettre un justificatif de cette absence avant le {date_limite}, par exemple un arrêt de travail.

À défaut, cette absence sera considérée comme injustifiée et ne sera pas rémunérée.

Nous restons à votre disposition pour en parler et vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: { periode_absence: { label: 'Période d’absence', placeholder: 'le lundi 4 janvier 2027' } },
  },
  {
    id: 'mise-en-demeure-absence', group: 'absences', kind: 'lettre',
    title: 'Mise en demeure pour absence injustifiée',
    description: 'Mettre en demeure de justifier l’absence et de reprendre le poste (présomption de démission).',
    subject: 'Mise en demeure de justifier votre absence et de reprendre votre poste',
    recommande: true,
    note: 'Le délai laissé pour reprendre le poste ne peut pas être inférieur à 15 jours à compter de la présentation de la lettre. Le salarié doit être informé des conséquences d’une absence de reprise.',
    body: `{civilite},

Vous êtes absent(e) de votre poste de travail depuis le {date_debut}, sans nous avoir fourni de justificatif malgré {relances}.

Par la présente, nous vous mettons en demeure de justifier votre absence et de reprendre votre poste au plus tard le {date_reprise}.

Si vous avez un motif légitime de ne pas reprendre le travail (par exemple des raisons médicales, l’exercice du droit de retrait ou du droit de grève, le refus d’exécuter une instruction contraire à la réglementation, ou une modification de votre contrat de travail à l’initiative de l’employeur), merci de nous l’indiquer en réponse à ce courrier avant cette date.

Nous attirons votre attention sur le fait qu’à défaut de reprise de votre poste à cette date et sans motif légitime, vous serez présumé(e) avoir démissionné, conformément à l’article L. 1237-1-1 du Code du travail. Votre préavis débutera alors à cette date.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: { date_reprise: { label: 'Date limite de reprise (15 jours minimum)', type: 'day' }, relances: { label: 'Relances déjà faites', placeholder: 'nos appels du 6 et du 8 janvier' } },
  },
  {
    id: 'retour-arret', group: 'absences', kind: 'mail',
    title: 'Retour d’arrêt maladie (visite de reprise)',
    description: 'Organiser le retour et la visite de reprise.',
    subject: 'Votre retour le {date_retour} et votre visite de reprise',
    note: 'La visite de reprise est obligatoire après un arrêt d’au moins 60 jours pour maladie ou accident non professionnel, 30 jours pour un accident du travail, et après un congé maternité. Elle a lieu dans les 8 jours qui suivent la reprise.',
    body: `Bonjour {prenom},

Nous espérons que vous allez mieux et nous nous réjouissons de vous retrouver le {date_retour}.

Votre arrêt ayant duré plus de {duree_arret}, une visite de reprise avec la médecine du travail est obligatoire. Elle est prévue le {date_entretien} à {heure_entretien}, à l’adresse suivante : {lieu_entretien}.

Ce temps est considéré comme du temps de travail. Si ce créneau pose problème, prévenez-nous rapidement afin que nous puissions le décaler.

À très bientôt,`,
    fields: { date_retour: { label: 'Date de retour', type: 'day' }, duree_arret: { label: 'Durée de l’arrêt', type: 'select', options: ['30 jours (accident du travail)', '60 jours'] }, date_entretien: { label: 'Date de la visite', type: 'day' }, heure_entretien: { label: 'Heure de la visite', type: 'time' }, lieu_entretien: { label: 'Lieu de la visite' } },
  },

  // ───────────── 5. Suivi et entretiens ─────────────
  {
    id: 'convocation-entretien-annuel', group: 'suivi', kind: 'mail',
    title: 'Convocation à l’entretien annuel',
    description: 'Fixer la date de l’entretien annuel d’évaluation.',
    subject: 'Votre entretien annuel le {date_entretien}',
    body: `Bonjour {prenom},

Votre entretien annuel aura lieu le {date_entretien} à {heure_entretien}, {lieu_entretien}, avec {manager}.

Ce moment d’échange permettra de faire le bilan de l’année écoulée, de fixer vos objectifs pour l’année à venir et d’évoquer vos souhaits d’évolution.

Pour le préparer, vous trouverez en pièce jointe le support d’entretien. Nous vous invitons à le compléter avant le rendez-vous.

Bien cordialement,`,
  },
  {
    id: 'convocation-entretien-pro', group: 'suivi', kind: 'mail',
    title: 'Convocation à l’entretien professionnel',
    description: 'L’entretien obligatoire tous les 2 ans sur les perspectives d’évolution.',
    subject: 'Votre entretien professionnel le {date_entretien}',
    note: 'L’entretien professionnel a lieu tous les 2 ans, et au retour de certaines absences longues. Tous les 6 ans, il fait un état des lieux récapitulatif du parcours.',
    body: `Bonjour {prenom},

Dans le cadre de votre suivi professionnel, nous vous convions à votre entretien professionnel le {date_entretien} à {heure_entretien}, {lieu_entretien}.

Cet entretien est consacré à vos perspectives d’évolution professionnelle, notamment en termes de qualifications et d’emploi. Il ne porte pas sur l’évaluation de votre travail.

Nous y aborderons notamment vos souhaits d’évolution, les formations suivies et à venir, votre compte personnel de formation (CPF) et la validation des acquis de l’expérience (VAE).

Bien cordialement,`,
  },
  {
    id: 'trame-entretien-annuel', group: 'suivi', kind: 'document',
    title: 'Trame de l’entretien annuel',
    description: 'Le support à remplir pendant l’entretien d’évaluation.',
    subject: 'Entretien annuel d’évaluation – {annee}',
    body: `Salarié : {prenom} {nom}
Poste : {poste} – Service : {service}
Évaluateur : {manager}
Date de l’entretien : {date_entretien}

## 1. Bilan de l’année

Principales réalisations : ______________________________________________

Difficultés rencontrées : ______________________________________________

## 2. Atteinte des objectifs

- Objectif 1 : ____________   [ ] Atteint   [ ] Partiellement   [ ] Non atteint
- Objectif 2 : ____________   [ ] Atteint   [ ] Partiellement   [ ] Non atteint
- Objectif 3 : ____________   [ ] Atteint   [ ] Partiellement   [ ] Non atteint

## 3. Compétences

Points forts : ______________________________________________

Axes de progrès : ______________________________________________

## 4. Objectifs pour l’année à venir

- ______________________________________________
- ______________________________________________
- ______________________________________________

## 5. Besoins de formation

______________________________________________

## 6. Commentaires

Du salarié : ______________________________________________

De l’évaluateur : ______________________________________________

Signature du salarié                                Signature de l’évaluateur`,
    fields: { annee: { label: 'Année', placeholder: '2027' }, date_entretien: { label: 'Date de l’entretien', type: 'date' } },
  },
  {
    id: 'trame-entretien-pro', group: 'suivi', kind: 'document',
    title: 'Trame de l’entretien professionnel',
    description: 'Le support de l’entretien sur les perspectives d’évolution.',
    subject: 'Entretien professionnel',
    body: `Salarié : {prenom} {nom}
Poste : {poste}
Date d’entrée : {date_embauche}
Date de l’entretien : {date_entretien}
Mené par : {manager}

## 1. Parcours depuis le dernier entretien

Évolution du poste et des missions : ______________________________________________

Formations suivies : ______________________________________________

Certifications ou diplômes obtenus : ______________________________________________

## 2. Souhaits d’évolution

[ ] Rester sur le poste actuel en développant ses compétences
[ ] Évoluer vers un autre poste
[ ] Projet de reconversion

Précisions : ______________________________________________

## 3. Formation

Besoins identifiés : ______________________________________________

Le salarié a été informé :
[ ] du compte personnel de formation (CPF)
[ ] de la validation des acquis de l’expérience (VAE)
[ ] du conseil en évolution professionnelle (CEP)

## 4. Actions décidées

______________________________________________

Signature du salarié                                Signature de l’employeur`,
    fields: { date_entretien: { label: 'Date de l’entretien', type: 'date' }, manager: { label: 'Mené par' } },
  },
  {
    id: 'convocation-visite-medicale', group: 'suivi', kind: 'mail',
    title: 'Convocation à la visite médicale',
    description: 'Informer le salarié d’un rendez-vous avec la médecine du travail.',
    subject: 'Votre visite médicale le {date_entretien}',
    body: `Bonjour {prenom},

Une visite auprès du service de prévention et de santé au travail est prévue pour vous :

- Type de visite : {type_visite}
- Date : {date_entretien} à {heure_entretien}
- Lieu : {lieu_entretien}

Le temps de la visite et le trajet sont pris sur votre temps de travail. Pensez à vous munir de votre carte Vitale et, si vous en portez, de vos lunettes ou lentilles.

En cas d’empêchement, merci de nous prévenir au plus vite pour que nous puissions la reprogrammer.

Bien cordialement,`,
    fields: { type_visite: { label: 'Type de visite', type: 'select', options: ['visite d’information et de prévention', 'visite périodique', 'visite de reprise', 'visite de pré-reprise', 'examen médical d’aptitude'] }, date_entretien: { label: 'Date de la visite', type: 'day' }, heure_entretien: { label: 'Heure de la visite', type: 'time' }, lieu_entretien: { label: 'Lieu de la visite' } },
  },

  // ───────────── 6. Discipline ─────────────
  {
    id: 'rappel-ordre', group: 'discipline', kind: 'lettre',
    title: 'Rappel à l’ordre',
    description: 'Rappeler une règle sans prononcer de sanction.',
    subject: 'Rappel des règles applicables dans l’entreprise',
    note: 'Un rappel à l’ordre écrit peut être considéré comme une sanction s’il reproche une faute de manière formelle. Restez factuel et tourné vers l’avenir.',
    body: `{civilite},

Le {date_faits}, nous avons constaté les faits suivants : {motif}.

Nous tenons à vous rappeler que {regle}.

Ce courrier n’est pas une sanction. Il a pour objet de vous rappeler les règles en vigueur, afin que ces faits ne se reproduisent pas.

Nous restons à votre disposition pour en échanger et vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: { regle: { label: 'Règle rappelée', type: 'textarea', placeholder: 'les horaires de travail sont fixés de 9 h à 17 h 30, comme indiqué dans votre contrat' } },
  },
  {
    id: 'avertissement', group: 'discipline', kind: 'lettre',
    title: 'Avertissement',
    description: 'Notifier un avertissement pour un comportement fautif.',
    subject: 'Avertissement',
    recommande: true,
    note: 'Les faits doivent être sanctionnés dans les 2 mois après que l’employeur en a eu connaissance. Les griefs doivent être précisés. Vérifiez si votre règlement intérieur ou votre convention prévoit un entretien préalable.',
    body: `{civilite},

Nous avons eu à déplorer de votre part les faits suivants : {motif}.

Ces faits, survenus le {date_faits}, constituent un manquement à vos obligations professionnelles.

Nous vous notifions donc, par la présente, un avertissement qui sera versé à votre dossier personnel.

Nous espérons vivement que ce courrier vous permettra de prendre conscience de la situation et qu’un tel comportement ne se reproduira pas. À défaut, nous pourrions être amenés à prendre une sanction plus importante.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
  },
  {
    id: 'convocation-sanction', group: 'discipline', kind: 'lettre',
    title: 'Convocation à un entretien préalable (sanction)',
    description: 'Convoquer avant une sanction autre qu’un avertissement.',
    subject: 'Convocation à un entretien préalable à une éventuelle sanction disciplinaire',
    recommande: true,
    note: 'La convocation doit être envoyée dans les 2 mois après que l’employeur a eu connaissance des faits. Laissez au salarié un délai suffisant pour préparer l’entretien.',
    body: `{civilite},

Nous envisageons de prendre à votre égard une sanction disciplinaire.

En application de l’article L. 1332-2 du Code du travail, nous vous convoquons à un entretien préalable le {date_entretien} à {heure_entretien}, {lieu_entretien}.

Lors de cet entretien, nous vous exposerons les motifs de la sanction envisagée et recueillerons vos explications.

Vous pouvez vous faire assister lors de cet entretien par une personne de votre choix appartenant au personnel de l’entreprise.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
  },
  {
    id: 'mise-a-pied', group: 'discipline', kind: 'lettre',
    title: 'Notification de mise à pied disciplinaire',
    description: 'Notifier une mise à pied après l’entretien préalable.',
    subject: 'Notification d’une mise à pied disciplinaire',
    recommande: true,
    note: 'La sanction est notifiée au moins 2 jours ouvrables et au plus 1 mois après l’entretien préalable. La mise à pied doit être prévue par le règlement intérieur, qui en fixe la durée maximale.',
    body: `{civilite},

Lors de l’entretien préalable du {date_entretien}, nous vous avons exposé les faits qui vous sont reprochés : {motif}.

Les explications que vous nous avez fournies ne nous ont pas permis de modifier notre appréciation des faits.

Nous vous notifions donc une mise à pied disciplinaire de {duree_mise_a_pied}, du {date_debut} au {date_fin} inclus. Pendant cette période, vous ne devrez pas vous présenter à votre poste et votre rémunération ne sera pas versée.

Vous reprendrez votre travail le {date_reprise}.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: { date_entretien: { label: 'Date de l’entretien préalable', type: 'date' }, duree_mise_a_pied: { label: 'Durée de la mise à pied', placeholder: '3 jours' }, date_reprise: { label: 'Date de reprise', type: 'day' } },
  },

  // ───────────── 7. Départ ─────────────
  {
    id: 'accuse-demission', group: 'depart', kind: 'mail',
    title: 'Accusé de réception de démission',
    description: 'Prendre acte de la démission et préciser le préavis.',
    subject: 'Votre démission',
    body: `Bonjour {prenom},

Nous avons bien reçu votre lettre de démission datée du {date_demission} et en prenons acte.

Votre préavis, d’une durée de {duree_preavis}, débute le {date_debut} et prendra fin le {date_fin}. Votre dernier jour dans l’entreprise sera donc le {date_fin}.

À cette date, vous seront remis votre solde de tout compte, votre certificat de travail et votre attestation France Travail.

Nous vous remercions pour votre investissement et vous souhaitons pleine réussite pour la suite.

Bien cordialement,`,
    fields: { date_demission: { label: 'Date de la lettre de démission', type: 'date' } },
  },
  {
    id: 'dispense-preavis', group: 'depart', kind: 'lettre',
    title: 'Dispense de préavis',
    description: 'Dispenser le salarié d’effectuer tout ou partie de son préavis.',
    subject: 'Dispense d’exécution de votre préavis',
    note: 'Si la dispense vient de l’employeur, le salarié reçoit une indemnité compensatrice de préavis. Si elle est accordée à sa demande, le préavis non effectué n’est pas payé.',
    body: `{civilite},

Votre préavis devait se terminer le {date_fin}.

{initiative}, nous vous dispensons d’effectuer votre préavis à compter du {date_debut}. Votre contrat de travail prendra donc fin le {date_sortie_effective}.

{indemnite}

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: {
      initiative: { label: 'Qui demande la dispense ?', type: 'select', options: ['À notre initiative', 'À votre demande'] },
      indemnite: { label: 'Effet sur le salaire', type: 'select', options: ['Vous percevrez une indemnité compensatrice correspondant au salaire de la période de préavis non effectuée.', 'Conformément à votre demande, la période de préavis non effectuée ne sera pas rémunérée.'] },
      date_sortie_effective: { label: 'Date de fin du contrat', type: 'date' },
      date_fin: { label: 'Fin de préavis prévue', type: 'date' },
    },
  },
  {
    id: 'convocation-licenciement', group: 'depart', kind: 'lettre',
    title: 'Convocation à un entretien préalable au licenciement',
    description: 'Première étape obligatoire d’une procédure de licenciement.',
    subject: 'Convocation à un entretien préalable à un éventuel licenciement',
    recommande: true,
    note: 'L’entretien ne peut pas avoir lieu moins de 5 jours ouvrables après la présentation de la lettre ou sa remise en main propre. S’il n’y a pas de représentants du personnel, indiquez les adresses où consulter la liste des conseillers du salarié.',
    body: `{civilite},

Nous envisageons de procéder à votre licenciement.

En application de l’article L. 1232-2 du Code du travail, nous vous convoquons à un entretien préalable le {date_entretien} à {heure_entretien}, {lieu_entretien}.

Au cours de cet entretien, nous vous indiquerons les motifs de la décision envisagée et recueillerons vos explications.

Vous pouvez vous faire assister lors de cet entretien par une personne de votre choix appartenant au personnel de l’entreprise. {assistance}

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
    fields: {
      assistance: { label: 'Si pas de représentants du personnel', type: 'textarea', placeholder: 'En l’absence de représentants du personnel dans l’entreprise, vous pouvez également vous faire assister par un conseiller du salarié, choisi sur une liste consultable à l’inspection du travail (adresse) et à la mairie (adresse).' },
    },
  },
  {
    id: 'rupture-conventionnelle', group: 'depart', kind: 'lettre',
    title: 'Proposition de rupture conventionnelle (entretien)',
    description: 'Inviter le salarié à un entretien pour discuter d’une rupture conventionnelle.',
    subject: 'Entretien relatif à une éventuelle rupture conventionnelle',
    note: 'La rupture conventionnelle se négocie librement. Après la signature, chaque partie dispose de 15 jours calendaires pour se rétracter, puis la convention est envoyée pour homologation.',
    body: `{civilite},

Suite à nos échanges, nous vous proposons de nous rencontrer afin d’envisager ensemble une rupture conventionnelle de votre contrat de travail.

Cet entretien aura lieu le {date_entretien} à {heure_entretien}, {lieu_entretien}.

Il aura pour objet de discuter du principe de la rupture, de sa date et du montant de l’indemnité spécifique de rupture conventionnelle, qui ne peut être inférieure à l’indemnité légale de licenciement.

Vous pouvez vous faire assister par une personne de votre choix appartenant au personnel de l’entreprise ou, en l’absence de représentants du personnel, par un conseiller du salarié. Merci de nous informer si vous comptez vous faire assister, afin que l’employeur puisse l’être également.

Cette démarche ne vous engage en rien : vous restez libre d’accepter ou de refuser.

Nous vous prions d’agréer, {civilite}, l’expression de nos salutations distinguées.`,
  },
  {
    id: 'annonce-depart', group: 'depart', kind: 'mail',
    title: 'Annonce de départ à l’équipe',
    description: 'Informer l’équipe du départ d’un collègue.',
    subject: 'Départ de {prenom} {nom}',
    body: `Bonjour à toutes et à tous,

Je vous informe que {prenom} {nom}, {poste} au sein du service {service}, quittera l’entreprise le {date_sortie}.

{relais}

Nous remercions chaleureusement {prenom} pour son engagement et lui souhaitons pleine réussite pour la suite.

{pot}

Bien cordialement,`,
    fields: { relais: { label: 'Qui reprend ses dossiers', type: 'textarea', placeholder: 'À partir du 15 janvier, ses dossiers seront repris par…' }, pot: { label: 'Pot de départ (facultatif)', placeholder: 'Un pot de départ aura lieu le … à … en salle de réunion.' }, date_sortie: { label: 'Date de départ', type: 'day' } },
  },
  {
    id: 'checklist-depart', group: 'depart', kind: 'document',
    title: 'Checklist de départ',
    description: 'Matériel, accès, documents de fin de contrat.',
    subject: 'Checklist de départ – {prenom} {nom}',
    body: `Salarié : {prenom} {nom}
Poste : {poste} – Service : {service}
Date de sortie : {date_sortie}
Motif : {motif_depart}

## Matériel à récupérer

[ ] Ordinateur et accessoires
[ ] Téléphone professionnel
[ ] Badge, clés, carte de parking
[ ] Carte carburant ou carte d’entreprise
[ ] Véhicule de fonction

## Accès à fermer

[ ] Messagerie (avec réponse automatique et transfert)
[ ] Logiciels et comptes en ligne
[ ] Accès aux locaux

## Administratif

[ ] Dernier bulletin de paie et solde de tout compte
[ ] Certificat de travail
[ ] Attestation France Travail
[ ] Information sur la portabilité de la mutuelle et de la prévoyance
[ ] Récapitulatif de l’épargne salariale (si applicable)
[ ] Sortie déclarée dans la DSN

## Passation

[ ] Dossiers en cours transmis à : ____________
[ ] Entretien de départ réalisé`,
    fields: { motif_depart: { label: 'Motif du départ', type: 'select', options: ['démission', 'rupture conventionnelle', 'licenciement', 'fin de CDD', 'fin de période d’essai', 'départ à la retraite'] } },
  },
  {
    id: 'certificat-travail', group: 'depart', kind: 'document',
    title: 'Certificat de travail',
    description: 'Le document obligatoire remis à la fin du contrat.',
    subject: 'Certificat de travail',
    body: `{entreprise}
{adresse_entreprise}

Je soussigné(e) {signataire}, {fonction_signataire} de {entreprise}, certifie que :

{civilite} {prenom} {nom}, demeurant {adresse_salarie},

a été employé(e) dans notre entreprise du {date_embauche} au {date_sortie}, en qualité de : {emplois}.

{civilite} {nom} peut conserver gratuitement le bénéfice des garanties de complémentaire santé et de prévoyance de l’entreprise, pendant la durée de son indemnisation par France Travail, dans la limite de 12 mois, sous réserve de remplir les conditions prévues par l’article L. 911-8 du Code de la sécurité sociale.

{civilite} {nom} nous quitte libre de tout engagement.

Fait à {ville}, le {date_courrier}, pour servir et valoir ce que de droit.

{signataire}
{fonction_signataire}`,
    fields: { emplois: { label: 'Emploi(s) occupé(s) et périodes', type: 'textarea', placeholder: 'assistant(e) RH du 1er mars 2022 au 31 décembre 2024, puis chargé(e) RH jusqu’à son départ' } },
  },

  // ───────────── 8. Attestations et vie courante ─────────────
  {
    id: 'attestation-employeur', group: 'attestations', kind: 'document',
    title: 'Attestation employeur',
    description: 'Pour une banque, une agence immobilière ou un organisme.',
    subject: 'Attestation employeur',
    body: `{entreprise}
{adresse_entreprise}

Je soussigné(e) {signataire}, {fonction_signataire} de {entreprise}, atteste que :

{civilite} {prenom} {nom}, demeurant {adresse_salarie},

est employé(e) au sein de notre entreprise depuis le {date_embauche}, en {type_contrat}, en qualité de {poste}.

{situation}

Cette attestation est délivrée à la demande de l’intéressé(e) pour servir et valoir ce que de droit.

Fait à {ville}, le {date_courrier}.

{signataire}
{fonction_signataire}`,
    fields: { situation: { label: 'Précision sur la situation', type: 'select', options: ['À ce jour, l’intéressé(e) n’est ni en période d’essai, ni en période de préavis.', 'À ce jour, l’intéressé(e) est en période d’essai.', 'À ce jour, l’intéressé(e) est en période de préavis.'] } },
  },
  {
    id: 'attestation-salaire', group: 'attestations', kind: 'document',
    title: 'Attestation de salaire et de poste',
    description: 'Indiquer la rémunération et le poste occupé.',
    subject: 'Attestation de salaire',
    body: `{entreprise}
{adresse_entreprise}

Je soussigné(e) {signataire}, {fonction_signataire} de {entreprise}, atteste que :

{civilite} {prenom} {nom}

occupe le poste de {poste} au sein de notre entreprise depuis le {date_embauche}, en {type_contrat}.

Sa rémunération s’élève à {remuneration}.

Cette attestation est délivrée à la demande de l’intéressé(e) pour servir et valoir ce que de droit.

Fait à {ville}, le {date_courrier}.

{signataire}
{fonction_signataire}`,
  },
  {
    id: 'note-personnel', group: 'attestations', kind: 'mail',
    title: 'Note d’information au personnel',
    description: 'Une annonce générale à tous les salariés.',
    subject: '{titre_note}',
    body: `Bonjour à toutes et à tous,

{sujet}

Pour toute question, le service RH reste à votre disposition par mail ({email_rh}) ou par téléphone ({tel_rh}).

Bien cordialement,`,
    fields: { titre_note: { label: 'Titre de la note', placeholder: 'Fermeture des locaux pendant les fêtes' }, sujet: { label: 'Contenu de l’information', type: 'textarea' } },
  },
  {
    id: 'convocation-cse', group: 'attestations', kind: 'mail',
    title: 'Convocation à une réunion du CSE',
    description: 'Convoquer les élus avec l’ordre du jour.',
    subject: 'Convocation à la réunion du CSE du {date_entretien}',
    note: 'Dans les entreprises d’au moins 50 salariés, l’ordre du jour est communiqué aux membres au moins 3 jours avant la réunion. Il est arrêté avec le secrétaire du CSE.',
    body: `Madame, Monsieur,

Vous êtes convoqué(e) à la réunion {type_reunion} du comité social et économique, qui se tiendra le {date_entretien} à {heure_entretien}, {lieu_entretien}.

L’ordre du jour, établi conjointement avec le secrétaire du CSE, est le suivant :

{ordre_du_jour}

{documents}

Bien cordialement,`,
    fields: {
      type_reunion: { label: 'Type de réunion', type: 'select', options: ['ordinaire', 'extraordinaire'] },
      ordre_du_jour: { label: 'Ordre du jour', type: 'textarea', placeholder: '- Approbation du procès-verbal de la dernière réunion\n- Information sur…\n- Questions diverses' },
      documents: { label: 'Documents joints (facultatif)', type: 'textarea', placeholder: 'Vous trouverez en pièce jointe les documents nécessaires à l’examen de ces points.' },
      date_entretien: { label: 'Date de la réunion', type: 'day' },
      heure_entretien: { label: 'Heure de la réunion', type: 'time' },
      lieu_entretien: { label: 'Lieu de la réunion' },
    },
  },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);
export const templatesIn = (g: GroupId) => TEMPLATES.filter((t) => t.group === g);
