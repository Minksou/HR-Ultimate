import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '../lib/i18n';
import { isDemo, loadFullArticle, refDate, refreshAll, useVeille } from '../lib/veilleStore';
import { discoverFeed, fetchText, parseFeed } from '../lib/feeds';
import { aiGenerate, openInAssistant, useAi, useAiStatus } from '../lib/ai';
import { AI_SYSTEM, AiText } from '../components/AiAction';
import {
  BUILTIN_SOURCES, DEMO_ITEMS, importantItems, loadRemoved, periodBounds, saveRemoved, topSubjects, KIND_LABEL, activeThemes, addCustomTheme, inTheme, loadCustomThemes, loadRemovedThemes, saveCustomThemes, saveRemovedThemes, themeDef, type ThemeDef, guessSource, hostOf, linkedinSearch, loadCustomSources, loadFavs, loadHidden, loadRead, loadTopics, matches,
  quickSummary, saveCustomSources, saveFavs, saveHidden, saveRead, saveTopics, sourceStats, type Item, type Source, type SourceKind, type Theme,
} from '../lib/veille';

type Tab = 'une' | 'recap' | 'historique' | 'sujets' | 'favoris' | 'sources';

function useLocal<T>(load: () => T) {
  const [v, setV] = useState(load);
  useEffect(() => {
    const on = () => setV(load());
    window.addEventListener('veille-data', on);
    return () => window.removeEventListener('veille-data', on);
  }, [load]);
  return v;
}

const dateFr = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const themeOf = (id: Theme) => themeDef(id);
const KINDS: SourceKind[] = ['officiel', 'presse', 'blog', 'youtube'];
const ico = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
function KindIcon({ kind, size = 16 }: { kind: SourceKind; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...ico}>
      {kind === 'officiel' && <><path d="M3 10h18L12 4z" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" /></>}
      {kind === 'presse' && <><rect x="3" y="5" width="15" height="14" rx="2" /><path d="M18 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7M7 16h4" /></>}
      {kind === 'blog' && <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>}
      {kind === 'youtube' && <><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10 9.5v5l4.5-2.5z" fill="currentColor" /></>}
    </svg>
  );
}
const KIND_ICON: Record<SourceKind, React.ReactNode> = { officiel: <KindIcon kind="officiel" />, presse: <KindIcon kind="presse" />, blog: <KindIcon kind="blog" />, youtube: <KindIcon kind="youtube" /> };
function Star({ on, size = 18 }: { on: boolean; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...ico} fill={on ? 'currentColor' : 'none'}><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>;
}
function TrashIcon({ size = 15 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...ico}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
}
function ExternalIcon({ size = 15 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...ico}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>;
}
function Play({ size = 22 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>;
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`vl-switch${on ? ' on' : ''}`} onClick={onChange}>
      <span />
    </button>
  );
}

/* ───────────── Barre de thèmes (modifiable) ───────────── */

function useThemes() {
  useLocal(loadCustomThemes);
  useLocal(loadRemovedThemes);
  return activeThemes();
}

function GearIcon({ size = 16 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...ico}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>;
}

