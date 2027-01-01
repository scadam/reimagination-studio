'use client';

import { AlertTriangle, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { compactMoney } from '@/lib/case';
import type { Contributor, Report, TrendStep } from '@/lib/insights/types';
import type { Harvest } from '@/lib/scenario-library/harvest';
import type { Promotion } from '@/lib/scenario-library/promotions';
import { api } from '../api';
import { useT } from '../i18n';
import { Button } from '../ui';
import { Delta, Funnel, Metric, Section } from './parts';

/** The model's check of undecided organisations, as the Impact and Organisations tabs show and start it (`again` asks about unsure ones again). */
export type CheckState = { running: boolean; note: string; connect: boolean; run: (again?: boolean) => void };
type Props = {
  data: Report;
  check: CheckState;
  openCustomers: (filter: 'review') => void;
  /** Goes up each time the owner asks for fresh figures, so that the scenario library is read again too. */
  fresh: number;
};

/** What the page reads of the scenario library: its size, and each promotion's status and pull request. */
type LibraryRead = { library: { version: string; skills: number }; promotions: Pick<Promotion, 'status' | 'pr'>[] };
/** The Scenario library tab's list of skills to promote and its promotions: null until read, or when they could not be read. */
type Scenarios = { harvest: Harvest | null; library: LibraryRead | null; loading: boolean; error: string };

/** Reads the scenario library's list and promotions when the page opens, and again when the owner refreshes. */
function useScenarios(fresh: number): Scenarios {
  const [state, setState] = useState<Scenarios>({ harvest: null, library: null, loading: true, error: '' });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    void Promise.allSettled([api<Harvest>('/api/admin/library/candidates'), api<LibraryRead>('/api/admin/library')]).then(([harvest, library]) => {
      if (!live) return;
      const failed = [harvest, library].find((r) => r.status === 'rejected');
      setState({
        harvest: harvest.status === 'fulfilled' ? harvest.value : null, library: library.status === 'fulfilled' ? library.value : null, loading: false,
        error: failed?.status === 'rejected' ? String((failed.reason as Error)?.message ?? failed.reason) : '',
      });
    });
    return () => { live = false; };
  }, [fresh]);
  return state;
}

/**
 * A colleague's part in the scenarios: their real organisations and Cowork skills from the report, and from the scenario library's list how
 * many of their skills rest on the organisation's own evidence, are ready to promote, or are promoted.
 */
type Part = Contributor & { evidence: number; ready: number; promoted: number };

/** Up to eight colleagues who add most: most skills with real evidence first, then ready to promote, promoted, skills and organisations. */
function partsOf(contributors: Contributor[], harvest: Harvest | null): Part[] {
  const parts = new Map<string, Part>(contributors.map((c) => [c.owner, { ...c, evidence: 0, ready: 0, promoted: 0 }]));
  for (const item of harvest?.groups.flatMap((g) => [g, ...g.similar]) ?? []) {
    // The sample's skills are for trying promotion, not anyone's work.
    if (item.sample) continue;
    const part = parts.get(item.owner) ?? { owner: item.owner, name: '', email: '', customers: 0, skills: 0, evidence: 0, ready: 0, promoted: 0 };
    part.name ||= item.person?.name ?? '';
    part.email ||= item.person?.email ?? '';
    if (item.realness === 'real') part.evidence++;
    if (item.fit === 'promote') part.ready++;
    if (item.promotion) part.promoted++;
    parts.set(item.owner, part);
  }
  return [...parts.values()].filter((p) => p.customers + p.skills + p.evidence + p.ready + p.promoted > 0)
    .sort((a, b) => b.evidence - a.evidence || b.ready - a.ready || b.promoted - a.promoted || b.skills - a.skills || b.customers - a.customers
      || (a.name || a.email).localeCompare(b.name || b.email))
    .slice(0, 8);
}

/** A small grey label beside a headline number. */
const Pill = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted">{children}</span>
);

/** One of the page's three questions: the question, what it covers in a line, then its figures. */
function Question({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      {children}
    </section>
  );
}

const SERIES = [
  { key: 'active', colour: '#154885' },
  { key: 'cowork', colour: '#447FA2' },
  { key: 'customers', colour: '#1A7F37' },
] as const;

