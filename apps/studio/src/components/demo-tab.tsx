'use client';

import { AlertTriangle, BookOpenCheck, Check, Clapperboard, Copy, Download, FileSpreadsheet, FileText, Film, Languages, Loader2, Mail, Mic, Plus, RefreshCw, ShieldCheck, Sparkles, Trash2, Undo2, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { hideName } from '@/lib/hide-name';
import { localeInfo, LOCALES, type Locale } from '@/lib/i18n/locales';
import { FILM_VISUAL, filmKey, filmReady, kitFresh, voiceOutdated } from '@/lib/kit/basis';
import { tidyFilm } from '@/lib/kit/film-spec';
import { meetingStory } from '@/lib/kit/meeting';
import { themeOf } from '@/lib/kit/theme';
import { FILM_THEMES, type DemoDocument, type DemoKit, type FilmMedia, type FilmTheme, type FilmVariant, type Workshop } from '@/lib/model';
import { api, download, saveBlob } from './api';
import { ownDirection } from './direction';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { usePresenter } from './presenter';
import { Badge, Button, Card, cx } from './ui';
import { EvidenceTable, SampleFiles } from './walkthrough';
import { WalkthroughCard } from './walkthrough-card';
import { useWorkshop } from './workshop-state';

const DOC_ICON: Record<DemoDocument['kind'], typeof FileText> = { docx: FileText, xlsx: FileSpreadsheet, csv: FileSpreadsheet, md: FileText, eml: Mail };

/** A film's length as minutes and seconds, for example 1:12. */
const clockOf = (seconds: number) => { const s = Math.round(seconds); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** How many minutes making the film took, all stages together (from its design to its MP4), when the Studio timed it. */
const minutesOf = (media?: FilmMedia) => {
  const total = Object.values(media?.timings ?? {}).reduce((sum, s) => sum + (s ?? 0), 0);
  return total > 0 ? Math.max(1, Math.round(total / 60)) : 0;
};

function CopyPrompt({ text }: { text: string }) {
  const { t } = useT();
  const { notify } = useWorkshop();
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" title={t('demo.copy')} aria-label={t('demo.copy')}
      className="absolute end-2 top-2 rounded-md p-1.5 text-muted hover:bg-white hover:text-ink"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }
        catch (error) { notify((error as Error).message, 'error'); }
      }}>
      {copied ? <Check className="size-3.5 text-green-600" /> : <Copy className="size-3.5" />}
    </button>
  );
}

