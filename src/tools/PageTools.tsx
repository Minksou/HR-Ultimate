import { useEffect, useState } from 'react';
import { ToolShell } from '../components/ToolShell';
import { baseName } from '../lib/files';
import { tr } from '../lib/i18n';
import type { MetaInfo } from '../lib/pdfops';

const pdfBlob = (b: Uint8Array) => new Blob([b as BlobPart], { type: 'application/pdf' });
const readBytes = async (f: File) => new Uint8Array(await f.arrayBuffer());

/** Extraire des pages : garder seulement certaines pages dans un nouveau PDF. */
export function ExtractTool() {
  const [ranges, setRanges] = useState('');
  const [separate, setSeparate] = useState(false);
  return (
    <ToolShell
      title={tr('Extraire des pages', 'Extract pages')}
      lead={tr('Gardez seulement les pages utiles dans un nouveau PDF, par exemple l’avenant d’un contrat de 20 pages.', 'Keep only the pages you need in a new PDF, for example the amendment of a 20-page contract.')}
      actionLabel={tr('Extraire', 'Extract')}
      busyLabel={tr('Extraction…', 'Extracting…')}
      options={() => (
        <>
          <label className="field">
            {tr('Pages à garder', 'Pages to keep')}
            <input value={ranges} placeholder={tr('ex. 1-3, 7, 10-12', 'e.g. 1-3, 7, 10-12')} onChange={(e) => setRanges(e.target.value)} />
          </label>
          <label className="check"><input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} /> {tr('Un fichier par groupe de pages (dans un ZIP)', 'One file per group of pages (in a ZIP)')}</label>
        </>
      )}
      run={async (file) => {
        const bytes = await readBytes(file);
        const [{ parseRanges }, { extractPages }, { loadEditable }] = await Promise.all([import('../lib/pages'), import('../lib/pdfops'), import('../lib/stamp')]);
        const count = (await loadEditable(bytes)).getPageCount();
        const { groups, error } = parseRanges(ranges, count);
        if (error) throw new Error(error);
        const name = baseName(file.name);
        if (!separate || groups.length === 1) {
          const pages = groups.flat();
          const out = await extractPages(bytes, pages);
          return { blob: pdfBlob(out), name: `${name}-extrait.pdf`, summary: tr(`${pages.length} page(s) extraite(s).`, `${pages.length} page(s) extracted.`) };
        }
        const JSZip = (await import('jszip')).default;
        const zip = new JSZip();
        for (const g of groups) {
          const label = g.length > 1 ? `${g[0]}-${g[g.length - 1]}` : `${g[0]}`;
          zip.file(`${name}-p${label}.pdf`, await extractPages(bytes, g));
        }
        return { blob: await zip.generateAsync({ type: 'blob' }), name: `${name}-extraits.zip`, summary: tr(`${groups.length} fichiers créés.`, `${groups.length} files created.`) };
      }}
      note={<p>{tr('Séparez les pages par des virgules et utilisez un tiret pour une suite : « 1-3, 7 » garde les pages 1, 2, 3 et 7. « 5-fin » va jusqu’à la dernière page.', 'Separate pages with commas and use a dash for a run: "1-3, 7" keeps pages 1, 2, 3 and 7. "5-end" goes to the last page.')}</p>}
    />
  );
}