/** People using the Studio, people using it through Cowork and real organisations worked on: three bars a step, day by day or week by week. */
function Trend({ trend }: { trend: Report['impact']['trend'] }) {
  const { t, locale } = useT();
  const steps = trend.steps;
  const label = { active: t('admin.impact.a.people'), cowork: t('admin.impact.a.cowork'), customers: t('admin.impact.a.customers') };
  const max = Math.max(1, ...steps.flatMap((s) => [s.active, s.cowork, s.customers]));
  const w = 100 / Math.max(1, steps.length);
  const bar = (w * 0.7) / SERIES.length;
  const date = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const when = (s: TrendStep) => (trend.step === 'day' ? date(s.from) : `${date(s.from)} – ${date(s.to)}`);
  const last = steps[steps.length - 1];
  return (
    <div>
      {/* Time runs left to right in every language. */}
      <div dir="ltr" className="relative">
        <span className="absolute start-0 top-0 text-[10px] tabular-nums text-muted">{max.toLocaleString(locale)}</span>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label={t('admin.impact.a.trend')}>
          <line x1="0" y1="39.6" x2="100" y2="39.6" stroke="#D4E3ED" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {steps.map((p, i) => (
            <g key={p.from}>
              <title>{t('admin.impact.a.trendTip', { when: when(p), active: p.active, cowork: p.cowork, customers: p.customers })}</title>
              <rect x={i * w} y="0" width={w} height="40" fill="transparent" />
              {SERIES.map((s, k) => {
                const h = (p[s.key] / max) * 34;
                return h ? <rect key={s.key} x={i * w + w * 0.15 + k * bar} y={40 - h} width={bar * 0.85} height={h} fill={s.colour} /> : null;
              })}
            </g>
          ))}
        </svg>
      </div>
      {last && <div dir="ltr" className="mt-1 flex justify-between text-[10px] text-muted"><span>{date(steps[0].from)}</span><span>{date(last.to)}</span></div>}
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
        {SERIES.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.colour }} />{label[s.key]}</span>)}
      </div>
    </div>
  );
}

