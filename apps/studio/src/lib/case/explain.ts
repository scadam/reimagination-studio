import { isRtl } from '../i18n/locales';
import type { Key, T } from '../i18n/translate';
import type { Case, ComplexityLevel, Figure, Goal, Indicator, Outcome, OutcomeKind, OutcomeUnit } from '../model';
import { type CaseResult, compactMoney, compactNum, type FigurePath, getFigure, GOALS, impliedTarget, money, num, type OutcomeResult, type ProfileKey, type ProfileResult, type Range, type Size, sizable, SIZES } from './index';

/** How numbers are written: the person's language and the case currency. */
export type Fmt = { t: T; locale: string; currency: string };
/** One number in a formula, with its words; `path` when it is an input that can be edited. */
export type Term = { text: string; label?: string; path?: FigurePath; figure?: Figure; result?: boolean };
/** A formula as people read it: terms joined by operators, every number with its words. */
export type Line = { terms: Term[]; ops: string[] };

/** The arrow from one figure or step to the next, the way the language reads: → left to right, ← in Hebrew and Arabic. */
export const arrow = (locale: string) => (isRtl(locale) ? '\u2190' : '\u2192');

/** A label that starts a line: "Decision briefs a month", whatever case the item name was typed in. */
export const capitalise = (s: string, locale: string) => (s ? s.charAt(0).toLocaleUpperCase(locale) + s.slice(1) : s);

/** The formula as one sentence, for slides, notes and exports. */
export function lineText(l: Line): string {
  let out = '';
  l.terms.forEach((term, i) => {
    const op = i ? l.ops[i - 1] : '';
    const word = `${term.text}${term.label ? ` ${term.label}` : ''}`;
    if (!op) out += word;
    else if (op === '–') out += `–${word}`;
    else out += `${op.startsWith(')') ? '' : ' '}${op}${op.endsWith('(') ? '' : ' '}${word}`;
  });
  return out;
}

const digits = (v: number) => (Number.isInteger(v) || Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
/** A count as the language writes it: no decimals for a whole number or from 100, at most one from 10 and two below; a dash for none. */
export const count = (v: number | null | undefined, f: Fmt) => (v === null || v === undefined ? '—' : num(v, digits(v), f.locale));
/** Money: short above ten thousand (£218k), pence below ten (£0.56), a credit's price to four places. */
export function cash(v: number | null | undefined, f: Fmt, short = true): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  if (short && Math.abs(v) >= 10_000) return compactMoney(v, f.currency, f.locale);
  return money(v, f.currency, Math.abs(v) < 0.1 && v !== 0 ? 4 : Math.abs(v) < 10 && !Number.isInteger(v) ? 2 : 0, f.locale);
}
/** A fractional unit price can change the return materially when multiplied by the annual volume. */
const unitValue = (v: number | null, f: Fmt) =>
  v !== null && !Number.isInteger(v) && Math.abs(v) >= 0.1 ? money(v, f.currency, 2, f.locale) : cash(v, f, false);
/** Credits as the language writes them: short from ten thousand (342k), whole below. */
export const credits = (v: number, f: Fmt) => (Math.abs(v) >= 10_000 ? compactNum(v, f.locale) : num(v, 0, f.locale));
/** A range as text, `one` writing each end: a single figure when both ends round to the same, else low–high; a dash for none. */
export const span = (r: Range | null, one: (v: number) => string) => (!r ? '—' : Math.round(r.low) === Math.round(r.high) ? one(r.low) : `${one(r.low)}–${one(r.high)}`);
/** A range of money, each end as cash writes it: £218k–£436k. */
export const cashRange = (r: Range | null, f: Fmt) => span(r, (v) => cash(v, f));
/** A range of credits, each end as credits writes it: 300–700. */
export const creditRange = (r: Range | null, f: Fmt) => span(r, (v) => credits(v, f));
/** Hours: minutes under an hour (22 min), one decimal under ten hours (9.5 h). */
export const hours = (h: number | null | undefined, f: Fmt) =>
  h === null || h === undefined ? '—' : h < 1 ? f.t('case.min', { n: num(Math.round(h * 60), 0, f.locale) }) : f.t('case.hrs', { n: num(h, h < 10 ? 1 : 0, f.locale) });

/** A KPI's figure in its unit: a percentage, days, hours, minutes, money or a plain count; a dash for none. */
export function kpi(v: number | null | undefined, unit: OutcomeUnit, f: Fmt): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  switch (unit) {
    case '%': return new Intl.NumberFormat(f.locale, { style: 'percent', maximumFractionDigits: 1 }).format(v / 100);
    case 'days': return f.t('case.days', { count: v });
    case 'hours': return hours(v, f);
    case 'minutes': return f.t('case.min', { n: num(v, digits(v), f.locale) });
    case 'money': return cash(v, f);
    default: return count(v, f);
  }
}

