import { useEffect, useState } from 'react';
import { loadAi, saveAi, LOCAL_MODELS, recommended } from '../lib/ai';
import { tr } from '../lib/i18n';
import { fmtSec, speedTest, type SpeedResult } from '../lib/speed';
import { CalendarIcon, NewsIcon, PeopleIcon, PenIcon, FolderIcon } from './Icons';

/** Fenêtre de bienvenue, au premier lancement : le logiciel en bref, puis le choix de l'IA. */
export function Welcome({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [res, setRes] = useState<SpeedResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<'local' | 'abonnement' | 'aucune'>('local');
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const test = async () => {
    setBusy(true);
    const r = await speedTest();
    localStorage.setItem('hr-speed', JSON.stringify(r));
    setRes(r); setBusy(false);
    setChoice(r.verdict === 'lent' ? 'abonnement' : 'local');
  };
  const model = LOCAL_MODELS.find((m) => m.id === recommended());
  const finish = () => {
    const ai = loadAi();
    if (choice === 'local') { sessionStorage.setItem('hr-autodl', model?.id ?? 'conseille'); window.location.hash = '#/reglages/ia'; }
    if (choice === 'abonnement') saveAi({ ...ai, local: null, subscription: true });
    if (choice === 'aucune') saveAi({ ...ai, local: null, subscription: false });
    onClose();
  };

  const FEATURES = [
    { icon: <PeopleIcon size={18} />, title: tr('Outils RH', 'HR tools'), text: tr('Bulletins par salarié, CV anonymes, signatures, transcription d’entretien, calculateurs.', '') },
    { icon: <PenIcon size={18} />, title: tr('Modèles', 'Templates'), text: tr('44 courriers et documents RH prêts à remplir, en Word ou en PDF.', '') },
    { icon: <CalendarIcon size={18} />, title: tr('Agenda et échéances', 'Calendar'), text: tr('Votre agenda Gmail ou Outlook, et les dates à ne pas rater : périodes d’essai, CDD, visites.', '') },
    { icon: <NewsIcon size={18} />, title: tr('S’informer', 'Stay informed'), text: tr('L’actualité RH de sources fiables, avec un récap de la semaine, et une recherche approfondie.', '') },
    { icon: <FolderIcon size={18} />, title: tr('Fichiers et PDF', 'Files'), text: tr('Fusionner, convertir, compresser, protéger : tous les outils du quotidien.', '') },
  ];

  return (
    <div className="palette-back wl-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="wl" role="dialog" aria-modal="true" aria-label={tr('Bienvenue', 'Welcome')}>
        <div className="wl-dots">{[0, 1, 2].map((i) => <span key={i} className={i === step ? 'on' : ''} />)}</div>

        {step === 0 && <>
          <h2>{tr('Bienvenue dans HR Ultimate', 'Welcome to HR Ultimate')}</h2>
          <p className="muted">{tr('Votre quotidien RH, simplifié, au même endroit. Gratuit, et vos données RH restent sur votre ordinateur : pas de compte, pas de serveur. Internet sert seulement quand vous le choisissez : actualités, recherches, IA par abonnement.', '')}</p>
          <ul className="wl-features">
            {FEATURES.map((f) => <li key={f.title}><span className="wl-ico">{f.icon}</span><div><strong>{f.title}</strong><span className="small muted">{f.text}</span></div></li>)}
          </ul>
          <p className="small muted">{tr('Astuce : Ctrl + K pour retrouver n’importe quel outil en tapant son nom.', '')}</p>
          <div className="wl-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Passer', 'Skip')}</button><button type="button" className="btn btn-primary" onClick={() => setStep(1)}>{tr('Suivant', 'Next')}</button></div>
        </>}

        {step === 1 && <>
          <h2>{tr('L’intelligence artificielle, si vous voulez', 'AI, if you want')}</h2>
          <p className="muted">{tr('Certaines fonctions peuvent s’aider d’une IA : comptes rendus d’entretien, résumés d’actualités, dossiers de recherche. Tout le reste marche sans. Deux façons de l’utiliser :', '')}</p>
          <div className="wl-ways">
            <div><strong>{tr('Une petite IA sur votre PC', 'A small AI on your PC')}</strong><span className="small muted">{tr('Gratuite, sans compte, rien ne sort de l’ordinateur. Un téléchargement d’environ 3 Go. Elle dépend de la puissance du PC.', '')}</span></div>
            <div><strong>{tr('Votre abonnement Claude ou ChatGPT', 'Your Claude or ChatGPT')}</strong><span className="small muted">{tr('Si le PC est trop juste, ou si vous préférez. Le logiciel prépare le texte sans les noms, vous recollez la réponse.', '')}</span></div>
          </div>
          <div className={`wl-test v-${res?.verdict ?? 'none'}`}>
            {!res ? <>
              <span className="small">{tr('Voyons ce que votre PC peut faire (quelques secondes).', '')}</span>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={test}>{busy ? tr('Test en cours…', 'Testing…') : tr('Tester mon PC', 'Test my PC')}</button>
            </> : <div>
              <p className="st-verdict"><span className={`st-dot ${res.verdict}`} /> {res.verdict === 'rapide' ? tr('Votre PC est assez rapide pour la petite IA.', '') : res.verdict === 'correct' ? tr('Votre PC convient pour les comptes rendus ; la transcription audio sera lente.', '') : tr('Votre PC est un peu juste : l’abonnement sera plus agréable.', '')}</p>
              <p className="small muted">{tr(`Compte rendu d’entretien : ${fmtSec(res.reportSec)}.`, '')}</p>
            </div>}
          </div>
          <div className="wl-actions"><button type="button" className="btn btn-ghost" onClick={() => setStep(0)}>{tr('Retour', 'Back')}</button><button type="button" className="btn btn-primary" onClick={() => setStep(2)}>{tr('Suivant', 'Next')}</button></div>
        </>}

        {step === 2 && <>
          <h2>{tr('Que préférez-vous ?', 'What do you prefer?')}</h2>
          <div className="wl-choices">
            <label className={`st-model${choice === 'local' ? ' on' : ''}`}><input type="radio" checked={choice === 'local'} onChange={() => setChoice('local')} />
              <span className="st-model-top"><strong>{tr('Installer la petite IA', 'Install the small AI')}</strong>{res && res.verdict !== 'lent' && <span className="rs-free">{tr('Conseillé pour votre PC', 'Recommended')}</span>}</span>
              <span className="small muted">{tr(`${model?.name}, ${model?.size.toLocaleString('fr-FR')} Go. Le téléchargement se fait en arrière-plan, vous pouvez déjà travailler.`, '')}</span></label>
            <label className={`st-model${choice === 'abonnement' ? ' on' : ''}`}><input type="radio" checked={choice === 'abonnement'} onChange={() => setChoice('abonnement')} />
              <span className="st-model-top"><strong>{tr('Utiliser mon abonnement Claude ou ChatGPT', 'Use my subscription')}</strong>{res?.verdict === 'lent' && <span className="rs-free">{tr('Conseillé pour votre PC', 'Recommended')}</span>}</span>
              <span className="small muted">{tr('Rien à télécharger. Un compte gratuit fonctionne aussi.', '')}</span></label>
            <label className={`st-model${choice === 'aucune' ? ' on' : ''}`}><input type="radio" checked={choice === 'aucune'} onChange={() => setChoice('aucune')} />
              <span className="st-model-top"><strong>{tr('Pas d’IA pour l’instant', 'No AI for now')}</strong></span>
              <span className="small muted">{tr('Vous pourrez changer d’avis à tout moment.', '')}</span></label>
          </div>
          <p className="small muted">{tr('Tout se change ensuite dans Réglages, en bas du menu à gauche.', '')}</p>
          <div className="wl-actions"><button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>{tr('Retour', 'Back')}</button><button type="button" className="btn btn-primary" onClick={finish}>{tr('C’est parti', 'Let’s go')}</button></div>
        </>}
      </div>
    </div>
  );
}
