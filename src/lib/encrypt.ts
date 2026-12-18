/**
 * Chiffrer n'importe quel fichier avec un mot de passe, de deux façons :
 * - dans un PDF protégé (AES-256) qui contient le fichier en pièce jointe :
 *   le destinataire l'ouvre avec un lecteur PDF courant ;
 * - dans un fichier « .chiffre » (AES-256-GCM), à ouvrir avec cette appli.
 */

const MAGIC = new TextEncoder().encode('ULTPDF-ENC1');
const ITER = 310_000;

async function key(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptFile(data: Uint8Array, name: string, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const nameBytes = new TextEncoder().encode(name);
  const plain = new Uint8Array(2 + nameBytes.length + data.length);
  plain[0] = nameBytes.length >> 8;
  plain[1] = nameBytes.length & 255;
  plain.set(nameBytes, 2);
  plain.set(data, 2 + nameBytes.length);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt), plain));
  const out = new Uint8Array(MAGIC.length + 16 + 12 + cipher.length);
  out.set(MAGIC, 0);
  out.set(salt, MAGIC.length);
  out.set(iv, MAGIC.length + 16);
  out.set(cipher, MAGIC.length + 28);
  return out;
}

export const isEncrypted = (b: Uint8Array) => MAGIC.every((c, i) => b[i] === c);

export async function decryptFile(b: Uint8Array, password: string) {
  if (!isEncrypted(b)) throw new Error('format');
  const salt = b.subarray(MAGIC.length, MAGIC.length + 16);
  const iv = b.subarray(MAGIC.length + 16, MAGIC.length + 28);
  let plain: Uint8Array;
  try {
    plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await key(password, salt.slice()), b.subarray(MAGIC.length + 28) as BufferSource));
  } catch {
    throw new Error('password');
  }
  const len = (plain[0] << 8) | plain[1];
  return { name: new TextDecoder().decode(plain.subarray(2, 2 + len)), data: plain.subarray(2 + len) };
}

/** PDF protégé par mot de passe qui contient le fichier en pièce jointe. */
export async function fileInPdf(data: Uint8Array, name: string, password: string, texts: { title: string; body: string[] }) {
  const { PDFDocument, StandardFonts, rgb } = await import('@cantoo/pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ok = new Set(font.getCharacterSet());
  const clean = (s: string) => Array.from(s).map((c) => (ok.has(c.codePointAt(0)!) ? c : c === '’' ? "'" : '?')).join('');
  const page = doc.addPage([595.28, 841.89]);
  let y = 760;
  page.drawText(clean(texts.title), { x: 60, y, size: 20, font: bold, color: rgb(0.16, 0.15, 0.14) });
  y -= 40;
  page.drawText(clean(name), { x: 60, y, size: 13, font: bold, color: rgb(0.21, 0.33, 0.96) });
  y -= 30;
  for (const line of texts.body) {
    page.drawText(clean(line), { x: 60, y, size: 11, font, color: rgb(0.3, 0.29, 0.26) });
    y -= 18;
  }
  await doc.attach(data, name, { description: name, creationDate: new Date(), modificationDate: new Date() });
  doc.setTitle(name);
  doc.encrypt({ userPassword: password, ownerPassword: password, algorithm: 'AES-256', permissions: { printing: 'highResolution', copying: true, modifying: false } });
  return doc.save();
}