/** Today → target, as the KPI reads. */
export const movement = (o: Outcome, f: Fmt) => `${kpi(o.baseline.value, o.unit, f)} ${arrow(f.locale)} ${kpi(o.target.value, o.unit, f)}`;

/** The yearly count in words: "1,218 fewer a year". */
export const unitsText = (r: OutcomeResult, f: Fmt) =>
  r.units === null || r.delta === null ? '' : f.t(r.delta > 0 ? 'case.moreAYear' : 'case.fewerAYear', { n: count(r.units, f) });

/** Money a year with its sign. */
export const moneyAYear = (v: number, f: Fmt) => f.t('case.aYearOf', { amount: cash(v, f) });

const outcomePath = (o: Outcome, part: 'baseline' | 'target' | 'scale' | 'worth' | 'atStake' | 'share' | 'effect') => `outcome.${o.id}.${part}` as FigurePath;

/** A percentage the way the language writes it: 15%. */
export const percent = (v: number, f: Fmt, digits = 0) => new Intl.NumberFormat(f.locale, { style: 'percent', maximumFractionDigits: digits }).format(v);

/**
 * How far the KPI moves, worked out from why it moves: 39% short of 100% × 70% caused by the problem × 80% of that removed
 * = 21.8% better: 61% → 82.8%. Null unless the outcome carries share and effect and the KPI can be sized that way.
 */
export function changeLine(o: Outcome, f: Fmt): Line | null {
  const b = o.baseline.value, s = o.share?.value, e = o.effect?.value;
  const target = impliedTarget(o) ?? o.target.value;
  if (b === null || s == null || e == null || target === null || !sizable(o)) return null;
  const pool = o.better === 'up' ? Math.max(0, 100 - b) : b;
  const first: Term = o.better === 'up'
    ? { text: kpi(pool, o.unit, f), label: f.t('case.change.shortfall') }
    : { text: kpi(b, o.unit, f), label: f.t('case.today'), path: outcomePath(o, 'baseline'), figure: o.baseline };
  return {
    terms: [
      first,
      { text: percent(s / 100, f, 1), label: f.t('case.change.share'), path: outcomePath(o, 'share'), figure: o.share },
      { text: percent(e / 100, f, 1), label: f.t('case.change.effect'), path: outcomePath(o, 'effect'), figure: o.effect },
      { text: f.t('case.change.result', { change: kpi(Math.abs(target - b), o.unit, f), from: kpi(b, o.unit, f), to: kpi(target, o.unit, f) }), result: true },
    ],
    ops: ['×', '×', '='],
  };
}

/** The risk adjustment as it reads in a formula: 15% risk adjustment, the number editable. */
export type RiskTerm = { figure: Figure; fraction: number };
/** The risk term for a formula, or undefined when no risk adjustment is applied. */
export const riskTerm = (c: Pick<Case, 'riskAdjustment'>, fraction: number): RiskTerm | undefined => (fraction > 0 ? { figure: c.riskAdjustment, fraction } : undefined);

/**
 * How an outcome's change becomes a yearly count and money: 7% of 17,400 at-risk orders a year = 1,218 fewer a year
 * × £179.20 margin kept per order × (1 − 15% risk adjustment) = £186k a year. Null when there is only the KPI movement to show.
 */
export function outcomeLine(o: Outcome, r: OutcomeResult, f: Fmt, risk?: RiskTerm): Line | null {
  if (r.delta === null || r.delta === 0) return null;
  const abs = Math.abs(r.delta);
  const scale: Term | undefined = o.scale && o.scale.value !== null ? { text: count(o.scale.value, f), label: o.scale.label, path: outcomePath(o, 'scale'), figure: o.scale } : undefined;
  // Only a gain is allowed for uncertainty: the risk term stands before the result.
  const allowed = risk && r.gross !== null && r.gross > 0 ? risk : undefined;
  const taken: Term | undefined = allowed ? { text: percent(allowed.fraction, f, 1), label: f.t('case.riskTermLabel'), path: 'riskAdjustment', figure: allowed.figure } : undefined;
  const result = (v: number): Term => ({ text: moneyAYear(v, f), result: true });
  const close = (terms: Term[], ops: string[], money: number): Line => {
    if (taken) { terms.push(taken); ops.push('× (1 −'); ops.push(') ='); } else ops.push('=');
    terms.push(result(money));
    return { terms, ops };
  };
  if (o.unit === 'money') {
    if (r.money === null) return null;
    if (scale) return close([{ text: cash(r.improves ? abs : -abs, f, false) }, scale], ['×'], r.money);
    const amounts = o.better === 'up' ? [o.target, o.baseline] : [o.baseline, o.target];
    return close(amounts.map((a) => ({ text: cash(a.value, f, false) })), ['−'], r.money);
  }
  if (!scale) return null;
  const terms: Term[] = [{ text: kpi(abs, o.unit, f) }, scale, { text: unitsText(r, f), result: !(r.money !== null && o.worth) }];
  const ops = [o.unit === '%' ? f.t('case.of') : '×', '='];
  if (r.money !== null && o.worth) {
    terms.push({ text: unitValue(o.worth.value, f), label: o.worth.label, path: outcomePath(o, 'worth'), figure: o.worth });
    ops.push('×');
    return close(terms, ops, r.money);
  }
  return { terms, ops };
}

