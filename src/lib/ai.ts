import { openWeb } from './files';
import { useEffect, useState } from 'react';

/**
 * Réglages de l'IA (MAQUETTE).
 * - IA incluse : petit modèle gratuit téléchargé une fois et exécuté sur le PC (version finale : llama.cpp côté Rust).
 * - Abonnement : bouton « Ouvrir dans Claude / ChatGPT » (texte préparé, noms remplacés, réponse recollée).
 * - Clé API : option avancée, cachée.
 */
export interface LocalModel { id: string; label: string; name: string; size: number; ram: number; speed: string; note: string }
export const LOCAL_MODELS: LocalModel[] = [
  { id: 'leger', label: 'Léger', name: 'Gemma 4 E2B (Google)', size: 1.6, ram: 8, speed: 'environ 40 s', note: 'Pour les PC avec 8 Go de mémoire. Moins fin.' },
  { id: 'conseille', label: 'Conseillé', name: 'Qwen 3.5 4B (Alibaba)', size: 2.7, ram: 16, speed: 'environ 1 min', note: 'Le meilleur équilibre. Testé sur l’entretien d’exemple : compte rendu fidèle en 1 minute.' },
  { id: 'precis', label: 'Précis', name: 'Mistral 7B (Mistral AI)', size: 4.4, ram: 32, speed: 'environ 2 à 3 min', note: 'Plus précis, plus lent. Pour les PC avec 32 Go.' },
];
export const SPEECH_MODELS = [
  { id: 'rapide', label: 'Rapide', name: 'Whisper small', size: 0.2, note: 'Environ 15 min pour un entretien de 45 min. Plus d’erreurs.' },
  { id: 'precise', label: 'Précise', name: 'Whisper large-v3-turbo', size: 0.6, note: 'Environ 35 min pour un entretien de 45 min sur un PC ordinaire, plus vite sur un PC récent. Très bon en français.' },
];

export interface AiSettings { local: string | null; speech: string; subscription: boolean; provider: 'claude' | 'chatgpt'; apiKey: string }
const KEY = 'hr-ia';
const DEFAULT: AiSettings = { local: null, speech: 'precise', subscription: true, provider: 'claude', apiKey: '' };

export function loadAi(): AiSettings { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULT; } }
export function saveAi(s: AiSettings) { localStorage.setItem(KEY, JSON.stringify(s)); window.dispatchEvent(new Event('ai-settings')); }

export function useAi(): [AiSettings, (s: AiSettings) => void] {
  const [s, set] = useState(loadAi);
  useEffect(() => { const f = () => set(loadAi()); window.addEventListener('ai-settings', f); return () => window.removeEventListener('ai-settings', f); }, []);
  return [s, saveAi];
}

/** Mémoire du PC (estimation du navigateur ; le logiciel installé lira la vraie valeur). */
export const deviceRam = () => ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 16);
export const recommended = (ram = deviceRam()) => (ram >= 32 ? 'conseille' : ram >= 16 ? 'conseille' : 'leger');

/** Ouvre Claude ou ChatGPT avec le texte préparé (aussi copié, au cas où il serait trop long pour le lien). */
export async function openInAssistant(provider: AiSettings['provider'], prompt: string) {
  try { await navigator.clipboard.writeText(prompt); } catch { /* ignoré */ }
  const q = encodeURIComponent(prompt.length > 6000 ? 'Je colle ci-dessous un texte préparé par HR Ultimate.' : prompt);
  await openWeb(provider === 'claude' ? `https://claude.ai/new?q=${q}` : `https://chatgpt.com/?q=${q}`);
}
