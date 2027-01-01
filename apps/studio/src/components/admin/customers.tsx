'use client';

import { ChevronDown, ChevronRight, Download, Sparkles } from 'lucide-react';
import { Fragment, useMemo, useRef, useState } from 'react';
import { compactMoney } from '@/lib/case';
import { STAGES, type CustomerRow, type Kind, type Report, type Stage } from '@/lib/insights/types';
import { saveBlob } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx } from '../ui';
import { csvCell, labels } from './format';
import type { CheckState } from './impact';
import { KindBadge, PlainHead, SearchBox, Segmented, SortHead, StageDots, useFillHeight, useSort } from './parts';

/** Which organisations the Organisations tab lists: real, demo, still to decide, or all. */
export type CustomerFilter = 'real' | 'demo' | 'review' | 'all';

const stageIndex = (s: Stage) => STAGES.indexOf(s);
const KIND_ORDER: Record<Kind, number> = { real: 0, review: 1, demo: 2, sample: 3 };

/** Sorting an organisation by its money: the largest single figure, as the currencies cannot be added. */
const COLUMNS = {
  name: (c: CustomerRow) => c.name,
  kind: (c: CustomerRow) => KIND_ORDER[c.kind],
  sector: (c: CustomerRow) => c.sector ?? null,
  people: (c: CustomerRow) => c.people.length,
  stage: (c: CustomerRow) => stageIndex(c.stage),
  workshops: (c: CustomerRow) => c.workshops,
  skills: (c: CustomerRow) => c.skills,
  servers: (c: CustomerRow) => c.servers,
  value: (c: CustomerRow) => c.benefit[0]?.value ?? null,
  last: (c: CustomerRow) => c.lastActive,
};

/**
 * The admin Organisations tab: every organisation with its people, stage, workshops, skills, demo servers and value, to search, filter, sort,
 * expand to its workshops and export as CSV. The owners mark an organisation real or demo here, or have a model check the undecided ones.
 */
