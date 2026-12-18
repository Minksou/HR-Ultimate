import { useState } from 'react';
import { Dropzone } from '../components/Dropzone';
import { PageThumb } from '../components/PageThumb';
import { Privacy } from '../components/Privacy';
import { baseName, downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';

/** Repère les pages blanches d'un scan et les retire. */
export function BlankPagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [scan, setScan] = useState<{ ink: number[]; thumbs: string[] } | null>(null);
  const [level, setLevel] = useState(0.4);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Seuil en % d'encre : 0,4 % par défaut (une page vraiment vide d'un scan reste sous 0,1 %)
  const detect = (ink: number[], l: number) => new Set(ink.flatMap((v, i) => (v * 100 < l ? [i] : [])));

  const load = async (list: File[]) => {
    setError(null);
    setFile(list[0]);
    try {
      const b = new Uint8Array(await list[0].arrayBuffer());
      setBytes(b);
      const { inkPerPage } = await import('../lib/pdfops');
      const s = await inkPerPage(b, (done, total) => setProgress({ done, total }));
      setScan(s);
      setRemoved(detect(s.ink, level));
    } catch (e) {
      const err = e as Error;
      setError(err?.name === 'PasswordException' ? tr('Ce PDF est protégé par un mot de passe.', 'This PDF is password-protected.') : err?.name === 'InvalidPDFException' ? tr("Ce fichier n'est pas un PDF valide.", 'This file is not a valid PDF.') : err.message);
      setFile(null);
    } finally {
      setProgress(null);
    }
  };

  const save = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    setError(null);
    try {
      const { removePages } = await import('../lib/pdfops');
      const out = await removePages(bytes, [...removed].map((i) => i + 1));
      await downloadBlob(out, `${baseName(file.name)}-sans-pages-blanches.pdf`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!scan) {
    return (
      <section className="tool">
        <h1>{tr('Supprimer les pages blanches', 'Remove blank pages')}</h1>
        <p className="lead">{tr('Repérez et retirez automatiquement les pages vides d’un scan recto verso.', 'Find and remove the empty pages of a double-sided scan automatically.')}</p>
        {progress ? (
          <div className="progress"><div className="bar" style={{ width: `${(progress.done / progress.total) * 100}%` }} /><span>{tr('Analyse', 'Analysing')} {progress.done} / {progress.total}</span></div>
        ) : (
          <Dropzone onFiles={load} />
        )}
        {error && <p className="error">{error}</p>}
        <Privacy />
      </section>
    );
  }

  const keep = scan.ink.length - removed.size;
  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <p className="hint">{tr('Les pages barrées seront retirées. Cliquez sur une page pour changer d’avis.', 'Crossed-out pages will be removed. Click a page to change your mind.')}</p>
          <div className="grid">
            {scan.thumbs.map((src, i) => (
              <PageThumb
                key={i}
                src={src}
                dimmed={removed.has(i)}
                selected={removed.has(i)}
                color="#d4291b"
                onClick={() => setRemoved((r) => { const n = new Set(r); if (n.has(i)) n.delete(i); else n.add(i); return n; })}
                badges={removed.has(i) ? <span className="badge" style={{ background: '#d4291b' }}>{tr('Blanche', 'Blank')}</span> : null}
                label={<><strong>{i + 1}</strong> <span className="muted">· {(scan.ink[i] * 100).toFixed(1)} %</span></>}
              />
            ))}
          </div>
        </div>
        <aside className="side-col">
          <h2>{tr('Pages blanches', 'Blank pages')}</h2>
          <div className="file-info">
            <div className="file-name" title={file?.name}>{file?.name}</div>
            <div className="muted small">{scan.ink.length} pages</div>
          </div>
          <label className="field">
            {tr('Sensibilité', 'Sensitivity')}
            <input type="range" min={0.05} max={3} step={0.05} value={level} onChange={(e) => { const l = parseFloat(e.target.value); setLevel(l); setRemoved(detect(scan.ink, l)); }} />
            <span className="muted small">{tr(`Page jugée blanche sous ${level.toFixed(2)} % d’encre`, `Page counted as blank under ${level.toFixed(2)}% ink`)}</span>
          </label>
          <p className="muted small">{tr(`${removed.size} page(s) retirée(s), ${keep} gardée(s).`, `${removed.size} page(s) removed, ${keep} kept.`)}</p>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={busy || !removed.size || !keep} onClick={save}>
            {busy ? tr('Enregistrement…', 'Saving…') : tr('Retirer et télécharger', 'Remove and download')}
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => { setScan(null); setFile(null); }}>{tr('Changer de fichier', 'Change file')}</button>
        </aside>
      </div>
    </section>
  );
}
