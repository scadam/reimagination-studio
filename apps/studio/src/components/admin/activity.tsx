'use client';

import { useMemo, useState } from 'react';
import { CATEGORIES } from '@/lib/insights/events';
import type { PersonRow, Report } from '@/lib/insights/types';
import { useT } from '../i18n';
import { Card, cx } from '../ui';
import { labels } from './format';
import { KindBadge, PlainHead, SearchBox, Section, Segmented, SortHead, StageBadge, useSort } from './parts';

/** The colour of each kind of work (events.ts), in the chart and in what people use. */
const COLOUR: Record<string, string> = {
  Visits: '#A6BED2', Setup: '#73869D', Evidence: '#946416', Analyse: '#2464B4', Case: '#1356A0', 'Demo servers': '#116475',
  Skills: '#154885', Exports: '#447FA2', Cowork: '#2E9E5B', 'Service owners': '#A1785C', Other: '#94A3B8',
};
const colourOf = (category: string) => COLOUR[category] ?? COLOUR.Other;

/**
 * Activity by day as one row for each kind of work done in the period: its name and total, then its days as bars scaled to that row's
 * own busiest day, so a kind done a few times a day reads as well as one done hundreds of times. Days run left to right in every
 * language.
 */
function Daily({ daily }: { daily: Report['daily'] }) {
  const { t, locale, f } = useT();
  const L = labels(t);
  const totals = new Map<string, number>();
  for (const d of daily) for (const [k, v] of Object.entries(d.cats)) totals.set(k, (totals.get(k) ?? 0) + v);
  const rows = [...new Set([...CATEGORIES, ...totals.keys()])].filter((k) => totals.get(k));
  if (!rows.length) return <p className="text-xs text-muted">{t('admin.noActivity')}</p>;
  const days = daily.length, mid = Math.floor((days - 1) / 2);
  const date = (day: string, weekday = false) => f.date(`${day}T12:00:00Z`, { ...(weekday ? { weekday: 'short' } : {}), day: 'numeric', month: 'short', timeZone: 'UTC' });
  const named = daily.map((d) => date(d.day, true));
  const grid = 'grid grid-cols-[minmax(0,9rem)_3.5rem_minmax(0,1fr)] items-center gap-x-3';
  return (
    <div className="space-y-1">
      {rows.map((k) => {
        const name = L.category(k), total = totals.get(k)!.toLocaleString(locale), max = Math.max(...daily.map((d) => d.cats[k] ?? 0));
        return (
          <div key={k} className={cx(grid, 'text-sm')}>
            <span className="truncate" title={name}>{name}</span>
            <span className="text-end font-medium tabular-nums">{total}</span>
            <div dir="ltr" className="border-b border-line">
              <svg viewBox={`0 0 ${days} 10`} preserveAspectRatio="none" className="block h-7 w-full" role="img" aria-label={name}>
                {daily.map((d, i) => {
                  const v = d.cats[k] ?? 0;
                  const h = v ? Math.max(0.8, (v / max) * 10) : 0;
                  return (
                    <g key={d.day}>
                      <title>{t('admin.dayCount', { day: named[i], category: name, n: v })}</title>
                      <rect x={i} y={0} width={1} height={10} fill="transparent" />
                      {v > 0 && <rect x={i + 0.15} y={10 - h} width={0.7} height={h} fill={colourOf(k)} />}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        );
      })}
      <div className={grid}>
        <span /><span />
        <div dir="ltr" className="relative h-4 whitespace-nowrap text-[10px] text-muted">
          <span className="absolute start-0">{date(daily[0].day)}</span>
          {days > 2 && <span className="absolute -translate-x-1/2" style={{ left: `${((mid + 0.5) / days) * 100}%` }}>{date(daily[mid].day)}</span>}
          <span className="absolute end-0">{date(daily[days - 1].day)}</span>
        </div>
      </div>
    </div>
  );
}

const count = (p: PersonRow, category: string) => p.counts[category] ?? 0;
const COLUMNS = {
  person: (p: PersonRow) => p.name || p.email,
  last: (p: PersonRow) => p.last,
  days: (p: PersonRow) => p.activeDays,
  real: (p: PersonRow) => p.real,
  stage: (p: PersonRow) => (p.stage === null ? null : ['started', 'evidence', 'analysed', 'refined', 'built', 'shared'].indexOf(p.stage)),
  visits: (p: PersonRow) => count(p, 'Visits'),
  evidence: (p: PersonRow) => count(p, 'Evidence'),
  analyses: (p: PersonRow) => count(p, 'Analyse'),
  case: (p: PersonRow) => count(p, 'Case'),
  servers: (p: PersonRow) => count(p, 'Demo servers'),
  skills: (p: PersonRow) => count(p, 'Skills'),
  exports: (p: PersonRow) => count(p, 'Exports'),
  failed: (p: PersonRow) => p.failures,
  inStudio: (p: PersonRow) => p.workshops,
  forge: (p: PersonRow) => p.forgeMedianMs,
};

/** Everyone who did something in the period: a panel that keeps its height, scrolls, filters and sorts. */
function People({ data }: { data: Report }) {
  const { t, locale } = useT();
  const L = labels(t);
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<'all' | 'real'>('all');
  const rows = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase(locale);
    return data.peopleRows.filter((p) => (scope === 'all' || p.real > 0) && (!needle || `${p.name} ${p.email}`.toLocaleLowerCase(locale).includes(needle)));
  }, [data.peopleRows, q, scope, locale]);
  const { sorted, sort, toggle } = useSort(rows, COLUMNS, { key: 'last', dir: 'desc' });
  const quiet = data.people.quiet;
  const head = (id: keyof typeof COLUMNS, label: string, className?: string) => <SortHead id={id} label={label} sort={sort} toggle={toggle} className={className} />;
  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="eyebrow me-2">{t('admin.people')}</h3>
        <SearchBox value={q} onChange={setQ} placeholder={t('admin.people.search')} className="w-56" />
        <Segmented
          value={scope} onChange={setScope} label={t('admin.people')}
          options={[{ value: 'all', label: <>{t('admin.cust.all')} <span className="text-xs opacity-60">{data.peopleRows.length}</span></> }, { value: 'real', label: <>{t('admin.people.realOnly')} <span className="text-xs opacity-60">{data.peopleRows.filter((p) => p.real > 0).length}</span></> }]}
        />
        <span className="ms-auto text-xs text-muted">
          {t('admin.showing', { shown: sorted.length, total: data.peopleRows.length })}
          {quiet.people > 0 && ` · ${t('admin.quiet', { count: quiet.people, workshops: quiet.workshops })}`}
        </span>
      </div>
      <div className="scroll-thin max-h-[480px] overflow-auto rounded-lg border border-line">
        <table className="w-full min-w-[1180px] text-sm">
          <thead>
            <tr>
              {head('person', t('admin.person'), 'ps-3')}
              {head('last', t('admin.lastActive'))}
              {head('days', t('admin.daysActive'))}
              {head('real', t('admin.col.real'))}
              {head('stage', t('admin.col.stage'))}
              {head('visits', t('admin.visits'))}
              {head('evidence', t('admin.evidence'))}
              {head('analyses', t('admin.analyses'))}
              {head('case', t('admin.case'))}
              {head('servers', t('admin.demoServers'))}
              {head('skills', t('admin.skills'))}
              {head('exports', t('admin.exports'))}
              {head('failed', t('admin.failed'))}
              {head('inStudio', t('admin.inTheStudio'))}
              {head('forge', t('admin.forgeMedian'))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((u) => (
              <tr key={u.email || u.name} className="border-t border-line align-middle hover:bg-wash">
                <td className="py-2 ps-3 pe-2"><p className="font-medium">{u.name || '—'}</p><p className="text-xs text-muted">{u.email}</p></td>
                <td className="whitespace-nowrap px-2 py-2" title={u.last}>{L.ago(u.last)}</td>
                <td className="px-2 py-2 tabular-nums">{u.activeDays}</td>
                <td className="px-2 py-2 tabular-nums">{u.real}</td>
                <td className="px-2 py-2">{u.stage ? <StageBadge stage={u.stage} /> : <span className="text-muted">—</span>}</td>
                <td className="px-2 py-2 tabular-nums">{count(u, 'Visits')}</td>
                <td className="px-2 py-2 tabular-nums">{count(u, 'Evidence')}</td>
                <td className="px-2 py-2 tabular-nums">{count(u, 'Analyse')}</td>
                <td className="px-2 py-2 tabular-nums">{count(u, 'Case')}</td>
                <td className="px-2 py-2 tabular-nums">{count(u, 'Demo servers')}</td>
                <td className="px-2 py-2 tabular-nums">{count(u, 'Skills')}</td>
                <td className="px-2 py-2 tabular-nums">{count(u, 'Exports')}</td>
                <td className={cx('px-2 py-2 tabular-nums', u.failures > 0 && 'text-[#B42318]')}>{u.failures}</td>
                <td className="px-2 py-2 text-xs text-muted">{t('admin.workshops', { count: u.workshops })}</td>
                <td className="px-2 py-2 tabular-nums">{L.duration(u.forgeMedianMs)}</td>
              </tr>
            ))}
            {!sorted.length && <tr><td colSpan={15} className="py-6 text-center text-xs text-muted">{data.peopleRows.length ? t('admin.cust.none') : t('admin.noActivity')}</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** The admin Activity tab: activity by day, how each kind of run went, everyone active, what people use, and the latest events. */
export function Activity({ data }: { data: Report }) {
  const { t, locale } = useT();
  const L = labels(t);
  const n = (v: number) => v.toLocaleString(locale);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Section title={t('admin.activityByDay')} hint={t('admin.activityByDayHint')}><Daily daily={data.daily} /></Section>
        <Section title={t('admin.runs')}>
          <table className="w-full text-sm">
            <thead><tr><PlainHead label={t('admin.run')} className="ps-0" /><PlainHead label={t('admin.count')} /><PlainHead label={t('admin.succeeded')} /><PlainHead label={t('admin.median')} /><PlainHead label={t('admin.p90')} /></tr></thead>
            <tbody>
              {data.runs.map((r) => (
                <tr key={r.kind} className="border-t border-line">
                  <td className="py-1.5" title={r.kind}>{L.kind(r.kind)}</td><td className="px-2 tabular-nums">{n(r.runs)}</td>
                  <td className={cx('px-2 tabular-nums', r.ok < r.runs && 'text-[#B42318]')}>{Math.round((r.ok / r.runs) * 100)}%</td>
                  <td className="px-2 tabular-nums">{L.duration(r.medianMs)}</td><td className="px-2 tabular-nums">{L.duration(r.p90Ms)}</td>
                </tr>
              ))}
              {!data.runs.length && <tr><td colSpan={5} className="py-3 text-xs text-muted">{t('admin.noRuns')}</td></tr>}
            </tbody>
          </table>
        </Section>
      </div>

      <People data={data} />

      <div className="grid gap-4 xl:grid-cols-[1fr_2fr]">
        <Section title={t('admin.whatPeopleUse')}>
          <div className="scroll-thin max-h-[420px] space-y-1.5 overflow-auto pe-1">
            {data.actions.map((a) => {
              const max = data.actions[0]?.count || 1;
              return (
                <div key={a.action} className="grid grid-cols-[13rem_1fr_3rem] items-center gap-2 text-sm">
                  <span className="truncate" title={a.action}>{L.action(a.action)}</span>
                  <span className="h-2 rounded-full" style={{ width: `${Math.max(2, (a.count / max) * 100)}%`, background: colourOf(a.category) }} />
                  <span className="text-end tabular-nums text-muted">{n(a.count)}</span>
                </div>
              );
            })}
          </div>
        </Section>
        <Section title={t('admin.recentActivity')}>
          <div className="scroll-thin max-h-[420px] overflow-auto">
            <table className="w-full text-sm">
              <tbody>
                {data.recent.map((e, i) => (
                  <tr key={`${e.t}${i}`} className="border-t border-line first:border-0">
                    <td className="whitespace-nowrap py-1.5 pe-3 text-xs text-muted" title={e.t}>{L.ago(e.t)}</td>
                    <td className="pe-3" title={e.email}>{e.who || '—'}</td>
                    <td className="pe-3">{L.action(e.action)}</td>
                    <td className="max-w-[260px] truncate pe-3 text-xs text-muted" title={e.detail}>
                      {e.customer ? <span className="inline-flex items-center gap-1.5"><span className="text-ink">{e.customer}</span>{e.kind && e.kind !== 'real' ? <KindBadge kind={e.kind} /> : null}</span> : e.detail}
                    </td>
                    <td className={cx('whitespace-nowrap text-xs tabular-nums', e.ok === false ? 'text-[#B42318]' : 'text-muted')}>{e.ok === false ? t('admin.failedShort') : e.ms ? L.duration(e.ms) : ''}</td>
                  </tr>
                ))}
                {!data.recent.length && <tr><td className="py-3 text-xs text-muted">{t('admin.noActivity')}</td></tr>}
              </tbody>
            </table>
          </div>
        </Section>
      </div>
    </div>
  );
}
