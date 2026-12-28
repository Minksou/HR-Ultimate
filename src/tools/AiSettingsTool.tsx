import { useState } from 'react';
import { deviceRam, LOCAL_MODELS, recommended, SPEECH_MODELS, useAi } from '../lib/ai';
import { tr } from '../lib/i18n';

/** Réglages → IA (MAQUETTE) : IA incluse sur le PC, abonnement Claude/ChatGPT, clé API (avancé). */
export function AiSettingsTool() {
  const [ai, setAi] = useAi();
  const ram = deviceRam();
  const reco = recommended(ram);
  const [choice, setChoice] = useState(ai.local ?? reco);
  const [dl, setDl] = useState<number | null>(null);
  const [adv, setAdv] = useState(false);
  const model = LOCAL_MODELS.find((m) => m.id === ai.local);

  const download = () => {
    setDl(0);
    let p = 0;
    const id = window.setInterval(() => {
      p += 6 + Math.random() * 8;
      if (p >= 100) { window.clearInterval(id); setDl(null); setAi({ ...ai, local: choice }); return; }
      setDl(p);
    }, 150);
  };

  return (
    <section className="tool tool-wide vl rs st">
      <div className="vl-head">
        <h1>{tr('Réglages', 'Settings')}</h1>
        <p className="muted">{tr('Choisissez comment HR Ultimate utilise l’IA pour les comptes rendus, les résumés et les dossiers. Tout le reste du logiciel marche sans IA.', 'Choose how HR Ultimate uses AI.')}</p>
      </div>
      <p className="tpl-note">{tr('Maquette : le téléchargement est simulé. Les temps indiqués viennent d’un vrai essai sur une machine comparable à un portable ordinaire (4 cœurs, 16 Go).', 'Mock-up.')}</p>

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
              ? <button type="button" className="btn btn-primary" onClick={download}>{tr(`Activer l’IA incluse (${LOCAL_MODELS.find((m) => m.id === choice)?.size.toLocaleString('fr-FR')} Go)`, 'Turn on')}</button>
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
    </section>
  );
}