/** People's time today and the time the agent frees: 1,450 orders a month × (22 min − 6 min) = 387 hours a month. */
export function capacityLine(c: Case, r: CaseResult, f: Fmt): Line | null {
  if (r.hoursFreed === null) return null;
  return {
    terms: [
      { text: count(c.work.perMonth.value, f), label: f.t('case.itemsAMonth', { items: c.work.items }), path: 'work.perMonth', figure: c.work.perMonth },
      { text: hours(c.work.hoursToday.value, f), label: f.t('case.today'), path: 'work.hoursToday', figure: c.work.hoursToday },
      { text: hours(c.work.hoursWithAgent.value, f), label: f.t('case.withTheAgent'), path: 'work.hoursWithAgent', figure: c.work.hoursWithAgent },
      { text: f.t('case.hoursAMonth', { n: num(r.hoursFreed, 0, f.locale) }), result: true },
    ],
    ops: ['× (', '−', ') ='],
  };
}

/** Credits a month for one group of people: people × runs × credits a run. */
export function profileLine(c: Case, p: ProfileResult, f: Fmt): Line {
  const range = (low: FigurePath, high: FigurePath, lo: Figure, hi: Figure): Term[] =>
    lo.value === hi.value ? [{ text: count(hi.value, f), label: f.t('case.creditsARun'), path: high, figure: hi }]
      : [{ text: count(lo.value, f), path: low, figure: lo }, { text: count(hi.value, f), label: f.t('case.creditsARun'), path: high, figure: hi }];
  const total: Term = { text: f.t('case.creditsAMonth', { n: creditRange(p.credits, f) }), result: true };
  if (p.key === 'app' && c.cost.app) {
    const a = c.cost.app;
    const calls: Term[] = [
      { text: count(a.calls.value, f), label: f.t('case.app.callsLabel'), path: 'cost.app.calls', figure: a.calls },
      { text: num(a.rate.value ?? 0, 3, f.locale), label: f.t('case.app.rateLabel'), path: 'cost.app.rate', figure: a.rate },
    ];
    const workiq: Term[] = (a.workiqCalls.value ?? 0) > 0
      ? [{ text: count(a.workiqCalls.value, f), label: f.t('case.app.workiqLabel'), path: 'cost.app.workiqCalls', figure: a.workiqCalls },
        { text: num(a.workiqRate.value ?? 0, 3, f.locale), label: f.t('case.app.rateLabel'), path: 'cost.app.workiqRate', figure: a.workiqRate }]
      : [];
    return {
      terms: [{ text: count(a.users.value, f), label: f.t('case.app.usersLabel'), path: 'cost.app.users', figure: a.users }, ...calls, ...workiq, total],
      ops: workiq.length ? ['× (', '×', '+', '×', ') ='] : ['×', '×', '='],
    };
  }
  if (p.key === 'team') {
    const runs = range('cost.run.low', 'cost.run.high', c.cost.run.low, c.cost.run.high);
    return {
      terms: [
        { text: count(c.work.perMonth.value, f), label: f.t('case.itemsAMonth', { items: c.work.items }), path: 'work.perMonth', figure: c.work.perMonth },
        { text: count(c.cost.runsPerItem.value, f), label: f.t('case.runsPer', { item: c.work.item }), path: 'cost.runsPerItem', figure: c.cost.runsPerItem },
        ...runs, total,
      ],
      ops: ['×', '×', ...(runs.length > 1 ? ['–'] : []), '='],
    };
  }
  const key = p.key as 'builders' | 'earlyAdopters';
  const group = c.cost[key];
  const runs = range('cost.buildRun.low', 'cost.buildRun.high', c.cost.buildRun.low, c.cost.buildRun.high);
  return {
    terms: [
      { text: count(group.people.value, f), label: f.t(`case.profile.${key}.people`, { count: group.people.value ?? 0 }), path: `cost.${key}.people` as FigurePath, figure: group.people },
      { text: count(group.runs.value, f), label: f.t('case.runsAMonthEach'), path: `cost.${key}.runs` as FigurePath, figure: group.runs },
      ...runs, total,
    ],
    ops: ['×', '×', ...(runs.length > 1 ? ['–'] : []), '='],
  };
}

