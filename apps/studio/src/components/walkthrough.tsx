'use client';

import {
  BadgeCheck, Captions, ChevronLeft, ChevronRight, CircleCheckBig, ClipboardCheck, Coins, FileSpreadsheet, FileText, Globe, Keyboard, ListChecks, LoaderCircle, Mail,
  Maximize, MessageCircleQuestionMark, MessageSquareText, Minimize, Paperclip, Presentation, Quote, Rocket, Sparkles, Target, TriangleAlert,
  UserCheck, Users, X, type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { textDirection, type Locale } from '@/lib/i18n/locales';
import type { Key } from '@/lib/i18n/translate';
import type { DemoDocument, DemoSheet, WalkthroughItem, WalkthroughItemKind, WalkthroughKind, WalkthroughScene } from '@/lib/model';
import { ownDirection } from './direction';
import { useT } from './i18n';
import { JobLine } from './job-line';
import { Badge, Button, cx } from './ui';
import type { JobView } from './workshop-state';

/** Whether the talk track shows, as the presenter last chose in this browser. */
const TALK = 'studio.walkthrough.talk';

const ICON: Record<WalkthroughItemKind, LucideIcon> = {
  problem: TriangleAlert, measure: Target, skill: Sparkles, file: FileText, step: ListChecks, answer: MessageSquareText, message: Mail,
  document: FileText, deck: Presentation, workbook: FileSpreadsheet, page: Globe, card: BadgeCheck, value: Coins, people: Users,
  question: MessageCircleQuestionMark, next: Rocket,
};
const KIND: Record<WalkthroughKind, Key> = {
  person: 'walkthrough.kind.person', goal: 'walkthrough.kind.goal', ask: 'walkthrough.kind.ask', reads: 'walkthrough.kind.reads',
  does: 'walkthrough.kind.does', gets: 'walkthrough.kind.gets', matters: 'walkthrough.kind.matters', next: 'walkthrough.kind.next',
};

/** A file's icon by its extension: a workbook or an export, an email, a deck, or a document. */
const fileIcon = (name = ''): LucideIcon => (/\.(xlsx|csv)$/i.test(name) ? FileSpreadsheet : /\.eml$/i.test(name) ? Mail : /\.pptx$/i.test(name) ? Presentation : FileText);
const iconOf = (i: WalkthroughItem) => (i.kind === 'file' || (!i.kind && i.file) ? fileIcon(i.file) : ICON[i.kind ?? 'step'] ?? FileText);

/** A text in its own direction, when it is not the direction around it (a demo written in English, shown in Hebrew). */
function Own({ text, around, className, as: Tag = 'p' }: { text?: string; around: 'ltr' | 'rtl'; className?: string; as?: 'p' | 'span' | 'h2' | 'blockquote' }) {
  if (!text) return null;
  return <Tag dir={ownDirection(text, around)} className={className}>{text}</Tag>;
}

/** The thing to point at: the issue planted in a file, what a step leaves to the person, or what to check in a result first. */
function Note({ text, kind, around, label }: { text?: string; kind: 'issue' | 'person' | 'check'; around: 'ltr' | 'rtl'; label?: string }) {
  if (!text) return null;
  const Icon = kind === 'issue' ? TriangleAlert : kind === 'check' ? ClipboardCheck : UserCheck;
  return (
    <div className={cx('mt-3 flex gap-2 rounded-xl px-3 py-2 text-[15px] leading-snug', kind === 'issue' ? 'border border-amber-200 bg-[#FFF8EC] text-[#7A4B00]' : 'bg-brand-soft/70 text-brand-dark')}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        {label && <p className="text-xs font-semibold uppercase tracking-wide">{label}</p>}
        <Own text={text} around={around} />
      </div>
    </div>
  );
}

/** One thing a scene shows, as a card: its icon, a short tag, its title, a sentence or two, and the note to point at. */
function ItemCard({ item, around, number, strong, compact, note }: { item: WalkthroughItem; around: 'ltr' | 'rtl'; number?: number; strong?: boolean; compact?: boolean; note?: { kind: 'issue' | 'person' | 'check'; label?: string } }) {
  const Icon = iconOf(item);
  return (
    <li className={cx('surface flex flex-col rounded-2xl', compact ? 'p-4' : 'p-5', strong && 'ring-2 ring-brand/40')}>
      <div className="flex items-start gap-3">
        {number ? (
          <span className="bg-brand flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white">{number}</span>
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon className="size-5" /></span>
        )}
        <div className="min-w-0 flex-1">
          {item.tag && <span className={cx('mb-1.5 inline-block max-w-full rounded-full px-2 py-0.5 text-xs font-medium', item.kind === 'problem' ? 'bg-[#FFF3DD] text-[#9A5B00]' : 'bg-brand-soft text-eyebrow')}>{item.tag}</span>}
          <Own text={item.title} around={around} className={cx('font-semibold leading-snug text-ink', compact ? 'text-base' : 'text-lg')} />
          {item.file && item.file !== item.title && <p dir="ltr" className="mt-0.5 truncate text-start font-mono text-xs text-muted" title={item.file}>{item.file}</p>}
          <Own text={item.text} around={around} className={cx('mt-1.5 leading-relaxed text-muted', compact ? 'text-sm' : 'text-[15px]')} />
        </div>
      </div>
      {note && <Note text={item.note} kind={note.kind} around={around} label={note.label} />}
    </li>
  );
}

const grid = (n: number) => cx('grid gap-4', n >= 5 ? 'md:grid-cols-2 xl:grid-cols-3' : n >= 3 ? 'md:grid-cols-3' : n === 2 ? 'md:grid-cols-2' : '');

/** The ask: the prompt exactly as typed in Cowork, with its files, beside the skill it starts. */
function Ask({ scene, around }: { scene: WalkthroughScene; around: 'ltr' | 'rtl' }) {
  const { t } = useT();
  const files = scene.items.filter((i) => i.file);
  const others = scene.items.filter((i) => !i.file);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="surface rounded-3xl p-6 lg:p-7">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted"><Keyboard className="size-4 text-brand" />{t('walkthrough.typed')}</p>
        <Own text={scene.prompt} around={around} className="mt-3 whitespace-pre-wrap text-2xl leading-snug text-ink lg:text-[1.7rem]" />
        {files.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {files.map((f) => {
              const Icon = fileIcon(f.file);
              return (
                <li key={f.file} dir="ltr" className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-wash px-3 py-1 text-sm text-ink">
                  <Paperclip className="size-3.5 shrink-0 text-muted" /><Icon className="size-4 shrink-0 text-brand" /><span className="truncate font-mono text-[13px]">{f.file}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {others.length > 0 && <ul className="space-y-4">{others.map((i, k) => <ItemCard key={k} item={i} around={around} />)}</ul>}
    </div>
  );
}

/** Why it matters: the measure it moves in large figures, the value the case models, and what stays with people. */
function Matters({ items, around, figures }: { items: WalkthroughItem[]; around: 'ltr' | 'rtl'; figures: 'ltr' | 'rtl' }) {
  return (
    <ul className={grid(items.length)}>
      {items.map((i, k) => {
        const Icon = iconOf(i);
        const big = i.kind === 'measure' ? i.tag : i.kind === 'value' ? i.title : undefined;
        return (
          <li key={k} className="surface flex flex-col rounded-3xl p-6">
            <span className="flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon className="size-5" /></span>
            {/* Today and the target read in the walkthrough's own language, its arrow with them (← in Hebrew and Arabic); the value in its words'. */}
            {big && <p dir={i.kind === 'value' ? ownDirection(big, figures) ?? figures : figures} className="text-brand mt-4 text-start text-4xl font-semibold tracking-tight lg:text-5xl">{big}</p>}
            {i.kind !== 'value' && <Own text={i.title} around={around} className={cx('font-semibold text-ink', big ? 'mt-2 text-lg' : 'mt-4 text-xl')} />}
            <Own text={i.text} around={around} className="mt-2 text-[15px] leading-relaxed text-muted" />
          </li>
        );
      })}
    </ul>
  );
}

/** What to say next: the question for the organisation and the next step, large. */
function Next({ items, around }: { items: WalkthroughItem[]; around: 'ltr' | 'rtl' }) {
  return (
    <ul className="grid gap-5 lg:grid-cols-2">
      {items.map((i, k) => {
        const Icon = iconOf(i);
        return (
          <li key={k} className={cx('flex flex-col rounded-3xl p-7', i.kind === 'question' ? 'bg-brand text-white shadow-[0_20px_50px_-25px_rgba(18,61,112,0.8)]' : 'surface')}>
            <p className={cx('flex items-center gap-2 text-sm font-semibold uppercase tracking-wide', i.kind === 'question' ? 'text-white/85' : 'text-eyebrow')}><Icon className="size-5" />{i.title}</p>
            <Own text={i.text} around={around} className={cx('mt-4 leading-snug', i.kind === 'question' ? 'text-2xl font-medium lg:text-[1.7rem]' : 'text-xl text-ink')} />
          </li>
        );
      })}
    </ul>
  );
}

/** The body of a scene, laid out for what it shows; `figures` is the direction of the walkthrough's own language. */
function SceneBody({ scene, around, figures }: { scene: WalkthroughScene; around: 'ltr' | 'rtl'; figures: 'ltr' | 'rtl' }) {
  const { t } = useT();
  const items = scene.items;
  switch (scene.kind) {
    case 'ask': return <Ask scene={scene} around={around} />;
    case 'matters': return <Matters items={items} around={around} figures={figures} />;
    case 'next': return <Next items={items} around={around} />;
    case 'reads': return <ul className={grid(items.length === 4 ? 2 : items.length)}>{items.map((i, k) => <ItemCard key={k} item={i} around={around} strong={Boolean(i.note)} note={{ kind: 'issue', label: t('walkthrough.planted') }} />)}</ul>;
    case 'does': return <ol className={cx('grid gap-3 lg:grid-cols-2', items.length > 4 && 'xl:grid-cols-3')}>{items.map((i, k) => <ItemCard key={k} item={i} around={around} number={k + 1} compact note={{ kind: 'person' }} />)}</ol>;
    case 'gets': return <ul className={grid(items.length === 4 ? 2 : items.length)}>{items.map((i, k) => <ItemCard key={k} item={i} around={around} strong={i.kind === 'card'} note={{ kind: 'check' }} />)}</ul>;
    default: return <ul className={grid(items.length)}>{items.map((i, k) => <ItemCard key={k} item={i} around={around} strong={scene.kind === 'person' && k === 0} />)}</ul>;
  }
}

export const isChallenge = (s: WalkthroughScene) => s.kind === 'reads' && s.items.some((item) => item.note);

export function EvidenceTable({ columns, rows }: Pick<DemoSheet, 'columns' | 'rows'>) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead className="bg-wash"><tr>{columns.map((name, i) => <th key={i} scope="col" className="p-2 text-start">{name}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i} className="border-b border-line">
          {row.map((value, j) => <td key={j} className="p-2 align-top">{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  );
}

/** Inspect the actual rehearsal inputs, not the presenter's description of the problem. */
export function SampleFiles({ files }: { files: DemoDocument[] }) {
  const [file, select] = useState<string>();
  const selected = files.find((d) => d.file === file);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {files.map((d) => {
          const Icon = fileIcon(d.file);
          return <button key={d.file} aria-expanded={selected === d} onClick={() => select(selected === d ? undefined : d.file)}
            className="surface flex items-center gap-3 rounded-2xl p-4 text-start font-semibold text-eyebrow hover:ring-2 hover:ring-brand aria-expanded:ring-2 aria-expanded:ring-brand">
            <Icon className="size-6 shrink-0" /><span className="[overflow-wrap:anywhere]" dir="auto">{d.file}</span>
          </button>;
        })}
      </div>
      {selected && <article key={selected.file} dir="auto" className="surface max-h-[40vh] space-y-3 overflow-auto rounded-2xl p-5 text-body" tabIndex={0}>
        <h3 className="font-semibold">{selected.mail?.subject ?? selected.title}</h3>
        {selected.blocks?.map((b, i) => {
          if (b.kind === 'table') return <EvidenceTable key={i} {...b} />;
          if (b.kind === 'bullets') return <ul key={i} className="list-disc ps-5">{b.items.map((item, j) => <li key={j}>{item}</li>)}</ul>;
          return <p key={i} className={b.kind === 'heading' ? 'font-semibold' : 'whitespace-pre-line'}>{b.text}</p>;
        })}
        {selected.sheets?.map((sheet, i) => <section key={i}><h4 className="font-semibold">{sheet.name}</h4><EvidenceTable {...sheet} /></section>)}
      </article>}
    </div>
  );
}

/** One scene: what it is (and its step), its title, its lead, and what it shows. */
function Scene({ scene, figures, files }: { scene: WalkthroughScene; figures: 'ltr' | 'rtl'; files?: DemoDocument[] }) {
  const { t, dir } = useT();
  // A scene reads in the direction of its own words: a walkthrough written in English stays left to right in a Hebrew page.
  const around = ownDirection(`${scene.title} ${scene.say}`, dir) ?? dir;
  const eyebrow = [scene.step ? t('walkthrough.step', { n: scene.step }) : '', t(KIND[scene.kind])].filter(Boolean).join(' · ');
  return (
    <div dir={around} className="motion-safe:animate-[wt-in_240ms_ease-out]">
      <p className="eyebrow">{eyebrow}</p>
      <Own as="h2" text={scene.title} around={around} className="mt-2 max-w-5xl text-3xl font-semibold leading-tight tracking-tight text-ink lg:text-4xl xl:text-[2.6rem]" />
      {scene.lead && (scene.kind === 'gets' ? (
        <div className="mt-4 flex max-w-5xl gap-3 rounded-2xl border border-[#CDEBD6] bg-[#F1FAF3] px-4 py-3 text-lg leading-snug text-[#14532D]">
          <CircleCheckBig className="mt-1 size-5 shrink-0 text-[#1A7F37]" /><Own text={scene.lead} around={around} />
        </div>
      ) : scene.kind === 'goal' ? (
        <blockquote className="mt-5 flex max-w-5xl gap-3 text-2xl font-medium leading-snug text-ink lg:text-[1.75rem]">
          <Quote className="mt-1 size-7 shrink-0 text-brand" /><Own text={scene.lead} around={around} />
        </blockquote>
      ) : <Own text={scene.lead} around={around} className="mt-3 max-w-4xl text-lg leading-relaxed text-muted lg:text-xl" />)}
      <div className="mt-7">{files?.length ? <SampleFiles files={files} /> :
        scene.items.length || scene.kind === 'ask' ? <SceneBody scene={scene} around={around} figures={figures} /> : null}</div>
    </div>
  );
}

const Kbd = ({ children }: { children: ReactNode }) => <kbd className="rounded border border-line bg-white px-1.5 py-px font-sans text-[11px] text-ink shadow-[0_1px_0_rgba(0,0,0,0.06)]">{children}</kbd>;

/**
 * The walkthrough, full screen over the Studio: one scene at a time, Next and Back with the arrow keys, the space bar, Page Up and Page Down
 * (the arrows the other way round in Hebrew and Arabic), the talk track shown or hidden with S, full screen with F, and Esc to leave (also
 * when it leaves full screen). While the walkthrough is still being written it shows the run's progress, or why it failed.
 */
export function WalkthroughPlayer({ title, scenes, documents, locale, start = 0, hidden, job, error, onRetry, onClose }: {
  title: string;
  scenes: WalkthroughScene[] | null;
  documents?: DemoDocument[];
  /** The language the walkthrough is written in: its figures read in its direction. */
  locale?: Locale;
  start?: number;
  /** Names are hidden (presenter mode): said in the header. */
  hidden?: boolean;
  job?: JobView;
  error?: string;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { t, dir } = useT();
  const [at, setAt] = useState(start);
  const [talk, setTalk] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [full, setFull] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Leaving full screen with F keeps the walkthrough open; leaving it any other way (Esc) leaves the walkthrough too.
  const toggling = useRef(false);
  const wasFull = useRef(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  const total = scenes?.length ?? 0;
  const go = useCallback((n: number) => {
    setRevealed(false);
    setAt(Math.max(0, Math.min(Math.max(0, total - 1), n)));
  }, [total]);
  const showTalk = useCallback((on: boolean) => { setTalk(on); localStorage.setItem(TALK, on ? '1' : '0'); }, []);
  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) { toggling.current = true; void document.exitFullscreen().catch(() => { toggling.current = false; }); }
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => { setTalk(localStorage.getItem(TALK) !== '0'); box.current?.focus(); }, []);
  useEffect(() => { if (total && at > total - 1) setAt(total - 1); }, [at, total]);
  useEffect(() => {
    const change = () => {
      const on = Boolean(document.fullscreenElement);
      setFull(on);
      if (!on && wasFull.current && !toggling.current) close.current();
      wasFull.current = on;
      toggling.current = false;
    };
    wasFull.current = Boolean(document.fullscreenElement);
    setFull(wasFull.current);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  useEffect(() => {
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight', backward = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      // Enter and the space bar press a focused button as usual.
      const control = (e.target as HTMLElement | null)?.closest?.('button, a, input, textarea, select');
      if (e.key === 'Escape') onClose();
      else if (e.code === 'KeyS') showTalk(!talk);
      else if (e.code === 'KeyF') toggleFull();
      else if (e.key === forward || e.key === 'ArrowDown' || e.key === 'PageDown' || (!control && (e.key === ' ' || e.key === 'Enter'))) go(at + 1);
      else if (e.key === backward || e.key === 'ArrowUp' || e.key === 'PageUp' || (!control && e.key === 'Backspace')) go(at - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(total - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [at, dir, go, onClose, showTalk, talk, toggleFull, total]);

  const scene = scenes?.[Math.min(at, Math.max(0, total - 1))];
  const challenge = scene && isChallenge(scene);
  const beforeChallenge = scene?.kind === 'ask' && scenes?.some((s) => s.step === scene.step && isChallenge(s));
  const files = challenge && !revealed && !hidden ? documents?.filter((d) => scene.items.some((item) => item.file === d.file)) : undefined;
  // The previous ask's expected outcome, file descriptions and talk track can all give the answer away.
  const shown = challenge && !revealed ? {
    ...scene, title: start === at ? t('demo.challenge') : t('skills.inputs'), lead: t('demo.documentsNote'), say: '',
    items: scene.items.map(({ file, kind, title }) => ({ title: file || title, file, kind })),
  } : beforeChallenge ? { ...scene, lead: undefined, say: '', items: scene.items.map(({ file, kind, title }) => ({ file, kind, title })) } : scene;
  const sayDir = scene ? ownDirection(scene.say, dir) : undefined;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={t('walkthrough.label', { title })} tabIndex={-1}
      className="fixed inset-0 z-[80] flex flex-col bg-white outline-none">
      <style>{'@keyframes wt-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'}</style>
      <header className="flex items-center gap-3 px-5 py-3 sm:px-8">
        <img src="/icon.svg" alt="" className="size-7" />
        <p dir={ownDirection(title, dir)} className="min-w-0 truncate text-sm font-semibold text-ink" title={title}>{title}</p>
        {hidden && <Badge tone="amber">{t('presenter.on')}</Badge>}
        <span className="flex-1" />
        {scene && <span className="whitespace-nowrap text-xs tabular-nums text-muted">{t('walkthrough.sceneOf', { n: at + 1, total })}</span>}
        <button type="button" onClick={() => showTalk(!talk)} aria-pressed={talk} title={`${t(talk ? 'walkthrough.talkHide' : 'walkthrough.talkShow')} (S)`} aria-label={t(talk ? 'walkthrough.talkHide' : 'walkthrough.talkShow')}
          className={cx('rounded-lg p-2 transition', talk ? 'bg-brand-soft text-brand-dark' : 'text-muted hover:bg-white hover:text-ink')}><Captions className="size-4" /></button>
        <button type="button" onClick={toggleFull} title={`${t(full ? 'walkthrough.exitFullScreen' : 'walkthrough.fullScreen')} (F)`} aria-label={t(full ? 'walkthrough.exitFullScreen' : 'walkthrough.fullScreen')}
          className="rounded-lg p-2 text-muted transition hover:bg-white hover:text-ink">{full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}</button>
        <button type="button" onClick={onClose} title={`${t('walkthrough.leave')} (Esc)`} aria-label={t('walkthrough.leave')}
          className="rounded-lg p-2 text-muted transition hover:bg-white hover:text-ink"><X className="size-4" /></button>
      </header>

      <main className="discovery min-h-0 flex-1 overflow-auto px-5 scroll-thin sm:px-10 lg:px-16">
        <div className="mx-auto flex min-h-full max-w-6xl flex-col justify-center py-6">
          {shown ? <>
            <Scene key={at} scene={shown} files={files} figures={locale ? textDirection(locale) : dir} />
            {challenge && <Button className="mt-6 self-start" variant="quiet" aria-expanded={revealed} onClick={() => setRevealed(!revealed)}>
              {t(revealed ? 'demo.hideAnswer' : 'demo.reveal')}
            </Button>}
          </> : (
            <div className="mx-auto max-w-xl text-center">
              {error ? <TriangleAlert className="mx-auto size-8 text-amber-600" /> : <LoaderCircle className="mx-auto size-8 animate-spin text-brand" />}
              <p className="mt-4 text-2xl font-semibold text-ink">{t(error ? 'walkthrough.failed' : 'walkthrough.writing')}</p>
              {error ? <p className="mt-2 text-sm text-muted">{error}</p> : <JobLine job={job} className="mt-3 justify-center" />}
              {error && <Button className="mt-5" variant="primary" onClick={onRetry}>{t('walkthrough.tryAgain')}</Button>}
            </div>
          )}
        </div>
      </main>

      {scene && talk && shown?.say && (
        <section aria-label={t('walkthrough.talk')} className="border-t border-line bg-white/85 px-5 py-4 backdrop-blur sm:px-10 lg:px-16">
          <div className="mx-auto flex max-w-6xl flex-col gap-1 sm:flex-row sm:gap-6">
            <p className="eyebrow shrink-0 pt-1.5">{t('walkthrough.talk')}</p>
            <p dir={sayDir} className="text-lg leading-relaxed text-ink lg:text-xl">{scene.say}</p>
          </div>
        </section>
      )}

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 sm:px-8">
        <Button variant="ghost" icon={<ChevronLeft className="size-4" />} disabled={!scene || at === 0} onClick={() => go(at - 1)}>{t('walkthrough.back')}</Button>
        <div className="flex min-w-[10rem] flex-1 items-center gap-1">
          {(scenes ?? []).map((s, i) => (
            <button key={i} type="button" onClick={() => go(i)} aria-label={t('walkthrough.goTo', { n: i + 1, title: t(KIND[s.kind]) })} title={t('walkthrough.goTo', { n: i + 1, title: t(KIND[s.kind]) })}
              aria-current={i === at ? 'step' : undefined} className="group flex h-5 flex-1 items-center">
              <span className={cx('h-1.5 w-full rounded-full transition', i <= at ? 'bg-brand' : 'bg-line group-hover:bg-edge')} />
            </button>
          ))}
        </div>
        <Button variant="primary" disabled={!scene || at >= total - 1} onClick={() => go(at + 1)}>{t('walkthrough.next')}<ChevronRight className="size-4" /></Button>
        <p className="hidden w-full items-center justify-center gap-1.5 text-[11px] text-muted lg:flex">
          <Kbd>←</Kbd><Kbd>→</Kbd> {t('walkthrough.keys.move')} <span aria-hidden>·</span> <Kbd>S</Kbd> {t('walkthrough.keys.talk')} <span aria-hidden>·</span> <Kbd>F</Kbd> {t('walkthrough.keys.full')} <span aria-hidden>·</span> <Kbd>Esc</Kbd> {t('walkthrough.keys.leave')}
        </p>
      </footer>
    </div>
  );
}
