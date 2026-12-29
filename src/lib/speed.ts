import { isDesktopApp } from './files';

/**
 * Test du PC : lit la vraie mémoire et la vraie carte graphique (application de bureau),
 * mesure la vitesse du processeur (≈ 1 s), puis conseille le modèle d'IA le mieux adapté.
 * Étalonné sur une machine de 4 cœurs, 16 Go : compte rendu en 67 s, Whisper turbo ≈ 0,8 × la durée.
 * Ce n'est qu'une prévision : la vraie vitesse est mesurée avec le modèle, après l'installation (ai_tune).
 */
export type ModelId = 'leger' | 'conseille' | 'precis';
export interface Gpu { id: string; name: string; memory: number; dedicated: boolean }
export interface PcResult {
  score: number; cores: number;
  /** Mémoire vive en Mio (0 si inconnue) */
  ram: number;
  gpu: Gpu | null;
  reco: ModelId;
  verdict: 'rapide' | 'correct' | 'lent';
  reportSec: number; transcribeMin45: number;
}

/** Une carte de 4 Go annonce un peu moins (environ 3 900 Mio) ; un PC de 16 Go aussi (environ 15 800). */
const GPU_4B = 3500, GPU_9B = 7500, RAM_MIN = 7000, RAM_4B = 11000, RAM_9B = 14500;

export function pickModel(ram: number, gpu: number, score: number): ModelId {
  const known = ram > 0;
  if (gpu >= GPU_9B && (!known || ram >= RAM_MIN)) return 'precis';
  if (gpu >= GPU_4B && (!known || ram >= RAM_MIN)) return 'conseille';
  return (known && ram < RAM_4B) || score < 0.7 ? 'leger' : 'conseille';
}

/** Ce modèle tient-il en mémoire sur ce PC ? (sinon il ferait ramer tout l'ordinateur) */
export function fits(id: string, pc: PcResult | null): boolean {
  if (!pc || !pc.ram) return true;
  const gpu = pc.gpu?.memory ?? 0;
  if (id === 'precis') return pc.ram >= RAM_9B || (gpu >= GPU_9B && pc.ram >= RAM_MIN);
  if (id === 'conseille') return pc.ram >= RAM_MIN;
  return true;
}

const KEY = 'hr-pc';
export function loadPc(): PcResult | null { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } }

function bench() {
  const n = 256;
  const a = new Float32Array(n * n), b = new Float32Array(n * n), c = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { a[i] = Math.random(); b[i] = Math.random(); }
  const t = performance.now();
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const v = a[i * n + k]; for (let j = 0; j < n; j++) c[i * n + j] += v * b[k * n + j]; }
  return performance.now() - t;
}

export async function testPc(): Promise<PcResult> {
  let hw: { ram: number; threads: number; gpus: Gpu[] } | null = null;
  if (isDesktopApp()) {
    const { invoke } = await import('@tauri-apps/api/core');
    hw = await invoke('ai_hardware');
  }
  await new Promise((r) => setTimeout(r, 50));
  const runs = [bench(), bench(), bench()].sort((x, y) => x - y);
  const cores = hw?.threads ?? (navigator.hardwareConcurrency || 4);
  const score = (75 / runs[1]) * Math.pow(Math.min(cores, 16) / 4, 0.7);
  const ram = hw?.ram ?? 0;
  const gpu = (hw?.gpus ?? []).filter((g) => g.dedicated && g.memory >= GPU_4B).sort((a, b) => b.memory - a.memory)[0] ?? null;
  const reco = pickModel(ram, gpu?.memory ?? 0, score);
  const verdict = gpu && ram >= RAM_MIN ? 'rapide' : (ram && ram < RAM_MIN) || score < 0.7 ? 'lent' : score < 1.5 ? 'correct' : 'rapide';
  const res: PcResult = { score, cores, ram, gpu, reco, verdict, reportSec: Math.round((reco === 'leger' ? 33 : 67) / score), transcribeMin45: Math.round(37 / score) };
  localStorage.setItem(KEY, JSON.stringify(res));
  window.dispatchEvent(new Event('ai-status'));
  return res;
}

export const go = (mib: number) => `${Math.round(mib / 1024)} Go`;
export const fmtSec = (s: number) => (s < 90 ? `environ ${Math.max(10, Math.round(s / 10) * 10)} secondes` : `environ ${Math.round(s / 60)} minutes`);