/** En-tête et pied de page sur toutes les pages. */
export function HeaderFooterTool() {
  const [header, setHeader] = useState({ left: '', center: tr('Confidentiel RH – ne pas diffuser', 'HR confidential – do not share'), right: '' });
  const [footer, setFooter] = useState({ left: '{date}', center: '', right: tr('Page {page} / {total}', 'Page {page} / {total}') });
  const [size, setSize] = useState(9);
  const [skipFirst, setSkipFirst] = useState(false);
  const cell = (row: typeof header, set: (r: typeof header) => void, pos: keyof typeof header, label: string) => (
    <label className="field grow">
      <span className="muted small">{label}</span>
      <input value={row[pos]} onChange={(e) => set({ ...row, [pos]: e.target.value })} />
    </label>
  );
  return (
    <ToolShell
      title={tr('En-tête et pied de page', 'Header and footer')}
      lead={tr('Ajoutez un texte en haut ou en bas de chaque page : « Confidentiel », la date, le numéro de page…', 'Add text at the top or bottom of every page: "Confidential", the date, the page number…')}
      actionLabel={tr('Ajouter', 'Add')}
      busyLabel={tr('En cours…', 'Working…')}
      options={() => (
        <>
          <div className="field">{tr('En-tête', 'Header')}
            <div className="row">{cell(header, setHeader, 'left', tr('À gauche', 'Left'))}{cell(header, setHeader, 'center', tr('Au centre', 'Center'))}{cell(header, setHeader, 'right', tr('À droite', 'Right'))}</div>
          </div>
          <div className="field">{tr('Pied de page', 'Footer')}
            <div className="row">{cell(footer, setFooter, 'left', tr('À gauche', 'Left'))}{cell(footer, setFooter, 'center', tr('Au centre', 'Center'))}{cell(footer, setFooter, 'right', tr('À droite', 'Right'))}</div>
          </div>
          <div className="row">
            <label className="field grow">
              {tr('Taille du texte', 'Text size')}
              <input type="number" min={6} max={24} value={size} onChange={(e) => setSize(Math.min(24, Math.max(6, parseInt(e.target.value, 10) || 9)))} />
            </label>
            <label className="check grow"><input type="checkbox" checked={skipFirst} onChange={(e) => setSkipFirst(e.target.checked)} /> {tr('Rien sur la première page', 'Nothing on the first page')}</label>
          </div>
          <p className="muted small">{tr('Codes utilisables : {page}, {total}, {date}, {fichier}', 'Codes you can use: {page}, {total}, {date}, {file}')}</p>
        </>
      )}
      run={async (file) => {
        const { addHeaderFooter } = await import('../lib/pdfops');
        const out = await addHeaderFooter(await readBytes(file), baseName(file.name), { header, footer, size, margin: 24, color: [0.25, 0.25, 0.25], skipFirst });
        return { blob: pdfBlob(out), name: `${baseName(file.name)}-entete.pdf`, summary: tr('En-tête et pied de page ajoutés.', 'Header and footer added.') };
      }}
    />
  );
}

/** PDF en texte : tout le texte, à copier ou à enregistrer en .txt. */
export function PdfTextTool() {
  return (
    <ToolShell
      title={tr('PDF en texte', 'PDF to text')}
      lead={tr('Récupérez tout le texte d’un PDF pour le copier-coller ailleurs : fiche de poste, offre, compte rendu…', 'Get all the text of a PDF to paste it elsewhere: job description, offer, minutes…')}
      actionLabel={tr('Extraire le texte', 'Extract text')}
      busyLabel={tr('Lecture…', 'Reading…')}
      run={async (file, onProgress) => {
        const { pdfToText } = await import('../lib/pdfops');
        const pages = await pdfToText(await readBytes(file), onProgress);
        const text = pages.map((p, i) => (pages.length > 1 ? `--- Page ${i + 1} ---\n${p}` : p)).join('\n\n');
        if (!text.replace(/---.*---/g, '').trim()) throw new Error(tr('Aucun texte trouvé : ce PDF est sans doute un scan (une image). Le texte d’un scan ne peut pas être lu.', 'No text found: this PDF is probably a scan (an image). Text in a scan cannot be read.'));
        return {
          blob: new Blob(['\ufeff' + text.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }),
          name: `${baseName(file.name)}.txt`,
          summary: <TextPreview text={text} />,
        };
      }}
      note={<p>{tr('Le texte d’un PDF scanné (une photo de document) ne peut pas être extrait : seul le texte « numérique » est lu.', 'The text of a scanned PDF (a photo of a document) cannot be extracted: only "digital" text is read.')}</p>}
    />
  );
}