function ThemeSettings({ onClose, current, onChange }: { onClose: () => void; current: Theme | 'tous'; onChange: (t: Theme | 'tous') => void }) {
  const themes = useThemes();
  const removed = useLocal(loadRemovedThemes);
  const [name, setName] = useState('');
  const [kw, setKw] = useState('');
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  const add = () => { if (!name.trim()) return; addCustomTheme(name.trim(), kw.trim()); setName(''); setKw(''); };
  const del = (t: ThemeDef) => {
    if (t.custom) saveCustomThemes(loadCustomThemes().filter((x) => x.id !== t.id));
    else saveRemovedThemes([...removed, t.id]);
    if (current === t.id) onChange('tous');
  };
  return (
    <div className="palette-back" onMouseDown={onClose}>
      <div className="vl-modal" role="dialog" aria-label={tr('Thèmes', 'Themes')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="vl-modal-head"><strong>{tr('Thèmes', 'Themes')}</strong><button type="button" className="btn btn-icon" aria-label={tr('Fermer', 'Close')} onClick={onClose}>×</button></div>
        <ul className="vl-modal-list">
          {themes.map((t) => (
            <li key={t.id}>
              <i style={{ background: t.color }} />
              <span className="grow">{t.label}{t.custom && <span className="muted small"> · {t.keywords}</span>}</span>
              <span className="muted small">{t.custom ? tr('Perso', 'Custom') : tr('De base', 'Built-in')}</span>
              <button type="button" className="vl-chip-x" aria-label={tr('Supprimer ce thème', 'Delete theme')} onClick={() => del(t)}>×</button>
            </li>
          ))}
        </ul>
        <div className="vl-modal-add">
          <span className="small strong">{tr('Nouveau thème', 'New theme')}</span>
          <input className="filter" value={name} placeholder={tr('Nom : ex. Travailleurs détachés', 'Name')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <input className="filter" value={kw} placeholder={tr('Mots-clés, séparés par des virgules : détachement, SIPSI', 'Keywords')} onChange={(e) => setKw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <span className="muted small">{tr('Les articles qui contiennent un de ces mots seront rangés dans ce thème, historique compris.', 'Matching articles go in this theme.')}</span>
          <div className="row">
            <button type="button" className="btn btn-primary btn-sm" disabled={!name.trim()} onClick={add}>{tr('Ajouter', 'Add')}</button>
            {removed.length > 0 && <button type="button" className="linklike small" onClick={() => saveRemovedThemes([])}>{tr(`Remettre les thèmes de base (${removed.length})`, 'Restore')}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function ThemeBar({ value, onChange }: { value: Theme | 'tous'; onChange: (t: Theme | 'tous') => void }) {
  const themes = useThemes();
  const [open, setOpen] = useState(false);
  return (
    <div className="vl-themebar">
      <div className="vl-themes">
        <button type="button" className={`chip-tool${value === 'tous' ? ' on' : ''}`} onClick={() => onChange('tous')}>{tr('Tous les thèmes', 'All')}</button>
        {themes.map((t) => (
          <button key={t.id} type="button" className={`chip-tool${value === t.id ? ' on' : ''}`} onClick={() => onChange(value === t.id ? 'tous' : t.id)}><i style={{ background: t.color }} />{t.label}</button>
        ))}
        <button type="button" className="vl-gear" title={tr('Gérer les thèmes', 'Manage themes')} aria-label={tr('Gérer les thèmes', 'Manage themes')} onClick={() => setOpen(true)}><GearIcon /></button>
      </div>
      {open && <ThemeSettings onClose={() => setOpen(false)} current={value} onChange={onChange} />}
    </div>
  );
}

/* ───────────── Lecteur d'article ───────────── */

function Reader({ it: start, source, fav, onFav, onClose, page }: { it: Item; source?: Source; fav: boolean; onFav: () => void; onClose: () => void; page?: boolean }) {
  const [it, setIt] = useState(start);
  useEffect(() => setIt(start), [start]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ai] = useAi();
  const brief = useMemo(() => quickSummary(it.body), [it]);
  const videoId = it.video ? new URL(it.url).searchParams.get('v') : null;
  const full = async () => {
    setLoading(true); setErr(null);
    try { setIt(await loadFullArticle(it)); } catch { setErr(tr('Ce site ne se laisse pas lire ici. Ouvrez l’article sur le site d’origine.', 'This site cannot be read here.')); }
    setLoading(false);
  };
  const st = useAiStatus();
  const [sum, setSum] = useState<string | null>(null);
  const [sumBusy, setSumBusy] = useState(false);
  useEffect(() => setSum(null), [start]);
  const sumPrompt = () => `Résume en français, en 5 points courts, cet article d'actualité RH pour un responsable RH, puis indique ce qu'il change concrètement pour l'entreprise.\n\nTitre : ${it.title}\nSource : ${it.url}\n\n${it.body.join('\n\n').slice(0, 12000)}`;
  const aiSummary = async () => {
    if (!st?.llm) { void openInAssistant(ai.provider, sumPrompt()); return; }
    setSumBusy(true); setSum('');
    try { setSum(await aiGenerate(AI_SYSTEM, sumPrompt(), (t) => setSum(t), 600)); } catch (e) { setSum(tr(`L’IA incluse n’a pas pu répondre : ${e}`, String(e))); }
    setSumBusy(false);
  };
  return (
    <article className={`vl-reader${page ? ' vl-reader-page' : ''}`}>
      {page && <button type="button" className="btn btn-ghost btn-sm vl-back" onClick={onClose}>{tr('← Retour aux articles', '← Back')}</button>}
      <div className="vl-reader-top">
        <span className="vl-acard-theme static"><i style={{ background: themeOf(it.theme).color }} />{themeOf(it.theme).label}</span>
        <span className="muted small">{source?.name} · {dateFr(it.date)}{it.video?.minutes ? ` · ${it.video.minutes} min` : ''}</span>
        <span className="grow" />
        <button type="button" className={`btn btn-icon${fav ? ' on' : ''}`} title={fav ? tr('Retirer des favoris', 'Unsave') : tr('Garder en favori', 'Save')} onClick={onFav}><Star on={fav} /></button>
        {!page && <button type="button" className="btn btn-icon" aria-label={tr('Fermer', 'Close')} onClick={onClose}>×</button>}
      </div>
      <h2>{it.title}</h2>
      <a className="vl-origin" href={it.url} target="_blank" rel="noreferrer"><ExternalIcon />{it.video ? tr('Voir la vidéo sur YouTube', 'Watch on YouTube') : tr('Lire l’article sur le site d’origine', 'Read on the original site')}<span className="muted">{hostOf(it.url)}</span></a>
      {it.video && (
        <a className="vl-player" href={it.url} target="_blank" rel="noreferrer" style={videoId ? { backgroundImage: `url(https://i.ytimg.com/vi/${videoId}/hqdefault.jpg)` } : undefined}>
          <span className="vl-play"><Play /></span>
          <span className="small">{tr('Regarder la vidéo sur YouTube', 'Watch on YouTube')}</span>
        </a>
      )}
      {brief.length > 1 && (
        <div className="vl-brief">
          <div className="vl-brief-head">
            <strong>{tr('En bref', 'In short')}</strong>
            <span className="muted small">{tr('Phrases clés repérées par le logiciel, gratuit', 'Key sentences, free')}</span>
            <span className="grow" />
            {(st?.llm || ai.subscription) && it.body.length > 2 && <button type="button" className="btn btn-ghost btn-sm" disabled={sumBusy} title={st?.llm ? tr('Avec l’IA incluse, sur votre PC', 'Built-in AI') : tr('Copie l’article et ouvre votre assistant : collez avec Ctrl+V', 'Copies the article and opens your assistant')} onClick={() => void aiSummary()}>{sumBusy ? tr('L’IA résume…', 'Summarising…') : st?.llm ? tr('Résumer avec l’IA', 'AI summary') : tr(`Résumer avec ${ai.provider === 'chatgpt' ? 'ChatGPT' : 'Claude'}`, 'Summarise with AI')}</button>}
          </div>
          {sum !== null ? <div className="vl-aisum">{sum ? <AiText text={sum} /> : <p className="small muted">{tr('Démarrage de l’IA sur votre PC…', 'Starting…')}</p>}</div> : <ul>{brief.map((s, i) => <li key={i}>{s}</li>)}</ul>}
        </div>
      )}
      <div className="vl-body">
        {it.body.map((p, i) => (p.startsWith('## ') ? <h3 key={i}>{p.slice(3)}</h3> : <p key={i}>{p}</p>))}
      </div>
      {it.truncated && (
        <div className="vl-paywall">
          <strong>{tr('Suite réservée aux abonnés', 'Subscribers only')}</strong>
          <span className="small">{tr(`La suite de cet article est réservée aux abonnés de ${source?.name ?? 'ce site'}.`, 'The rest is for subscribers.')}</span>
          <a className="btn btn-ghost" href={it.url} target="_blank" rel="noreferrer">{tr('Lire la suite sur le site', 'Read on the site')}</a>
        </div>
      )}
      {it.partial && !it.video && (
        <div className="vl-paywall">
          <strong>{it.body.length ? tr('Ceci n’est que le début de l’article', 'This is only the beginning') : /news\.google\./.test(it.url) ? tr('Cet article se lit sur le site qui l’a publié', 'Read this article on its site') : tr('Le texte n’a pas encore été récupéré', 'Text not loaded yet')}</strong>
          {!isDemo() && !/news\.google\./.test(it.url) && <button type="button" className="btn btn-primary" disabled={loading} onClick={full}>{loading ? tr('Lecture…', 'Loading…') : tr('Afficher l’article complet ici', 'Load the full article')}</button>}
          <a className="btn btn-ghost" href={it.url} target="_blank" rel="noreferrer">{tr('Ouvrir sur le site d’origine', 'Open on the site')}</a>
          {err && <span className="small">{err}</span>}
        </div>
      )}
      {isDemo() && <p className="vl-demo muted small">{tr('Article d’exemple : dans le logiciel installé, ce sont les vrais articles de vos sources.', 'Sample article.')}</p>}
    </article>
  );
}

/* ───────────── Page « Mes sources » ───────────── */

function SourcesPage({ sources, custom, hidden, removed }: { sources: Source[]; custom: Source[]; hidden: string[]; removed: string[] }) {
  const allThemes = useThemes();
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const remove = (s: Source) => {
    if (s.builtin) saveRemoved([...removed, s.id]);
    else saveCustomSources(custom.filter((c) => c.id !== s.id));
    saveHidden(hidden.filter((h) => h !== s.id));
    setConfirmDel(null);
  };
  const [filter, setFilter] = useState<SourceKind | 'toutes' | 'actives' | 'inactives'>('toutes');
  const [find, setFind] = useState('');
  const [link, setLink] = useState('');
  const [preview, setPreview] = useState<{ kind: SourceKind; name: string; url: string; feed?: string } | null>(null);
  const [themes, setThemes] = useState<Theme[]>(['droit']);
  const [msg, setMsg] = useState<string | null>(null);

  const [found, setFound] = useState<Item[] | null>(null);
  const analyse = async () => {
    setMsg(null); setFound(null);
    if (/linkedin\.com/i.test(link)) { setPreview(null); setMsg(tr('LinkedIn ne peut pas être suivi automatiquement : utilisez le bouton LinkedIn depuis la recherche.', 'LinkedIn cannot be followed.')); return; }
    const g = guessSource(link);
    if (!g) { setPreview(null); setMsg(tr('Ce lien n’est pas reconnu. Collez l’adresse d’un site, d’un blog ou d’une chaîne YouTube.', 'Link not recognised.')); return; }
    if (sources.some((s) => s.url === g.url)) { setPreview(null); setMsg(tr('Cette source est déjà dans votre liste.', 'Already in your list.')); return; }
    setPreview(g);
    if (!isDemo()) {
      const tmp: Source = { id: 'tmp', name: g.name, kind: g.kind, url: g.url, themes: ['droit'] };
      try {
        const feed = await discoverFeed(tmp);
        const r = feed ? await fetchText(feed) : null;
        const list = r ? parseFeed(r.body, { ...tmp, feed: feed! }) : [];
        setFound(list.slice(0, 3));
        if (feed) setPreview({ ...g, feed });
      } catch { setFound([]); }
    }
  };
  const add = () => {
    if (!preview || !themes.length) return;
    saveCustomSources([...custom, { id: `perso-${Date.now()}`, name: preview.name, kind: preview.kind, url: preview.url, themes, ...(preview.feed ? { feed: preview.feed } : {}) }]);
    void refreshAll();
    setMsg(tr(`« ${preview.name} » est ajoutée et activée. Ses nouveautés arriveront dans le fil.`, 'Added.'));
    setPreview(null);
    setLink('');
  };
  const setSourceThemes = (s: Source, t: Theme) => {
    const next = s.themes.includes(t) ? s.themes.filter((x) => x !== t) : [...s.themes, t];
    if (next.length) saveCustomSources(custom.map((c) => (c.id === s.id ? { ...c, themes: next } : c)));
  };

  let list = sources;
  if (filter === 'actives') list = list.filter((s) => !hidden.includes(s.id));
  else if (filter === 'inactives') list = list.filter((s) => hidden.includes(s.id));
  else if (filter !== 'toutes') list = list.filter((s) => s.kind === filter);
  if (find.trim()) list = list.filter((s) => `${s.name} ${s.url}`.toLowerCase().includes(find.trim().toLowerCase()));
  const active = sources.filter((s) => !hidden.includes(s.id)).length;
  const { items, errors } = useVeille();
  const weekFrom = new Date(Date.parse(refDate()) - 7 * 86400_000).toISOString().slice(0, 10);
  const weekItems = items.filter((it) => !hidden.includes(it.sourceId) && it.date >= weekFrom).length;

  return (
    <div className="vl-srcpage">
      <div className="vl-stats">
        <div><b>{sources.length}</b><span>{tr('sources', 'sources')}</span></div>
        <div><b>{active}</b><span>{tr('activées', 'active')}</span></div>
        <div><b>{sources.length - active}</b><span>{tr('désactivées', 'off')}</span></div>
        <div><b>{weekItems}</b><span>{tr('nouveautés cette semaine', 'new this week')}</span></div>
      </div>

      <div className="vl-addbox">
        <div className="vl-addbox-head">
          <strong>{tr('Ajouter une source', 'Add a source')}</strong>
          <span className="muted small">{tr('Un site d’actualité, un blog ou une chaîne YouTube. Le logiciel trouve tout seul son fil de publications.', 'A news site, blog or YouTube channel.')}</span>
        </div>
        <div className="vl-addrow">
          <input className="filter grow" value={link} placeholder={tr('Collez un lien : https://www.youtube.com/@chaine-rh, https://blog-rh.fr…', 'Paste a link…')} onChange={(e) => { setLink(e.target.value); setPreview(null); setMsg(null); }} onKeyDown={(e) => e.key === 'Enter' && analyse()} />
          <button type="button" className="btn btn-primary" disabled={!link.trim()} onClick={analyse}>{tr('Analyser le lien', 'Check link')}</button>
        </div>
        {preview && (
          <div className="vl-preview">
            <div className="vl-preview-id">
              <span className={`vl-kind k-${preview.kind}`}>{KIND_ICON[preview.kind]} {KIND_LABEL[preview.kind]}</span>
              <label className="field">{tr('Nom affiché', 'Name')}<input value={preview.name} onChange={(e) => setPreview({ ...preview, name: e.target.value })} /></label>
              <span className="muted small">{hostOf(preview.url)}</span>
            </div>
            <div>
              <span className="small strong">{tr('Derniers contenus trouvés', 'Latest items found')}</span>
              {isDemo() ? <p className="muted small">{tr('Dans le logiciel installé, les derniers titres de la source s’affichent ici pour la vérifier.', 'Latest titles show here in the app.')}</p>
                : found === null ? <p className="muted small">{tr('Recherche du fil de publications…', 'Looking for the feed…')}</p>
                : found.length ? <ul className="vl-preview-list">{found.map((f) => <li key={f.id}>{f.title} <span className="muted small">· {dateFr(f.date)}</span></li>)}</ul>
                : <p className="muted small">{tr('Aucun fil de publications trouvé pour ce lien. Vous pouvez l’ajouter quand même : le logiciel réessaiera, ou essayez l’adresse de la page d’accueil du site.', 'No feed found.')}</p>}
            </div>
            <div>
              <span className="small strong">{tr('Thèmes de cette source', 'Themes')}</span>
              <div className="vl-chips">
                {allThemes.map((t) => <button key={t.id} type="button" className={`chip-tool${themes.includes(t.id) ? ' on' : ''}`} onClick={() => setThemes(themes.includes(t.id) ? themes.filter((x) => x !== t.id) : [...themes, t.id])}><i style={{ background: t.color }} />{t.label}</button>)}
              </div>
            </div>
            <div className="row">
              <button type="button" className="btn btn-primary" disabled={!themes.length} onClick={add}>{tr('Ajouter cette source', 'Add this source')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setPreview(null)}>{tr('Annuler', 'Cancel')}</button>
            </div>
          </div>
        )}
        {msg && <p className="small vl-msg">{msg}</p>}
      </div>

      <div className="vl-srcbar">
        <div className="vl-chips">
          {(['toutes', 'actives', 'inactives'] as const).map((f) => <button key={f} type="button" className={`chip-tool${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>{f === 'toutes' ? tr('Toutes', 'All') : f === 'actives' ? tr('Activées', 'Active') : tr('Désactivées', 'Off')}</button>)}
          <span className="vl-sep" />
          {KINDS.map((k) => <button key={k} type="button" className={`chip-tool${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{KIND_ICON[k]} {KIND_LABEL[k]}</button>)}
        </div>
        <span className="grow" />
        <div className="vl-srcbar-right">
        <input className="filter vl-find" value={find} placeholder={tr('Chercher une source…', 'Find a source…')} onChange={(e) => setFind(e.target.value)} />
        {removed.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveRemoved([])}>{tr(`Remettre les sources de base supprimées (${removed.length})`, 'Restore removed sources')}</button>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveHidden([])}>{tr('Tout activer', 'Enable all')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveHidden(sources.map((s) => s.id))}>{tr('Tout désactiver', 'Disable all')}</button>
        </div>
      </div>

      <div className="vl-srcgrid">
        {list.map((s) => {
          const on = !hidden.includes(s.id);
          const st = sourceStats(s.id, items);
          return (
            <div key={s.id} className={`vl-srccard${on ? '' : ' off'}`}>
              <div className="vl-srccard-top">
                <span className={`vl-avatar k-${s.kind}`}>{KIND_ICON[s.kind]}</span>
                <div className="grow">
                  <strong>{s.name}</strong>
                  <div className="muted small">{hostOf(s.url)} · {KIND_LABEL[s.kind]}</div>
                </div>
                <Switch on={on} label={tr('Activer la source', 'Toggle source')} onChange={() => saveHidden(on ? [...hidden, s.id] : hidden.filter((h) => h !== s.id))} />
              </div>
              <div className="vl-chips">
                {s.builtin
                  ? s.themes.map((t) => <span key={t} className="vl-theme"><i style={{ background: themeOf(t).color }} />{themeOf(t).label}</span>)
                  : allThemes.map((t) => <button key={t.id} type="button" className={`vl-theme btn-theme${s.themes.includes(t.id) ? ' on' : ''}`} onClick={() => setSourceThemes(s, t.id)}><i style={{ background: t.color }} />{t.label}</button>)}
              </div>
              <div className="vl-srccard-foot muted small">
                <span>{!on ? tr('Désactivée', 'Off') : errors[s.id] ? <span className="vl-warn" title={errors[s.id]}>{tr('Pas pu être lue', 'Could not be read')}</span> : <span className="vl-ok"><i className="vl-okdot" />{tr('À jour', 'Up to date')}</span>}</span>
                <span>{st.count} {st.count > 1 ? 'articles' : 'article'}{st.last ? ` · ${tr('dernier le', 'last')} ${dateFr(st.last)}` : ''}</span>
                {s.paywall && <span>{tr('En partie payant', 'Partly paywalled')}</span>}
                <span className="grow" />
                <span>{s.builtin ? tr('Fournie avec le logiciel', 'Built-in') : tr('Ajoutée par vous', 'Added by you')}</span>
                {confirmDel === s.id ? (
                  <span className="vl-confirm">{tr('Supprimer ?', 'Delete?')} <button type="button" className="btn btn-sm vl-danger" onClick={() => remove(s)}>{tr('Oui, supprimer', 'Yes')}</button> <button type="button" className="linklike" onClick={() => setConfirmDel(null)}>{tr('Annuler', 'Cancel')}</button></span>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm vl-del" onClick={() => setConfirmDel(s.id)}><TrashIcon />{tr('Supprimer', 'Delete')}</button>
                )}
              </div>
            </div>
          );
        })}
        {!list.length && <p className="muted">{tr('Aucune source ne correspond.', 'No source matches.')}</p>}
      </div>
    </div>
  );
}

/* ───────────── Filtre « Sources » (menu déroulant) ───────────── */

function SourcesMenu({ sources, hidden, readIds, onManage }: { sources: Source[]; hidden: string[]; readIds: string[]; onManage: () => void }) {
  const { items } = useVeille();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [open]);
  const active = sources.filter((s) => !hidden.includes(s.id)).length;
  return (
    <div className="vl-menu" ref={ref}>
      <button type="button" className={`btn btn-ghost vl-menu-btn${open ? ' on' : ''}`} onClick={() => setOpen(!open)}>
        {tr('Sources', 'Sources')} <span className="count">{active}/{sources.length}</span> <span className="vl-caret" />
      </button>
      {open && (
        <div className="vl-pop">
          {KINDS.map((k) => {
            const group = sources.filter((s) => s.kind === k);
            if (!group.length) return null;
            return (
              <div key={k} className="vl-pop-group">
                <div className="vl-side-label"><KindIcon kind={k} size={13} /> {KIND_LABEL[k]}</div>
                {group.map((s) => {
                  const on = !hidden.includes(s.id);
                  const n = items.filter((it) => it.sourceId === s.id && !readIds.includes(it.id)).length;
                  return (
                    <label key={s.id} className={`vl-pop-src${on ? '' : ' off'}`}>
                      <input type="checkbox" checked={on} onChange={() => saveHidden(on ? [...hidden, s.id] : hidden.filter((h) => h !== s.id))} />
                      <span className="grow">{s.name}</span>
                      {on && n > 0 && <span className="vl-dot">{n}</span>}
                    </label>
                  );
                })}
              </div>
            );
          })}
          <div className="vl-pop-foot">
            <button type="button" className="linklike small" onClick={() => saveHidden([])}>{tr('Tout cocher', 'Check all')}</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setOpen(false); onManage(); }}>{tr('Gérer mes sources', 'Manage sources')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────── Cartes ───────────── */

type CardProps = { it: Item; source?: Source; isNew: boolean; fav: boolean; onOpen: () => void };

function Meta({ it, source, isNew, fav }: { it: Item; source?: Source; isNew: boolean; fav: boolean }) {
  return (
    <div className="vl-meta small">
      {source && <span className="vl-meta-src"><KindIcon kind={source.kind} size={13} />{source.name}</span>}
      <span className="muted">{dateFr(it.date)}</span>
      {it.video && <span className="vl-meta-video"><Play size={11} />{it.video.minutes ? `${it.video.minutes} min` : 'Vidéo'}</span>}
      {isNew && <span className="vl-new">{tr('Nouveau', 'New')}</span>}
      {fav && <span className="vl-fav"><Star on size={13} /></span>}
    </div>
  );
}

function ArticleCard({ it, source, isNew, fav, onOpen }: CardProps) {
  const t = themeOf(it.theme);
  return (
    <button type="button" className={`vl-acard${isNew ? ' new' : ''}`} onClick={onOpen}>
      <Meta it={it} source={source} isNew={isNew} fav={fav} />
      <strong>{it.title}</strong>
      <span className="muted vl-sum">{it.summary}</span>
      <span className="vl-acard-theme"><i style={{ background: t.color }} />{t.label}</span>
    </button>
  );
}

/* ───────────── Récap semaine / mois ───────────── */

type ListProps = { items: Item[]; srcById: (id: string) => Source | undefined; onOpen: (it: Item) => void };

function Line({ it, src, onOpen, brief }: { it: Item; src?: Source; onOpen: () => void; brief?: boolean }) {
  const key = useMemo(() => (brief ? quickSummary(it.body, 1)[0] ?? it.summary : ''), [it, brief]);
  return (
    <li className="vl-line">
      <button type="button" className="vl-line-title" onClick={onOpen}>{it.title}</button>
      {brief && <p className="vl-line-key">{key}</p>}
      <div className="vl-line-meta small muted">
        {src && <span className="vl-meta-src"><KindIcon kind={src.kind} size={13} />{src.name}</span>}
        <span>{dateFr(it.date)}</span>
        {src?.kind === 'officiel' && <span className="vl-official">{tr('Source officielle', 'Official')}</span>}
        <a href={it.url} target="_blank" rel="noreferrer" className="vl-line-link"><ExternalIcon size={13} />{tr('Source', 'Source')}</a>
      </div>
    </li>
  );
}

function Recap({ items, srcById, onOpen }: ListProps) {
  const [kind, setKind] = useState<'semaine' | 'mois'>('semaine');
  const startOffset = (k: 'semaine' | 'mois') => { const b = periodBounds(k, refDate(), 0); return items.filter((it) => it.date >= b.from && it.date <= b.to).length < 3 ? -1 : 0; };
  const [offset, setOffset] = useState(() => startOffset('semaine'));
  const p = periodBounds(kind, refDate(), offset);
  const inPeriod = items.filter((it) => it.date >= p.from && it.date <= p.to);
  const official = (it: Item) => (srcById(it.sourceId)?.kind === 'officiel' ? 0 : 1);
  const subjects = topSubjects(inPeriod);
  const nSources = new Set(inPeriod.map((it) => it.sourceId)).size;
  const hasOlder = items.some((it) => it.date < p.from);
  const allThemes = useThemes();
  const [ai] = useAi();
  const st = useAiStatus();
  const [rec, setRec] = useState<string | null>(null);
  const [recBusy, setRecBusy] = useState(false);
  useEffect(() => setRec(null), [kind, offset]);
  const recPrompt = () => `Rédige en français le récapitulatif de l'actualité RH (${p.label}) pour un responsable RH : les points importants classés par thème, ce qui change pour l'entreprise, et les actions à prévoir. Cite la source de chaque point.\n\n${inPeriod.slice(0, st?.llm ? 40 : 80).map((it) => `- ${it.title} (${srcById(it.sourceId)?.name ?? ''}, ${it.date})${st?.llm ? '' : ` ${it.url}`}${it.summary ? ` : ${it.summary.slice(0, 200)}` : ''}`).join('\n')}`;
  const writeRecap = async () => {
    if (!st?.llm) { void openInAssistant(ai.provider, recPrompt()); return; }
    setRecBusy(true); setRec('');
    try { setRec(await aiGenerate(AI_SYSTEM, recPrompt(), (t) => setRec(t), 1200)); } catch (e) { setRec(tr(`L’IA incluse n’a pas pu répondre : ${e}`, String(e))); }
    setRecBusy(false);
  };
  return (
    <div className="vl-recap">
      <div className="vl-recap-bar">
        <div className="seg">
          <button type="button" className={kind === 'semaine' ? 'active' : ''} onClick={() => { setKind('semaine'); setOffset(startOffset('semaine')); }}>{tr('Semaine', 'Week')}</button>
          <button type="button" className={kind === 'mois' ? 'active' : ''} onClick={() => { setKind('mois'); setOffset(startOffset('mois')); }}>{tr('Mois', 'Month')}</button>
        </div>
        <div className="vl-period">
          <button type="button" className="btn btn-icon" aria-label={tr('Période précédente', 'Previous')} disabled={!hasOlder} onClick={() => setOffset(offset - 1)}>‹</button>
          <strong>{p.label}</strong>
          <button type="button" className="btn btn-icon" aria-label={tr('Période suivante', 'Next')} disabled={offset >= 0} onClick={() => setOffset(offset + 1)}>›</button>
        </div>
        <span className="grow" />
        {(st?.llm || ai.subscription) && inPeriod.length > 0 && <button type="button" className="btn btn-ghost btn-sm" disabled={recBusy} title={st?.llm ? tr('Avec l’IA incluse, sur votre PC', 'Built-in AI') : tr('Copie la liste des articles et ouvre votre assistant : collez avec Ctrl+V', 'Copies the list and opens your assistant')} onClick={() => void writeRecap()}>{recBusy ? tr('L’IA rédige…', 'Writing…') : st?.llm ? tr('Rédiger avec l’IA', 'Write with AI') : tr(`Rédiger avec ${ai.provider === 'chatgpt' ? 'ChatGPT' : 'Claude'}`, 'Write with AI')}</button>}
      </div>

      {rec !== null && <div className="vl-aisum vl-recap-ai">{rec ? <AiText text={rec} /> : <p className="small muted">{tr('Démarrage de l’IA sur votre PC…', 'Starting…')}</p>}{!recBusy && <button type="button" className="linklike small" onClick={() => setRec(null)}>{tr('Fermer', 'Close')}</button>}</div>}
      <div className="vl-recap-sum">
        <div><b>{inPeriod.length}</b><span>{tr('articles et vidéos', 'items')}</span></div>
        <div><b>{nSources}</b><span>{tr('sources', 'sources')}</span></div>
        <div className="vl-recap-subjects">
          <span className="small muted">{tr('Sujets qui reviennent', 'Recurring topics')}</span>
          <div className="vl-chips">{subjects.length ? subjects.map((w) => <span key={w} className="vl-theme">{w}</span>) : <span className="muted small">{tr('Pas de sujet récurrent sur cette période.', 'None.')}</span>}</div>
        </div>
      </div>

      {inPeriod.length ? allThemes.map((t) => {
        const group = inPeriod.filter((it) => inTheme(it, t)).sort((a, b) => official(a) - official(b) || b.date.localeCompare(a.date));
        if (!group.length) return null;
        return (
          <section key={t.id} className="vl-recap-theme">
            <h3><i style={{ background: t.color }} />{t.label} <span className="muted small">{group.length}</span></h3>
            <ul>{group.map((it) => <Line key={it.id} it={it} src={srcById(it.sourceId)} onOpen={() => onOpen(it)} brief />)}</ul>
          </section>
        );
      }) : <div className="empty-box"><p>{tr('Aucun article sur cette période.', 'Nothing in this period.')}</p></div>}
    </div>
  );
}

/* ───────────── Historique (tout est gardé) ───────────── */

function History({ items, srcById, onOpen }: ListProps) {
  const [q, setQ] = useState('');
  const [theme, setTheme] = useState<Theme | 'tous'>('tous');
  const [range, setRange] = useState<'tout' | '1' | '3' | '12'>('tout');
  let list = items;
  if (range !== 'tout') {
    const d = new Date(`${refDate()}T12:00:00`); d.setMonth(d.getMonth() - Number(range));
    const from = d.toISOString().slice(0, 10);
    list = list.filter((it) => it.date >= from);
  }
  if (theme !== 'tous') list = list.filter((it) => inTheme(it, themeOf(theme)));
  if (q.trim()) list = list.filter((it) => matches(it, q));
  const months = [...new Set(list.map((it) => it.date.slice(0, 7)))];
  const oldest = items[items.length - 1]?.date;
  return (
    <div className="vl-hist">
      <p className="muted small">{tr(`Tous les articles sont gardés sur votre ordinateur, sans limite de durée. ${items.length} articles conservés depuis le ${oldest ? dateFr(oldest) : '…'}.`, 'Everything is kept on your computer.')}</p>
      <div className="vl-filters">
        <input className="filter vl-search" value={q} placeholder={tr('Chercher dans tout l’historique : rupture conventionnelle, CSE, DSN…', 'Search the whole history…')} onChange={(e) => setQ(e.target.value)} />
        <div className="seg">
          {([['tout', tr('Tout', 'All')], ['1', tr('1 mois', '1 month')], ['3', tr('3 mois', '3 months')], ['12', tr('1 an', '1 year')]] as const).map(([v, l]) => <button key={v} type="button" className={range === v ? 'active' : ''} onClick={() => setRange(v)}>{l}</button>)}
        </div>
      </div>
      <ThemeBar value={theme} onChange={setTheme} />
      {q.trim() && <p className="small"><strong>{list.length}</strong> {tr(`résultat${list.length > 1 ? 's' : ''} pour « ${q.trim()} »`, 'results')}</p>}
      {months.length ? months.map((m) => {
        const label = new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
        const group = list.filter((it) => it.date.startsWith(m));
        return (
          <section key={m} className="vl-recap-theme">
            <h3>{label.charAt(0).toUpperCase() + label.slice(1)} <span className="muted small">{group.length}</span></h3>
            <ul>{group.map((it) => <Line key={it.id} it={it} src={srcById(it.sourceId)} onOpen={() => onOpen(it)} />)}</ul>
          </section>
        );
      }) : <div className="empty-box"><p>{tr('Aucun article ne correspond.', 'Nothing matches.')}</p></div>}
    </div>
  );
}


/* ───────────── L'essentiel du jour / de la semaine ───────────── */

function Essentials({ items, srcById, onOpen, readIds }: { items: Item[]; srcById: (id: string) => Source | undefined; onOpen: (it: Item) => void; readIds: string[] }) {
  const [span, setSpan] = useState<'jour' | 'semaine'>('jour');
  const ref = refDate();
  const dayAgo = (n: number) => new Date(Date.parse(ref) - n * 86400_000).toISOString().slice(0, 10);
  const picks = useMemo(() => {
    const kind = (id: string) => srcById(id)?.kind;
    if (span === 'semaine') return importantItems(items.filter((it) => it.date >= dayAgo(6)), kind, 5);
    // Le jour : aujourd'hui, ou les 2 derniers jours s'il y a peu de nouveautés
    let pool = items.filter((it) => it.date >= dayAgo(0));
    if (pool.length < 6) pool = items.filter((it) => it.date >= dayAgo(1));
    return importantItems(pool, kind, 3);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, span, ref]);
  return (
    <section className="vl-essential">
      <div className="vl-essential-head">
        <div><h2>{tr('L’essentiel', 'Key news')}</h2><span className="muted small">{tr('Ce qui compte vraiment pour l’entreprise, repéré par le logiciel', 'What really matters, picked by the app')}</span></div>
        <span className="grow" />
        <div className="seg">
          <button type="button" className={span === 'jour' ? 'active' : ''} onClick={() => setSpan('jour')}>{tr('Du jour', 'Today')}</button>
          <button type="button" className={span === 'semaine' ? 'active' : ''} onClick={() => setSpan('semaine')}>{tr('De la semaine', 'This week')}</button>
        </div>
      </div>
      {picks.length ? <ol className="vl-essential-list">
        {picks.map(({ it, reasons }, i) => {
          const src = srcById(it.sourceId);
          return <li key={it.id} className={readIds.includes(it.id) ? 'read' : ''}>
            <span className="vl-essential-n">{i + 1}</span>
            <button type="button" className="vl-essential-body" onClick={() => onOpen(it)}>
              <strong>{it.title}</strong>
              <span className="small muted">{src?.name} · {dateFr(it.date)}</span>
              <span className="vl-why">{reasons.map((r) => <i key={r}>{r}</i>)}</span>
            </button>
          </li>;
        })}
      </ol> : <p className="muted small">{tr('Rien de marquant pour l’instant : pas de nouvelle règle ni de sujet repris par plusieurs sources.', 'Nothing major yet.')}</p>}
    </section>
  );
}

/* ───────────── Écran principal ───────────── */

export function VeilleTool() {
  const [tab, setTab] = useState<Tab>('une');
  const [q, setQ] = useState('');
  const [theme, setTheme] = useState<Theme | 'tous'>('tous');
  const [sel, setSel] = useState<Item | null>(null);
  const custom = useLocal(loadCustomSources);
  const hidden = useLocal(loadHidden);
  const favs = useLocal(loadFavs);
  const readIds = useLocal(loadRead);
  const topics = useLocal(loadTopics);
  const removed = useLocal(loadRemoved);
  const sources = useMemo(() => [...BUILTIN_SOURCES.filter((b) => !removed.includes(b.id)), ...custom], [custom, removed]);
  const srcById = (id: string) => sources.find((s) => s.id === id);

  const veille = useVeille();
  const known = veille.items.filter((it) => !hidden.includes(it.sourceId) && sources.some((x) => x.id === it.sourceId));
  const recentFrom = new Date(Date.parse(refDate()) - 30 * 86400_000).toISOString().slice(0, 10);
  const visible = isDemo() ? known.filter((it) => DEMO_ITEMS.includes(it)) : known.filter((it) => it.date >= recentFrom);
  const topicHits = (t: string) => visible.filter((it) => matches(it, t));
  let list = visible;
  if (tab === 'favoris') list = visible.filter((it) => favs.includes(it.id));
  if (tab === 'sujets') list = [...new Map(topics.flatMap(topicHits).map((it) => [it.id, it])).values()];
  if (theme !== 'tous') list = list.filter((it) => inTheme(it, themeOf(theme)));
  if (q.trim()) list = list.filter((it) => matches(it, q));
  list = [...list].sort((a, b) => b.date.localeCompare(a.date));
  const unread = visible.filter((it) => !readIds.includes(it.id)).length;

  const open = (it: Item) => {
    setSel(it);
    if (!readIds.includes(it.id)) saveRead([...readIds, it.id]);
    window.scrollTo({ top: 0 });
  };
  const toggleFav = (id: string) => saveFavs(favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id]);
  const card = (it: Item) => ({ it, source: srcById(it.sourceId), isNew: !readIds.includes(it.id), fav: favs.includes(it.id), onOpen: () => open(it) });

  const [topicInput, setTopicInput] = useState('');
  const addTopic = () => {
    const t = topicInput.trim();
    if (t && !topics.includes(t)) saveTopics([...topics, t]);
    setTopicInput('');
  };

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'une', label: tr('À la une', 'Latest'), count: unread },
    { id: 'recap', label: tr('Récap', 'Digest') },
    { id: 'historique', label: tr('Historique', 'History') },
    { id: 'sujets', label: tr('Mes sujets', 'My topics'), count: topics.length },
    { id: 'favoris', label: tr('Favoris', 'Saved'), count: favs.length },
    { id: 'sources', label: tr('Mes sources', 'My sources'), count: sources.length },
  ];

  const empty = (
    <div className="empty-box">
      <p>{tab === 'favoris' ? tr('Aucun favori pour l’instant : cliquez sur l’étoile d’un article pour le garder.', 'No saved articles yet.') : tr('Aucun article ne correspond.', 'Nothing matches.')}</p>
      {q.trim() && <a className="btn btn-ghost" href={linkedinSearch(q)} target="_blank" rel="noreferrer">{tr('Chercher « ' + q.trim() + ' » sur LinkedIn ↗', 'Search LinkedIn ↗')}</a>}
    </div>
  );

  const [shown, setShown] = useState(48);
  const feed = list.length ? (
    <>
      <div className="vl-agrid">{list.slice(0, shown).map((it) => <ArticleCard key={it.id} {...card(it)} />)}</div>
      {list.length > shown && <div className="row vl-more"><button type="button" className="btn btn-ghost" onClick={() => setShown(shown + 48)}>{tr(`Afficher plus (${list.length - shown} autres)`, 'Show more')}</button></div>}
    </>
  ) : veille.loading || (veille.refreshing && !veille.items.length) ? <div className="empty-box"><p>{tr('Récupération des articles de vos sources…', 'Fetching articles…')}</p></div> : empty;
  const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? tr('à l’instant', 'just now') : m < 60 ? tr(`il y a ${m} min`, `${m} min ago`) : m < 1440 ? tr(`il y a ${Math.round(m / 60)} h`, `${Math.round(m / 60)} h ago`) : tr(`le ${dateFr(iso.slice(0, 10))}`, iso.slice(0, 10)); };
  const nErr = Object.keys(veille.errors).filter((id) => sources.some((x) => x.id === id) && !hidden.includes(id)).length;

  return (
    <section className="tool tool-wide vl">
      <div className="vl-head">
        <div>
          <h1>{tr('Actualités RH', 'HR news')}</h1><span className="pill pill-net" title={tr('Va chercher de l’information publique sur internet. Vos fichiers ne sont jamais envoyés.', 'Uses the internet for public information only.')}>{tr('Utilise internet', 'Uses the internet')}</span>
          <p className="muted">{tr('L’actualité RH de vos sources, à lire directement ici : sites officiels, presse, blogs et chaînes YouTube.', 'HR news from your sources, read right here.')}</p>
        </div>
      </div>
      {isDemo() ? <p className="tpl-note">{tr('Version d’essai dans le navigateur : les articles sont des exemples. Dans le logiciel installé, ce sont les vraies nouveautés de vos sources.', 'Browser preview: sample articles.')}</p> : (
        <div className="vl-status small muted">
          {veille.refreshing ? <span>{tr(`Mise à jour des sources… ${veille.done}/${veille.total}`, `Updating ${veille.done}/${veille.total}`)}</span>
            : <span>{veille.last ? tr(`Mis à jour ${ago(veille.last)}`, `Updated ${ago(veille.last)}`) : tr('Pas encore mis à jour', 'Not updated yet')}{nErr ? <> · <button type="button" className="linklike" onClick={() => setTab('sources')}>{tr(`${nErr} source${nErr > 1 ? 's' : ''} pas lue${nErr > 1 ? 's' : ''}`, `${nErr} failed`)}</button></> : null}</span>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={veille.refreshing} onClick={() => void refreshAll()}>{tr('Actualiser', 'Refresh')}</button>
        </div>
      )}

      <div className="vl-topline">
        <div className="seg vl-tabs">
          {tabs.map((t) => (
            <button key={t.id} type="button" className={tab === t.id ? 'active' : ''} onClick={() => { setTab(t.id); setSel(null); }}>
              {t.label}{t.count ? <span className="count">{t.count}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {tab === 'sources' ? <SourcesPage sources={sources} custom={custom} hidden={hidden} removed={removed} /> : sel ? (
        <Reader page it={sel} source={srcById(sel.sourceId)} fav={favs.includes(sel.id)} onFav={() => toggleFav(sel.id)} onClose={() => setSel(null)} />
      ) : tab === 'recap' ? <Recap items={known} srcById={srcById} onOpen={open} /> : tab === 'historique' ? <History items={known} srcById={srcById} onOpen={open} /> : (
        <>
          <div className="vl-filters">
            <input className="filter vl-search" value={q} placeholder={tr('Rechercher un sujet : rupture conventionnelle, télétravail, SMIC…', 'Search a topic…')} onChange={(e) => setQ(e.target.value)} />
            {q.trim() && !topics.includes(q.trim()) && <button type="button" className="btn btn-ghost" onClick={() => saveTopics([...topics, q.trim()])}>{tr('+ Suivre ce sujet', '+ Follow')}</button>}
            {q.trim() && <a className="btn btn-ghost" href={linkedinSearch(q)} target="_blank" rel="noreferrer">{tr('Chercher sur LinkedIn ↗', 'LinkedIn ↗')}</a>}
            <SourcesMenu sources={sources} hidden={hidden} readIds={readIds} onManage={() => setTab('sources')} />
          </div>
          <ThemeBar value={theme} onChange={setTheme} />
          {tab === 'sujets' && (
            <div className="vl-topics">
              {topics.map((t) => (
                <span key={t} className="chip-tool">{t} <b className="muted">({topicHits(t).length})</b> <button type="button" className="linklike" aria-label={tr('Ne plus suivre', 'Unfollow')} onClick={() => saveTopics(topics.filter((x) => x !== t))}>×</button></span>
              ))}
              <input className="filter" value={topicInput} placeholder={tr('Nouveau sujet à suivre…', 'New topic…')} onChange={(e) => setTopicInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTopic()} />
            </div>
          )}
          {tab === 'une' && !q.trim() && theme === 'tous' && <Essentials items={visible} srcById={srcById} onOpen={open} readIds={readIds} />}
          {feed}
        </>
      )}
    </section>
  );
}