function Meeting({ w, kit }: { w: Workshop; kit: DemoKit }) {
  const { presenting } = usePresenter();
  const { t, locale } = useT();
  const { openTab } = useWorkshop();
  const [preview, setPreview] = useState<'inputs' | 'output'>();
  const story = meetingStory(w, kit, t, locale);
  const text = (value: string) => presenting ? hideName(value, w.context.customer, t('presenter.customer')) : value;
  const inputs = kit.documents.filter((file) => story.inputs.includes(file.file));
  const outputs = tidyFilm(kit.film).spec.outputs.filter((o) => o.rows?.length && o.cols?.length);
  return (
    <section aria-label={t('seller.story')} className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="flex flex-col items-start gap-3 p-5">
          <h3 className="eyebrow">1 · {t('seller.job')}</h3>
          <p className="text-lg font-semibold" dir="auto">{text(story.role)}</p>
          <p dir="auto" className="text-[15px] text-body">{text(story.why)}</p>
          {!presenting && inputs.length > 0 && <Button size="sm" className="mt-auto" aria-expanded={preview === 'inputs'}
            onClick={() => setPreview(preview === 'inputs' ? undefined : 'inputs')}>{t('skills.inputs')} ({inputs.length})</Button>}
        </Card>
        <Card className="flex min-w-0 flex-col gap-3 p-5">
          <h3 className="eyebrow">2 · {t('seller.whySkill')}</h3>
          <p dir="auto" className="text-[15px] text-body">{text(story.method)}</p>
          {!kit.meeting && <p className="text-sm text-muted">{t('seller.repeat')}</p>}
          {story.prompt && <div className="relative mt-auto rounded-xl bg-wash p-3 pe-10 text-sm font-medium text-brand-dark [overflow-wrap:anywhere]">
            <p dir="auto" className="select-text">{text(story.prompt)}</p>
            {!presenting && <CopyPrompt text={story.prompt} />}
          </div>}
        </Card>
        <Card className="flex flex-col items-start gap-3 p-5">
          <h3 className="eyebrow">3 · {t('seller.finished')}</h3>
          <p className="text-[16px] font-semibold" dir="auto">{text(story.result)}</p>
          {story.decision && <p dir="auto" className="text-sm text-muted">{text(story.decision)}</p>}
          {!presenting && outputs.length > 0 && <Button variant="primary" size="sm" className="mt-auto" aria-expanded={preview === 'output'}
            onClick={() => setPreview(preview === 'output' ? undefined : 'output')}>{t('admin.library.file.output')}</Button>}
        </Card>
      </div>
      {!presenting && preview === 'inputs' && <SampleFiles files={inputs} />}
      {!presenting && preview === 'output' && <Card className="space-y-5 p-5">
        <p className="text-sm text-muted">{t('seller.example')}</p>
        {outputs.map((item, i) => <section key={i} className="space-y-2">
          <h4 className="font-semibold" dir="auto">{item.title || item.name}</h4>
          {item.summary && <p dir="auto" className="text-sm">{item.summary}</p>}
          <EvidenceTable columns={item.cols ?? []} rows={(item.rows ?? []).map((row) => row.map((v) => v.replace(/^[+~!](?=\D)/, '')))} />
        </section>)}
      </Card>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-soft px-5 py-4 text-sm text-brand-dark">
        <div className="min-w-0 space-y-1">
          {story.measure && <p className="font-semibold"><bdi>{text(story.measure)}</bdi> · {t('case.today')} {story.baseline} · {t('case.target')} {story.target}</p>}
          {!presenting && story.estimated_credits && <p>{story.estimated_credits}</p>}
          <p>{story.pilot_question}</p>
        </div>
        {!presenting && w.case && <Button size="sm" onClick={() => openTab?.('case')}>{t('tab.case')}</Button>}
      </div>
      {story.routine && !presenting && <details className="surface rounded-xl p-4 text-sm">
        <summary className="font-semibold">{t('seller.routine')}</summary>
        {[story.routine.trigger, story.routine.delivery, story.routine.followUp, story.routine.stop].map((v, i) => v && <p key={i} className="mt-2" dir="auto">{v}</p>)}
      </details>}
    </section>
  );
}

/**
 * The film in a frame (srcdoc, so it runs with the page's sign-in and policy), as tall as the player says it is, so it never scrolls.
 * The document is read again when the design or its media change, or when another language is shown (`lang`, a version of the film).
 */
function FilmFrame({ workshopId, version, lang }: { workshopId: string; version: string; lang?: string }) {
  const { t, error: say } = useT();
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [height, setHeight] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let live = true;
    setHtml(null); setError('');
    api<{ html: string }>(`/api/workshops/${workshopId}/demo/player${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`)
      .then((r) => { if (live) setHtml(r.html); })
      .catch((e) => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [workshopId, version, lang]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || e.data.film !== 'size') return;
      const h = Number(e.data.height);
      if (Number.isFinite(h) && h > 120 && h < 4000) setHeight(Math.ceil(h));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  if (error) return <p className="rounded-xl bg-[#FFF8EC] px-4 py-3 text-sm text-[#7A4B00]">{say(error)}</p>;
  if (!html) return <div className="aspect-[16/7] w-full animate-pulse rounded-2xl bg-slate-100" />;
  return (
    <iframe ref={frame} title={t('demo.filmTitle')} srcDoc={html} allow="fullscreen; autoplay" allowFullScreen
      className={cx('block w-full border-0', !height && 'aspect-[16/7]')} style={height ? { height } : undefined} />
  );
}

/** Whether the film is drawn for the deck, being drawn, or still to draw; and, where the Studio speaks, whether its narration has a voice. */
function FilmForDeck({ w, kit }: { w: Workshop; kit: DemoKit }) {
  const { t } = useT();
  const { run, busy, voice } = useWorkshop();
  // A change of style makes the film's media again: its MP4 is not offered meanwhile.
  const restyling = busy('film-theme');
  const drawing = busy('film') ?? busy('deck') ?? busy('produce') ?? restyling;
  const current = kit.media?.key === filmKey(kit);
  // A film drawn before the Studio could speak, or whose voice failed, can be drawn again with the voice; its MP4 stays to download meanwhile.
  const silent = voice && current && Boolean(kit.media?.sound) && !kit.media?.voice && kit.narration.length > 0;
  // A film voiced before a name in it was said right is voiced again (its MP4 with it); its MP4 is not offered meanwhile.
  const outdated = voice && current && voiceOutdated(kit);
  const ready = !restyling && kit.media?.visual === FILM_VISUAL && filmReady(w, true);
  const minutes = ready ? minutesOf(kit.media) : 0;
  const note = silent ? t(kit.media?.voiceFailed ? 'demo.voiceFailed' : 'demo.filmSilent') : outdated ? t('demo.voiceOutdated')
    : ready ? `${t('demo.filmReady', { length: clockOf(kit.media!.seconds) })}${minutes ? ` ${t('demo.madeIn', { count: minutes })}` : ''}` : t('demo.filmNotDrawn');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-white/70 px-4 py-2.5 text-[13px]">
      <Film className="size-4 shrink-0 text-brand" />
      {drawing && (!ready || silent || outdated) ? <JobLine job={drawing} className="min-w-0 flex-1" /> : <span className="min-w-0 flex-1 text-muted">{note}</span>}
      {ready && !outdated && (
        <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />}
          onClick={() => download(`/api/workshops/${w.id}/demo/media/video?download=1&k=${encodeURIComponent(filmKey(kit))}&at=${encodeURIComponent(kit.media?.at ?? '')}`)}>{t('demo.downloadFilm')}</Button>
      )}
      {!drawing && (silent || outdated || !ready) && (
        <Button size="sm" variant="ghost" icon={silent || outdated ? <Mic className="size-3.5" /> : <Clapperboard className="size-3.5" />} onClick={() => void run({ kind: 'film' })}>
          {t(silent ? 'demo.addVoice' : outdated ? 'demo.voiceAgain' : 'demo.drawNow')}
        </Button>
      )}
    </div>
  );
}

