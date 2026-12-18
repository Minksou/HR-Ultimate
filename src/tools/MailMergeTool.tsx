import { useMemo, useRef, useState } from 'react';
import { Privacy } from '../components/Privacy';
import { downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';
import type { Row } from '../lib/mailmerge';

const SAMPLE_CSV = () =>
  tr(
    'Civilité;Prénom;Nom;Poste;Date d’entrée;Ville\nMadame;Claire;Martin;Assistante RH;01/03/2021;Lyon\nMonsieur;Karim;Benali;Technicien;15/09/2019;Lyon\n',
    'Title;First name;Last name;Job;Start date;City\nMs;Claire;Martin;HR assistant;01/03/2021;London\nMr;Karim;Benali;Technician;15/09/2019;London\n',
  );

const SAMPLE_TEXT = () =>
  tr(
    `ATTESTATION EMPLOYEUR

Je soussigné(e), responsable des ressources humaines, atteste que {Civilité} {Prénom} {Nom} est employé(e) au sein de notre entreprise depuis le {Date d’entrée}, en qualité de {Poste}.

Cette attestation est délivrée à la demande de l’intéressé(e) pour servir et valoir ce que de droit.

Fait à {Ville}, le {date}

Le service des ressources humaines`,
    `EMPLOYMENT CERTIFICATE

I, the undersigned, HR manager, certify that {Title} {First name} {Last name} has been employed by our company since {Start date} as {Job}.

This certificate is issued at the employee’s request.

{City}, {date}

Human resources department`,
  );

type Mode = 'text' | 'docx';

export function MailMergeTool() {
  const [sheetName, setSheetName] = useState<string | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [mode, setMode] = useState<Mode>('text');
  const [text, setText] = useState(SAMPLE_TEXT);
  const [docx, setDocx] = useState<{ name: string; bytes: Uint8Array; fields: string[] } | null>(null);
  const [nameTpl, setNameTpl] = useState(tr('Attestation {Nom} {Prénom}', 'Certificate {Last name} {First name}'));
  const [single, setSingle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const today = new Date().toLocaleDateString(tr('fr-FR', 'en-GB'));

  const loadSheet = async (f: File) => {
    setError(null);
    try {
      const [{ readSheet }, { toRows }] = await Promise.all([import('../lib/sheet'), import('../lib/mailmerge')]);
      const t = toRows(await readSheet(f));
      if (!t.rows.length) throw new Error(tr('Le tableau est vide : il faut une ligne de titres puis une ligne par salarié.', 'The table is empty: it needs a header row then one row per employee.'));
      setSheetName(f.name);
      setColumns(t.columns);
      setRows(t.rows);
    } catch (e) {
      setError((e as Error).message || tr('Tableau illisible.', 'Unreadable table.'));
    }
  };

  const loadDocx = async (f: File) => {
    setError(null);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { docxFields } = await import('../lib/mailmerge');
      setDocx({ name: f.name, bytes, fields: await docxFields(bytes) });
    } catch {
      setError(tr('Ce fichier n’est pas un document Word (.docx) valide.', 'This is not a valid Word (.docx) file.'));
    }
  };

  // Les champs {date} (date du jour) sont toujours disponibles
  const withDate = (r: Row): Row => ({ [tr('date', 'date')]: today, ...r });

  const fields = useMemo(() => {
    const src = mode === 'docx' ? docx?.fields ?? [] : [...text.matchAll(/\{\{?\s*([^{}\n]{1,60}?)\s*\}\}?|«\s*([^»\n]{1,60}?)\s*»/g)].map((m) => (m[1] ?? m[2]).trim());
    return [...new Set(src)];
  }, [mode, docx, text]);
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const known = new Set([...columns, 'date'].map(norm));
  const unknown = fields.filter((f) => !known.has(norm(f)));

  const insert = (c: string) => {
    const el = area.current;
    const tag = `{${c}}`;
    if (!el) return setText((t) => t + tag);
    const { selectionStart: s, selectionEnd: e } = el;
    setText(text.slice(0, s) + tag + text.slice(e));
    requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = s + tag.length; });
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const lib = await import('../lib/mailmerge');
      const { safeName } = await import('../lib/stamp');
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      const used = new Map<string, number>();
      const fileName = (r: Row, ext: string) => {
        let n = safeName(lib.fillText(nameTpl, withDate(r)));
        const k = n.toLowerCase();
        used.set(k, (used.get(k) ?? 0) + 1);
        if (used.get(k)! > 1) n += ` (${used.get(k)})`;
        return `${n}.${ext}`;
      };
      if (mode === 'docx') {
        if (!docx) throw new Error(tr('Ajoutez votre modèle Word.', 'Add your Word template.'));
        for (const r of rows) zip.file(fileName(r, 'docx'), await lib.fillDocx(docx.bytes, withDate(r)));
      } else if (single) {
        const { PDFDocument } = await import('pdf-lib');
        const doc = await PDFDocument.create();
        for (const r of rows) await lib.addLetter(doc, lib.fillText(text, withDate(r)));
        await downloadBlob(await doc.save(), tr('courriers.pdf', 'letters.pdf'));
        setDone(tr(`${rows.length} courriers réunis dans un seul PDF, prêt à imprimer.`, `${rows.length} letters in a single PDF, ready to print.`));
        return;
      } else {
        for (const r of rows) zip.file(fileName(r, 'pdf'), await lib.letterPdf(lib.fillText(text, withDate(r))));
      }
      await downloadBlob(await zip.generateAsync({ type: 'blob' }), tr('courriers.zip', 'letters.zip'), 'application/zip');
      setDone(tr(`${rows.length} documents créés.`, `${rows.length} documents created.`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const preview = rows[0] ? text.replace(/\{\{?\s*([^{}\n]{1,60}?)\s*\}\}?/g, (m, f) => {
    const r = withDate(rows[0]);
    const hit = Object.entries(r).find(([c]) => norm(c) === norm(f));
    return hit ? hit[1] : m;
  }) : '';

  return (
    <section className="tool tool-form">
      <h1>{tr('Courriers en série', 'Mail merge')}</h1>
      <p className="lead">{tr('Un modèle + un tableau Excel = un document par salarié : attestations, convocations, avenants…', 'One template + one Excel table = one document per employee: certificates, invitations, amendments…')}</p>

      <div className={`step${rows.length ? ' done' : ''}`}>
        <span className="step-num">1</span>
        <div className="grow">
          <strong>{tr('Le tableau des salariés (Excel ou CSV)', 'The employee table (Excel or CSV)')}</strong>
          <p className="muted small">{tr('Une ligne de titres (Nom, Prénom, Poste…), puis une ligne par salarié.', 'A header row (Last name, First name, Job…), then one row per employee.')}</p>
          <div className="row">
            <label className="btn">{sheetName ? tr('Changer de tableau', 'Change table') : tr('Choisir le tableau', 'Choose the table')}<input type="file" hidden accept=".xlsx,.csv,.txt" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadSheet(f); e.target.value = ''; }} /></label>
            <button className="btn btn-ghost" type="button" onClick={() => downloadBlob(new Blob(['\ufeff' + SAMPLE_CSV()], { type: 'text/csv' }), tr('exemple-salaries.csv', 'sample-employees.csv'), 'text/csv')}>{tr('Télécharger un exemple', 'Download a sample')}</button>
          </div>
          {sheetName && (
            <>
              <p className="ok">{sheetName} : {rows.length} {tr('salarié(s)', 'employee(s)')}</p>
              <div className="table-scroll">
                <table className="emp-table">
                  <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>{rows.slice(0, 4).map((r, i) => <tr key={i}>{columns.map((c) => <td key={c}>{r[c]}</td>)}</tr>)}</tbody>
                </table>
              </div>
              {rows.length > 4 && <p className="muted small">{tr(`… et ${rows.length - 4} autre(s)`, `… and ${rows.length - 4} more`)}</p>}
            </>
          )}
        </div>
      </div>

      <div className="step">
        <span className="step-num">2</span>
        <div className="grow">
          <strong>{tr('Le modèle', 'The template')}</strong>
          <div className="tabs" style={{ margin: '.5rem 0' }}>
            <button type="button" className={mode === 'text' ? 'active' : ''} onClick={() => setMode('text')}>{tr('Lettre tapée ici → PDF', 'Letter typed here → PDF')}</button>
            <button type="button" className={mode === 'docx' ? 'active' : ''} onClick={() => setMode('docx')}>{tr('Mon modèle Word → Word', 'My Word template → Word')}</button>
          </div>
          {mode === 'text' ? (
            <>
              {columns.length > 0 && (
                <div className="quick">
                  <span className="muted small">{tr('Insérer :', 'Insert:')}</span>
                  {[...columns, 'date'].map((c) => <button key={c} type="button" className="btn chip-btn" onClick={() => insert(c)}>{`{${c}}`}</button>)}
                </div>
              )}
              <textarea ref={area} className="letter" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
            </>
          ) : (
            <>
              <p className="muted small">{tr('Dans votre document Word, écrivez les champs entre accolades, exactement comme les titres du tableau : {Nom}, {Prénom}, {Poste}… La mise en forme du modèle est gardée.', 'In your Word document, write the fields in braces, exactly like the table headers: {Last name}, {First name}, {Job}… The template’s formatting is kept.')}</p>
              <label className="btn">{docx ? docx.name : tr('Choisir le modèle Word (.docx)', 'Choose the Word template (.docx)')}<input type="file" hidden accept=".docx" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadDocx(f); e.target.value = ''; }} /></label>
              {docx && <p className="muted small">{tr('Champs trouvés :', 'Fields found:')} {docx.fields.length ? docx.fields.map((f) => `{${f}}`).join(', ') : tr('aucun', 'none')}</p>}
            </>
          )}
          {rows.length > 0 && unknown.length > 0 && <p className="error">{tr('Ces champs ne correspondent à aucune colonne du tableau :', 'These fields match no column of the table:')} {unknown.map((f) => `{${f}}`).join(', ')}</p>}
          {mode === 'text' && rows.length > 0 && (
            <details className="note"><summary>{tr('Aperçu avec le premier salarié', 'Preview with the first employee')}</summary><pre className="letter-preview">{preview}</pre></details>
          )}
        </div>
      </div>

      <div className="step">
        <span className="step-num">3</span>
        <div className="grow">
          <strong>{tr('Les fichiers', 'The files')}</strong>
          {!(mode === 'text' && single) && (
            <label className="field">{tr('Nom de chaque fichier', 'Name of each file')}<input value={nameTpl} onChange={(e) => setNameTpl(e.target.value)} /></label>
          )}
          {mode === 'text' && <label className="check"><input type="checkbox" checked={single} onChange={(e) => setSingle(e.target.checked)} /> {tr('Tout réunir dans un seul PDF (pour imprimer)', 'Put everything in a single PDF (to print)')}</label>}
          {error && <p className="error">{error}</p>}
          {done && <p className="ok">✓ {done}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={busy || !rows.length || (mode === 'docx' && !docx)} onClick={run}>
            {busy ? tr('Création…', 'Creating…') : tr(`Créer ${rows.length || ''} document(s)`, `Create ${rows.length || ''} document(s)`)}
          </button>
        </div>
      </div>
      <Privacy />
    </section>
  );
}