function TextPreview({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="text-preview">
      {tr('Texte extrait, fichier .txt enregistré.', 'Text extracted, .txt file saved.')}
      <textarea readOnly value={text} rows={10} />
      <button className="btn" type="button" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>
        {copied ? tr('Copié ✓', 'Copied ✓') : tr('Copier le texte', 'Copy text')}
      </button>
    </span>
  );
}

/** Aplatir : les champs remplis deviennent du texte figé. */
export function FlattenTool() {
  return (
    <ToolShell
      title={tr('Figer un formulaire rempli', 'Lock a filled-in form')}
      lead={tr('Figez les champs remplis d’un formulaire PDF pour que plus personne ne puisse les modifier, par exemple avant d’archiver un entretien annuel.', 'Lock the filled-in fields of a PDF form so nobody can change them, for example before filing an annual review.')}
      actionLabel={tr('Figer le formulaire', 'Lock the form')}
      busyLabel={tr('En cours…', 'Working…')}
      run={async (file) => {
        const { flattenPdf } = await import('../lib/pdfops');
        const { bytes, count } = await flattenPdf(await readBytes(file));
        return {
          blob: pdfBlob(bytes),
          name: `${baseName(file.name)}-fige.pdf`,
          summary: count ? tr(`${count} champ(s) figé(s).`, `${count} field(s) flattened.`) : tr('Ce PDF ne contient aucun champ de formulaire : il est déjà figé.', 'This PDF has no form fields: it is already flat.'),
        };
      }}
    />
  );
}

function MetaView({ file }: { file: File }) {
  const [meta, setMeta] = useState<MetaInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    (async () => {
      const { readMeta } = await import('../lib/pdfops');
      const m = await readMeta(await readBytes(file));
      if (!stop) setMeta(m);
    })().catch((e) => setErr((e as Error).message));
    return () => { stop = true; };
  }, [file]);
  if (err) return <p className="error">{err}</p>;
  if (!meta) return <p className="muted small">{tr('Lecture des propriétés…', 'Reading properties…')}</p>;
  const date = (d?: Date) => (d ? d.toLocaleString(tr('fr-FR', 'en-GB')) : '');
  const rows: [string, string | undefined][] = [
    [tr('Titre', 'Title'), meta.title],
    [tr('Auteur', 'Author'), meta.author],
    [tr('Sujet', 'Subject'), meta.subject],
    [tr('Mots-clés', 'Keywords'), meta.keywords],
    [tr('Créé avec', 'Created with'), meta.creator],
    [tr('Producteur', 'Producer'), meta.producer],
    [tr('Créé le', 'Created on'), date(meta.created)],
    [tr('Modifié le', 'Modified on'), date(meta.modified)],
  ];
  const filled = rows.filter(([, v]) => v);
  return (
    <div className="field">
      {tr('Ce que le fichier révèle aujourd’hui', 'What the file reveals today')}
      {filled.length ? (
        <table className="kv"><tbody>{filled.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>
      ) : (
        <p className="muted small">{tr('Aucune propriété visible.', 'No visible property.')}</p>
      )}
    </div>
  );
}

/** Retirer les métadonnées : auteur, logiciel, dates, historique. */
export function MetadataTool() {
  return (
    <ToolShell
      title={tr('Effacer les infos cachées', 'Remove hidden info')}
      lead={tr('Effacez les informations cachées dans le fichier (auteur, logiciel, dates, historique) avant de l’envoyer à l’extérieur.', 'Erase the information hidden in the file (author, software, dates, history) before sending it outside.')}
      actionLabel={tr('Nettoyer le PDF', 'Clean PDF')}
      busyLabel={tr('Nettoyage…', 'Cleaning…')}
      options={(file) => <MetaView file={file} />}
      run={async (file) => {
        const { stripMeta } = await import('../lib/pdfops');
        const out = await stripMeta(await readBytes(file));
        return { blob: pdfBlob(out), name: `${baseName(file.name)}-nettoye.pdf`, summary: tr('Propriétés et historique effacés.', 'Properties and history erased.') };
      }}
    />
  );
}
