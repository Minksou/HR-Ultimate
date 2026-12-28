import { useEffect, useMemo, useState } from 'react';
import { tr } from '../lib/i18n';
import {
  BUILTIN_SOURCES, DEMO_ITEMS, KIND_LABEL, THEMES, guessSource, hostOf, linkedinSearch, loadCustomSources, loadFavs, loadHidden, loadRead, loadTopics, matches,
  quickSummary, saveCustomSources, saveFavs, saveHidden, saveRead, saveTopics, sourceStats, type Item, type Source, type SourceKind, type Theme,
} from '../lib/veille';

type Tab = 'une' | 'sujets' | 'favoris' | 'sources';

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
const themeOf = (id: Theme) => THEMES.find((t) => t.id === id)!;
const KINDS: SourceKind[] = ['officiel', 'presse', 'blog', 'youtube'];
const KIND_ICON: Record<SourceKind, string> = { officiel: '🏛', presse: '📰', blog: '✍', youtube: '▶' };

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`vl-switch${on ? ' on' : ''}`} onClick={onChange}>
      <span />
    </button>
  );
}

/* ───────────── Lecteur d'article ───────────── */

function Reader({ it, source, fav, onFav, onClose }: { it: Item; source?: Source; fav: boolean; onFav: () => void; onClose: () => void }) {
  const brief = useMemo(() => quickSummary(it.body), [it]);
  return (
    <article className="vl-reader">
      <div className="vl-reader-top">
        <span className="tag" style={{ background: themeOf(it.theme).color }}>{themeOf(it.theme).label}</span>
        <span className="muted small">{source?.name} · {dateFr(it.date)}{it.video ? ` · ${it.video.minutes} min` : ''}</span>
        <span className="grow" />
        <button type="button" className={`btn btn-icon${fav ? ' on' : ''}`} title={fav ? tr('Retirer des favoris', 'Unsave') : tr('Garder en favori', 'Save')} onClick={onFav}>{fav ? '★' : '☆'}</button>
        <button type="button" className="btn btn-icon" aria-label={tr('Fermer', 'Close')} onClick={onClose}>×</button>
      </div>
      <h2>{it.title}</h2>
      {it.video && (
        <div className="vl-player">
          <span className="vl-play">▶</span>
          <span className="small">{tr('La vidéo YouTube se lit ici, dans le logiciel (maquette).', 'The YouTube video plays here (mock-up).')}</span>
        </div>
      )}
      {brief.length > 1 && (
        <div className="vl-brief">
          <div className="vl-brief-head">
            <strong>{tr('En bref', 'In short')}</strong>
            <span className="muted small">{tr('Phrases clés repérées par le logiciel, gratuit', 'Key sentences, free')}</span>
            <span className="grow" />
            <button type="button" className="btn btn-ghost btn-sm" title={tr('Disponible si vous ajoutez votre clé IA dans les réglages', 'Needs your AI key')}>{tr('✨ Résumé IA', '✨ AI summary')}</button>
          </div>
          <ul>{brief.map((s, i) => <li key={i}>{s}</li>)}</ul>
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
      <p className="vl-demo muted small">{tr('Article d’exemple rédigé pour la maquette.', 'Sample article for the mock-up.')}</p>
    </article>
  );
}

/* ───────────── Page « Mes sources » ───────────── */

function SourcesPage({ sources, custom, hidden }: { sources: Source[]; custom: Source[]; hidden: string[] }) {
  const [filter, setFilter] = useState<SourceKind | 'toutes' | 'actives' | 'inactives'>('toutes');
  const [find, setFind] = useState('');
  const [link, setLink] = useState('');
  const [preview, setPreview] = useState<{ kind: SourceKind; name: string; url: string } | null>(null);
  const [themes, setThemes] = useState<Theme[]>(['droit']);
  const [msg, setMsg] = useState<string | null>(null);

  const analyse = () => {
    setMsg(null);
    if (/linkedin\.com/i.test(link)) { setPreview(null); setMsg(tr('LinkedIn ne peut pas être suivi automatiquement : utilisez le bouton LinkedIn depuis la recherche.', 'LinkedIn cannot be followed.')); return; }
    const g = guessSource(link);
    if (!g) { setPreview(null); setMsg(tr('Ce lien n’est pas reconnu. Collez l’adresse d’un site, d’un blog ou d’une chaîne YouTube.', 'Link not recognised.')); return; }
    if (sources.some((s) => s.url === g.url)) { setPreview(null); setMsg(tr('Cette source est déjà dans votre liste.', 'Already in your list.')); return; }
    setPreview(g);
  };
  const add = () => {
    if (!preview || !themes.length) return;
    saveCustomSources([...custom, { id: `perso-${Date.now()}`, name: preview.name, kind: preview.kind, url: preview.url, themes }]);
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
  const weekItems = DEMO_ITEMS.filter((it) => !hidden.includes(it.sourceId)).length;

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
              <ul className="vl-preview-list">
                <li>{tr('Titre de la dernière publication', 'Latest post title')} <span className="muted small">· {tr('il y a 2 jours', '2 days ago')}</span></li>
                <li>{tr('Titre de l’avant-dernière publication', 'Previous post')} <span className="muted small">· {tr('il y a 5 jours', '5 days ago')}</span></li>
                <li>{tr('Titre d’une publication plus ancienne', 'Older post')} <span className="muted small">· {tr('il y a 9 jours', '9 days ago')}</span></li>
              </ul>
              <span className="muted small">{tr('(Maquette : les vrais titres s’afficheront ici pour vérifier la source.)', '(Mock-up)')}</span>
            </div>
            <div>
              <span className="small strong">{tr('Thèmes de cette source', 'Themes')}</span>
              <div className="vl-chips">
                {THEMES.map((t) => <button key={t.id} type="button" className={`chip-tool${themes.includes(t.id) ? ' on' : ''}`} onClick={() => setThemes(themes.includes(t.id) ? themes.filter((x) => x !== t.id) : [...themes, t.id])}><i style={{ background: t.color }} />{t.label}</button>)}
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
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveHidden([])}>{tr('Tout activer', 'Enable all')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveHidden(sources.map((s) => s.id))}>{tr('Tout désactiver', 'Disable all')}</button>
        </div>
      </div>

      <div className="vl-srcgrid">
        {list.map((s) => {
          const on = !hidden.includes(s.id);
          const st = sourceStats(s.id, DEMO_ITEMS);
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
                  : THEMES.map((t) => <button key={t.id} type="button" className={`vl-theme btn-theme${s.themes.includes(t.id) ? ' on' : ''}`} onClick={() => setSourceThemes(s, t.id)}><i style={{ background: t.color }} />{t.label}</button>)}
              </div>
              <div className="vl-srccard-foot muted small">
                <span>{on ? <span className="vl-ok">● {tr('À jour', 'Up to date')}</span> : tr('Désactivée', 'Off')}</span>
                <span>{st.count} {st.count > 1 ? 'articles' : 'article'}{st.last ? ` · ${tr('dernier le', 'last')} ${dateFr(st.last)}` : ''}</span>
                {s.paywall && <span>{tr('En partie payant', 'Partly paywalled')}</span>}
                <span className="grow" />
                {s.builtin ? <span>{tr('Fournie avec le logiciel', 'Built-in')}</span> : <button type="button" className="linklike" onClick={() => saveCustomSources(custom.filter((c) => c.id !== s.id))}>{tr('Supprimer', 'Delete')}</button>}
              </div>
            </div>
          );
        })}
        {!list.length && <p className="muted">{tr('Aucune source ne correspond.', 'No source matches.')}</p>}
      </div>
    </div>
  );
}