/** What the credits and any other running cost come to: credits × price (+ other) = a month; × 12 = a year. */
export function costLines(c: Case, r: CaseResult, f: Fmt): Line[] {
  if (!r.credits || !r.month || !r.year) return [];
  const lines: Line[] = [{
    terms: [
      { text: f.t('case.creditsAMonth', { n: creditRange(r.credits, f) }) },
      { text: cash(c.cost.pricePerCredit.value, f, false), label: f.t('case.aCredit'), path: 'cost.pricePerCredit', figure: c.cost.pricePerCredit },
      { text: f.t('case.aMonthOf', { amount: cashRange(r.creditCost, f) }), result: !c.cost.other },
    ],
    ops: ['×', '='],
  }];
  if (c.cost.other && r.other) {
    lines[0].terms.push({ text: cash(c.cost.other.value, f), label: c.cost.other.label, path: 'cost.other', figure: c.cost.other }, { text: f.t('case.aMonthOf', { amount: cashRange(r.month, f) }), result: true });
    lines[0].ops.push('+', '=');
  }
  if (r.months.builders !== null || r.months.earlyAdopters !== null) {
    // Building and testing count only their months; the team, any app and other running cost count all twelve.
    const running = { low: (r.production?.low ?? 0) + r.other, high: (r.production?.high ?? 0) + r.other };
    const group = (key: 'builders' | 'earlyAdopters', months: number | null): Term[] => {
      const cost = r.profiles.find((p) => p.key === key)?.cost;
      if (!cost || cost.high <= 0) return [];
      const fig = c.cost[key].months;
      return [
        { text: cashRange(cost, f), label: f.t(key === 'builders' ? 'case.months.building' : 'case.months.testing') },
        { text: count(months ?? 12, f), label: f.t('case.months.months'), ...(fig ? { path: `cost.${key}.months` as FigurePath, figure: fig } : {}) },
      ];
    };
    const terms: Term[] = [{ text: cashRange(running, f), label: f.t('case.months.running') }, { text: '12', label: f.t('case.months.months') }];
    const ops = ['×'];
    for (const extra of [group('builders', r.months.builders), group('earlyAdopters', r.months.earlyAdopters)]) {
      if (!extra.length) continue;
      terms.push(...extra);
      ops.push('+', '×');
    }
    terms.push({ text: f.t('case.inTheFirstYear', { amount: cashRange(r.year, f) }), result: true });
    ops.push('=');
    lines.push({ terms, ops });
  } else {
    lines.push({ terms: [{ text: f.t('case.aMonthOf', { amount: cashRange(r.month, f) }) }, { text: '12' }, { text: f.t('case.aYearOf', { amount: cashRange(r.year, f) }), result: true }], ops: ['×', '='] });
  }
  if (c.cost.oneOff && r.oneOff) {
    const first = { low: r.year.low + r.oneOff, high: r.year.high + r.oneOff };
    lines.push({
      terms: [
        { text: f.t('case.aYearOf', { amount: cashRange(r.year, f) }) },
        { text: cash(c.cost.oneOff.value, f), label: c.cost.oneOff.label, path: 'cost.oneOff', figure: c.cost.oneOff },
        { text: f.t('case.inTheFirstYear', { amount: cashRange(first, f) }), result: true },
      ],
      ops: ['+', '='],
    });
  }
  return lines;
}

/** The return, worked out as people read it: benefit after the risk adjustment, net benefit, ROI and when it pays back. */
export type ReturnLines = { benefit: Line | null; net: Line; roi: Line; payback: Line };
/** The return's lines, or null when the case has no return; the benefit line only when a risk adjustment takes something off. */
export function returnLines(c: Case, r: CaseResult, f: Fmt): ReturnLines | null {
  const ret = r.ret;
  if (!ret) return null;
  const benefit: Line | null = r.risk > 0 && r.gross > r.money
    ? { terms: [{ text: f.t('case.aYearOf', { amount: cash(r.gross, f) }) }, { text: percent(r.risk, f, 1), label: f.t('case.riskTermLabel'), path: 'riskAdjustment', figure: c.riskAdjustment }, { text: f.t('case.aYearOf', { amount: cash(r.money, f) }), result: true }], ops: ['× (1 −', ') ='] }
    : null;
  const net: Line = { terms: [{ text: cash(ret.benefit, f), label: f.t('case.return.benefitWord') }, { text: cash(ret.cost.high, f), label: f.t('case.return.costWord') }, { text: f.t('case.aYearOf', { amount: cash(ret.net.low, f) }), result: true }], ops: ['−', '='] };
  const roi: Line = { terms: [{ text: cash(ret.net.low, f) }, { text: cash(ret.cost.high, f) }, { text: percent(ret.roi.low, f), result: true }], ops: ['÷', '='] };
  const months = ret.payback.atHighCost;
  const payback: Line = {
    terms: [
      { text: count(ret.rampMonths, f), label: f.t('case.return.monthsToFull'), path: 'rampMonths', figure: c.rampMonths },
      { text: months === null ? f.t('case.return.paybackNone') : f.t('case.return.paybackIn', { n: months }), result: true },
    ],
    ops: [arrow(f.locale)],
  };
  return { benefit, net, roi, payback };
}

