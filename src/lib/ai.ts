import { tr } from './i18n';
import { isDesktopApp, openWeb } from './files';
import { useEffect, useState } from 'react';
import { loadPc, type ModelId } from './speed';

/**
 * Réglages et appels de l'IA.
 * - IA incluse : petit modèle gratuit téléchargé une fois et exécuté sur le PC (moteur llama.cpp, côté Rust).
 * - Transcription incluse : whisper.cpp sur le PC.
 * - Compte Claude / ChatGPT : bouton « Ouvrir dans… » (texte préparé sans les noms, réponse recollée).
 */
export interface LocalModel { id: string; label: string; name: string; size: number; note: string }
export const LOCAL_MODELS: LocalModel[] = [
  { id: 'leger', label: 'Léger', name: 'Qwen 3.5 2B', size: 1.3, note: 'Pour les PC modestes (8 Go de mémoire). Plus rapide, un peu moins fin.' },
  { id: 'conseille', label: 'Équilibré', name: 'Qwen 3.5 4B', size: 2.7, note: 'Le meilleur équilibre entre vitesse et qualité. Tient dans une carte graphique de 4 Go.' },
  { id: 'precis', label: 'Précis', name: 'Qwen 3.5 9B', size: 5.7, note: 'Rédige mieux, mais demande une carte graphique de 8 Go, ou 16 Go de mémoire et de la patience.' },
];
export const SPEECH_MODELS = [
  { id: 'rapide', label: 'Rapide', name: 'Whisper small', size: 0.2, note: 'Environ 3 fois plus rapide, mais plus d’erreurs.' },
  { id: 'precise', label: 'Précise', name: 'Whisper large-v3-turbo', size: 0.6, note: 'Très bon en français. Environ la durée de l’enregistrement sur un PC ordinaire, plus vite sur un PC récent.' },
];

export interface AiSettings { local: string | null; speech: string; subscription: boolean; provider: 'claude' | 'chatgpt'; target: 'app' | 'site'; apiKey: string }
const KEY = 'hr-ia';
const DEFAULT: AiSettings = { local: null, speech: 'precise', subscription: true, provider: 'claude', target: 'site', apiKey: '' };

export function loadAi(): AiSettings { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULT; } }
export function saveAi(s: AiSettings) { localStorage.setItem(KEY, JSON.stringify(s)); window.dispatchEvent(new Event('ai-settings')); }

export function useAi(): [AiSettings, (s: AiSettings) => void] {
  const [s, set] = useState(loadAi);
  useEffect(() => { const f = () => set(loadAi()); window.addEventListener('ai-settings', f); return () => window.removeEventListener('ai-settings', f); }, []);
  return [s, saveAi];
}

/** Modèle conseillé d'après le test du PC (l'équilibré tant que le test n'est pas fait). */
export const recommended = (): ModelId => loadPc()?.reco ?? 'conseille';

/* ───────────── IA incluse (application de bureau) ───────────── */

export interface AiStatus { llm: string | null; speech: string | null; llm_engine: boolean; speech_engine: boolean; running: boolean; folder: string; tuning: Tuning | null }
/** Vitesses mesurées avec le modèle installé (tokens par seconde) ; device « none » = processeur. */
export interface Tuning { model: string; device: string; gpu: string | null; read: number; write: number }
export const reportSeconds = (t: Tuning) => Math.round(2500 / t.read + 700 / t.write);
export interface AiProgress { task: string; step: string; done: number; total: number }

const core = () => import('@tauri-apps/api/core');
const events = () => import('@tauri-apps/api/event');

export async function aiStatus(): Promise<AiStatus | null> {
  if (!isDesktopApp()) return null;
  return (await core()).invoke<AiStatus>('ai_status');
}

/** État de l'IA incluse, mis à jour après chaque installation ou suppression. */
export function useAiStatus(): AiStatus | null {
  const [st, set] = useState<AiStatus | null>(null);
  useEffect(() => {
    const f = () => { aiStatus().then(set, () => set(null)); };
    f();
    window.addEventListener('ai-status', f);
    return () => window.removeEventListener('ai-status', f);
  }, []);
  return st;
}
const refreshStatus = () => window.dispatchEvent(new Event('ai-status'));

/** Suit la progression (téléchargement, démarrage, transcription). Renvoie de quoi arrêter l'écoute. */
export async function onAiProgress(cb: (p: AiProgress) => void): Promise<() => void> {
  if (!isDesktopApp()) return () => {};
  return (await events()).listen<AiProgress>('ai-progress', (e) => cb(e.payload));
}

