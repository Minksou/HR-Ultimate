import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { UpdateBanner } from './components/UpdateBanner';
import { LangSwitcher } from './components/LangSwitcher';
import { SavedToast } from './components/SavedToast';
import { ChevronIcon, BellIcon, CalendarIcon, ClockIcon, HomeIcon, MenuIcon, MoonIcon, NewsIcon, PanelIcon, PeopleIcon, SearchIcon, StarIcon, SunIcon, UploadIcon } from './components/Icons';
import { getLang, setLang as storeLang, tr, type Lang } from './lib/i18n';
import { initialTheme, pushRecent, saveTheme, setPendingFiles, useFavorites, useRecent, type Theme } from './lib/prefs';
import { CATEGORIES, TEMPLATE_COUNT, TOOL_COUNT, TOOLS, catById, searchTools, toolByPath, toolsIn, type CatId, type Tool } from './registry';

/** Nom de l'application. */
export const brand = () => 'HR Ultimate';

function useRoute() {
  const get = () => window.location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => {
      setRoute(get());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

const go = (path: string) => { window.location.hash = `#/${path}`; };

function Badge({ tool, size = 'md' }: { tool: Tool; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`abbr abbr-${size}`} style={{ background: catById(tool.cat).color }}>{tool.abbr}</span>;
}

function Num({ cat }: { cat: CatId }) {
  const c = catById(cat);
  return <span className="num" style={{ background: c.color }}>{c.num}</span>;
}

/* ---------- Recherche (Ctrl + K) ---------- */

function Palette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const [recent] = useRecent();
  const results = q.trim() ? searchTools(q) : recent.map(toolByPath).filter((t): t is Tool => !!t).concat(TOOLS.filter((t) => t.isNew).slice(0, 6)).filter((t, i, a) => a.indexOf(t) === i).slice(0, 8);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => setSel(0), [q]);
  const open = (t: Tool) => { go(t.path); onClose(); };
  return (
    <div className="palette-back" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label={tr('Rechercher un outil', 'Search a tool')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="palette-input">
          <SearchIcon size={18} />
          <input ref={input} value={q} placeholder={tr(`Rechercher parmi ${TOOL_COUNT} outils et ${TEMPLATE_COUNT} modèles…`, `Search ${TOOL_COUNT} tools and ${TEMPLATE_COUNT} templates…`)}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === 'Enter' && results[sel]) open(results[sel]);
            }} />
          <kbd>Échap</kbd>
        </div>
        <ul className="palette-list">
          {!q.trim() && <li className="palette-head">{recent.length ? tr('Récents et nouveautés', 'Recent and new') : tr('Nouveautés', 'New tools')}</li>}
          {results.map((t, i) => (
            <li key={t.path}>
              <button type="button" className={i === sel ? 'active' : ''} onMouseEnter={() => setSel(i)} onClick={() => open(t)}>
                <Badge tool={t} size="sm" />
                <span className="palette-title">{t.title()}</span>
                <span className="palette-cat">{catById(t.cat).title()}</span>
              </button>
            </li>
          ))}
          {q.trim() && !results.length && <li className="palette-empty">{tr('Aucun outil ne correspond.', 'No tool matches.')}</li>}
        </ul>
      </div>
    </div>
  );
}

/* ---------- Barre latérale ---------- */