/** The payback in words: 3 months. */
export const paybackText = (ret: NonNullable<CaseResult['ret']>, f: Fmt) =>
  ret.payback.atHighCost === null ? f.t('case.return.paybackNone') : f.t('case.return.paybackValue', { count: ret.payback.atHighCost });

/** One step on the ladder from time saved to business value. */
export type LadderStep = { key: 'productivity' | 'capacity' | 'work' | 'outcomes' | 'value'; title: Key; value: string; caption: string; sentence?: boolean };

/**
 * What a cash or value outcome still lacks before it counts as money: the KPI today and its target, how many a year it applies
 * to, and the money for each. A KPI-only outcome lacks nothing, because it claims no money.
 */
export type MoneyGap = 'baseline' | 'target' | 'scale' | 'worth';
/** The gaps of one outcome, in that order; an outcome measured in money itself needs only today's figure and the target. */
export function moneyGaps(o: Outcome): MoneyGap[] {
  if (o.kind === 'kpi') return [];
  const gaps: MoneyGap[] = [];
  if (o.baseline.value === null) gaps.push('baseline');
  if (o.target.value === null) gaps.push('target');
  if (o.unit !== 'money') {
    if (o.scale?.value == null) gaps.push('scale');
    if (o.worth?.value == null) gaps.push('worth');
  }
  return gaps;
}

/**
 * What stands between a case and a money case: KPIs with no money, money still missing figures, money that rests on an
 * assumption alone, whether the time the work frees has a stated use, and whether the headline carries money. It is where
 * the pass that finds the money starts, and what the Case tab offers that pass for.
 */
export type CashAudit = {
  /** Outcomes that claim no money (KPI only), with the reason given for it when there is one. */
  kpiOnly: { id: string; why?: string }[];
  /** Outcomes marked as money that still lack figures. */
  unfinished: { id: string; gaps: MoneyGap[] }[];
  /** Outcomes whose yearly scale or money for each is an assumption, which research might replace. */
  assumed: { id: string; parts: ('scale' | 'worth')[] }[];
  /**
   * Outcomes whose movement has no mechanism behind it: no reason why the KPI moves, or (for a KPI that can be sized that way) no
   * share of the shortfall and effect of the redesign, so its target is a guess that may be far too small or too large.
   */
  unsized: { id: string }[];
  /** The work frees time but the case does not say what the team does with it. */
  noUse: boolean;
  /** The headline outcome claims no money. */
  headlineKpiOnly: boolean;
};
/** Audits a case for what stands between it and a money case (see CashAudit). */
export function cashAudit(c: Case): CashAudit {
  const perMonth = c.work.perMonth.value, today = c.work.hoursToday.value, agent = c.work.hoursWithAgent.value;
  const freed = perMonth !== null && today !== null && agent !== null && perMonth * (today - agent) > 0;
  const lead = c.outcomes.find((o) => o.headline) ?? c.outcomes[0];
  return {
    kpiOnly: c.outcomes.filter((o) => o.kind === 'kpi').map((o) => ({ id: o.id, ...(o.noMoney ? { why: o.noMoney } : {}) })),
    unfinished: c.outcomes.map((o) => ({ id: o.id, gaps: moneyGaps(o) })).filter((x) => x.gaps.length > 0),
    assumed: c.outcomes.filter((o) => o.kind !== 'kpi' && o.unit !== 'money')
      .map((o) => ({ id: o.id, parts: (['scale', 'worth'] as const).filter((p) => o[p]?.value != null && o[p]!.basis === 'assumption') }))
      .filter((x) => x.parts.length > 0),
    unsized: c.outcomes.filter((o) => !o.mine && o.target.basis !== 'input' && (!o.why?.trim() || (sizable(o) && (o.share?.value == null || o.effect?.value == null))))
      .map((o) => ({ id: o.id })),
    noUse: freed && !c.team.use?.trim(),
    headlineKpiOnly: lead?.kind === 'kpi',
  };
}
/** Whether there is anything for the pass that finds the money to work on: a KPI nobody has yet explained, or money to finish. */
export const cashOpen = (a: CashAudit): boolean => a.kpiOnly.some((k) => !k.why) || a.unfinished.length > 0 || a.noUse;

/**
 * From minutes saved to money, using only figures the case already holds: time per item, the hours that frees, what the team
 * does with it, the headline KPI, and the benefit after the risk adjustment. Null when the case has no time figures.
 */
