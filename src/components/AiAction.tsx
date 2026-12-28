import { useState } from 'react';
import { openInAssistant, useAi } from '../lib/ai';
import { tr } from '../lib/i18n';

/**
 * Bouton IA commun (version 0.7) : « Ouvrir dans Claude / ChatGPT » avec votre abonnement.
 * La demande, sans les noms, est copiée et le site s'ouvre ; on recolle ensuite la réponse ici.
 * L'IA incluse sur le PC arrive dans la version suivante.
 */
export function AiAction({ prompt, onPasted }: { prompt: () => string; onPasted: (text: string) => void }) {
  const [ai, setAi] = useAi();
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState('');
  const [copied, setCopied] = useState(false);
  const who = ai.provider === 'chatgpt' ? 'ChatGPT' : 'Claude';
  const copy = async () => { setPasting(true); try { await navigator.clipboard.writeText(prompt()); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* presse-papiers indisponible */ } };
  if (!ai.subscription) return <p className="small muted ai-action-note">{tr('L’IA est désactivée.', 'AI is off.')} <a href="#/reglages/ia">{tr('L’activer dans les Réglages', 'Turn it on in Settings')}</a></p>;
  return (
    <div className="ai-action">
      <div className="ai-action-row">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { void openInAssistant(ai.provider, prompt()); setPasting(true); }}>{tr(`Ouvrir dans ${who}`, `Open in ${who}`)}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{copied ? tr('Demande copiée', 'Copied') : tr('Copier la demande', 'Copy the request')}</button>
        <span className="small muted">{tr('Avec', 'With')}{' '}
          <select className="ai-who" value={ai.provider} onChange={(e) => setAi({ ...ai, provider: e.target.value as 'claude' | 'chatgpt' })}>
            <option value="claude">Claude</option>
            <option value="chatgpt">ChatGPT</option>
          </select>
        </span>
      </div>
      <p className="small muted ai-action-note">
        {tr(`Utilise votre compte ${who} (gratuit ou abonnement). La demande, sans les noms, est copiée et ${who} s’ouvre : si elle n’apparaît pas, collez-la avec Ctrl+V. Recopiez ensuite la réponse ici. L’IA incluse sur votre PC arrive dans la prochaine version.`, `Uses your ${who} account.`)}
      </p>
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
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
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
