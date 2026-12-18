import { useEffect, useState } from 'react';

/**
 * Préférences gardées sur l'appareil : outils récents, favoris, thème.
 * Un petit événement prévient les autres composants d'un changement.
 */
function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage indisponible */
  }
  window.dispatchEvent(new CustomEvent('prefs', { detail: key }));
}

function usePref<T>(key: string, fallback: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => read(key, fallback));
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent).detail === key) setV(read(key, fallback));
    };
    window.addEventListener('prefs', on);
    return () => window.removeEventListener('prefs', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [v, (nv: T) => write(key, nv)];
}

export const useRecent = () => usePref<string[]>('recent', []);
export const useFavorites = () => usePref<string[]>('favorites', []);

export function pushRecent(path: string) {
  const list = read<string[]>('recent', []).filter((p) => p !== path);
  write('recent', [path, ...list].slice(0, 6));
}

export type Theme = 'light' | 'dark';
export function initialTheme(): Theme {
  const saved = read<Theme | null>('theme', null);
  if (saved) return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export const saveTheme = (t: Theme) => write('theme', t);

/** Fichiers déposés sur l'accueil, repris par la zone de dépôt de l'outil choisi. */
let pending: File[] = [];
export const setPendingFiles = (f: File[]) => { pending = f; };
export const takePendingFiles = () => {
  const f = pending;
  pending = [];
  return f;
};
