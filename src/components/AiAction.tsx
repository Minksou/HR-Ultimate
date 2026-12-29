import { useState } from 'react';
import { aiCancel, aiGenerate, openInAssistant, useAi, useAiStatus, LOCAL_MODELS } from '../lib/ai';
import { isDesktopApp } from '../lib/files';
import { tr } from '../lib/i18n';

export const AI_SYSTEM = 'Tu es un assistant pour les ressources humaines en France. Réponds en français, de façon claire et structurée (titres, listes), en t’appuyant uniquement sur le texte fourni. N’invente rien : si une information manque, dis-le.';

/**
 * Bouton IA commun :
 * - IA incluse (sur le PC) si elle est installée : le texte s'écrit en direct ;
 * - « Ouvrir dans Claude / ChatGPT » : la demande, sans les noms, est copiée et l'application ou le site s'ouvre ; on recolle la réponse.
 */
export function AiAction({ prompt, onPasted, system = AI_SYSTEM, label, accountOnly = false }: { prompt: () => string; onPasted: (text: string) => void; system?: string; label?: string; /** Sans l'IA incluse (questions de droit : trop de risques d'erreur) */ accountOnly?: boolean }) {
  const [ai, setAi] = useAi();
  const st = useAiStatus();
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState('');
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const who = ai.provider === 'chatgpt' ? 'ChatGPT' : 'Claude';
  const local = accountOnly ? undefined : LOCAL_MODELS.find((m) => m.id === st?.llm);
  const copy = async () => { setPasting(true); try { await navigator.clipboard.writeText(prompt()); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* presse-papiers indisponible */ } };
  const run = async () => {
    setErr(null); setLive('');
    try {
      const out = await aiGenerate(system, prompt(), (t) => setLive(t));
      setLive(null);
      if (out.trim()) onPasted(out.trim());
    } catch (e) { setLive(null); setErr(String(e)); }
  };
  if (!local && !ai.subscription) return <p className="small muted ai-action-note">{accountOnly ? tr('Le bouton Claude / ChatGPT est désactivé.', 'The Claude / ChatGPT button is off.') : tr('L’IA est désactivée.', 'AI is off.')} <a href="#/reglages/ia">{tr('L’activer dans les Réglages', 'Turn it on in Settings')}</a></p>;
  return (
    <div className="ai-action">
      <div className="ai-action-row">
        {local && <button type="button" className="btn btn-primary btn-sm" disabled={live !== null} onClick={run}>{live !== null ? tr('L’IA écrit…', 'Writing…') : label ?? tr('Rédiger avec l’IA incluse', 'Write with the built-in AI')}</button>}
        {!local && !accountOnly && isDesktopApp() && <a className="btn btn-ghost btn-sm" href="#/reglages/ia">{tr('Installer l’IA incluse (gratuit)', 'Install the built-in AI')}</a>}
        {ai.subscription && <>
          <button type="button" className={`btn btn-sm ${local ? 'btn-ghost' : 'btn-primary'}`} onClick={() => { void openInAssistant(ai, prompt()); setPasting(true); }}>{tr(`Ouvrir dans ${who}`, `Open in ${who}`)}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{copied ? tr('Demande copiée', 'Copied') : tr('Copier la demande', 'Copy the request')}</button>
          <span className="small muted">{tr('Avec', 'With')}{' '}
            <select className="ai-who" aria-label={tr('Assistant à ouvrir', 'Assistant to open')} value={`${ai.provider}-${isDesktopApp() ? ai.target : 'site'}`} onChange={(e) => { const [provider, target] = e.target.value.split('-') as ['claude' | 'chatgpt', 'app' | 'site']; setAi({ ...ai, provider, target }); }}>
              {(['claude', 'chatgpt'] as const).flatMap((p) => (isDesktopApp() ? (['app', 'site'] as const) : (['site'] as const)).map((t) => <option key={p + t} value={`${p}-${t}`}>{p === 'claude' ? 'Claude' : 'ChatGPT'} ({t === 'app' ? tr('application', 'app') : tr('site web', 'website')})</option>))}
            </select>
          </span>
        </>}
      </div>
      <p className="small muted ai-action-note">
        {local ? tr(`IA incluse : ${local.name}, sur votre PC. Rien n’est envoyé sur internet.`, 'Built-in AI, on your PC.') : ''}
        {ai.subscription ? tr(` ${local ? 'Pour un cas difficile' : 'Avec votre compte'} ${who} : la demande, sans les noms, est copiée et ${who} s’ouvre ; recopiez ensuite la réponse ici.`, '') : ''}
      </p>
      {live !== null && <div className="ai-live">
        <div className="ai-live-head"><span className="small muted">{live ? tr('L’IA écrit sur votre PC…', 'Writing…') : tr('Démarrage de l’IA sur votre PC (quelques secondes la première fois)…', 'Starting…')}</span><button type="button" className="linklike small" onClick={() => void aiCancel()}>{tr('Arrêter', 'Stop')}</button></div>
        {live && <div className="ai-live-text"><AiText text={live} /></div>}
      </div>}
      {err && <p className="small vl-warn">{tr(`L’IA incluse n’a pas pu répondre : ${err}`, err)}</p>}
      {pasting && <div className="ai-paste">
        <label className="small strong">{tr(`Collez ici la réponse de ${who} :`, `Paste ${who}'s answer:`)}</label>
        <textarea className="rs-question" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} />
        <div className="ai-action-row">
          <button type="button" className="btn btn-primary btn-sm" disabled={!paste.trim()} onClick={() => { onPasted(paste.trim()); setPasting(false); setPaste(''); }}>{tr('Mettre en forme', 'Format')}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPasting(false)}>{tr('Annuler', 'Cancel')}</button>
        </div>
      </div>}
    </div>
  );
}

/** Affiche une réponse d'IA écrite en Markdown simple (titres, listes, gras). */
export function AiText({ text }: { text: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1$2').replace(/\*\*/g, '')));
  return <>{text.split('\n').map((l, i) => {
    const t = l.trim();
    if (!t || /^-{3,}$/.test(t)) return null;
    if (/^#\s/.test(t)) return <h2 key={i}>{inline(t.replace(/^#\s+/, ''))}</h2>;
    if (/^#{2,}\s/.test(t)) return <h3 key={i}>{inline(t.replace(/^#+\s+/, ''))}</h3>;
    if (/^[-*•]\s/.test(t)) return <li key={i}>{inline(t.replace(/^[-*•]\s+/, ''))}</li>;
    if (/^\d+[.)]\s/.test(t)) return <li key={i} className="ai-num">{inline(t)}</li>;
    return <p key={i}>{inline(t)}</p>;
  })}</>;
}
