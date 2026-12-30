'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { compactMoney } from '@/lib/case';
import { cashRange, type ChartData, type Fmt, percent, type Segment } from '@/lib/case/explain';
import type { RolloutMonth } from '@/lib/case/rollout';
import { cx } from './ui';

const PAD = { l: 50, r: 12, t: 26, b: 34 };

function niceStep(range: number): number {
  const raw = range / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const n = raw / magnitude;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * magnitude;
}

/**
 * A year of cost against a year of outcome: the credits stacked by who uses them, with the range they may fall in,
 * beside what the outcomes are worth (cash and value). The dashed line marks the high end of the cost on the outcome
 * column: below it, the outcomes have paid for the agent. The part the risk adjustment takes off is drawn hatched above the
 * outcomes. The column for the outcomes is empty, and says so, when the case claims no money: what is at stake is context and
 * is never drawn against the cost. The chart is drawn left to right in every language; its tooltip reads in the page's direction.
 */
export function CostChart({ data, f }: { data: ChartData; f: Fmt }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<(Segment & { x: number; y: number }) | null>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const g = useMemo(() => {
    const { w, h } = size;
    if (w < 160 || h < 120 || data.max <= 0) return null;
    const step = niceStep(data.max * 1.08);
    const hi = Math.ceil((data.max * 1.08) / step) * step;
    const iw = w - PAD.l - PAD.r, ih = h - PAD.t - PAD.b;
    const y = (v: number) => PAD.t + ih - (v / hi) * ih;
    const ticks: number[] = [];
    for (let v = 0; v <= hi + step / 2; v += step) ticks.push(v);
    const cw = Math.max(48, Math.min(112, iw * 0.24));
    const columns = { cost: PAD.l + iw * 0.27, value: PAD.l + iw * 0.7 };
    const stack = (segs: Segment[], cx: number) => {
      let base = 0;
      return segs.map((s) => {
        const top = base + s.value;
        const r = { ...s, x: cx - cw / 2, y: y(top), w: cw, h: Math.max(1, y(base) - y(top)) };
        base = top;
        return r;
      });
    };
    return { w, h, iw, ih, y, ticks, cw, columns, cost: stack(data.cost, columns.cost), value: stack(data.value, columns.value) };
  }, [size, data]);

  const range = data.costRange;
  const breakEven = g && range && data.valueTotal > 0 ? g.y(range.high) : null;
  // What the risk adjustment takes off, drawn hatched on top of the outcomes: what the case claims is the solid part.
  const risk = data.adjustment > 0 && data.valueTotal > 0
    ? {
        key: 'risk', label: f.t('case.riskLabel'), value: data.adjustment, color: '#61778B',
        short: `−${percent(data.adjustment / (data.valueTotal + data.adjustment), f)} ${f.t('case.riskTermLabel')}`,
        note: `−${compactMoney(data.adjustment, f.currency, f.locale)} (${percent(data.adjustment / (data.valueTotal + data.adjustment), f)})`,
      }
    : null;

  return (
    <div ref={box} className="relative min-h-[220px] flex-1" onMouseLeave={() => setHover(null)}>
      {g && (
        <svg width={g.w} height={g.h} className="absolute inset-0 overflow-visible [direction:ltr]" role="img"
          aria-label={f.t('case.chartAria', { cost: cashRange(range, f), value: data.valueTotal > 0 ? compactMoney(data.valueTotal, f.currency, f.locale) : '—' })}>
          <defs>
            <pattern id={`${id}h`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="#61778B" strokeOpacity="0.35" strokeWidth="2" />
            </pattern>
          </defs>
          {g.ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={g.w - PAD.r} y1={g.y(v)} y2={g.y(v)} stroke={v === 0 ? '#A6BED2' : '#E6EFF5'} strokeWidth={1} />
              <text x={PAD.l - 8} y={g.y(v) + 3.5} textAnchor="end" fontSize={10} fill="#41556F">{compactMoney(v, f.currency, f.locale)}</text>
            </g>
          ))}
          {g.cost.map((s) => (
            <rect key={s.key} x={s.x} y={s.y} width={s.w} height={s.h} rx={3} fill={s.color} stroke="#fff" strokeWidth={1}
              onMouseEnter={() => setHover({ ...s, x: s.x + s.w, y: s.y })} className="cursor-default" />
          ))}
          {range && range.high > range.low && (
            <g stroke="#123D70" strokeWidth={1.25}>
              <line x1={g.columns.cost + g.cw / 2 + 10} x2={g.columns.cost + g.cw / 2 + 10} y1={g.y(range.low)} y2={g.y(range.high)} />
              <line x1={g.columns.cost + g.cw / 2 + 5} x2={g.columns.cost + g.cw / 2 + 15} y1={g.y(range.low)} y2={g.y(range.low)} />
              <line x1={g.columns.cost + g.cw / 2 + 5} x2={g.columns.cost + g.cw / 2 + 15} y1={g.y(range.high)} y2={g.y(range.high)} />
            </g>
          )}
          {range && (
            <text x={g.columns.cost} y={g.y(range.high) - 8} textAnchor="middle" fontSize={12} fontWeight={600} fill="#0F1725">{cashRange(range, f)}</text>
          )}
          {g.value.map((s) => (
            <g key={s.key} onMouseEnter={() => setHover({ ...s, x: s.x + s.w, y: s.y })}>
              <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={3} fill={s.color} stroke="#fff" strokeWidth={1} />
              {s.h >= 18 && (
                <text x={s.x + s.w / 2} y={s.y + s.h / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="#fff" pointerEvents="none">
                  {compactMoney(s.value, f.currency, f.locale)}
                </text>
              )}
            </g>
          ))}
          {risk && (
            <g onMouseEnter={() => setHover({ ...risk, x: g.columns.value + g.cw / 2, y: g.y(data.valueTotal + data.adjustment) })}>
              <rect x={g.columns.value - g.cw / 2} y={g.y(data.valueTotal + data.adjustment)} width={g.cw} height={Math.max(1, g.y(data.valueTotal) - g.y(data.valueTotal + data.adjustment))} rx={3}
                fill={`url(#${id}h)`} stroke="#61778B" strokeDasharray="4 3" />
              {g.y(data.valueTotal) - g.y(data.valueTotal + data.adjustment) >= 14 && (
                <text x={g.columns.value} y={(g.y(data.valueTotal) + g.y(data.valueTotal + data.adjustment)) / 2 + 3.5} textAnchor="middle" fontSize={10} fontWeight={600} fill="#4B5563" pointerEvents="none">
                  {risk.short}
                </text>
              )}
            </g>
          )}
          {data.valueTotal > 0 && (
            <text x={g.columns.value} y={g.y(data.valueTotal + data.adjustment) - 8} textAnchor="middle" fontSize={12} fontWeight={600} fill="#0F1725">{compactMoney(data.valueTotal, f.currency, f.locale)}</text>
          )}
          {data.valueTotal <= 0 && (
            <text x={g.columns.value} y={g.y(0) - 10} textAnchor="middle" fontSize={11} fontStyle="italic" fill="#41556F">{f.t('case.ladder.noMoney')}</text>
          )}
          {breakEven !== null && (
            <g>
              <line x1={g.columns.cost + g.cw / 2 + 18} x2={g.columns.value + g.cw / 2 + 6} y1={breakEven} y2={breakEven} stroke="#123D70" strokeOpacity={0.55} strokeDasharray="4 3" />
              <text x={g.columns.value + g.cw / 2 + 8} y={breakEven + 3.5} fontSize={10} fill="#123D70">{f.t('case.chartBreakEven')}</text>
            </g>
          )}
          <text x={g.columns.cost} y={g.h - 14} textAnchor="middle" fontSize={11} fontWeight={600} fill="#0F1725">{f.t('case.chartCost')}</text>
          <text x={g.columns.cost} y={g.h - 2} textAnchor="middle" fontSize={10} fill="#41556F">{f.t('case.chartCostSub')}</text>
          <text x={g.columns.value} y={g.h - 14} textAnchor="middle" fontSize={11} fontWeight={600} fill="#0F1725">{f.t('case.chartValue')}</text>
          <text x={g.columns.value} y={g.h - 2} textAnchor="middle" fontSize={10} fill="#41556F">{f.t('case.chartValueSub')}</text>
        </svg>
      )}
      {!g && data.max <= 0 && <p className="grid h-full place-items-center text-sm text-muted">{f.t('case.verdict.none')}</p>}
      {g && hover && (
        <div className={cx('pointer-events-none absolute z-10 w-52 rounded-lg border border-line bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur')}
          style={{ left: Math.min(hover.x + 8, g.w - 212), top: Math.max(0, hover.y - 8) }}>
          <p className="font-semibold text-ink">{hover.label}</p>
          <p className="text-muted">{hover.note}</p>
        </div>
      )}
    </div>
  );
}

