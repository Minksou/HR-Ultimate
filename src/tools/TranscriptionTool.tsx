import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob } from '../lib/files';
import { tr } from '../lib/i18n';
import { AiAction } from '../components/AiAction';

/**
 * Transcription d'un entretien (MAQUETTE).
 * - Étape 1 : l'audio devient du texte, sur l'ordinateur (modèle de reconnaissance vocale gratuit,
 *   installé une fois ; dans la version finale : whisper.cpp côté Rust). Rien n'est envoyé.
 * - Étape 2 : compte rendu. « Mise au propre » gratuite, sans IA (tics de langage retirés, questions
 *   en titres, paragraphes), ou « Compte rendu IA » avec la clé de l'utilisateur (noms remplacés avant l'envoi).
 */

interface Seg { t: number; who: number; text: string }

const ico = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const Mic = () => <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true" {...ico}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>;
const Wave = () => <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true" {...ico}><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0" /></svg>;
const Shield = () => <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true" {...ico}><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Transcription d'exemple : entretien de recrutement, tel qu'un logiciel le rend (brut, avec les « euh »). */
const DEMO: Seg[] = [
  { t: 0, who: 0, text: "Bon ben bonjour, merci d'être venue. Euh donc je vous propose qu'on commence, est-ce que vous pouvez vous présenter rapidement et me parler de votre parcours ?" },
  { t: 9, who: 1, text: "Oui alors euh bonjour. Donc moi j'ai j'ai 29 ans, j'ai fait un master en gestion des ressources humaines à Lyon, et euh du coup j'ai commencé en alternance chez un cabinet de recrutement, Altea Conseil, où je suis restée trois ans." },
  { t: 24, who: 1, text: "Là-bas je faisais surtout du sourcing et des entretiens de pré-qualification, en fait sur des profils commerciaux et techniques, à peu près quinze à vingt entretiens par semaine." },
  { t: 36, who: 1, text: "Et ensuite euh depuis deux ans je suis chargée de recrutement chez un industriel, Valmeca, 400 salariés, où je gère le recrutement de A à Z sur les postes de production et de maintenance." },
  { t: 52, who: 0, text: "D'accord. Et euh qu'est-ce qui vous amène à chercher un nouveau poste aujourd'hui ?" },
  { t: 57, who: 1, text: "Alors en fait euh j'aime beaucoup ce que je fais mais euh le périmètre est assez limité. Je fais que du recrutement, et moi j'aimerais aller vers quelque chose de plus généraliste, toucher à la formation, à l'intégration, un peu au développement RH quoi." },
  { t: 72, who: 1, text: "Et votre annonce elle parle justement d'un poste de chargée RH avec une partie recrutement et une partie formation, donc ça correspond vraiment à ce que je cherche." },
  { t: 81, who: 0, text: "Très bien. Est-ce que vous pouvez me donner un exemple d'un recrutement difficile que vous avez mené, et comment vous vous y êtes prise ?" },
  { t: 89, who: 1, text: "Oui. Euh l'année dernière on cherchait un technicien de maintenance en horaires de nuit, le poste était ouvert depuis six mois, personne ne postulait. Du coup j'ai j'ai proposé de changer d'approche." },
  { t: 103, who: 1, text: "On a fait une journée portes ouvertes avec l'équipe de nuit, on a travaillé avec France Travail et deux lycées professionnels, et on a revu l'annonce avec le manager pour mettre en avant la prime et le planning. Au final on a recruté deux techniciens en sept semaines." },
  { t: 121, who: 0, text: "Ah c'est intéressant. Et euh au niveau formation, vous avez déjà une expérience ?" },
  { t: 126, who: 1, text: "Un peu, oui. Chez Valmeca j'ai repris le plan de développement des compétences quand ma collègue est partie en congé maternité, pendant cinq mois. J'ai géré les inscriptions, les relations avec l'OPCO et le suivi des habilitations électriques." },
  { t: 142, who: 1, text: "Par contre euh je n'ai jamais construit un plan complet de A à Z, c'est quelque chose que j'aimerais apprendre." },
  { t: 149, who: 0, text: "D'accord, merci pour votre honnêteté. Quels sont pour vous vos points forts et vos axes d'amélioration ?" },
  { t: 155, who: 1, text: "Mes points forts je dirais euh l'organisation et le relationnel avec les managers. J'arrive bien à les faire avancer sur les fiches de poste et les délais. Mon axe d'amélioration, c'est euh la prise de parole en public, je travaille dessus, j'ai fait une formation l'an dernier." },
  { t: 172, who: 0, text: "Très bien. Côté pratique, quelles sont vos disponibilités et vos prétentions salariales ?" },
  { t: 177, who: 1, text: "J'ai un préavis de deux mois, donc je pourrais commencer début mars. Et euh pour le salaire je suis actuellement à 36 000 euros brut annuel, j'aimerais être autour de 39 000 à 40 000." },
  { t: 190, who: 0, text: "D'accord, c'est noté. Est-ce que vous avez des questions de votre côté ?" },
  { t: 194, who: 1, text: "Oui, euh comment est organisée l'équipe RH, et est-ce qu'il y a du télétravail possible ?" },
  { t: 200, who: 0, text: "L'équipe c'est trois personnes, la responsable RH, une gestionnaire paie et le poste à pourvoir. Le télétravail c'est un jour par semaine après la période d'essai. Bon, on revient vers vous d'ici la fin de semaine prochaine. Merci beaucoup." },
  { t: 214, who: 1, text: "Merci à vous, bonne journée." },
];