export function valueLadder(c: Case, r: CaseResult, f: Fmt): { steps: LadderStep[]; context: boolean } | null {
  const today = c.work.hoursToday.value, agent = c.work.hoursWithAgent.value;
  if (r.hoursFreed === null || today === null || agent === null) return null;
  const lead = r.headline;
  const people = c.work.people.value;
  const next = c.outcomes.find((o) => o !== lead && o.baseline.value !== null && o.target.value !== null);
  const use = c.team.use?.trim();
  const work = use || lead?.link || f.t('case.ladder.workDefault');
  const hoursFreed = Math.round(r.hoursFreed);
  const steps: LadderStep[] = [
    { key: 'productivity', title: 'case.ladder.productivity', value: `${hours(today, f)} ${arrow(f.locale)} ${hours(agent, f)}`, caption: f.t('case.ladder.perItem', { item: c.work.item }) },
    {
      key: 'capacity', title: 'case.ladder.capacity', value: f.t('case.ladder.hours', { count: hoursFreed }),
      caption: people ? f.t('case.ladder.capacityPeople', { count: people }) : f.t('case.aMonth'),
    },
    { key: 'work', title: 'case.ladder.work', value: '', caption: work, sentence: true },
    {
      key: 'outcomes', title: 'case.ladder.outcomes', value: lead ? movement(lead, f) : '—',
      caption: [lead?.name, next && `${next.name} ${movement(next, f)}`].filter(Boolean).join(' · '),
    },
    r.money > 0
      ? { key: 'value', title: 'case.ladder.value', value: cash(r.money, f), caption: r.risk > 0 ? f.t('case.ladder.valueAfterRisk', { risk: percent(r.risk, f, 1) }) : f.t('case.ladder.valueYear') }
      // An outcome marked as money whose figures are not all there yet is not "KPI only": say what it is waiting for.
      : c.outcomes.some((o) => moneyGaps(o).length > 0)
        ? { key: 'value', title: 'case.ladder.value', value: '—', caption: f.t('case.ladder.unfinished') }
        : { key: 'value', title: 'case.ladder.value', value: f.t('case.kind.kpi'), caption: f.t('case.ladder.noMoney') },
  ];
  return { steps, context: !use };
}

/** The measures a proof of concept would track: each KPI with its type, the people's time, and the cost of one item. */
export type ProofRow = { name: string; indicator?: Indicator; movement: string; kind: 'kpi' | 'time' | 'cost' };
/** The rows for a case: each KPI with both today's figure and a target, then the time and the cost of one item when the case has them. */
export function proofOfSuccess(c: Case, r: CaseResult, f: Fmt): ProofRow[] {
  const rows: ProofRow[] = c.outcomes.filter((o) => o.baseline.value !== null && o.target.value !== null)
    .map((o) => ({ name: o.name, ...(o.indicator ? { indicator: o.indicator } : {}), movement: movement(o, f), kind: 'kpi' as const }));
  const today = c.work.hoursToday.value, agent = c.work.hoursWithAgent.value;
  if (today !== null && agent !== null) rows.push({ name: f.t('deck.timePerItem', { item: c.work.item }), indicator: 'leading', movement: `${hours(today, f)} ${arrow(f.locale)} ${hours(agent, f)}`, kind: 'time' });
  if (r.perItem) rows.push({ name: f.t('deck.proofCost', { item: c.work.item }), movement: cashRange(r.perItem, f), kind: 'cost' });
  return rows;
}

/** The goals a case serves, each with the money it brings after the risk adjustment; a goal with outcomes but no money is KPI only. */
export type Pillar = { goal: Goal; outcomes: number; money: number };
export const pillars = (r: CaseResult): Pillar[] => GOALS.filter((g) => r.byGoal[g].outcomes > 0).map((goal) => ({ goal, ...r.byGoal[goal] }));

/** The comparison that makes the case: what the outcomes are worth against the cost at the high end. */
export function verdictText(c: Case, r: CaseResult, f: Fmt): string {
  const v = r.verdict;
  const pct = (x: number) => new Intl.NumberFormat(f.locale, { style: 'percent', maximumFractionDigits: 0 }).format(Math.max(x, 0.01));
  switch (v.kind) {
    case 'share': return f.t(r.risk > 0 ? 'case.verdict.shareAfterRisk' : 'case.verdict.share', { share: pct(v.share), multiple: num(v.multiple, v.multiple < 10 ? 1 : 0, f.locale) });
    case 'over': return f.t('case.verdict.over');
    case 'unit': return f.t('case.verdict.unit', { cost: cashRange(v.perItem, f), item: c.work.item });
    default: return f.t('case.verdict.none');
  }
}

/** The arithmetic behind the verdict, for anyone who asks where it comes from. */
export function verdictLine(r: CaseResult, f: Fmt): Line | null {
  const v = r.verdict;
  if ((v.kind === 'share' || v.kind === 'over') && r.year) {
    return { terms: [{ text: f.t('case.aYearOf', { amount: cash(r.year.high, f) }), label: f.t('case.atTheHighEnd') }, { text: f.t('case.aYearOf', { amount: cash(r.money, f) }), label: f.t('case.fromTheOutcomes') }, { text: new Intl.NumberFormat(f.locale, { style: 'percent', maximumFractionDigits: 0 }).format(v.share), result: true }], ops: ['÷', '='] };
  }
  return null;
}

