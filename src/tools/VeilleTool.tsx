import { useEffect, useMemo, useState } from 'react';
import { tr } from '../lib/i18n';
import {
  BUILTIN_SOURCES, DEMO_ITEMS, KIND_LABEL, THEMES, guessSource, linkedinSearch, loadCustomSources, loadFavs, loadHidden, loadRead, loadTopics, matches,
  saveCustomSources, saveFavs, saveHidden, saveRead, saveTopics, type Item, type Source, type Theme,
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

function Reader({ it, source, fav, onFav, onClose }: { it: Item; source?: Source; fav: boolean; onFav: () => void; onClose: () => void }) {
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
  const sources = useMemo(() => [...BUILTIN_SOURCES, ...custom], [custom]);
  const srcById = (id: string) => sources.find((s) => s.id === id);

  const visible = DEMO_ITEMS.filter((it) => !hidden.includes(it.sourceId));
  const topicHits = (t: string) => visible.filter((it) => matches(it, t));
  let list = visible;
  if (tab === 'favoris') list = visible.filter((it) => favs.includes(it.id));
  if (tab === 'sujets') list = [...new Map(topics.flatMap(topicHits).map((it) => [it.id, it])).values()];
  if (theme !== 'tous') list = list.filter((it) => it.theme === theme);
  if (q.trim()) list = list.filter((it) => matches(it, q));
  list = [...list].sort((a, b) => b.date.localeCompare(a.date));
  const unread = visible.filter((it) => !readIds.includes(it.id)).length;

  const open = (it: Item) => {
    setSel(it);
    if (!readIds.includes(it.id)) saveRead([...readIds, it.id]);
  };
  const toggleFav = (id: string) => saveFavs(favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id]);

  // Ajout d'une source
  const [link, setLink] = useState('');
  const [newTheme, setNewTheme] = useState<Theme>('droit');
  const [msg, setMsg] = useState<string | null>(null);
  const guess = link.trim() ? guessSource(link) : null;
  const addSource = () => {
    if (/linkedin\.com/i.test(link)) { setMsg(tr('LinkedIn ne peut pas être suivi automatiquement : utilisez le bouton « Chercher sur LinkedIn ».', 'LinkedIn cannot be followed.')); return; }
    if (!guess) { setMsg(tr('Ce lien n’est pas reconnu. Collez l’adresse d’un site, d’un blog ou d’une chaîne YouTube.', 'Link not recognised.')); return; }
    if (sources.some((s) => s.url === guess.url)) { setMsg(tr('Cette source est déjà suivie.', 'Already followed.')); return; }
    saveCustomSources([...custom, { id: `perso-${Date.now()}`, name: guess.name, kind: guess.kind, url: guess.url, themes: [newTheme] }]);
    setLink('');
    setMsg(tr(`Source ajoutée : ${guess.name}. Ses nouveautés apparaîtront dans le fil.`, `Added: ${guess.name}.`));
  };

  // Sujets suivis
  const [topicInput, setTopicInput] = useState('');
  const addTopic = () => {
    const t = topicInput.trim();
    if (t && !topics.includes(t)) saveTopics([...topics, t]);
    setTopicInput('');
  };

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'une', label: tr('À la une', 'Latest'), count: unread },
    { id: 'sujets', label: tr('Mes sujets', 'My topics') },
    { id: 'favoris', label: tr('Favoris', 'Saved'), count: favs.length },
    { id: 'sources', label: tr('Sources', 'Sources'), count: sources.length },
  ];

  return (
    <section className="tool tool-wide vl">
      <div className="vl-head">
        <div>
          <h1>{tr('Veille RH', 'HR watch')}</h1>
          <p className="muted">{tr('L’actualité RH de vos sources, à lire directement ici : sites officiels, presse, blogs et chaînes YouTube.', 'HR news from your sources, read right here.')}</p>
        </div>
      </div>
      <p className="tpl-note">{tr('Maquette : les articles sont des exemples. Dans la version finale, le logiciel récupère les vraies nouveautés de chaque source.', 'Mock-up: sample articles.')}</p>

      <div className="vl-bar">
        <input className="filter vl-search" value={q} placeholder={tr('Rechercher un sujet : rupture conventionnelle, télétravail, SMIC…', 'Search a topic…')} onChange={(e) => setQ(e.target.value)} />
        {q.trim() && <a className="btn btn-ghost" href={linkedinSearch(q)} target="_blank" rel="noreferrer">{tr('Chercher sur LinkedIn ↗', 'Search LinkedIn ↗')}</a>}
        {q.trim() && !topics.includes(q.trim()) && <button type="button" className="btn btn-ghost" onClick={() => saveTopics([...topics, q.trim()])}>{tr('+ Suivre ce sujet', '+ Follow topic')}</button>}
      </div>

      <div className="seg vl-tabs">
        {tabs.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'active' : ''} onClick={() => { setTab(t.id); setSel(null); }}>
            {t.label}{t.count ? <span className="count">{t.count}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'sources' ? (
        <div className="vl-sources">
          <div className="vl-add tpl-company">
            <strong>{tr('Ajouter une source', 'Add a source')}</strong>
            <label className="field">{tr('Lien du site, du blog ou de la chaîne YouTube', 'Site, blog or YouTube channel link')}
              <input value={link} placeholder="https://www.youtube.com/@chaine-rh" onChange={(e) => { setLink(e.target.value); setMsg(null); }} onKeyDown={(e) => e.key === 'Enter' && addSource()} />
            </label>
            {guess && <span className="small muted">{tr('Reconnu :', 'Detected:')} {KIND_LABEL[guess.kind]} · {guess.name}</span>}
            <label className="field">{tr('Thème principal', 'Main theme')}
              <select value={newTheme} onChange={(e) => setNewTheme(e.target.value as Theme)}>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
            </label>
            <button type="button" className="btn btn-primary" disabled={!link.trim()} onClick={addSource}>{tr('Ajouter', 'Add')}</button>
            {msg && <p className="small">{msg}</p>}
          </div>
          <div className="vl-src-list">
            {sources.map((s) => {
              const off = hidden.includes(s.id);
              return (
                <div key={s.id} className={`vl-src${off ? ' off' : ''}`}>
                  <span className={`vl-kind k-${s.kind}`}>{KIND_LABEL[s.kind]}</span>
                  <div className="grow">
                    <strong>{s.name}</strong>
                    <div className="muted small">{s.themes.map((t) => themeOf(t).label).join(' · ')}{s.paywall ? tr(' · articles en partie payants', ' · partly paywalled') : ''}{s.builtin ? '' : tr(' · ajoutée par vous', ' · added by you')}</div>
                  </div>
                  <label className="check small"><input type="checkbox" checked={!off} onChange={() => saveHidden(off ? hidden.filter((h) => h !== s.id) : [...hidden, s.id])} /> {tr('Suivie', 'On')}</label>
                  {!s.builtin && <button type="button" className="linklike small" onClick={() => saveCustomSources(custom.filter((c) => c.id !== s.id))}>{tr('Retirer', 'Remove')}</button>}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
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

          <div className={`vl-main${sel ? ' reading' : ''}`}>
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
            {sel && <Reader it={sel} source={srcById(sel.sourceId)} fav={favs.includes(sel.id)} onFav={() => toggleFav(sel.id)} onClose={() => setSel(null)} />}
          </div>
        </>
      )}
    </section>
  );
}