/** The legend under the chart: who uses the credits, the outcomes that carry money, and the risk adjustment when one is taken off. */
export function CostLegend({ data, f }: { data: ChartData; f: Fmt }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
      {[...data.cost, ...data.value].map((s) => (
        <span key={s.key} className="flex min-w-0 items-center gap-1.5" title={[s.label, s.note].filter(Boolean).join('\n')}>
          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
          <span className="max-w-[14rem] truncate">{s.label}</span>
        </span>
      ))}
      {data.adjustment > 0 && data.valueTotal > 0 && (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-sm border border-dashed border-[#61778B] bg-[repeating-linear-gradient(135deg,rgba(138,148,166,0.45)_0,rgba(138,148,166,0.45)_2px,transparent_2px,transparent_5px)]" />
          <span>{f.t('case.riskLabel')}</span>
        </span>
      )}
    </div>
  );
}

const ROLLOUT_PAD = { l: 50, r: 10, t: 12, b: 24 };
const COST = '#2464B4', BENEFIT = '#15803D';

/**
 * The rollout month by month: the cost of each month as a bar (the high end of the range) and the benefit as a line, so the two read
 * apart without colour. A month's figures show on pointing at it; the legend names both. Time runs left to right in every language.
 */
export function RolloutChart({ months, f }: { months: RolloutMonth[]; f: Fmt }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const h = 180;
  const g = useMemo(() => {
    const top = Math.max(...months.map((m) => Math.max(m.cost?.high ?? 0, m.value)));
    if (width < 200 || top <= 0) return null;
    const step = niceStep(top * 1.08);
    const hi = Math.ceil((top * 1.08) / step) * step;
    const iw = width - ROLLOUT_PAD.l - ROLLOUT_PAD.r, ih = h - ROLLOUT_PAD.t - ROLLOUT_PAD.b;
    const slot = iw / months.length;
    const x = (i: number) => ROLLOUT_PAD.l + slot * i + slot / 2;
    const y = (v: number) => ROLLOUT_PAD.t + ih - (v / hi) * ih;
    const ticks: number[] = [];
    for (let v = 0; v <= hi + step / 2; v += step) ticks.push(v);
    return { slot, x, y, ticks, line: months.map((m, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(m.value).toFixed(1)}`).join(' ') };
  }, [months, width]);
  const short = new Intl.DateTimeFormat(f.locale, { month: 'short', timeZone: 'UTC' });
  const long = new Intl.DateTimeFormat(f.locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const when = (date: string) => new Date(`${date}-01T00:00:00Z`);
  const last = months[months.length - 1];
  const shown = hover !== null ? months[hover] : null;
  return (
    <div>
      <div ref={box} className="relative h-[180px]" onMouseLeave={() => setHover(null)}>
        {g && (
          <svg width={width} height={h} className="absolute inset-0 overflow-visible [direction:ltr]" role="img"
            aria-label={f.t('case.rollout.chartAria', { cost: cashRange(last?.cost ?? null, f), value: compactMoney(last?.value ?? 0, f.currency, f.locale) })}>
            {g.ticks.map((v) => (
              <g key={v}>
                <line x1={ROLLOUT_PAD.l} x2={width - ROLLOUT_PAD.r} y1={g.y(v)} y2={g.y(v)} stroke={v === 0 ? '#A6BED2' : '#E6EFF5'} strokeWidth={1} />
                <text x={ROLLOUT_PAD.l - 8} y={g.y(v) + 3.5} textAnchor="end" fontSize={10} fill="#41556F">{compactMoney(v, f.currency, f.locale)}</text>
              </g>
            ))}
            {months.map((m, i) => (
              <g key={m.date} onMouseEnter={() => setHover(i)}>
                <rect x={g.x(i) - g.slot / 2} y={ROLLOUT_PAD.t} width={g.slot} height={h - ROLLOUT_PAD.t - ROLLOUT_PAD.b} fill={hover === i ? '#F1F8FC' : 'transparent'} />
                <rect x={g.x(i) - g.slot * 0.3} y={g.y(m.cost?.high ?? 0)} width={g.slot * 0.6} height={Math.max(0, g.y(0) - g.y(m.cost?.high ?? 0))} rx={1.5} fill={COST} />
                {i % 3 === 0 && (
                  <text x={g.x(i)} y={h - 8} textAnchor="middle" fontSize={10} fill="#41556F">{(i === 0 || m.date.endsWith('-01') ? long : short).format(when(m.date))}</text>
                )}
              </g>
            ))}
            <path d={g.line} fill="none" stroke={BENEFIT} strokeWidth={2} pointerEvents="none" />
            {months.map((m, i) => <circle key={m.date} cx={g.x(i)} cy={g.y(m.value)} r={hover === i ? 3.5 : 2} fill={BENEFIT} pointerEvents="none" />)}
          </svg>
        )}
        {g && shown && (
          <div className="pointer-events-none absolute z-10 w-48 rounded-lg border border-line bg-white/95 px-3 py-2 text-xs shadow-md"
            style={{ left: Math.min(g.x(hover!) + 8, width - 200), top: 0 }}>
            <p className="font-semibold text-ink">{long.format(when(shown.date))}</p>
            <p className="text-muted">{f.t('case.rollout.chartCost')}: {cashRange(shown.cost, f)}</p>
            <p className="text-muted">{f.t('case.rollout.chartValue')}: {compactMoney(shown.value, f.currency, f.locale)}</p>
          </div>
        )}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2 rounded-sm" style={{ background: COST }} />{f.t('case.rollout.chartCost')}</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full" style={{ background: BENEFIT }} />{f.t('case.rollout.chartValue')}</span>
      </div>
    </div>
  );
}
