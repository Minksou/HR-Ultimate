import { useState } from 'react';
import { LOCAL_MODELS, openInAssistant, useAi } from '../lib/ai';
import { tr } from '../lib/i18n';

/**
 * Bouton IA commun : IA incluse (si activée), sinon lien vers les Réglages ;
 * et, si l'option est cochée, « Ouvrir dans Claude / ChatGPT » + zone pour recoller la réponse.
 */
export function AiAction({ label, prompt, onRun, onPasted }: { label: string; prompt: () => string; onRun: () => void; onPasted?: (text: string) => void }) {
  const [ai] = useAi();
  const [busy, setBusy] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState('');
  const model = LOCAL_MODELS.find((m) => m.id === ai.local);
  const run = () => { setBusy(true); window.setTimeout(() => { setBusy(false); onRun(); }, 1400); };
  const who = ai.provider === 'claude' ? 'Claude' : 'ChatGPT';
  return (
    <div className="ai-action">
      <div className="ai-action-row">
        {model
          ? <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={run}>{busy ? tr('L’IA rédige sur votre PC…', 'Writing…') : label}</button>
          : <a className="btn btn-primary btn-sm" href="#/reglages/ia">{tr('Activer l’IA incluse (gratuit)', 'Turn on the built-in AI')}</a>}
        {ai.subscription && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { openInAssistant(ai.provider, prompt()); setPasting(true); }}>{tr(`Ouvrir dans ${who}`, `Open in ${who}`)}</button>}
      </div>
      <p className="small muted ai-action-note">
        {model ? tr(`IA incluse : ${model.name}, sur votre PC, ${model.speed}. Rien n’est envoyé.`, 'Built-in AI on your PC.') : tr('L’IA incluse est gratuite et tourne sur votre PC. Elle s’active une fois dans les Réglages.', 'Free built-in AI.')}
        {ai.subscription && tr(` Avec votre abonnement ${who} : le texte, sans les noms, est copié et ${who} s’ouvre.`, '')}
      </p>
      {pasting && <div className="ai-paste">
        <label className="small strong">{tr(`Collez ici la réponse de ${who} :`, `Paste ${who}'s answer:`)}</label>
        <textarea className="rs-question" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} />
        <div className="ai-action-row">
          <button type="button" className="btn btn-primary btn-sm" disabled={!paste.trim()} onClick={() => { onPasted ? onPasted(paste) : onRun(); setPasting(false); }}>{tr('Mettre en forme', 'Format')}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPasting(false)}>{tr('Annuler', 'Cancel')}</button>
        </div>
      </div>}
    </div>
  );
}
