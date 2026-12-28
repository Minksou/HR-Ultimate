import { useEffect, useState } from 'react';
import { fmtSec, speedTest, type SpeedResult } from '../lib/speed';
import { getLang, setLang, tr as _tr } from '../lib/i18n';
import { loadAi, deviceRam, LOCAL_MODELS, recommended, SPEECH_MODELS, useAi } from '../lib/ai';

const tr = _tr;

/** Onglet IA des Réglages (MAQUETTE) : test du PC, IA incluse, abonnement Claude/ChatGPT, clé API (avancé). */
function AiTab() {
  const [ai, setAi] = useAi();
  const ram = deviceRam();
  const reco = recommended(ram);
  const [choice, setChoice] = useState(ai.local ?? reco);
  const [dl, setDl] = useState<number | null>(null);
  const [adv, setAdv] = useState(false);
  const model = LOCAL_MODELS.find((m) => m.id === ai.local);
  useEffect(() => {
    const auto = sessionStorage.getItem('hr-autodl');
    if (auto && !ai.local) { sessionStorage.removeItem('hr-autodl'); setChoice(auto); window.setTimeout(() => download(auto), 300); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const download = (mid = choice) => {
    setDl(0);
    let p = 0;
    const timer = window.setInterval(() => {
      p += 6 + Math.random() * 8;
      if (p >= 100) { window.clearInterval(timer); setDl(null); setAi({ ...loadAi(), local: mid }); return; }
      setDl(p);
    }, 150);
  };

  return (
    <>
      <SpeedCard />
      <div className="st-grid">
        <div className="rs-card st-card">
          <div className="rs-card-head"><strong>{tr('IA incluse, sur votre PC', 'Built-in AI')}</strong><span className="rs-free">{tr('Gratuit, sans compte', 'Free')}</span></div>
          <p className="small">{tr('Une IA gratuite, téléchargée une seule fois, qui tourne sur votre ordinateur. Pas de compte, pas d’abonnement, pas besoin d’internet, et rien ne quitte le PC.', 'A free AI that runs on your PC.')}</p>
          {model ? <div className="st-on">
            <div><strong>{model.name}</strong><span className="muted small"> · {model.size.toLocaleString('fr-FR')} Go · {tr('activée', 'on')}</span></div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAi({ ...ai, local: null })}>{tr('Supprimer et libérer la place', 'Remove')}</button>
          </div> : <>
            <p className="small muted">{tr(`Votre PC a environ ${ram} Go de mémoire. Nous conseillons : ${LOCAL_MODELS.find((m) => m.id === reco)?.label}.`, 'Recommended model.')}</p>
            <div className="st-models">
              {LOCAL_MODELS.map((m) => <label key={m.id} className={`st-model${choice === m.id ? ' on' : ''}${ram < m.ram / 2 ? ' dim' : ''}`}>
                <input type="radio" name="model" checked={choice === m.id} onChange={() => setChoice(m.id)} />
                <span className="st-model-top"><strong>{m.label}</strong>{m.id === reco && <span className="rs-free">{tr('Conseillé pour votre PC', 'Recommended')}</span>}</span>
                <span className="small">{m.name} · {m.size.toLocaleString('fr-FR')} Go</span>
                <span className="small muted">{tr(`Compte rendu d’entretien : ${m.speed}. ${m.note}`, m.note)}</span>
              </label>)}
            </div>
            {dl === null
              ? <button type="button" className="btn btn-primary" onClick={() => download()}>{tr(`Activer l’IA incluse (${LOCAL_MODELS.find((m) => m.id === choice)?.size.toLocaleString('fr-FR')} Go)`, 'Turn on')}</button>
              : <div className="ts-progress"><div style={{ width: `${dl}%` }} /><span className="small muted">{tr('Téléchargement', 'Downloading')} {Math.round(dl)} %</span></div>}
          </>}
        </div>

        <div className="rs-card st-card">
          <div className="rs-card-head"><strong>{tr('Transcription audio', 'Speech to text')}</strong><span className="rs-free">{tr('Gratuit, sur votre PC', 'Free')}</span></div>
          <p className="small">{tr('Le moteur qui transforme vos enregistrements en texte. Il se télécharge la première fois que vous transcrivez.', 'Downloaded on first use.')}</p>
          <div className="st-models">
            {SPEECH_MODELS.map((m) => <label key={m.id} className={`st-model${ai.speech === m.id ? ' on' : ''}`}>
              <input type="radio" name="speech" checked={ai.speech === m.id} onChange={() => setAi({ ...ai, speech: m.id })} />
              <span className="st-model-top"><strong>{m.label}</strong>{m.id === 'precise' && <span className="rs-free">{tr('Conseillé', 'Recommended')}</span>}</span>
              <span className="small">{m.name} · {m.size.toLocaleString('fr-FR')} Go</span>
              <span className="small muted">{m.note}</span>
            </label>)}
          </div>
        </div>

        <div className="rs-card st-card">
          <div className="rs-card-head"><strong>{tr('Votre abonnement Claude ou ChatGPT', 'Your Claude or ChatGPT subscription')}</strong><span className="rs-paid">{tr('Facultatif', 'Optional')}</span></div>
          <p className="small">{tr('Pour les cas difficiles, vous pouvez utiliser votre propre abonnement, ou un compte gratuit. Le bouton prépare le texte (sans les noms), ouvre Claude ou ChatGPT, et vous recollez la réponse : le logiciel remet les vrais noms et la met en forme.', 'Use your own subscription.')}</p>
          <label className="rs-keep small"><input type="checkbox" checked={ai.subscription} onChange={(e) => setAi({ ...ai, subscription: e.target.checked })} /> {tr('Afficher le bouton « Ouvrir dans… » à côté des boutons IA', 'Show the button')}</label>
          {ai.subscription && <div className="seg st-provider">
            <button type="button" className={ai.provider === 'claude' ? 'active' : ''} onClick={() => setAi({ ...ai, provider: 'claude' })}>Claude</button>
            <button type="button" className={ai.provider === 'chatgpt' ? 'active' : ''} onClick={() => setAi({ ...ai, provider: 'chatgpt' })}>ChatGPT</button>
          </div>}
        </div>

        <div className="rs-card st-card">
          <button type="button" className="linklike small st-adv" onClick={() => setAdv(!adv)}>{adv ? '▾' : '▸'} {tr('Avancé : clé API', 'Advanced: API key')}</button>
          {adv && <>
            <p className="small muted">{tr('Pour les connaisseurs : avec une clé API (Claude, OpenAI, Gemini ou Mistral), les boutons IA utilisent directement ce service, sans copier-coller. Payant à l’utilisation. La clé est rangée dans le coffre-fort de Windows.', 'For advanced users.')}</p>
            <input className="filter" type="password" value={ai.apiKey} placeholder="sk-ant-…" onChange={(e) => setAi({ ...ai, apiKey: e.target.value })} />
          </>}
        </div>
      </div>
    </>
  );
}

/** Test de vitesse : dit franchement si l'IA incluse vaut le coup sur ce PC. */
export function SpeedCard({ compact = false }: { compact?: boolean }) {
  const [res, setRes] = useState<SpeedResult | null>(() => { try { return JSON.parse(localStorage.getItem('hr-speed') ?? 'null'); } catch { return null; } });
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); const r = await speedTest(); localStorage.setItem('hr-speed', JSON.stringify(r)); setRes(r); setBusy(false); };
  const text = res && {
    rapide: tr('Votre PC est assez rapide : l’IA incluse est conseillée.', 'Fast PC.'),
    correct: tr('Votre PC convient pour les comptes rendus. La transcription audio sera lente : lancez-la et continuez à travailler, ou utilisez Teams ou Word pour transcrire.', 'OK PC.'),
    lent: tr('Votre PC est un peu juste pour l’IA incluse. Utilisez plutôt votre abonnement Claude ou ChatGPT.', 'Slow PC.'),
  }[res.verdict];
  return (
    <div className={`rs-card st-speed v-${res?.verdict ?? 'none'}${compact ? ' compact' : ''}`}>
      <div className="rs-card-head"><strong>{tr('Votre PC peut-il faire tourner l’IA ?', 'Can your PC run the AI?')}</strong><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={run}>{busy ? tr('Test en cours…', 'Testing…') : res ? tr('Refaire le test', 'Test again') : tr('Tester mon PC (quelques secondes)', 'Test my PC')}</button></div>
      {res ? <>
        <p className="st-verdict"><span className={`st-dot ${res.verdict}`} /> {text}</p>
        <p className="small muted">{tr(`Compte rendu d’entretien : ${fmtSec(res.reportSec)}. Transcription d’un entretien de 45 min : environ ${res.transcribeMin45} min. (${res.cores} cœurs, environ ${res.ram} Go de mémoire.)`, '')}</p>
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
        <p className="tpl-note">{tr('Maquette : le téléchargement est simulé. Les temps viennent d’un vrai essai sur une machine comparable à un portable ordinaire (4 cœurs, 16 Go).', 'Mock-up.')}</p>
        <AiTab />
      </>}
    </section>
  );
}
