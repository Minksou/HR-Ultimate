import { useEffect, useMemo, useState } from 'react';
import { tr } from '../lib/i18n';
import { AiAction } from '../components/AiAction';
import { ALL_ITEMS, BUILTIN_SOURCES, matches } from '../lib/veille';

/**
 * Recherche approfondie (MAQUETTE).
 * L'utilisateur décrit un cas précis + le contexte de son entreprise.
 * - Dossier de liens, gratuit : historique de la veille, sites officiels, jurisprudence, web.
 * - Dossier rédigé par l'IA (clé de l'utilisateur) : les noms sont remplacés AVANT tout envoi,
 *   puis remis dans le dossier final, sur l'ordinateur.
 */

interface Person { name: string; role: string }
interface Context { sector: string; ccn: string; size: string; region: string }
interface Saved { id: string; date: string; question: string; ctx: Context; people: Person[] }

const K_CTX = 'hr-recherche-contexte';
const K_SAVED = 'hr-recherche-historique';
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d; } catch { return d; } };
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

/** Texte d'un fichier joint, lu sur l'ordinateur (PDF, Word, texte). */
async function extractText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) {
    const { openPdf } = await import('../lib/pdfjs');
    const { pageText } = await import('../lib/pdftext');
    const doc = await openPdf(new Uint8Array(await file.arrayBuffer()));
    const parts: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 40); i++) parts.push((await pageText(doc, i)).boxes.map((b) => b.str).join(' '));
    return parts.join('\n');
  }
  if (name.endsWith('.docx')) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
    return xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&apos;/g, '’').replace(/&quot;/g, '"');
  }
  return file.text();
}

interface Attached { name: string; size: number; words: number; text: string }

const EMPTY_CTX: Context = { sector: '', ccn: '', size: '', region: '' };
const EXAMPLE = {
  question: 'Une salariée en forfait jours demande à réduire son temps de travail pendant six mois pour accompagner un parent gravement malade. Peut-on refuser ? Quelles options avons-nous, et comment adapter son forfait ?',
  ctx: { sector: 'Conseil en informatique', ccn: 'Syntec (IDCC 1486)', size: '50 à 299 salariés', region: 'Île-de-France' },
  people: [{ name: 'Marie Dupont', role: 'Salariée' }, { name: 'Paul Martin', role: 'Manager' }],
};
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SIZES = ['Moins de 11 salariés', '11 à 49 salariés', '50 à 299 salariés', '300 salariés et plus'];

const ico = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const External = () => <svg viewBox="0 0 24 24" width={14} height={14} aria-hidden="true" {...ico}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>;
const Shield = () => <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true" {...ico}><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>;

/** Remplace les noms par « Salarié A », « Manager B »… (le tableau de correspondance reste sur l'ordinateur). */
function pseudonymize(text: string, people: Person[]) {
  const map = people.filter((p) => p.name.trim()).map((p, i) => ({ ...p, alias: `${p.role || 'Personne'} ${LETTERS[i]}` }));
  let out = text;
  for (const p of map) {
    const parts = [p.name, ...p.name.split(/\s+/).filter((w) => w.length > 2)];
    for (const part of parts) out = out.replace(new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), p.alias);
  }
  return { out, map };
}