/** The name of each kind of outcome, as a message key. */
export const kindKey: Record<OutcomeKind, Key> = { cash: 'case.kind.cash', value: 'case.kind.value', kpi: 'case.kind.kpi' };
/** The name of each goal, as a message key. */
export const goalKey: Record<Goal, Key> = { revenue: 'case.goal.revenue', cost: 'case.goal.cost', risk: 'case.goal.risk' };
/** The name of each type of indicator, as a message key. */
export const indicatorKey: Record<Indicator, Key> = { lagging: 'case.indicator.lagging', leading: 'case.indicator.leading' };
/** The name of each complexity level, as a message key. */
export const complexityKey: Record<ComplexityLevel, Key> = { low: 'case.complexity.low', medium: 'case.complexity.medium', high: 'case.complexity.high' };
/** The name of each constraint on the team, as a message key. */
export const constraintKey = { capacity: 'case.constraint.capacity', budget: 'case.constraint.budget', none: 'case.constraint.none' } as const satisfies Record<Case['team']['constraint'], Key>;
/** The name of each group that uses credits, as a message key. */
export const profileKey: Record<ProfileKey, Key> = { builders: 'case.profile.builders', earlyAdopters: 'case.profile.earlyAdopters', team: 'case.profile.team', app: 'case.profile.app' };

/** The colours of the cost against outcome chart, shared by the Case tab and the deck. */
export const CHART = {
  builders: '#123D70', earlyAdopters: '#C2E6FD', team: '#2464B4', app: '#41556F', other: '#D4E3ED',
  cash: ['#0F1725', '#41556F', '#293E56'], value: ['#2464B4', '#123D70', '#1356A0'], stake: '#41556F',
};
/** One part of a bar in the cost against outcome chart: a group's cost or an outcome's money, with its label, colour and note. */
export type Segment = { key: string; label: string; value: number; color: string; note: string };
/** The cost against outcome chart for a year: the cost parts and range, the outcome parts and their total, and the top of the scale. */
export type ChartData = {
  cost: Segment[]; costRange: Range | null; value: Segment[]; valueTotal: number;
  /** What the risk adjustment takes off the outcomes, drawn above them. */
  adjustment: number;
  max: number;
};

/** Cost against outcome for a year: the credits by who uses them (and any other running cost), against what the outcomes are worth. */
export function chartData(c: Case, r: CaseResult, f: Fmt): ChartData {
  // A year of each group: building and testing for their months, everyone else for twelve.
  const monthsFor = (key: ProfileKey) => (key === 'builders' ? r.months.builders ?? 12 : key === 'earlyAdopters' ? r.months.earlyAdopters ?? 12 : 12);
  const cost: Segment[] = r.profiles.filter((p) => p.cost && p.cost.high > 0 && monthsFor(p.key) > 0).map((p) => ({
    key: p.key, label: p.key === 'app' && c.cost.app?.label ? c.cost.app.label : f.t(profileKey[p.key]), value: ((p.cost!.low + p.cost!.high) / 2) * monthsFor(p.key), color: CHART[p.key],
    note: f.t('case.aYearOf', { amount: cashRange({ low: p.cost!.low * monthsFor(p.key), high: p.cost!.high * monthsFor(p.key) }, f) }),
  }));
  if (r.other > 0) cost.push({ key: 'other', label: capitalise(c.cost.other?.label || f.t('case.label.otherCost'), f.locale), value: r.other * 12, color: CHART.other, note: moneyAYear(r.other * 12, f) });
  let cashN = 0, valueN = 0;
  const value: Segment[] = c.outcomes.flatMap((o, i) => {
    const m = r.outcomes[i]?.money ?? 0;
    if (m <= 0) return [];
    const color = o.kind === 'cash' ? CHART.cash[cashN++ % CHART.cash.length] : CHART.value[valueN++ % CHART.value.length];
    return [{ key: o.id, label: o.name, value: m, color, note: `${f.t(kindKey[o.kind])} · ${moneyAYear(m, f)}` }];
  });
  const valueTotal = value.reduce((n, s) => n + s.value, 0);
  const adjustment = valueTotal > 0 ? Math.max(0, r.gross - r.money) : 0;
  const max = Math.max(r.year?.high ?? 0, cost.reduce((n, s) => n + s.value, 0), valueTotal + adjustment);
  return { cost, costRange: r.year, value, valueTotal, adjustment, max };
}

/** A size and the monthly cap it sets for each person. */
export function sizeText(size: Size, price: number | null, f: Fmt): string {
  const cap = SIZES.find((s) => s.size === size)!.cap;
  const amount = price !== null ? cash(cap * price, f) : '';
  return size === 'XL' ? f.t('case.sizeXL', { credits: credits(cap, f), amount }) : f.t('case.sizeCap', { size, credits: credits(cap, f), amount });
}

