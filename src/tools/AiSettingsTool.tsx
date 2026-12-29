import { useEffect, useState } from 'react';
import { fmtSec, speedTest, type SpeedResult } from '../lib/speed';
import { getLang, setLang, tr as _tr } from '../lib/i18n';
import { aiCancel, aiInstall, aiRemove, clearInstallError, LOCAL_MODELS, recommended, SPEECH_MODELS, useAi, useAiStatus, useInstall } from '../lib/ai';
import { isDesktopApp } from '../lib/files';

const tr = _tr;

const go = (n: number) => (n >= 1e9 ? `${(n / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : `${Math.round(n / 1e6)} Mo`);

/** Carte d'installation d'un modèle (IA ou transcription) : choix, téléchargement avec progression, suppression. */
function InstallCard({ role, title, intro, models, installed, reco }: { role: 'llm' | 'speech'; title: string; intro: string; models: { id: string; label: string; name: string; size: number; note: string; speed?: string }[]; installed: string | null; reco: string }) {
  const inst = useInstall();
  const mine = inst && models.some((m) => m.id === inst.id) ? inst : null;
  const other = inst && !mine && !inst.err;
  const [choice, setChoice] = useState(installed ?? reco);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { if (installed) setChoice(installed); }, [installed]);
  const cur = models.find((m) => m.id === installed);
  const p = mine?.p;
  const pct = p && p.total ? Math.round((p.done / p.total) * 100) : 0;
  return (
    <div className="rs-card st-card">
      <div className="rs-card-head"><strong>{title}</strong><span className="rs-free">{tr('Gratuit, sur votre PC', 'Free')}</span></div>
      <p className="small">{intro}</p>
      {cur && !mine && <div className="st-on">
        <div><strong>{cur.label} · {cur.name}</strong><span className="muted small"> · {cur.size.toLocaleString('fr-FR')} Go · {tr('installée', 'installed')}</span></div>
        {!confirm ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(true)}>{tr('Supprimer', 'Remove')}</button>
          : <span className="small">{tr('Supprimer et libérer la place ?', 'Remove?')} <button type="button" className="btn btn-sm vl-danger" onClick={() => { void aiRemove(role); setConfirm(false); }}>{tr('Oui', 'Yes')}</button> <button type="button" className="linklike" onClick={() => setConfirm(false)}>{tr('Non', 'No')}</button></span>}
      </div>}
      <div className="st-models">
        {models.map((m) => <label key={m.id} className={`st-model${choice === m.id ? ' on' : ''}`}>
          <input type="radio" name={`m-${role}`} checked={choice === m.id} disabled={!!mine} onChange={() => setChoice(m.id)} />
          <span className="st-model-top"><strong>{m.label}</strong>{m.id === reco && <span className="rs-free">{tr('Conseillé pour votre PC', 'Recommended')}</span>}{m.id === installed && <span className="vl-soon">{tr('Installé', 'Installed')}</span>}</span>
          <span className="small">{m.name} · {m.size.toLocaleString('fr-FR')} Go</span>
          <span className="small muted">{m.speed ? tr(`Compte rendu d’entretien : ${m.speed}. ${m.note}`, m.note) : m.note}</span>
        </label>)}
      </div>
      {mine && !mine.err ? <div className="st-dl">
        <div className="ts-progress"><div style={{ width: `${pct}%` }} /><span className="small muted">{p ? `${p.step === 'moteur' ? tr('Moteur', 'Engine') : tr('Modèle', 'Model')} : ${go(p.done)} / ${go(p.total)} (${pct} %)` : tr('Préparation…', 'Starting…')}</span></div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void aiCancel()}>{tr('Annuler', 'Cancel')}</button>
        <p className="small muted">{tr('Vous pouvez continuer à utiliser le logiciel pendant le téléchargement.', 'You can keep working.')}</p>
      </div> : choice !== installed && <button type="button" className="btn btn-primary" disabled={!!other} onClick={() => void aiInstall(choice)}>
        {installed ? tr(`Remplacer par ${models.find((m) => m.id === choice)?.label} (${models.find((m) => m.id === choice)?.size.toLocaleString('fr-FR')} Go)`, 'Replace') : tr(`Installer (${models.find((m) => m.id === choice)?.size.toLocaleString('fr-FR')} Go)`, 'Install')}
      </button>}
      {other && <p className="small muted">{tr('Un autre téléchargement est en cours : attendez qu’il se termine.', 'Another download is running.')}</p>}
      {mine?.err && <p className="small vl-warn">{mine.err === 'annulé' ? tr('Téléchargement annulé.', 'Cancelled.') : tr(`Le téléchargement n’a pas abouti : ${mine.err}`, mine.err)} <button type="button" className="linklike" onClick={clearInstallError}>OK</button></p>}
      {installed && choice !== installed && !mine && <p className="small muted">{tr('L’ancien modèle sera supprimé : un seul à la fois.', 'The old model will be removed.')}</p>}
    </div>
  );
}

/** Onglet IA des Réglages : IA incluse (sur le PC), transcription, compte Claude/ChatGPT. */
function AiTab() {
  const [ai, setAi] = useAi();
  const st = useAiStatus();
  const desktop = isDesktopApp();
  useEffect(() => {
    const auto = sessionStorage.getItem('hr-autodl');
    if (auto && desktop) { sessionStorage.removeItem('hr-autodl'); void aiInstall(auto); }
  }, [desktop]);
  return (
    <div className="st-grid">
      {desktop ? <>
        <InstallCard role="llm" title={tr('IA incluse, sur votre PC', 'Built-in AI')} installed={st?.llm ?? null} reco={recommended()} models={LOCAL_MODELS}
          intro={tr('Une petite IA gratuite, téléchargée une seule fois, qui tourne sur votre ordinateur : pas de compte, pas d’internet, rien ne quitte le PC. Elle rédige les comptes rendus, les résumés et les dossiers.', 'A free AI that runs on your PC.')} />
        <InstallCard role="speech" title={tr('Transcription audio', 'Speech to text')} installed={st?.speech ?? null} reco="precise" models={SPEECH_MODELS}
          intro={tr('Le moteur qui transforme vos enregistrements d’entretien en texte, sur votre PC. Aucun enregistrement n’est envoyé sur internet.', 'Transcribes recordings on your PC.')} />
      </> : <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('IA incluse, sur votre PC', 'Built-in AI')}</strong></div>
        <p className="small">{tr('Disponible dans le logiciel installé sur Windows : une petite IA gratuite et la transcription audio, qui tournent sur l’ordinateur.', 'Available in the Windows app.')}</p>
      </div>}
      <SpeedCard />
      <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('Votre compte Claude ou ChatGPT', 'Your Claude or ChatGPT account')}</strong><span className="rs-paid">{tr('Facultatif', 'Optional')}</span></div>
        <p className="small">{tr('Pour les cas difficiles, ou si votre PC est trop juste. Gratuit ou avec abonnement, sans clé ni crédit à acheter. Le bouton prépare la demande sans les noms, ouvre Claude ou ChatGPT dans votre navigateur, et vous recollez la réponse : le logiciel remet les vrais noms.', 'Use your own account.')}</p>
        <label className="rs-keep small"><input type="checkbox" checked={ai.subscription} onChange={(e) => setAi({ ...ai, subscription: e.target.checked })} /> {tr('Afficher le bouton « Ouvrir dans… »', 'Show the button')}</label>
        <div className="seg st-provider">
          <button type="button" className={ai.provider === 'claude' ? 'active' : ''} onClick={() => setAi({ ...ai, provider: 'claude' })}>Claude</button>
          <button type="button" className={ai.provider === 'chatgpt' ? 'active' : ''} onClick={() => setAi({ ...ai, provider: 'chatgpt' })}>ChatGPT</button>
        </div>
      </div>
    </div>
  );
}

/** Test de vitesse : dit franchement si l'IA incluse vaut le coup sur ce PC. */
export function SpeedCard({ compact = false }: { compact?: boolean }) {
  const [res, setRes] = useState<SpeedResult | null>(() => { try { return JSON.parse(localStorage.getItem('hr-speed') ?? 'null'); } catch { return null; } });
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); const r = await speedTest(); localStorage.setItem('hr-speed', JSON.stringify(r)); setRes(r); setBusy(false); };
  const text = res && {
    rapide: tr('Votre PC est assez rapide pour l’IA incluse.', 'Fast PC.'),
    correct: tr('Votre PC convient pour les comptes rendus. La transcription audio sera assez lente : lancez-la et continuez à travailler, ou utilisez la transcription de Teams ou de Word.', 'OK PC.'),
    lent: tr('Votre PC est un peu juste : prenez le modèle Léger, ou utilisez votre compte Claude ou ChatGPT.', 'Slow PC.'),
  }[res.verdict];
  return (
    <div className={`rs-card st-speed v-${res?.verdict ?? 'none'}${compact ? ' compact' : ''}`}>
      <div className="rs-card-head"><strong>{tr('Votre PC peut-il faire tourner l’IA ?', 'Can your PC run the AI?')}</strong><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={run}>{busy ? tr('Test en cours…', 'Testing…') : res ? tr('Refaire le test', 'Test again') : tr('Tester mon PC (quelques secondes)', 'Test my PC')}</button></div>
      {res ? <>
        <p className="st-verdict"><span className={`st-dot ${res.verdict}`} /> {text}</p>
        <p className="small muted">{tr(`Compte rendu d’entretien : ${fmtSec(res.reportSec)}. Transcription d’un entretien de 45 min : environ ${res.transcribeMin45} min. (${res.cores} cœurs.)`, '')}</p>
      </> : <p className="small muted">{tr('Un petit calcul de quelques secondes pour savoir si l’IA incluse sera agréable à utiliser sur cet ordinateur.', 'A short test.')}</p>}
    </div>
  );
}

/** Onglet Général : ergonomie et réglages de base. */
function GeneralTab() {
  const read = (k: string, d: string) => localStorage.getItem(k) ?? d;
  const [theme, setThemeS] = useState(() => { try { return JSON.parse(localStorage.getItem('theme') ?? '"light"'); } catch { return 'light'; } });
  const [size, setSize] = useState(() => read('hr-text-size', '100'));
  const [start, setStart] = useState(() => read('hr-start-page', ''));
  const [motion, setMotion] = useState(() => read('hr-reduce-motion', '0') === '1');
  const [folded, setFolded] = useState(() => read('hr-side-folded', '0') === '1');
  const [confirmClear, setConfirmClear] = useState(false);
  const setTheme = (t: string) => { setThemeS(t); localStorage.setItem('theme', JSON.stringify(t)); window.dispatchEvent(new CustomEvent('prefs', { detail: 'theme' })); };
  useEffect(() => { localStorage.setItem('hr-text-size', size); document.documentElement.style.fontSize = `${size}%`; }, [size]);
  useEffect(() => { localStorage.setItem('hr-reduce-motion', motion ? '1' : '0'); document.documentElement.classList.toggle('reduce-motion', motion); }, [motion]);
  const Seg = ({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) => (
    <div className="seg">{options.map(([v, l]) => <button key={v} type="button" className={value === v ? 'active' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
  );
  return (
    <div className="st-grid">
      <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('Apparence', 'Appearance')}</strong></div>
        <div className="st-row"><span>{tr('Thème', 'Theme')}</span><Seg value={theme} options={[['light', tr('Clair', 'Light')], ['dark', tr('Sombre', 'Dark')]]} onChange={setTheme} /></div>
        <div className="st-row"><span>{tr('Taille du texte', 'Text size')}</span><Seg value={size} options={[['100', tr('Normale', 'Normal')], ['112', tr('Grande', 'Large')], ['125', tr('Très grande', 'Larger')]]} onChange={setSize} /></div>
        <label className="st-row"><span>{tr('Réduire les animations', 'Reduce motion')}</span><input type="checkbox" checked={motion} onChange={(e) => setMotion(e.target.checked)} /></label>
      </div>
      <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('Démarrage et menu', 'Start and menu')}</strong></div>
        <div className="st-row"><span>{tr('Page à l’ouverture', 'Start page')}</span>
          <select value={start} onChange={(e) => { setStart(e.target.value); localStorage.setItem('hr-start-page', e.target.value); }}>
            <option value="">{tr('Accueil', 'Home')}</option><option value="agenda">{tr('Mon agenda', 'My calendar')}</option><option value="echeances">{tr('Échéances RH', 'HR deadlines')}</option><option value="veille">{tr('Actualités RH', 'HR news')}</option>
          </select></div>
        <label className="st-row"><span>{tr('Menu de gauche replié au démarrage', 'Start with the menu hidden')}</span><input type="checkbox" checked={folded} onChange={(e) => { setFolded(e.target.checked); localStorage.setItem('hr-side-folded', e.target.checked ? '1' : '0'); }} /></label>
        <div className="st-row"><span>{tr('Langue', 'Language')}</span><Seg value={getLang()} options={[['fr', 'Français'], ['en', 'English']]} onChange={(l) => { setLang(l as 'fr' | 'en'); location.reload(); }} /></div>
      </div>
      <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('Mes données', 'My data')}</strong></div>
        <p className="small">{tr('Tout ce que vous faites reste sur cet ordinateur : favoris, récents, sources, échéances, modèles modifiés.', 'Everything stays on this computer.')}</p>
        <div className="ai-action-row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { localStorage.removeItem('hr-welcome'); window.dispatchEvent(new Event('show-welcome')); }}>{tr('Revoir la fenêtre de bienvenue', 'Show welcome again')}</button>
          {!confirmClear ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>{tr('Effacer mes favoris et récents', 'Clear favorites and recents')}</button>
            : <><span className="small">{tr('Sûr ?', 'Sure?')}</span><button type="button" className="btn btn-sm vl-danger" onClick={() => { localStorage.removeItem('recent'); localStorage.removeItem('favorites'); window.dispatchEvent(new CustomEvent('prefs', { detail: 'favorites' })); window.dispatchEvent(new CustomEvent('prefs', { detail: 'recent' })); setConfirmClear(false); }}>{tr('Oui, effacer', 'Yes')}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>{tr('Annuler', 'Cancel')}</button></>}
        </div>
      </div>
      <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('À propos', 'About')}</strong></div>
        <p className="small">{tr('HR Ultimate : le quotidien RH simplifié. Gratuit, open source, vos données restent sur votre PC. Les mises à jour s’installent toutes seules.', 'HR Ultimate.')}</p>
      </div>
    </div>
  );
}

export function AiSettingsTool() {
  const fromHash = () => (window.location.hash.includes('reglages/ia') ? 'ia' : 'general');
  const [tab, setTab] = useState<'general' | 'ia'>(fromHash);
  useEffect(() => { const f = () => setTab(fromHash()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return (
    <section className="tool tool-wide vl rs st">
      <div className="vl-head">
        <h1>{tr('Réglages', 'Settings')}</h1>
      </div>
      <div className="seg st-tabs">
        <a href="#/reglages" className={tab === 'general' ? 'active' : ''}>{tr('Général', 'General')}</a>
        <a href="#/reglages/ia" className={tab === 'ia' ? 'active' : ''}>{tr('Intelligence artificielle', 'AI')}</a>
      </div>
      {tab === 'general' ? <GeneralTab /> : <>
        <p className="muted st-intro">{tr('Choisissez comment HR Ultimate utilise l’IA pour les comptes rendus, les résumés et les dossiers. Tout le reste du logiciel marche sans IA.', 'Choose how HR Ultimate uses AI.')}</p>
        <AiTab />
      </>}
    </section>
  );
}
