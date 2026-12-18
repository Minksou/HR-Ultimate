/**
 * Photos : recadrage (carré, rond, format identité), redimensionnement,
 * et lecture / suppression des informations cachées (EXIF : lieu GPS,
 * appareil, date…).
 */

export type Shape = 'original' | 'square' | 'round' | 'id';
export type OutFormat = 'jpg' | 'png' | 'webp';

export interface PhotoOptions {
  shape: Shape;
  /** Largeur de sortie en pixels (0 = taille d'origine). */
  width: number;
  /** Position verticale du cadrage : 0 = haut, 0,5 = centre, 1 = bas. */
  vertical: number;
  format: OutFormat;
  quality: number;
  /** Flou du fond derrière la personne : 0 = aucun, sinon 0,1 à 1. */
  blur?: number;
}

const MIME: Record<OutFormat, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export async function processPhoto(file: Blob, o: PhotoOptions) {
  let bmp = await createImageBitmap(file); // redresse la photo selon l'EXIF
  if (o.blur && o.blur > 0) {
    const { blurBackground } = await import('./segment');
    const blurred = await blurBackground(bmp, o.blur, file);
    bmp.close();
    bmp = blurred;
  }
  const ratio = o.shape === 'square' || o.shape === 'round' ? 1 : o.shape === 'id' ? 35 / 45 : bmp.width / bmp.height;
  // Plus grand cadre de ce rapport qui tient dans l'image
  let cw = bmp.width;
  let ch = cw / ratio;
  if (ch > bmp.height) {
    ch = bmp.height;
    cw = ch * ratio;
  }
  const sx = (bmp.width - cw) / 2;
  const sy = (bmp.height - ch) * o.vertical;
  const outW = Math.round(o.width > 0 ? Math.min(o.width, cw * 4) : cw);
  const outH = Math.round(outW / ratio);
  const canvas = new OffscreenCanvas(outW, outH);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  const format = o.shape === 'round' && o.format === 'jpg' ? 'png' : o.format;
  if (format === 'jpg') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, outW, outH);
  }
  if (o.shape === 'round') {
    ctx.beginPath();
    ctx.arc(outW / 2, outH / 2, outW / 2, 0, Math.PI * 2);
    ctx.clip();
  }
  ctx.drawImage(bmp, sx, sy, cw, ch, 0, 0, outW, outH);
  bmp.close();
  const blob = await canvas.convertToBlob({ type: MIME[format], quality: o.quality });
  return { blob, ext: format, width: outW, height: outH };
}

export interface ExifInfo {
  make?: string;
  model?: string;
  date?: string;
  software?: string;
  gps?: { lat: number; lon: number };
  orientation?: number;
  /** Autres blocs cachés trouvés (XMP, IPTC, commentaires, textes PNG). */
  other: string[];
}

/** Lit les informations EXIF principales d'un JPEG. */
function readExifBlock(b: Uint8Array, start: number, info: ExifInfo) {
  const t = start;
  const le = b[t] === 0x49;
  const u16 = (o: number) => (le ? b[t + o] | (b[t + o + 1] << 8) : (b[t + o] << 8) | b[t + o + 1]);
  const u32 = (o: number) => (le ? (u16(o) | (u16(o + 2) << 16)) >>> 0 : ((u16(o) << 16) | u16(o + 2)) >>> 0);
  const str = (o: number, n: number) => new TextDecoder('latin1').decode(b.subarray(t + o, t + o + n)).replace(/\0+$/, '').trim();
  const rational = (o: number) => u32(o) / (u32(o + 4) || 1);
  const entries = (ifd: number, fn: (tag: number, type: number, count: number, valOff: number) => void) => {
    if (ifd <= 0 || t + ifd + 2 > b.length) return;
    const n = u16(ifd);
    for (let k = 0; k < n && t + ifd + 2 + k * 12 + 12 <= b.length; k++) {
      const e = ifd + 2 + k * 12;
      const type = u16(e + 2);
      const count = u32(e + 4);
      const size = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 } as Record<number, number>)[type] ?? 1;
      fn(u16(e), type, count, size * count > 4 ? u32(e + 8) : e + 8);
    }
  };
  let exifIfd = 0;
  let gpsIfd = 0;
  entries(u32(4), (tag, _type, count, off) => {
    if (tag === 0x010f) info.make = str(off, count);
    else if (tag === 0x0110) info.model = str(off, count);
    else if (tag === 0x0131) info.software = str(off, count);
    else if (tag === 0x0112) info.orientation = u16(off);
    else if (tag === 0x0132) info.date ??= str(off, count);
    else if (tag === 0x8769) exifIfd = u32(off - 0) || 0;
    else if (tag === 0x8825) gpsIfd = u32(off - 0) || 0;
  });
  entries(exifIfd, (tag, _type, count, off) => {
    if (tag === 0x9003) info.date = str(off, count);
  });
  const g: Record<number, number | string> = {};
  entries(gpsIfd, (tag, type, count, off) => {
    if (tag === 1 || tag === 3) g[tag] = str(off, count);
    else if ((tag === 2 || tag === 4) && type === 5) g[tag] = rational(off) + rational(off + 8) / 60 + rational(off + 16) / 3600;
  });
  if (typeof g[2] === 'number' && typeof g[4] === 'number') {
    info.gps = { lat: (g[1] === 'S' ? -1 : 1) * (g[2] as number), lon: (g[3] === 'W' ? -1 : 1) * (g[4] as number) };
  }
}