// ───────────── Mise au propre, sans IA ─────────────

const FILLERS = /\b(euh+|heu+|hum+|hm+|bah|bon ben|ben|du coup|en fait|genre|tu vois|vous voyez)\b,?\s*/gi;

/** Retire les tics de langage, les mots répétés, et remet majuscule et ponctuation. */
export function cleanText(s: string) {
  let out = s.replace(FILLERS, '');
  out = out.replace(/(?<![\p{L}'’])([\p{L}'’]+)(?:\s+\1)+(?![\p{L}'’])/giu, '$1');      // « j'ai j'ai » → « j'ai »
  out = out.replace(/,?\s*quoi\s*([.?!])/gi, '$1').replace(/\s+([,.])/g, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,]+/, '').trim();
  out = out.replace(/\s*([?!:;])/g, '\u202F$1');
  out = out.replace(/([.?!]\s+)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
  if (out) out = out[0].toUpperCase() + out.slice(1);
  if (out && !/[.?!…»]$/.test(out)) out += '.';
  return out;
}

interface Block { question?: string; answers: string[]; t: number }

/** Regroupe : chaque question de l'intervieweur devient un titre, les réponses des paragraphes. */
export function structure(segs: Seg[], interviewer = 0): Block[] {
  const blocks: Block[] = [];
  let cur: Block = { answers: [], t: 0 };
  for (const s of segs) {
    const text = cleanText(s.text);
    if (!text) continue;
    if (s.who === interviewer) {
      const sentences = text.split(/(?<=[.?!])\s+/);
      const q = sentences.filter((x) => x.includes('?')).pop();
      if (q) {
        if (cur.question || cur.answers.length) blocks.push(cur);
        cur = { question: q.replace(/^((d'accord|très bien|ok|ah c'est intéressant|donc|et|alors)[.,]?\s+)+/i, '').replace(/^je vous propose qu'on commence,\s*/i, '').replace(/^\p{Ll}/u, (c) => c.toUpperCase()), answers: [], t: s.t };
        continue;
      }
      cur.answers.push(`[${tr('Intervieweur', 'Interviewer')}] ${text}`);
      continue;
    }
    const last = cur.answers.length - 1;
    if (last >= 0 && !cur.answers[last].startsWith('[') && cur.answers[last].length < 500) cur.answers[last] += ' ' + text;
    else cur.answers.push(text);
  }
  if (cur.question || cur.answers.length) blocks.push(cur);
  return blocks;
}

const TYPES = [
  { id: 'recrutement', label: 'Entretien de recrutement' },
  { id: 'annuel', label: 'Entretien annuel ou professionnel' },
  { id: 'reunion', label: 'Réunion ou CSE' },
  { id: 'libre', label: 'Autre' },
];

export function TranscriptionTool() {
  const [tab, setTab] = useState<'transcrire' | 'compte-rendu'>('transcrire');
  const [file, setFile] = useState<{ name: string; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [quality, setQuality] = useState('equilibree');
  const [speakers, setSpeakers] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [segs, setSegs] = useState<Seg[] | null>(null);
  const [names, setNames] = useState(['Recruteur', 'Candidate']);
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recErr, setRecErr] = useState('');
  const [type, setType] = useState('recrutement');
  const [view, setView] = useState<'propre' | 'ia'>('propre');
  const [aiShown, setAiShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const rec = useRef<MediaRecorder | null>(null);

  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const pick = (f: File | undefined) => { if (!f) return; setFile({ name: f.name, url: URL.createObjectURL(f) }); setSegs(null); };

  const record = async () => {
    setRecErr('');
    if (recording) { rec.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRecording(false); const b = new Blob(chunks, { type: r.mimeType }); setFile({ name: `Enregistrement du ${new Date().toLocaleDateString('fr-FR')}.webm`, url: URL.createObjectURL(b) }); setSegs(null); };
      rec.current = r; r.start(); setRecording(true);
    } catch { setRecErr(tr('Le micro n’est pas accessible ici. Dans le logiciel installé, l’enregistrement se fera directement.', 'Microphone unavailable.')); }
  };

  const transcribe = () => {
    setProgress(0);
    let p = 0;
    const id = window.setInterval(() => {
      p += 7 + Math.random() * 9;
      if (p >= 100) { window.clearInterval(id); setProgress(null); setSegs(DEMO.map((s) => ({ ...s, who: speakers ? s.who : 0 }))); return; }
      setProgress(p);
    }, 160);
  };

  const usePasted = () => {
    const lines = paste.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const who: string[] = [];
    const out: Seg[] = lines.map((l, i) => {
      const m = l.match(/^(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?([^:]{2,30}):\s*(.+)$/);
      if (m) { let k = who.indexOf(m[1].trim()); if (k < 0) { who.push(m[1].trim()); k = who.length - 1; } return { t: i * 10, who: k, text: m[2] }; }
      return { t: i * 10, who: 1, text: l };
    });
    if (who.length) setNames([...who, ...names.slice(who.length)]);
    setSegs(out); setShowPaste(false); setFile(null);
  };

  /** Transcription exportée de Teams (.vtt ou .docx) ou de Word (« Transcrire », .docx) : on garde qui parle et quand. */
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    let raw = '';
    if (f.name.toLowerCase().endsWith('.docx')) {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(await f.arrayBuffer());
      const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
      raw = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&apos;/g, '’').replace(/&quot;/g, '"');
    } else raw = await f.text();
    const toSec = (t: string) => t.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
    const who: string[] = [];
    const idx = (n: string) => { const k = who.indexOf(n); if (k >= 0) return k; who.push(n); return who.length - 1; };
    const out: Seg[] = [];
    if (/WEBVTT/.test(raw) || /-->/.test(raw)) {
      // Teams .vtt : « 00:00:03.120 --> 00:00:07.000 » puis « <v Marie Dupont>texte</v> »
      let t = 0;
      for (const line of raw.split(/\r?\n/)) {
        const tm = line.match(/^(\d{1,2}:\d{2}(?::\d{2})?)(?:\.\d+)?\s+-->/);
        if (tm) { t = toSec(tm[1]); continue; }
        const v = line.match(/^<v ([^>]+)>(.*?)(?:<\/v>)?$/);
        if (v) { const k = idx(v[1].trim()); const last = out[out.length - 1]; if (last && last.who === k) last.text += ' ' + v[2]; else out.push({ t, who: k, text: v[2] }); }
      }
    } else {
      // Teams / Word .docx : une ligne « Nom   0:03 » (ou « 00:00:03 Nom »), puis le texte
      const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let cur: Seg | null = null;
      for (const l of lines) {
        const a = l.match(/^(.{2,40}?)\s+(\d{1,2}:\d{2}(?::\d{2})?)$/) ?? null;
        const b = l.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.{2,40})$/) ?? null;
        if (a || b) { cur = { t: toSec(a ? a[2] : b![1]), who: idx((a ? a[1] : b![2]).trim()), text: '' }; out.push(cur); continue; }
        if (cur) cur.text += (cur.text ? ' ' : '') + l;
      }
    }
    const segsOk = out.filter((x) => x.text.trim());
    if (!segsOk.length) { setPaste(raw.slice(0, 20000)); setShowPaste(true); return; }
    setNames(who.length ? who : names); setSegs(segsOk); setShowPaste(false); setFile(null); setConsent(true);
  };

  const loadDemo = () => { setFile(null); setConsent(true); setSegs(DEMO); setNames(['Recruteur', 'Candidate']); };

  const blocks = useMemo(() => (segs ? structure(segs, 0) : []), [segs]);
  const rawWords = useMemo(() => (segs ?? []).reduce((n, s) => n + s.text.split(/\s+/).length, 0), [segs]);
  const cleanWords = useMemo(() => blocks.reduce((n, b) => n + [b.question ?? '', ...b.answers].join(' ').split(/\s+/).filter(Boolean).length, 0), [blocks]);
  const duration = segs?.length ? segs[segs.length - 1].t + 10 : 0;

  const rawText = () => (segs ?? []).map((s) => `[${fmt(s.t)}] ${names[s.who] ?? `Personne ${s.who + 1}`} : ${s.text}`).join('\n');
  const cleanTextAll = () => blocks.map((b) => `${b.question ? `## ${b.question}\n\n` : ''}${b.answers.join('\n\n')}`).join('\n\n');
  const current = () => (tab === 'transcrire' ? rawText() : view === 'ia' && aiShown ? AI_TEXT : cleanTextAll());

  const copy = async () => { await navigator.clipboard.writeText(current()); setCopied(true); window.setTimeout(() => setCopied(false), 1500); };
  const exportTxt = () => downloadBlob(new Blob([current()], { type: 'text/plain;charset=utf-8' }), tab === 'transcrire' ? 'transcription.txt' : 'compte-rendu.txt', 'text/plain');
  const exportDocx = async () => {
    const { Document, Packer, Paragraph, HeadingLevel, TextRun } = await import('docx');
    const paras = current().split('\n').filter((l) => l.trim()).map((l) => {
      if (l.startsWith('## ')) return new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(l.slice(3))] });
      if (l.startsWith('# ')) return new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(l.slice(2))] });
      if (l.startsWith('- ')) return new Paragraph({ bullet: { level: 0 }, children: [new TextRun(l.slice(2))] });
      return new Paragraph({ spacing: { after: 120 }, children: [new TextRun(l)] });
    });
    const blob = await Packer.toBlob(new Document({ sections: [{ children: paras }] }));
    await downloadBlob(blob, tab === 'transcrire' ? 'transcription.docx' : 'compte-rendu.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  };

  const Exports = () => (
    <div className="ts-exports">
      <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{copied ? tr('Copié', 'Copied') : tr('Copier', 'Copy')}</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={exportDocx}>Word</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={exportTxt}>{tr('Texte', 'Text')}</button>
    </div>
  );

  return (
    <section className="tool tool-wide vl rs ts">
      <div className="vl-head">
        <h1>{tr('Transcription', 'Transcription')}</h1>
        <p className="muted">{tr('Transformez l’enregistrement d’un entretien en texte, puis en compte rendu clair, point par point, à transmettre.', 'Turn an interview recording into text, then into a clear report.')}</p>
      </div>
      <p className="tpl-note">{tr('Maquette : l’audio se charge et s’écoute déjà, et la mise au propre fonctionne vraiment. Le bouton « Transcrire » affiche un entretien d’exemple ; la vraie transcription arrivera dans le logiciel installé.', 'Mock-up.')}</p>

      <div className="seg ts-tabs">
        <button type="button" className={tab === 'transcrire' ? 'active' : ''} onClick={() => setTab('transcrire')}>1. {tr('Transcription', 'Transcript')}</button>
        <button type="button" className={tab === 'compte-rendu' ? 'active' : ''} disabled={!segs} onClick={() => setTab('compte-rendu')}>2. {tr('Compte rendu', 'Report')}</button>
      </div>

      {tab === 'transcrire' && <div className="rs-layout">
        <div className="rs-form">
          <div className="rs-card">
            <div className="rs-card-head"><strong>{tr('L’enregistrement', 'Recording')}</strong><span className="muted small">MP3, M4A, WAV, OGG, MP4</span></div>
            <label className="rs-drop ts-drop">
              <input type="file" accept="audio/*,video/mp4,.m4a,.mp3,.wav,.ogg,.webm" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
              <Wave /> {tr('Choisir un fichier audio', 'Choose an audio file')}
            </label>
            <button type="button" className={`btn btn-ghost ts-rec${recording ? ' on' : ''}`} onClick={record}><Mic /> {recording ? tr('Arrêter l’enregistrement', 'Stop') : tr('Enregistrer maintenant', 'Record now')}</button>
            {recErr && <p className="small muted">{recErr}</p>}
            {file && <div className="ts-file"><strong className="small">{file.name}</strong><audio ref={audio} controls src={file.url} /></div>}
            <div className="ts-import">
              <span className="small muted">{tr('Déjà transcrit avec Teams ou Word ?', 'Already transcribed?')}</span>
              <label className="btn btn-ghost btn-sm">{tr('Importer le fichier (.vtt, .docx)', 'Import file')}<input type="file" hidden accept=".vtt,.docx,.txt" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
              <button type="button" className="linklike small" onClick={() => setShowPaste(!showPaste)}>{tr('ou coller le texte', 'or paste the text')}</button>
            </div>
            {showPaste && <>
              <textarea className="rs-question" rows={6} value={paste} placeholder={'Recruteur : Pouvez-vous vous présenter ?\nCandidat : Oui, euh…'} onChange={(e) => setPaste(e.target.value)} />
              <button type="button" className="btn btn-ghost btn-sm" disabled={!paste.trim()} onClick={usePasted}>{tr('Utiliser ce texte', 'Use this text')}</button>
            </>}
          </div>

          <div className="rs-card">
            <div className="rs-card-head"><strong>{tr('Réglages', 'Settings')}</strong></div>
            <label className="field">{tr('Précision', 'Accuracy')}
              <select value={quality} onChange={(e) => setQuality(e.target.value)}>
                <option value="rapide">{tr('Rapide (brouillon)', 'Fast')}</option>
                <option value="equilibree">{tr('Équilibrée (conseillé)', 'Balanced')}</option>
                <option value="max">{tr('Maximale (plus lent)', 'Best')}</option>
              </select>
            </label>
            <label className="rs-keep small"><input type="checkbox" checked={speakers} onChange={(e) => setSpeakers(e.target.checked)} /> {tr('Séparer les personnes qui parlent', 'Separate speakers')}</label>
            <label className="rs-keep small ts-consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> {tr('La personne enregistrée a donné son accord', 'The recorded person agreed')}</label>
          </div>

          <button type="button" className="btn btn-primary rs-run" disabled={!file || !consent || progress !== null} onClick={transcribe}>{progress !== null ? tr('Transcription en cours…', 'Transcribing…') : tr('Transcrire', 'Transcribe')}</button>
          {!file && <button type="button" className="linklike small" onClick={loadDemo}>{tr('Voir avec un entretien d’exemple', 'Try with a sample interview')}</button>}
          {file && !consent && <p className="small muted">{tr('Cochez l’accord de la personne enregistrée pour lancer la transcription.', 'Tick the consent box.')}</p>}
        </div>

        <div className="rs-result">
          <div className="rs-privacy">
            <div className="rs-privacy-head"><Shield /><strong>{tr('L’audio ne quitte pas votre ordinateur', 'Audio stays on your computer')}</strong><span className="rs-free">{tr('Gratuit, sans clé IA', 'Free')}</span></div>
            <p className="small">{tr('La reconnaissance de la voix se fait sur votre PC, avec un moteur gratuit téléchargé une seule fois. Aucun enregistrement n’est envoyé sur internet. Pratique pour la confidentialité des candidats et le RGPD.', 'Speech recognition runs on your PC.')}</p>
          </div>

          {progress !== null && <div className="ts-progress"><div style={{ width: `${progress}%` }} /><span className="small muted">{Math.round(progress)} %</span></div>}

          {!segs && progress === null && <div className="rs-empty">{tr('Choisissez un enregistrement, ou essayez avec l’entretien d’exemple. Le texte apparaîtra ici, avec l’heure de chaque passage et qui parle.', 'The transcript will appear here.')}</div>}

          {segs && <>
            <div className="ts-head">
              <div><h2>{tr('Transcription brute', 'Raw transcript')}</h2><p className="small muted">{fmt(duration)} · {rawWords.toLocaleString('fr-FR')} mots · {tr('cliquez sur un texte pour le corriger', 'click a line to fix it')}</p></div>
              <Exports />
            </div>
            {speakers && <div className="ts-names">
              <span className="small muted">{tr('Qui parle :', 'Speakers:')}</span>
              {names.slice(0, Math.max(2, new Set(segs.map((s) => s.who)).size)).map((n, i) => <input key={i} className={`filter ts-name w${i}`} value={n} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />)}
            </div>}
            <ol className="ts-lines">
              {segs.map((s, i) => <li key={i} className={`w${s.who}`}>
                <button type="button" className="ts-time" onClick={() => { if (audio.current) { audio.current.currentTime = s.t; audio.current.play(); } }}>{fmt(s.t)}</button>
                <span className="ts-who">{names[s.who] ?? `Personne ${s.who + 1}`}</span>
                <span className="ts-text" contentEditable suppressContentEditableWarning onBlur={(e) => setSegs(segs.map((x, j) => (j === i ? { ...x, text: e.currentTarget.textContent ?? '' } : x)))}>{s.text}</span>
              </li>)}
            </ol>
            <div className="ts-next">
              <span>{tr('Pas agréable à lire ? Passez au compte rendu : questions en titres, réponses nettoyées.', 'Hard to read? Go to the report.')}</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setTab('compte-rendu'); window.scrollTo({ top: 0 }); }}>{tr('Faire le compte rendu', 'Make the report')}</button>
            </div>
          </>}
        </div>
      </div>}

      {tab === 'compte-rendu' && segs && <div className="ts-report">
        <div className="ts-toolbar">
          <label className="field ts-type">{tr('Type d’entretien', 'Type')}<select value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          <div className="seg">
            <button type="button" className={view === 'propre' ? 'active' : ''} onClick={() => setView('propre')}>{tr('Mise au propre', 'Clean-up')}</button>
            <button type="button" className={view === 'ia' ? 'active' : ''} onClick={() => setView('ia')}>{tr('Compte rendu IA', 'AI report')}</button>
          </div>
          <span className="grow" />
          <Exports />
        </div>

        {view === 'propre' && <div className="ts-doc">
          <div className="ts-doc-head">
            <span className="rs-free">{tr('Gratuit, sans IA', 'Free, no AI')}</span>
            <span className="small muted">{tr(`Tics de langage et répétitions retirés : ${rawWords} → ${cleanWords} mots. Chaque question devient un titre.`, 'Filler words removed.')}</span>
          </div>
          <nav className="ts-toc">
            <strong className="small">{tr('Points abordés', 'Topics')}</strong>
            <ol>{blocks.filter((b) => b.question).map((b, i) => <li key={i}><a href={`#q${i}`} onClick={(e) => { e.preventDefault(); document.getElementById(`ts-q${i}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{b.question}</a></li>)}</ol>
          </nav>
          {(() => { let qi = -1; return blocks.map((b, i) => {
            if (b.question) qi++;
            return <section key={i} className="ts-block">
              {b.question && <h3 id={`ts-q${qi}`}><span className="ts-qtime">{fmt(b.t)}</span>{b.question}</h3>}
              {b.answers.map((a, j) => a.startsWith('[') ? <p key={j} className="ts-interviewer">{a.replace(/^\[[^\]]+\]\s*/, '')}</p> : <p key={j}>{a}</p>)}
            </section>;
          }); })()}
        </div>}

        {view === 'ia' && <div className="ts-doc">
          <div className="ts-doc-head">
            <span className="rs-paid">{tr('IA incluse ou votre abonnement', 'Built-in AI or your subscription')}</span>
            <span className="small muted">{tr('L’IA lit la transcription et rédige une synthèse à transmettre. Avec l’IA incluse, rien ne quitte votre PC. Avec Claude ou ChatGPT, les noms sont remplacés avant (« Candidate A »).', 'AI summary.')}</span>
          </div>
          {!aiShown ? <div className="rs-empty">
            <p>{tr(`Synthèse pour : ${TYPES.find((x) => x.id === type)?.label}. Rubriques : profil, parcours, motivations, compétences, points forts, points de vigilance, conditions, avis.`, 'AI summary.')}</p>
            <AiAction label={tr('Rédiger le compte rendu', 'Write the report')} onRun={() => setAiShown(true)} prompt={() => `Voici la transcription d'un entretien (${TYPES.find((x) => x.id === type)?.label}). Rédige un compte rendu à transmettre, avec les rubriques : En bref, Parcours, Motivations, Compétences démontrées, Points forts, Points de vigilance, Conditions, Avis. N'invente rien.\n\n${(segs ?? []).map((s) => `${['Recruteur', 'Candidate A'][s.who] ?? 'Personne'} : ${s.text}`).join('\n')}`} />
          </div> : <article className="ts-ai">
            <p className="tpl-note small">{tr('Résultat réel, tel quel : écrit par l’IA incluse (Qwen 3.5 4B) sur l’entretien d’exemple, en 1 minute, sur une machine comparable à un portable ordinaire. Relisez toujours avant de transmettre.', 'Sample.')}</p>
            {AI_TEXT.split('\n').map((l, i) => l.startsWith('# ') ? <h2 key={i}>{l.slice(2)}</h2> : l.startsWith('## ') ? <h3 key={i}>{l.slice(3)}</h3> : l.startsWith('- ') ? <li key={i}>{l.slice(2)}</li> : l.trim() ? <p key={i}>{l}</p> : null)}
          </article>}
        </div>}
      </div>}
    </section>
  );
}

const AI_TEXT = `# Compte rendu d'entretien : Chargée RH (recrutement et formation)
## En bref
La candidate possède un master en RH et 5 ans d'expérience cumulative, dont 3 ans en recrutement chez un cabinet et 2 ans en recrutement chez un industriel. Elle souhaite élargir son périmètre pour inclure la formation et l'intégration. Elle a démontré une capacité à résoudre un recrutement difficile en adaptant sa stratégie de sourcing.

## Parcours
- Master en gestion des ressources humaines à Lyon.
- 3 ans d'expérience en alternance chez Altea Conseil (cabinet de recrutement) en sourcing et entretiens pré-qualification.
- 2 ans d'expérience en tant que chargée de recrutement chez Valmeca (400 salariés) sur les postes de production et maintenance.

## Motivations
- Désir de quitter un périmètre de recrutement trop limité pour toucher à la formation et à l'intégration.
- L'annonce du poste correspond parfaitement à son souhait d'élargir ses missions vers le développement RH.

## Compétences démontrées
- Gestion du recrutement de A à Z sur des postes techniques et de production.
- Organisation du sourcing et gestion des entretiens.
- Réalisation d'une journée portes ouvertes et collaboration avec France Travail et des lycées professionnels.
- Gestion temporaire d'un plan de développement des compétences et suivi des habilitations.

## Points forts
- Organisation et gestion des délais avec les managers.
- Relationnel avec les managers et capacité à faire avancer les dossiers.
- Adaptabilité démontrée lors de la résolution d'un recrutement difficile.

## Points de vigilance
- N'a jamais construit un plan de formation complet de A à Z.
- Admet une prise de parole en public comme axe d'amélioration.

## Conditions (préavis, salaire, questions posées)
- Préavis : 2 mois (début de contrat prévu début mars).
- Salaire actuel : 36 000 € brut annuel.
- Salaire demandé : Autour de 39 000 € à 40 000 € brut annuel.
- Questions posées par la candidate : Organisation de l'équipe RH et possibilité de télétravail.

## Avis à transmettre
La candidate est une profils opérationnelle avec une expérience terrain solide, mais elle manque d'expérience en construction de plans de formation complets. Son profil semble adapté pour un poste où la partie recrutement est prépondérante, avec une progression possible sur la formation.
`;
