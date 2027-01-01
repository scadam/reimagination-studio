import type { Key, T } from '../i18n/translate';
import type { AppCost, Basis, Case, ComplexityLevel, Constraint, Figure, Goal, Indicator, Labelled, Outcome, OutcomeKind, OutcomeUnit, Profile, Rollout } from '../model';
import { fitText } from '../text-fit';
import { fromLegacy, isLegacy } from './legacy';

export { isLegacy };

/** The units an outcome is measured in, in the order the Case tab lists them; anything else is read as a number. */
export const UNITS: OutcomeUnit[] = ['%', 'number', 'days', 'hours', 'minutes', 'money'];
/** The kinds of outcome (KPI only, value, cash), in the order the Case tab lists them; anything else is read as KPI only. */
export const KINDS: OutcomeKind[] = ['kpi', 'value', 'cash'];
/** What limits the team: its capacity, its budget or neither; anything else is read as neither. */
export const CONSTRAINTS: Constraint[] = ['capacity', 'budget', 'none'];
/** Where a figure can come from (see Basis); anything else is read as an assumption. */
export const BASES: Basis[] = ['evidence', 'research', 'assumption', 'input'];
/** The goals an outcome can serve, in the order they are shown: Increase Revenue, Reduce Costs and Manage Risks. */
export const GOALS: Goal[] = ['revenue', 'cost', 'risk'];
/** The two types of indicator an outcome can be: lagging or leading. */
export const INDICATORS: Indicator[] = ['lagging', 'leading'];
/** How hard the solution is to put in place: low, medium or high. */
export const LEVELS: ComplexityLevel[] = ['low', 'medium', 'high'];

/** The allowance a new case takes off its money outcomes: a planning convention, replaced with the organisation's own figure. */
export const RISK_ADJUSTMENT = 15;
/** Months for the benefit to build to its full rate while the team adopts the skill. */
export const RAMP_MONTHS = 3;
/**
 * Credits a finished run is planned at when the case does not say: one run of a Cowork scenario-library skill on the Auto model (one
 * skill, up to 10 sample documents, 2–3 outputs) measured about 100. Building and testing are planned at twice this.
 */
export const RUN_CREDITS = { low: 80, high: 200 } as const;

/** Monthly credit caps per person by size (Microsoft planning guidance); XL is set by name, about 150,000. */
export type Size = 'S' | 'M' | 'L' | 'XL';
export const SIZES: { size: Size; cap: number }[] = [{ size: 'S', cap: 6_000 }, { size: 'M', cap: 20_000 }, { size: 'L', cap: 60_000 }, { size: 'XL', cap: 150_000 }];
/** The size whose cap covers a person's credits a month; above L's cap, XL. */
export const sizeOf = (creditsPerPerson: number): Size => SIZES.find((s) => s.size !== 'XL' && creditsPerPerson <= s.cap)?.size ?? 'XL';

/**
 * Text from a model or a person, trimmed and within its cap; over the cap (a person's very long entry, or an old case) it keeps its whole
 * sentences, never a cut-off one. A quotation mark a model escaped twice (\") is just a quotation mark.
 */
