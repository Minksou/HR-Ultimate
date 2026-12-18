import { useEffect, useState } from 'react';
import { Dropzone } from '../components/Dropzone';
import { Privacy } from '../components/Privacy';
import { downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';
import type { AnonymizeOptions, CvAnalysis, Hit, Kind } from '../lib/anonymize';

interface Cv {
  file: File;
  bytes: Uint8Array;
  code: string;
  analysis: CvAnalysis | null;
  /** Zones que l'utilisateur a décidé de laisser visibles (« page:index »). */
  kept: Set<string>;
  error?: string;
}

const kindLabel = (k: Kind) =>
  ({
    name: tr('nom', 'name'),
    email: tr('e-mail', 'e-mail'),
    phone: tr('téléphone', 'phone'),
    address: tr('adresse', 'address'),
    age: tr('âge', 'age'),
    civil: tr('état civil', 'personal status'),
    link: tr('lien', 'link'),
    photo: tr('photo', 'photo'),
    custom: tr('terme ajouté', 'added term'),
  })[k];

const code = (i: number) => `${tr('Candidat', 'Candidate')} ${String(i + 1).padStart(2, '0')}`;

export function AnonymizeTool() {
  const [cvs, setCvs] = useState<Cv[]>([]);
  const [opts, setOpts] = useState<AnonymizeOptions>({ name: true, contact: true, address: true, age: true, photo: true, links: true, extra: [] });
  const [extra, setExtra] = useState('');
  const [preview, setPreview] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const analyze = async (cv: Cv, o: AnonymizeOptions, name?: string): Promise<Cv> => {
    const { analyzeCv } = await import('../lib/anonymize');
    try {
      return { ...cv, analysis: await analyzeCv(cv.bytes, o, name), kept: new Set(), error: undefined };
    } catch (e) {
      const err = e as Error;
      return { ...cv, error: err?.name === 'PasswordException' ? tr('protégé par un mot de passe', 'password-protected') : tr('PDF illisible', 'unreadable PDF') };
    }
  };

  const add = async (list: File[]) => {
    setError(null);
    setBusy(tr('Analyse des CV…', 'Analysing CVs…'));
    const start = cvs.length;
    const added: Cv[] = [];
    for (const [i, file] of list.entries()) {
      const cv: Cv = { file, bytes: new Uint8Array(await file.arrayBuffer()), code: code(start + i), analysis: null, kept: new Set() };
      added.push(await analyze(cv, opts));
    }
    setCvs((c) => [...c, ...added]);
    setBusy(null);
  };

  const reanalyzeAll = async (o: AnonymizeOptions) => {
    setBusy(tr('Nouvelle analyse…', 'Analysing again…'));
    setCvs(await Promise.all(cvs.map((cv) => analyze(cv, o, cv.analysis?.name))));
    setBusy(null);
  };

  const setOpt = (k: keyof Omit<AnonymizeOptions, 'extra'>, v: boolean) => {
    const o = { ...opts, [k]: v };
    setOpts(o);
    void reanalyzeAll(o);
  };

  const rename = async (i: number, name: string) => {
    const cv = cvs[i];
    if (cv.analysis?.name === name) return;
    const next = await analyze(cv, opts, name);
    setCvs((c) => c.map((x, k) => (k === i ? next : x)));
  };

  const run = async () => {
    setBusy(tr('Anonymisation…', 'Anonymising…'));
    setError(null);
    try {
      const { redactPdf } = await import('../lib/redact');
      const ready = cvs.filter((c) => c.analysis);
      const outs: { name: string; bytes: Uint8Array }[] = [];
      for (const [k, cv] of ready.entries()) {
        setBusy(tr(`Anonymisation ${k + 1} / ${ready.length}…`, `Anonymising ${k + 1} / ${ready.length}…`));
        const areas = new Map<number, Hit[]>();
        cv.analysis!.hits.forEach((list, n) => areas.set(n, list.filter((_, idx) => !cv.kept.has(`${n}:${idx}`))));
        // Toutes les pages sont redessinées : aucun texte d'origine ne reste dans le fichier
        outs.push({ name: `${cv.code}.pdf`, bytes: await redactPdf(cv.bytes, areas, { allPages: true, dpi: 170 }) });
      }
      if (outs.length === 1) {
        await downloadBlob(outs[0].bytes, outs[0].name);
      } else {
        const JSZip = (await import('jszip')).default;
        const zip = new JSZip();
        outs.forEach((o) => zip.file(o.name, o.bytes));
        // Table de correspondance à garder par le service RH (elle n'est pas à transmettre)
        const csv = [`${tr('Code', 'Code')};${tr('Fichier d’origine', 'Original file')};${tr('Nom repéré', 'Detected name')}`, ...ready.map((c) => `${c.code};${c.file.name};${c.analysis?.name ?? ''}`)].join('\r\n');
        zip.file(tr('correspondance-a-garder-en-interne.csv', 'mapping-keep-internal.csv'), '\ufeff' + csv);
        await downloadBlob(await zip.generateAsync({ type: 'blob' }), tr('cv-anonymises.zip', 'anonymised-cvs.zip'), 'application/zip');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!cvs.length) {
    return (
      <section className="tool">
        <h1>{tr('Anonymiser des CV', 'Anonymise CVs')}</h1>
        <p className="lead">{tr('Masquez automatiquement le nom, la photo, l’âge, l’adresse et les coordonnées de plusieurs CV d’un coup, pour un recrutement sans discrimination.', 'Automatically hide the name, photo, age, address and contact details of several CVs at once, for bias-free hiring.')}</p>
        {busy ? <p className="muted">{busy}</p> : <Dropzone multiple onFiles={add} label={tr('Glissez un ou plusieurs CV en PDF', 'Drop one or more CVs as PDF')} />}
        {error && <p className="error">{error}</p>}
        <Privacy />
      </section>
    );
  }

  const cur = cvs[Math.min(preview, cvs.length - 1)];
  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <div className="toolbar">
            <Dropzone multiple compact onFiles={add} label={tr('+ Ajouter des CV', '+ Add CVs')} />
            <button className="btn btn-ghost" type="button" onClick={() => setCvs([])}>{tr('Tout effacer', 'Clear all')}</button>
            {busy && <span className="muted small">{busy}</span>}
          </div>
          <table className="emp-table">
            <thead>
              <tr><th>{tr('Code', 'Code')}</th><th>{tr('Fichier', 'File')}</th><th>{tr('Nom repéré', 'Detected name')}</th><th>{tr('Masqué', 'Hidden')}</th><th /></tr>
            </thead>
            <tbody>
              {cvs.map((cv, i) => (
                <tr key={cv.code} className={cv.error || !cv.analysis?.name ? 'warn' : ''}>
                  <td><strong>{cv.code}</strong></td>
                  <td className="file-cell">{cv.file.name}</td>
                  <td>
                    {cv.error ? <span className="error">{cv.error}</span> : (
                      <input className="cell-input" defaultValue={cv.analysis?.name} placeholder={tr('Nom non trouvé : tapez-le', 'Name not found: type it')} onBlur={(e) => void rename(i, e.target.value.trim())} />
                    )}
                  </td>
                  <td className="small">{cv.analysis && <Counts a={cv.analysis} kept={cv.kept.size} />}</td>
                  <td><button className={`btn${preview === i ? ' btn-primary' : ''}`} type="button" onClick={() => setPreview(i)}>{tr('Aperçu', 'Preview')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {cur?.analysis && <Preview cv={cur} onToggle={(key) => setCvs((c) => c.map((x) => (x === cur ? { ...x, kept: toggle(x.kept, key) } : x)))} />}
        </div>
        <aside className="side-col">
          <h2>{tr('Anonymiser', 'Anonymise')}</h2>
          <div className="field">
            {tr('Masquer', 'Hide')}
            <label className="check"><input type="checkbox" checked={opts.name} onChange={(e) => setOpt('name', e.target.checked)} /> {tr('Nom et prénom', 'Name')}</label>
            <label className="check"><input type="checkbox" checked={opts.photo} onChange={(e) => setOpt('photo', e.target.checked)} /> {tr('Photo', 'Photo')}</label>
            <label className="check"><input type="checkbox" checked={opts.contact} onChange={(e) => setOpt('contact', e.target.checked)} /> {tr('E-mail et téléphone', 'E-mail and phone')}</label>
            <label className="check"><input type="checkbox" checked={opts.address} onChange={(e) => setOpt('address', e.target.checked)} /> {tr('Adresse', 'Address')}</label>
            <label className="check"><input type="checkbox" checked={opts.age} onChange={(e) => setOpt('age', e.target.checked)} /> {tr('Âge, date de naissance, situation familiale, nationalité', 'Age, date of birth, family status, nationality')}</label>
            <label className="check"><input type="checkbox" checked={opts.links} onChange={(e) => setOpt('links', e.target.checked)} /> {tr('Liens (LinkedIn, site perso…)', 'Links (LinkedIn, website…)')}</label>
          </div>
          <label className="field">
            {tr('Autres mots à masquer', 'Other words to hide')}
            <input value={extra} placeholder={tr('séparés par des virgules', 'separated by commas')} onChange={(e) => setExtra(e.target.value)} onBlur={() => { const o = { ...opts, extra: extra.split(',').map((s) => s.trim()).filter(Boolean) }; setOpts(o); void reanalyzeAll(o); }} />
          </label>
          <p className="muted small">{tr('Vérifiez l’aperçu de chaque CV : cliquez sur un rectangle pour le laisser visible, ou corrigez le nom repéré.', 'Check each CV’s preview: click a box to leave it visible, or fix the detected name.')}</p>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={!!busy || !cvs.some((c) => c.analysis)} onClick={run}>
            {busy ? tr('Patientez…', 'Please wait…') : cvs.length > 1 ? tr(`Anonymiser les ${cvs.length} CV`, `Anonymise ${cvs.length} CVs`) : tr('Anonymiser le CV', 'Anonymise the CV')}
          </button>
          <p className="muted small">{tr('Les fichiers sont renommés « Candidat 01 », « Candidat 02 »… Une table de correspondance est ajoutée au ZIP : gardez-la au service RH.', 'Files are renamed "Candidate 01", "Candidate 02"… A mapping table is added to the ZIP: keep it within HR.')}</p>
        </aside>
      </div>
    </section>
  );
}

const toggle = (s: Set<string>, k: string) => {
  const n = new Set(s);
  if (n.has(k)) n.delete(k);
  else n.add(k);
  return n;
};

function Counts({ a, kept }: { a: CvAnalysis; kept: number }) {
  const c: Partial<Record<Kind, number>> = {};
  for (const list of a.hits.values()) for (const h of list) c[h.kind] = (c[h.kind] ?? 0) + 1;
  const parts = Object.entries(c).map(([k, n]) => `${n} ${kindLabel(k as Kind)}`);
  return <>{parts.length ? parts.join(', ') : tr('rien trouvé', 'nothing found')}{kept ? tr(` (${kept} laissé(s) visible(s))`, ` (${kept} left visible)`) : ''}</>;
}

function Preview({ cv, onToggle }: { cv: Cv; onToggle: (key: string) => void }) {
  const [pages, setPages] = useState<{ url: string; w: number; h: number }[]>([]);
  useEffect(() => {
    let stop = false;
    (async () => {
      const { openPdf, renderPage } = await import('../lib/pdfjs');
      const doc = await openPdf(cv.bytes);
      const out: { url: string; w: number; h: number }[] = [];
      for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
        const p = await doc.getPage(n);
        const vp = p.getViewport({ scale: 1 });
        const r = await renderPage(doc, n, 1200);
        out.push({ url: r.url, w: vp.width, h: vp.height });
      }
      await doc.loadingTask.destroy();
      if (!stop) setPages(out);
    })();
    return () => { stop = true; };
  }, [cv.bytes]);
  return (
    <div className="cv-preview">
      <h3>{tr('Aperçu', 'Preview')} : {cv.code}</h3>
      {pages.map((p, i) => (
        <div key={i} className="slip-preview" style={{ aspectRatio: `${p.w} / ${p.h}`, width: 600 }}>
          <img src={p.url} alt="" />
          {(cv.analysis?.hits.get(i + 1) ?? []).map((h, idx) => {
            const key = `${i + 1}:${idx}`;
            return (
              <button
                key={key}
                type="button"
                className={`redact-box${cv.kept.has(key) ? ' kept' : ''}`}
                title={`${kindLabel(h.kind)}${h.text ? ` : ${h.text}` : ''}`}
                style={{ left: `${(h.x / p.w) * 100}%`, top: `${(h.y / p.h) * 100}%`, width: `${(h.w / p.w) * 100}%`, height: `${(h.h / p.h) * 100}%` }}
                onClick={() => onToggle(key)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
