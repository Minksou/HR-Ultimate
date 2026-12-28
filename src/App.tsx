import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { UpdateBanner } from './components/UpdateBanner';
import { LangSwitcher } from './components/LangSwitcher';
import { SavedToast } from './components/SavedToast';
import { ChevronIcon, BellIcon, CalendarIcon, ClockIcon, FolderIcon, HomeIcon, MenuIcon, MoonIcon, NewsIcon, PanelIcon, PayslipIcon, PenIcon, PeopleIcon, SearchIcon, StarIcon, SunIcon, UploadIcon, GearIcon } from './components/Icons';
import { allDeadlines, loadEmployees, loadRhEvents, rhItems } from './lib/agenda';
import { BUILTIN_SOURCES, DEMO_ITEMS } from './lib/veille';
import { Welcome } from './components/Welcome';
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

function Sidebar({ route, open, onClose, onSearch, onFold }: { route: string; open: boolean; onClose: () => void; onSearch: () => void; onFold: () => void }) {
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
        <button type="button" className="btn btn-icon fold-toggle side-fold" title={tr('Replier le menu', 'Hide menu')} aria-label={tr('Replier le menu', 'Hide menu')} onClick={onFold}><PanelIcon open /></button>
        <button type="button" className="side-search" onClick={onSearch}>
          <SearchIcon /> <span>{tr('Rechercher', 'Search')}</span> <kbd>Ctrl</kbd><kbd>K</kbd>
        </button>
        <nav className="side-nav">
          <a href="#/" className={route === '' ? 'active' : ''}><HomeIcon /> {tr('Accueil', 'Home')}</a>
          <a href="#/agenda" className={route === 'agenda' ? 'active' : ''}><CalendarIcon /> {tr('Mon agenda', 'My calendar')}</a>
          <a href="#/echeances" className={route === 'echeances' ? 'active' : ''}><BellIcon /> {tr('Échéances RH', 'HR deadlines')}</a>
          <div className="side-sub">{tr('S’informer', 'Stay informed')}</div>
          <a href="#/veille" className={route === 'veille' ? 'active' : ''}><NewsIcon /> {tr('Actualités RH', 'HR news')}</a>
          <a href="#/recherche" className={route === 'recherche' ? 'active' : ''}><SearchIcon /> {tr('Recherche approfondie', 'In-depth research')}</a>
          <div className="side-sub" />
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
          <a href="#/reglages" className={`side-settings${route.startsWith('reglages') ? ' active' : ''}`}><GearIcon /> {tr('Réglages', 'Settings')}</a>
          <span>{tr('Gratuit · open source · vos données chez vous', 'Free · open source · your data stays with you')}</span>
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

const MISSIONS: { id: string; icon: React.ReactNode; title: () => string; text: () => string; tools: string[] }[] = [
  { id: 'recruter', icon: <PeopleIcon size={20} />, title: () => tr('Recruter', 'Hire'), text: () => tr('Trier les candidatures et préparer l’arrivée.', 'Screen candidates and prepare onboarding.'), tools: ['anonymiser-cv', 'transcription', 'modeles/recrutement', 'modeles/integration', 'photos-identite'] },
  { id: 'paie', icon: <PayslipIcon size={20} />, title: () => tr('Paie et calculs', 'Payroll'), text: () => tr('Distribuer les bulletins et vérifier les montants.', 'Send payslips and check amounts.'), tools: ['bulletins-de-paie', 'calculateurs-rh', 'proteger'] },
  { id: 'rediger', icon: <PenIcon size={20} />, title: () => tr('Courriers et contrats', 'Letters and contracts'), text: () => tr('Rédiger, envoyer en série et faire signer.', 'Write, mail-merge and sign.'), tools: ['modeles/contrat', 'courriers-en-serie', 'signer', 'remplir-formulaire'] },
  { id: 'suivi', icon: <CalendarIcon size={20} />, title: () => tr('Suivi des salariés', 'Employee follow-up'), text: () => tr('Ne plus rater une fin d’essai ou une visite médicale.', 'Never miss a deadline.'), tools: ['echeances', 'agenda', 'modeles/absences', 'modeles/depart'] },
  { id: 'dossiers', icon: <FolderIcon size={20} />, title: () => tr('Dossiers du personnel', 'Staff files'), text: () => tr('Constituer, comparer et protéger les dossiers.', 'Build, compare and protect files.'), tools: ['dossier-salarie', 'caviarder', 'comparer', 'bordereau'] },
  { id: 'veille', icon: <NewsIcon size={20} />, title: () => tr('S’informer', 'Stay informed'), text: () => tr('L’actualité RH et des recherches sur vos cas précis.', 'HR news and case research.'), tools: ['veille', 'recherche', 'modeles/attestations'] },
];

const FILE_TOOLS = ['pdf-en-word', 'fusionner', 'diviser', 'compresser', 'images-en-pdf', 'pdf-en-images', 'numeroter', 'filigrane', 'pivoter', 'chiffrer-fichier'];

function nextDeadlines() {
  try {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const limit = new Date(now); limit.setDate(limit.getDate() + 45);
    return [...allDeadlines(loadEmployees()), ...rhItems(loadRhEvents())].filter((d) => d.start >= now && d.start <= limit).sort((a, b) => a.start.getTime() - b.start.getTime()).slice(0, 4);
  } catch { return []; }
}

function Home({ onSearch }: { onSearch: () => void }) {
  const [recent] = useRecent();
  const [favs] = useFavorites();
  const now = new Date();
  const hour = now.getHours();
  const dateLabel = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const deadlines = useMemo(nextDeadlines, []);
  const news = useMemo(() => [...DEMO_ITEMS].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3), []);
  const resume = [...new Set([...favs, ...recent])].map(toolByPath).filter((t): t is Tool => !!t).slice(0, 5);
  const fileTools = FILE_TOOLS.map(toolByPath).filter((t): t is Tool => !!t);
  return (
    <div className="page home">
      <section className="home-hero">
        <div className="home-date">{dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}</div>
        <h1>{hour < 18 ? tr('Bonjour', 'Hello') : tr('Bonsoir', 'Good evening')}, {tr('votre quotidien RH', 'your HR day')} <mark>{tr('simplifié', 'made simple')}</mark>.</h1>
        <p className="lead">{tr('Agenda, échéances, veille, modèles et outils : tout ce qu’il faut pour les RH, au même endroit. Vos données RH restent sur votre ordinateur, internet seulement quand vous le choisissez.', 'Calendar, deadlines, news, templates and tools in one place. Your employees’ data stays on your computer.')}</p>
        <button type="button" className="home-search" onClick={onSearch}>
          <SearchIcon /> <span className="grow">{tr('Que voulez-vous faire ? Anonymiser un CV, calculer un préavis…', 'What do you need? Anonymise a CV, compute a notice period…')}</span> <kbd>Ctrl K</kbd>
        </button>
      </section>

      <div className="home-today">
        <div className="home-tile">
          <div className="home-tile-head"><span className="home-tile-ico"><BellIcon size={18} /></span><h3>{tr('Prochaines échéances', 'Upcoming deadlines')}</h3><a href="#/echeances">{tr('Tout voir', 'See all')}</a></div>
          {deadlines.length ? (
            <ul className="home-list">{deadlines.map((d) => (
              <li key={d.id}><span className="home-when">{d.start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span><span className="grow">{d.title}</span>{d.urgent && <span className="home-urgent">{tr('Urgent', 'Urgent')}</span>}</li>
            ))}</ul>
          ) : (
            <p className="muted small">{tr('Rien dans les 45 prochains jours. Ajoutez vos salariés pour suivre les fins de période d’essai, visites médicales et entretiens.', 'Nothing in the next 45 days. Add your employees to track deadlines.')} <a href="#/echeances">{tr('Ajouter un salarié', 'Add an employee')}</a></p>
          )}
          <a className="home-tile-foot" href="#/agenda"><CalendarIcon size={16} /> {tr('Ouvrir mon agenda', 'Open my calendar')}</a>
        </div>
        <div className="home-tile">
          <div className="home-tile-head"><span className="home-tile-ico"><NewsIcon size={18} /></span><h3>{tr('Actualités RH', 'HR news')}</h3><a href="#/veille">{tr('Tout lire', 'Read all')}</a></div>
          <ul className="home-list home-news">{news.map((it) => {
            const src = BUILTIN_SOURCES.find((s) => s.id === it.sourceId);
            return <li key={it.id}><a href="#/veille"><strong>{it.title}</strong><span className="muted small">{src?.name} · {new Date(`${it.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span></a></li>;
          })}</ul>
        </div>
        <div className="home-tile">
          <div className="home-tile-head"><span className="home-tile-ico"><ClockIcon size={18} /></span><h3>{tr('Reprendre', 'Pick up')}</h3><a href="#/favoris">{tr('Favoris', 'Favorites')}</a></div>
          {resume.length ? (
            <ul className="home-list">{resume.map((t) => <li key={t.path}><a href={`#/${t.path}`} className="home-tool"><Badge tool={t} size="sm" /><span className="grow">{t.title()}</span>{favs.includes(t.path) && <StarIcon size={14} filled />}</a></li>)}</ul>
          ) : <p className="muted small">{tr('Vos outils récents et favoris apparaîtront ici.', 'Your recent and favourite tools will show here.')}</p>}
        </div>
      </div>

      <div className="section-head"><h2>{tr('Que voulez-vous faire ?', 'What do you need to do?')}</h2><a className="muted small" href="#/tous">{tr(`Voir les ${TOOL_COUNT} outils et ${TEMPLATE_COUNT} modèles`, `See all ${TOOL_COUNT} tools and ${TEMPLATE_COUNT} templates`)}</a></div>
      <div className="home-missions">
        {MISSIONS.map((m) => (
          <div key={m.id} className="home-mission">
            <div className="home-mission-head"><span className="home-tile-ico">{m.icon}</span><div><h3>{m.title()}</h3><p className="muted small">{m.text()}</p></div></div>
            <div className="home-mission-tools">
              {m.tools.map(toolByPath).filter((t): t is Tool => !!t).map((t) => <a key={t.path} href={`#/${t.path}`}><span className="grow">{t.short?.() ?? t.title()}</span><ChevronIcon /></a>)}
            </div>
          </div>
        ))}
      </div>

      <div className="section-head"><h2>{tr('Fichiers et PDF', 'Files and PDF')}</h2><span className="muted small">{tr('Convertir, assembler, alléger : les petits outils du quotidien', 'Convert, merge, shrink: everyday helpers')}</span></div>
      <div className="home-files">
        <div className="home-file-chips">
          {fileTools.map((t) => <a key={t.path} href={`#/${t.path}`} className="qchip"><i style={{ background: catById(t.cat).color }} />{t.short?.() ?? t.title()}</a>)}
          <a href="#/c/organiser" className="qchip qchip-more">{tr('Tous les outils PDF', 'All PDF tools')}</a>
        </div>
        <DropAnything />
      </div>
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
          <div className="small strong">{catById(tool.cat).title()} · {tr('Outil gratuit · vos fichiers restent sur votre PC', 'Free tool · your files stay on your PC')}</div>
        </div>
        <button type="button" className={`btn btn-icon${fav ? ' on' : ''}`} title={fav ? tr('Retirer des favoris', 'Remove from favorites') : tr('Ajouter aux favoris', 'Add to favorites')} onClick={() => setFavs(fav ? favs.filter((f) => f !== tool.path) : [...favs, tool.path])}>
          <StarIcon size={17} filled={fav} />
        </button>
        <a className="btn" href={`#/c/${tool.cat}`}>{tr('Outils similaires', 'Related')}</a>
        <span className="pill pill-ok"><span className="dot" /> {tr('Hors ligne', 'Offline')}</span>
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
    const on = (e: Event) => { if ((e as CustomEvent).detail === 'theme') setTheme(initialTheme()); };
    window.addEventListener('prefs', on);
    return () => window.removeEventListener('prefs', on);
  }, []);
  const [welcome, setWelcome] = useState(() => !localStorage.getItem('hr-welcome'));
  useEffect(() => {
    const on = () => setWelcome(true);
    window.addEventListener('show-welcome', on);
    return () => window.removeEventListener('show-welcome', on);
  }, []);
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

  const tool = toolByPath(route.startsWith('reglages/') ? 'reglages' : route);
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
  else page = <Home onSearch={() => setPalette(true)} />;

  return (
    <div className={`shell${folded ? ' side-folded' : ''}`}>
      <Sidebar route={route} open={menu} onClose={() => setMenu(false)} onSearch={() => setPalette(true)} onFold={toggleFold} />
      <div className="main">
        <header className="topbar">
          <button type="button" className="btn btn-icon menu-toggle" aria-label="Menu" onClick={() => setMenu(true)}><MenuIcon /></button>
          {folded && <button type="button" className="btn btn-icon fold-toggle" title={tr('Afficher le menu', 'Show menu')} aria-label={tr('Afficher le menu', 'Show menu')} onClick={toggleFold}><PanelIcon open={false} /></button>}
          <nav className="crumbs" aria-label={tr('Fil d’Ariane', 'Breadcrumb')}>
            {crumbs.map((c, i) => (
              <span key={i}>{i > 0 && <span className="sep">/</span>}{c.href && i < crumbs.length - 1 ? <a href={c.href}>{c.label}</a> : <span className={i === crumbs.length - 1 ? 'here' : ''}>{c.label}</span>}</span>
            ))}
          </nav>
          <button type="button" className="top-search" onClick={() => setPalette(true)}><SearchIcon /> <span>{tr('Rechercher', 'Search')}</span> <kbd>Ctrl K</kbd></button>
          <span className="pill pill-ok top-pill"><span className="dot" /> {tr('Gratuit · Vos données chez vous', 'Free · Your data stays with you')}</span>
          <button type="button" className="btn btn-icon" title={theme === 'dark' ? tr('Thème clair', 'Light theme') : tr('Thème sombre', 'Dark theme')} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <SunIcon /> : <MoonIcon />}</button>
          <LangSwitcher lang={lang} onChange={changeLang} />
        </header>
        <UpdateBanner />
        <main key={route + lang}>{page}</main>
        <footer className="footer">
          <p><strong>{brand()}</strong> {tr(`· ${TOOL_COUNT} outils et ${TEMPLATE_COUNT} modèles gratuits sur votre ordinateur. Vos données RH restent chez vous : internet seulement quand vous le choisissez (actualités, recherche, IA par abonnement).`, `· ${TOOL_COUNT} free tools and ${TEMPLATE_COUNT} templates that run on your device: nothing is sent over the internet.`)}</p>
          <p className="footer-links">{CATEGORIES.map((c) => <a key={c.id} href={`#/c/${c.id}`}>{c.title()} ({c.id === 'modeles' ? TEMPLATE_COUNT : toolsIn(c.id).length})</a>)}</p>
          <p className="muted small"><span className="dot" /> {tr('100 % gratuit · la plupart des outils marchent hors ligne · open source', '100% free · most tools work offline · open source')}</p>
        </footer>
      </div>
      <SavedToast />
      {palette && <Palette onClose={() => setPalette(false)} />}
      {welcome && <Welcome onClose={() => { localStorage.setItem('hr-welcome', '1'); setWelcome(false); }} />}
    </div>
  );
}
