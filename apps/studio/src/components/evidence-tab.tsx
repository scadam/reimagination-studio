'use client';

import { AlertTriangle, ArrowRight, Check, CheckCircle2, Clock, FileHeadphone, FileText, FileVideoCamera, Globe, Image as ImageIcon, Info, Lightbulb, Loader2, Play, Plus, Trash2, Upload, UserRound, Zap } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MEDIA_LIMITS, mediaType } from '@/lib/extract/media';
import { EVIDENCE_PURPOSES, type OpenQuestion } from '@/lib/model';
import { todayTime } from '@/lib/stages';
import { api } from './api';
import { ownDirection } from './direction';
import { GroundingPanel } from './grounding-panel';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { Badge, Button, cx, InlineEdit } from './ui';
import { useWorkshop } from './workshop-state';

/** A short topic before the colon reads as a heading; a trailing "(Owners: …)" becomes its own line (in any language). */
function parts(text: string) {
  const owners = /\s*[(（]\s*(?:owners?|who|ask|responsables?|propriétaires?|interlocuteurs?|personnes?|dueños?|propietarios?|担当者?|責任者|確認先|负责人|责任人|联系人)\s*[:：]\s*([^)）]+)[)）]\s*[.。]?\s*$/i.exec(text);
  let body = (owners ? text.slice(0, owners.index) : text).trim();
  const colon = body.search(/[:：]/);
  const topic = colon > 0 && colon <= 48 && !/[?？]/.test(body.slice(0, colon)) ? body.slice(0, colon).trim() : '';
  if (topic) body = body.slice(colon + 1).trim();
  return { topic, body, owners: owners?.[1] };
}