/** Runs that replace or change the film: while one is going, the film's style and languages wait for it. */
const useFilmBusy = () => {
  const { busy } = useWorkshop();
  return Boolean(busy('kit') ?? busy('produce') ?? busy('film-edit') ?? busy('film-theme'));
};

/**
 * The film's style, one choice of three, each with a line saying what it is like. The music, the colours and the narrator's pace change
 * at once (its sound and poster are made again); the narration's words take the style's tone the next time they are written.
 */
function FilmStyle({ kit }: { kit: DemoKit }) {
  const { t } = useT();
  const { run, busy, save, workshop, notify } = useWorkshop();
  const job = busy('film-theme');
  const [branding, setBranding] = useState(false);
  const blocked = useFilmBusy();
  const [asked, setAsked] = useState<FilmTheme | null>(null);
  const chosen = job && asked ? asked : themeOf(kit);
  const choose = async (theme: FilmTheme) => {
    setAsked(theme);
    if (!(await run({ kind: 'film-theme', theme }))) setAsked(null);
  };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold text-ink">{t('demo.style')}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {FILM_THEMES.map((theme) => (
          <label key={theme} className={cx('flex items-start gap-2 rounded-xl border px-3 py-2 text-[13px] transition focus-within:ring-2 focus-within:ring-brand/30',
            theme === chosen ? 'border-brand bg-brand-soft/50' : 'border-line bg-white', blocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:border-brand/40')}>
            <input type="radio" name="film-style" value={theme} checked={theme === chosen} disabled={blocked} onChange={() => void choose(theme)} className="mt-1 accent-brand" />
            <span className="min-w-0">
              <span className="block font-semibold text-ink">{t(`demo.style.${theme}`)}</span>
              <span className="block text-xs text-muted">{t(`demo.style.${theme}.hint`)}</span>
            </span>
          </label>
        ))}
      </div>
      {job ? <JobLine job={job} className="mt-1.5" /> : <p className="mt-1.5 text-xs text-muted">{t('demo.style.note')}</p>}
      <label className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-sm">
        <input type="checkbox" className="mt-1" checked={!!workshop.customerBrand} disabled={branding || blocked || !!busy('film') || !!busy('deck')}
          onChange={async (e) => {
            const customerBrand = e.target.checked;
            setBranding(true);
            try { await save({ customerBrand }); }
            catch (error) { notify((error as Error).message, 'error'); }
            finally { setBranding(false); }
          }} />
        {t('field.brand')}
      </label>
    </fieldset>
  );
}

/**
 * Which language the player shows: the film's own, or one of its versions in other languages (out of date when the film changed after
 * it); and adding a language, which writes the film's words and narration in it and makes its sound, poster and MP4.
 */