export function inspectImage(b: Uint8Array): ExifInfo {
  const info: ExifInfo = { other: [] };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 4 < b.length && b[i] === 0xff) {
      const marker = b[i + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const len = (b[i + 2] << 8) | b[i + 3];
      if (marker === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) readExifBlock(b, i + 10, info);
      else if (marker === 0xe1) info.other.push('XMP');
      else if (marker === 0xed) info.other.push('IPTC');
      else if (marker === 0xfe) info.other.push('Commentaire');
      i += 2 + len;
    }
  } else if (b[0] === 0x89 && b[1] === 0x50) {
    let i = 8;
    while (i + 8 < b.length) {
      const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
      const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      if (type === 'eXIf') readExifBlock(b, i + 8, info);
      else if (/^(tEXt|zTXt|iTXt|tIME)$/.test(type)) info.other.push(type === 'tIME' ? 'Date' : 'Texte');
      if (type === 'IEND') break;
      i += 12 + len;
    }
  }
  info.other = [...new Set(info.other)];
  return info;
}

export const hasHidden = (i: ExifInfo) => !!(i.make || i.model || i.date || i.software || i.gps || i.other.length);

/**
 * Retire les informations cachées sans toucher à l'image elle-même :
 * JPEG et PNG sont nettoyés bloc par bloc (pas de perte de qualité), les
 * autres formats sont redessinés.
 */
export async function stripImage(file: File): Promise<{ bytes: Uint8Array; lossless: boolean }> {
  const b = new Uint8Array(await file.arrayBuffer());
  // Une photo « tournée » par l'EXIF doit être redessinée, sinon elle s'afficherait de travers
  if (b[0] === 0xff && b[1] === 0xd8 && (inspectImage(b).orientation ?? 1) <= 1) {
    const parts: Uint8Array[] = [b.subarray(0, 2)];
    let i = 2;
    while (i + 4 < b.length && b[i] === 0xff) {
      const marker = b[i + 1];
      if (marker === 0xda) break;
      const len = (b[i + 2] << 8) | b[i + 3];
      // On garde tout sauf EXIF/XMP (APP1), IPTC (APP13) et les commentaires
      const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe || (marker >= 0xe3 && marker <= 0xef && marker !== 0xee);
      if (!drop) parts.push(b.subarray(i, i + 2 + len));
      i += 2 + len;
    }
    parts.push(b.subarray(i));
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return { bytes: out, lossless: true };
  }
  if (b[0] === 0x89 && b[1] === 0x50) {
    const parts: Uint8Array[] = [b.subarray(0, 8)];
    let i = 8;
    while (i + 8 <= b.length) {
      const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
      const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      if (!/^(eXIf|tEXt|zTXt|iTXt|tIME)$/.test(type)) parts.push(b.subarray(i, i + 12 + len));
      i += 12 + len;
      if (type === 'IEND') break;
    }
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return { bytes: out, lossless: true };
  }
  const bmp = await createImageBitmap(file);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  const type = b[0] === 0xff ? 'image/jpeg' : file.type === 'image/webp' ? 'image/webp' : 'image/png';
  return { bytes: new Uint8Array(await (await c.convertToBlob({ type, quality: 0.95 })).arrayBuffer()), lossless: false };
}
