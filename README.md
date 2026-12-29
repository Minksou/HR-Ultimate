# HR Ultimate

**Le logiciel gratuit des ressources humaines. Vos données RH restent sur votre ordinateur, Internet seulement quand vous le choisissez.**

HR Ultimate est une application Windows gratuite et open source pensée pour les équipes RH. Elle réunit au même endroit :

- **33 outils** : bulletins de paie par salarié, CV anonymes, transcription d'entretien, courriers en série, caviardage, signature, calculateurs RH,
  et tous les outils PDF du quotidien (fusionner, diviser, convertir en Word, compresser…) ;
- **44 modèles RH** prêts à remplir et modifiables (mails, lettres, documents) ;
- **une IA incluse** facultative, qui tourne sur votre ordinateur ;
- **un agenda** qui affiche votre agenda Outlook ou Gmail et calcule les échéances RH de vos salariés ;
- **les Actualités RH** de sources fiables (sites officiels, presse, blogs, YouTube), avec un récap de la semaine et un historique, et une **recherche approfondie** sur vos cas.

L'interface est en français et en anglais. Anciennement « Ultimate PDF » / « RH Ultimate PDF ».

## 🔒 Vos données RH restent sur votre ordinateur

C'est le principe de base de l'application :

- **Vos fichiers sont traités en local**, sur votre poste. Aucun document, aucune donnée de salarié n'est envoyé
  sur un serveur, ni chez nous ni chez une entreprise tierce. Il n'y a d'ailleurs aucun serveur : le projet n'en a pas.
- **Pas de compte, pas d'inscription, pas de publicité, pas de statistiques d'utilisation.**
- **Les outils et les modèles marchent hors ligne** : vous pouvez couper Internet, ils continuent de fonctionner.
- L'application se connecte à Internet seulement dans ces cas :
  - la **vérification des mises à jour** au démarrage, qui lit sur GitHub un petit fichier indiquant le numéro de la
    dernière version ;
  - l'**agenda**, uniquement si vous choisissez de connecter votre compte Google ou Microsoft. L'application lit alors
    votre agenda directement chez Google ou Microsoft, et n'y ajoute ou supprime que les rendez-vous que vous créez ou supprimez vous-même dans le logiciel. Rien ne passe par un autre serveur, et la clé
    de connexion est rangée dans le coffre-fort de Windows (Gestionnaire d'identification). Vous pouvez vous
    déconnecter à tout moment ;
  - les **Actualités RH** et la **Recherche approfondie**, qui lisent de l'information publique (sites officiels,
    presse, blogs, YouTube). Vos fichiers ne sont jamais envoyés ; les articles sont gardés sur votre ordinateur ;
  - le **téléchargement de l'IA incluse**, une seule fois, si vous l'installez dans les Réglages. Ensuite, l'IA et la
    transcription audio tournent **sur votre ordinateur**, sans internet : rien n'est envoyé ;
  - « Ouvrir dans Claude » ou « Ouvrir dans ChatGPT », si vous préférez votre propre compte : la demande est préparée
    **sans les noms** et s'ouvre dans votre navigateur. L'IA n'est jamais obligatoire.
- Vos salariés suivis dans « Échéances RH », vos rendez-vous et vos modèles modifiés restent enregistrés sur votre ordinateur.
- L'application est verrouillée par une politique de sécurité stricte : elle ne peut lire que des pages web publiques, et n'envoie jamais vos fichiers.
- Le code est public : n'importe qui peut vérifier ce qu'il fait.

C'est ce qui permet de l'utiliser sans risque pour des documents confidentiels (paie, contrats, arrêts maladie,
dossiers disciplinaires…) et dans le respect du RGPD.

## 📥 Installation (Windows)

1. Ouvrez la page de la [dernière version](https://github.com/Minksou/HR-Ultimate/releases/latest).
2. Dans la partie **Assets**, téléchargez le fichier qui se termine par **`_x64-setup.exe`**.
3. Lancez-le et suivez l'installation (quelques secondes, pas besoin d'être administrateur).