function FilmLanguages({ kit, shown, onShow }: { kit: DemoKit; shown: string; onShow: (locale: string) => void }) {
  const { t } = useT();
  const { run, busy, jobs } = useWorkshop();
  const blocked = useFilmBusy();
  const [choice, setChoice] = useState('');
  const versions = kit.variants ?? [];
  // A language being written for the first time has no version yet: it shows, not yet to be chosen, while its run goes.
  const pending = jobs.filter((j) => j.kind === 'film-language' && (j.status === 'running' || j.status === 'queued') && j.target && !versions.some((v) => v.locale === j.target));
  const codes = [kit.locale, ...versions.map((v) => v.locale), ...pending.map((j) => j.target!)];
  const left = LOCALES.filter((l) => !codes.includes(l.code));
  const add = async () => {
    if (!choice) return;
    if (await run({ kind: 'film-language', locale: choice })) setChoice('');
  };
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby="film-languages">
      <span id="film-languages" className="text-xs font-semibold text-ink">{t('demo.language')}</span>
      {codes.map((code) => {
        const version = versions.find((v) => v.locale === code);
        const making = code !== kit.locale && (Boolean(busy('film-language', code)) || !version);
        const old = version && version.from !== filmKey(kit);
        return (
          <button key={code} type="button" aria-pressed={shown === code} disabled={code !== kit.locale && !version} onClick={() => onShow(code)}
            title={old ? t('demo.languageOld') : undefined}
            className={cx('inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition disabled:cursor-default',
              shown === code ? 'border-brand bg-brand-soft text-brand-dark' : 'border-line bg-white text-ink hover:border-brand/40')}>
            {making ? <Loader2 className="size-3 animate-spin" aria-hidden /> : old ? <AlertTriangle className="size-3 text-amber-700" aria-hidden /> : null}
            {localeInfo(code as Locale).label}
            {old && <span className="sr-only">{t('demo.languageOld')}</span>}
          </button>
        );
      })}
      {left.length > 0 && (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <select aria-label={t('demo.languageChoose')} value={choice} disabled={blocked} onChange={(e) => setChoice(e.target.value)}
            className="h-7 max-w-full rounded-lg border border-line bg-white px-2 text-xs outline-none focus:border-brand disabled:opacity-60">
            <option value="">{t('demo.languageChoose')}</option>
            {left.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          <Button size="sm" icon={<Plus className="size-3.5" />} disabled={!choice || blocked} onClick={() => void add()}>{t('demo.languageAdd')}</Button>
        </span>
      )}
      {pending.map((j) => (
        <div key={j.id} className="flex w-full min-w-0 items-center gap-2 text-xs text-muted">
          <span className="shrink-0 font-medium text-ink">{localeInfo(j.target as Locale).label}</span><JobLine job={j} className="min-w-0" />
        </div>
      ))}
    </div>
  );
}

/** The film's version in another language: being made, out of date, or its MP4 to download; and taking it away. */
function VersionStatus({ w, kit, version }: { w: Workshop; kit: DemoKit; version: FilmVariant }) {
  const { t } = useT();
  const { run, busy, reload, notify } = useWorkshop();
  const job = busy('film-language', version.locale);
  const blocked = useFilmBusy();
  const [removing, setRemoving] = useState(false);
  const language = localeInfo(version.locale).label;
  const current = version.from === filmKey(kit);
  const media = version.media;
  const ready = current && media?.visual === FILM_VISUAL && Boolean(media.video);
  const remove = async () => {
    if (!window.confirm(t('demo.languageRemoveConfirm', { language }))) return;
    setRemoving(true);
    try { await api(`/api/workshops/${w.id}/demo/language?lang=${encodeURIComponent(version.locale)}`, { method: 'DELETE' }); await reload(); }
    catch (e) { notify((e as Error).message, 'error'); }
    finally { setRemoving(false); }
  };
  const note = !current ? t('demo.languageOld') : ready ? t('demo.languageReady', { language, length: clockOf(media!.seconds) }) : t('demo.languageNoVideo');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-white/70 px-4 py-2.5 text-[13px]">
      {current ? <Languages className="size-4 shrink-0 text-brand" /> : <AlertTriangle className="size-4 shrink-0 text-amber-700" />}
      {job ? <JobLine job={job} className="min-w-0 flex-1" /> : <span className={cx('min-w-0 flex-1', current ? 'text-muted' : 'text-[#7A4B00]')}>{note}</span>}
      {!job && ready && (
        <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />}
          onClick={() => download(`/api/workshops/${w.id}/demo/media/video?lang=${encodeURIComponent(version.locale)}&download=1&k=${encodeURIComponent(media!.key)}&at=${encodeURIComponent(media!.at)}`)}>{t('demo.downloadFilm')}</Button>
      )}
      {!job && !ready && (
        <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} disabled={blocked} onClick={() => void run({ kind: 'film-language', locale: version.locale })}>{t('demo.languageAgain')}</Button>
      )}
      {!job && <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} busy={removing} onClick={() => void remove()}>{t('common.remove')}</Button>}
    </div>
  );
}

