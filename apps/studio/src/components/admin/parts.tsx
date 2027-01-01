'use client';

import { ArrowDown, ArrowUp, ChevronsUpDown, Search, X } from 'lucide-react';
import { useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { STAGES, type Kind, type Stage } from '@/lib/insights/types';
import { useT } from '../i18n';
import { Badge, Card, cx } from '../ui';
import { KIND_TONE, labels, STAGE_COLOUR } from './format';

/** A headline number with how it compares to the period before. */
export function Metric({ label, value, sub, delta, hint }: { label: string; value: ReactNode; sub?: ReactNode; delta?: ReactNode; hint?: string }) {
  return (
    <Card className="relative overflow-hidden p-4">
      <span className="bg-brand absolute inset-x-0 top-0 h-[3px]" />
      <p className="line-clamp-2 min-h-8 text-xs text-muted" title={hint ?? label}>{label}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <p className="text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
        {delta}
      </div>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </Card>
  );
}

/** Up or down on the period before. `bad` is for counts where more is worse. */
export function Delta({ now, prev, days, bad }: { now: number; prev: number; days: number; bad?: boolean }) {
  const { t, locale } = useT();
  if (!now && !prev) return null;
  const change = now - prev;
  const good = change > 0 !== Boolean(bad);
  return (
    <span
      title={t('admin.vsPrev', { prev: prev.toLocaleString(locale), days })}
      className={cx('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums', !change ? 'bg-slate-100 text-muted' : good ? 'bg-[#E7F6EC] text-[#1A7F37]' : 'bg-[#FFF3DD] text-[#9A5B00]')}
    >
      {!change ? '=' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change).toLocaleString(locale)}`}
    </span>
  );
}

/** Whether an organisation is real, demo, sample or still to decide, with why on hover; a model's medium-confidence verdict reads "likely". */
export function KindBadge({ kind, by, reason, confidence }: { kind: Kind; by?: string; reason?: string; confidence?: string }) {
  const { t } = useT();
  const L = labels(t);
  // A check that only found something by that name on the web is shown as a likelihood, not a fact.
  const likely = by === 'model' && confidence === 'medium' && (kind === 'real' || kind === 'demo');
  return <Badge tone={KIND_TONE[kind]} className={likely ? 'border border-dashed border-current/40' : undefined} title={by ? L.why(by, reason) : undefined}>{likely ? t(kind === 'real' ? 'admin.who.likelyReal' : 'admin.who.likelyDemo') : L.who(kind)}</Badge>;
}

/** How far a workshop or person has got: the stage's colour and name, with what the stage means on hover. */
export function StageBadge({ stage }: { stage: Stage }) {
  const { t } = useT();
  const L = labels(t);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs" title={L.stageHint(stage)}>
      <span className="size-2 rounded-full" style={{ background: STAGE_COLOUR[stage] }} />{L.stage(stage)}
    </span>
  );
}

/** The six stages as dots: filled where the workshop got to. */
export function StageDots({ reached, stage, label = true }: { reached: Stage[]; stage: Stage; label?: boolean }) {
  const { t, dir } = useT();
  const L = labels(t);
  return (
    <span className="inline-flex items-center gap-1.5" title={reached.map(L.stage).join(dir === 'rtl' ? ' ← ' : ' → ')}>
      <span className="flex items-center gap-0.5">
        {STAGES.map((s) => <span key={s} className="size-2 rounded-full" style={{ background: reached.includes(s) ? STAGE_COLOUR[s] : '#D4E3ED' }} />)}
      </span>
      {label && <span className="text-xs text-muted">{L.stage(stage)}</span>}
    </span>
  );
}

/** How many real workshops got as far as each stage. */
export function Funnel({ stages, base }: { stages: { stage: Stage; count: number }[]; base: number }) {
  const { t, locale } = useT();
  const L = labels(t);
  return (
    <div className="space-y-2">
      {stages.map((s) => {
        const share = base ? s.count / base : 0;
        return (
          <div key={s.stage} className="grid grid-cols-[8rem_1fr_5.5rem] items-center gap-2 text-sm" title={L.stageHint(s.stage)}>
            <span className="truncate" title={L.stage(s.stage)}>{L.stage(s.stage)}</span>
            <span className="h-5 overflow-hidden rounded-md bg-slate-100">
              <span className="block h-full rounded-md" style={{ width: `${s.count ? Math.max(share * 100, 3) : 0}%`, background: STAGE_COLOUR[s.stage] }} />
            </span>
            <span className="text-end tabular-nums"><b className="font-semibold">{s.count.toLocaleString(locale)}</b> <span className="text-xs text-muted">{Math.round(share * 100)}%</span></span>
          </div>
        );
      })}
    </div>
  );
}

/** A short ranked list with a bar behind each number. */
export function Bars({ rows, colour = '#154885', empty }: { rows: { label: string; value: number; sub?: string }[]; colour?: string; empty?: string }) {
  const { locale } = useT();
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-xs text-muted">{empty}</p>;
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-2 text-sm" title={r.sub}>
          <div className="relative min-w-0 overflow-hidden rounded-md bg-wash px-2 py-1">
            <span className="absolute inset-y-0 start-0 rounded-md opacity-25" style={{ width: `${(r.value / max) * 100}%`, background: colour }} />
            <span className="relative block truncate" title={r.label}>{r.label}</span>
          </div>
          <span className="text-end tabular-nums text-muted">{r.value.toLocaleString(locale)}</span>
        </div>
      ))}
    </div>
  );
}

/** A titled card for one part of an admin tab, with an optional hint under the title and something on its right. */
export function Section({ title, hint, right, children, className }: { title: string; hint?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cx('p-4', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="eyebrow">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
        </div>
        {right}
      </div>
      {children}
    </Card>
  );
}

/** A row of buttons of which one is chosen, for tabs and filters. */
export function Segmented<V extends string>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: { value: V; label: ReactNode; title?: string }[]; label?: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-line bg-white/70 p-0.5">
      {options.map((o) => (
        <button
          key={o.value} type="button" title={o.title} aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cx('whitespace-nowrap rounded-md px-2.5 py-1 text-sm', o.value === value ? 'bg-brand-soft font-medium text-brand-dark' : 'text-muted hover:bg-white')}
        >{o.label}</button>
      ))}
    </div>
  );
}

/** A search field with a button that clears it. */
export function SearchBox({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  const { t } = useT();
  return (
    <label className={cx('relative block', className)}>
      <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
      <input
        value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="h-8 w-full rounded-lg border border-line bg-white ps-8 pe-7 text-sm outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15"
      />
      {value && (
        <button type="button" aria-label={t('admin.clearSearch')} onClick={() => onChange('')} className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:bg-gray-100 hover:text-ink">
          <X className="size-3.5" />
        </button>
      )}
    </label>
  );
}

type Direction = 'asc' | 'desc';
type Value = string | number | null | undefined;

/** Sort rows by a column. A text column starts A to Z and a number column largest first; empty values always go last. */
export function useSort<R>(rows: R[], columns: Record<string, (row: R) => Value>, initial: { key: string; dir: Direction }) {
  const { locale } = useT();
  const [sort, setSort] = useState(initial);
  const sorted = useMemo(() => {
    const get = columns[sort.key];
    if (!get) return rows;
    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), locale, { numeric: true, sensitivity: 'base' });
      return order * factor;
    });
  }, [rows, columns, sort, locale]);
  const toggle = (key: string) => setSort((s) => {
    if (s.key === key) return { key, dir: s.dir === 'asc' ? 'desc' : 'asc' };
    const sample = rows.map((r) => columns[key]?.(r)).find((v) => v != null);
    return { key, dir: typeof sample === 'string' ? 'asc' : 'desc' };
  });
  return { sorted, sort, toggle };
}

/** A column heading that sorts, and stays in view while the rows scroll beneath it. */
export function SortHead({ id, label, sort, toggle, className }: { id: string; label: string; sort: { key: string; dir: Direction }; toggle: (key: string) => void; className?: string }) {
  const active = sort.key === id;
  return (
    <th aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cx('sticky top-0 z-10 bg-white px-2 py-2 text-start font-normal shadow-[0_1px_0_var(--color-line)]', className)}>
      <button type="button" onClick={() => toggle(id)} className={cx('inline-flex items-center gap-1 whitespace-nowrap text-xs hover:text-ink', active ? 'font-semibold text-ink' : 'text-muted')}>
        {label}
        {active ? (sort.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ChevronsUpDown className="size-3 opacity-40" />}
      </button>
    </th>
  );
}

/** A plain heading cell that stays in view, for columns that do not sort. */
export function PlainHead({ label, className }: { label: string; className?: string }) {
  return <th className={cx('sticky top-0 z-10 bg-white px-2 py-2 text-start text-xs font-normal text-muted shadow-[0_1px_0_var(--color-line)]', className)}>{label}</th>;
}

/** The nearest ancestor that scrolls its content (the admin page scrolls inside <main>), or null when the window scrolls. */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (/auto|scroll|overlay/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

/**
 * Lets a scroll box fill the screen: its max height becomes the height of the area the page scrolls in, less what is above the box
 * and what follows it on the page, less `gap`, and never less than `min`. Measured on mount, when the window is resized and whenever
 * the page's content changes size (a note appearing above it, filters wrapping onto two lines).
 */
export function useFillHeight(ref: RefObject<HTMLElement | null>, { gap = 0, min = 320 }: { gap?: number; min?: number } = {}) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const scroller = scrollerOf(box);
    const content = (scroller ? [...scroller.children].find((c) => c.contains(box)) : document.body) ?? box;
    let frame = 0;
    const fit = () => {
      frame = 0;
      const at = box.getBoundingClientRect();
      // Where the box starts in the content, however far the page is scrolled, so that scrolling never changes its height.
      const above = scroller ? at.top - scroller.getBoundingClientRect().top - scroller.clientTop + scroller.scrollTop : at.top + window.scrollY;
      const below = content.getBoundingClientRect().bottom - at.bottom;
      const visible = scroller ? scroller.clientHeight : window.innerHeight;
      const height = `${Math.max(min, Math.floor(visible - above - below - gap))}px`;
      if (box.style.maxHeight !== height) box.style.maxHeight = height;
    };
    // Answered in the next frame: changing the box's height within the observer's own callback makes the browser report a resize loop.
    const soon = () => { if (!frame) frame = requestAnimationFrame(fit); };
    fit();
    const watch = new ResizeObserver(soon);
    watch.observe(scroller ?? document.documentElement);
    if (content !== box) watch.observe(content);
    window.addEventListener('resize', soon);
    return () => { watch.disconnect(); window.removeEventListener('resize', soon); cancelAnimationFrame(frame); };
  }, [ref, gap, min]);
}
