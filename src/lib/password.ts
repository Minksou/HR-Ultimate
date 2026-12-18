/** Mots de passe aléatoires (générateur cryptographique du navigateur). */
const SETS = {
  lower: 'abcdefghjkmnpqrstuvwxyz',
  upper: 'ABCDEFGHJKMNPQRSTUVWXYZ',
  digits: '23456789',
  symbols: '!#$%&*+-=?@_',
};

function pick(chars: string) {
  // Tirage sans biais : on rejette les valeurs qui fausseraient la répartition
  const max = 256 - (256 % chars.length);
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= max);
  return chars[b[0] % chars.length];
}

export function generatePassword(length = 14, symbols = true) {
  const groups = [SETS.lower, SETS.upper, SETS.digits, ...(symbols ? [SETS.symbols] : [])];
  const all = groups.join('');
  const out = groups.map(pick);
  while (out.length < length) out.push(pick(all));
  // Mélange (Fisher-Yates) pour ne pas commencer toujours par une minuscule
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join('');
}
