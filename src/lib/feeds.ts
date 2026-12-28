/**
 * Actualités RH : récupération réelle des articles (application de bureau).
 * - Le texte des pages est lu par l'application (commande Rust « fetch_public ») : pas de serveur.
 * - Flux RSS/Atom, flux des chaînes YouTube, ou recherche Google Actualités pour les sites sans flux.
 * - Tout est gardé sur l'ordinateur (IndexedDB) : c'est l'historique, consultable sur plusieurs années.
 */
import { isDesktopApp } from './files';
import { THEMES, type Item, type Source } from './veille';

interface Fetched { status: number; url: string; content_type: string; body: string }

export async function fetchText(url: string): Promise<Fetched> {
  if (!isDesktopApp()) throw new Error('web');
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<Fetched>('fetch_public', { url });
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Texte brut d'un morceau de HTML (sans balises, entités décodées). */
export function htmlToParagraphs(html: string): string[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('script,style,iframe,noscript,figure,img').forEach((n) => n.remove());
  const blocks = Array.from(doc.querySelectorAll('p,li,h2,h3,blockquote'));
  const out = (blocks.length ? blocks : [doc.body]).map((b) => {
    const t = (b.textContent ?? '').replace(/\s+/g, ' ').trim();
    return /^H[23]$/.test(b.tagName) && t ? `## ${t}` : t;
  }).filter((t) => t.length > 1);
  return out.length ? out : [(doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()].filter(Boolean);
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/** Thème d'un article : celui dont les mots-clés reviennent le plus, sinon le premier thème de la source. */
export function guessTheme(text: string, fallback: string) {
  const hay = fold(text);
  let best = fallback, score = 0;
  for (const t of THEMES) {
    const n = (t.keywords ?? '').split(',').map((k) => fold(k.trim())).filter(Boolean).reduce((acc, k) => acc + (hay.includes(k) ? 1 : 0), 0);
    if (n > score) { score = n; best = t.id; }
  }
  return { theme: best, relevant: score > 0 };
}

const child = (el: Element, names: string[]) => Array.from(el.children).find((c) => names.includes(c.localName));
const txt = (el: Element | undefined) => (el?.textContent ?? '').trim();

/** Pages sans intérêt que remontent parfois les recherches (offres d'emploi, pages techniques…). */
const JUNK = /\b[HF]\s*\/\s*[HF]\b|^-|maintenance informatique|déclaration d.accessibilité|mentions légales|laboratoires par région|telegram|^atelier\b|permanence|portes ouvertes|plan du site|politique de confidentialité/i;

/** Lit un flux RSS ou Atom (y compris YouTube et Google Actualités). */
export function parseFeed(xml: string, source: Source): Item[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return [];
  const entries = Array.from(doc.getElementsByTagName('item')).concat(Array.from(doc.getElementsByTagName('entry')));
  const google = /news\.google\./.test(source.feed ?? '');
  const items: Item[] = [];
  const seen = new Set<string>();
  for (const e of entries.slice(0, 60)) {
    let title = txt(child(e, ['title'])).replace(/\s+/g, ' ');
    const linkEl = child(e, ['link']);
    const url = linkEl?.getAttribute('href') || txt(linkEl) || txt(child(e, ['guid', 'id']));
    if (!title || !/^https?:/.test(url)) continue;
    const when = txt(child(e, ['pubDate', 'published', 'updated', 'date']));
    const d = when ? new Date(when) : new Date();
    const date = Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
    const rich = txt(child(e, ['encoded'])) || txt(child(e, ['content']));
    const group = child(e, ['group']);
    const descRaw = txt(child(e, ['description', 'summary'])) || txt(group && child(group, ['description']));
    let paras = htmlToParagraphs(rich || descRaw);
    if (google) {
      // Titre « Article - Site » ; la description ne contient que le lien : on la laisse de côté
      const cut = title.lastIndexOf(' - ');
      if (cut > 0 && title.length - cut < 45) title = title.slice(0, cut).trim();
      paras = [];
    }
    const summary = (paras.find((p) => !p.startsWith('## ')) ?? '').slice(0, 280);
    const { theme, relevant } = guessTheme(`${title} ${summary}`, source.themes[0] ?? 'droit');
    if (source.filter && !relevant) continue;
    if (JUNK.test(title) || title.length < 15 || seen.has(title)) continue;
    seen.add(title);
    const video = source.kind === 'youtube' ? { minutes: 0 } : undefined;
    items.push({ id: hash(url), sourceId: source.id, title, date, theme, summary, body: paras, url, ...(video ? { video } : {}), ...(source.paywall ? { truncated: true } : {}), ...(rich ? {} : { partial: true }) } as Item);
  }
  return items;
}

/** Trouve le flux d'un site ou d'une chaîne YouTube ajoutés par l'utilisateur. */
export async function discoverFeed(source: Source): Promise<string | null> {
  const page = await fetchText(source.url);
  if (source.kind === 'youtube') {
    const m = page.body.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/);
    return m ? `https://www.youtube.com/feeds/videos.xml?channel_id=${m[1]}` : null;
  }
  if (/<(rss|feed)[\s>]/i.test(page.body.slice(0, 500))) return page.url;
  const doc = new DOMParser().parseFromString(page.body, 'text/html');
  const link = doc.querySelector('link[rel="alternate"][type="application/rss+xml"], link[rel="alternate"][type="application/atom+xml"]');
  const href = link?.getAttribute('href');
  if (href) return new URL(href, page.url).href;
  const base = new URL(page.url).origin;
  for (const path of ['/feed/', '/rss.xml', '/feed.xml', '/rss', '/atom.xml']) {
    try {
      const r = await fetchText(base + path);
      if (r.status === 200 && /<(rss|feed)[\s>]/i.test(r.body.slice(0, 1000))) return r.url;
    } catch { /* on essaie la suivante */ }
  }
  // Dernier recours : les articles du site trouvés par Google Actualités
  return `https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q=${encodeURIComponent(`site:${new URL(page.url).hostname.replace(/^www\./, '')} when:30d`)}`;
}

/** Texte complet d'un article, extrait de sa page (la partie la plus riche en paragraphes). */
export async function fetchArticle(url: string): Promise<string[]> {
  const page = await fetchText(url);
  const doc = new DOMParser().parseFromString(page.body, 'text/html');
  doc.querySelectorAll('script,style,nav,header,footer,aside,form,noscript,iframe,figure,.share,.social,.comments,.related').forEach((n) => n.remove());
  const candidates = Array.from(doc.querySelectorAll('article, main, [role="main"], .article, .content, .post, .entry-content, section, div'));
  let best: Element = doc.body, bestScore = 0;
  for (const c of candidates) {
    const ps = Array.from(c.querySelectorAll(':scope > p, :scope > * > p'));
    const score = ps.reduce((a, p) => a + Math.min((p.textContent ?? '').trim().length, 600), 0);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  const paras = Array.from(best.querySelectorAll('p, h2, h3, li'))
    .map((b) => { const t = (b.textContent ?? '').replace(/\s+/g, ' ').trim(); return /^H[23]$/.test(b.tagName) ? `## ${t}` : t; })
    .filter((t) => t.length > 40 || t.startsWith('## '));
  return paras.slice(0, 120);
}
