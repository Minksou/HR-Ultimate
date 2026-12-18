import { useState } from 'react';
import type { ChangeObject } from 'diff';
import { Dropzone } from '../components/Dropzone';
import { Privacy } from '../components/Privacy';
import { downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';

type Part = ChangeObject<string>;

/** Texte d'un PDF, mis à plat : on compare les mots, pas la mise en page. */
async function textOf(file: File) {
  const { pdfToText } = await import('../lib/pdfops');
  const pages = await pdfToText(new Uint8Array(await file.arrayBuffer()));
  return pages.join('\n').replace(/[ \t]+/g, ' ').replace(/-\n(?=\p{Ll})/gu, '').replace(/([^\n])\n(?!\n)/g, '$1 ').trim();
}

export function CompareTool() {
  const [a, setA] = useState<File | null>(null);
  const [b, setB] = useState<File | null>(null);
  const [parts, setParts] = useState<Part[] | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const compare = async () => {
    if (!a || !b) return;
    setBusy(true);
    setError(null);
    try {
      const [ta, tb] = await Promise.all([textOf(a), textOf(b)]);
      if (!ta || !tb) throw new Error(tr('Un des deux PDF ne contient pas de texte (scan ?) : la comparaison est impossible.', 'One of the PDFs has no text (scan?): they cannot be compared.'));
      const { diffWordsWithSpace } = await import('diff');
      setParts(diffWordsWithSpace(ta, tb));
    } catch (e) {
      const err = e as Error;
      setError(err?.name === 'PasswordException' ? tr('Un des PDF est protégé par un mot de passe.', 'One of the PDFs is password-protected.') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const changes = parts ? groupChanges(parts) : [];
  const added = parts?.filter((p) => p.added).reduce((n, p) => n + words(p.value), 0) ?? 0;
  const removed = parts?.filter((p) => p.removed).reduce((n, p) => n + words(p.value), 0) ?? 0;

  const report = async () => {
    const { letterPdf } = await import('../lib/mailmerge');
    const lines = [
      tr('RAPPORT DE COMPARAISON', 'COMPARISON REPORT'),
      '',
      `${tr('Ancienne version', 'Old version')} : ${a?.name}`,
      `${tr('Nouvelle version', 'New version')} : ${b?.name}`,
      `${tr('Date', 'Date')} : ${new Date().toLocaleString(tr('fr-FR', 'en-GB'))}`,
      `${changes.length} ${tr('modification(s)', 'change(s)')} · ${added} ${tr('mot(s) ajouté(s)', 'word(s) added')} · ${removed} ${tr('mot(s) supprimé(s)', 'word(s) removed')}`,
      '',
      ...changes.flatMap((c, i) => [
        `${i + 1}. ${tr('Contexte', 'Context')} : « …${c.before} [·] ${c.after}… »`,
        ...(c.removed ? [`   - ${tr('Supprimé', 'Removed')} : ${c.removed}`] : []),
        ...(c.added ? [`   + ${tr('Ajouté', 'Added')} : ${c.added}`] : []),
        '',
      ]),
    ];
    await downloadBlob(await letterPdf(lines.join('\n'), 10), tr('rapport-comparaison.pdf', 'comparison-report.pdf'));
  };

  return (
    <section className="tool tool-form">
      <h1>{tr('Comparer deux versions', 'Compare two versions')}</h1>
      <p className="lead">{tr('Voyez en un coup d’œil ce qui a changé entre deux versions d’un contrat, d’un avenant ou du règlement intérieur.', 'See at a glance what changed between two versions of a contract, an amendment or the company rules.')}</p>
      <div className="compare-pick">
        {([[a, setA, tr('Ancienne version', 'Old version')], [b, setB, tr('Nouvelle version', 'New version')]] as const).map(([f, set, label], i) => (
          <div key={i} className="card">
            <span className="tag">{label}</span>
            {f ? (
              <div className="file-row">
                <span className="file-icon">PDF</span>
                <div className="file-info"><div className="file-name">{f.name}</div></div>
                <button className="btn btn-ghost" type="button" onClick={() => { set(null); setParts(null); }}>{tr('Changer', 'Change')}</button>
              </div>
            ) : (
              <Dropzone onFiles={(l) => { set(l[0]); setParts(null); }} />
            )}
          </div>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {!parts && (
        <button className="btn btn-primary btn-big btn-block" type="button" disabled={!a || !b || busy} onClick={compare}>
          {busy ? tr('Comparaison…', 'Comparing…') : tr('Comparer', 'Compare')}
        </button>
      )}
      {parts && (
        <div className="card diff-card">
          <div className="row" style={{ alignItems: 'center' }}>
            <strong className="grow">
              {changes.length
                ? tr(`${changes.length} modification(s) : ${added} mot(s) ajouté(s), ${removed} supprimé(s)`, `${changes.length} change(s): ${added} word(s) added, ${removed} removed`)
                : tr('Aucune différence dans le texte.', 'No difference in the text.')}
            </strong>
            {changes.length > 0 && (
              <>
                <div className="tabs">
                  <button type="button" className={onlyChanges ? 'active' : ''} onClick={() => setOnlyChanges(true)}>{tr('Les changements', 'Changes only')}</button>
                  <button type="button" className={!onlyChanges ? 'active' : ''} onClick={() => setOnlyChanges(false)}>{tr('Tout le texte', 'Full text')}</button>
                </div>
                <button className="btn" type="button" onClick={report}>{tr('Rapport PDF', 'PDF report')}</button>
              </>
            )}
          </div>
          <p className="muted small"><span className="diff-del">{tr('barré en rouge', 'struck in red')}</span> = {tr('supprimé', 'removed')} · <span className="diff-add">{tr('surligné en vert', 'highlighted in green')}</span> = {tr('ajouté', 'added')}</p>
          {onlyChanges ? (
            <ol className="diff-list">
              {changes.map((c, i) => (
                <li key={i}>
                  <span className="muted">…{c.before} </span>
                  {c.removed && <span className="diff-del">{c.removed}</span>}
                  {c.added && <span className="diff-add">{c.added}</span>}
                  <span className="muted"> {c.after}…</span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="diff-full">
              {parts.map((p, i) => (p.added ? <span key={i} className="diff-add">{p.value}</span> : p.removed ? <span key={i} className="diff-del">{p.value}</span> : <span key={i}>{p.value}</span>))}
            </div>
          )}
        </div>
      )}
      <Privacy />
      <details className="note">
        <summary>{tr('Bon à savoir', 'Good to know')}</summary>
        <p>{tr('La comparaison porte sur le texte : un changement de mise en page seule (police, marges) n’apparaît pas. Les PDF scannés (images) ne peuvent pas être comparés.', 'The comparison is about the text: a layout-only change (font, margins) does not show. Scanned PDFs (images) cannot be compared.')}</p>
      </details>
    </section>
  );
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Regroupe les suppressions/ajouts voisins, avec quelques mots de contexte. */
function groupChanges(parts: Part[]) {
  const out: { before: string; removed: string; added: string; after: string }[] = [];
  const ctx = (s: string, end: boolean) => {
    const w = s.split(/\s+/).filter(Boolean);
    return (end ? w.slice(-6) : w.slice(0, 6)).join(' ');
  };
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p.added && !p.removed) continue;
    let removed = '';
    let added = '';
    let j = i;
    // Un petit bout commun (un espace) entre deux changements les réunit
    while (j < parts.length && (parts[j].added || parts[j].removed || (!parts[j].value.trim() && (parts[j + 1]?.added || parts[j + 1]?.removed)))) {
      if (parts[j].removed) removed += parts[j].value;
      else if (parts[j].added) added += parts[j].value;
      else { removed += parts[j].value; added += parts[j].value; }
      j++;
    }
    out.push({ before: ctx(parts[i - 1]?.value ?? '', true), removed: removed.trim(), added: added.trim(), after: ctx(parts[j]?.value ?? '', false) });
    i = j - 1;
  }
  return out;
}