> **Message « Windows a protégé votre ordinateur » ?** L'installateur n'est pas signé par un certificat payant,
> donc Windows SmartScreen affiche cet avertissement la première fois. Cliquez sur **Informations complémentaires**,
> puis sur **Exécuter quand même**.

**Mises à jour automatiques** : à chaque démarrage, l'application regarde si une nouvelle version existe et vous
propose de l'installer en un clic. Les mises à jour sont signées numériquement : l'application refuse toute mise à jour
qui ne viendrait pas de ce projet.

## 🗓️ Agenda

| Espace | Ce qu'il fait |
| --- | --- |
| **Mon agenda** | Affiche votre agenda Outlook ou Gmail dans le logiciel, et vous permet d'y ajouter ou d'y supprimer des rendez-vous, en vue mois ou en liste, avec vos échéances et vos rendez-vous RH. Chaque échéance propose le modèle de courrier qui va avec. Export `.ics` pour l'ajouter à votre agenda. |
| **Échéances RH** | Ajoutez vos salariés (date d'entrée, période d'essai, fin de CDD…) : l'application calcule les fins de période d'essai (avec le délai de prévenance), les fins de CDD, les entretiens professionnels (tous les 2 ans, bilan à 6 ans) et les visites médicales, et signale ce qui est en retard ou proche. |

## 📰 S'informer

| Espace | Ce qu'il fait |
| --- | --- |
| **Actualités RH** | « L'essentiel » du jour et de la semaine en tête (les nouvelles règles et les sujets repris par plusieurs sources), puis les nouveautés de 21 sources fiables (Service-Public, ministère du Travail, CNIL, Urssaf, jurisprudence sociale, presse RH, blogs, chaînes YouTube), à lire dans le logiciel. Récap de la semaine et du mois, historique complet gardé sur votre ordinateur, sujets suivis, favoris. Ajoutez ou supprimez vos propres sources. |
| **Recherche approfondie** | Décrivez un cas dans votre entreprise ou un thème précis : le logiciel prépare les recherches sur Légifrance, Judilibre, Service-Public, les conventions collectives et vos Actualités RH. En option, un dossier rédigé par Claude ou ChatGPT, avec les noms remplacés avant l'envoi. |

## 🤖 IA incluse (facultative)

Dans **Réglages → Intelligence artificielle**, vous pouvez installer une petite IA gratuite qui tourne sur votre
ordinateur (Qwen 3.5, de 1,3 à 5,7 Go selon votre PC, téléchargée une seule fois), et la transcription audio (Whisper).
Un test lit la carte graphique, la mémoire et le processeur, puis conseille le modèle adapté ; la vraie vitesse est mesurée après l'installation. Elle rédige les comptes rendus d'entretien, les
résumés d'articles, le récap de la semaine et les dossiers de recherche, sans rien envoyer sur internet.
Un seul modèle est gardé à la fois : en changer remplace l'ancien.

## 📝 Modèles RH (44)

Des mails, lettres et documents prêts à l'emploi, rangés en 8 thèmes : recrutement, intégration, contrat et période
d'essai, absences et congés, suivi et entretiens, discipline, départ, attestations.

- Une **barre « À remplir »** à côté du modèle : tapez le nom, le poste, les dates… et le texte se complète tout seul.
  Les informations de votre entreprise sont mémorisées une fois pour toutes.