const SEARCHES = [
  { id: 'loi', label: 'Code du travail et textes officiels', site: 'Légifrance', url: (q: string) => `https://www.legifrance.gouv.fr/search/all?query=${encodeURIComponent(q)}` },
  { id: 'juris', label: 'Jurisprudence', site: 'Cour de cassation (Judilibre)', url: (q: string) => `https://www.courdecassation.fr/recherche-judilibre?search_api_fulltext=${encodeURIComponent(q)}` },
  { id: 'fiches', label: 'Fiches pratiques officielles', site: 'Service-Public Entreprendre', url: (q: string) => `https://entreprendre.service-public.gouv.fr/recherche?keyword=${encodeURIComponent(q)}` },
  { id: 'ccn', label: 'Convention collective', site: 'Légifrance (conventions)', url: (q: string) => `https://www.legifrance.gouv.fr/search/kali?query=${encodeURIComponent(q)}` },
  { id: 'web', label: 'Le web', site: 'Recherche web', url: (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
];

/** Mots utiles de la question pour lancer les recherches. */
function keywords(q: string) {
  const stop = new Set('une un des les le la de du et en pour pendant peut on nous avons quelles quels comment est son sa ses qui que dans avec sur par mois demande'.split(' '));
  return q.toLowerCase().replace(/[^a-zà-ÿ0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !stop.has(w)).slice(0, 7).join(' ');
}

export function ResearchTool() {
  const [mode, setMode] = useState<'cas' | 'theme'>('cas');
  const [files, setFiles] = useState<Attached[]>([]);
  const [reading, setReading] = useState(false);
  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    setReading(true);
    const out: Attached[] = [];
    for (const f of Array.from(list)) {
      try { const text = await extractText(f); out.push({ name: f.name, size: f.size, words: text.split(/\s+/).filter(Boolean).length, text }); }
      catch { out.push({ name: f.name, size: f.size, words: 0, text: '' }); }
    }
    setFiles((x) => [...x, ...out]);
    setReading(false);
  };
  const [question, setQuestion] = useState('');
  const [ctx, setCtx] = useState<Context>(() => read(K_CTX, EMPTY_CTX));
  const [keepCtx, setKeepCtx] = useState(true);
  const [people, setPeople] = useState<Person[]>([]);
  const [pName, setPName] = useState('');
  const [pRole, setPRole] = useState('Salarié');
  const [where, setWhere] = useState<string[]>(['loi', 'juris', 'fiches', 'ccn', 'veille', 'web']);
  const [ran, setRan] = useState(false);
  const [ai, setAi] = useState(false);
  const [saved, setSaved] = useState<Saved[]>(() => read(K_SAVED, []));
  useEffect(() => { if (keepCtx) write(K_CTX, ctx); }, [ctx, keepCtx]);

  const kw = keywords(question);
  const ctxLine = [ctx.sector, ctx.ccn, ctx.size, ctx.region].filter(Boolean).join(' · ');
  const anon = useMemo(() => pseudonymize(`${question}${ctxLine ? `\n\nContexte : ${ctxLine}` : ''}`, people), [question, ctxLine, people]);
  const veilleHits = useMemo(() => {
    const words = kw.split(' ').filter((w) => w.length > 5 && !['travail', 'salarie', 'salariee', 'employeur'].includes(w.normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
    return words.length ? ALL_ITEMS.map((it) => ({ it, n: words.filter((w) => matches(it, w)).length })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 5).map((x) => x.it) : [];
  }, [kw]);

  const run = () => {
    if (!question.trim()) return;
    setRan(true); setAi(false);
    const entry: Saved = { id: String(Date.now()), date: new Date().toISOString().slice(0, 10), question, ctx, people };
    const next = [entry, ...saved.filter((x) => x.question !== question)].slice(0, 20);
    setSaved(next); write(K_SAVED, next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const load = (e: { question: string; ctx: Context; people: Person[] }) => { setQuestion(e.question); setCtx(e.ctx); setPeople(e.people); setRan(false); setAi(false); };
  const addPerson = () => { if (!pName.trim()) return; setPeople([...people, { name: pName.trim(), role: pRole.trim() || 'Personne' }]); setPName(''); };
  const restore = (t: string) => anon.map.reduce((acc, p) => acc.split(p.alias).join(p.name), t);

  return (
    <section className="tool tool-wide vl rs">
      <div className="vl-head">
        <h1>{tr('Recherche approfondie', 'In-depth research')}</h1><span className="pill pill-net" title={tr('Va chercher de l’information publique sur internet. Vos fichiers ne sont jamais envoyés.', 'Uses the internet for public information only.')}>{tr('Utilise internet', 'Uses the internet')}</span>
        <p className="muted">{tr('Un cas dans votre entreprise ou un thème très précis : le logiciel rassemble les textes officiels, la jurisprudence, votre convention collective et vos documents, et peut rédiger un dossier complet.', 'Research a case or a specific topic.')}</p>
      </div>
      <p className="tpl-note">{tr('Maquette : les liens de recherche fonctionnent déjà ; le dossier rédigé ci-dessous est un exemple de ce que produira l’IA.', 'Mock-up.')}</p>

      <div className="rs-layout">
        <div className="rs-form">
          <div className="seg rs-mode">
            <button type="button" className={mode === 'cas' ? 'active' : ''} onClick={() => setMode('cas')}>{tr('Un cas dans mon entreprise', 'A case')}</button>
            <button type="button" className={mode === 'theme' ? 'active' : ''} onClick={() => setMode('theme')}>{tr('Un thème précis', 'A topic')}</button>
          </div>
          <div className="rs-card">
            <div className="rs-card-head"><strong>{mode === 'cas' ? tr('Votre cas', 'Your case') : tr('Le thème', 'The topic')}</strong>{mode === 'cas' ? <button type="button" className="linklike small" onClick={() => load(EXAMPLE)}>{tr('Essayer avec un exemple', 'Try an example')}</button> : <button type="button" className="linklike small" onClick={() => setQuestion('Forfait jours : conditions de validité de la convention et suivi de la charge de travail')}>{tr('Essayer avec un exemple', 'Try an example')}</button>}</div>
            <textarea className="rs-question" rows={mode === 'cas' ? 5 : 3} value={question} placeholder={mode === 'cas' ? tr('Décrivez la situation et votre question, avec les faits et les dates importantes…', 'Describe the situation…') : tr('Ex. : travail de nuit dans le commerce, clause de non-concurrence, indemnités de grand déplacement…', 'Topic…')} onChange={(e) => setQuestion(e.target.value)} />
          </div>

          <div className="rs-card">
            <div className="rs-card-head"><strong>{tr('Documents à lire', 'Documents')}</strong><span className="muted small">{tr('PDF, Word ou texte · lus sur votre ordinateur', 'Read on your computer')}</span></div>
            <label className="rs-drop">
              <input type="file" multiple accept=".pdf,.docx,.txt" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              {reading ? tr('Lecture en cours…', 'Reading…') : tr('Ajouter un fichier : contrat, avenant, accord d’entreprise, courrier…', 'Add a file')}
            </label>
            {files.length > 0 && <ul className="rs-files">{files.map((f, i) => <li key={i}><span className="grow">{f.name}</span><span className="muted small">{f.words ? `${f.words.toLocaleString('fr-FR')} mots lus` : tr('illisible', 'unreadable')}</span><button type="button" className="vl-chip-x" aria-label={tr('Retirer', 'Remove')} onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button></li>)}</ul>}
          </div>

          {mode === 'cas' && <div className="rs-card">
            <div className="rs-card-head"><strong>{tr('Votre entreprise', 'Your company')}</strong><label className="small rs-keep"><input type="checkbox" checked={keepCtx} onChange={(e) => setKeepCtx(e.target.checked)} /> {tr('Garder pour mes prochaines recherches', 'Remember')}</label></div>
            <div className="rs-grid">
              <label className="field">{tr('Secteur d’activité', 'Sector')}<input value={ctx.sector} placeholder="Ex. : commerce de détail" onChange={(e) => setCtx({ ...ctx, sector: e.target.value })} /></label>
              <label className="field">{tr('Convention collective', 'Collective agreement')}<input value={ctx.ccn} placeholder="Ex. : Syntec (IDCC 1486)" onChange={(e) => setCtx({ ...ctx, ccn: e.target.value })} /></label>
              <label className="field">{tr('Effectif', 'Headcount')}<select value={ctx.size} onChange={(e) => setCtx({ ...ctx, size: e.target.value })}><option value="">—</option>{SIZES.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="field">{tr('Région (facultatif)', 'Region')}<input value={ctx.region} placeholder="Ex. : Alsace-Moselle" onChange={(e) => setCtx({ ...ctx, region: e.target.value })} /></label>
            </div>
          </div>}
          {mode === 'theme' && <div className="rs-card">
            <div className="rs-card-head"><strong>{tr('Convention collective (facultatif)', 'Collective agreement')}</strong></div>
            <input className="filter rs-ccn" value={ctx.ccn} placeholder="Ex. : Syntec (IDCC 1486)" onChange={(e) => setCtx({ ...ctx, ccn: e.target.value })} />
          </div>}

          {mode === 'cas' && <div className="rs-card">
            <div className="rs-card-head"><strong>{tr('Personnes concernées', 'People involved')}</strong><span className="muted small">{tr('Les noms ne quittent jamais votre ordinateur', 'Names never leave your computer')}</span></div>
            <div className="rs-people">
              {people.map((p, i) => <span key={i} className="chip-tool rs-person">{p.name} <span className="muted">· {p.role}</span><button type="button" className="vl-chip-x" aria-label={tr('Retirer', 'Remove')} onClick={() => setPeople(people.filter((_, j) => j !== i))}>×</button></span>)}
            </div>
            <div className="rs-addperson">
              <input className="filter" value={pName} placeholder={tr('Nom et prénom', 'Full name')} onChange={(e) => setPName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPerson()} />
              <input className="filter" value={pRole} placeholder={tr('Rôle', 'Role')} onChange={(e) => setPRole(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPerson()} />
              <button type="button" className="btn btn-ghost btn-sm" disabled={!pName.trim()} onClick={addPerson}>{tr('Ajouter', 'Add')}</button>
            </div>
          </div>}

          <div className="rs-card">
            <div className="rs-card-head"><strong>{tr('Où chercher', 'Where to search')}</strong></div>
            <div className="rs-where">
              {[...SEARCHES.slice(0, 4), { id: 'veille', label: 'Mes sources et l’historique des Actualités RH', site: '' }, SEARCHES[4]].map((s) => (
                <label key={s.id}><input type="checkbox" checked={where.includes(s.id)} onChange={() => setWhere(where.includes(s.id) ? where.filter((w) => w !== s.id) : [...where, s.id])} /> {s.label}</label>
              ))}
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-big rs-run" disabled={!question.trim()} onClick={run}>{tr('Lancer la recherche', 'Search')}</button>

          {saved.length > 0 && (
            <div className="rs-card">
              <div className="rs-card-head"><strong>{tr('Mes recherches', 'My searches')}</strong><span className="muted small">{tr('Gardées sur cet ordinateur', 'Kept on this computer')}</span></div>
              <ul className="rs-saved">{saved.map((e) => <li key={e.id}><button type="button" className="linklike-plain" onClick={() => load(e)}>{e.question.slice(0, 90)}{e.question.length > 90 ? '…' : ''}</button><span className="muted small">{new Date(`${e.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span></li>)}</ul>
            </div>
          )}
        </div>

        <div className="rs-result">
          {!ran ? (
            <div className="rs-empty">
              <strong>{tr('Comment ça marche', 'How it works')}</strong>
              <ol>
                <li>{tr('Décrivez votre cas et le contexte de l’entreprise.', 'Describe your case.')}</li>
                <li>{tr('Le logiciel cherche dans les textes officiels, la jurisprudence, votre convention collective, vos sources et le web : c’est gratuit.', 'The app searches official texts, case law and the web, for free.')}</li>
                <li>{tr('Si vous avez ajouté une clé IA, il peut rédiger un dossier complet avec ses sources. Les noms des personnes sont remplacés avant l’envoi.', 'With an AI key, it can write a full file.')}</li>
              </ol>
            </div>
          ) : (
            <>
              {(mode === 'cas' || anon.map.length > 0) && <div className="rs-privacy">
                <div className="rs-privacy-head"><Shield /><strong>{tr('Protection des données', 'Data protection')}</strong></div>
                {anon.map.length ? (
                  <>
                    <p className="small">{tr('Avant tout envoi à l’IA, les noms sont remplacés. La correspondance reste sur votre ordinateur :', 'Names are replaced before anything is sent:')}</p>
                    <ul className="rs-map">{anon.map.map((p) => <li key={p.alias}><span>{p.name}</span><span className="muted">→</span><strong>{p.alias}</strong></li>)}</ul>
                    <details><summary className="small">{tr('Voir le texte exact qui serait envoyé', 'See the exact text')}</summary><pre className="rs-pre">{anon.out}</pre></details>
                  </>
                ) : <p className="small">{tr('Aucun nom indiqué. Pensez à ne pas écrire de nom dans la description : ajoutez plutôt les personnes ci-contre.', 'No names entered.')}</p>}
              </div>}

              <h2 className="vl-h2">{tr('Dossier de recherche', 'Research file')} <span className="rs-free">{tr('Gratuit, sans IA', 'Free, no AI')}</span></h2>
              {files.some((f) => f.words) && (
                <div className="rs-filehits">
                  <strong className="small">{tr('Dans vos documents', 'In your documents')}</strong>
                  {files.filter((f) => f.words).map((f) => {
                    const ws = kw.split(' ').filter((w) => w.length > 4);
                    const sents = (f.text.match(/[^.!?\n]+[.!?]?/g) ?? []).filter((x) => ws.some((w) => x.toLowerCase().includes(w))).slice(0, 3);
                    return <div key={f.name} className="small"><span className="strong">{f.name}</span>{sents.length ? <ul>{sents.map((x, i) => <li key={i}>« {x.trim().slice(0, 220)} »</li>)}</ul> : <p className="muted">{tr('Aucun passage lié trouvé pour ces mots.', 'No matching passage.')}</p>}</div>;
                  })}
                </div>
              )}
              <p className="muted small">{tr(`Recherche lancée avec : « ${kw || question} »${ctx.ccn ? ` · ${ctx.ccn}` : ''}`, 'Search terms')}</p>
              <div className="rs-links">
                {SEARCHES.filter((s) => where.includes(s.id)).map((s) => {
                  const q = s.id === 'ccn' ? `${ctx.ccn} ${kw}`.trim() : s.id === 'web' ? `${kw} ${ctx.ccn} droit du travail`.trim() : kw || question;
                  return (
                    <a key={s.id} className="rs-link" href={s.url(q)} target="_blank" rel="noreferrer">
                      <span className="grow"><strong>{s.label}</strong><span className="muted small">{s.site}</span></span>
                      <span className="rs-open"><External />{tr('Ouvrir les résultats', 'Open results')}</span>
                    </a>
                  );
                })}
              </div>
              <p className="muted small">{tr('Dans la version finale, les résultats de chaque site s’afficheront directement ici, classés et dédoublonnés.', 'In the final version, results show here directly.')}</p>

              {where.includes('veille') && (
                <>
                  <h3 className="rs-h3">{tr('Dans vos Actualités RH', 'In your HR news')}</h3>
                  {veilleHits.length ? <ul className="rs-hits">{veilleHits.map((it) => <li key={it.id}><a href={it.url} target="_blank" rel="noreferrer">{it.title}</a><span className="muted small">{BUILTIN_SOURCES.find((s) => s.id === it.sourceId)?.name} · {new Date(`${it.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span></li>)}</ul> : <p className="muted small">{tr('Rien de lié dans l’historique pour l’instant.', 'Nothing related yet.')}</p>}
                </>
              )}

              <div className="rs-ai">
                <div className="rs-ai-head">
                  <div><strong>{tr('Dossier rédigé par l’IA', 'AI-written file')}</strong> <span className="rs-paid">{tr('IA incluse ou votre abonnement', 'Built-in AI or your subscription')}</span><p className="muted small">{tr('Une réponse structurée, adaptée à votre entreprise, avec chaque source citée. Pour un cas juridique difficile, votre abonnement Claude donnera le meilleur résultat.', 'Structured answer.')}</p></div>
                </div>
                <AiAction label={tr('Rédiger le dossier', 'Write the file')} onRun={() => setAi(true)} prompt={() => `Cas RH à analyser (droit du travail français). Donne les règles applicables, la jurisprudence utile, les options et une recommandation, en citant chaque source.\n\n${anon.out}`} />
                <div>
                </div>
                {ai && <AiReport restore={restore} />}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Exemple de dossier rédigé (maquette), sur le cas d'exemple. Les alias sont remis en noms réels à l'affichage. */
function AiReport({ restore }: { restore: (t: string) => string }) {
  const R = (t: string) => restore(t);
  return (
    <article className="rs-report">
      <p className="tpl-note small">{tr('Exemple de dossier, rédigé pour la maquette sur le cas d’exemple. À vérifier : ce n’est pas un avis juridique.', 'Sample.')}</p>
      <h3>{tr('En résumé', 'Summary')}</h3>
      <p>{R('La demande de Salariée A peut s’appuyer sur le congé de proche aidant, que l’employeur ne peut en principe pas refuser, et qui peut être pris à temps partiel avec votre accord [1]. Une alternative est une convention de forfait jours réduit, négociée par avenant [2].')}</p>
      <h3>{tr('Ce que disent les textes', 'What the law says')}</h3>
      <ul>
        <li>{R('Congé de proche aidant : accessible pour accompagner un proche en perte d’autonomie ou handicapé ; sa transformation en temps partiel suppose l’accord de l’employeur [1].')}</li>
        <li>{R('Pendant le congé, Salariée A peut demander l’allocation journalière du proche aidant (AJPA) versée par la CAF [3].')}</li>
        <li>{R('Forfait jours : un nombre de jours inférieur au plafond peut être convenu ; la rémunération est alors proratisée [2].')}</li>
      </ul>
      <h3>{tr('Votre convention collective', 'Your collective agreement')}</h3>
      <p>{R('Vérifiez dans la convention Syntec les règles propres aux salariés en forfait jours et aux congés pour raisons familiales [4].')}</p>
      <h3>{tr('Points d’attention', 'Watch out')}</h3>
      <ul>
        <li>{R('Répondre par écrit dans les délais prévus, en motivant un éventuel refus de temps partiel.')}</li>
        <li>{R('Prévoir avec Manager B la répartition de la charge de travail pendant la période.')}</li>
      </ul>
      <h3>{tr('Prochaines étapes', 'Next steps')}</h3>
      <ol>
        <li>{R('Recevoir Salariée A pour préciser la durée et la forme souhaitées.')}</li>
        <li>{R('Choisir entre congé de proche aidant à temps partiel et avenant de forfait réduit.')}</li>
        <li>{tr('Utiliser le modèle de courrier adapté dans Modèles › Absences et congés.', 'Use the matching template.')}</li>
      </ol>
      <h3>{tr('Sources', 'Sources')}</h3>
      <ol className="rs-sources">
        <li><a href="https://www.legifrance.gouv.fr/search/all?query=cong%C3%A9%20de%20proche%20aidant" target="_blank" rel="noreferrer">Code du travail, articles L3142-16 et suivants (congé de proche aidant) — Légifrance</a></li>
        <li><a href="https://www.legifrance.gouv.fr/search/all?query=forfait%20jours%20r%C3%A9duit" target="_blank" rel="noreferrer">Code du travail, forfait annuel en jours — Légifrance</a></li>
        <li><a href="https://entreprendre.service-public.gouv.fr/recherche?keyword=proche%20aidant" target="_blank" rel="noreferrer">Allocation journalière du proche aidant — Service-Public</a></li>
        <li><a href="https://www.legifrance.gouv.fr/search/kali?query=syntec" target="_blank" rel="noreferrer">Convention collective Syntec (IDCC 1486) — Légifrance</a></li>
      </ol>
    </article>
  );
}