/** The budget the case sets out: who pays for what, what to commit to, and the caps. */
export function budgetLines(c: Case, r: CaseResult, f: Fmt): string[] {
  const price = c.cost.pricePerCredit.value;
  const lines: string[] = [];
  const pilotMonths = Math.max(r.months.builders ?? 0, r.months.earlyAdopters ?? 0);
  if (r.pilot) lines.push(pilotMonths > 0 ? f.t('case.budget.pilotMonths', { amount: cashRange(r.pilot, f), months: pilotMonths }) : f.t('case.budget.pilot', { amount: cashRange(r.pilot, f) }));
  if (r.production) lines.push(f.t('case.budget.production', { amount: cashRange(r.production, f), owner: c.team.owner || f.t('case.theBusiness') }));
  if (c.cost.app) lines.push(f.t('case.budget.app', { label: c.cost.app.label || f.t('case.profile.app') }));
  if (r.floor !== null && r.floor > 0) lines.push(f.t('case.budget.commit', { credits: credits(r.floor, f), amount: price !== null ? cash(r.floor * price, f) : '—' }));
  const sizes = r.profiles.filter((p) => p.size).map((p) => `${f.t(profileKey[p.key])} ${p.size}`).join(', ');
  if (sizes) lines.push(f.t('case.budget.caps', { sizes }));
  lines.push(f.t('case.budget.measure'));
  return lines;
}

/** Labels for every figure, for the appendix and the provenance list. */
export function figureLabel(c: Case, path: FigurePath, f: Fmt): string {
  const [head, a, b] = path.split('.');
  if (head === 'outcome') {
    const o = c.outcomes.find((x) => x.id === a);
    if (!o) return path;
    if (b === 'baseline') return `${o.name}: ${f.t('case.today')}`;
    if (b === 'target') return `${o.name}: ${f.t('case.target')}`;
    if (b === 'share' || b === 'effect') return `${o.name}: ${f.t(`case.part.${b}`)}`;
    return `${o.name}: ${o[b as 'scale' | 'worth' | 'atStake']?.label || f.t(`case.part.${b as 'scale' | 'worth' | 'atStake'}`)}`;
  }
  const keys: Record<string, Key> = {
    'work.perMonth': 'case.label.perMonth', 'work.hoursToday': 'case.label.hoursToday', 'work.hoursWithAgent': 'case.label.hoursWithAgent', 'work.people': 'case.label.people',
    'cost.pricePerCredit': 'case.label.price', 'cost.run.low': 'case.label.runLow', 'cost.run.high': 'case.label.runHigh',
    'cost.buildRun.low': 'case.label.buildLow', 'cost.buildRun.high': 'case.label.buildHigh', 'cost.runsPerItem': 'case.label.runsPerItem',
    'cost.builders.people': 'case.label.builders', 'cost.builders.runs': 'case.label.builderRuns', 'cost.builders.months': 'case.label.builderMonths',
    'cost.earlyAdopters.people': 'case.label.adopters', 'cost.earlyAdopters.runs': 'case.label.adopterRuns', 'cost.earlyAdopters.months': 'case.label.adopterMonths',
    'cost.app.users': 'case.label.appUsers', 'cost.app.calls': 'case.label.appCalls', 'cost.app.rate': 'case.label.appRate',
    'cost.app.workiqCalls': 'case.label.appWorkiqCalls', 'cost.app.workiqRate': 'case.label.appWorkiqRate',
    riskAdjustment: 'case.label.riskAdjustment', rampMonths: 'case.label.rampMonths',
  };
  if (path === 'cost.other') return capitalise(c.cost.other?.label || f.t('case.label.otherCost'), f.locale);
  if (path === 'cost.oneOff') return capitalise(c.cost.oneOff?.label || f.t('case.label.oneOff'), f.locale);
  return capitalise(f.t(keys[path], { item: c.work.item, items: c.work.items }), f.locale);
}

/** A figure as it reads on its own, in the unit its place in the case gives it. */
export function figureText(c: Case, path: FigurePath, f: Fmt): string {
  const v = getFigure(c, path)?.value ?? null;
  const [head, a, b] = path.split('.');
  if (head === 'outcome') {
    const o = c.outcomes.find((x) => x.id === a);
    if (!o) return '—';
    if (b === 'baseline' || b === 'target') return kpi(v, o.unit, f);
    if (b === 'share' || b === 'effect') return v === null ? '—' : percent(v / 100, f, 1);
    if (b === 'worth') return unitValue(v, f);
    if (b === 'atStake' && v === null) return f.t('case.stake.notQuantified');
    return b === 'scale' ? count(v, f) : cash(v, f, false);
  }
  if (path === 'work.hoursToday' || path === 'work.hoursWithAgent') return hours(v, f);
  if (path === 'riskAdjustment') return v === null ? '—' : percent(v / 100, f, 1);
  if (path === 'cost.pricePerCredit' || path === 'cost.other' || path === 'cost.oneOff') return cash(v, f, false);
  if (path === 'cost.app.rate' || path === 'cost.app.workiqRate') return v === null ? '—' : num(v, 3, f.locale);
  return count(v, f);
}
