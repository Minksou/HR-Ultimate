import { useCallback, useEffect, useMemo, useState } from 'react';
import { downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';
import {
  addDays, addMonths, allDeadlines, canConnect, connectProvider, createRemoteEvent, deleteRemoteEvent, demoEvents, isEmail, openMeetLink, disconnectProvider, fetchEvents, iso, loadEmployees,
  loadRhEvents, longDate, monthTitle, newId, parseIso, providerStatus, remoteError, rhItems, saveEmployees, saveRhEvents, toIcs, today,
  type CalItem, type Employee, type Provider, type ProviderStatus, type RhEvent, type Source,
} from '../lib/agenda';

const SOURCE: Record<Source, { label: string; color: string }> = {
  outlook: { label: 'Outlook', color: 'var(--blue)' },
  google: { label: 'Gmail', color: 'var(--blue)' },
  echeance: { label: 'Échéance RH', color: 'var(--coral)' },
  rh: { label: 'Rendez-vous RH', color: 'var(--mint)' },
};
const DAYS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const hm = (d: Date) => `${d.getHours()} h${d.getMinutes() ? ' ' + String(d.getMinutes()).padStart(2, '0') : ''}`;
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Recharge les données locales quand elles changent (autre onglet, autre outil). */
function useLocal<T>(load: () => T) {
  const [v, setV] = useState(load);
  useEffect(() => {
    const on = () => setV(load());
    window.addEventListener('agenda-data', on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener('agenda-data', on);
      window.removeEventListener('storage', on);
    };
  }, [load]);
  return v;
}

/** Ouvre un modèle en pré-remplissant les infos du salarié. */
function openTemplate(path: string, e?: Employee) {
  if (e) {
    try {
      const k = 'hr-tpl-values';
      const cur = JSON.parse(sessionStorage.getItem(k) ?? '{}');
      Object.assign(cur, { prenom: e.prenom, nom: e.nom, poste: e.poste ?? '', date_embauche: e.entree, ...(e.finCdd ? { date_fin: e.finCdd } : {}) });
      sessionStorage.setItem(k, JSON.stringify(cur));
    } catch { /* tant pis */ }
  }
  window.location.hash = `#/${path}`;
}

async function saveIcs(items: CalItem[], name: string) {
  await downloadBlob(new Blob([toIcs(items)], { type: 'text/calendar' }), name, 'text/calendar');
}

function ItemDetail({ it, employees, onClose, onDelete, deleteLabel }: { it: CalItem; employees: Employee[]; onClose: () => void; onDelete?: () => void | Promise<void>; deleteLabel?: string }) {
  const emp = employees.find((e) => e.id === it.employeeId);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const remote = it.source === 'google' || it.source === 'outlook';
  const doDelete = async () => {
    if (!onDelete) return;
    if (remote && !confirm) { setConfirm(true); return; }
    setDeleting(true);
    try { await onDelete(); } finally { setDeleting(false); setConfirm(false); }
  };
  return (
    <div className="ag-detail">
      <div className="ag-detail-top">
        <span className="tag" style={{ background: SOURCE[it.source].color }}>{SOURCE[it.source].label}</span>
        <button type="button" className="btn btn-icon" aria-label={tr('Fermer', 'Close')} onClick={onClose}>×</button>
      </div>
      <h3>{it.title}</h3>
      <p className="muted">{longDate(it.start)}{!it.allDay && ` · ${hm(it.start)}${it.end ? ` – ${hm(it.end)}` : ''}`}</p>
      {it.location && <p>📍 {it.location}</p>}
      {it.meetLink && <button type="button" className="btn btn-primary btn-block" onClick={() => openMeetLink(it.meetLink!)}>{it.meetLink.includes('teams') ? tr('Rejoindre la réunion Teams', 'Join Teams meeting') : tr('Rejoindre avec Google Meet', 'Join with Google Meet')}</button>}
      {it.attendees?.length ? <p className="small"><span className="muted">{tr('Invités :', 'Guests:')}</span> {it.attendees.join(', ')}</p> : null}
      {it.detail && <p className="ag-desc">{it.detail}</p>}
      {it.templates?.length ? (
        <div className="ag-tpls">
          <span className="muted small">{tr('Modèle à utiliser :', 'Template:')}</span>
          {it.templates.map((t) => <button key={t.path} type="button" className="chip-tool tpl-chip" onClick={() => openTemplate(t.path, emp)}>{t.label} →</button>)}
        </div>
      ) : null}
      {(it.source === 'echeance' || it.source === 'rh') && (
        <button type="button" className="btn btn-ghost btn-block" onClick={() => saveIcs([it], `${it.title.replace(/[\\/:*?"<>|]/g, '-')}.ics`)}>{tr('Ajouter à mon agenda Outlook / Gmail', 'Add to my calendar')}</button>
      )}
      {onDelete && (confirm ? (
        <div className="ag-confirm">
          <span className="small">{tr(`Le supprimer aussi de ${SOURCE[it.source].label} ?`, 'Delete it from your calendar?')}</span>
          <button type="button" className="btn btn-danger" disabled={deleting} onClick={doDelete}>{deleting ? tr('Suppression…', 'Deleting…') : tr('Oui, supprimer', 'Yes, delete')}</button>
          <button type="button" className="btn btn-ghost" disabled={deleting} onClick={() => setConfirm(false)}>{tr('Annuler', 'Cancel')}</button>
        </div>
      ) : <button type="button" className="linklike" onClick={doDelete}>{deleteLabel ?? tr('Supprimer ce rendez-vous', 'Delete')}</button>)}
    </div>
  );
}

/* ───────────────────────── Mon agenda ───────────────────────── */

export function AgendaTool() {
  const [month, setMonth] = useState(() => { const t = today(); return new Date(t.getFullYear(), t.getMonth(), 1); });
  const [view, setView] = useState<'mois' | 'liste'>('mois');
  const [show, setShow] = useState<Record<Source, boolean>>({ outlook: true, google: true, echeance: true, rh: true });
  const [status, setStatus] = useState<ProviderStatus[]>([]);
  const [remote, setRemote] = useState<CalItem[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<CalItem | null>(null);
  const [reload, setReload] = useState(0);
  const employees = useLocal(loadEmployees);
  const rh = useLocal(loadRhEvents);
  const desktop = canConnect();

  const refreshStatus = useCallback(() => providerStatus().then(setStatus).catch(() => setStatus([])), []);
  useEffect(() => { refreshStatus(); }, [refreshStatus]);

  // Grille : du lundi avant le 1er au dimanche après la fin du mois
  const gridStart = addDays(month, -((month.getDay() + 6) % 7));
  const gridEnd = addDays(gridStart, 42);

  useEffect(() => {
    if (!desktop) {
      setRemote(demoEvents(month));
      return;
    }
    let stop = false;
    const connected = status.filter((s) => s.connected);
    if (!connected.length) {
      setRemote([]);
      return;
    }
    setError(null);
    Promise.all(connected.map((s) => fetchEvents(s.provider, gridStart, gridEnd).catch((e) => { setError(`${s.provider === 'google' ? 'Gmail' : 'Outlook'} : ${e}`); return [] as CalItem[]; })))
      .then((r) => { if (!stop) setRemote(r.flat()); });
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, status, desktop, reload]);

  const items = useMemo(() => [...remote, ...allDeadlines(employees), ...rhItems(rh)]
    .filter((i) => show[i.source])
    .sort((a, b) => a.start.getTime() - b.start.getTime()), [remote, employees, rh, show]);

  const connect = async (p: 'google' | 'outlook') => {
    setBusy(p);
    setError(null);
    try {
      await connectProvider(p);
      await refreshStatus();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(null);
    }
  };
  const disconnect = async (p: 'google' | 'outlook') => {
    await disconnectProvider(p);
    await refreshStatus();
  };

  // Nouveau rendez-vous RH (gardé sur cet ordinateur)
  const [draft, setDraft] = useState<RhEvent & { endTime?: string; location?: string; description?: string; guests?: string[]; meet?: boolean; reminder?: string; busy?: boolean }>({ id: '', title: '', date: iso(today()), time: '' });
  const connectedProviders = status.filter((x) => x.connected).map((x) => x.provider);
  const [target, setTarget] = useState<Provider | 'local' | ''>('');
  const dest: Provider | 'local' = target && (target === 'local' || connectedProviders.includes(target)) ? target : (connectedProviders[0] ?? 'local');
  const [adding, setAdding] = useState(false);
  const [guestInput, setGuestInput] = useState('');
  const addGuest = () => {
    const parts = guestInput.split(/[,;\s]+/).filter(Boolean);
    const ok = parts.filter(isEmail);
    if (ok.length) setDraft((d) => ({ ...d, guests: [...new Set([...(d.guests ?? []), ...ok])] }));
    setGuestInput(parts.filter((x) => !isEmail(x)).join(' '));
  };
  const [added, setAdded] = useState<string | null>(null);
  const addRh = async () => {
    if (!draft.title.trim() || !draft.date) return;
    setAdded(null);
    if (dest === 'local') {
      saveRhEvents([...rh, { id: newId(), title: draft.title.trim(), date: draft.date, time: draft.time || undefined }]);
    } else {
      setAdding(true);
      setError(null);
      try {
        await createRemoteEvent(dest, { title: draft.title.trim(), date: draft.date, time: draft.time || undefined, endTime: draft.endTime || undefined, location: draft.location, note: draft.description, attendees: [...(draft.guests ?? []), ...(isEmail(guestInput) ? [guestInput.trim()] : [])], meet: draft.meet, reminderMin: draft.reminder === 'aucun' ? null : Number(draft.reminder ?? 30), busy: draft.busy ?? true });
        setGuestInput('');
        setAdded(dest === 'google' ? tr('Ajouté à Google Agenda.', 'Added to Google Calendar.') : tr('Ajouté à Outlook.', 'Added to Outlook.'));
        setReload((n) => n + 1);
      } catch (e) {
        setError(remoteError(dest, e));
        return;
      } finally {
        setAdding(false);
      }
    }
    setDraft({ id: '', title: '', date: draft.date, time: '', reminder: draft.reminder, busy: draft.busy });
  };
  const deleteItem = (it: CalItem) => {
    if (it.source === 'rh') return () => { saveRhEvents(rh.filter((r) => `rh-${r.id}` !== it.id)); setSel(null); };
    if ((it.source === 'google' || it.source === 'outlook') && desktop) return async () => {
      setError(null);
      try {
        await deleteRemoteEvent(it);
        setRemote((l) => l.filter((x) => x.id !== it.id));
        setSel(null);
      } catch (e) {
        setError(remoteError(it.source as Provider, e));
      }
    };
    return undefined;
  };

  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const t0 = today();
  const upcoming = items.filter((i) => i.start >= t0 && i.start < addDays(t0, 14));
  const listItems = items.filter((i) => i.start >= month && i.start < addMonths(month, 1));

  const conn = (p: 'google' | 'outlook', label: string) => {
    const s = status.find((x) => x.provider === p);
    if (!desktop) return <span className="ag-conn muted">{label}</span>;
    if (s?.connected) return <span className="ag-conn on"><span className="dot" /> {label}{s.account ? ` · ${s.account}` : ''} <button type="button" className="linklike" onClick={() => disconnect(p)}>{tr('Déconnecter', 'Disconnect')}</button></span>;
    if (s && !s.available) return <span className="ag-conn muted" title={tr('Identifiant de connexion à configurer dans cette version', 'Not configured in this build')}>{label} : {tr('bientôt disponible', 'coming soon')}</span>;
    return <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => connect(p)}>{busy === p ? tr('Connexion dans le navigateur…', 'Connecting in browser…') : tr(`Connecter ${label}`, `Connect ${label}`)}</button>;
  };

  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <div className="ag-top">
            <h1>{tr('Mon agenda', 'My calendar')}</h1>
            <div className="ag-conns">{conn('outlook', 'Outlook')}{conn('google', 'Gmail')}</div>
          </div>
          {!desktop && <p className="tpl-note">{tr('Version d’essai en ligne : les rendez-vous bleus sont des exemples. Dans l’application Windows, vous connectez votre agenda Outlook ou Gmail : vous voyez vos rendez-vous et pouvez en ajouter ou en supprimer ; rien n’est stocké sur un serveur.', 'Online preview: blue events are examples.')}</p>}
          {desktop && <p className="muted small">{tr('HR Ultimate échange directement avec Google ou Microsoft, sans serveur intermédiaire : il lit votre agenda et n’y ajoute ou supprime que ce que vous demandez. La connexion est rangée dans le coffre de Windows.', 'Talks directly to Google or Microsoft, no server in between.')}</p>}
          {error && <p className="error">{error}</p>}

          <div className="ag-bar">
            <button type="button" className="btn btn-ghost" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
            <strong className="ag-month">{monthTitle(month)}</strong>
            <button type="button" className="btn btn-ghost" onClick={() => setMonth(addMonths(month, 1))}>›</button>
            <button type="button" className="btn btn-ghost" onClick={() => { const t = today(); setMonth(new Date(t.getFullYear(), t.getMonth(), 1)); }}>{tr('Aujourd’hui', 'Today')}</button>
            <span className="tpl-spacer" />
            <div className="tabs ag-tabs">
              <button type="button" className={view === 'mois' ? 'active' : ''} onClick={() => setView('mois')}>{tr('Mois', 'Month')}</button>
              <button type="button" className={view === 'liste' ? 'active' : ''} onClick={() => setView('liste')}>{tr('Liste', 'List')}</button>
            </div>
          </div>
          <div className="ag-filters">
            {(['outlook', 'echeance', 'rh'] as Source[]).map((s) => (
              <label key={s} className="check"><input type="checkbox" checked={show[s]} onChange={(e) => setShow({ ...show, [s]: e.target.checked, ...(s === 'outlook' ? { google: e.target.checked } : {}) })} />
                <span className="ag-dot" style={{ background: SOURCE[s].color }} /> {s === 'outlook' ? tr('Agenda connecté', 'Connected calendar') : SOURCE[s].label}</label>
            ))}
          </div>

          {view === 'mois' ? (
            <div className="ag-grid">
              {DAYS.map((d) => <div key={d} className="ag-dow">{d}</div>)}
              {days.map((d) => {
                const its = items.filter((i) => sameDay(i.start, d));
                return (
                  <div key={iso(d)} className={`ag-cell${d.getMonth() !== month.getMonth() ? ' out' : ''}${sameDay(d, t0) ? ' today' : ''}`}>
                    <span className="ag-num">{d.getDate()}</span>
                    {its.slice(0, 3).map((i) => (
                      <button key={i.id} type="button" className={`ag-item${i.urgent ? ' urgent' : ''}`} style={{ borderLeftColor: SOURCE[i.source].color, background: `color-mix(in srgb, ${SOURCE[i.source].color} 35%, var(--surface))` }} onClick={() => setSel(i)} title={i.title}>
                        {!i.allDay && <span className="mono">{hm(i.start)} </span>}{i.title}
                      </button>
                    ))}
                    {its.length > 3 && <button type="button" className="ag-more" onClick={() => { setView('liste'); }}>+{its.length - 3}</button>}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="ag-list">
              {!listItems.length && <p className="muted">{tr('Rien ce mois-ci.', 'Nothing this month.')}</p>}
              {listItems.map((i, k) => (
                <div key={i.id}>
                  {(k === 0 || !sameDay(listItems[k - 1].start, i.start)) && <h4 className={sameDay(i.start, t0) ? 'today' : ''}>{DAYS[(i.start.getDay() + 6) % 7]} {longDate(i.start)}</h4>}
                  <button type="button" className={`ag-row${i.urgent ? ' urgent' : ''}`} onClick={() => setSel(i)}>
                    <span className="ag-dot" style={{ background: SOURCE[i.source].color }} />
                    <span className="mono ag-time">{i.allDay ? tr('journée', 'all day') : hm(i.start)}</span>
                    <span>{i.title}{i.location && <span className="muted"> · {i.location}</span>}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="side-col">
          {sel ? (
            <ItemDetail it={sel} employees={employees} onClose={() => setSel(null)} onDelete={deleteItem(sel)} deleteLabel={sel.source === 'google' ? tr('Supprimer de Google Agenda', 'Delete from Google Calendar') : sel.source === 'outlook' ? tr('Supprimer d’Outlook', 'Delete from Outlook') : undefined} />
          ) : (
            <>
              <h2>{tr('Prochains jours', 'Next days')}</h2>
              {!upcoming.length && <p className="muted small">{tr('Rien dans les 14 prochains jours.', 'Nothing in the next 14 days.')}</p>}
              <div className="ag-upcoming">
                {upcoming.slice(0, 12).map((i) => (
                  <button key={i.id} type="button" className={`ag-row${i.urgent ? ' urgent' : ''}`} onClick={() => setSel(i)}>
                    <span className="ag-dot" style={{ background: SOURCE[i.source].color }} />
                    <span className="mono ag-time">{i.start.getDate()}/{i.start.getMonth() + 1}</span>
                    <span>{i.title}</span>
                  </button>
                ))}
              </div>
              <div className="tpl-company">
                <strong>{tr('Ajouter un rendez-vous', 'Add an appointment')}</strong>
                <label className="field">{tr('Intitulé', 'Title')}<input value={draft.title} placeholder={tr('Entretien annuel – Léa Martin', 'Annual review')} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
                <label className="field">{tr('Date', 'Date')}<input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
                <div className="ag-times">
                  <label className="field">{tr('Début (facultatif)', 'Start (optional)')}<input type="time" value={draft.time ?? ''} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></label>
                  {dest !== 'local' && <label className="field">{tr('Fin', 'End')}<input type="time" value={draft.endTime ?? ''} disabled={!draft.time} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} /></label>}
                </div>
                {dest !== 'local' && <label className="field">{tr('Lieu (facultatif)', 'Location (optional)')}<input value={draft.location ?? ''} placeholder={tr('Salle de réunion, visio…', 'Room, video call…')} onChange={(e) => setDraft({ ...draft, location: e.target.value })} /></label>}
                {dest !== 'local' && (
                  <div className="field">
                    <span>{tr('Invités (facultatif)', 'Guests (optional)')}</span>
                    {draft.guests?.length ? (
                      <div className="ag-guests">
                        {draft.guests.map((g) => <span key={g} className="chip-tool">{g} <button type="button" className="linklike" aria-label={tr('Retirer', 'Remove')} onClick={() => setDraft({ ...draft, guests: draft.guests!.filter((x) => x !== g) })}>×</button></span>)}
                      </div>
                    ) : null}
                    <input type="email" value={guestInput} placeholder={tr('adresse@exemple.fr puis Entrée', 'email then Enter')}
                      onChange={(e) => setGuestInput(e.target.value)} onBlur={addGuest}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',' || e.key === ';') { e.preventDefault(); addGuest(); } }} />
                    {(draft.guests?.length ?? 0) > 0 && <span className="muted small">{tr('Ils recevront une invitation par e-mail.', 'They will get an email invitation.')}</span>}
                  </div>
                )}
                {dest !== 'local' && (
                  <label className="check">
                    <input type="checkbox" checked={!!draft.meet} disabled={!draft.time} onChange={(e) => setDraft({ ...draft, meet: e.target.checked })} />
                    {dest === 'google' ? tr('Ajouter une visio Google Meet', 'Add Google Meet') : tr('Ajouter une réunion Teams', 'Add a Teams meeting')}
                  </label>
                )}
                {dest !== 'local' && (
                  <div className="ag-times">
                    <label className="field">{tr('Rappel', 'Reminder')}
                      <select value={draft.reminder ?? '30'} onChange={(e) => setDraft({ ...draft, reminder: e.target.value })}>
                        <option value="aucun">{tr('Aucun', 'None')}</option>
                        <option value="10">{tr('10 minutes avant', '10 min before')}</option>
                        <option value="30">{tr('30 minutes avant', '30 min before')}</option>
                        <option value="60">{tr('1 heure avant', '1 hour before')}</option>
                        <option value="1440">{tr('1 jour avant', '1 day before')}</option>
                      </select>
                    </label>
                    <label className="field">{tr('Afficher comme', 'Show as')}
                      <select value={draft.busy === false ? 'libre' : 'occupe'} onChange={(e) => setDraft({ ...draft, busy: e.target.value === 'occupe' })}>
                        <option value="occupe">{tr('Occupé', 'Busy')}</option>
                        <option value="libre">{tr('Disponible', 'Free')}</option>
                      </select>
                    </label>
                  </div>
                )}
                {dest !== 'local' && <label className="field">{tr('Description (facultatif)', 'Description (optional)')}<textarea rows={3} value={draft.description ?? ''} placeholder={tr('Ordre du jour, documents à apporter…', 'Agenda, documents to bring…')} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>}
                {connectedProviders.length > 0 && (
                  <label className="field">{tr('Ajouter dans', 'Add to')}
                    <select value={dest} onChange={(e) => setTarget(e.target.value as Provider | 'local')}>
                      {connectedProviders.includes('google') && <option value="google">{tr('Google Agenda', 'Google Calendar')}</option>}
                      {connectedProviders.includes('outlook') && <option value="outlook">Outlook</option>}
                      <option value="local">{tr('Cet ordinateur seulement', 'This computer only')}</option>
                    </select>
                  </label>
                )}
                <button type="button" className="btn btn-primary btn-block" disabled={!draft.title.trim() || adding} onClick={addRh}>{adding ? tr('Ajout en cours…', 'Adding…') : tr('Ajouter', 'Add')}</button>
                {added && <p className="small ok-text">✓ {added}</p>}
                <p className="muted small">{dest === 'local' ? tr('Gardé sur cet ordinateur uniquement.', 'Kept on this computer only.') : tr('Ajouté directement dans votre agenda : vous le retrouvez aussi sur votre téléphone.', 'Added straight to your calendar.')} {tr('Si le début est vide, le rendez-vous dure toute la journée.', 'No start time = all-day.')}</p>
              </div>
              <a className="btn btn-ghost btn-block" href="#/echeances">{tr(`Échéances RH (${employees.length} salarié${employees.length > 1 ? 's' : ''} suivi${employees.length > 1 ? 's' : ''}) →`, 'HR deadlines →')}</a>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}

/* ───────────────────────── Échéances RH ───────────────────────── */

const EMPTY: Employee = { id: '', prenom: '', nom: '', poste: '', entree: '', contrat: 'CDI', essaiMois: 2, essaiRenouvMois: 0, visiteAns: 5 };

export function DeadlinesTool() {
  const employees = useLocal(loadEmployees);
  const [form, setForm] = useState<Employee | null>(null);
  const [sel, setSel] = useState<CalItem | null>(null);
  const t0 = today();
  const all = useMemo(() => allDeadlines(employees), [employees]);
  const late = all.filter((d) => d.start < t0 && d.start >= addDays(t0, -60));
  const soon = all.filter((d) => d.start >= t0 && d.start < addDays(t0, 31));
  const later = all.filter((d) => d.start >= addDays(t0, 31) && d.start < addMonths(t0, 13));

  const save = () => {
    if (!form || !form.prenom.trim() || !parseIso(form.entree)) return;
    const e = { ...form, id: form.id || newId(), prenom: form.prenom.trim(), nom: form.nom.trim() };
    saveEmployees(form.id ? employees.map((x) => (x.id === form.id ? e : x)) : [...employees, e]);
    setForm(null);
  };

  const group = (title: string, list: CalItem[], cls = '') => list.length > 0 && (
    <>
      <h3 className={`ag-group ${cls}`}>{title} <span className="muted small">{list.length}</span></h3>
      {list.map((d) => {
        const emp = employees.find((e) => e.id === d.employeeId);
        return (
          <div key={d.id} className={`ag-deadline${d.urgent ? ' urgent' : ''}`}>
            <div className="ag-date mono">{d.start.getDate()}/{String(d.start.getMonth() + 1).padStart(2, '0')}<span>{d.start.getFullYear()}</span></div>
            <div className="ag-dbody">
              <strong>{d.title}</strong>
              <p className="muted small">{d.detail}</p>
              <div className="ag-tpls">
                {d.templates?.map((t) => <button key={t.path} type="button" className="chip-tool tpl-chip" onClick={() => openTemplate(t.path, emp)}>{t.label} →</button>)}
                <button type="button" className="linklike small" onClick={() => saveIcs([d], `${d.title.replace(/[\\/:*?"<>|]/g, '-')}.ics`)}>{tr('+ mon agenda', '+ calendar')}</button>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );

  const f = form;
  const set = (p: Partial<Employee>) => setForm((x) => (x ? { ...x, ...p } : x));

  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <div className="ag-top">
            <h1>{tr('Échéances RH', 'HR deadlines')}</h1>
            {all.length > 0 && <button type="button" className="btn btn-ghost" onClick={() => saveIcs(all.filter((d) => d.start >= t0), 'echeances-rh.ics')}>{tr('Tout ajouter à mon agenda (.ics)', 'Add all to my calendar')}</button>}
          </div>
          <p className="muted">{tr('Ajoutez les salariés à suivre : les dates de fin de période d’essai, de fin de CDD, d’entretien professionnel et de visite médicale sont calculées automatiquement, avec le bon modèle de courrier à chaque fois.', 'Add employees to follow: deadlines are computed automatically.')}</p>
          {!employees.length && (
            <div className="empty-box">
              <p>{tr('Aucun salarié suivi pour l’instant.', 'No employee followed yet.')}</p>
              <button type="button" className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}>{tr('Ajouter un salarié', 'Add an employee')}</button>
            </div>
          )}
          {group(tr('En retard', 'Overdue'), late, 'late')}
          {group(tr('Dans les 30 prochains jours', 'Next 30 days'), soon)}
          {group(tr('Plus tard (12 mois)', 'Later'), later)}
          {sel && <ItemDetail it={sel} employees={employees} onClose={() => setSel(null)} />}
          <p className="muted small tpl-disclaimer">{tr('Calculs indicatifs selon le Code du travail (cas général). Votre convention collective peut prévoir d’autres durées.', 'Indicative computations.')}</p>
        </div>

        <aside className="side-col">
          {f ? (
            <>
              <h2>{f.id ? tr('Modifier', 'Edit') : tr('Nouveau salarié', 'New employee')}</h2>
              <label className="field">{tr('Prénom', 'First name')}<input value={f.prenom} onChange={(e) => set({ prenom: e.target.value })} /></label>
              <label className="field">{tr('Nom', 'Last name')}<input value={f.nom} onChange={(e) => set({ nom: e.target.value })} /></label>
              <label className="field">{tr('Poste', 'Position')}<input value={f.poste ?? ''} onChange={(e) => set({ poste: e.target.value })} /></label>
              <label className="field">{tr('Date d’entrée', 'Start date')}<input type="date" value={f.entree} onChange={(e) => set({ entree: e.target.value })} /></label>
              <div className="field">{tr('Contrat', 'Contract')}
                <div className="tabs">{(['CDI', 'CDD'] as const).map((c) => <button key={c} type="button" className={f.contrat === c ? 'active' : ''} onClick={() => set({ contrat: c })}>{c}</button>)}</div>
              </div>
              {f.contrat === 'CDD' && <label className="field">{tr('Fin du CDD', 'End of contract')}<input type="date" value={f.finCdd ?? ''} onChange={(e) => set({ finCdd: e.target.value })} /></label>}
              <label className="field">{tr('Période d’essai (mois)', 'Probation (months)')}<input type="number" min={0} max={8} value={f.essaiMois} onChange={(e) => set({ essaiMois: Math.max(0, +e.target.value || 0) })} /></label>
              {f.essaiMois > 0 && <label className="field">{tr('Renouvellement signé (mois, 0 si non)', 'Renewal signed (months)')}<input type="number" min={0} max={8} value={f.essaiRenouvMois ?? 0} onChange={(e) => set({ essaiRenouvMois: Math.max(0, +e.target.value || 0) })} /></label>}
              <label className="field">{tr('Dernier entretien professionnel', 'Last career review')}<input type="date" value={f.dernierEntretienPro ?? ''} onChange={(e) => set({ dernierEntretienPro: e.target.value })} /></label>
              <label className="field">{tr('Dernière visite médicale', 'Last medical visit')}<input type="date" value={f.derniereVisite ?? ''} onChange={(e) => set({ derniereVisite: e.target.value })} /></label>
              <label className="field">{tr('Visite médicale tous les… (ans)', 'Medical visit every… (years)')}<input type="number" min={1} max={5} value={f.visiteAns ?? 5} onChange={(e) => set({ visiteAns: Math.min(5, Math.max(1, +e.target.value || 5)) })} /></label>
              <button type="button" className="btn btn-primary btn-block" disabled={!f.prenom.trim() || !parseIso(f.entree)} onClick={save}>{tr('Enregistrer', 'Save')}</button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => setForm(null)}>{tr('Annuler', 'Cancel')}</button>
              {f.id && <button type="button" className="linklike" onClick={() => { saveEmployees(employees.filter((x) => x.id !== f.id)); setForm(null); }}>{tr('Ne plus suivre ce salarié', 'Stop following')}</button>}
            </>
          ) : (
            <>
              <h2>{tr('Salariés suivis', 'Employees')}</h2>
              <button type="button" className="btn btn-primary btn-block" onClick={() => setForm({ ...EMPTY })}>{tr('+ Ajouter un salarié', '+ Add an employee')}</button>
              <div className="ag-emps">
                {employees.map((e) => (
                  <button key={e.id} type="button" className="ag-emp" onClick={() => setForm({ ...e })}>
                    <strong>{e.prenom} {e.nom}</strong>
                    <span className="muted small">{[e.poste, e.contrat, parseIso(e.entree) && `entré(e) le ${longDate(parseIso(e.entree)!)}`].filter(Boolean).join(' · ')}</span>
                  </button>
                ))}
              </div>
              <p className="muted small">{tr('Ces informations restent sur cet ordinateur.', 'Stays on this computer.')}</p>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
