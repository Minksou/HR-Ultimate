import { useEffect, useMemo, useState } from 'react';
import { Dropzone } from '../components/Dropzone';
import { Privacy } from '../components/Privacy';
import { baseName, downloadBlob, formatSize } from '../lib/files';
import { tr } from '../lib/i18n';
import type { ExifInfo, OutFormat, PhotoOptions, Shape } from '../lib/photos';

async function zipAndSave(files: { name: string; data: Blob | Uint8Array }[], zipName: string) {
  if (files.length === 1) return downloadBlob(files[0].data instanceof Blob ? files[0].data : new Blob([files[0].data as BlobPart]), files[0].name, 'application/octet-stream');
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const used = new Set<string>();
  for (const f of files) {
    let n = f.name;
    for (let k = 2; used.has(n.toLowerCase()); k++) n = f.name.replace(/(\.\w+)$/, ` (${k})$1`);
    used.add(n.toLowerCase());
    zip.file(n, f.data);
  }
  await downloadBlob(await zip.generateAsync({ type: 'blob' }), zipName, 'application/zip');
}

/** Photos d'identité : recadrer en rond, en carré ou au format identité, et alléger. */
export function PhotosTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [o, setO] = useState<PhotoOptions>({ shape: 'square', width: 400, vertical: 0.3, format: 'jpg', quality: 0.85 });
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blurError, setBlurError] = useState(false);

  useEffect(() => {
    let stop = false;
    const urls: string[] = [];
    (async () => {
      const { processPhoto } = await import('../lib/photos');
      let blurFailed = false;
      for (const f of files.slice(0, 12)) {
        try {
          const r = await processPhoto(f, { ...o, width: Math.min(o.width || 300, 300) });
          urls.push(URL.createObjectURL(r.blob));
        } catch {
          // Si c'est le flou qui échoue, on montre quand même la photo, sans flou
          if (o.blur) {
            blurFailed = true;
            try {
              const r = await processPhoto(f, { ...o, blur: 0, width: Math.min(o.width || 300, 300) });
              urls.push(URL.createObjectURL(r.blob));
              continue;
            } catch { /* image vraiment illisible */ }
          }
          urls.push('');
        }
      }
      if (!stop) {
        setPreviews(urls);
        setBlurError(blurFailed);
      }
    })();
    return () => { stop = true; urls.forEach((u) => u && URL.revokeObjectURL(u)); };
  }, [files, o]);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const { processPhoto } = await import('../lib/photos');
      const out = [];
      for (const f of files) {
        const r = await processPhoto(f, o);
        out.push({ name: `${baseName(f.name)}.${r.ext}`, data: r.blob });
      }
      await zipAndSave(out, tr('photos.zip', 'photos.zip'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const shapes: [Shape, string][] = [['square', tr('Carré', 'Square')], ['round', tr('Rond', 'Round')], ['id', tr('Identité 35×45', 'ID 35×45')], ['original', tr('Original', 'Original')]];
  const formats: [OutFormat, string][] = [['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']];

  if (!files.length) {
    return (
      <section className="tool">
        <h1>{tr('Photos d’identité', 'ID photos')}</h1>
        <p className="lead">{tr('Recadrez en rond, en carré ou au format identité, floutez le fond derrière la personne, redimensionnez et allégez une ou plusieurs photos d’un coup : photo de CV, trombinoscope, badges…', 'Crop to round, square or ID format, blur the background behind the person, resize and shrink one or several photos at once: CV photo, staff directory, badges…')}</p>
        <Dropzone kind="image" multiple onFiles={setFiles} />
        <Privacy />
      </section>
    );
  }

  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <div className="toolbar">
            <Dropzone kind="image" multiple compact onFiles={(l) => setFiles((f) => [...f, ...l])} />
            <button className="btn btn-ghost" type="button" onClick={() => setFiles([])}>{tr('Tout effacer', 'Clear all')}</button>
          </div>
          <div className="photo-grid">
            {previews.map((u, i) => (
              <figure key={i} className={o.shape === 'round' ? 'round' : ''}>
                {u ? <img src={u} alt="" /> : <span className="error small">{tr('Image illisible', 'Unreadable image')}</span>}
                <figcaption className="muted small">{files[i]?.name}</figcaption>
              </figure>
            ))}
          </div>
          {files.length > 12 && <p className="muted small">{tr(`Aperçu des 12 premières photos sur ${files.length}.`, `Preview of the first 12 photos out of ${files.length}.`)}</p>}
        </div>
        <aside className="side-col">
          <h2>{tr('Photos', 'Photos')}</h2>
          <div className="field">{tr('Forme', 'Shape')}
            <div className="tabs">{shapes.map(([id, l]) => <button key={id} type="button" className={o.shape === id ? 'active' : ''} onClick={() => setO({ ...o, shape: id })}>{l}</button>)}</div>
          </div>
          {o.shape !== 'original' && (
            <label className="field">{tr('Cadrage vertical', 'Vertical framing')}
              <input type="range" min={0} max={1} step={0.05} value={o.vertical} onChange={(e) => setO({ ...o, vertical: parseFloat(e.target.value) })} />
              <span className="muted small">{tr('Vers le haut pour garder le visage', 'Towards the top to keep the face')}</span>
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={!!o.blur} onChange={(e) => setO({ ...o, blur: e.target.checked ? 0.5 : 0 })} />
            {tr('Flouter le fond derrière la personne', 'Blur the background behind the person')}
          </label>
          {!!o.blur && (
            <label className="field">{tr('Intensité du flou', 'Blur strength')}
              <input type="range" min={0.1} max={1} step={0.05} value={o.blur} onChange={(e) => setO({ ...o, blur: parseFloat(e.target.value) })} />
              <span className="muted small">{tr('La personne est détectée automatiquement, sur votre appareil.', 'The person is detected automatically, on your device.')}</span>
            </label>
          )}
          {!!o.blur && blurError && (
            <p className="error small">{tr('Le flou du fond n’a pas pu démarrer ici : le moteur de détection n’a pas pu être chargé. Les photos sont affichées sans flou.', 'Background blur could not start here: the detection engine could not be loaded. Photos are shown without blur.')}</p>
          )}
          <label className="field">{tr('Largeur (pixels)', 'Width (pixels)')}
            <input type="number" min={0} max={4000} value={o.width} onChange={(e) => setO({ ...o, width: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
            <span className="muted small">{tr('0 = taille d’origine', '0 = original size')}</span>
          </label>
          <div className="field">{tr('Format', 'Format')}
            <div className="tabs">{formats.map(([id, l]) => <button key={id} type="button" className={o.format === id ? 'active' : ''} onClick={() => setO({ ...o, format: id })}>{l}</button>)}</div>
            {o.shape === 'round' && o.format === 'jpg' && <span className="muted small">{tr('Rond : enregistré en PNG pour garder le fond transparent.', 'Round: saved as PNG to keep a transparent background.')}</span>}
          </div>
          {o.format !== 'png' && (
            <label className="field">{tr('Qualité', 'Quality')} ({Math.round(o.quality * 100)} %)
              <input type="range" min={0.4} max={1} step={0.05} value={o.quality} onChange={(e) => setO({ ...o, quality: parseFloat(e.target.value) })} />
            </label>
          )}
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={busy} onClick={run}>{busy ? tr('Traitement…', 'Processing…') : tr(`Enregistrer ${files.length} photo(s)`, `Save ${files.length} photo(s)`)}</button>
        </aside>
      </div>
    </section>
  );
}

/** Nettoyer les photos : retirer lieu GPS, appareil, date… */
export function ExifTool() {
  const [items, setItems] = useState<{ file: File; info: ExifInfo }[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = async (list: File[]) => {
    setDone(null);
    const { inspectImage } = await import('../lib/photos');
    const added = await Promise.all(list.map(async (file) => ({ file, info: inspectImage(new Uint8Array(await file.arrayBuffer())) })));
    setItems((i) => [...i, ...added]);
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const { stripImage } = await import('../lib/photos');
      const out = [];
      for (const it of items) {
        const r = await stripImage(it.file);
        const ext = it.file.name.match(/\.\w+$/)?.[0] ?? '';
        const newExt = r.lossless ? ext : it.file.type === 'image/webp' ? '.webp' : /jpe?g/i.test(ext) ? ext : '.png';
        out.push({ name: `${baseName(it.file.name)}-nettoye${newExt}`, data: r.bytes });
      }
      await zipAndSave(out, tr('photos-nettoyees.zip', 'cleaned-photos.zip'));
      setDone(tr(`${out.length} photo(s) nettoyée(s).`, `${out.length} photo(s) cleaned.`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const withGps = useMemo(() => items.filter((i) => i.info.gps).length, [items]);

  return (
    <section className="tool tool-form">
      <h1>{tr('Nettoyer les photos', 'Clean photos')}</h1>
      <p className="lead">{tr('Une photo de téléphone garde souvent le lieu exact où elle a été prise, l’appareil et la date. Retirez ces informations avant de la transmettre.', 'A phone photo often keeps the exact place where it was taken, the device and the date. Remove this information before sharing it.')}</p>
      {!items.length ? (
        <Dropzone kind="image" multiple onFiles={add} />
      ) : (
        <div className="card">
          <div className="toolbar">
            <Dropzone kind="image" multiple compact onFiles={add} />
            <button className="btn btn-ghost" type="button" onClick={() => { setItems([]); setDone(null); }}>{tr('Tout effacer', 'Clear all')}</button>
          </div>
          {withGps > 0 && <p className="error">{tr(`${withGps} photo(s) contiennent la position GPS exacte de la prise de vue.`, `${withGps} photo(s) contain the exact GPS position where they were taken.`)}</p>}
          <table className="emp-table">
            <thead><tr><th>{tr('Photo', 'Photo')}</th><th>{tr('Ce qu’elle révèle', 'What it reveals')}</th></tr></thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td className="file-cell">{it.file.name}<div className="muted small">{formatSize(it.file.size)}</div></td>
                  <td className="small"><Reveal info={it.info} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {error && <p className="error">{error}</p>}
          {done && <p className="ok">✓ {done}</p>}
          <button className="btn btn-primary btn-big btn-block" type="button" disabled={busy} onClick={run}>{busy ? tr('Nettoyage…', 'Cleaning…') : tr('Retirer les informations cachées', 'Remove hidden information')}</button>
        </div>
      )}
      <Privacy />
      <details className="note">
        <summary>{tr('Bon à savoir', 'Good to know')}</summary>
        <p>{tr('Les photos JPG et PNG sont nettoyées sans être recompressées : la qualité reste identique. Les autres formats (WebP…) sont redessinés.', 'JPG and PNG photos are cleaned without recompression: quality stays the same. Other formats (WebP…) are redrawn.')}</p>
      </details>
    </section>
  );
}

function Reveal({ info }: { info: ExifInfo }) {
  const parts: React.ReactNode[] = [];
  if (info.gps) parts.push(<strong key="g" className="danger-text">{tr('Position GPS', 'GPS position')} ({info.gps.lat.toFixed(4)}, {info.gps.lon.toFixed(4)})</strong>);
  if (info.make || info.model) parts.push(<span key="m">{tr('Appareil', 'Device')} : {[info.make, info.model].filter(Boolean).join(' ')}</span>);
  if (info.date) parts.push(<span key="d">{tr('Date', 'Date')} : {info.date}</span>);
  if (info.software) parts.push(<span key="s">{tr('Logiciel', 'Software')} : {info.software}</span>);
  if (info.other.length) parts.push(<span key="o">{tr('Autres blocs', 'Other blocks')} : {info.other.join(', ')}</span>);
  if (!parts.length) return <span className="muted">{tr('Rien de caché trouvé', 'Nothing hidden found')}</span>;
  return <>{parts.map((p, i) => <div key={i}>{p}</div>)}</>;
}