// Une seule installation à la fois, partagée entre les écrans
let installing: { id: string; p: AiProgress | null; err: string | null } | null = null;
const emitInstall = () => window.dispatchEvent(new Event('ai-install'));
export function useInstall() {
  const [s, set] = useState(installing);
  useEffect(() => { const f = () => set(installing ? { ...installing } : null); window.addEventListener('ai-install', f); return () => window.removeEventListener('ai-install', f); }, []);
  return s;
}
export async function aiInstall(id: string) {
  if (installing && !installing.err) return;
  installing = { id, p: null, err: null }; emitInstall();
  const stop = await onAiProgress((p) => { if (installing) { installing.p = p; emitInstall(); } });
  try {
    await (await core()).invoke('ai_install', { id });
    if (LOCAL_MODELS.some((m) => m.id === id)) {
      // Essai réel : carte graphique, puis processeur ; le plus rapide est gardé
      installing = { id, p: { task: 'tune', step: '', done: 0, total: 2 }, err: null }; emitInstall();
      await (await core()).invoke('ai_tune');
    }
    installing = null;
  } catch (e) {
    installing = { id, p: null, err: String(e) };
  } finally {
    stop(); emitInstall(); refreshStatus();
  }
}
/** Refait les mesures avec le modèle déjà installé. */
export const aiRetune = (id: string) => aiInstall(id);
export const clearInstallError = () => { installing = null; emitInstall(); };
export async function aiCancel() { if (isDesktopApp()) await (await core()).invoke('ai_cancel'); }
export async function aiRemove(role: 'llm' | 'speech') { await (await core()).invoke('ai_remove', { role }); refreshStatus(); }

let genCount = 0;
/** Fait écrire l'IA incluse ; onToken reçoit le texte au fil de l'eau. */
export async function aiGenerate(system: string, prompt: string, onToken?: (all: string) => void, maxTokens = 1500): Promise<string> {
  const id = `g${++genCount}`;
  let all = '';
  const un = await (await events()).listen<{ id: string; text: string }>('ai-token', (e) => { if (e.payload.id === id) { all += e.payload.text; onToken?.(all.replace(/^[\s\S]*<\/think>/, '')); } });
  try {
    return await (await core()).invoke<string>('ai_generate', { id, system, prompt, maxTokens });
  } finally { un(); }
}

/** Prépare l'audio pour la transcription : WAV 16 kHz mono (lu par le navigateur, sur le PC). */
export async function toWav16k(file: Blob): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  const ctx = new AudioContext();
  const audio = await ctx.decodeAudioData(buf.slice(0));
  void ctx.close();
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * rate)), rate);
  const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const out = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(out.buffer);
  const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return out;
}

/** Transcrit un enregistrement sur le PC. Renvoie les passages avec leur heure (en secondes). */
export async function aiTranscribe(file: Blob, lang = 'fr'): Promise<{ t: number; text: string }[]> {
  const wav = await toWav16k(file);
  return (await core()).invoke<{ t: number; text: string }[]>('ai_transcribe', wav, { headers: { lang } });
}

/** Petit message en bas de l'écran. */
function toast(text: string) {
  document.querySelector('.ai-toast')?.remove();
  const d = document.createElement('div');
  d.className = 'ai-toast'; d.setAttribute('role', 'status'); d.textContent = text;
  document.body.append(d);
  window.setTimeout(() => d.remove(), 9000);
}

export const assistantInstalled = async (provider: AiSettings['provider']): Promise<boolean> =>
  isDesktopApp() ? (await core()).invoke<boolean>('assistant_installed', { provider }).catch(() => false) : false;

/**
 * Ouvre Claude ou ChatGPT (application installée ou site web, selon le réglage) avec le texte préparé.
 * Le texte est aussi copié : trop long pour un lien, il se colle avec Ctrl+V.
 */
export async function openInAssistant({ provider, target }: Pick<AiSettings, 'provider' | 'target'>, prompt: string) {
  const who = provider === 'claude' ? 'Claude' : 'ChatGPT';
  const intro = 'Voici un texte préparé par HR Ultimate :\n';
  let copied = true;
  try { await navigator.clipboard.writeText(prompt); } catch { copied = false; }
  const paste = copied ? tr(`Le texte est long : dans ${who}, collez-le avec Ctrl+V, puis envoyez.`, `In ${who}, paste with Ctrl+V, then send.`)
    : tr('Le texte n’a pas pu être copié : utilisez « Copier la demande ».', 'Copy failed.');
  let missing = '';
  if (target === 'app' && isDesktopApp()) {
    const long = encodeURIComponent(prompt).length > 1900;
    const ok = await (await core()).invoke<boolean>('open_assistant', { provider, text: long ? intro : prompt }).catch(() => false);
    if (ok) { if (long) toast(paste); return; }
    missing = tr(`Application ${who} non trouvée sur ce PC : le site web s’ouvre à la place. `, `${who} app not found: opening the website. `);
  }
  const long = prompt.length > 6000;
  const q = encodeURIComponent(long ? intro : prompt);
  await openWeb(provider === 'claude' ? `https://claude.ai/new?q=${q}` : `https://chatgpt.com/?q=${q}`);
  if (missing || long) toast(missing + (long ? paste : ''));
}
