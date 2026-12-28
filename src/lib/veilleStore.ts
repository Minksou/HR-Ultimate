/**
 * Actualités RH : les articles gardés sur l'ordinateur (IndexedDB), et leur mise à jour.
 * Dans la version navigateur (essai), on montre les articles d'exemple.
 */
import { useEffect, useState } from 'react';
import { discoverFeed, fetchArticle, fetchText, parseFeed } from './feeds';
import { isDesktopApp } from './files';
import { ALL_ITEMS, BUILTIN_SOURCES, loadCustomSources, loadRemoved, saveCustomSources, type Item, type Source } from './veille';

const DB = 'hr-veille';
const STORE = 'items';
const K_LAST = 'hr-veille-last';
const K_STATUS = 'hr-veille-status';

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function allItems(): Promise<Item[]> {
  const d = await db();
  return new Promise((res, rej) => {
    const q = d.transaction(STORE).objectStore(STORE).getAll();
    q.onsuccess = () => res(q.result as Item[]);
    q.onerror = () => rej(q.error);
  });
}
async function putItems(list: Item[]) {
  const d = await db();
  await new Promise<void>((res, rej) => {
    const tx = d.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    for (const it of list) st.put(it);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export const isDemo = () => !isDesktopApp();

interface State { items: Item[]; loading: boolean; refreshing: boolean; done: number; total: number; last: string | null; errors: Record<string, string> }
let state: State = {
  items: isDemo() ? ALL_ITEMS : [],
  loading: !isDemo(),
  refreshing: false, done: 0, total: 0,
  last: localStorage.getItem(K_LAST),
  errors: (() => { try { return JSON.parse(localStorage.getItem(K_STATUS) ?? '{}'); } catch { return {}; } })(),
};
const emit = (patch: Partial<State>) => { state = { ...state, ...patch }; window.dispatchEvent(new Event('veille-items')); };
const sortItems = (l: Item[]) => [...l].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

let started = false;
function start() {
  if (started || isDemo()) return;
  started = true;
  allItems().then((l) => {
    emit({ items: sortItems(l), loading: false });
    const last = state.last ? Date.parse(state.last) : 0;
    if (Date.now() - last > 3 * 3600_000) void refreshAll();
  }, () => emit({ loading: false }));
  // Toutes les 3 heures tant que le logiciel est ouvert
  window.setInterval(() => void refreshAll(), 3 * 3600_000);
}

export function activeSources(): Source[] {
  const removed = loadRemoved();
  return [...BUILTIN_SOURCES.filter((s) => !removed.includes(s.id)), ...loadCustomSources()];
}

/** Va chercher les nouveaux articles de toutes les sources (4 à la fois). */
export async function refreshAll() {
  if (isDemo() || state.refreshing) return;
  const sources = activeSources();
  emit({ refreshing: true, done: 0, total: sources.length });
  const errors: Record<string, string> = {};
  const fresh: Item[] = [];
  let i = 0, done = 0;
  const custom = loadCustomSources();
  let customChanged = false;
  const work = async () => {
    while (i < sources.length) {
      const s = sources[i++];
      try {
        let feed = s.feed;
        if (!feed) {
          feed = (await discoverFeed(s)) ?? undefined;
          const c = custom.find((x) => x.id === s.id);
          if (c && feed) { c.feed = feed; customChanged = true; }
        }
        if (!feed) throw new Error('pas de flux trouvé');
        const r = await fetchText(feed);
        if (r.status >= 400) throw new Error(`le site répond ${r.status}`);
        const items = parseFeed(r.body, { ...s, feed });
        if (!items.length) throw new Error('aucun article lu');
        fresh.push(...items);
      } catch (e) {
        errors[s.id] = e instanceof Error ? e.message : String(e);
      }
      emit({ done: ++done });
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  if (customChanged) saveCustomSources(custom);
  // On garde le texte complet déjà lu, et l'historique entier
  const known = new Map(state.items.map((it) => [it.id, it]));
  const merged = fresh.map((it) => { const old = known.get(it.id); return old ? { ...it, body: old.body.length > it.body.length ? old.body : it.body, partial: old.partial && it.partial } : it; });
  await putItems(merged).catch(() => {});
  for (const it of merged) known.set(it.id, it);
  const last = new Date().toISOString();
  localStorage.setItem(K_LAST, last);
  localStorage.setItem(K_STATUS, JSON.stringify(errors));
  emit({ items: sortItems([...known.values()]), refreshing: false, last, errors });
}

/** Lit le texte complet d'un article sur son site et le garde pour la prochaine fois. */
export async function loadFullArticle(it: Item): Promise<Item> {
  const body = await fetchArticle(it.url);
  if (body.length < 2) throw new Error('texte introuvable');
  const next: Item = { ...it, body, partial: false, summary: it.summary || body.find((p) => !p.startsWith('## '))?.slice(0, 280) || '' };
  await putItems([next]).catch(() => {});
  emit({ items: state.items.map((x) => (x.id === it.id ? next : x)) });
  return next;
}

export function useVeille() {
  const [s, set] = useState(state);
  useEffect(() => {
    start();
    const f = () => set(state);
    window.addEventListener('veille-items', f);
    f();
    return () => window.removeEventListener('veille-items', f);
  }, []);
  return s;
}

/** Date de référence : aujourd'hui (ou la date des exemples dans la version d'essai). */
export const refDate = () => (isDemo() ? ALL_ITEMS[0].date : new Date().toISOString().slice(0, 10));
