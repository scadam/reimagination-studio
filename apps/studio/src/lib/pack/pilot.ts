import { kpi } from '@/lib/case/explain';
import type { T } from '@/lib/i18n/translate';
import { inPlugin, type Workshop } from '@/lib/model';
import type { CaseView } from './kit';
import type { DiscoveryKit, PilotKpi, PilotPlan, PilotUsage } from './types';

/*
 * The pilot plan: who uses Cowork for which work, from when, with which KPIs and their baselines, the weekly check-ins and the readout.
 * Made from the engagement and the case, then corrected by what people say (plan_pilot); at the check-ins and the readout it also holds
 * each KPI's result and what the pilot used.
 */

/** What plan_pilot may set or correct: the dates, cohort, budget owner, scope, KPIs, usage, and whether the sponsor agreed the plan. */
export type PilotInput = {
  start?: string; weeks?: number; readout?: string;
  cohort_size?: number; user_type?: string; budget_owner_role?: string; scope?: string;
  kpis?: PilotKpi[];
  usage?: Omit<PilotUsage, 'at'> & { at?: string };
  /** The sponsor agreed the plan: recorded once, with the date. */
  agreed?: boolean;
};

const DAY = 86_400_000;
/** A date as its day, YYYY-MM-DD (UTC). */
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
/** A YYYY-MM-DD day as midnight UTC, or undefined for anything else. */
export const parseDay = (s?: string): Date | undefined => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? new Date(`${s}T00:00:00Z`) : undefined);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));
const clean = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
/** The Monday after a day (a week on, when the day is a Monday). */
function nextMonday(d: Date): Date {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const add = ((8 - day.getUTCDay()) % 7) || 7;
  return new Date(day.getTime() + add * DAY);
}

/** The pilot's KPIs from the case (the headline first), or from the discovery kit's cards when there is no case yet. */
export function pilotKpis(kit: DiscoveryKit, cv: CaseView | undefined, t: T): PilotKpi[] {
  if (cv?.c.outcomes.length) {
    return [...cv.c.outcomes].sort((a, b) => Number(Boolean(b.headline)) - Number(Boolean(a.headline))).slice(0, 4).map((o) => ({
      name: o.name,
      ...(o.baseline.value !== null ? { baseline: kpi(o.baseline.value, o.unit, cv.f) } : {}),
      ...(o.target.value !== null ? { target: kpi(o.target.value, o.unit, cv.f) } : {}),
      source: clean(o.baseline.source) || t(`case.basis.${o.baseline.basis}`),
      ...(clean(o.owner) || clean(cv.c.team.owner) ? { owner: clean(o.owner) || clean(cv.c.team.owner) } : {}),
      how: t('pack.kpiHow'),
    }));
  }
  return kit.kpis.slice(0, 3).map((k) => ({
    name: k.name, ...(k.today ? { baseline: k.today } : {}), ...(k.goal ? { target: k.goal } : {}), source: t(`pack.basis.${k.basis}`), ...(k.who ? { owner: k.who } : {}), how: t('pack.kpiHow'),
  }));
}

/** KPIs given by name update the ones the plan has (a result, a corrected baseline) and add the rest. */
function mergeKpis(have: PilotKpi[], given: PilotKpi[] | undefined): PilotKpi[] {
  if (!given?.length) return have;
  const out = have.map((k) => ({ ...k }));
  for (const g of given) {
    const name = clean(g.name);
    if (!name) continue;
    const at = out.findIndex((k) => k.name.toLowerCase() === name.toLowerCase());
    const tidy = Object.fromEntries(Object.entries({ ...g, name }).filter(([, v]) => typeof v === 'string' && clean(v))) as PilotKpi;
    if (at >= 0) out[at] = { ...out[at], ...tidy };
    else out.push(tidy);
  }
  return out.slice(0, 8);
}