- Le **texte se modifie directement dans le logiciel** (pas besoin d'ouvrir Word), et vous pouvez ajouter vos propres champs.
- Copiez l'objet et le texte d'un mail, ou téléchargez la lettre en **PDF** ou en **Word**.

## 🧰 Les outils (33)

### Espace RH

| Outil | Ce qu'il fait |
| --- | --- |
| **Bulletins de paie par salarié** | Découpez le PDF de paie en un fichier par salarié, nommé automatiquement, avec mot de passe si besoin. |
| **Transcription d'entretien** | Enregistrez ou importez l'audio d'un entretien (avec l'accord de la personne) : il est transcrit sur votre PC, ou importez la transcription Teams ou Word. Le logiciel retire les tics de langage, met les questions en titres et en fait un compte rendu clair, à exporter en Word. Compte rendu rédigé par l'IA en option. |
| **Anonymiser des CV** | Masquez nom, photo, âge, adresse et coordonnées de plusieurs CV d’un coup. |
| **Courriers en série** | Un modèle + un tableau Excel = un document par salarié : attestations, convocations, avenants. |
| **Comparer deux versions** | Voyez ce qui a changé entre deux versions d’un contrat ou du règlement intérieur. |
| **Dossier du salarié** | Réunissez les pièces d’un salarié en un PDF avec sommaire cliquable et signets. |
| **Remplir un formulaire PDF** | Tapez dans les cases d’un Cerfa ou d’un formulaire, ou écrivez où vous voulez sur un PDF. |
| **Calculateurs RH** | Ancienneté, préavis, indemnité légale de licenciement, congés payés, jours ouvrés. |
| **Caviarder un document** | Noircissez définitivement noms, salaires, n° de sécu… avant de transmettre un dossier. |
| **Bordereau de pièces** | Numérotez vos pièces et générez le bordereau pour un contentieux ou un contrôle. |
| **Signer un PDF** | Dessinez, écrivez ou importez votre signature et placez-la sur un contrat ou une attestation. |
| **Protéger par mot de passe** | Verrouillez un document confidentiel avec un mot de passe (AES-256). |

### Organiser

| Outil | Ce qu'il fait |
| --- | --- |
| **Fusionner PDF** | Combinez plusieurs PDF et placez chaque page où vous voulez. |
| **Diviser PDF** | Séparez un PDF en plusieurs fichiers, par plages ou page par page. |
| **Organiser les pages** | Réordonnez, supprimez, dupliquez ou tournez les pages, en miniatures. |
| **Extraire des pages** | Gardez seulement certaines pages dans un nouveau PDF. |
| **Supprimer les pages blanches** | Repérez et retirez les pages vides d’un scan recto verso. |
| **Pivoter PDF** | Tournez toutes les pages ou seulement celles à l’envers. |

### Convertir

| Outil | Ce qu'il fait |
| --- | --- |
| **PDF en Word** | Transformez un PDF en document Word modifiable, avec la même mise en page. |
| **Images en PDF** | Réunissez vos photos JPG ou PNG dans un seul PDF. |
| **PDF en images** | Transformez chaque page en image JPG ou PNG. |
| **PDF en texte** | Récupérez tout le texte d’un PDF pour le copier-coller. |

### Modifier

| Outil | Ce qu'il fait |
| --- | --- |
| **Compresser PDF** | Réduisez le poids de votre PDF pour l’envoyer plus facilement. |
| **Numéroter les pages** | Ajoutez des numéros de page où vous voulez. |
| **Filigrane** | Écrivez « CONFIDENTIEL » ou un autre texte sur un PDF ou une photo. |
| **En-tête et pied de page** | Ajoutez « Confidentiel », la date ou le numéro de page en haut ou en bas de chaque page. |
| **Figer un formulaire rempli** | Figez les champs remplis pour qu’on ne puisse plus les modifier. |

### Images

| Outil | Ce qu'il fait |
| --- | --- |
| **Photos d’identité** | Recadrez en rond, en carré ou au format identité, floutez le fond et allégez vos photos. |
| **Nettoyer les photos** | Retirez le lieu GPS, l’appareil et la date cachés dans une photo. |

### Fichiers et sécurité