export function Customers({ data, check, decide, filter, setFilter }: {
  data: Report; check: CheckState; decide: (keys: string[], kind: 'real' | 'demo' | null) => Promise<void>; filter: CustomerFilter; setFilter: (f: CustomerFilter) => void;
}) {
  const { t, locale } = useT();
  const L = labels(t);
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState(false);
  const [reached, setReached] = useState<Stage | 'any'>('any');
  const [open, setOpen] = useState<Set<string>>(new Set());
  // The table scrolls in a box that reaches the bottom of the screen, however tall the screen is.
  const box = useRef<HTMLDivElement>(null);
  useFillHeight(box);

  const rows = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase(locale);
    return data.customerRows.filter((c) =>
      (filter === 'all' || c.kind === filter)
      && (!recent || c.lastActive >= data.since)
      && (reached === 'any' || stageIndex(c.stage) >= stageIndex(reached))
      && (!needle || [c.name, ...c.aliases, ...c.people, c.sector ?? '', c.reason ?? ''].some((s) => s.toLocaleLowerCase(locale).includes(needle))));
  }, [data.customerRows, data.since, filter, recent, reached, q, locale]);
  const { sorted, sort, toggle } = useSort(rows, COLUMNS, { key: 'last', dir: 'desc' });
  const workshopsOf = (key: string) => data.workshopRows.filter((w) => w.customerKey === key);
  const flip = (key: string) => setOpen((s) => { const next = new Set(s); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  const count = (k: CustomerFilter) => (k === 'all' ? data.customerRows.length : data.customers[k]);
  const pending = data.classifier.pending, unsure = data.classifier.unsure;

  /** The organisations as shown (filtered and sorted) in a spreadsheet, for a report. */
  const exportCsv = () => {
    const cell = csvCell;
    const head = [t('admin.col.customer'), t('admin.col.kind'), t('admin.col.sector'), t('admin.people'), t('admin.col.stage'), t('admin.col.workshops'), t('admin.skills'), t('admin.col.servers'), t('admin.col.value'), t('admin.lastActive')];
    const lines = sorted.map((c) => [c.name, L.who(c.kind), c.sector ?? '', c.people.join('; '), L.stage(c.stage), c.workshops, c.skills, c.servers, c.benefit.map((b) => `${b.currency} ${Math.round(b.value)}`).join('; '), c.lastActive.slice(0, 10)].map(cell).join(','));
    saveBlob(new Blob([`\ufeff${[head.map(cell).join(','), ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' }), `reimagination-studio-customers-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  return (
    <div className="space-y-3">
      {(pending > 0 || unsure > 0 || check.running || check.note || check.connect) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white/80 px-4 py-2.5 text-sm">
          <Sparkles className="size-4 shrink-0 text-brand" />
          <p className="min-w-0 flex-1 text-xs text-muted">
            {check.running ? check.note || t('admin.review.checking') : check.connect ? t('admin.review.connect') : check.note || t('admin.cust.checkHint', { pending, unsure })}
          </p>
          {pending > 0 || check.connect ? (
            <Button size="sm" variant="primary" busy={check.running} icon={<Sparkles className="size-3.5" />} onClick={() => check.run()}>{check.connect ? t('admin.review.connectAction') : t('admin.review.check')}</Button>
          ) : null}
          {unsure > 0 && pending === 0 && <Button size="sm" busy={check.running} onClick={() => check.run(true)}>{t('admin.cust.recheck')}</Button>}
        </div>
      )}

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} placeholder={t('admin.cust.search')} className="w-56" />
          <Segmented
            value={filter} onChange={setFilter} label={t('admin.cust.kind')}
            options={(['real', 'demo', 'review', 'all'] as const).map((k) => ({ value: k, label: <>{k === 'all' ? t('admin.cust.all') : L.who(k)} <span className="text-xs opacity-60">{count(k)}</span></> }))}
          />
          <select value={reached} onChange={(e) => setReached(e.target.value as Stage | 'any')} aria-label={t('admin.cust.reached')} className="h-8 rounded-lg border border-line bg-white px-2 text-sm outline-none focus:border-brand">
            <option value="any">{t('admin.cust.anyStage')}</option>
            {STAGES.slice(1).map((s) => <option key={s} value={s}>{t('admin.cust.reachedStage', { stage: L.stage(s) })}</option>)}
          </select>
          <button
            type="button" aria-pressed={recent} onClick={() => setRecent((v) => !v)}
            className={cx('h-8 rounded-lg border px-2.5 text-sm', recent ? 'border-brand/40 bg-brand-soft font-medium text-brand-dark' : 'border-line bg-white text-muted hover:text-ink')}
          >{t('admin.cust.active', { days: data.days })}</button>
          <span className="ms-auto text-xs text-muted">{t('admin.showing', { shown: sorted.length, total: data.customerRows.length })}</span>
          <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} disabled={!sorted.length} onClick={exportCsv}>{t('admin.cust.export')}</Button>
        </div>

        <div ref={box} className="scroll-thin overflow-auto rounded-lg border border-line">
          <table className="w-full min-w-[1040px] text-sm">
            <thead>
              <tr>
                <th className="sticky top-0 z-10 w-6 bg-white shadow-[0_1px_0_var(--color-line)]" />
                <SortHead id="name" label={t('admin.col.customer')} sort={sort} toggle={toggle} />
                <SortHead id="kind" label={t('admin.col.kind')} sort={sort} toggle={toggle} />
                <SortHead id="sector" label={t('admin.col.sector')} sort={sort} toggle={toggle} />
                <SortHead id="people" label={t('admin.people')} sort={sort} toggle={toggle} />
                <SortHead id="stage" label={t('admin.col.stage')} sort={sort} toggle={toggle} />
                <SortHead id="workshops" label={t('admin.col.workshops')} sort={sort} toggle={toggle} />
                <SortHead id="skills" label={t('admin.skills')} sort={sort} toggle={toggle} />
                <SortHead id="servers" label={t('admin.col.servers')} sort={sort} toggle={toggle} />
                <SortHead id="value" label={t('admin.col.value')} sort={sort} toggle={toggle} />
                <SortHead id="last" label={t('admin.lastActive')} sort={sort} toggle={toggle} />
                <PlainHead label={t('admin.col.decide')} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => {
                const expanded = open.has(c.key);
                return (
                  <Fragment key={c.key}>
                    <tr className="border-t border-line align-middle hover:bg-wash">
                      <td className="ps-1">
                        <button type="button" aria-expanded={expanded} aria-label={c.name} onClick={() => flip(c.key)} className="rounded p-1 text-muted hover:bg-gray-100">
                          {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                        </button>
                      </td>
                      <td className="max-w-[260px] px-2 py-2">
                        <p className="truncate font-medium" title={c.name}>{c.name}</p>
                        {c.aliases.length > 1 && <p className="truncate text-[11px] text-muted" title={c.aliases.join(', ')}>{t('admin.cust.spelledAs', { names: c.aliases.filter((a) => a !== c.name).join(', ') })}</p>}
                      </td>
                      <td className="px-2 py-2"><KindBadge kind={c.kind} by={c.by} reason={c.reason} confidence={c.confidence} /></td>
                      <td className="max-w-[150px] truncate px-2 py-2 text-xs text-muted" title={c.sector}>{c.sector ?? '—'}</td>
                      <td className="max-w-[160px] truncate px-2 py-2 text-xs" title={c.people.join(', ')}>{c.people.join(', ')}</td>
                      <td className="px-2 py-2"><StageDots reached={c.reached} stage={c.stage} /></td>
                      <td className="px-2 py-2 tabular-nums" title={t('admin.cust.processes', { count: c.processes })}>{c.workshops}</td>
                      <td className="px-2 py-2 tabular-nums">{c.skills}</td>
                      <td className="px-2 py-2 tabular-nums">{c.servers}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs tabular-nums">{c.benefit.length ? c.benefit.slice(0, 2).map((b) => compactMoney(b.value, b.currency, locale)).join(' · ') : '—'}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs text-muted" title={c.lastActive}>{L.ago(c.lastActive)}</td>
                      <td className="px-2 py-2">
                        <div className="inline-flex gap-1" role="group" aria-label={t('admin.col.decide')}>
                          {(['real', 'demo'] as const).map((k) => {
                            const current = c.kind === k;
                            return (
                              <button
                                key={k} type="button" aria-pressed={current} title={current && c.by === 'manual' ? t('admin.cust.undo') : L.why(c.by, c.reason)}
                                onClick={() => void decide(c.nameKeys, current && c.by === 'manual' ? null : k)}
                                className={cx('rounded-md border px-2 py-0.5 text-xs', current ? (c.by === 'manual' ? 'border-brand/50 bg-brand-soft font-medium text-brand-dark' : 'border-line bg-slate-100 font-medium text-ink') : 'border-line bg-white text-muted hover:text-ink')}
                              >{L.who(k)}</button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-wash">
                        <td />
                        <td colSpan={11} className="px-2 pb-3 pt-1">
                          <p className="mb-1 text-[11px] text-muted">{L.why(c.by, c.reason)}</p>
                          <table className="w-full text-xs">
                            <tbody>
                              {workshopsOf(c.key).map((w) => (
                                <tr key={w.id} className="border-t border-line/70">
                                  <td className="max-w-[220px] truncate py-1 pe-3" title={w.process}>{w.process}</td>
                                  <td className="max-w-[200px] truncate pe-3 text-muted" title={w.name}>{w.name}</td>
                                  <td className="pe-3"><StageDots reached={w.reached} stage={w.stage} /></td>
                                  <td className="pe-3 tabular-nums text-[#1A7F37]">{w.benefit && w.currency ? compactMoney(w.benefit, w.currency, locale) : ''}</td>
                                  <td className="pe-3 text-muted">{t('admin.card.skills', { count: w.skills })} · {t('admin.card.servers', { count: w.servers })}</td>
                                  <td className="pe-3 text-muted">{w.ownerName || '—'}</td>
                                  <td className="whitespace-nowrap text-muted" title={w.lastActive}>{L.ago(w.lastActive)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!sorted.length && <tr><td colSpan={12} className="py-6 text-center text-xs text-muted">{t('admin.cust.none')}</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
