import { useState } from 'react';
import { Dropzone } from '../components/Dropzone';
import { Privacy } from '../components/Privacy';
import { baseName, downloadBlob, isImage, uid } from '../lib/files';
import { tr } from '../lib/i18n';

interface Item {
  id: string;
  title: string;
  fileName: string;
  bytes: Uint8Array;
  pages: number;
}

/** Ordre conseillé des pièces d'un dossier du personnel. */
const ORDER = [/contrat|cdi|cdd/i, /avenant/i, /identit|cni|passeport|titre de s[ée]jour/i, /vitale|s[ée]cu/i, /rib|iban/i, /dipl[oô]me|certificat/i, /dpae|embauche/i, /mutuelle|pr[ée]voyance/i, /visite|m[ée]decin|aptitude/i];
const rank = (t: string) => {
  const i = ORDER.findIndex((r) => r.test(t));
  return i < 0 ? ORDER.length : i;
};

export function DossierTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [employee, setEmployee] = useState('');
  const [job, setJob] = useState('');
  const [start, setStart] = useState('');
  const [numberPages, setNumberPages] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const add = async (files: File[]) => {
    setError(null);
    setDone(null);
    setBusy(tr('Lecture des pièces…', 'Reading documents…'));
    const bad: string[] = [];
    const added: Item[] = [];
    try {
      const [{ loadEditable }, { imagesToPdf }] = await Promise.all([import('../lib/stamp'), import('../lib/images')]);
      for (const f of files) {
        try {
          const bytes = isImage(f) ? await imagesToPdf([f], { size: 'a4', orientation: 'auto', margin: 28 }) : new Uint8Array(await f.arrayBuffer());
          const doc = await loadEditable(bytes);
          added.push({ id: uid('doc'), title: baseName(f.name).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(), fileName: f.name, bytes, pages: doc.getPageCount() });
        } catch (e) {
          bad.push(`${f.name} (${(e as Error).message})`);
        }
      }
      setItems((it) => [...it, ...added]);
      if (bad.length) setError(tr('Non ajouté : ', 'Not added: ') + bad.join(', '));
    } finally {
      setBusy(null);
    }
  };

  const move = (i: number, d: number) =>
    setItems((it) => {
      const j = i + d;
      if (j < 0 || j >= it.length) return it;
      const next = [...it];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const build = async () => {
    setBusy(tr('Création du dossier…', 'Building the file…'));
    setError(null);
    try {
      const [{ buildDossier }, { safeName }] = await Promise.all([import('../lib/dossier'), import('../lib/stamp')]);
      const out = await buildDossier(
        items.map((i) => ({ title: i.title.trim() || i.fileName, bytes: i.bytes })),
        {
          heading: tr('DOSSIER DU SALARIÉ', 'EMPLOYEE FILE'),
          employee: employee.trim() || tr('Salarié', 'Employee'),
          info: [[tr('Poste', 'Job'), job], [tr('Date d’entrée', 'Start date'), start], [tr('Dossier créé le', 'File created on'), new Date().toLocaleDateString(tr('fr-FR', 'en-GB'))]],
          contentsLabel: tr('Sommaire', 'Contents'),
          pageLabel: tr('p.', 'p.'),
          numberPages,
        },
      );
      await downloadBlob(out, `${safeName(`${tr('Dossier', 'File')} ${employee.trim() || tr('salarie', 'employee')}`)}.pdf`);
      setDone(tr(`Dossier créé : sommaire + ${items.length} pièce(s).`, `File created: contents + ${items.length} document(s).`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!items.length) {
    return (
      <section className="tool">
        <h1>{tr('Dossier du salarié', 'Employee file')}</h1>
        <p className="lead">{tr('Réunissez contrat, pièce d’identité, diplômes, RIB… en un seul PDF, avec une page de sommaire cliquable et des signets.', 'Gather contract, ID, diplomas, bank details… in a single PDF, with a clickable contents page and bookmarks.')}</p>
        <Dropzone kind="both" multiple onFiles={add} label={tr('Glissez les pièces (PDF, photos ou scans)', 'Drop the documents (PDFs, photos or scans)')} />
        {busy && <p className="muted">{busy}</p>}
        {error && <p className="error">{error}</p>}
        <Privacy />
      </section>
    );
  }

  const total = items.reduce((n, i) => n + i.pages, 0);
  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <div className="toolbar">
            <Dropzone kind="both" multiple compact onFiles={add} label={tr('+ Ajouter des pièces', '+ Add documents')} />
            <button className="btn" type="button" onClick={() => setItems((it) => [...it].sort((a, b) => rank(a.title) - rank(b.title)))} title={tr('Contrat, avenants, identité, carte Vitale, RIB, diplômes…', 'Contract, amendments, ID, health card, bank details, diplomas…')}>{tr('Ordre conseillé', 'Suggested order')}</button>
            <button className="btn btn-ghost" type="button" onClick={() => setItems([])}>{tr('Tout effacer', 'Clear all')}</button>
          </div>
          <p className="hint">{tr('Les titres apparaissent dans le sommaire et dans les signets. Modifiez-les si besoin.', 'Titles appear in the contents page and in the bookmarks. Edit them if needed.')}</p>
          <table className="emp-table pieces">
            <thead><tr><th>N°</th><th>{tr('Titre dans le sommaire', 'Title in the contents')}</th><th>{tr('Pages', 'Pages')}</th><th /></tr></thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={it.id}>
                  <td><span className="piece-num">{i + 1}</span></td>
                  <td>
                    <input className="cell-input" value={it.title} onChange={(e) => setItems((l) => l.map((x) => (x.id === it.id ? { ...x, title: e.target.value } : x)))} />
                    <div className="muted small piece-file">{it.fileName}</div>
                  </td>
                  <td>{it.pages}</td>
                  <td className="piece-actions">
                    <button className="icon-btn" type="button" title={tr('Monter', 'Move up')} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                    <button className="icon-btn" type="button" title={tr('Descendre', 'Move down')} disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
                    <button className="icon-btn" type="button" title={tr('Retirer', 'Remove')} onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <aside className="side-col">
          <h2>{tr('Dossier', 'File')}</h2>
          <label className="field">{tr('Salarié', 'Employee')}<input value={employee} placeholder={tr('Ex. : Claire Martin', 'E.g.: Claire Martin')} onChange={(e) => setEmployee(e.target.value)} /></label>
          <label className="field">{tr('Poste', 'Job')}<input value={job} onChange={(e) => setJob(e.target.value)} /></label>
          <label className="field">{tr('Date d’entrée', 'Start date')}<input value={start} placeholder="01/03/2021" onChange={(e) => setStart(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={numberPages} onChange={(e) => setNumberPages(e.target.checked)} /> {tr('Numéroter les pages', 'Number the pages')}</label>
          <p className="muted small">{tr(`${items.length} pièce(s), ${total} page(s) + le sommaire`, `${items.length} document(s), ${total} page(s) + contents`)}</p>
          {error && <p className="error">{error}</p>}
          {done && <p className="ok">✓ {done}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={!!busy} onClick={build}>{busy ?? tr('Créer le dossier', 'Create the file')}</button>
        </aside>
      </div>
    </section>
  );
}