| Outil | Ce qu'il fait |
| --- | --- |
| **Verrouiller un fichier** | Protégez par mot de passe n’importe quel fichier : Excel de paie, export, archive. |
| **Effacer les infos cachées** | Effacez l’auteur, le logiciel et l’historique cachés dans un PDF. |
| **Créer ou ouvrir un ZIP** | Regroupez plusieurs fichiers en une pièce jointe, ou ouvrez un ZIP reçu. |
| **QR code** | Un QR code vers un lien, le Wi-Fi ou le contact RH, à imprimer en affiche. |

## Limites connues

- PDF en Word : pas de reconnaissance de caractères (OCR) pour les documents scannés, qui restent des images.
- Les PDF déjà protégés par un mot de passe ne peuvent pas être modifiés.
- Agenda : la connexion Gmail est disponible pour les comptes ajoutés en test, en attendant la validation de Google. La connexion Outlook arrivera dans une prochaine mise à jour.
- Les modèles et les calculs d'échéances suivent le Code du travail : vérifiez toujours votre convention collective.
- IA incluse : sa vitesse dépend de la puissance du PC ; sur un ordinateur modeste, préférez le modèle Léger ou votre compte Claude ou ChatGPT. Les textes de l'IA sont à relire avant de les transmettre.
- Actualités RH : certains articles (Google Actualités, sites payants) se lisent uniquement sur le site d'origine.
- Application disponible pour Windows uniquement pour le moment.

---

## Pour les développeurs

Le cœur de l'application est une application web (Vite + React + TypeScript) emballée en logiciel de bureau avec
[Tauri](https://tauri.app). Tous les traitements PDF sont faits en JavaScript dans l'application, avec
[pdf-lib](https://pdf-lib.js.org), [pdf.js](https://mozilla.github.io/pdf.js/), [docx](https://docx.js.org),
[JSZip](https://stuk.github.io/jszip/), [dnd-kit](https://dndkit.com) et
[@cantoo/pdf-lib](https://github.com/cantoo-scribe/pdf-lib) (chiffrement) et
[MediaPipe](https://ai.google.dev/edge/mediapipe) (détourage des photos, modèle inclus dans l'application).

```bash
npm install
npm run dev        # version web de développement
npm run build      # vérification TypeScript + build dans dist/
npm run app:dev    # application de bureau (Windows, Rust requis)
npm run app:build  # produit l'installateur
```

```
src/
  App.tsx        accueil, barre latérale, recherche (Ctrl+K) et routes (#/fusionner, #/agenda…)
  registry.tsx   liste des outils et des catégories
  tools/         un composant par outil
  templates/     les 44 modèles RH (textes, champs, export PDF et Word)
  components/    éléments partagés (zone de dépôt, miniatures, icônes…)
  lib/           traitements PDF (fusion, caviardage, signature, chiffrement…)
src-tauri/       application Windows (Tauri) : fenêtre, enregistrement des fichiers, mises à jour,
                 connexion à l'agenda Google ou Outlook (calendar.rs)
```

**Publier une nouvelle version** : onglet **Actions → Publier une version → Run workflow**, avec un numéro plus grand
que le précédent (ex. `0.6.0`). Le workflow construit l'installateur, le signe et crée la version GitHub ; les
applications installées la proposent à leur prochain lancement. La clé de signature des mises à jour est rangée dans
le secret `TAURI_SIGNING_PRIVATE_KEY` du dépôt (la clé publique est dans `src-tauri/tauri.conf.json`) : ne la perdez
pas, sinon les applications installées ne pourront plus se mettre à jour.

**Connexion à l'agenda** : l'application a besoin d'identifiants OAuth fournis au moment de la compilation, rangés
dans les paramètres du dépôt : variables `GOOGLE_CLIENT_ID` et `MS_CLIENT_ID`, secret `GOOGLE_CLIENT_SECRET`. Sans
eux, le bouton concerné affiche « bientôt disponible » et le reste de l'agenda fonctionne normalement.