function Sidebar({ route, open, onClose, onSearch }: { route: string; open: boolean; onClose: () => void; onSearch: () => void }) {
  const current = toolByPath(route);
  const catRoute = route.startsWith('c/') ? (route.slice(2) as CatId) : null;
  const activeCat = current?.cat ?? catRoute;
  const [expanded, setExpanded] = useState<CatId | null>(activeCat);
  useEffect(() => { if (activeCat) setExpanded(activeCat); }, [activeCat]);
  const [favs] = useFavorites();
  return (
    <>
      <div className={`side-back${open ? ' open' : ''}`} onClick={onClose} />
      <aside className={`sidebar${open ? ' open' : ''}`} onClick={(e) => { if ((e.target as HTMLElement).closest('a')) onClose(); }}>
        <a href="#/" className="logo">
          <span className="logo-mark"><PeopleIcon size={18} /></span>
          <span className="logo-text"><span className="logo-hr">HR</span> ULTIMATE</span>
        </a>
        <button type="button" className="side-search" onClick={onSearch}>
          <SearchIcon /> <span>{tr('Rechercher', 'Search')}</span> <kbd>Ctrl</kbd><kbd>K</kbd>
        </button>
        <nav className="side-nav">
          <a href="#/" className={route === '' ? 'active' : ''}><HomeIcon /> {tr('Accueil', 'Home')}</a>
          <a href="#/agenda" className={route === 'agenda' ? 'active' : ''}><CalendarIcon /> {tr('Mon agenda', 'My calendar')}</a>
          <a href="#/echeances" className={route === 'echeances' ? 'active' : ''}><BellIcon /> {tr('Échéances RH', 'HR deadlines')}</a>
          <a href="#/veille" className={route === 'veille' ? 'active' : ''}><NewsIcon /> {tr('Veille RH', 'HR watch')}</a>
          <a href="#/recents" className={route === 'recents' ? 'active' : ''}><ClockIcon /> {tr('Récents', 'Recent')}</a>
          <a href="#/favoris" className={route === 'favoris' ? 'active' : ''}><StarIcon /> {tr('Favoris', 'Favorites')}{favs.length > 0 && <span className="count">{favs.length}</span>}</a>
        </nav>
        <div className="side-label">{tr(`Catégories (${TOOL_COUNT} outils)`, `Categories (${TOOL_COUNT} tools)`)}</div>
        <ul className="side-cats">
          {CATEGORIES.map((c) => {
            const list = toolsIn(c.id);
            const isOpen = expanded === c.id;
            return (
              <li key={c.id}>
                <div className={`side-cat${activeCat === c.id ? ' active' : ''}`} style={activeCat === c.id ? { background: c.color } : undefined}>
                  <a href={`#/c/${c.id}`}><Num cat={c.id} /> {c.title()} <span className="count">{list.length}</span></a>
                  <button type="button" className={`caret${isOpen ? ' open' : ''}`} aria-label={tr('Afficher les outils', 'Show tools')} aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : c.id)}><ChevronIcon /></button>
                </div>
                {isOpen && (
                  <ul className="side-tools">
                    {list.map((t) => (
                      <li key={t.path}><a href={`#/${t.path}`} className={route === t.path || route.startsWith(t.path + '/') ? 'active' : ''}>{t.short?.() ?? t.title()}{t.isNew && <span className="new-dot" title={tr('Nouveau', 'New')} />}</a></li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        <div className="side-foot">
          {tr('Gratuit · open source · hors ligne', 'Free · open source · offline')}
        </div>
      </aside>
    </>
  );
}

/* ---------- Cartes ---------- */

function ToolCard({ tool, num }: { tool: Tool; num?: number }) {
  const [favs, setFavs] = useFavorites();
  const fav = favs.includes(tool.path);
  return (
    <a className="tcard" href={`#/${tool.path}`}>
      <div className="tcard-top">
        {num !== undefined ? <span className="mono muted">{String(num).padStart(2, '0')}</span> : <span className="tag" style={{ background: catById(tool.cat).color }}>{catById(tool.cat).title()} · {tr('Local', 'Local')}</span>}
        <span className="tcard-open">
          {tool.isNew && <span className="tag tag-new">{tr('Nouveau', 'New')}</span>}
          <button type="button" className={`star${fav ? ' on' : ''}`} title={fav ? tr('Retirer des favoris', 'Remove from favorites') : tr('Ajouter aux favoris', 'Add to favorites')}
            onClick={(e) => { e.preventDefault(); setFavs(fav ? favs.filter((f) => f !== tool.path) : [...favs, tool.path]); }}>
            <StarIcon size={15} filled={fav} />
          </button>
        </span>
      </div>
      <h3>{tool.title()}</h3>
      <p>{tool.description()}</p>
      <span className="tcard-go">{tr('Gratuit · Ouvrir →', 'Free · Open →')}</span>
    </a>
  );
}

function ToolGrid({ tools }: { tools: Tool[] }) {
  return <div className="tgrid">{tools.map((t) => <ToolCard key={t.path} tool={t} />)}</div>;
}

/* ---------- Accueil ---------- */

/** Déposer n'importe quel fichier : on propose les outils qui l'acceptent. */
function DropAnything() {
  const [files, setFiles] = useState<File[] | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const kind = (f: File) =>
    /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? 'pdf'
      : /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name) ? 'image'
        : /\.(xlsx|csv)$/i.test(f.name) ? 'sheet'
          : /\.docx$/i.test(f.name) ? 'docx'
            : /\.zip$/i.test(f.name) ? 'zip' : 'any';
  const k = files?.length ? kind(files[0]) : null;
  const matches = k ? TOOLS.filter((t) => t.accepts?.includes(k as never) || (k !== 'pdf' && k !== 'image' && t.accepts?.includes('any'))) : [];
  const pick = (t: Tool) => { setPendingFiles(files ?? []); go(t.path); };
  return (
    <div className={`drop-any${over ? ' over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const l = Array.from(e.dataTransfer.files); if (l.length) setFiles(l); }}>
      {!files ? (
        <>
          <span className="drop-icon"><UploadIcon /></span>
          <h3>{tr('Déposez un fichier', 'Drop any file')}</h3>
          <p className="muted">{tr('Il est reconnu sur votre appareil et on vous propose les outils adaptés.', 'It is recognised on your device and the matching tools are suggested.')}</p>
          <div className="chips mono">{['PDF', 'JPG', 'PNG', 'Excel', 'CSV', 'Word', 'ZIP'].map((c) => <span key={c}>{c}</span>)}</div>
          <button className="btn btn-primary" type="button" onClick={() => input.current?.click()}>{tr('Choisir un fichier', 'Choose a file')}</button>
          <input ref={input} type="file" multiple hidden onChange={(e) => { const l = Array.from(e.target.files ?? []); if (l.length) setFiles(l); e.target.value = ''; }} />
        </>
      ) : (
        <>
          <h3>{files.length > 1 ? tr(`${files.length} fichiers`, `${files.length} files`) : files[0].name}</h3>
          <p className="muted">{tr('Que voulez-vous en faire ?', 'What do you want to do with it?')}</p>
          <div className="drop-matches">
            {matches.slice(0, 12).map((t) => (
              <button key={t.path} type="button" className="chip-tool" onClick={() => pick(t)}><Badge tool={t} size="sm" /> {t.short?.() ?? t.title()}</button>
            ))}
          </div>
          <button className="btn btn-ghost" type="button" onClick={() => setFiles(null)}>{tr('Autre fichier', 'Another file')}</button>
        </>
      )}
      <p className="drop-foot"><span className="dot" /> {tr('0 octet envoyé · tout reste sur cet appareil', '0 bytes uploaded · everything stays on this device')}</p>
    </div>
  );
}

function Home() {
  const [recent] = useRecent();
  const [favs] = useFavorites();
  const quick = ['anonymiser-cv', 'bulletins-de-paie', 'courriers-en-serie', 'fusionner', 'compresser', 'pdf-en-word', 'signer', 'caviarder', 'calculateurs-rh', 'photos-identite', 'chiffrer-fichier'].map(toolByPath).filter((t): t is Tool => !!t);
  return (
    <div className="page">
      <section className="hero">
        <div className="hero-text">
          <div className="pills">
            <span className="pill"><span className="dot" /> {tr(`${TOOL_COUNT} outils · ${TEMPLATE_COUNT} modèles · gratuits pour toujours`, `${TOOL_COUNT} tools · ${TEMPLATE_COUNT} templates · free forever`)}</span>
            <span className="pill pill-soft">{tr('Aucun envoi · aucun compte · aucun filigrane', 'No upload · no account · no watermark')}</span>
          </div>
          <h1>{tr('La boîte à outils', 'The')} <mark>{tr('PDF et RH', 'PDF and HR')}</mark> {tr('qui reste sur votre ordinateur.', 'toolbox that stays on your computer.')}</h1>
          <p className="lead">{tr('Bulletins de paie, CV anonymes, courriers en série, contrats, dossiers du personnel : préparez vos documents RH en quelques clics. Les données de vos salariés ne quittent jamais votre appareil.', 'Payslips, anonymous CVs, mail merge, contracts, staff files: prepare your HR documents in a few clicks. Your employees’ data never leaves your device.')}</p>
          <div className="row">
            <a className="btn btn-primary btn-big" href="#/c/rh">{tr('Ouvrir l’Espace RH', 'Open the HR space')}</a>
            <a className="btn btn-big" href="#/tous">{tr(`Voir les ${TOOL_COUNT} outils`, `See all ${TOOL_COUNT} tools`)}</a>
          </div>
        </div>
        <DropAnything />
      </section>

      <div className="section-head"><h2>{tr('Accès rapide', 'Quick actions')}</h2><span className="muted small">{tr('100 % gratuit · ouverture immédiate', '100% free · instant launch')}</span></div>
      <div className="quick-chips">
        {quick.map((t) => <a key={t.path} href={`#/${t.path}`} className="qchip"><i style={{ background: catById(t.cat).color }} />{t.short?.() ?? t.title()}</a>)}
      </div>

      <div className="two-col">
        <div className="panel">
          <div className="panel-head"><h3>{tr('Utilisés récemment', 'Recently used')}</h3><a href="#/recents">{tr('Tout →', 'All →')}</a></div>
          {recent.length ? (
            <div className="mini-list">{recent.slice(0, 4).map(toolByPath).filter((t): t is Tool => !!t).map((t) => <a key={t.path} href={`#/${t.path}`}><Badge tool={t} size="sm" /> {t.title()}</a>)}</div>
          ) : <p className="muted small">{tr('Les outils que vous ouvrez apparaissent ici. Tout reste dans votre appareil.', 'Tools you open appear here. Everything stays on your device.')}</p>}
        </div>
        <div className="panel">
          <div className="panel-head"><h3>{tr('Vos favoris', 'Your favorites')}</h3><a href="#/favoris">{tr('Gérer →', 'Manage →')}</a></div>
          {favs.length ? (
            <div className="mini-list">{favs.slice(0, 4).map(toolByPath).filter((t): t is Tool => !!t).map((t) => <a key={t.path} href={`#/${t.path}`}><Badge tool={t} size="sm" /> {t.title()}</a>)}</div>
          ) : <p className="muted small">{tr('Cliquez sur l’étoile d’un outil pour l’épingler ici et dans la barre latérale.', 'Click a tool’s star to pin it here and in the sidebar.')}</p>}
        </div>
      </div>

      <div className="section-head"><h2>{tr(`${CATEGORIES.length} catégories`, `${CATEGORIES.length} categories`)}</h2><span className="muted small">{tr('Sans inscription · sans limite', 'No sign-up · no limits')}</span></div>
      <div className="cat-grid">
        {CATEGORIES.map((c) => (
          <a key={c.id} className="ccard" href={`#/c/${c.id}`}>
            <div className="tcard-top"><Num cat={c.id} /><span className="muted small">{c.id === 'modeles' ? tr(`${TEMPLATE_COUNT} modèles`, `${TEMPLATE_COUNT} templates`) : <>{toolsIn(c.id).length} {tr('outils', 'tools')}</>}</span></div>
            <h3>{c.title()}</h3>
            <p>{c.description()}</p>
          </a>
        ))}
      </div>

      <div className="section-head"><h2>{tr('Nouveautés', 'New tools')}</h2><span className="muted small">{tr(`${TOOLS.filter((t) => t.isNew).length} outils ajoutés`, `${TOOLS.filter((t) => t.isNew).length} tools added`)}</span></div>
      <div className="tgrid">{TOOLS.filter((t) => t.isNew).slice(0, 9).map((t, i) => <ToolCard key={t.path} tool={t} num={i + 1} />)}</div>
    </div>
  );
}

function CategoryPage({ id }: { id: CatId | 'tous' }) {
  const [q, setQ] = useState('');
  const [az, setAz] = useState(false);
  const c = id === 'tous' ? null : catById(id);
  let list = c ? toolsIn(c.id) : TOOLS.filter((t) => t.cat !== 'agenda');
  if (q.trim()) list = searchTools(q).filter((t) => list.includes(t));
  if (az) list = [...list].sort((a, b) => a.title().localeCompare(b.title()));
  return (
    <div className="page">
      <section className="cat-hero" style={{ background: c ? `color-mix(in srgb, ${c.color} 22%, var(--surface))` : undefined }}>
        <div className="pills">
          <span className="pill pill-num mono" style={c ? { background: c.color } : undefined}>{c ? `${c.num} / ${String(CATEGORIES.length).padStart(2, '0')} · ${toolsIn(c.id).length} ${tr('outils', 'tools')}` : `${TOOLS.filter((t) => t.cat !== 'agenda').length} ${tr('outils', 'tools')}`}</span>
          <span className="pill"><span className="dot" /> {tr('100 % gratuit · aucun envoi', '100% free · no upload')}</span>
        </div>
        <h1>{c ? c.title() : tr('Tous les outils', 'All tools')}</h1>
        <p className="lead">{c ? c.description() : tr('Tous les outils de l’application, rangés par catégorie. Ils fonctionnent tous sans connexion.', 'Every tool in the app, sorted by category. They all work offline.')}</p>
      </section>
      <div className="section-head">
        <input className="filter" value={q} placeholder={tr('Filtrer les outils…', 'Filter tools…')} onChange={(e) => setQ(e.target.value)} />
        <div className="seg">
          <button type="button" className={!az ? 'active' : ''} onClick={() => setAz(false)}>{tr('Recommandé', 'Recommended')}</button>
          <button type="button" className={az ? 'active' : ''} onClick={() => setAz(true)}>A–Z</button>
        </div>
      </div>
      {list.length ? <ToolGrid tools={list} /> : <p className="empty">{tr('Aucun outil ne correspond.', 'No tool matches.')}</p>}
    </div>
  );
}

function ListPage({ kind }: { kind: 'recents' | 'favoris' }) {
  const [recent] = useRecent();
  const [favs] = useFavorites();
  const list = (kind === 'recents' ? recent : favs).map(toolByPath).filter((t): t is Tool => !!t);
  return (
    <div className="page">
      <section className="cat-hero">
        <h1>{kind === 'recents' ? tr('Récents', 'Recent') : tr('Favoris', 'Favorites')}</h1>
        <p className="lead">{kind === 'recents' ? tr('Les derniers outils ouverts sur cet appareil.', 'The last tools opened on this device.') : tr('Vos outils épinglés avec l’étoile.', 'The tools you pinned with the star.')}</p>
      </section>
      {list.length ? <ToolGrid tools={list} /> : <p className="empty">{kind === 'recents' ? tr('Aucun outil ouvert pour l’instant.', 'No tool opened yet.') : tr('Aucun favori : cliquez sur l’étoile d’un outil.', 'No favorite yet: click a tool’s star.')}</p>}
    </div>
  );
}

function ToolPage({ tool }: { tool: Tool }) {
  const [favs, setFavs] = useFavorites();
  const fav = favs.includes(tool.path);
  useEffect(() => pushRecent(tool.path), [tool.path]);
  const C = tool.Component;
  return (
    <div className="tool-page">
      {tool.cat !== 'agenda' && <div className="tool-meta">
        <Badge tool={tool} size="lg" />
        <div className="grow">
          <div className="small strong">{catById(tool.cat).title()} · {tr('Outil local et gratuit', 'Free local tool')}</div>
        </div>
        <button type="button" className={`btn btn-icon${fav ? ' on' : ''}`} title={fav ? tr('Retirer des favoris', 'Remove from favorites') : tr('Ajouter aux favoris', 'Add to favorites')} onClick={() => setFavs(fav ? favs.filter((f) => f !== tool.path) : [...favs, tool.path])}>
          <StarIcon size={17} filled={fav} />
        </button>
        <a className="btn" href={`#/c/${tool.cat}`}>{tr('Outils similaires', 'Related')}</a>
        <span className="pill pill-ok"><span className="dot" /> {tr('100 % gratuit · hors ligne', '100% free · offline')}</span>
      </div>}
      <Suspense fallback={<p className="empty">{tr('Chargement…', 'Loading…')}</p>}><C /></Suspense>
    </div>
  );
}

export function App() {
  const route = useRoute();
  const [lang, setLangState] = useState<Lang>(getLang());
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState(false);
  const [folded, setFolded] = useState(() => localStorage.getItem('hr-side-folded') === '1');
  const toggleFold = () => setFolded((f) => { localStorage.setItem('hr-side-folded', f ? '0' : '1'); return !f; });
  const changeLang = (l: Lang) => {
    storeLang(l);
    setLangState(l);
  };
  useEffect(() => { document.title = brand(); }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
  }, [theme]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const tool = toolByPath(route);
  const crumbs = useMemo(() => {
    const c: { label: string; href?: string }[] = [{ label: tr('Accueil', 'Home'), href: '#/' }];
    if (tool && tool.cat === 'agenda') c.push({ label: tool.short?.() ?? tool.title() });
    else if (tool) c.push({ label: catById(tool.cat).title(), href: `#/c/${tool.cat}` }, { label: tool.short?.() ?? tool.title() });
    else if (route.startsWith('c/') && CATEGORIES.some((x) => x.id === route.slice(2))) c.push({ label: catById(route.slice(2) as CatId).title() });
    else if (route === 'tous') c.push({ label: tr('Tous les outils', 'All tools') });
    else if (route === 'recents') c.push({ label: tr('Récents', 'Recent') });
    else if (route === 'favoris') c.push({ label: tr('Favoris', 'Favorites') });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, lang]);

  let page;
  if (tool) page = <ToolPage key={tool.path} tool={tool} />;
  else if (route.startsWith('c/') && CATEGORIES.some((x) => x.id === route.slice(2))) page = <CategoryPage key={route} id={route.slice(2) as CatId} />;
  else if (route === 'tous') page = <CategoryPage key="tous" id="tous" />;
  else if (route === 'recents' || route === 'favoris') page = <ListPage kind={route} />;
  else page = <Home />;

  return (
    <div className={`shell${folded ? ' side-folded' : ''}`}>
      <Sidebar route={route} open={menu} onClose={() => setMenu(false)} onSearch={() => setPalette(true)} />
      <div className="main">
        <header className="topbar">
          <button type="button" className="btn btn-icon menu-toggle" aria-label="Menu" onClick={() => setMenu(true)}><MenuIcon /></button>
          <button type="button" className="btn btn-icon fold-toggle" title={folded ? tr('Afficher le menu', 'Show menu') : tr('Replier le menu', 'Hide menu')} aria-label={folded ? tr('Afficher le menu', 'Show menu') : tr('Replier le menu', 'Hide menu')} onClick={toggleFold}><PanelIcon open={!folded} /></button>
          <nav className="crumbs" aria-label={tr('Fil d’Ariane', 'Breadcrumb')}>
            {crumbs.map((c, i) => (
              <span key={i}>{i > 0 && <span className="sep">/</span>}{c.href && i < crumbs.length - 1 ? <a href={c.href}>{c.label}</a> : <span className={i === crumbs.length - 1 ? 'here' : ''}>{c.label}</span>}</span>
            ))}
          </nav>
          <button type="button" className="top-search" onClick={() => setPalette(true)}><SearchIcon /> <span>{tr('Rechercher', 'Search')}</span> <kbd>Ctrl K</kbd></button>
          <span className="pill pill-ok top-pill"><span className="dot" /> {tr('Gratuit · Local', 'Free · Local')}</span>
          <button type="button" className="btn btn-icon" title={theme === 'dark' ? tr('Thème clair', 'Light theme') : tr('Thème sombre', 'Dark theme')} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <SunIcon /> : <MoonIcon />}</button>
          <LangSwitcher lang={lang} onChange={changeLang} />
        </header>
        <UpdateBanner />
        <main key={route + lang}>{page}</main>
        <footer className="footer">
          <p><strong>{brand()}</strong> {tr(`· ${TOOL_COUNT} outils et ${TEMPLATE_COUNT} modèles gratuits qui tournent sur votre appareil : rien n’est envoyé sur internet.`, `· ${TOOL_COUNT} free tools and ${TEMPLATE_COUNT} templates that run on your device: nothing is sent over the internet.`)}</p>
          <p className="footer-links">{CATEGORIES.map((c) => <a key={c.id} href={`#/c/${c.id}`}>{c.title()} ({c.id === 'modeles' ? TEMPLATE_COUNT : toolsIn(c.id).length})</a>)}</p>
          <p className="muted small"><span className="dot" /> {tr('100 % gratuit · fonctionne hors ligne · open source', '100% free · works offline · open source')}</p>
        </footer>
      </div>
      <SavedToast />
      {palette && <Palette onClose={() => setPalette(false)} />}
    </div>
  );
}