/* ───────────── Écran principal ───────────── */

export function VeilleTool() {
  const [tab, setTab] = useState<Tab>('une');
  const [q, setQ] = useState('');
  const [theme, setTheme] = useState<Theme | 'tous'>('tous');
  const [only, setOnly] = useState<string | null>(null);
  const [sel, setSel] = useState<Item | null>(null);
  const custom = useLocal(loadCustomSources);
  const hidden = useLocal(loadHidden);
  const favs = useLocal(loadFavs);
  const readIds = useLocal(loadRead);
  const topics = useLocal(loadTopics);
  const sources = useMemo(() => [...BUILTIN_SOURCES, ...custom], [custom]);
  const srcById = (id: string) => sources.find((s) => s.id === id);

  const visible = DEMO_ITEMS.filter((it) => !hidden.includes(it.sourceId));
  const topicHits = (t: string) => visible.filter((it) => matches(it, t));
  let list = visible;
  if (tab === 'favoris') list = visible.filter((it) => favs.includes(it.id));
  if (tab === 'sujets') list = [...new Map(topics.flatMap(topicHits).map((it) => [it.id, it])).values()];
  if (only) list = list.filter((it) => it.sourceId === only);
  if (theme !== 'tous') list = list.filter((it) => it.theme === theme);
  if (q.trim()) list = list.filter((it) => matches(it, q));
  list = [...list].sort((a, b) => b.date.localeCompare(a.date));
  const unread = visible.filter((it) => !readIds.includes(it.id)).length;

  const open = (it: Item) => {
    setSel(it);
    if (!readIds.includes(it.id)) saveRead([...readIds, it.id]);
  };
  const toggleFav = (id: string) => saveFavs(favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id]);

  const [topicInput, setTopicInput] = useState('');
  const addTopic = () => {
    const t = topicInput.trim();
    if (t && !topics.includes(t)) saveTopics([...topics, t]);
    setTopicInput('');
  };

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'une', label: tr('À la une', 'Latest'), count: unread },
    { id: 'sujets', label: tr('Mes sujets', 'My topics'), count: topics.length },
    { id: 'favoris', label: tr('Favoris', 'Saved'), count: favs.length },
    { id: 'sources', label: tr('Mes sources', 'My sources'), count: sources.length },
  ];

  return (
    <section className="tool tool-wide vl">
      <div className="vl-head">
        <h1>{tr('Veille RH', 'HR watch')}</h1>
        <p className="muted">{tr('L’actualité RH de vos sources, à lire directement ici : sites officiels, presse, blogs et chaînes YouTube.', 'HR news from your sources, read right here.')}</p>
      </div>
      <p className="tpl-note">{tr('Maquette : les articles sont des exemples. Dans la version finale, le logiciel récupère les vraies nouveautés de chaque source.', 'Mock-up: sample articles.')}</p>

      <div className="seg vl-tabs">
        {tabs.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'active' : ''} onClick={() => { setTab(t.id); setSel(null); }}>
            {t.label}{t.count ? <span className="count">{t.count}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'sources' ? <SourcesPage sources={sources} custom={custom} hidden={hidden} /> : (
        <div className={`vl-layout${sel ? ' reading' : ''}`}>
          <aside className="vl-side">
            <div className="vl-side-head">
              <strong>{tr('Mes sources', 'My sources')}</strong>
              <button type="button" className="linklike small" onClick={() => setTab('sources')}>{tr('Gérer', 'Manage')}</button>
            </div>
            <button type="button" className={`vl-side-all${only === null ? ' active' : ''}`} onClick={() => setOnly(null)}>
              <span className="grow">{tr('Toutes les sources activées', 'All active sources')}</span><span className="count">{visible.length}</span>
            </button>
            {KINDS.map((k) => {
              const group = sources.filter((s) => s.kind === k);
              if (!group.length) return null;
              return (
                <div key={k} className="vl-side-group">
                  <div className="vl-side-label">{KIND_ICON[k]} {KIND_LABEL[k]}</div>
                  {group.map((s) => {
                    const on = !hidden.includes(s.id);
                    const n = DEMO_ITEMS.filter((it) => it.sourceId === s.id && !readIds.includes(it.id)).length;
                    return (
                      <div key={s.id} className={`vl-side-src${only === s.id ? ' active' : ''}${on ? '' : ' off'}`}>
                        <input type="checkbox" checked={on} aria-label={tr('Activer', 'Enable')} onChange={() => { saveHidden(on ? [...hidden, s.id] : hidden.filter((h) => h !== s.id)); if (on && only === s.id) setOnly(null); }} />
                        <button type="button" className="grow vl-side-name" disabled={!on} onClick={() => setOnly(only === s.id ? null : s.id)}>{s.name}</button>
                        {on && n > 0 && <span className="vl-dot">{n}</span>}
                      </div>
                    );
                  })}
                </div>
              );
            })}
            <button type="button" className="btn btn-ghost btn-block btn-sm" onClick={() => setTab('sources')}>{tr('+ Ajouter une source', '+ Add a source')}</button>
          </aside>

          <div className="vl-center">
            <div className="vl-bar">
              <input className="filter vl-search" value={q} placeholder={tr('Rechercher un sujet : rupture conventionnelle, télétravail, SMIC…', 'Search a topic…')} onChange={(e) => setQ(e.target.value)} />
              {q.trim() && !topics.includes(q.trim()) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveTopics([...topics, q.trim()])}>{tr('+ Suivre ce sujet', '+ Follow')}</button>}
              {q.trim() && <a className="btn btn-ghost btn-sm" href={linkedinSearch(q)} target="_blank" rel="noreferrer">{tr('Chercher sur LinkedIn ↗', 'LinkedIn ↗')}</a>}
            </div>
            <div className="vl-themes">
              <button type="button" className={`chip-tool${theme === 'tous' ? ' on' : ''}`} onClick={() => setTheme('tous')}>{tr('Tous les thèmes', 'All')}</button>
              {THEMES.map((t) => (
                <button key={t.id} type="button" className={`chip-tool${theme === t.id ? ' on' : ''}`} onClick={() => setTheme(t.id)}><i style={{ background: t.color }} />{t.label}</button>
              ))}
            </div>
            {tab === 'sujets' && (
              <div className="vl-topics">
                {topics.map((t) => (
                  <span key={t} className="chip-tool">{t} <b className="muted">({topicHits(t).length})</b> <button type="button" className="linklike" aria-label={tr('Ne plus suivre', 'Unfollow')} onClick={() => saveTopics(topics.filter((x) => x !== t))}>×</button></span>
                ))}
                <input className="filter" value={topicInput} placeholder={tr('Nouveau sujet à suivre…', 'New topic…')} onChange={(e) => setTopicInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTopic()} />
              </div>
            )}
            {only && <p className="small">{tr('Source :', 'Source:')} <strong>{srcById(only)?.name}</strong> <button type="button" className="linklike" onClick={() => setOnly(null)}>{tr('voir toutes', 'show all')}</button></p>}
            <div className="vl-list">
              {list.length ? list.map((it) => {
                const s = srcById(it.sourceId);
                const isNew = !readIds.includes(it.id);
                return (
                  <button key={it.id} type="button" className={`vl-card${sel?.id === it.id ? ' active' : ''}${isNew ? ' new' : ''}`} onClick={() => open(it)}>
                    <div className={`vl-thumb${it.video ? ' video' : ''}`} style={{ background: `color-mix(in srgb, ${themeOf(it.theme).color} 45%, var(--surface))` }}>{it.video ? '▶' : themeOf(it.theme).label.slice(0, 1)}</div>
                    <div className="vl-card-text">
                      <div className="muted small">{s?.name} · {dateFr(it.date)}{isNew && <span className="vl-new">{tr('Nouveau', 'New')}</span>}{favs.includes(it.id) && ' ★'}</div>
                      <strong>{it.title}</strong>
                      <span className="small muted vl-sum">{it.summary}</span>
                    </div>
                  </button>
                );
              }) : (
                <div className="empty-box">
                  <p>{tab === 'favoris' ? tr('Aucun favori pour l’instant : cliquez sur ☆ dans un article pour le garder.', 'No saved articles yet.') : tr('Aucun article ne correspond.', 'Nothing matches.')}</p>
                  {q.trim() && <a className="btn btn-ghost" href={linkedinSearch(q)} target="_blank" rel="noreferrer">{tr('Chercher « ' + q.trim() + ' » sur LinkedIn ↗', 'Search LinkedIn ↗')}</a>}
                </div>
              )}
            </div>
          </div>
          {sel && <Reader it={sel} source={srcById(sel.sourceId)} fav={favs.includes(sel.id)} onFav={() => toggleFav(sel.id)} onClose={() => setSel(null)} />}
        </div>
      )}
    </section>
  );
}
