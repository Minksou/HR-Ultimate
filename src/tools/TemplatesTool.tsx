import { useEffect, useMemo, useRef, useState } from 'react';
import { Privacy } from '../components/Privacy';
import { downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';
import { GROUPS, TEMPLATES, templateById, type GroupId, type Kind, type Template } from '../templates/data';
import {
  display, fieldDef, fieldsOf, fromEditable, layout, loadOverride, loadValues, plainText, resolveLines,
  saveOverride, saveValues, subjectText, textOf, toEditable, type Line, type Override, type Values,
} from '../templates/engine';
import { FIELDS, todayIso } from '../templates/fields';

const KIND: Record<Kind, string> = { mail: 'Mail', lettre: 'Lettre', document: 'Document' };
const KIND_COLOR: Record<Kind, string> = { mail: 'var(--blue)', lettre: 'var(--coral)', document: 'var(--mint)' };

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Lit l'identifiant du modèle dans l'adresse : #/modeles/<groupe>/<modele>. */
function useTemplateId(group: GroupId) {
  const read = () => {
    const parts = window.location.hash.replace(/^#\/?/, '').split('/');
    return parts[0] === 'modeles' && parts[1] === group ? parts[2] ?? null : null;
  };
  const [id, setId] = useState(read);
  useEffect(() => {
    const on = () => setId(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group]);
  return id;
}

export function TemplatesTool({ group }: { group: GroupId }) {
  const id = useTemplateId(group);
  const t = id ? templateById(id) : undefined;
  return t ? <Editor key={t.id} t={t} /> : <Library group={group} />;
}

/* ───────────────────────── Bibliothèque ───────────────────────── */

function Library({ group }: { group: GroupId }) {
  const [q, setQ] = useState('');
  const g = GROUPS.find((x) => x.id === group)!;
  const list = useMemo(() => {
    if (!q.trim()) return TEMPLATES.filter((t) => t.group === group);
    const words = fold(q).split(/\s+/).filter(Boolean);
    return TEMPLATES.filter((t) => {
      const hay = fold(`${t.title} ${t.description} ${KIND[t.kind]} ${GROUPS.find((x) => x.id === t.group)!.title}`);
      return words.every((w) => hay.includes(w));
    });
  }, [q, group]);

  return (
    <section className="tool tpl-lib">
      <h1>{q.trim() ? tr('Modèles', 'Templates') : g.title}</h1>
      <p className="lead">{tr('Choisissez un modèle, remplissez les champs dans la barre de droite : le texte se complète tout seul. Copiez-le dans votre messagerie ou enregistrez-le en PDF ou en Word.', 'Pick a template and fill in the fields on the right: the text completes itself. Copy it into your mail or save it as PDF or Word.')}</p>
      <input className="tpl-search" type="search" placeholder={tr('Rechercher parmi les 44 modèles (ex. avertissement, congés…)', 'Search the 44 templates')} value={q} onChange={(e) => setQ(e.target.value)} />
      {!q.trim() && (
        <nav className="tpl-groups">
          {GROUPS.map((x) => <a key={x.id} href={`#/modeles/${x.id}`} className={x.id === group ? 'active' : ''}>{x.title} <span className="muted">{TEMPLATES.filter((t) => t.group === x.id).length}</span></a>)}
        </nav>
      )}
      <div className="tgrid">
        {list.map((t) => {
          const edited = !!loadOverride(t.id);
          return (
            <a key={t.id} className="tcard" href={`#/modeles/${t.group}/${t.id}`}>
              <div className="tcard-top">
                <span className="tag" style={{ background: KIND_COLOR[t.kind] }}>{KIND[t.kind]}</span>
                {edited && <span className="tag tag-new">{tr('Personnalisé', 'Customized')}</span>}
              </div>
              <h3>{t.title}</h3>
              <p>{t.description}</p>
              <span className="tcard-go">{tr('Ouvrir le modèle →', 'Open template →')}</span>
            </a>
          );
        })}
        {!list.length && <p className="muted">{tr('Aucun modèle ne correspond.', 'No matching template.')}</p>}
      </div>
      <p className="muted small tpl-disclaimer">{tr('Modèles indicatifs, à adapter : votre convention collective ou un accord d’entreprise peut prévoir d’autres délais ou mentions.', 'Indicative templates: your collective agreement may require other wording.')}</p>
      <Privacy />
    </section>
  );
}

/* ───────────────────────── Éditeur ───────────────────────── */

function Editor({ t }: { t: Template }) {
  const [values, setValues] = useState<Values>(() => ({ date_courrier: todayIso(), ...loadValues() }));
  const [override, setOverride] = useState<Override | undefined>(() => loadOverride(t.id));
  const [editing, setEditing] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>>({});
  const g = GROUPS.find((x) => x.id === t.group)!;

  useEffect(() => saveValues(values), [values]);

  const keys = fieldsOf(t, override);
  const own = keys.filter((k) => !FIELDS[k]?.company);
  const company = keys.filter((k) => FIELDS[k]?.company);
  const missing = keys.filter((k) => display(k, values, t, override) === undefined);
  const [showCompany, setShowCompany] = useState(() => company.some((k) => !values[k]));

  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  const focusField = (k: string) => {
    if (FIELDS[k]?.company) setShowCompany(true);
    setTimeout(() => {
      const el = inputs.current[k];
      el?.focus();
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 30);
  };
  const say = (m: string) => {
    setFlash(m);
    setTimeout(() => setFlash(null), 2200);
  };

  const fileBase = () => {
    const who = [values.prenom, values.nom].filter(Boolean).join(' ');
    return `${t.title}${who ? ` - ${who}` : ''}`.replace(/[\\/:*?"<>|]/g, '-');
  };
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      say(what);
    } catch {
      say(tr('La copie a été refusée : sélectionnez le texte à la main.', 'Copy was refused: select the text by hand.'));
    }
  };
  const savePdf = async () => {
    setBusy(true);
    try {
      const { templatePdf } = await import('../templates/export');
      await downloadBlob(await templatePdf(t, values, override), `${fileBase()}.pdf`);
    } finally {
      setBusy(false);
    }
  };
  const saveWord = async () => {
    setBusy(true);
    try {
      const { templateDocx } = await import('../templates/export');
      await downloadBlob(await templateDocx(t, values, override), `${fileBase()}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    } finally {
      setBusy(false);
    }
  };

  const input = (k: string) => {
    const d = fieldDef(k, t, override);
    const common = {
      id: `f-${k}`,
      value: values[k] ?? (k === 'date_courrier' ? todayIso() : ''),
      onFocus: () => setActive(k),
      onBlur: () => setActive(null),
    };
    const ref = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null) => { inputs.current[k] = el; };
    let control;
    if (d.type === 'textarea') control = <textarea ref={ref} rows={3} placeholder={d.placeholder} {...common} onChange={(e) => set(k, e.target.value)} />;
    else if (d.type === 'select') {
      control = (
        <select ref={ref} {...common} onChange={(e) => set(k, e.target.value)}>
          <option value="">{tr('Choisir…', 'Choose…')}</option>
          {d.options!.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    } else {
      const type = d.type === 'date' || d.type === 'day' ? 'date' : d.type === 'time' ? 'time' : d.type === 'email' ? 'email' : d.type === 'number' ? 'number' : 'text';
      control = <input ref={ref} type={type} placeholder={d.placeholder} {...common} onChange={(e) => set(k, e.target.value)} />;
    }
    const filled = display(k, values, t, override) !== undefined;
    return (
      <label key={k} className={`field tpl-field${filled ? ' filled' : ''}`} htmlFor={`f-${k}`}>
        <span>{d.label}{filled && <span className="tpl-ok">✓</span>}</span>
        {control}
      </label>
    );
  };

  return (
    <section className="tool tool-wide">
      <div className="workspace">
        <div className="main-col">
          <div className="tpl-head">
            <a href={`#/modeles/${t.group}`} className="muted small">← {g.title}</a>
            <h1>{t.title} <span className="tag" style={{ background: KIND_COLOR[t.kind] }}>{KIND[t.kind]}</span></h1>
            {t.note && <p className="tpl-note">{t.note}</p>}
          </div>

          <div className="tpl-actions">
            {t.kind === 'mail' && <button type="button" className="btn btn-primary" onClick={() => copy(subjectText(t, values, override), tr('Objet copié', 'Subject copied'))}>{tr('Copier l’objet', 'Copy subject')}</button>}
            <button type="button" className={`btn ${t.kind === 'mail' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => copy(t.kind === 'mail' ? plainText(t, values, override).replace(/^Objet : .*\n\n/, '') : plainText(t, values, override), tr('Texte copié', 'Text copied'))}>{tr('Copier le texte', 'Copy text')}</button>
            <button type="button" className={`btn ${t.kind === 'mail' ? 'btn-ghost' : 'btn-primary'}`} disabled={busy} onClick={savePdf}>PDF</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={saveWord}>Word</button>
            <span className="tpl-spacer" />
            {!editing && <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>✎ {tr('Modifier le texte', 'Edit text')}</button>}
            {flash && <span className="tpl-flash">{flash}</span>}
          </div>

          {editing
            ? <TextEditor t={t} override={override} onCancel={() => setEditing(false)} onSave={(o) => { setOverride(o); saveOverride(t.id, o); setEditing(false); say(tr('Modèle enregistré', 'Template saved')); }} />
            : <Preview t={t} values={values} override={override} active={active} onField={focusField} />}

          {override && !editing && (
            <p className="muted small">{tr('Vous utilisez votre version personnalisée de ce modèle.', 'You are using your customized version.')}{' '}
              <button type="button" className="linklike" onClick={() => { setOverride(undefined); saveOverride(t.id, undefined); say(tr('Modèle d’origine rétabli', 'Original restored')); }}>{tr('Rétablir l’original', 'Restore original')}</button>
            </p>
          )}
        </div>

        <aside className="side-col tpl-side">
          <h2>{tr('À remplir', 'Fill in')}</h2>
          <p className="muted small tpl-progress">
            {missing.length ? tr(`${keys.length - missing.length} champ(s) sur ${keys.length} remplis. Cliquez sur un champ jaune de l’aperçu pour y aller.`, `${keys.length - missing.length} of ${keys.length} fields filled.`) : tr('Tout est rempli ✓', 'All filled ✓')}
          </p>
          {own.map(input)}
          {company.length > 0 && (
            <div className="tpl-company">
              <button type="button" className="tpl-company-toggle" onClick={() => setShowCompany((s) => !s)}>
                {showCompany ? '▾' : '▸'} {tr('Mon entreprise', 'My company')} <span className="muted small">{tr('(mémorisé)', '(remembered)')}</span>
              </button>
              {showCompany && company.map(input)}
            </div>
          )}
          <button type="button" className="btn btn-ghost btn-block" onClick={() => setValues((s) => { const n: Values = { date_courrier: todayIso() }; for (const k of Object.keys(s)) if (FIELDS[k]?.company) n[k] = s[k]; return n; })}>{tr('Vider les champs', 'Clear fields')}</button>
        </aside>
      </div>
    </section>
  );
}

/* ───────────────────────── Aperçu ───────────────────────── */

function Preview({ t, values, override, active, onField }: { t: Template; values: Values; override?: Override; active: string | null; onField: (k: string) => void }) {
  const L = layout(t, override);
  const R = (ls: Line[]) => resolveLines(ls, (k) => display(k, values, t, override), (k) => fieldDef(k, t, override).label);
  const line = (l: ReturnType<typeof R>[number], i: number) => (
    <span key={i} className="tpl-line">
      {l.map((r, j) => r.box
        ? <span key={j} className="tpl-box" />
        : r.field
          ? <button key={j} type="button" className={`tpl-f${r.empty ? ' empty' : ''}${active === r.field ? ' active' : ''}`} onClick={() => onField(r.field!)}>{r.text}</button>
          : <span key={j}>{r.text}</span>)}
      {!l.length && '\u00a0'}
    </span>
  );
  const lines = (ls: Line[]) => R(ls).map(line);

  return (
    <div className={`tpl-paper tpl-${t.kind}`}>
      {t.kind === 'mail' && L.subject && (
        <div className="tpl-mailhead"><span className="muted">{tr('Objet', 'Subject')}</span> <strong>{lines([L.subject])}</strong></div>
      )}
      {t.kind === 'lettre' && (
        <>
          <div className="tpl-sender">{lines(L.sender!)}</div>
          <div className="tpl-recipient">{lines(L.recipient!)}</div>
          <div className="tpl-date">{lines([L.dateLine!])}</div>
          {L.mention && <p className="tpl-mention">{L.mention}</p>}
          {L.subject && <p className="tpl-objet"><strong>Objet : {lines([L.subject])}</strong></p>}
        </>
      )}
      {t.kind === 'document' && L.subject && <h2 className="tpl-doctitle">{lines([L.subject])}</h2>}
      {L.blocks.map((b, i) => (b.type === 'h'
        ? <h3 key={i}>{lines(b.lines)}</h3>
        : b.type === 'li'
          ? <p key={i} className="tpl-li">{lines(b.lines)}</p>
          : <p key={i}>{lines(b.lines)}</p>))}
      {L.signature && <div className={t.kind === 'lettre' ? 'tpl-sign' : 'tpl-mailsign'}>{lines(L.signature)}</div>}
    </div>
  );
}

/* ───────────────────────── Modifier le texte ───────────────────────── */

function TextEditor({ t, override, onCancel, onSave }: { t: Template; override?: Override; onCancel: () => void; onSave: (o: Override) => void }) {
  const src = textOf(t, override);
  const [subject, setSubject] = useState(() => toEditable(src.subject, t, override));
  const [body, setBody] = useState(() => toEditable(src.body, t, override));
  const area = useRef<HTMLTextAreaElement>(null);
  const [newField, setNewField] = useState('');
  const labels = Array.from(new Set([
    ...fieldsOf(t, override).map((k) => fieldDef(k, t, override).label),
    ...['prenom', 'nom', 'civilite', 'poste', 'service', 'manager', 'date_debut', 'date_fin', 'remuneration', 'lieu_travail'].map((k) => FIELDS[k].label),
  ]));

  const insert = (label: string) => {
    const el = area.current;
    const tag = `[${label}]`;
    if (!el) return setBody((b) => b + tag);
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const next = body.slice(0, s) + tag + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = s + tag.length;
    });
  };

  const save = () => {
    const sub = fromEditable(subject, t, override);
    const bod = fromEditable(body, t, { ...(override ?? { body: '' }), extra: sub.extra });
    onSave({ subject: sub.text, body: bod.text, extra: bod.extra });
  };

  return (
    <div className="tpl-editor">
      <p className="muted small">{tr('Modifiez le texte librement. Les mots entre crochets, comme [Prénom], sont les champs remplis par la barre de droite. Pour créer un nouveau champ, écrivez simplement son nom entre crochets.', 'Edit freely. Words in brackets, like [First name], are fields.')}</p>
      {t.kind !== 'document' || subject ? (
        <label className="field">{t.kind === 'document' ? tr('Titre', 'Title') : tr('Objet', 'Subject')}
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
      ) : null}
      <div className="tpl-insert">
        <span className="muted small">{tr('Insérer un champ :', 'Insert a field:')}</span>
        {labels.map((l) => <button key={l} type="button" className="chip-tool tpl-chip" onClick={() => insert(l)}>{l}</button>)}
        <span className="tpl-newfield">
          <input placeholder={tr('Nouveau champ…', 'New field…')} value={newField} onChange={(e) => setNewField(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newField.trim()) { insert(newField.trim()); setNewField(''); } }} />
          <button type="button" className="btn btn-ghost" disabled={!newField.trim()} onClick={() => { insert(newField.trim()); setNewField(''); }}>+</button>
        </span>
      </div>
      <textarea ref={area} className="tpl-textarea" value={body} onChange={(e) => setBody(e.target.value)} spellCheck />
      <p className="muted small">{tr('Mise en forme : « ## » au début d’une ligne pour un intertitre, « - » pour une puce, « [ ] » pour une case à cocher.', 'Formatting: “## ” heading, “- ” bullet, “[ ] ” checkbox.')}</p>
      <div className="tpl-actions">
        <button type="button" className="btn btn-primary" onClick={save}>{tr('Enregistrer mon modèle', 'Save my template')}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>{tr('Annuler', 'Cancel')}</button>
      </div>
    </div>
  );
}
