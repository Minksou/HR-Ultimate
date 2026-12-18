import { useEffect, useRef, useState } from 'react';
import { Privacy } from '../components/Privacy';
import { downloadBlob, formatSize } from '../lib/files';
import { tr } from '../lib/i18n';
import { generatePassword } from '../lib/password';
import { takePendingFiles } from '../lib/prefs';

/** Zone de dépôt pour tout type de fichier. */
function AnyDrop({ multiple, onFiles, label, accept }: { multiple?: boolean; onFiles: (f: File[]) => void; label?: string; accept?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const f = takePendingFiles();
    if (f.length) onFiles(multiple ? f : f.slice(0, 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={`dropzone${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const l = Array.from(e.dataTransfer.files); if (l.length) onFiles(multiple ? l : l.slice(0, 1)); }}>
      <button className="btn btn-primary btn-big" type="button" onClick={() => input.current?.click()}>{label ?? (multiple ? tr('Sélectionner des fichiers', 'Select files') : tr('Sélectionner un fichier', 'Select a file'))}</button>
      <p className="muted">{tr('ou glissez-déposez ici', 'or drag and drop here')}</p>
      <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { const l = Array.from(e.target.files ?? []); if (l.length) onFiles(l); e.target.value = ''; }} />
    </div>
  );
}

function PasswordFields({ pw, setPw, confirm, onValid }: { pw: string; setPw: (s: string) => void; confirm: boolean; onValid: (ok: boolean) => void }) {
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  useEffect(() => onValid(!!pw && (!confirm || pw === pw2)), [pw, pw2, confirm, onValid]);
  return (
    <>
      <div className="row">
        <label className="field grow">{tr('Mot de passe', 'Password')}<input type={show ? 'text' : 'password'} value={pw} autoComplete="new-password" onChange={(e) => setPw(e.target.value)} /></label>
        {confirm && <label className="field grow">{tr('Confirmer', 'Confirm')}<input type={show ? 'text' : 'password'} value={pw2} autoComplete="new-password" onChange={(e) => setPw2(e.target.value)} /></label>}
      </div>
      <div className="row">
        <label className="check grow"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {tr('Afficher', 'Show')}</label>
        {confirm && <button className="btn" type="button" onClick={() => { const p = generatePassword(); setPw(p); setPw2(p); setShow(true); }}>{tr('Générer un mot de passe', 'Generate a password')}</button>}
      </div>
      {confirm && pw2 && pw !== pw2 && <p className="error">{tr('Les deux mots de passe ne sont pas identiques.', 'The two passwords do not match.')}</p>}
    </>
  );
}

/** Chiffrer un fichier (Excel de paie, export…) avec un mot de passe. */
export function EncryptTool() {
  const [mode, setMode] = useState<'lock' | 'unlock'>('lock');
  const [file, setFile] = useState<File | null>(null);
  const [pw, setPw] = useState('');
  const [format, setFormat] = useState<'pdf' | 'enc'>('pdf');
  const [pwOk, setPwOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const run = async () => {
    if (!file) return;
    if (!pwOk) return setError(tr('Choisissez un mot de passe et confirmez-le.', 'Choose a password and confirm it.'));
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const lib = await import('../lib/encrypt');
      const data = new Uint8Array(await file.arrayBuffer());
      if (mode === 'unlock') {
        try {
          const r = await lib.decryptFile(data, pw);
          await downloadBlob(new Blob([r.data as BlobPart]), r.name, 'application/octet-stream');
          setDone(tr(`Fichier « ${r.name} » déchiffré.`, `File "${r.name}" decrypted.`));
        } catch (e) {
          throw new Error((e as Error).message === 'format' ? tr('Ce fichier n’a pas été chiffré avec cet outil.', 'This file was not encrypted with this tool.') : tr('Mot de passe incorrect.', 'Wrong password.'));
        }
      } else if (format === 'pdf') {
        const out = await lib.fileInPdf(data, file.name, pw, {
          title: tr('Document protégé', 'Protected document'),
          body: [
            tr('Le fichier ci-dessus est joint à ce PDF.', 'The file above is attached to this PDF.'),
            tr('Pour l’enregistrer, ouvrez le panneau « Pièces jointes » (icône trombone)', 'To save it, open the "Attachments" panel (paperclip icon)'),
            tr('dans Adobe Acrobat Reader ou Firefox, puis enregistrez le fichier.', 'in Adobe Acrobat Reader or Firefox, then save the file.'),
          ],
        });
        await downloadBlob(out, `${file.name.replace(/\.[^.]+$/, '')}-protege.pdf`);
        setDone(tr('PDF protégé créé.', 'Protected PDF created.'));
      } else {
        const out = await lib.encryptFile(data, file.name, pw);
        await downloadBlob(new Blob([out as BlobPart]), `${file.name}.chiffre`, 'application/octet-stream');
        setDone(tr('Fichier chiffré créé.', 'Encrypted file created.'));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tool tool-form">
      <h1>{tr('Verrouiller un fichier', 'Lock a file')}</h1>
      <p className="lead">{tr('Protégez par mot de passe n’importe quel fichier, pas seulement un PDF : export Excel de paie, liste de salariés, archive…', 'Password-protect any file, not just a PDF: payroll Excel export, employee list, archive…')}</p>
      <div className="tabs" style={{ marginBottom: '1rem' }}>
        <button type="button" className={mode === 'lock' ? 'active' : ''} onClick={() => { setMode('lock'); setFile(null); setDone(null); }}>{tr('Chiffrer', 'Encrypt')}</button>
        <button type="button" className={mode === 'unlock' ? 'active' : ''} onClick={() => { setMode('unlock'); setFile(null); setDone(null); }}>{tr('Ouvrir un fichier .chiffre', 'Open a .chiffre file')}</button>
      </div>
      {!file ? (
        <AnyDrop onFiles={(l) => { setFile(l[0]); setError(null); setDone(null); }} accept={mode === 'unlock' ? '.chiffre' : undefined} />
      ) : (
        <div className="card">
          <div className="file-row">
            <span className="file-icon">{(file.name.split('.').pop() ?? '').toUpperCase().slice(0, 4)}</span>
            <div className="file-info"><div className="file-name">{file.name}</div><div className="muted small">{formatSize(file.size)}</div></div>
            <button className="btn btn-ghost" type="button" onClick={() => setFile(null)}>{tr('Changer', 'Change')}</button>
          </div>
          {mode === 'lock' && (
            <div className="choice">
              <label className={format === 'pdf' ? 'active' : ''}><input type="radio" checked={format === 'pdf'} onChange={() => setFormat('pdf')} /><span><strong>{tr('Dans un PDF protégé', 'Inside a protected PDF')}</strong><small>{tr('Le destinataire l’ouvre avec Adobe Acrobat Reader ou Firefox, sans rien installer de plus. Le fichier est en pièce jointe du PDF.', 'The recipient opens it with Adobe Acrobat Reader or Firefox, with nothing else to install. The file is attached to the PDF.')}</small></span></label>
              <label className={format === 'enc' ? 'active' : ''}><input type="radio" checked={format === 'enc'} onChange={() => setFormat('enc')} /><span><strong>{tr('Fichier .chiffre', '.chiffre file')}</strong><small>{tr('Chiffrement AES-256-GCM. Le destinataire l’ouvre avec cette appli (onglet « Ouvrir un fichier .chiffre »).', 'AES-256-GCM encryption. The recipient opens it with this app ("Open a .chiffre file" tab).')}</small></span></label>
            </div>
          )}
          <PasswordFields pw={pw} setPw={setPw} confirm={mode === 'lock'} onValid={setPwOk} />
          {error && <p className="error">{error}</p>}
          {done && <p className="ok">✓ {done}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={busy} onClick={run}>{busy ? tr('Patientez…', 'Please wait…') : mode === 'lock' ? tr('Chiffrer', 'Encrypt') : tr('Déchiffrer', 'Decrypt')}</button>
        </div>
      )}
      <Privacy />
      <details className="note"><summary>{tr('Bon à savoir', 'Good to know')}</summary><p>{tr('Envoyez le mot de passe par un autre moyen que le fichier (SMS, téléphone). Sans le mot de passe, personne ne peut ouvrir le fichier, pas même nous.', 'Send the password through another channel than the file (text message, phone). Without the password, nobody can open the file, not even us.')}</p></details>
    </section>
  );
}

/** Créer un ZIP à partir de plusieurs fichiers, ou ouvrir un ZIP reçu. */
export function ZipTool() {
  const [mode, setMode] = useState<'create' | 'open'>('create');
  const [files, setFiles] = useState<File[]>([]);
  const [name, setName] = useState(tr('dossier', 'archive'));
  const [entries, setEntries] = useState<{ name: string; size: number; get: () => Promise<Uint8Array> }[]>([]);
  const [zipName, setZipName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      for (const f of files) zip.file(f.name, f);
      await downloadBlob(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `${name.trim() || 'archive'}.zip`, 'application/zip');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const open = async (f: File) => {
    setError(null);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(f);
      const list = Object.values(zip.files).filter((e) => !e.dir && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.name));
      setEntries(list.map((e) => ({ name: e.name, size: (e as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0, get: () => e.async('uint8array') })));
      setZipName(f.name);
    } catch {
      setError(tr('Ce fichier n’est pas un ZIP valide (ou il est protégé par un mot de passe).', 'This is not a valid ZIP file (or it is password-protected).'));
    }
  };

  return (
    <section className="tool tool-form">
      <h1>{tr('Créer ou ouvrir un ZIP', 'Create or open a ZIP')}</h1>
      <p className="lead">{tr('Regroupez plusieurs fichiers en une seule pièce jointe, ou récupérez les fichiers d’un ZIP reçu.', 'Bundle several files into a single attachment, or get the files out of a ZIP you received.')}</p>
      <div className="tabs" style={{ marginBottom: '1rem' }}>
        <button type="button" className={mode === 'create' ? 'active' : ''} onClick={() => setMode('create')}>{tr('Créer un ZIP', 'Create a ZIP')}</button>
        <button type="button" className={mode === 'open' ? 'active' : ''} onClick={() => setMode('open')}>{tr('Ouvrir un ZIP', 'Open a ZIP')}</button>
      </div>
      {mode === 'create' ? (
        !files.length ? <AnyDrop multiple onFiles={setFiles} /> : (
          <div className="card">
            <ul className="file-list">
              {files.map((f, i) => (
                <li key={i}><div className="file-info"><div className="file-name">{f.name}</div><div className="muted small">{formatSize(f.size)}</div></div>
                  <button className="icon-btn" type="button" onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}>✕</button></li>
              ))}
            </ul>
            <label className="btn">{tr('+ Ajouter des fichiers', '+ Add files')}<input type="file" hidden multiple onChange={(e) => { const l = Array.from(e.target.files ?? []); setFiles((f) => [...f, ...l]); e.target.value = ''; }} /></label>
            <label className="field">{tr('Nom du ZIP', 'ZIP name')}<div className="input-suffix"><input value={name} onChange={(e) => setName(e.target.value)} /><span>.zip</span></div></label>
            <p className="muted small">{files.length} {tr('fichier(s)', 'file(s)')} · {formatSize(files.reduce((n, f) => n + f.size, 0))}</p>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-primary btn-big btn-block" type="button" disabled={busy} onClick={create}>{busy ? tr('Création…', 'Creating…') : tr('Créer le ZIP', 'Create the ZIP')}</button>
          </div>
        )
      ) : !entries.length ? (
        <>
          <AnyDrop onFiles={(l) => open(l[0])} accept=".zip" label={tr('Sélectionner un ZIP', 'Select a ZIP')} />
          {error && <p className="error">{error}</p>}
        </>
      ) : (
        <div className="card">
          <strong>{zipName}</strong>
          <ul className="file-list">
            {entries.map((e) => (
              <li key={e.name}><div className="file-info"><div className="file-name" title={e.name}>{e.name}</div>{e.size > 0 && <div className="muted small">{formatSize(e.size)}</div>}</div>
                <button className="btn" type="button" onClick={async () => downloadBlob(new Blob([(await e.get()) as BlobPart]), e.name.split('/').pop() ?? e.name, 'application/octet-stream')}>{tr('Enregistrer', 'Save')}</button></li>
            ))}
          </ul>
          <button className="btn btn-ghost" type="button" onClick={() => setEntries([])}>{tr('Ouvrir un autre ZIP', 'Open another ZIP')}</button>
        </div>
      )}
      <Privacy />
    </section>
  );
}

type QrKind = 'link' | 'text' | 'wifi' | 'contact';

const dataUrlBytes = (url: string) => Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));

/** QR code vers un lien, un texte, un Wi-Fi ou une fiche contact. */
export function QrTool() {
  const [kind, setKind] = useState<QrKind>('link');
  const [link, setLink] = useState('https://');
  const [text, setText] = useState('');
  const [wifi, setWifi] = useState({ ssid: '', pass: '', hidden: false });
  const [contact, setContact] = useState({ name: '', org: '', phone: '', email: '' });
  const [title, setTitle] = useState(tr('Livret d’accueil', 'Welcome booklet'));
  const [subtitle, setSubtitle] = useState(tr('Scannez avec l’appareil photo de votre téléphone', 'Scan with your phone camera'));
  const [svg, setSvg] = useState('');
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  const payload =
    kind === 'link' ? link.trim() :
    kind === 'text' ? text :
    kind === 'wifi' ? (wifi.ssid ? `WIFI:T:${wifi.pass ? 'WPA' : 'nopass'};S:${esc(wifi.ssid)};${wifi.pass ? `P:${esc(wifi.pass)};` : ''}${wifi.hidden ? 'H:true;' : ''};` : '') :
    contact.name ? `BEGIN:VCARD\nVERSION:3.0\nFN:${contact.name}\n${contact.org ? `ORG:${contact.org}\n` : ''}${contact.phone ? `TEL:${contact.phone}\n` : ''}${contact.email ? `EMAIL:${contact.email}\n` : ''}END:VCARD` : '';
  const valid = payload && payload !== 'https://';

  useEffect(() => {
    let stop = false;
    if (!valid) { setSvg(''); return; }
    import('qrcode').then((QR) => QR.toString(payload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#2a2723', light: '#ffffff' } })).then((s) => { if (!stop) setSvg(s); });
    return () => { stop = true; };
  }, [payload, valid]);

  const png = async () => {
    const QR = await import('qrcode');
    const url = await QR.toDataURL(payload, { width: 1024, margin: 2, errorCorrectionLevel: 'M' });
    await downloadBlob(dataUrlBytes(url), 'qr-code.png', 'image/png');
  };
  const poster = async () => {
    const QR = await import('qrcode');
    const url = await QR.toDataURL(payload, { width: 1200, margin: 1, errorCorrectionLevel: 'M' });
    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const ok = new Set(font.getCharacterSet());
    const clean = (s: string) => Array.from(s).map((c) => (ok.has(c.codePointAt(0)!) ? c : c === '’' ? "'" : '?')).join('');
    const img = await doc.embedPng(dataUrlBytes(url));
    const size = 380;
    page.drawImage(img, { x: (595.28 - size) / 2, y: 230, width: size, height: size });
    const t = clean(title);
    const ts = Math.min(36, (595 - 100) / Math.max(1, bold.widthOfTextAtSize(t, 1)));
    page.drawText(t, { x: (595.28 - bold.widthOfTextAtSize(t, ts)) / 2, y: 690, size: ts, font: bold, color: rgb(0.16, 0.15, 0.14) });
    const st = clean(subtitle);
    page.drawText(st, { x: (595.28 - font.widthOfTextAtSize(st, 14)) / 2, y: 180, size: 14, font, color: rgb(0.43, 0.42, 0.38) });
    if (kind === 'link') {
      const l = clean(link).slice(0, 80);
      page.drawText(l, { x: (595.28 - font.widthOfTextAtSize(l, 10)) / 2, y: 150, size: 10, font, color: rgb(0.43, 0.42, 0.38) });
    }
    await downloadBlob(await doc.save(), tr('affiche-qr-code.pdf', 'qr-code-poster.pdf'));
  };

  const kinds: [QrKind, string][] = [['link', tr('Lien', 'Link')], ['text', tr('Texte', 'Text')], ['wifi', 'Wi-Fi'], ['contact', tr('Contact', 'Contact')]];
  return (
    <section className="tool tool-form">
      <h1>{tr('QR code', 'QR code')}</h1>
      <p className="lead">{tr('Créez un QR code vers le livret d’accueil, un formulaire interne, le Wi-Fi invités ou le contact RH, et imprimez-le en affiche.', 'Create a QR code to the welcome booklet, an internal form, the guest Wi-Fi or the HR contact, and print it as a poster.')}</p>
      <div className="qr-layout">
        <div className="card">
          <div className="tabs">{kinds.map(([id, l]) => <button key={id} type="button" className={kind === id ? 'active' : ''} onClick={() => setKind(id)}>{l}</button>)}</div>
          {kind === 'link' && <label className="field">{tr('Adresse du lien', 'Link address')}<input value={link} onChange={(e) => setLink(e.target.value)} /></label>}
          {kind === 'text' && <label className="field">{tr('Texte', 'Text')}<textarea className="letter" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></label>}
          {kind === 'wifi' && (
            <>
              <label className="field">{tr('Nom du réseau', 'Network name')}<input value={wifi.ssid} onChange={(e) => setWifi({ ...wifi, ssid: e.target.value })} /></label>
              <label className="field">{tr('Mot de passe', 'Password')}<input value={wifi.pass} onChange={(e) => setWifi({ ...wifi, pass: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={wifi.hidden} onChange={(e) => setWifi({ ...wifi, hidden: e.target.checked })} /> {tr('Réseau masqué', 'Hidden network')}</label>
            </>
          )}
          {kind === 'contact' && (
            <>
              <label className="field">{tr('Nom', 'Name')}<input value={contact.name} placeholder={tr('Service RH', 'HR department')} onChange={(e) => setContact({ ...contact, name: e.target.value })} /></label>
              <label className="field">{tr('Entreprise', 'Company')}<input value={contact.org} onChange={(e) => setContact({ ...contact, org: e.target.value })} /></label>
              <div className="row">
                <label className="field grow">{tr('Téléphone', 'Phone')}<input value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></label>
                <label className="field grow">{tr('E-mail', 'E-mail')}<input value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></label>
              </div>
            </>
          )}
          <hr />
          <strong>{tr('Affiche à imprimer', 'Printable poster')}</strong>
          <label className="field">{tr('Titre', 'Title')}<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="field">{tr('Phrase sous le QR code', 'Line under the QR code')}<input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></label>
        </div>
        <div className="card qr-preview">
          {svg ? <div className="qr-svg" dangerouslySetInnerHTML={{ __html: svg }} /> : <p className="muted">{tr('Remplissez les champs pour voir le QR code.', 'Fill in the fields to see the QR code.')}</p>}
          <button className="btn btn-primary btn-block" type="button" disabled={!svg} onClick={poster}>{tr('Affiche A4 (PDF)', 'A4 poster (PDF)')}</button>
          <div className="row">
            <button className="btn grow" type="button" disabled={!svg} onClick={png}>PNG</button>
            <button className="btn grow" type="button" disabled={!svg} onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'qr-code.svg', 'image/svg+xml')}>SVG</button>
          </div>
        </div>
      </div>
      <Privacy />
    </section>
  );
}