/** The colleagues who add most to the scenarios, with what each adds. The scenario library's columns wait for it to be read. */
function WhoAddsMost({ parts, scenarios }: { parts: Part[]; scenarios: Scenarios }) {
  const { t, locale } = useT();
  if (!parts.length) return <p className="text-sm text-muted">{scenarios.loading ? '…' : t('admin.impact.b.nobody')}</p>;
  const waiting = scenarios.harvest ? null : scenarios.loading ? '…' : '—';
  const columns = [
    { key: 'customers', label: t('admin.impact.b.colCustomers'), hint: t('admin.impact.b.colCustomersHint'), library: false },
    { key: 'skills', label: t('admin.impact.b.colSkills'), hint: t('admin.impact.b.colSkillsHint'), library: false },
    { key: 'evidence', label: t('admin.impact.b.colEvidence'), hint: t('admin.impact.b.colEvidenceHint'), library: true },
    { key: 'ready', label: t('admin.impact.b.colReady'), hint: t('admin.impact.b.colReadyHint'), library: true },
    { key: 'promoted', label: t('admin.impact.b.colPromoted'), hint: t('admin.impact.b.colPromotedHint'), library: true },
  ] as const;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="py-1.5 pe-3 text-start font-normal">{t('admin.impact.b.colPerson')}</th>
            {columns.map((c) => <th key={c.key} title={c.hint} className="px-2 py-1.5 text-end font-normal">{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {parts.map((p) => (
            <tr key={p.owner} className="border-t border-line">
              <td className="max-w-64 truncate py-1.5 pe-3 font-medium" title={p.email || undefined}>{p.name || p.email || '—'}</td>
              {columns.map((c) => <td key={c.key} className="px-2 py-1.5 text-end tabular-nums">{c.library && waiting ? waiting : p[c.key].toLocaleString(locale)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The products real organisations were shown, a bar each, with what counts for it on hover. */
function Products({ rows }: { rows: { label: string; value: number; hint: string }[] }) {
  const { locale } = useT();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} title={r.hint} className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-2 text-sm">
          <div className="relative min-w-0 overflow-hidden rounded-md bg-wash px-2 py-1">
            <span className="absolute inset-y-0 start-0 rounded-md bg-[#2464B4] opacity-25" style={{ width: `${(r.value / max) * 100}%` }} />
            <span className="relative block truncate">{r.label}</span>
          </div>
          <span className="text-end tabular-nums text-muted">{r.value.toLocaleString(locale)}</span>
        </div>
      ))}
    </div>
  );
}

/** The organisations nobody has decided on yet: they are not counted as real until someone does, so the page says so and offers the check. */
function ToDecide({ data, check, openCustomers }: Pick<Props, 'data' | 'check' | 'openCustomers'>) {
  const { t } = useT();
  const { review } = data.attention;
  if (!review.total) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#F2D9A6] bg-[#FFF8EA] px-4 py-3 text-sm text-[#7A4A00]">
      <AlertTriangle className="size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t('admin.review.title', { count: review.total })}</p>
        <p className="text-xs">{check.running ? check.note || t('admin.review.checking') : check.connect ? t('admin.review.connect') : check.note || t('admin.review.body')}</p>
      </div>
      {data.classifier.pending > 0 || check.connect ? (
        <Button size="sm" variant="primary" busy={check.running} icon={<Sparkles className="size-3.5" />} onClick={() => check.run()}>{check.connect ? t('admin.review.connectAction') : t('admin.review.check')}</Button>
      ) : null}
      <Button size="sm" onClick={() => openCustomers('review')}>{t('admin.review.see')}</Button>
    </div>
  );
}

/**
 * The admin Impact tab, around three questions: what the Studio and its plugin bring Microsoft, what colleagues add to the scenarios
 * and the scenario library, and what organisations discover and see. Four figures and a picture or two each; the Organisations and Activity
 * tabs keep the detail.
 */
export function Impact({ data, check, openCustomers, fresh }: Props) {
  const { t, locale, error: localise } = useT();
  const scenarios = useScenarios(fresh);
  const { impact: x, days } = data;
  const n = (v: number) => v.toLocaleString(locale);
  const pct = (v: number, of: number) => (of ? Math.round((v / of) * 100) : 0);
  const usd = (v: number) => compactMoney(v, 'USD', locale);
  const inAll = t('admin.impact.inAll');
  const lead = data.value.currencies[0];
  const { harvest, library } = scenarios;
  const waiting = scenarios.loading ? '…' : '—';
  const groups = (fit: string) => harvest?.groups.filter((g) => g.fit === fit).length ?? 0;
  const published = library?.promotions.filter((p) => p.status === 'published' && p.pr?.state !== 'closed').length ?? 0;
  const inProgress = library?.promotions.filter((p) => p.status === 'running' || p.status === 'ready').length ?? 0;
  const parts = useMemo(() => partsOf(x.contributors, harvest), [x.contributors, harvest]);
  const trendHint = x.trend.step === 'day' ? t('admin.impact.a.trendDays', { count: x.trend.steps.length }) : t('admin.impact.a.trendWeeks', { count: x.trend.steps.length });

  return (
    <div className="space-y-6">
      <ToDecide data={data} check={check} openCustomers={openCustomers} />
      <p className="text-sm text-muted">{t('admin.impact.intro', { days })}</p>

      <Question title={t('admin.impact.a.title')} hint={t('admin.impact.a.hint')}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label={t('admin.impact.a.people')} hint={t('admin.impact.a.peopleHint', { days })} value={n(x.people.active.now)}
            delta={<Delta now={x.people.active.now} prev={x.people.active.prev} days={days} />} sub={t('admin.impact.a.peopleSub', { count: x.people.building })}
          />
          <Metric
            label={t('admin.impact.a.cowork')} hint={t('admin.impact.a.coworkHint', { days })} value={n(x.cowork.now)}
            sub={t('admin.impact.a.coworkSub', { percent: pct(x.cowork.now, x.people.active.now) })}
          />
          <Metric
            label={t('admin.impact.a.customers')} hint={t('admin.impact.a.customersHint', { days })} value={n(data.customers.touched)}
            sub={t('admin.impact.a.customersSub', { new: data.customers.new.now, all: data.customers.real })}
          />
          <Metric
            label={t('admin.impact.a.pipeline')} hint={t('admin.impact.a.pipelineHint')}
            value={x.pipeline.written ? usd(x.pipeline.writtenRevenue) : t('admin.impact.noneYet')}
            delta={x.pipeline.written ? <Pill>{t('admin.impact.a.records', { count: x.pipeline.written })}</Pill> : undefined}
            sub={x.pipeline.records ? `${t('admin.impact.a.pipelineSub', { count: x.pipeline.records, amount: usd(x.pipeline.revenue) })} · ${inAll}` : inAll}
          />
        </div>
        <Section title={t('admin.impact.a.trend')} hint={trendHint}><Trend trend={x.trend} /></Section>
      </Question>

      <Question title={t('admin.impact.b.title')} hint={t('admin.impact.b.hint', { days })}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label={t('admin.impact.b.skills')} hint={t('admin.impact.b.skillsHint')} value={n(x.skills.total)} sub={t('admin.impact.b.skillsSub', { count: x.skills.people })} />
          <Metric
            label={t('admin.impact.b.ready')} hint={t('admin.impact.b.readyHint')} value={harvest ? n(groups('promote')) : waiting}
            sub={harvest ? t('admin.impact.b.readySub', { count: groups('consider') }) : undefined}
          />
          <Metric
            label={t('admin.impact.b.promoted')} hint={t('admin.impact.b.promotedHint')} value={library ? n(published) : waiting}
            sub={library ? t('admin.impact.b.promotedSub', { count: inProgress, size: library.library.skills }) : undefined}
          />
          <Metric
            label={t('admin.impact.b.library')} hint={t('admin.impact.b.libraryHint')} value={n(x.library.started)}
            sub={t('admin.impact.b.librarySub', { count: x.library.workshops })}
          />
        </div>
        {!scenarios.loading && scenarios.error ? <p role="status" className="text-xs text-[#9A5B00]">{t('admin.impact.b.unread', { message: localise(scenarios.error) })}</p> : null}
        <Section title={t('admin.impact.b.who')} hint={t('admin.impact.b.whoHint')}><WhoAddsMost parts={parts} scenarios={scenarios} /></Section>
      </Question>

      <Question title={t('admin.impact.c.title')} hint={t('admin.impact.c.hint', { days })}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label={t('admin.impact.c.discovery')} hint={t('admin.impact.c.discoveryHint')} value={n(x.discovery.analysed)}
            sub={t('admin.impact.c.discoverySub', { count: x.discovery.own })}
          />
          <Metric
            label={t('admin.impact.c.problems')} hint={t('admin.impact.c.problemsHint')} value={n(x.discovery.problems)}
            sub={x.discovery.problems ? t('admin.impact.c.problemsSub', { percent: pct(x.discovery.firm, x.discovery.problems) }) : undefined}
          />
          <Metric
            label={t('admin.impact.c.value')} hint={t('admin.impact.c.valueHint')} value={lead ? compactMoney(lead.benefit, lead.currency, locale) : t('admin.impact.noneYet')}
            sub={lead ? [t('admin.value.cases', { count: lead.cases }), lead.roiMedian !== null ? t('admin.value.roi', { percent: Math.round(lead.roiMedian * 100) }) : ''].filter(Boolean).join(' · ') : undefined}
          />
          <Metric
            label={t('admin.impact.c.demos')} hint={t('admin.impact.c.demosHint')} value={n(x.demos.sessions)}
            sub={t('admin.impact.c.handedOver', { films: t('admin.impact.c.films', { count: x.demos.films }), decks: t('admin.impact.c.decks', { count: x.demos.decks }) })}
          />
        </div>
        <div className="rounded-xl bg-wash px-4 py-3">
          <p className="text-sm font-semibold">{t('field.proofHint')}</p>
          <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(['rehearsed', 'shown', 'agreed', 'measured'] as const).map((part) => (
              <div key={part}><dt className="text-xs text-muted">{t(`field.${part}`)}</dt><dd className="text-xl font-semibold text-brand-dark">{n(x.proof[part])}</dd></div>
            ))}
          </dl>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Section title={t('admin.impact.c.products')} hint={t('admin.impact.c.productsHint', { days })}>
            <Products rows={[
              { label: t('admin.impact.c.product.cowork'), value: x.products.cowork, hint: t('admin.impact.c.product.coworkHint') },
              { label: t('admin.impact.c.product.studio'), value: x.products.studio, hint: t('admin.impact.c.product.studioHint') },
              { label: t('admin.impact.c.product.autopilot'), value: x.products.autopilot, hint: t('admin.impact.c.product.autopilotHint') },
              { label: t('admin.impact.c.product.code'), value: x.products.code, hint: t('admin.impact.c.product.codeHint') },
            ]} />
          </Section>
          <Section title={t('admin.impact.c.journey')} hint={t('admin.impact.c.journeyHint', { count: x.journey.base, days })}>
            {x.journey.base ? <Funnel stages={x.journey.stages} base={x.journey.base} /> : <p className="text-sm text-muted">{t('admin.impact.c.noCustomers')}</p>}
          </Section>
        </div>
      </Question>
    </div>
  );
}
