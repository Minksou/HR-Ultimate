import { useEffect, useState } from 'react';
import { fits, fmtSec, go as mem, loadPc, testPc, type PcResult } from '../lib/speed';
import { getLang, setLang, tr as _tr } from '../lib/i18n';
import { assistantInstalled, aiCancel, aiInstall, aiRetune, onAiProgress, reportSeconds, type Tuning, aiRemove, clearInstallError, LOCAL_MODELS, recommended, SPEECH_MODELS, useAi, useAiStatus, useInstall } from '../lib/ai';
import { isDesktopApp } from '../lib/files';

const tr = _tr;

const go = (n: number) => (n >= 1e9 ? `${(n / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : `${Math.round(n / 1e6)} Mo`);

/** Carte d'installation d'un modèle (IA ou transcription) : choix, téléchargement avec progression, suppression. */
function InstallCard({ role, title, intro, models, installed, reco, tuning }: { role: 'llm' | 'speech'; title: string; intro: string; models: { id: string; label: string; name: string; size: number; note: string }[]; installed: string | null; reco: string; tuning?: Tuning | null }) {
  const inst = useInstall();
  const mine = inst && models.some((m) => m.id === inst.id) ? inst : null;
  const other = inst && !mine && !inst.err;
  const [choice, setChoice] = useState(installed ?? reco);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { setChoice(installed ?? reco); }, [installed, reco]);
  const pc = loadPc();
  const tuning_ = mine?.p?.task === 'tune';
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
      {role === 'llm' && cur && !mine && (tuning ? <p className="small">
        {tr(`Mesuré sur ce PC : un compte rendu d’entretien prend ${fmtSec(reportSeconds(tuning))}, avec ${tuning.gpu ? `votre carte graphique (${tuning.gpu})` : 'le processeur'}.`, 'Measured on this PC.')} <button type="button" className="linklike" onClick={() => void aiRetune(cur.id)}>{tr('Mesurer à nouveau', 'Measure again')}</button>
        {reportSeconds(tuning) > 180 && cur.id !== 'leger' && <><br /><span className="vl-warn">{tr('C’est lent : un modèle plus petit serait plus agréable.', 'Slow: try a smaller model.')}</span></>}
      </p> : <p className="small">{tr('Vitesse pas encore mesurée, ou réglage remis sur le processeur.', 'Not measured yet.')} <button type="button" className="linklike" onClick={() => void aiRetune(cur.id)}>{tr('Mesurer', 'Measure')}</button></p>)}
      <div className="st-models">
        {models.map((m) => <label key={m.id} className={`st-model${choice === m.id ? ' on' : ''}`}>
          <input type="radio" name={`m-${role}`} checked={choice === m.id} disabled={!!mine || !fits(m.id, pc)} onChange={() => setChoice(m.id)} />
          <span className="st-model-top"><strong>{m.label}</strong>{m.id === reco && (role === 'speech' || pc) && <span className="rs-free">{role === 'speech' ? tr('Conseillé', 'Recommended') : tr('Conseillé pour votre PC', 'Recommended')}</span>}{!fits(m.id, pc) && <span className="vl-soon">{tr('Trop lourd pour ce PC', 'Too heavy')}</span>}{m.id === installed && <span className="vl-soon">{tr('Installé', 'Installed')}</span>}</span>
          <span className="small">{m.name} · {m.size.toLocaleString('fr-FR')} Go</span>
          <span className="small muted">{m.note}</span>
        </label>)}
      </div>
      {tuning_ && !mine?.err ? <div className="st-dl">
        <div className="ts-progress"><div style={{ width: `${(p?.done ?? 0) * 50 + 10}%` }} /><span className="small muted">{p?.step === 'processeur' ? tr('Essai avec le processeur…', 'Testing CPU…') : tr('Essai avec la carte graphique…', 'Testing GPU…')}</span></div>
        <p className="small muted">{tr('Modèle installé. Le logiciel mesure ce qui va le plus vite sur ce PC (une à deux minutes).', 'Measuring speed.')}</p>
      </div> : mine && !mine.err ? <div className="st-dl">
        <div className="ts-progress"><div style={{ width: `${pct}%` }} /><span className="small muted">{p ? `${p.step === 'moteur' ? tr('Moteur', 'Engine') : tr('Modèle', 'Model')} : ${go(p.done)} / ${go(p.total)} (${pct} %)` : tr('Préparation…', 'Starting…')}</span></div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void aiCancel()}>{tr('Annuler', 'Cancel')}</button>
        <p className="small muted">{tr('Vous pouvez continuer à utiliser le logiciel pendant le téléchargement.', 'You can keep working.')}</p>
      </div> : choice !== installed && <button type="button" className="btn btn-primary" disabled={!!other} onClick={() => void aiInstall(choice)}>
        {installed ? tr(`Remplacer par ${models.find((m) => m.id === choice)?.label} (${models.find((m) => m.id === choice)?.size.toLocaleString('fr-FR')} Go)`, 'Replace') : tr(`Installer (${models.find((m) => m.id === choice)?.size.toLocaleString('fr-FR')} Go)`, 'Install')}
      </button>}
      {other && <p className="small muted">{tr('Un autre téléchargement est en cours : attendez qu’il se termine.', 'Another download is running.')}</p>}
      {mine?.err && <p className="small vl-warn">{mine.err === 'annulé' ? tr('Téléchargement annulé.', 'Cancelled.') : tr(`L’installation n’a pas abouti : ${mine.err}`, mine.err)} <button type="button" className="linklike" onClick={clearInstallError}>OK</button></p>}
      {installed && choice !== installed && !mine && <p className="small muted">{tr('L’ancien modèle sera supprimé : un seul à la fois.', 'The old model will be removed.')}</p>}
    </div>
  );
}

/** Onglet IA des Réglages : IA incluse (sur le PC), transcription, compte Claude/ChatGPT. */
function AiTab() {
  const [ai, setAi] = useAi();
  const [hasApp, setHasApp] = useState<boolean | null>(null);
  useEffect(() => { setHasApp(null); void assistantInstalled(ai.provider).then(setHasApp); }, [ai.provider]);
  const st = useAiStatus();
  const desktop = isDesktopApp();
  useEffect(() => {
    const auto = sessionStorage.getItem('hr-autodl');
    if (!auto || !desktop) return;
    sessionStorage.removeItem('hr-autodl');
    // Le test du PC d'abord, pour installer le bon modèle
    void (loadPc() ? Promise.resolve() : testPc().then(() => {}, () => {})).then(() => aiInstall(recommended()));
  }, [desktop]);
  return (
    <div className="st-grid">
      <SpeedCard />
      {desktop ? <>
        <InstallCard role="llm" title={tr('IA incluse, sur votre PC', 'Built-in AI')} installed={st?.llm ?? null} tuning={st?.tuning && st.tuning.write > 0 ? st.tuning : null} reco={recommended()} models={LOCAL_MODELS}
          intro={tr('Une petite IA gratuite, téléchargée une seule fois, qui tourne sur votre ordinateur : pas de compte, pas d’internet, rien ne quitte le PC. Elle rédige les comptes rendus d’entretien, les résumés d’articles et les récapitulatifs.', 'A free AI that runs on your PC.')} />
        <InstallCard role="speech" title={tr('Transcription audio', 'Speech to text')} installed={st?.speech ?? null} reco="precise" models={SPEECH_MODELS}
          intro={tr('Le moteur qui transforme vos enregistrements d’entretien en texte, sur votre PC. Aucun enregistrement n’est envoyé sur internet.', 'Transcribes recordings on your PC.')} />
      </> : <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('IA incluse, sur votre PC', 'Built-in AI')}</strong></div>
        <p className="small">{tr('Disponible dans le logiciel installé sur Windows : une petite IA gratuite et la transcription audio, qui tournent sur l’ordinateur.', 'Available in the Windows app.')}</p>
      </div>}
      <div className="rs-card st-card">
        <div className="rs-card-head"><strong>{tr('Votre compte Claude ou ChatGPT', 'Your Claude or ChatGPT account')}</strong><span className="rs-paid">{tr('Facultatif', 'Optional')}</span></div>
        <p className="small">{tr('Pour la Recherche approfondie, les cas difficiles, ou si votre PC est trop juste. Gratuit ou avec abonnement, sans clé ni crédit à acheter. Le bouton prépare la demande sans les noms, ouvre Claude ou ChatGPT (application ou site web), et vous recollez la réponse : le logiciel remet les vrais noms.', 'Use your own account.')}</p>
        <label className="rs-keep small"><input type="checkbox" checked={ai.subscription} onChange={(e) => setAi({ ...ai, subscription: e.target.checked })} /> {tr('Afficher le bouton « Ouvrir dans… »', 'Show the button')}</label>
        <div className="seg st-provider">
          <button type="button" className={ai.provider === 'claude' ? 'active' : ''} onClick={() => setAi({ ...ai, provider: 'claude' })}>Claude</button>
          <button type="button" className={ai.provider === 'chatgpt' ? 'active' : ''} onClick={() => setAi({ ...ai, provider: 'chatgpt' })}>ChatGPT</button>
        </div>
        {desktop && <>
          <div className="seg st-provider">
            <button type="button" className={ai.target === 'app' ? 'active' : ''} onClick={() => setAi({ ...ai, target: 'app' })}>{tr('Application', 'App')}</button>
            <button type="button" className={ai.target === 'site' ? 'active' : ''} onClick={() => setAi({ ...ai, target: 'site' })}>{tr('Site web', 'Website')}</button>
          </div>
          {ai.target === 'app' && hasApp !== null && <p className="small muted">{hasApp ? tr(`Application ${ai.provider === 'claude' ? 'Claude' : 'ChatGPT'} trouvée sur ce PC.`, 'App found.') : tr(`Application ${ai.provider === 'claude' ? 'Claude' : 'ChatGPT'} non trouvée sur ce PC : le site web s’ouvrira à la place.`, 'App not found: the website will open.')}</p>}
        </>}
      </div>
    </div>
  );
}

/** Test du PC : mémoire, carte graphique, processeur, et modèle conseillé. */
export function SpeedCard() {
  const [res, setRes] = useState<PcResult | null>(loadPc);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dl, setDl] = useState<number | null>(null);
  useEffect(() => { const f = () => setRes(loadPc()); window.addEventListener('ai-status', f); return () => window.removeEventListener('ai-status', f); }, []);
  const run = async () => {
    setBusy(true); setErr(null);
    const stop = await onAiProgress((p) => { if (p.task === 'test') setDl(Math.round((p.done / Math.max(1, p.total)) * 100)); });
    try { setRes(await testPc()); } catch (e) { setErr(String(e)); }
    stop(); setDl(null); setBusy(false);
  };
  const reco = res && LOCAL_MODELS.find((m) => m.id === res.reco);
  return (
    <div className={`rs-card st-speed v-${res?.verdict ?? 'none'}`}>
      <div className="rs-card-head"><strong>{tr('Quelle IA pour votre PC ?', 'Which AI for your PC?')}</strong><button type="button" className={`btn btn-sm ${res ? 'btn-ghost' : 'btn-primary'}`} disabled={busy} onClick={run}>{busy ? (dl !== null ? `${tr('Préparation', 'Preparing')} ${dl} %` : tr('Test en cours…', 'Testing…')) : res ? tr('Refaire le test', 'Test again') : tr('Tester mon PC', 'Test my PC')}</button></div>
      {res && reco ? <>
        <p className="st-verdict"><span className={`st-dot ${res.verdict}`} /> <span>{tr('Modèle conseillé : ', 'Recommended: ')}<strong>{reco.label} ({reco.name})</strong></span></p>
        <p className="small muted">{[res.gpu ? `${tr('Carte graphique :', 'GPU:')} ${res.gpu.name}, ${mem(res.gpu.memory)}` : tr('Pas de carte graphique utilisable : l’IA utilisera le processeur', 'No usable GPU'), res.ram ? `${mem(res.ram)} ${tr('de mémoire', 'RAM')}` : '', tr(`processeur à ${res.cores} cœurs logiques`, `${res.cores} threads`)].filter(Boolean).join(' · ')}</p>
        {res.verdict === 'lent' && <p className="small">{tr('Votre PC est un peu juste : votre compte Claude ou ChatGPT sera plus agréable.', 'Slow PC.')}</p>}
      </> : !err && <p className="small muted">{tr('Le logiciel lit la carte graphique, la mémoire et la puissance du processeur, puis conseille le meilleur modèle. La première fois, il télécharge le moteur (31 Mo).', 'Reads GPU, memory and CPU, then recommends a model.')}</p>}
      {err && <p className="small vl-warn">{tr(`Le test n’a pas abouti : ${err}`, err)}</p>}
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