/**
 * The film changed in the person's own words: a model changes the film and its narration, the Studio checks they still fit the engine
 * and draws the film again. Undo brings back the film before the last change; designing the demo again starts afresh, without them.
 */
function ChangeFilm({ w, kit }: { w: Workshop; kit: DemoKit }) {
  const { t } = useT();
  const { run, busy, reload, notify } = useWorkshop();
  const [instruction, setInstruction] = useState('');
  const [empty, setEmpty] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const job = busy('film-edit');
  // A design under way replaces the film, and a change of style is changing it, so the film is not changed meanwhile.
  const designing = Boolean(busy('kit') ?? busy('produce') ?? busy('film-theme'));
  // A change of style is undone like any change, but the list is of what people asked in their own words.
  const edits = (kit.edits ?? []).filter((e) => !e.theme);
  // The button is always available, so the box reads as something to use: without words it points at the box instead.
  const apply = async () => {
    if (!instruction.trim()) { setEmpty(true); box.current?.focus(); return; }
    if (await run({ kind: 'film-edit', instruction: instruction.trim() })) setInstruction('');
  };
  const undo = async () => {
    setUndoing(true);
    try { await api(`/api/workshops/${w.id}/demo/undo`, { method: 'POST' }); await reload(); }
    catch (e) { notify((e as Error).message, 'error'); }
    finally { setUndoing(false); }
  };
  return (
    <div className="rounded-xl border border-line bg-brand-soft/40 px-4 py-3">
      <label htmlFor="change-film" className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-ink">
        <Wand2 className="size-3.5 shrink-0 text-brand" />{t('demo.changeLabel')}
        <span className="font-normal text-muted">{t('demo.changeHint')}</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input id="change-film" ref={box} value={instruction} maxLength={600} disabled={Boolean(job) || designing} placeholder={t('demo.changePlaceholder')}
          onChange={(e) => { setInstruction(e.target.value); setEmpty(false); }} onKeyDown={(e) => { if (e.key === 'Enter') void apply(); }}
          className={cx('h-9 min-w-[14rem] flex-1 rounded-lg border bg-white px-3 text-sm shadow-sm outline-none transition placeholder:text-muted/80 focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-gray-50',
            empty ? 'border-amber-400 ring-2 ring-amber-200' : 'border-line')} />
        {job ? <JobLine job={job} /> : <Button size="sm" variant="primary" icon={<Wand2 className="size-3.5" />} disabled={designing} onClick={() => void apply()}>{t('common.apply')}</Button>}
        <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} busy={undoing} title={t('demo.undoHint')}
          disabled={!kit.undo?.length || Boolean(job) || designing} onClick={() => void undo()}>{t('common.undo')}</Button>
      </div>
      {empty && !job && <p role="status" className="mt-1 text-xs text-amber-800">{t('demo.changeEmpty')}</p>}
      {edits.length > 0 && (
        <div className="mt-2.5 border-t border-line pt-2 text-[12.5px] leading-snug">
          <p><span className="font-medium text-ink">{t('demo.changes', { count: edits.length })}</span> <span className="text-muted">{t('demo.changesKept')}</span></p>
          <ul className="mt-1 space-y-0.5 text-muted">
            {/* The latest change in full (its note may say how its figure compares with the case's), earlier ones a line each. */}
            {edits.slice(-3).reverse().map((e, i) => {
              const line = t('demo.changeItem', { instruction: e.instruction, note: e.note });
              return <li key={e.id} className={cx(i > 0 && 'line-clamp-1')} title={i > 0 ? line : undefined}>{line}</li>;
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * The Demo tab: the demo the Studio designed for this workshop, everything agreeing because it is designed once from the analysis.
 * The concept film plays in the same frame as the deck's video, its narration beside it like lyrics, with its sound; the flow below has
 * every prompt in full, the documents the prompts use download from here, and the PowerPoint deck embeds the same film and carries the
 * same prompts.
 */
const WHO_TONE = { person: 'peach', agent: 'purple', system: 'blue' } as const;

/** The designed process the film follows: its stages, the film's steps at each, and the as-is steps act one shows. */
function FlowStages({ w, kit }: { w: Workshop; kit: DemoKit }) {
  const { t } = useT();
  const flow = kit.flow;
  if (!flow) return null;
  const film = kit.film as { steps?: string[]; today?: string[] };
  const toBe = new Map((w.toBe?.nodes ?? []).map((n) => [n.id, n.label]));
  const asIs = new Map((w.asIs?.nodes ?? []).map((n) => [n.id, n.label]));
  return (
    <Card className="p-5">
      <h3 className="font-semibold text-ink">{t('demo.flowTitle')}</h3>
      <p className="mt-0.5 text-xs text-muted">{t('demo.flowStrip')}</p>
      <ol className="mt-3 grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
        {flow.stages.map((s, i) => {
          const steps = (film.steps ?? []).filter((_, j) => flow.steps[j] === i);
          return (
            <li key={i} className={cx('rounded-xl border p-3', i === flow.decide ? 'border-brand bg-brand-soft/40' : 'border-line bg-white')}>
              <div className="flex items-center gap-1.5">
                <span className="bg-brand flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white">{i + 1}</span>
                <Badge tone={WHO_TONE[s.who]}>{t(`demo.who.${s.who}`)}</Badge>
              </div>
              <p className="mt-1.5 text-[13px] font-semibold leading-snug text-ink">{s.label}</p>
              {steps.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 text-[12px] leading-snug text-ink">
                  {steps.map((x, j) => <li key={j} className="flex gap-1.5"><Film className="mt-0.5 size-3 shrink-0 text-brand" /><span className="min-w-0">{x}</span></li>)}
                </ul>
              )}
              <p className="mt-1.5 text-[11.5px] leading-snug text-muted">{s.nodes.map((id) => toBe.get(id) ?? id).join(' · ')}</p>
              {i === flow.decide && <p className="mt-1.5 text-[11.5px] font-semibold text-brand-dark">{t('demo.decides')}</p>}
            </li>
          );
        })}
      </ol>
      {flow.today.length > 0 && (film.today ?? []).length > 0 && (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          <span className="font-medium text-ink">{t('demo.todayShows')}</span>{' '}
          {(film.today ?? []).map((x, i) => `${x} (${asIs.get(flow.today[i]) ?? flow.today[i] ?? ''})`).join(' · ')}
        </p>
      )}
      {kit.review && <Review review={kit.review} />}
    </Card>
  );
}

/** What the expert review of the design found, and whether the design was fixed for it. */
function Review({ review }: { review: NonNullable<DemoKit['review']> }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const n = review.issues.length;
  return (
    <div className="mt-4 rounded-xl border border-line bg-canvas p-3 text-[13px]">
      <p className="flex flex-wrap items-center gap-1.5">
        <ShieldCheck className="size-4 shrink-0 text-brand" />
        <span className="font-semibold text-ink">{t('demo.review')}</span>
        <span className="text-muted">{t('demo.reviewBy', { model: review.model })}</span>
      </p>
      <p className="mt-1 text-muted">
        {!n ? t('demo.reviewNone') : review.fixed ? t('demo.reviewFixed', { count: n }) : t('demo.reviewOpen', { count: n })}
        {n > 0 && <button type="button" className="ms-1.5 font-medium text-brand hover:underline" onClick={() => setOpen(!open)} aria-expanded={open}>{t(open ? 'demo.reviewHide' : 'demo.reviewShow')}</button>}
      </p>
      {open && (
        <ul className="mt-2 space-y-2">
          {review.issues.map((x, i) => (
            <li key={i} className="leading-snug">
              <Badge tone={x.severity === 'must' ? 'red' : 'amber'}>{t(`demo.severity.${x.severity}`)}</Badge>{' '}
              <span className="font-medium text-ink">{x.where}:</span> {x.problem}
              <span className="mt-0.5 block text-muted">{x.fix}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The Demo tab: until a demo is designed, the button to design it (once the workshop is analysed); then the film with its style and
 * its other languages, the flow with every prompt to copy, the documents to download and the planted issue. Designing again asks first
 * when the film has changes asked of it, or versions in other languages, since designing again starts without them.
 */
export function DemoTab() {
  const { workshop: w, run, busy, openTab } = useWorkshop();
  const { presenting } = usePresenter();
  const { t, f, locale, dir } = useT();
  const kit = w.demoKit;
  const designing = busy('kit');
  // The language the player shows: one of the film's versions in other languages, or (empty) the film's own.
  const [shown, setShown] = useState('');
  const design = (redesign: boolean) => {
    const lost = (kit?.edits ?? []).some((e) => !e.theme) || Boolean(kit?.variants?.length);
    if (redesign && lost && !window.confirm(t('demo.redesignConfirm'))) return;
    void run({ kind: 'kit', redesign });
  };

  if (w.qualification && !w.suggestions.length) {
    return <Card className="mx-auto mt-8 max-w-3xl space-y-4 p-6">
      <h2 className="text-xl font-semibold">{t('field.fit')}</h2>
      <p dir="auto">{w.qualification.reason}</p>
      <p className="text-muted" dir="auto">{w.qualification.next}</p>
      <Button onClick={() => openTab?.('skills')}>{t('downloads.goSkills')}</Button>
    </Card>;
  }
  if (!kit) {
    return (
      <div className="mx-auto max-w-3xl p-4 sm:p-6">
        <Card className="p-6 text-center sm:p-8">
          <Clapperboard className="mx-auto size-8 text-brand" />
          <h2 className="mt-3 text-lg font-semibold text-ink">{t('demo.emptyTitle')}</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">{t('demo.emptyBody')}</p>
          {designing ? <JobLine job={designing} className="mt-5 justify-center" /> : (
            <Button className="mt-5" variant="primary" disabled={!w.analysedAt} icon={<Sparkles className="size-4" />} onClick={() => design(true)}>{t('demo.design')}</Button>
          )}
          {!w.analysedAt && <p className="mt-2 text-xs text-muted">{t('error.analyseFirst')}</p>}
        </Card>
      </div>
    );
  }

  const fresh = kitFresh(w, locale);
  const version = kit.variants?.find((v) => v.locale === shown);
  const frameKey = `${w.customerBrand ? 'customer' : 'studio'}·${version ? `${version.locale}·${version.at}·${version.media?.at ?? ''}` : `${filmKey(kit)}·${kit.media?.at ?? ''}`}`;
  const narration = (version ?? kit).narration;
  // The demo's words read in their own direction: a demo designed in English stays left to right in a Hebrew or Arabic page.
  const own = ownDirection([kit.title, kit.premise].join(' '), dir);
  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{t('seller.story')}</p>
          <h2 dir={own} className="text-2xl font-semibold text-ink">{presenting ? hideName(kit.title, w.context.customer, t('presenter.customer')) : kit.title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" icon={<Film className="size-3.5" />} onClick={() => document.getElementById('concept-film')?.scrollIntoView({ block: 'start' })}>{t('demo.filmTitle')}</Button>
          <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => download(`/api/workshops/${w.id}/demo/documents`)}>{t('demo.downloadAll')}</Button>
          <Button size="sm" variant="ghost" busy={Boolean(designing)} icon={<RefreshCw className="size-3.5" />} onClick={() => design(true)}>{t('demo.redesign')}</Button>
        </div>
      </div>
      {designing ? <JobLine job={designing} /> : !fresh && (
        <p role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-[#FFF8EC] px-4 py-2 text-[13px] text-[#7A4B00]">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{kit.locale !== locale ? t('demo.otherLanguage', { language: localeInfo(kit.locale).label }) : t('demo.stale')}</span>
          <button type="button" className="font-medium underline" onClick={() => design(true)}>{t('demo.redesign')}</button>
        </p>
      )}

      <Meeting key={kit.createdAt} w={w} kit={kit} />
      <WalkthroughCard w={w} kit={kit} />
      <div id="concept-film"><Card className="p-3 sm:p-4"><FilmFrame workshopId={w.id} version={frameKey} lang={version?.locale} /></Card></div>
      {version ? <VersionStatus w={w} kit={kit} version={version} /> : <FilmForDeck w={w} kit={kit} />}
      {narration.length > 0 && <details className="surface rounded-xl px-4 py-3">
        <summary className="font-semibold">{t('film.narration')}</summary>
        <div lang={(version ?? kit).locale} className="my-4 space-y-2 text-sm">{narration.map((n) => <p dir="auto" key={n.beat}>{n.text}</p>)}</div>
        <Button icon={<Download className="size-4" />} onClick={() => saveBlob(new Blob([narration.map((n) => n.text).join('\n\n')], { type: 'text/plain;charset=utf-8' }), `narration-${(version ?? kit).locale}.txt`)}>{t('common.download')}</Button>
      </details>}
      <details className="surface space-y-4 rounded-xl p-4">
        <summary className="font-semibold">{t('demo.style')} · {t('demo.filmTitle')} · {t('common.more')}</summary>
        <FilmStyle kit={kit} />
        <FilmLanguages kit={kit} shown={version?.locale ?? kit.locale} onShow={(code) => setShown(code === kit.locale ? '' : code)} />
        <ChangeFilm w={w} kit={kit} />
        <FlowStages w={w} kit={kit} />
      </details>
      {!presenting && <details className="surface space-y-3 rounded-xl p-4">
      <summary className="font-semibold">{t('demo.flow')} · {t('demo.documents')}</summary>
      <p dir={own} className="max-w-3xl text-sm text-muted">{kit.premise}</p>
      <p className="text-xs text-muted">{t('demo.designedAt', { date: f.date(kit.createdAt) })}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <h3 className="font-semibold text-ink">{t('demo.flow')}</h3>
          <p className="mt-0.5 text-xs text-muted">{t('demo.flowHint')}</p>
          <ol className="mt-4 space-y-5">
            {kit.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="bg-brand flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white">{i + 1}</span>
                <div dir={own} className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{s.title}</p>
                  <div className="relative mt-2 whitespace-pre-wrap rounded-lg border border-line bg-wash p-3 pe-10 text-[13px] leading-relaxed text-ink">
                    {s.prompt}<CopyPrompt text={s.prompt} />
                  </div>
                  {(s.documents.length || s.skill || s.tool) ? (
                    <p className="mt-2 flex flex-wrap gap-1">
                      {s.skill && <Badge tone="purple">{s.skill}</Badge>}
                      {s.tool && <Badge tone="blue">{s.tool}</Badge>}
                      {s.documents.map((d) => <Badge key={d} tone="gray">{d}</Badge>)}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-muted"><span className="font-medium text-ink">{t('demo.shows')}</span> {s.shows}</p>
                  <p className="mt-1 text-xs text-muted"><span className="font-medium text-ink">{t('demo.value')}</span> {s.value}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-ink">{t('demo.documents')}</h3>
          <p className="mt-0.5 text-xs text-muted">{t('demo.documentsNote')}</p>
          <ul className="mt-3 space-y-1">
            {kit.documents.map((d) => {
              const Icon = DOC_ICON[d.kind] ?? FileText;
              return (
                <li key={d.file}>
                  <button type="button" className="flex w-full items-start gap-2 rounded-lg p-2 text-start hover:bg-wash"
                    onClick={() => download(`/api/workshops/${w.id}/demo/documents?file=${encodeURIComponent(d.file)}`)}>
                    <Icon className="mt-0.5 size-4 shrink-0 text-brand" />
                    <span dir={own} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink" title={d.file}>{d.file}</span>
                      <span className="block text-xs text-muted">{d.purpose}</span>
                      {d.basis && (
                        <span className="mt-0.5 flex items-start gap-1 text-[11.5px] text-muted" title={[d.basis.source, d.basis.url].filter(Boolean).join('\n') || undefined}>
                          <BookOpenCheck className="mt-px size-3 shrink-0 text-brand" />
                          <span className="min-w-0">{t('demo.basis', { data: d.basis.data })}{d.basis.source ? ` (${d.basis.source})` : ''}</span>
                        </span>
                      )}
                    </span>
                    <Download className="mt-0.5 size-3.5 shrink-0 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
          {kit.flaw && (
            <details className="mt-4 rounded-xl border border-amber-200 bg-[#FFF8EC] p-3 text-[13px] text-[#7A4B00]">
              <summary className="font-semibold">{t('demo.flawTitle')}</summary>
              <p className="mt-1">{t('demo.flawWhere', { file: kit.flaw.document, step: kit.flaw.step })} {kit.flaw.what}</p>
              <p className="mt-1">{kit.flaw.catch}</p>
            </details>
          )}
        </Card>
      </div>
      </details>}
    </div>
  );
}
