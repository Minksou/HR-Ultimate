/**
 * Petit test de vitesse du PC (≈ 1 à 2 s) pour conseiller, ou non, l'IA incluse.
 * Étalonné sur la machine du vrai essai (4 cœurs, 16 Go) : compte rendu en 67 s, Whisper turbo ≈ 0,8 × la durée.
 * Dans le logiciel installé, le test lancera aussi quelques mots avec le vrai modèle.
 */
export interface SpeedResult { score: number; cores: number; ram: number; verdict: 'rapide' | 'correct' | 'lent'; reportSec: number; transcribeMin45: number }

function bench() {
  const n = 256;
  const a = new Float32Array(n * n), b = new Float32Array(n * n), c = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { a[i] = Math.random(); b[i] = Math.random(); }
  const t = performance.now();
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const v = a[i * n + k]; for (let j = 0; j < n; j++) c[i * n + j] += v * b[k * n + j]; }
  return performance.now() - t;
}

export async function speedTest(): Promise<SpeedResult> {
  await new Promise((r) => setTimeout(r, 50));
  const runs = [bench(), bench(), bench()].sort((x, y) => x - y);
  const single = 75 / runs[1];
  const cores = navigator.hardwareConcurrency || 4;
  const ram = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const score = single * Math.pow(Math.min(cores, 16) / 4, 0.7);
  const verdict = ram < 8 || score < 0.7 ? 'lent' : score < 1.5 ? 'correct' : 'rapide';
  return { score, cores, ram, verdict, reportSec: Math.round(67 / score), transcribeMin45: Math.round(37 / score) };
}

export const fmtSec = (s: number) => (s < 90 ? `environ ${Math.max(10, Math.round(s / 10) * 10)} secondes` : `environ ${Math.round(s / 60)} minutes`);
