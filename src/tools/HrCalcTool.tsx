import { useState } from 'react';
import { addMonths, legalSeverance, noticeMonths, paidLeave, parseDate, seniority, workingDays } from '../lib/hrcalc';
import { tr } from '../lib/i18n';

type Tab = 'anciennete' | 'preavis' | 'indemnite' | 'conges' | 'jours';

const todayIso = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d: Date) => d.toLocaleDateString(tr('fr-FR', 'en-GB'), { day: 'numeric', month: 'long', year: 'numeric' });
const euros = (n: number) => n.toLocaleString(tr('fr-FR', 'en-GB'), { style: 'currency', currency: 'EUR' });
const span = (s: { years: number; months: number; days: number }) =>
  [s.years && tr(`${s.years} an${s.years > 1 ? 's' : ''}`, `${s.years} year${s.years > 1 ? 's' : ''}`), s.months && tr(`${s.months} mois`, `${s.months} month${s.months > 1 ? 's' : ''}`), s.days && tr(`${s.days} jour${s.days > 1 ? 's' : ''}`, `${s.days} day${s.days > 1 ? 's' : ''}`)]
    .filter(Boolean)
    .join(', ') || tr('0 jour', '0 days');

export function HrCalcTool() {
  const [tab, setTab] = useState<Tab>('anciennete');
  const tabs: [Tab, string][] = [
    ['anciennete', tr('Ancienneté', 'Seniority')],
    ['preavis', tr('Préavis', 'Notice')],
    ['indemnite', tr('Indemnité de licenciement', 'Severance pay')],
    ['conges', tr('Congés payés', 'Paid leave')],
    ['jours', tr('Jours ouvrés', 'Working days')],
  ];
  return (
    <section className="tool tool-form">
      <h1>{tr('Calculateurs RH', 'HR calculators')}</h1>
      <p className="lead">{tr('Ancienneté, préavis, indemnité légale de licenciement, congés payés et jours ouvrés, avec le détail de chaque calcul.', 'Seniority, notice, legal severance pay, paid leave and working days, with the detail of every calculation.')}</p>
      <div className="tabs calc-tabs">
        {tabs.map(([id, label]) => <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <div className="card">
        {tab === 'anciennete' && <Seniority />}
        {tab === 'preavis' && <Notice />}
        {tab === 'indemnite' && <Severance />}
        {tab === 'conges' && <Leave />}
        {tab === 'jours' && <Days />}
      </div>
      <p className="privacy"><span className="dot" /> {tr('Résultats indicatifs, selon le minimum prévu par le Code du travail. Vérifiez toujours votre convention collective et le contrat, qui peuvent être plus favorables.', 'Indicative results, based on the French Labour Code minimum. Always check your collective agreement and the contract, which may be more favourable.')}</p>
    </section>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="field grow">{label}<input type="date" value={value} onChange={(e) => onChange(e.target.value)} /></label>;
}

function Result({ big, children }: { big: string; children?: React.ReactNode }) {
  return (
    <div className="calc-result">
      <div className="calc-big">{big}</div>
      {children && <div className="muted small">{children}</div>}
    </div>
  );
}

function Seniority() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(todayIso());
  const a = parseDate(from);
  const b = parseDate(to);
  const s = a && b && b >= a ? seniority(a, b) : null;
  return (
    <>
      <div className="row"><DateField label={tr('Date d’entrée', 'Start date')} value={from} onChange={setFrom} /><DateField label={tr('Au', 'On')} value={to} onChange={setTo} /></div>
      {s && <Result big={span(s)}>{tr(`Soit ${s.totalMonths} mois complets.`, `That is ${s.totalMonths} full months.`)}</Result>}
    </>
  );
}

function Notice() {
  const [from, setFrom] = useState('');
  const [letter, setLetter] = useState(todayIso());
  const a = parseDate(from);
  const b = parseDate(letter);
  const s = a && b && b >= a ? seniority(a, b) : null;
  const m = s ? noticeMonths(s.totalMonths) : null;
  return (
    <>
      <p className="muted small">{tr('Licenciement d’un salarié en CDI, hors faute grave ou lourde.', 'Dismissal of an employee on a permanent contract, except for serious misconduct.')}</p>
      <div className="row"><DateField label={tr('Date d’entrée', 'Start date')} value={from} onChange={setFrom} /><DateField label={tr('Envoi de la lettre de licenciement', 'Dismissal letter sent on')} value={letter} onChange={setLetter} /></div>
      {s && (m === null ? (
        <Result big={tr('Selon la convention collective', 'Per the collective agreement')}>{tr(`Ancienneté : ${span(s)}. Sous 6 mois, la loi ne fixe pas de durée : voyez la convention collective ou les usages.`, `Seniority: ${span(s)}. Under 6 months, the law sets no duration: see the collective agreement or custom.`)}</Result>
      ) : (
        <Result big={tr(`${m} mois`, `${m} month${m > 1 ? 's' : ''}`)}>
          {tr(`Ancienneté : ${span(s)}. Le préavis commence à la présentation de la lettre ; à titre indicatif, à partir de la date d’envoi il se terminerait vers le ${fmtDate(addMonths(b!, m))}.`, `Seniority: ${span(s)}. Notice starts when the letter is delivered; as a guide, from the sending date it would end around ${fmtDate(addMonths(b!, m))}.`)}
          <br />{tr('6 mois à 2 ans d’ancienneté : 1 mois. 2 ans et plus : 2 mois.', '6 months to 2 years: 1 month. 2 years or more: 2 months.')}
        </Result>
      ))}
    </>
  );
}

function Severance() {
  const [from, setFrom] = useState('');
  const [letter, setLetter] = useState(todayIso());
  const [end, setEnd] = useState('');
  const [avg12, setAvg12] = useState('');
  const [avg3, setAvg3] = useState('');
  const a = parseDate(from);
  const l = parseDate(letter);
  const e = parseDate(end) ?? l;
  const num = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.')) || 0;
  const salary = Math.max(num(avg12), num(avg3));
  const atLetter = a && l && l >= a ? seniority(a, l) : null;
  const atEnd = a && e && e >= a ? seniority(a, e) : null;
  const r = atEnd && salary ? legalSeverance(salary, atEnd.years, atEnd.months) : null;
  return (
    <>
      <div className="row">
        <DateField label={tr('Date d’entrée', 'Start date')} value={from} onChange={setFrom} />
        <DateField label={tr('Envoi de la lettre', 'Letter sent on')} value={letter} onChange={setLetter} />
        <DateField label={tr('Fin du contrat (fin du préavis)', 'End of contract (end of notice)')} value={end} onChange={setEnd} />
      </div>
      <div className="row">
        <label className="field grow">{tr('Salaire brut mensuel moyen des 12 derniers mois', 'Average gross monthly pay, last 12 months')}<input inputMode="decimal" value={avg12} placeholder="2 500" onChange={(ev) => setAvg12(ev.target.value)} /></label>
        <label className="field grow">{tr('Moyenne des 3 derniers mois', 'Average of the last 3 months')}<input inputMode="decimal" value={avg3} placeholder="2 600" onChange={(ev) => setAvg3(ev.target.value)} /></label>
      </div>
      {atLetter && atLetter.totalMonths < 8 ? (
        <Result big={tr('Pas d’indemnité légale', 'No legal severance pay')}>{tr(`Ancienneté à l’envoi de la lettre : ${span(atLetter)}. Il faut au moins 8 mois ininterrompus (sauf convention plus favorable).`, `Seniority when the letter was sent: ${span(atLetter)}. At least 8 uninterrupted months are required (unless a better agreement applies).`)}</Result>
      ) : r && atEnd ? (
        <Result big={euros(r.amount)}>
          {tr(`Salaire de référence retenu : ${euros(salary)} (le plus favorable des deux). Ancienneté jusqu’à la fin du contrat : ${span(atEnd)}, soit ${r.total.toFixed(2).replace('.', ',')} années.`, `Reference pay used: ${euros(salary)} (the better of the two). Seniority to the end of the contract: ${span(atEnd)}, i.e. ${r.total.toFixed(2)} years.`)}
          <br />{tr(`1/4 de mois × ${r.upTo10.toFixed(2).replace('.', ',')} an(s) = ${euros(r.a)}`, `1/4 month × ${r.upTo10.toFixed(2)} year(s) = ${euros(r.a)}`)}
          {r.over10 > 0 && <><br />{tr(`+ 1/3 de mois × ${r.over10.toFixed(2).replace('.', ',')} an(s) au-delà de 10 ans = ${euros(r.b)}`, `+ 1/3 month × ${r.over10.toFixed(2)} year(s) beyond 10 years = ${euros(r.b)}`)}</>}
        </Result>
      ) : (
        <p className="muted small">{tr('Indiquez les dates et au moins une moyenne de salaire (primes annuelles comprises au prorata).', 'Enter the dates and at least one pay average (annual bonuses included pro rata).')}</p>
      )}
    </>
  );
}

function Leave() {
  const [months, setMonths] = useState('12');
  const m = Math.max(0, parseFloat(months.replace(',', '.')) || 0);
  const r = paidLeave(m);
  return (
    <>
      <label className="field">{tr('Mois de travail effectif sur la période de référence (1er juin – 31 mai)', 'Months actually worked in the reference period (1 June – 31 May)')}<input type="number" min={0} max={12} step={0.5} value={months} onChange={(e) => setMonths(e.target.value)} /></label>
      <Result big={tr(`${r.ouvrables} jours ouvrables`, `${r.ouvrables} working days (Mon–Sat)`)}>
        {tr(`ou ${r.ouvres} jours ouvrés (si l’entreprise décompte du lundi au vendredi). 2,5 jours ouvrables par mois, 30 au maximum, arrondi au jour supérieur.`, `or ${r.ouvres} business days (if counted Monday to Friday). 2.5 working days per month, 30 at most, rounded up.`)}
      </Result>
    </>
  );
}

function Days() {
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState('');
  const [alsace, setAlsace] = useState(false);
  const a = parseDate(from);
  const b = parseDate(to);
  const r = a && b && b >= a && (b.getTime() - a.getTime()) / 864e5 < 3700 ? workingDays(a, b, alsace) : null;
  return (
    <>
      <div className="row"><DateField label={tr('Du', 'From')} value={from} onChange={setFrom} /><DateField label={tr('Au (inclus)', 'To (included)')} value={to} onChange={setTo} /></div>
      <label className="check"><input type="checkbox" checked={alsace} onChange={(e) => setAlsace(e.target.checked)} /> {tr('Alsace-Moselle (Vendredi saint et 26 décembre)', 'Alsace-Moselle (Good Friday and 26 December)')}</label>
      {r && (
        <Result big={tr(`${r.ouvres} jours ouvrés`, `${r.ouvres} business days`)}>
          {tr(`${r.ouvrables} jours ouvrables (lundi au samedi).`, `${r.ouvrables} working days (Monday to Saturday).`)}
          {r.off.length > 0 && <><br />{tr('Jours fériés exclus : ', 'Public holidays excluded: ')}{r.off.map((o) => `${o.name} (${o.date.toLocaleDateString(tr('fr-FR', 'en-GB'))})`).join(', ')}</>}
        </Result>
      )}
    </>
  );
}