/**
 * The pilot plan from what the person said, else the plan so far, the engagement and the case. Unless dated it starts two weeks after
 * next Monday; it runs 4 to 13 weeks (6 unless said), with a check-in each week, and records once when the sponsor agreed it.
 */
export function planPilot(w: Workshop, kit: DiscoveryKit, cv: CaseView | undefined, t: T, input: PilotInput = {}, now = new Date()): PilotPlan {
  const plan = w.engagement ?? {};
  const before = w.pilot;
  const start = parseDay(input.start) ?? parseDay(before?.start) ?? parseDay(plan.dates?.pilot_start) ?? new Date(nextMonday(now).getTime() + 14 * DAY);
  // A readout asked for sets the length; asking for weeks moves the readout.
  const asked = parseDay(input.readout) ?? (input.weeks || input.start ? undefined : parseDay(before?.readout) ?? parseDay(plan.dates?.readout));
  const span = asked && asked > start ? (asked.getTime() - start.getTime()) / (7 * DAY) : undefined;
  const weeks = clamp(input.weeks ?? span ?? before?.weeks ?? 6, 4, 13);
  const readout = asked && asked > start && !input.weeks ? asked : new Date(start.getTime() + weeks * 7 * DAY);
  const checkins: string[] = [];
  for (let d = start.getTime() + 7 * DAY; d < readout.getTime(); d += 7 * DAY) checkins.push(isoDay(new Date(d)));
  const canvas = w.canvases?.[0];
  const size = input.cohort_size ?? before?.cohort.size ?? plan.cohort?.size ?? canvas?.runners ?? cv?.c.work.people.value ?? 5;
  const userType = clean(input.user_type) || before?.cohort.user_type || clean(plan.cohort?.user_type) || kit.persona || t('pack.theTeam');
  const owner = clean(input.budget_owner_role) || before?.budget_owner_role || clean(plan.budget_owner_role) || clean(canvas?.budget_owner_role) || clean(cv?.c.team.owner) || kit.decider;
  const skills = w.suggestions.filter((s) => inPlugin(s.routing)).slice(0, 3).map((s) => clean(s.title)).filter(Boolean);
  const scope = clean(input.scope) || before?.scope || `${kit.work}${skills.length ? `: ${skills.join(', ')}` : ''}`;
  const kpis = mergeKpis(before?.kpis?.length ? before.kpis : pilotKpis(kit, cv, t), input.kpis);
  const usage = input.usage ? { ...(before?.usage ?? {}), ...input.usage, at: input.usage.at ?? isoDay(now) } : before?.usage;
  const agreed = before?.agreed_at ?? (input.agreed ? now.toISOString() : undefined);
  return {
    start: isoDay(start), weeks, readout: isoDay(readout), checkins,
    cohort: { size: clamp(size, 1, 100_000), user_type: userType }, budget_owner_role: owner, scope, kpis,
    ...(usage ? { usage } : {}), ...(agreed ? { agreed_at: agreed } : {}), updated_at: now.toISOString(),
  };
}

/** The pilot hypothesis in one sentence, in the deck's language. */
export function hypothesis(pilot: PilotPlan | undefined, kit: DiscoveryKit, t: T, date: (iso: string) => string): string {
  const cohort = pilot ? t('pack.cohortValue', { n: pilot.cohort.size, type: pilot.cohort.user_type }) : kit.persona || t('pack.theTeam');
  const start = pilot ? date(pilot.start) : t('pack.dateTbc');
  const lead = pilot?.kpis[0];
  const kpiName = lead?.name ?? kit.kpis[0]?.name;
  const from = lead?.baseline ?? kit.kpis[0]?.today, to = lead?.target ?? kit.kpis[0]?.goal;
  if (kpiName && from && to) return t('pack.hypothesis', { start, cohort, work: kit.work, kpi: kpiName, from, to });
  if (kpiName) return t('pack.hypothesisShort', { start, cohort, work: kit.work, kpi: kpiName });
  return t('pack.hypothesisBare', { start, cohort, work: kit.work });
}