/** A textarea that grows with its text up to a limit. */
function Growing({ value, onChange, onBlur, placeholder, max = 320, min = 72, autoFocus, className }: {
  value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder?: string; max?: number; min?: number; autoFocus?: boolean; className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(max, Math.max(min, el.scrollHeight + 2))}px`;
  }, [value, max, min]);
  return (
    <textarea ref={ref} value={value} autoFocus={autoFocus} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
      className={cx('w-full resize-none rounded-lg border border-line bg-white px-2.5 py-2 text-[13px] leading-relaxed outline-none focus:border-brand', className)} />
  );
}

function Question({ n, q, onAnswer }: { n: number; q: OpenQuestion; onAnswer: (text: string) => Promise<void> }) {
  const { t, dir } = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(q.answer ?? '');
  const [saving, setSaving] = useState(false);
  const { topic, body, owners } = parts(q.text);
  const answered = Boolean(q.answer?.trim());
  // A question reads in the direction of its own words, so an English question keeps its punctuation in a Hebrew or Arabic page.
  const own = ownDirection(q.text, dir);
  const commit = async (text: string) => {
    setSaving(true);
    try { await onAnswer(text); setEditing(false); } finally { setSaving(false); }
  };
  return (
    <li className="flex gap-3">
      <span className={cx('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold', answered ? 'bg-[#E8F5EC] text-[#1A7F37]' : 'bg-brand-soft text-brand-dark')}>
        {answered ? <Check className="size-3" /> : n}
      </span>
      <div className="min-w-0 flex-1 text-[13.5px] leading-relaxed">
        {topic && <p dir={own} className={cx('font-semibold', answered ? 'text-muted' : 'text-ink')}>{topic}</p>}
        <p dir={own} className={answered ? 'line-clamp-2 text-muted' : 'text-gray-700'} title={answered ? body : undefined}>{body}</p>
        {!answered && owners && <p dir={own} className="mt-0.5 flex items-center gap-1 text-[12px] text-muted"><UserRound className="size-3 shrink-0" />{owners}</p>}
        {editing ? (
          <div className="mt-2 space-y-1.5">
            <Growing autoFocus value={draft} onChange={setDraft} placeholder={t('evidence.yourAnswer')} min={64} max={260} />
            <div className="flex gap-1.5">
              <Button size="sm" variant="primary" busy={saving} disabled={!draft.trim()} onClick={() => void commit(draft)}>{t('common.save')}</Button>
              <Button size="sm" variant="ghost" onClick={() => { setDraft(q.answer ?? ''); setEditing(false); }}>{t('common.cancel')}</Button>
              {answered && <Button size="sm" variant="ghost" className="ms-auto" onClick={() => { setDraft(''); void commit(''); }}>{t('evidence.reopen')}</Button>}
            </div>
          </div>
        ) : answered ? (
          <button onClick={() => setEditing(true)} dir={ownDirection(q.answer, dir)} className="mt-1 w-full rounded-lg bg-[#F3FAF5] px-2.5 py-1.5 text-start text-[13px] text-ink hover:bg-[#E8F5EC]" title={t('evidence.editAnswer')}>{q.answer}</button>
        ) : (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {q.affects.map((a) => <span key={a} className="rounded bg-slate-100 px-1.5 text-[10.5px] text-muted" title={a === 'case' || a === 'skills' || a === 'tools' ? t(`evidence.affects.${a}`) : undefined}>{a === 'case' || a === 'skills' || a === 'tools' ? t(`evidence.area.${a}`) : a}</span>)}
            <button onClick={() => setEditing(true)} className="ms-auto text-[12.5px] font-medium text-brand hover:underline">{t('evidence.answer')}</button>
          </div>
        )}
      </div>
    </li>
  );
}

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** The findings shown before "More". */
const FINDINGS = 4;

/** A file's icon by its type: a picture, a video, a sound recording or a document. */
function FileIcon({ type }: { type: string }) {
  const Icon = type.startsWith('image/') ? ImageIcon : type.startsWith('video/') ? FileVideoCamera : type.startsWith('audio/') ? FileHeadphone : FileText;
  return <Icon className="mt-0.5 size-4 shrink-0 text-muted" />;
}

/**
 * The Evidence tab: the workshop's files, recordings and notes with Analyse beside them, then what the evidence says and the open questions
 * to answer. Analyse reads today's process first; Do it all now goes on to the new way, the case and the skills. On a narrow screen or
 * when zoomed in, the files and Analyse come first and everything scrolls as one page, so Analyse is never covered.
 */
export function EvidenceTab() {
  const { t, f, locale, dir } = useT();
  const { workshop, reload, save, run, busy, notify, openTab } = useWorkshop();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [sending, setSending] = useState<{ name: string; percent: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const [notes, setNotes] = useState(workshop.notes);
  // Web research makes the analysis much slower, so it is asked for each time.
  const [web, setWeb] = useState(false);
  const [webInfo, setWebInfo] = useState(false);
  const [allFindings, setAllFindings] = useState(false);
  const job = busy('analyse');
  const reading = busy('media');
  useEffect(() => setNotes(workshop.notes), [workshop.notes]);
  const today = todayTime(workshop);
  const analysedAt = today ?? workshop.analysedAt;
  const questions = workshop.questions ?? [];
  const open = questions.filter((q) => !q.answer?.trim());
  const answered = questions.filter((q) => q.answer?.trim());
  const fresh = answered.some((q) => !analysedAt || (q.answeredAt ?? '') > analysedAt);
  // A recording on its way in is part of the evidence: analyse once it is text.
  const blocked = (!workshop.evidence.length && !notes.trim()) || Boolean(sending || reading);
  const minutes = (seconds: number) => new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'short' }).format(Math.max(1, Math.round(seconds / 60)));
  const answer = async (id: string, text: string) => {
    try { await save({ answer: { id, text } }); } catch (e) { notify((e as Error).message, 'error'); throw e; }
  };

  /** Sends a recording in parts, as the Studio takes it; a run then turns it into text, and the rail follows that run. */
  const sendRecording = async (file: File) => {
    if (file.size > MEDIA_LIMITS.fileBytes) {
      notify(t('error.mediaTooLarge', { name: file.name, limit: MEDIA_LIMITS.fileBytes / 1024 ** 3 }), 'error');
      return;
    }
    const step = MEDIA_LIMITS.partBytes;
    const parts = Math.max(1, Math.ceil(file.size / step));
    const send = (query: Record<string, string>, n: number) => api<{ upload?: string }>(`/api/workshops/${workshop.id}/evidence/media?${new URLSearchParams(query)}`, {
      method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file.slice(n * step, (n + 1) * step),
    });
    setSending({ name: file.name, percent: 0 });
    try {
      const { upload = '' } = await send({ name: file.name, size: String(file.size) }, 0);
      for (let n = 1; n < parts; n++) {
        setSending({ name: file.name, percent: Math.round((n / parts) * 100) });
        await send({ upload, part: String(n) }, n);
      }
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setSending(null); await reload(); }
  };

  const upload = async (files: FileList | File[]) => {
    const list = [...files];
    const recordings = list.filter((file) => mediaType(file.name));
    const documents = list.filter((file) => !mediaType(file.name));
    // The Studio reads one recording at a time.
    const free = !sending && !reading;
    if (recordings.length > (free ? 1 : 0)) notify(t('error.mediaOneAtATime'), 'error');
    if (documents.length) {
      setUploading(documents.length);
      try {
        for (const file of documents) {
          const form = new FormData();
          form.append('files', file);
          await api(`/api/workshops/${workshop.id}/evidence`, { method: 'POST', body: form });
          setUploading((n) => n - 1);
        }
      } catch (e) { notify((e as Error).message, 'error'); }
      finally { setUploading(0); await reload(); }
    }
    if (free && recordings[0]) await sendRecording(recordings[0]);
  };

  const remove = async (id: string) => {
    await api(`/api/workshops/${workshop.id}/evidence?eid=${id}`, { method: 'DELETE' });
    await reload();
  };

  const analyse = async (scope: 'today' | 'all') => {
    if (notes !== workshop.notes) await save({ notes });
    await run({ kind: 'analyse', web, scope });
  };

  const s = workshop.summary;
  const when = analysedAt ? f.dateTime(analysedAt) : '';
  return (
    <div
      className={cx('grid min-h-full grid-cols-1 lg:h-full lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]', drag && 'ring-2 ring-inset ring-brand')}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files); }}
    >
      {/* The rail: files, notes, Analyse. Below the lg breakpoint it sits above the results and the page scrolls as one. */}
      <aside className="bg-white flex flex-col border-b border-line scroll-thin lg:min-h-0 lg:overflow-y-auto lg:border-b-0 lg:border-e">
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t('evidence.files')} {workshop.evidence.length ? `· ${workshop.evidence.length}` : ''}</span>
          <Button size="sm" icon={<Plus className="size-3.5" />} title={t('evidence.kinds')} onClick={() => input.current?.click()} busy={uploading > 0}>{uploading ? `${uploading}…` : t('common.add')}</Button>
          <input ref={input} type="file" multiple hidden onChange={(e) => { const chosen = [...(e.target.files ?? [])]; e.target.value = ''; void upload(chosen); }} />
        </div>
        {sending ? (
          <p className="flex items-center gap-2 px-4 pb-2 text-xs text-muted" role="status">
            <Loader2 className="size-3.5 shrink-0 animate-spin text-brand" />
            <span className="min-w-0 truncate" title={sending.name}>{t('evidence.sending', { name: sending.name, percent: sending.percent })}</span>
          </p>
        ) : <JobLine job={reading} className="px-4 pb-2" />}
        <div className="max-h-[50vh] overflow-y-auto px-2 scroll-thin lg:max-h-none lg:min-h-24 lg:flex-1">
          {workshop.evidence.length === 0 && (
            <button onClick={() => input.current?.click()} className="m-2 flex w-[calc(100%-1rem)] flex-col items-center gap-2 rounded-lg border-2 border-dashed border-line px-3 py-6 text-sm text-muted hover:border-gray-300">
              <Upload className="size-5" />{t('evidence.drop')}
              <span className="text-[11.5px] leading-snug">{t('evidence.kinds')}</span>
            </button>
          )}
          {workshop.evidence.map((e) => (
            <div key={e.id} className="group flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-wash">
              <FileIcon type={e.type} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px]" title={e.name}>{e.name}</span>
                  {e.status === 'read' ? <CheckCircle2 className="size-3.5 shrink-0 text-green-600" /> : <span title={e.message}><AlertTriangle className="size-3.5 shrink-0 text-amber-600" /></span>}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted">
                  <span className="shrink-0"><bdi>{e.seconds !== undefined ? minutes(e.seconds) : size(e.size)}</bdi>{e.images ? ` · ${t('evidence.pictures', { count: e.images })}` : ''}</span>
                  <InlineEdit value={e.note} placeholder={t('evidence.notePlaceholder')} className="min-w-0 truncate text-[11px] text-muted" onSave={(note) => void save({ evidenceNote: { id: e.id, note } }).catch((err: Error) => notify(err.message, 'error'))} />
                </div>
                <select className="mt-1 max-w-full rounded-md border border-line bg-white px-1.5 py-1 text-xs text-body"
                  aria-label={`${t('seller.fileRole')}: ${e.name}`} value={e.purpose ?? ''}
                  onChange={(event) => void save({ evidenceNote: { id: e.id, purpose: event.target.value || null } }).catch((err: Error) => notify(err.message, 'error'))}>
                  <option value="">{t('case.driver.context')}</option>
                  {EVIDENCE_PURPOSES.filter((role) => role === 'logo' ? /\.(png|jpe?g|webp)$/i.test(e.name) :
                    role === 'template' ? /\.(docx|xlsx|pptx)$/i.test(e.name) : true).map((role) => <option key={role} value={role}>{t(`seller.role.${role}`)}</option>)}
                </select>
              </div>
              <button onClick={() => void remove(e.id)} className="rounded p-0.5 text-muted opacity-0 hover:bg-gray-100 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100" aria-label={t('common.remove')}><Trash2 className="size-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="shrink-0 space-y-2 border-t border-line p-3">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('evidence.notes')}</label>
          <Growing value={notes} onChange={setNotes} onBlur={() => notes !== workshop.notes && void save({ notes })}
            placeholder={t('evidence.notesPlaceholder')} min={72} max={280} />
          <div className="flex items-center gap-2">
            <label className={cx('flex min-w-0 flex-1 items-center gap-2 text-[13px] font-medium text-ink', job ? 'opacity-60' : 'cursor-pointer')}>
              <input type="checkbox" className="size-4 shrink-0 accent-brand" checked={web} disabled={Boolean(job)} onChange={(e) => setWeb(e.target.checked)} />
              <Globe className="size-3.5 shrink-0 text-muted" />{t('evidence.web')}
            </label>
            <button onClick={() => setWebInfo(!webInfo)} aria-expanded={webInfo} aria-label={t('common.more')} title={t('common.more')} className="shrink-0 rounded p-1 text-muted hover:bg-brand-soft hover:text-ink">
              <Info className="size-3.5" />
            </button>
          </div>
          {webInfo && <p className="text-[11.5px] leading-snug text-muted">{t('evidence.webHint')}</p>}
          {(web || webInfo) && (
            <p className={cx('flex items-start gap-1.5 text-[11.5px] leading-snug', web ? 'font-medium text-[#7A4B00]' : 'text-muted')}>
              <Clock className="mt-px size-3.5 shrink-0" />{t('evidence.webWarn')}
            </p>
          )}
          <Button variant="primary" className="w-full" icon={<Play className="size-4" />} busy={Boolean(job)} disabled={blocked} onClick={() => void analyse('today')}>
            {analysedAt ? t('evidence.reanalyse') : t('evidence.analyse')}
          </Button>
          <Button variant="ghost" size="sm" className="w-full" icon={<Zap className="size-3.5" />} disabled={blocked || Boolean(job)} onClick={() => void analyse('all')}>
            {t('evidence.doAll')}
          </Button>
          {job ? <JobLine job={job} /> : analysedAt && (
            <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-[11px] text-muted">
              {/* Only the connector runs a quick analysis: it makes no maps or case. */}
              <span>{!today && workshop.analysisDepth === 'quick' ? t('evidence.analysedQuick', { when }) : t('evidence.analysedAt', { when })}</span>
              {today && workshop.asIs && openTab && (
                <button onClick={() => openTab('today')} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                  {t('evidence.seeToday')}<ArrowRight className="size-3" />
                </button>
              )}
            </p>
          )}
        </div>
      </aside>

      {/* What the evidence says */}
      <section className="min-w-0 p-4 scroll-thin sm:p-6 lg:min-h-0 lg:overflow-y-auto">
        {s ? (
          <div className="mx-auto grid max-w-6xl gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0">
              <p dir={ownDirection(s.headline, dir)} className="text-lg font-semibold leading-snug">{s.headline}{/[.!?”"…)]$/.test(s.headline.trim()) ? '' : '…'}</p>
              <ul className="mt-4 space-y-3">
                {(allFindings ? s.bullets : s.bullets.slice(0, FINDINGS)).map((b, i) => (
                  <li key={i} dir={ownDirection(b, dir)} className="flex gap-3 text-[14px] leading-relaxed text-gray-700">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />{b}
                  </li>
                ))}
              </ul>
              {s.bullets.length > FINDINGS && (
                <button onClick={() => setAllFindings(!allFindings)} aria-expanded={allFindings} className="mt-3 text-[13px] font-medium text-brand hover:underline">
                  {allFindings ? t('common.less') : `${t('common.more')} (${s.bullets.length - FINDINGS})`}
                </button>
              )}
              {s.builtins.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-1.5">{s.builtins.map((b) => <Badge key={b} tone="blue">{b}</Badge>)}</div>
              )}
              {workshop.grounding && <GroundingPanel grounding={workshop.grounding} />}
            </div>
            {questions.length > 0 && (
              <div className="surface self-start rounded-2xl p-4 xl:sticky xl:top-0">
                <div className="mb-3 flex items-center gap-2">
                  <Lightbulb className="size-4 text-amber-700" />
                  <h3 className="eyebrow">{t('evidence.openQuestions')}</h3>
                  <span className="ms-auto rounded-full bg-brand-soft px-2 text-[11px] font-semibold text-brand-dark" title={t('evidence.openAnswered', { open: open.length, answered: answered.length })}>
                    {open.length}{answered.length ? ` · ${t('evidence.answered', { count: answered.length })}` : ''}
                  </span>
                </div>
                {open.length > 0
                  ? <ol className="space-y-3.5">{open.map((q, i) => <Question key={q.id} n={i + 1} q={q} onAnswer={(text) => answer(q.id, text)} />)}</ol>
                  : <p className="flex items-center gap-2 text-[13px] text-muted"><CheckCircle2 className="size-4 text-green-600" />{t('evidence.nothingOpen')}</p>}
                {answered.length > 0 && (
                  <ol className="mt-4 space-y-3 border-t border-line pt-3">{answered.map((q, i) => <Question key={q.id} n={i + 1} q={q} onAnswer={(text) => answer(q.id, text)} />)}</ol>
                )}
                <p className={cx('mt-4 border-t border-line pt-3 text-[11.5px]', fresh ? 'font-medium text-brand' : 'text-muted')}>
                  {fresh ? t('evidence.useAnswers') : t('evidence.answersStay')}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-4 text-center text-muted lg:h-full">
            <Upload className="size-8" />
            <p className="text-sm">{t('evidence.empty')}</p>
            {/* The plugin itself is on the Downloads tab. */}
            {openTab && (
              <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[12.5px]">
                {t('plugin.cardTitle')}
                <button onClick={() => openTab('downloads')} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                  {t('evidence.getPlugin')}<ArrowRight className="size-3.5" />
                </button>
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