const str = (v: unknown, max = 2000) => (typeof v === 'string' ? fitText(v.replace(/\\(["“”'])/g, '$1'), max, max) : '');
const finite = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** A figure from anything stored or typed; `fallback` stands in for a figure that is missing altogether. */
function fig(raw: unknown, fallback?: Figure): Figure {
  if (typeof raw === 'number') return { value: finite(raw), basis: 'assumption' };
  if (!raw || typeof raw !== 'object') return fallback ?? { value: null, basis: 'assumption' };
  const f = raw as Partial<Figure>;
  const source = str(f.source, 1000), quote = str(f.quote, 2000);
  return { value: finite(f.value), basis: BASES.includes(f.basis as Basis) ? (f.basis as Basis) : 'assumption', ...(source ? { source } : {}), ...(quote ? { quote } : {}) };
}
function labelled(raw: unknown): Labelled | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const f = fig(raw), label = str((raw as Labelled).label, 240);
  return f.value === null && !label ? undefined : { ...f, label };
}

/**
 * Planning figures for anything the case does not say: a finished run as measured in the Cowork scenario library (about 100 credits),
 * planned at 80–200, building and testing at about twice that, and the starting assumptions for each profile.
 */
function defaults(t?: T) {
  const a = (value: number, key: Key, english: string): Figure => ({ value, basis: 'assumption', source: t ? t(key) : english });
  const run = 'Measured at about 100 credits a run in the Cowork scenario library. That run: one skill, up to 10 sample documents, 2–3 outputs, the Auto model. Measure it in the pilot.';
  const build = 'While people build and test, a run costs about twice a finished run. Measure it in the pilot.';
  return {
    price: a(0.01, 'case.default.price', 'List price USD 0.01 a credit; use the negotiated price, in the case currency.'),
    runLow: a(RUN_CREDITS.low, 'case.default.run', run),
    runHigh: a(RUN_CREDITS.high, 'case.default.run', run),
    buildLow: a(RUN_CREDITS.low * 2, 'case.default.buildRun', build),
    buildHigh: a(RUN_CREDITS.high * 2, 'case.default.buildRun', build),
    runsPerItem: a(1, 'case.default.runsPerItem', 'One run per item until re-runs are measured.'),
    builders: a(1, 'case.default.builders', 'One person builds and tunes the skill.'),
    builderRuns: a(60, 'case.default.builderRuns', 'About 60 runs a month while building: the same work run many times.'),
    adopters: a(3, 'case.default.adopters', 'A few early adopters test the skill on their own work.'),
    adopterRuns: a(20, 'case.default.adopterRuns', 'About 20 runs a month each, roughly one a working day.'),
    ramp: a(RAMP_MONTHS, 'case.default.ramp', 'Assumption: the benefit builds over three months as the team adopts the skill. Measure it in the pilot.'),
    noRisk: a(0, 'case.default.noRiskAdjustment', 'No risk adjustment is applied to this case. Set one to allow for uncertainty in the benefit.'),
    builderMonths: a(BUILD_MONTHS, 'case.default.builderMonths', 'About two months of building in the first year: after that the skill is maintained, not rebuilt.'),
    adopterMonths: a(TEST_MONTHS, 'case.default.adopterMonths', 'About three months of testing before the team runs it: after that their runs are part of the team’s.'),
    appRate: a(APP_RATE, 'case.default.appRate', 'Copilot Managed Runtime: 0.1 Copilot Credits per API call (Microsoft Copilot Credits licensing guidance, as at November 2026). Verify before quoting.'),
    workiqRate: a(WORKIQ_RATE, 'case.default.workiqRate', 'Work IQ Tools API: 0.1 Copilot Credits per call (Microsoft Copilot Credits licensing guidance, as at November 2026). Running a skill in Cowork itself has no separate Work IQ charge.'),
    appCalls: a(300, 'case.default.appCalls', 'A few hundred runtime API calls a user a month for an app used every working day: each screen, save or lookup is a call. Measure it in the pilot.'),
    noWorkiq: a(0, 'case.default.noWorkiq', 'No Work IQ API calls assumed for the app.'),
  };
}

/** Months of building and of testing that a new case counts in its first year (a case from before them counts every month). */
export const BUILD_MONTHS = 2;
export const TEST_MONTHS = 3;
/** Copilot Credits per API call: Copilot Managed Runtime, and the Work IQ Tools API (Microsoft's Copilot Credits licensing guidance). */
export const APP_RATE = 0.1;
export const WORKIQ_RATE = 0.1;

/** The months of building and testing a new analysis starts with; a case analysed before them keeps counting every month. */
export function defaultMonths(t?: T): { builders: Figure; earlyAdopters: Figure } {
  const d = defaults(t);
  return { builders: d.builderMonths, earlyAdopters: d.adopterMonths };
}

/** An app on Copilot Managed Runtime with the planning figures, for a person who adds one to the case. */
export function defaultApp(t: T | undefined, label: string, users: number | null): AppCost {
  const d = defaults(t);
  return { label, users: { value: users, basis: 'assumption', ...(users !== null ? { source: t ? t('case.default.appUsers') : 'The people in the team use the app.' } : {}) }, calls: d.appCalls, rate: d.appRate, workiqCalls: d.noWorkiq, workiqRate: d.workiqRate };
}

function appCost(raw: unknown, d: ReturnType<typeof defaults>): AppCost | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const a = raw as Partial<AppCost>;
  return {
    label: str(a.label, 120), users: fig(a.users), calls: fig(a.calls, d.appCalls), rate: fig(a.rate, d.appRate),
    workiqCalls: fig(a.workiqCalls, d.noWorkiq), workiqRate: fig(a.workiqRate, d.workiqRate),
  };
}

function profileOf(raw: Partial<Profile> | undefined, people: Figure, runs: Figure): Profile {
  return { people: fig(raw?.people, people), runs: fig(raw?.runs, runs), ...(raw?.months ? { months: within(fig(raw.months), 0, 12) } : {}) };
}

/** The months a rollout covers, and the most waves it has. */
export const ROLLOUT_MONTHS = 24;
export const MAX_WAVES = 8;
const MAX_USERS = 10_000_000;

/**
 * A stored rollout, cleaned: a first month as yyyy-mm, a ramp of 0–24 months, and at most eight waves, each with a safe unique ID, a name,
 * whole people and a start month from 1 to 24. Undefined when there is none, or its month cannot be read.
 */
function rolloutOf(raw: unknown): Rollout | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<Rollout>;
  if (typeof r.start !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(r.start) || !Array.isArray(r.waves)) return undefined;
  const seen = new Set<string>();
  const whole = (v: unknown, lo: number, hi: number, fallback: number) => Math.min(hi, Math.max(lo, Math.round(finite(v) ?? fallback)));
  const waves = r.waves.slice(0, MAX_WAVES).flatMap((w, i) => {
    if (!w || typeof w !== 'object') return [];
    const base = str(w.id, 40).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || `wave-${i + 1}`;
    let id = base;
    for (let k = 2; seen.has(id); k++) id = `${base}-${k}`;
    seen.add(id);
    return [{ id, name: str(w.name, 80) || `Wave ${i + 1}`, users: whole(w.users, 0, MAX_USERS, 0), start: whole(w.start, 1, ROLLOUT_MONTHS, 1) }];
  });
  return { start: r.start, ramp: whole(r.ramp, 0, ROLLOUT_MONTHS, RAMP_MONTHS), waves };
}

/** The risk adjustment a new case starts with: a planning convention, to be replaced with the organisation's own. */
export function defaultRiskAdjustment(t?: T): Figure {
  return { value: RISK_ADJUSTMENT, basis: 'assumption', source: t ? t('case.default.riskAdjustment') : 'A planning convention that allows for uncertainty in the assumptions and in how fully the benefit is realised. Replace it with the organisation’s own.' };
}

/** A case with nothing in it yet, as a new analysis or a blank start would begin: the risk adjustment is on. */
export const blankCase = (t?: T): Case => normaliseCase({ riskAdjustment: defaultRiskAdjustment(t) }, t);

/**
 * A case analysed before goals, strategies, challenge and solution were recorded. Its figures are complete, so it keeps
 * working as it is; the Case tab offers to add the new words. One the person wrote entirely by hand is not offered it.
 */
export const needsTerms = (c: Case): boolean =>
  !c.legacy && c.outcomes.some((o) => !o.mine) && !c.challenge && !c.solution && !c.complexity
  && c.outcomes.every((o) => !o.goal && !o.indicator && !o.strategy && !o.skill);

/** What bringing a case up to the latest terms may add: words only. */
export type Terms = {
  outcomes?: { id?: string; name: string; goal?: Goal; strategy?: string; indicator?: Indicator; skill?: string; link?: string }[];
  challenge?: string; solution?: string; complexity?: { level: ComplexityLevel; reason: string };
};

/**
 * The case with the latest terms added and nothing else changed: whatever else a model returned is ignored, so every figure,
 * name, unit and kind stays exactly as it was stored, and the risk adjustment and months to full benefit stay as they are.
 */
export function withTerms(base: Case, terms: Terms, t?: T): Case {
  const returned = terms.outcomes ?? [];
  const outcomes = base.outcomes.map((o) => {
    const m = returned.find((x) => x.id === o.id) ?? returned.find((x) => x.name.trim().toLowerCase() === o.name.trim().toLowerCase());
    return m ? { ...o, goal: m.goal ?? o.goal, strategy: m.strategy || o.strategy, indicator: m.indicator ?? o.indicator, skill: m.skill || o.skill, link: m.link || o.link } : o;
  });
  return normaliseCase({
    ...base, outcomes,
    ...(terms.challenge ? { challenge: terms.challenge } : {}),
    ...(terms.solution ? { solution: terms.solution } : {}),
    ...(terms.complexity ? { complexity: terms.complexity } : {}),
  }, t);
}

const within = (f: Figure, lo: number, hi: number): Figure => (f.value === null ? f : { ...f, value: Math.min(hi, Math.max(lo, f.value)) });

// The reason reads after "No money is claimed:", so an ordinary opening word is lower-cased; a name is left alone.
const COMMON_OPENER = /^(The|A|An|This|These|That|Its|It|Each|Every|Most|Many|Only|Any|No|There|Released|Counted|Counting|Money|Time|Capacity|Fewer|Hands-on|Because|Where|While)\b/;
const asClause = (s: string) => (COMMON_OPENER.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

function outcome(raw: unknown, i: number): Outcome | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<Outcome>;
  const name = str(o.name, 300);
  if (!name) return null;
  const scale = labelled(o.scale), worth = labelled(o.worth), atStake = labelled(o.atStake), owner = str(o.owner, 300);
  const strategy = str(o.strategy, 300), skill = str(o.skill, 100);
  const kind = KINDS.includes(o.kind as OutcomeKind) ? (o.kind as OutcomeKind) : 'kpi';
  const noMoney = kind === 'kpi' ? asClause(str(o.noMoney, 400)) : '';
  const why = str(o.why, 700);
  const share = o.share ? within(fig(o.share), 0, 100) : undefined, effect = o.effect ? within(fig(o.effect), 0, 100) : undefined;
  return {
    id: str(o.id, 60).replace(/[^\w-]/g, '_') || `o${i + 1}`,
    name,
    measure: str(o.measure, 300),
    unit: UNITS.includes(o.unit as OutcomeUnit) ? (o.unit as OutcomeUnit) : 'number',
    better: o.better === 'down' ? 'down' : 'up',
    baseline: fig(o.baseline),
    target: fig(o.target),
    kind,
    ...(scale ? { scale } : {}), ...(worth ? { worth } : {}), ...(atStake ? { atStake } : {}),
    link: str(o.link, 1000),
    ...(GOALS.includes(o.goal as Goal) ? { goal: o.goal as Goal } : {}),
    ...(strategy ? { strategy } : {}),
    ...(INDICATORS.includes(o.indicator as Indicator) ? { indicator: o.indicator as Indicator } : {}),
    ...(skill ? { skill } : {}),
    ...(noMoney ? { noMoney } : {}),
    ...(why ? { why } : {}),
    ...(share && (share.value !== null || share.source) ? { share } : {}),
    ...(effect && (effect.value !== null || effect.source) ? { effect } : {}),
    ...(owner ? { owner } : {}),
    ...(o.headline ? { headline: true } : {}),
    ...(o.mine ? { mine: true } : {}),
  };
}

/**
 * Whether a KPI's change can be sized from its mechanism: any percentage, and any time, count or spend that should fall. A count
 * that should rise (more orders recovered) depends on demand as well as on the work, so its target is set, not derived.
 */
export const sizable = (o: Pick<Outcome, 'unit' | 'better'>): boolean => o.unit === '%' || o.better === 'down';

const ROUND: Record<OutcomeUnit, number> = { '%': 1, days: 1, hours: 2, minutes: 0, number: 1, money: 0 };
const roundFor = (unit: OutcomeUnit, v: number) => {
  const k = 10 ** (unit === 'number' && Math.abs(v) >= 10 ? 0 : ROUND[unit]);
  return Math.round(v * k) / k;
};

/**
 * The target the mechanism implies: today's figure moved by share × effect of what can move. For a percentage that should rise,
 * what can move is the gap to 100 (61% on time, 39 points late, 70% of them waiting on a stock check, 80% of that wait removed:
 * 61 + 39 × 0.7 × 0.8 = 82.8%). For anything that should fall it is today's figure itself (a 10-day cycle, 75% of it waiting, 70%
 * of the wait removed: 10 × (1 − 0.525) = 4.8 days). Null unless baseline, share and effect are known and the KPI is sizable.
 */
export function impliedTarget(o: Pick<Outcome, 'unit' | 'better' | 'baseline' | 'share' | 'effect'>): number | null {
  const b = o.baseline.value, s = o.share?.value ?? null, e = o.effect?.value ?? null;
  if (b === null || s === null || e === null || !Number.isFinite(b) || !sizable(o)) return null;
  const k = (Math.min(100, Math.max(0, s)) / 100) * (Math.min(100, Math.max(0, e)) / 100);
  const v = o.better === 'up' ? b + Math.max(0, 100 - b) * k : b * (1 - k);
  return roundFor(o.unit, v);
}

/** The weaker footing of two figures: a target worked out from them stands no firmer than either. */
const weaker = (a: Basis, b: Basis): Basis => (BASIS_RANK[a] <= BASIS_RANK[b] ? a : b);

/** A target worked out from share × effect, unless the person typed the target themselves. */
function sized(o: Outcome, t?: T): Outcome {
  const v = impliedTarget(o);
  if (v === null || o.target.basis === 'input') return o;
  const basis = weaker(o.share!.basis, o.effect!.basis);
  return { ...o, target: { value: v, basis, source: t ? t('case.derivedTarget') : 'Worked out from why it moves: the share of today’s shortfall the problem causes, times how much of it the redesign removes.' } };
}

/** Every case in the current shape: older cases are converted, gaps get the planning figures, one outcome leads. */
export function normaliseCase(raw: unknown, t?: T): Case {
  const source = isLegacy(raw) ? fromLegacy(raw, t) : raw;
  const c = (source && typeof source === 'object' ? source : {}) as Partial<Case>;
  const d = defaults(t);
  const team = (c.team ?? {}) as Partial<Case['team']>;
  const work = (c.work ?? {}) as Partial<Case['work']>;
  const cost = (c.cost ?? {}) as Partial<Case['cost']>;
  const drivers = (cost.drivers ?? {}) as Partial<Case['cost']['drivers']>;
  const item = str(work.item, 90) || (t ? t('case.defaultItem') : 'item');
  const seen = new Set<string>();
  const parsed = (Array.isArray(c.outcomes) ? c.outcomes : []).map(outcome).filter((o): o is Outcome => Boolean(o)).slice(0, 12).map((o) => {
    let id = o.id;
    for (let k = 2; seen.has(id); k++) id = `${o.id}_${k}`;
    seen.add(id);
    return { ...o, id };
  });
  const lead = Math.max(0, parsed.findIndex((o) => o.headline));
  const outcomes = parsed.map(({ headline: _lead, ...o }, i) => sized(i === lead ? { ...o, headline: true } : o, t));
  const other = labelled(cost.other), oneOff = labelled(cost.oneOff);
  const app = appCost(cost.app, d);
  const currency = str(c.currency, 3).toUpperCase();
  const headline = str(c.headline, 1000), use = str(team.use, 600);
  const challenge = str(c.challenge, 1000), solution = str(c.solution, 1000);
  const rated = c.complexity as Partial<NonNullable<Case['complexity']>> | undefined;
  const complexity = rated && LEVELS.includes(rated.level as ComplexityLevel) ? { level: rated.level as ComplexityLevel, reason: str(rated.reason, 600) } : undefined;
  const rollout = rolloutOf(c.rollout);
  return {
    version: 2,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : 'GBP',
    ...(headline ? { headline } : {}),
    ...(challenge ? { challenge } : {}),
    ...(solution ? { solution } : {}),
    ...(complexity ? { complexity } : {}),
    riskAdjustment: within(fig(c.riskAdjustment, d.noRisk), 0, 100),
    rampMonths: within(fig(c.rampMonths, d.ramp), 0, 36),
    team: {
      role: str(team.role, 300), owner: str(team.owner, 300), industry: str(team.industry, 300),
      constraint: CONSTRAINTS.includes(team.constraint as Constraint) ? (team.constraint as Constraint) : 'none',
      note: str(team.note, 1000), ...(use ? { use } : {}),
    },
    work: { item, items: str(work.items, 90) || item, perMonth: fig(work.perMonth), hoursToday: fig(work.hoursToday), hoursWithAgent: fig(work.hoursWithAgent), people: fig(work.people) },
    outcomes,
    cost: {
      pricePerCredit: fig(cost.pricePerCredit, d.price),
      run: { low: fig(cost.run?.low, d.runLow), high: fig(cost.run?.high, d.runHigh) },
      buildRun: { low: fig(cost.buildRun?.low, d.buildLow), high: fig(cost.buildRun?.high, d.buildHigh) },
      runsPerItem: fig(cost.runsPerItem, d.runsPerItem),
      builders: profileOf(cost.builders, d.builders, d.builderRuns),
      earlyAdopters: profileOf(cost.earlyAdopters, d.adopters, d.adopterRuns),
      ...(app ? { app } : {}),
      ...(other ? { other } : {}),
      ...(oneOff ? { oneOff } : {}),
      drivers: {
        model: str(drivers.model, 600), context: str(drivers.context, 600), reasoning: str(drivers.reasoning, 600),
        tools: str(drivers.tools, 600), iterations: str(drivers.iterations, 600),
      },
    },
    notes: Array.isArray(c.notes) ? c.notes.map((n) => str(n, 2000)).filter(Boolean).slice(0, 30) : [],
    ...(rollout ? { rollout } : {}),
    ...(c.legacy ? { legacy: true } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The arithmetic: a few fixed formulas, all shown on screen

/** A figure as a range, from its low end to its high end. */
export type Range = { low: number; high: number };
const value = (f?: Figure) => (f && f.value !== null && Number.isFinite(f.value) ? f.value : null);
const range = (a?: Figure, b?: Figure): Range | null => {
  const lo = value(a), hi = value(b);
  if (lo === null && hi === null) return null;
  const x = lo ?? hi!, y = hi ?? lo!;
  return { low: Math.min(x, y), high: Math.max(x, y) };
};
const times = (r: Range | null, k: number | null): Range | null => (r && k !== null ? { low: r.low * k, high: r.high * k } : null);
const plus = (...rs: (Range | null)[]): Range | null => {
  const known = rs.filter((r): r is Range => Boolean(r));
  return known.length ? { low: known.reduce((n, r) => n + r.low, 0), high: known.reduce((n, r) => n + r.high, 0) } : null;
};

/** What one outcome comes to: the change, whether it beats today, its units a year and, for cash and value outcomes, money a year. */
export type OutcomeResult = {
  id: string;
  /** target − baseline, in the KPI's unit. */
  delta: number | null;
  /** Whether the target is better than today. */
  improves: boolean;
  /** How many units the change amounts to in a year (|delta| × scale; points ÷ 100 for a %). */
  units: number | null;
  /** Money a year, for cash and value outcomes (negative when the target is worse), after the risk adjustment. */
  money: number | null;
  /** The same before the risk adjustment. */
  gross: number | null;
  kind: OutcomeKind;
};

/** The groups whose use costs credits: builders, early adopters, the team running the finished skill, and an app's users. */
export type ProfileKey = 'builders' | 'earlyAdopters' | 'team' | 'app';
/** What one group's use comes to: its people and runs, credits a run, a month and a person, its size, and money a month. */
export type ProfileResult = {
  key: ProfileKey;
  people: number | null;
  /** Runs a month for each person. */
  runsEach: number | null;
  /** Runs a month in all. */
  runs: number | null;
  creditsPerRun: Range | null;
  /** Credits a month in all, and for each person. */
  credits: Range | null;
  perPerson: Range | null;
  size: Size | null;
  /** Money a month. */
  cost: Range | null;
};

/**
 * How a year's cost at the high end sets against the money the outcomes bring: a share of it (with how many times over it pays), more
 * than it, or, with no money to set it against, the cost of one item; none when even that is unknown.
 */
export type Verdict =
  | { kind: 'share'; share: number; multiple: number }
  | { kind: 'over'; share: number }
  | { kind: 'unit'; perItem: Range }
  | { kind: 'none' };

/**
 * What comes back for what it costs, in the first year of the work: the benefit after the risk adjustment against a year of
 * credits and running cost and any one-off cost. Only worked out when there is money to count.
 */
export type ReturnResult = {
  /** The benefit a year once adopted, after the risk adjustment (the same as CaseResult.money). */
  benefit: number;
  /** A year of credits and running cost, and any one-off cost. */
  cost: Range;
  /** Benefit less cost: `low` is at the high end of cost (the figure to quote), `high` at the low end. */
  net: Range;
  /** Net benefit as a share of cost, at the same two ends. */
  roi: Range;
  /** Whole months until the running total turns positive, with the benefit building over the ramp; null beyond three years. */
  payback: { atHighCost: number | null; atLowCost: number | null };
  /** Months for the benefit to reach its full rate. */
  rampMonths: number;
};

/** One goal's part of the case: how many outcomes serve it, and their money a year after the risk adjustment. */
export type GoalResult = { outcomes: number; money: number };

/** The case worked out (compute): the figures the Case tab, the deck and the exports show, from each outcome to the cost and return. */
export type CaseResult = {
  outcomes: OutcomeResult[];
  headline?: Outcome;
  /** The share taken off the money outcomes for uncertainty, as a fraction (0.15 for 15%). */
  risk: number;
  /** Money a year from cash outcomes, value outcomes, and both, after the risk adjustment. */
  cash: number;
  value: number;
  money: number;
  /** The same total before the risk adjustment. */
  gross: number;
  /** For each goal: its outcomes, and the money they bring after the risk adjustment. */
  byGoal: Record<Goal, GoalResult>;
  /** People's hours a month on this work today, and the hours the agent frees. */
  hoursToday: number | null;
  hoursFreed: number | null;
  profiles: ProfileResult[];
  /** Credits a month, and what they cost. */
  credits: Range | null;
  creditCost: Range | null;
  /** Other running cost a month. */
  other: number;
  /** Cost paid once. */
  oneOff: number;
  /** Everything a month while every group runs, and the first year (building and testing groups count only their months). */
  month: Range | null;
  year: Range | null;
  /**
   * Months each building or testing group counts in the first year: `null` for a case from before months were recorded, which
   * counts them every month (twelve in the year, and on beyond it for the payback).
   */
  months: { builders: number | null; earlyAdopters: number | null };
  /** Money a month while building and testing (builders and early adopters), and for the team's own runs and any app. */
  pilot: Range | null;
  production: Range | null;
  /** Credits and money for one item of work. */
  creditsPerItem: Range | null;
  perItem: Range | null;
  /** Credits a year at the low end: the floor to commit to. */
  floor: number | null;
  /** What the lead outcome puts at stake: money a year, or `amount: null` when it is only in words because it cannot be priced honestly. */
  atStake?: { amount: number | null; label: string; outcome: string };
  verdict: Verdict;
  /** Net benefit, ROI and payback; null when there is no money to count or no cost to set it against. */
  ret: ReturnResult | null;
};

/** The risk adjustment as a fraction of the benefit. */
export function riskOf(c: Pick<Case, 'riskAdjustment'>): number {
  const v = value(c.riskAdjustment);
  return v === null ? 0 : Math.min(1, Math.max(0, v / 100));
}

/** Gains are allowed for uncertainty; a loss (a target worse than today) is counted in full. */
const adjusted = (gross: number, risk: number) => (gross > 0 ? gross * (1 - risk) : gross);

/**
 * Works out one outcome: the change, the units it comes to in a year and, for cash and value outcomes, money a year after the risk
 * adjustment `risk` (a fraction); a loss is counted in full.
 */
export function outcomeResult(o: Outcome, risk = 0): OutcomeResult {
  const b = value(o.baseline), t = value(o.target), scale = value(o.scale);
  const delta = b === null || t === null ? null : t - b;
  const improves = delta !== null && (o.better === 'down' ? delta < 0 : delta > 0);
  const sign = delta === null || delta === 0 ? 0 : improves ? 1 : -1;
  const units = delta === null || scale === null ? null : (Math.abs(delta) * scale) / (o.unit === '%' ? 100 : 1);
  let gross: number | null = null;
  if (o.kind !== 'kpi' && delta !== null) {
    if (o.unit === 'money') gross = sign * Math.abs(delta) * (scale ?? 1);
    else { const worth = value(o.worth); gross = units !== null && worth !== null ? sign * units * worth : null; }
  }
  return { id: o.id, delta, improves, units, money: gross === null ? null : adjusted(gross, risk), gross, kind: o.kind };
}

/** Whole months until benefit (building evenly over `ramp` months) has paid back the cost of each month, or null beyond three years. */
function paybackMonths(monthlyBenefit: number, monthlyCost: (month: number) => number, upfront: number, ramp: number): number | null {
  let running = -upfront;
  for (let m = 1; m <= 36; m++) {
    running += monthlyBenefit * Math.min(m / ramp, 1) - monthlyCost(m);
    if (running >= 0) return m;
  }
  return null;
}

/** Months a building or testing group counts, or null when the case does not say (it then counts every month, as before months existed). */
const monthsOf = (p: Profile): number | null => {
  const m = value(p.months);
  return m === null ? null : Math.min(12, Math.max(0, m));
};

/** No amount claimed is different from a quantified zero or loss: the latter still has a net cost. */
export function annualBalance({ year, oneOff, outcomes, money }: Pick<CaseResult, 'year' | 'oneOff' | 'outcomes' | 'money'>) {
  if (!year || !outcomes.some((o) => o.money !== null)) return null;
  const cost = { low: year.low + oneOff, high: year.high + oneOff };
  return { cost, net: { low: money - cost.high, high: money - cost.low } };
}

/**
 * Works out the whole case with the fixed formulas the Case tab shows: money by kind and goal, hours freed, each group's credits and
 * cost, the first year (building and testing only for their months), the verdict and, when money and cost are both known, the return.
 */
export function compute(c: Case): CaseResult {
  const risk = riskOf(c);
  const outcomes = c.outcomes.map((o) => outcomeResult(o, risk));
  const headline = c.outcomes.find((o) => o.headline) ?? c.outcomes[0];
  const sum = (kind: OutcomeKind) => outcomes.filter((r) => r.kind === kind && r.money !== null).reduce((n, r) => n + r.money!, 0);
  const cash = sum('cash'), worth = sum('value'), money = cash + worth;
  const gross = outcomes.filter((r) => r.kind !== 'kpi' && r.gross !== null).reduce((n, r) => n + r.gross!, 0);
  const byGoal: Record<Goal, GoalResult> = { revenue: { outcomes: 0, money: 0 }, cost: { outcomes: 0, money: 0 }, risk: { outcomes: 0, money: 0 } };
  c.outcomes.forEach((o, i) => { if (o.goal) { byGoal[o.goal].outcomes++; byGoal[o.goal].money += outcomes[i].money ?? 0; } });

  const perMonth = value(c.work.perMonth), today = value(c.work.hoursToday), agent = value(c.work.hoursWithAgent);
  const hoursToday = perMonth !== null && today !== null ? perMonth * today : null;
  const hoursFreed = perMonth !== null && today !== null && agent !== null ? Math.max(0, perMonth * (today - agent)) : null;

  const price = value(c.cost.pricePerCredit);
  const run = range(c.cost.run.low, c.cost.run.high), build = range(c.cost.buildRun.low, c.cost.buildRun.high);
  const profile = (key: ProfileKey, people: number | null, runsEach: number | null, runs: number | null, perRun: Range | null): ProfileResult => {
    const credits = times(perRun, runs), perPerson = people ? times(perRun, runs === null ? null : runs / people) : null;
    return { key, people, runsEach, runs, creditsPerRun: perRun, credits, perPerson, size: perPerson ? sizeOf(perPerson.high) : null, cost: times(credits, price) };
  };
  const team = value(c.work.people), runsPerItem = value(c.cost.runsPerItem);
  const teamRuns = perMonth !== null && runsPerItem !== null ? perMonth * runsPerItem : null;
  const builder = (p: Case['cost']['builders'], key: ProfileKey) => {
    const people = value(p.people), each = value(p.runs);
    return profile(key, people, each, people !== null && each !== null ? people * each : null, build);
  };
  const profiles = [
    builder(c.cost.builders, 'builders'),
    builder(c.cost.earlyAdopters, 'earlyAdopters'),
    profile('team', team, team && teamRuns !== null ? teamRuns / team : null, teamRuns, run),
  ];
  // An app deployed to people: users × (runtime API calls × credits a call + Work IQ API calls × credits a call), every month.
  const app = c.cost.app;
  if (app) {
    const users = value(app.users), calls = value(app.calls), rate = value(app.rate);
    const perUser = calls !== null && rate !== null ? calls * rate + (value(app.workiqCalls) ?? 0) * (value(app.workiqRate) ?? 0) : null;
    const credits = users !== null && perUser !== null ? { low: users * perUser, high: users * perUser } : null;
    profiles.push({
      key: 'app', people: users, runsEach: calls, runs: users !== null && calls !== null ? users * calls : null,
      creditsPerRun: rate !== null ? { low: rate, high: rate } : null, credits, perPerson: perUser !== null ? { low: perUser, high: perUser } : null,
      size: null, cost: times(credits, price),
    });
  }
  const appProfile = profiles[3] ?? null;
  const credits = plus(...profiles.map((p) => p.credits));
  const creditCost = times(credits, price);
  const other = Math.max(0, value(c.cost.other) ?? 0);
  const oneOff = Math.max(0, value(c.cost.oneOff) ?? 0);
  const month = creditCost ? { low: creditCost.low + other, high: creditCost.high + other } : other ? { low: other, high: other } : null;
  // The first year: the team, any app and other running cost every month; building and testing only for their months (a case from
  // before months were recorded counts them all year, as it always did).
  const mB = monthsOf(c.cost.builders), mA = monthsOf(c.cost.earlyAdopters);
  const inYear = (m: number | null) => (m === null ? 12 : m);
  const production = plus(profiles[2].cost, appProfile?.cost ?? null);
  const year = month ? plus(times(production, 12), times(profiles[0].cost, inYear(mB)), times(profiles[1].cost, inYear(mA)), other ? { low: other * 12, high: other * 12 } : null) : null;
  const costIn = (m: number, side: keyof Range) => (production?.[side] ?? 0) + other
    + (mB === null || m <= mB ? profiles[0].cost?.[side] ?? 0 : 0) + (mA === null || m <= mA ? profiles[1].cost?.[side] ?? 0 : 0);
  const yearCredits = credits
    ? (profiles[2].credits?.low ?? 0) * 12 + (appProfile?.credits?.low ?? 0) * 12 + (profiles[0].credits?.low ?? 0) * inYear(mB) + (profiles[1].credits?.low ?? 0) * inYear(mA)
    : null;
  const creditsPerItem = times(run, runsPerItem);

  // What an outcome puts at stake: money, or only words. It is context for the KPI and never part of the maths: the cost is set
  // against the money the case claims, and with none, against what one item costs.
  const stakeOf = (o?: Outcome) => {
    const amount = value(o?.atStake), label = o?.atStake?.label ?? '';
    return o && (amount !== null && amount > 0 ? { amount, label, outcome: o.name } : label ? { amount: null, label, outcome: o.name } : undefined);
  };
  const stakes = c.outcomes.map(stakeOf).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const atStake = stakeOf(headline) ?? stakes.find((s) => s.amount !== null) ?? stakes[0];
  const perItem = times(creditsPerItem, price);
  let verdict: Verdict = { kind: 'none' };
  if (year && year.high > 0 && money > 0) verdict = year.high <= money ? { kind: 'share', share: year.high / money, multiple: money / year.high } : { kind: 'over', share: year.high / money };
  else if (perItem) verdict = { kind: 'unit', perItem };

  let ret: ReturnResult | null = null;
  const balance = annualBalance({ year, oneOff, outcomes, money });
  if (balance && year && year.low > 0 && money > 0) {
    const { cost, net } = balance;
    const ramp = Math.max(1, Math.round(value(c.rampMonths) ?? RAMP_MONTHS));
    ret = {
      benefit: money, cost, net, roi: { low: net.low / cost.high, high: net.high / cost.low }, rampMonths: ramp,
      payback: { atHighCost: paybackMonths(money / 12, (m) => costIn(m, 'high'), oneOff, ramp), atLowCost: paybackMonths(money / 12, (m) => costIn(m, 'low'), oneOff, ramp) },
    };
  }

  return {
    outcomes, headline, risk, cash, value: worth, money, gross, byGoal, hoursToday, hoursFreed, profiles, credits, creditCost, other, oneOff, month, year,
    months: { builders: mB, earlyAdopters: mA },
    pilot: plus(profiles[0].cost, profiles[1].cost), production,
    creditsPerItem, perItem, floor: yearCredits, ...(atStake ? { atStake } : {}), verdict, ret,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Every figure by its path, for editing, provenance and keeping a person's own numbers

type OutcomePart = 'baseline' | 'target' | 'scale' | 'worth' | 'atStake' | 'share' | 'effect';
/** The figures an outcome can hold, in reading order. */
export const OUTCOME_PARTS: OutcomePart[] = ['baseline', 'target', 'share', 'effect', 'scale', 'worth', 'atStake'];
/** Outcome figures that are plain numbers, with no label of their own. */
const PLAIN_PARTS = new Set<string>(['baseline', 'target', 'share', 'effect']);
const FIXED = [
  'riskAdjustment', 'rampMonths',
  'work.perMonth', 'work.hoursToday', 'work.hoursWithAgent', 'work.people',
  'cost.pricePerCredit', 'cost.run.low', 'cost.run.high', 'cost.buildRun.low', 'cost.buildRun.high', 'cost.runsPerItem',
  'cost.builders.people', 'cost.builders.runs', 'cost.builders.months', 'cost.earlyAdopters.people', 'cost.earlyAdopters.runs', 'cost.earlyAdopters.months',
  'cost.app.users', 'cost.app.calls', 'cost.app.rate', 'cost.app.workiqCalls', 'cost.app.workiqRate',
  'cost.other', 'cost.oneOff',
] as const;
/** Where a figure sits in a case: one of the fixed paths, or outcome.<id>.<part>. */
export type FigurePath = (typeof FIXED)[number] | `outcome.${string}.${OutcomePart}`;

/** Every figure the case holds, in reading order. */
export function figurePaths(c: Case): FigurePath[] {
  return [
    ...c.outcomes.flatMap((o) => OUTCOME_PARTS.filter((p) => p === 'baseline' || p === 'target' || o[p]).map((p) => `outcome.${o.id}.${p}` as FigurePath)),
    ...FIXED.filter((p) => (p !== 'cost.other' || c.cost.other) && (p !== 'cost.oneOff' || c.cost.oneOff)
      && (!p.startsWith('cost.app.') || c.cost.app)
      && (p !== 'cost.builders.months' || c.cost.builders.months) && (p !== 'cost.earlyAdopters.months' || c.cost.earlyAdopters.months)),
  ];
}

/** The figure at a path, or undefined when the case has none there. */
export function getFigure(c: Case, path: FigurePath): Figure | undefined {
  if (path === 'riskAdjustment' || path === 'rampMonths') return c[path];
  const [head, a, b] = path.split('.');
  if (head === 'outcome') return c.outcomes.find((o) => o.id === a)?.[b as OutcomePart];
  if (head === 'work') return c.work[a as 'perMonth'];
  if (a === 'run' || a === 'buildRun') return c.cost[a][b as 'low' | 'high'];
  if (a === 'builders' || a === 'earlyAdopters') return c.cost[a][b as 'people' | 'runs' | 'months'];
  if (a === 'app') return c.cost.app?.[b as Exclude<keyof AppCost, 'label'>];
  return c.cost[a as 'pricePerCredit' | 'runsPerItem' | 'other' | 'oneOff'];
}

/** A copy of the case with one figure replaced; a labelled figure keeps its label unless the new one brings its own. */
export function setFigure(c: Case, path: FigurePath, f: Figure): Case {
  if (path === 'riskAdjustment' || path === 'rampMonths') return { ...c, [path]: f };
  const [head, a, b] = path.split('.');
  const keep = (old: Figure | undefined): Labelled => ({ ...f, label: 'label' in f ? (f as Labelled).label : old && 'label' in old ? (old as Labelled).label : '' });
  if (head === 'outcome') {
    return { ...c, outcomes: c.outcomes.map((o) => (o.id === a ? { ...o, [b]: PLAIN_PARTS.has(b) ? f : keep(o[b as OutcomePart]) } : o)) };
  }
  if (head === 'work') return { ...c, work: { ...c.work, [a]: f } };
  if (a === 'run' || a === 'buildRun') return { ...c, cost: { ...c.cost, [a]: { ...c.cost[a], [b]: f } } };
  if (a === 'builders' || a === 'earlyAdopters') return { ...c, cost: { ...c.cost, [a]: { ...c.cost[a], [b]: f } } };
  if (a === 'app') return c.cost.app ? { ...c, cost: { ...c.cost, app: { ...c.cost.app, [b]: f } } } : c;
  if (a === 'other' || a === 'oneOff') return { ...c, cost: { ...c.cost, [a]: keep(c.cost[a]) } };
  return { ...c, cost: { ...c.cost, [a]: f } };
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
/** How firmly a figure stands, for deciding whether a proposal improves on what is there. */
const BASIS_RANK: Record<Basis, number> = { assumption: 1, research: 2, evidence: 3, input: 4 };
/** For each outcome of `next`, the outcome of `previous` it continues: the same id, else the same name. */
function partners(next: Case, previous: Case): Map<string, Outcome> {
  const map = new Map<string, Outcome>();
  for (const o of next.outcomes) {
    const p = previous.outcomes.find((x) => x.id === o.id && same(x.name, o.name)) ?? previous.outcomes.find((x) => same(x.name, o.name));
    if (p) map.set(o.id, p);
  }
  return map;
}
const previousPath = (path: FigurePath, map: Map<string, Outcome>): FigurePath | undefined => {
  if (!path.startsWith('outcome.')) return path;
  const [, id, part] = path.split('.');
  const p = map.get(id);
  return p ? (`outcome.${p.id}.${part}` as FigurePath) : undefined;
};

/** A new analysis keeps every number a person typed, every outcome a person added, and the rollout a person set. */
export function keepInputs(next: Case, previous: Case): Case {
  const map = partners(next, previous);
  let out: Case = previous.rollout && !next.rollout ? { ...next, rollout: previous.rollout } : next;
  for (const path of figurePaths(next)) {
    const at = previousPath(path, map);
    const before = at ? getFigure(previous, at) : undefined;
    if (before?.basis === 'input') out = setFigure(out, path, before);
  }
  const continued = new Set([...map.values()].map((o) => o.id));
  const mine = previous.outcomes.filter((o) => o.mine && !continued.has(o.id) && !out.outcomes.some((x) => same(x.name, o.name)));
  if (!mine.length) return out;
  const ids = new Set(out.outcomes.map((o) => o.id));
  return { ...out, outcomes: [...out.outcomes, ...mine.map((o) => ({ ...o, headline: undefined, id: ids.has(o.id) ? `${o.id}_mine` : o.id }))] };
}

/** An outcome as a model returns it in a change set: its words and figures, and the id of the one it continues, if any. */
export type ReturnedOutcome = { id?: string; name: string } & Record<string, unknown>;

/**
 * The outcomes a model's change set leaves the case with, matched to the stored ones by id, else by name. What a person asked
 * for is theirs and stays. A proposal (the model offering more than it was asked) keeps the words a person wrote on their own
 * outcomes, never drops one they added, and leaves the star where it was; with a `focus` it changes that outcome only (and
 * may add new ones), so the others stay exactly as they are.
 */
export function mergeOutcomes(base: Case, returned: ReturnedOutcome[], how: { proposal: boolean; focus?: string }): unknown[] {
  const before = new Map(base.outcomes.map((o) => [o.id, o]));
  const taken = new Set(base.outcomes.map((o) => o.id));
  const fresh = () => { let k = 1; while (taken.has(`n${k}`)) k++; taken.add(`n${k}`); return `n${k}`; };
  const mapped = returned.map((o) => {
    const was = o.id ? before.get(o.id) : base.outcomes.find((x) => same(x.name, o.name));
    const id = was?.id ?? fresh();
    // Outcomes keep their ids; one a person asked for is theirs, and stays when the evidence is analysed again.
    if (!how.proposal) return { ...o, id, ...(was ? (was.mine ? { mine: true } : {}) : { mine: true }) };
    const own = was?.mine ? { mine: true, name: was.name, measure: was.measure || o.measure, unit: was.unit, better: was.better, link: was.link || o.link } : {};
    return { ...o, ...own, id };
  });
  if (!how.proposal) return mapped;
  if (how.focus) {
    const focus = how.focus;
    return [...base.outcomes.map((o) => (o.id === focus ? mapped.find((m) => m.id === focus) ?? o : o)), ...mapped.filter((m) => !before.has(m.id))];
  }
  const all: unknown[] = [...mapped, ...base.outcomes.filter((o) => o.mine && !mapped.some((m) => m.id === o.id))];
  const lead = base.outcomes.find((o) => o.headline)?.id;
  return lead && mapped.some((m) => m.id === lead) ? all.map((o) => ({ ...(o as object), headline: (o as { id: string }).id === lead || undefined })) : all;
}

/**
 * Figures a change set to a new value become the person's own, with the reason given. Figures the model proposed unasked
 * (`proposed`) keep the basis and the source it gave them, so an assumption still shows as one to check.
 */
export function markChanged(next: Case, previous: Case, reason: string, proposed = false): { c: Case; changed: FigurePath[] } {
  const map = partners(next, previous);
  let out = next;
  const changed: FigurePath[] = [];
  for (const path of figurePaths(next)) {
    const at = previousPath(path, map);
    const before = at ? getFigure(previous, at) : undefined;
    const after = getFigure(next, path)!;
    // A figure the person typed is theirs: a proposal never replaces it.
    if (proposed && before?.basis === 'input') { out = setFigure(out, path, { ...before, ...('label' in after ? { label: (after as Labelled).label } : {}) }); continue; }
    if (before && before.value === after.value) {
      const label = 'label' in after ? { label: (after as Labelled).label } : {};
      // The same number found a better footing (an assumption now backed by research): the proposal's provenance replaces it.
      const stronger = proposed && BASIS_RANK[after.basis] > BASIS_RANK[before.basis];
      out = setFigure(out, path, stronger
        ? { value: before.value, basis: after.basis, ...(after.source ? { source: after.source } : {}), ...(after.quote ? { quote: after.quote } : {}), ...label }
        : { ...before, ...label });
      if (stronger) changed.push(path);
      continue;
    }
    if (!before && after.value === null) continue;
    out = setFigure(out, path, proposed
      ? { value: after.value, basis: after.basis, source: after.source || reason, ...(after.quote ? { quote: after.quote } : {}) }
      : { value: after.value, basis: 'input', source: after.source && after.basis !== 'assumption' ? after.source : reason, ...(after.quote ? { quote: after.quote } : {}) });
    changed.push(path);
  }
  return { c: out, changed };
}

/** The case with each figure's source passed through `keep`; the pass that finds the money uses it to drop addresses it never saw. */
export function mapSources(c: Case, keep: (text: string) => string): Case {
  let out = c;
  for (const path of figurePaths(c)) {
    const f = getFigure(out, path);
    if (!f?.source) continue;
    const source = keep(f.source);
    if (source !== f.source) out = setFigure(out, path, { ...f, source: source || undefined });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Numbers for people

/** An amount in a currency as the language writes it, with `digits` decimals; a dash when there is no figure. */
export function money(value: number | null | undefined, currency: string, digits = 0, locale = 'en-GB'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
  } catch {
    return `${currency} ${value.toFixed(digits)}`;
  }
}

/** A number as the language writes it, with at most `digits` decimals; a dash when there is no figure. */
export function num(value: number | null | undefined, digits = 0, locale = 'en-GB'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
}

/** Money in a short form for charts and headlines: £218k, $1.2m. */
export function compactMoney(value: number, currency: string, locale = 'en-GB'): string {
  try {
    const amount = new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: shortDigits(value, locale) }).format(value);
    // ICU releases disagree on the UK thousands suffix. Match existing decks on both clients and the server.
    return locale === 'en-GB' ? amount.replace(/(\d)k$/, '$1K') : amount;
  } catch {
    return money(value, currency, 0, locale);
  }
}

/** Korean, Japanese and Chinese short forms count in ten-thousands (만, 万) and hundred-millions (억, 億, 亿). */
const TEN_THOUSANDS = /^(ja|ko|zh)\b/;

/** One decimal while the short form is a single digit (£2.6k, 1.2m, £1.3만), none otherwise (£218k). */
function shortDigits(value: number, locale: string): number {
  const abs = Math.abs(value);
  const scales = TEN_THOUSANDS.test(locale) ? [1e12, 1e8, 1e4] : [1e9, 1e6, 1e3];
  const scale = scales.find((s) => abs >= s) ?? 0;
  return scale && abs / scale < 10 ? 1 : 0;
}

/** A count in a short form: 342k, 1.1m. */
export const compactNum = (value: number, locale = 'en-GB') =>
  new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: shortDigits(value, locale) }).format(value);

/** A number as people type it in an input: the language's decimal mark, no grouping. */
export const inputNumber = (value: number, locale = 'en-GB') => new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 10 }).format(value);

/**
 * A number typed the way the person's language writes it: "1 450,5" or "0,008" in French, "1.450" in Spanish,
 * "1,450.5" in English, "١٬٤٥٠٫٥" in Arabic. A lone separator that is not the language's decimal mark counts as one only when it cannot be
 * grouping (not followed by exactly three digits, or after a lone zero), so "0.008" still reads as 0.008 in French.
 */
export function parseNumber(text: string, locale = 'en-GB'): number | null {
  // Full-width digits and marks from a Japanese or Chinese input method, and Arabic-Indic digits (٠-٩, ۰-۹: the digit is the low four
  // bits of the code), become ASCII first.
  let s = text.normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace(/[\s\u00a0\u202f']/g, '');
  // The Arabic decimal mark (٫) leaves no doubt: every other separator is grouping, the Arabic one (٬) included.
  if (s.includes('\u066b')) {
    const n = Number(s.replace(/[^0-9\u066b\-+eE]/g, '').replace('\u066b', '.'));
    return /\d/.test(s) && Number.isFinite(n) ? n : null;
  }
  s = s.replace(/[^0-9.,\-+eE]/g, '');
  if (!/\d/.test(s)) return null;
  const decimal = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal')?.value === ',' ? ',' : '.';
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
  let mark: '.' | ',' | null = null;
  if (dot >= 0 && comma >= 0) mark = dot > comma ? '.' : ',';
  else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? '.' : ',';
    const [whole, ...rest] = s.split(sep);
    if (rest.length === 1) mark = sep === decimal || rest[0].length !== 3 || /^[-+]?0?$/.test(whole) ? sep : null;
  }
  s = mark ? s.split(mark === '.' ? ',' : '.').join('').replace(mark, '.') : s.replace(/[.,]/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
