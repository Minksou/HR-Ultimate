import { useEffect, useState } from 'react';
import { Dropzone } from '../components/Dropzone';
import { Privacy } from '../components/Privacy';
import { baseName, downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';
import type { FormField, FreeText } from '../lib/fillform';

const VIEW_W = 760;

export function FillFormTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<{ url: string; ratio: number }[]>([]);
  const [fields, setFields] = useState<FormField[]>([]);
  const [values, setValues] = useState<Map<string, string | boolean>>(new Map());
  const [texts, setTexts] = useState<FreeText[]>([]);
  const [placing, setPlacing] = useState(false);
  const [size, setSize] = useState(11);
  const [flatten, setFlatten] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (list: File[]) => {
    setError(null);
    setBusy(tr('Ouverture…', 'Opening…'));
    try {
      const b = new Uint8Array(await list[0].arrayBuffer());
      const [{ readForm }, { openPdf, renderPage }] = await Promise.all([import('../lib/fillform'), import('../lib/pdfjs')]);
      const f = await readForm(b);
      const doc = await openPdf(b);
      const imgs: { url: string; ratio: number }[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const r = await renderPage(doc, n, VIEW_W * 2);
        imgs.push({ url: r.url, ratio: r.height / r.width });
      }
      await doc.loadingTask.destroy();
      setFile(list[0]);
      setBytes(b);
      setFields(f);
      setValues(new Map(f.map((x) => [x.name, x.value])));
      setPages(imgs);
      setTexts([]);
      setPlacing(f.length === 0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const set = (name: string, v: string | boolean) => setValues((m) => new Map(m).set(name, v));

  const save = async () => {
    if (!bytes || !file) return;
    setBusy(tr('Enregistrement…', 'Saving…'));
    setError(null);
    try {
      const { fillForm } = await import('../lib/fillform');
      const out = await fillForm(bytes, values, texts, flatten);
      await downloadBlob(out, `${baseName(file.name)}-rempli.pdf`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!file) {
    return (
      <section className="tool">
        <h1>{tr('Remplir un formulaire PDF', 'Fill in a PDF form')}</h1>
        <p className="lead">{tr('Tapez directement dans les cases d’un formulaire (Cerfa, mutuelle, arrêt de travail…), ou ajoutez du texte n’importe où sur un PDF qui n’a pas de cases.', 'Type straight into the boxes of a form, or add text anywhere on a PDF that has no boxes.')}</p>
        {busy ? <p className="muted">{busy}</p> : <Dropzone onFiles={load} />}
        {error && <p className="error">{error}</p>}
        <Privacy />
      </section>
    );
  }

  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <p className="hint">
            {placing
              ? tr('Cliquez sur la page à l’endroit où écrire. Glissez le texte pour le déplacer.', 'Click on the page where you want to write. Drag the text to move it.')
              : tr('Remplissez les cases surlignées directement sur le document.', 'Fill in the highlighted boxes right on the document.')}
          </p>
          {pages.map((p, i) => (
            <div key={i} className={`form-page${placing ? ' placing' : ''}`} style={{ width: VIEW_W, aspectRatio: `1 / ${p.ratio}` }}
              onClick={(e) => {
                if (!placing || e.target !== e.currentTarget) return;
                const r = e.currentTarget.getBoundingClientRect();
                setTexts((t) => [...t, { page: i, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height - (size * 0.6) / (r.width * p.ratio), text: '', size }]);
              }}>
              <img src={p.url} alt="" draggable={false} />
              {fields.flatMap((f) =>
                f.spots.filter((s) => s.page === i).slice(0, f.kind === 'radio' || f.kind === 'select' ? 1 : undefined).map((s, k) => {
                  const style = { left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%` };
                  const v = values.get(f.name);
                  if (f.kind === 'check') return <input key={f.name + k} type="checkbox" className="form-spot" style={style} title={f.name} checked={!!v} onChange={(e) => set(f.name, e.target.checked)} />;
                  if (f.kind === 'select' || f.kind === 'radio')
                    return (
                      <select key={f.name + k} className="form-spot" style={{ ...style, minWidth: 90 }} title={f.name} value={String(v ?? '')} onChange={(e) => set(f.name, e.target.value)}>
                        <option value="" />
                        {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    );
                  if (f.multiline) return <textarea key={f.name + k} className="form-spot" style={style} title={f.name} value={String(v ?? '')} onChange={(e) => set(f.name, e.target.value)} />;
                  return <input key={f.name + k} className="form-spot" style={{ ...style, fontSize: `${Math.max(9, Math.min(15, s.h * VIEW_W * p.ratio * 0.65))}px` }} title={f.name} value={String(v ?? '')} onChange={(e) => set(f.name, e.target.value)} />;
                }),
              )}
              {texts.map((t, k) => t.page === i && (
                <FreeBox key={k} t={t} ratio={p.ratio}
                  onChange={(nt) => setTexts((l) => l.map((x, j) => (j === k ? nt : x)))}
                  onRemove={() => setTexts((l) => l.filter((_, j) => j !== k))} />
              ))}
            </div>
          ))}
        </div>
        <aside className="side-col">
          <h2>{tr('Remplir', 'Fill in')}</h2>
          <div className="file-info">
            <div className="file-name" title={file.name}>{file.name}</div>
            <div className="muted small">{fields.length ? tr(`${fields.length} case(s) à remplir`, `${fields.length} box(es) to fill`) : tr('Aucune case : ajoutez votre texte où vous voulez', 'No boxes: add your text wherever you want')}</div>
          </div>
          <button className={`btn${placing ? ' btn-primary' : ''}`} type="button" onClick={() => setPlacing((p) => !p)}>
            {placing ? tr('✓ Ajout de texte activé', '✓ Adding text') : tr('+ Ajouter du texte libre', '+ Add free text')}
          </button>
          {placing && (
            <label className="field">{tr('Taille du texte', 'Text size')}<input type="number" min={6} max={36} value={size} onChange={(e) => setSize(Math.min(36, Math.max(6, parseInt(e.target.value, 10) || 11)))} /></label>
          )}
          {fields.length > 0 && <label className="check"><input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} /> {tr('Figer le formulaire (plus modifiable)', 'Flatten the form (no more changes)')}</label>}
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={!!busy} onClick={save}>{busy ?? tr('Enregistrer le PDF', 'Save the PDF')}</button>
          <button className="btn btn-ghost" type="button" onClick={() => setFile(null)}>{tr('Changer de fichier', 'Change file')}</button>
        </aside>
      </div>
    </section>
  );
}

function FreeBox({ t, ratio, onChange, onRemove }: { t: FreeText; ratio: number; onChange: (t: FreeText) => void; onRemove: () => void }) {
  const [drag, setDrag] = useState<{ x: number; y: number; ox: number; oy: number; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => onChange({ ...t, x: drag.ox + (e.clientX - drag.x) / drag.w, y: drag.oy + (e.clientY - drag.y) / drag.h });
    const up = () => setDrag(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [drag, t, onChange]);
  return (
    <div className="free-text" style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}>
      <span className="free-grip" title={tr('Déplacer', 'Move')} onPointerDown={(e) => {
        const page = (e.currentTarget.closest('.form-page') as HTMLElement).getBoundingClientRect();
        setDrag({ x: e.clientX, y: e.clientY, ox: t.x, oy: t.y, w: page.width, h: page.height });
      }}>⠿</span>
      <textarea
        autoFocus
        rows={Math.max(1, t.text.split('\n').length)}
        value={t.text}
        style={{ fontSize: `${(t.size / 595) * 760 * (ratio ? 1 : 1)}px` }}
        onChange={(e) => onChange({ ...t, text: e.target.value })}
        placeholder={tr('Votre texte', 'Your text')}
      />
      <button type="button" className="free-remove" title={tr('Supprimer', 'Delete')} onClick={onRemove}>✕</button>
    </div>
  );
}
