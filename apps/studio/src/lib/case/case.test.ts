import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tFor } from '../i18n/catalogs';
import type { Case, LegacyCase, Outcome } from '../model';
import { budgetLines, capacityLine, cashAudit, cashOpen, changeLine, chartData, costLines, type Fmt, figureText, lineText, moneyGaps, movement, outcomeLine, paybackText, pillars, profileLine, proofOfSuccess, returnLines, riskTerm, valueLadder, verdictText } from './explain';
import { evaluate, referencedIds } from './formula';
import { annualBalance, blankCase, compactMoney, compactNum, compute, defaultApp, defaultMonths, figurePaths, getFigure, impliedTarget, inputNumber, keepInputs, mapSources, markChanged, mergeOutcomes, money, needsTerms, normaliseCase, num, parseNumber, setFigure, sizable, sizeOf, withTerms } from './index';
import { CaseSchema } from './schema';
import { technologyOf } from './technology';

const t = tFor('en-GB');
const f: Fmt = { t, locale: 'en-GB', currency: 'GBP' };
const fig = (value: number | null, basis: 'evidence' | 'research' | 'assumption' | 'input' = 'assumption', source?: string) => ({ value, basis, ...(source ? { source } : {}) });

/** The Adventure Works recovery case in miniature: one KPI outcome, one valued outcome, a small team. */
function recovery(extra: Partial<Case> = {}): Case {
  return normaliseCase({
    version: 2, currency: 'GBP',
    team: { role: 'Customer Hub advisers', owner: 'Samir Shah', industry: 'Retail', constraint: 'capacity', note: '', use: 'Call every at-risk customer before the slot.' },
    work: { item: 'at-risk order', items: 'at-risk orders', perMonth: fig(1450, 'evidence'), hoursToday: fig(22 / 60, 'evidence'), hoursWithAgent: fig(6 / 60), people: fig(6) },
    outcomes: [
      { id: 'o1', name: 'On-time recovery', measure: 'at-risk orders recovered by the promised slot', unit: '%', better: 'up', baseline: fig(61, 'evidence'), target: fig(85), kind: 'kpi', scale: { ...fig(17400), label: 'at-risk orders a year' }, link: 'The agent drafts the recovery plan in minutes.', headline: true },
      { id: 'o2', name: 'Cancellations', measure: 'at-risk orders cancelled', unit: '%', better: 'down', baseline: fig(14, 'evidence'), target: fig(7), kind: 'value', scale: { ...fig(17400), label: 'at-risk orders a year' }, worth: { ...fig(179.2), label: 'margin kept per order' }, link: 'Customers hear in time.' },
    ],
    cost: {
      pricePerCredit: fig(0.01), run: { low: fig(200), high: fig(400) }, buildRun: { low: fig(500), high: fig(1000) }, runsPerItem: fig(1),
      builders: { people: fig(1), runs: fig(50) }, earlyAdopters: { people: fig(2), runs: fig(10) },
      drivers: { model: '', context: '', reasoning: '', tools: '', iterations: '' },
    },
    notes: [],
    ...extra,
  }, t);
}

describe('formula (earlier cases)', () => {
  const values: Record<string, number | null> = { a: 2, b: 3, blank: null };
  const lookup = (id: string) => (id in values ? values[id] : null);
  it('evaluates arithmetic with precedence and functions', () => {
    expect(evaluate('a + b * 2', lookup)).toBe(8);
    expect(evaluate('(a + b) * 2', lookup)).toBe(10);
    expect(evaluate('max(a, b, 1) - min(a, b)', lookup)).toBe(1);
    expect(evaluate('a + blank', lookup)).toBeNull();
  });
  it('rejects anything that is not arithmetic', () => {
    expect(() => evaluate('a; process.exit()', lookup)).toThrow();
    expect(() => evaluate('a.constructor', lookup)).toThrow();
    expect(referencedIds('max(a, b) + c')).toEqual(['a', 'b', 'c']);
  });
});

describe('normalising a case', () => {
  it('fills the planning figures as labelled assumptions', () => {
    const c = normaliseCase({}, t);
    expect(c.version).toBe(2);
    expect(c.currency).toBe('GBP');
    expect(c.outcomes).toEqual([]);
    expect(c.work.item).toBe(t('case.defaultItem'));
    expect(c.cost.pricePerCredit).toMatchObject({ value: 0.01, basis: 'assumption' });
    expect(c.cost.pricePerCredit.source).toBe(t('case.default.price'));
    expect([c.cost.run.low.value, c.cost.run.high.value]).toEqual([80, 200]);
    expect([c.cost.buildRun.low.value, c.cost.buildRun.high.value]).toEqual([160, 400]);
    expect(c.cost.run.low.source).toBe(t('case.default.run'));
    expect(normaliseCase({}).cost.run.low.source).toMatch(/about 100 credits a run in the Cowork scenario library/);
    expect([c.cost.builders.people.value, c.cost.builders.runs.value, c.cost.earlyAdopters.people.value, c.cost.earlyAdopters.runs.value]).toEqual([1, 60, 3, 20]);
    expect(c.team.constraint).toBe('none');
  });

  it('reads a quotation mark a model escaped twice as a plain one', () => {
    const c = normaliseCase({ challenge: 'Adoption gaps \\"stay invisible until renewal\\".', outcomes: [{ name: 'Users \\"re-engaged\\"' }] }, t);
    expect(c.challenge).toBe('Adoption gaps "stay invisible until renewal".');
    expect(c.outcomes[0].name).toBe('Users "re-engaged"');
  });

  it('keeps exactly one headline, safe unique ids, and known units and kinds', () => {
    const c = normaliseCase({ outcomes: [
      { id: 'a b', name: 'First', unit: 'weird', kind: 'bad', baseline: 1, target: 2 },
      { id: 'a b', name: 'Second', headline: true, unit: '%', kind: 'cash' },
      { id: 'x', name: 'Third', headline: true },
      { name: '' },
    ] });
    expect(c.outcomes.map((o) => o.id)).toEqual(['a_b', 'a_b_2', 'x']);
    expect(c.outcomes.map((o) => Boolean(o.headline))).toEqual([false, true, false]);
    expect(c.outcomes[0]).toMatchObject({ unit: 'number', kind: 'kpi', baseline: { value: 1, basis: 'assumption' } });
    expect(normaliseCase({ outcomes: [{ name: 'Only' }] }).outcomes[0].headline).toBe(true);
  });

  it('reads an earlier cost-model case as an outcome case, with nothing invented', () => {
    const old: LegacyCase = {
      outcome: { name: 'Claim triaged right first time', unit: 'claim', definition: 'Routed to the right handler.' }, currency: 'EUR',
      drivers: [
        { id: 'outcomes_per_month', label: 'Claims a month', group: 'volume', unit: 'per month', value: 1250, basis: 'evidence', quote: 'about 1,250 claims a month' },
        { id: 'baseline_minutes', label: 'Minutes today', group: 'today', unit: 'minutes', value: 30, basis: 'evidence' },
        { id: 'reviewer_minutes', label: 'Review minutes', group: 'agent', unit: 'minutes', value: 6, basis: 'assumption' },
        { id: 'today_success_rate', label: 'Right first time today', group: 'today', unit: '%', value: 60, basis: 'evidence' },
        { id: 'agent_success_rate', label: 'Right first time with agent', group: 'agent', unit: '%', value: 85, basis: 'assumption' },
        { id: 'value_per_outcome', label: 'Value of a claim done right', group: 'value', unit: 'EUR', value: null, formula: '100 * 2', basis: 'assumption' },
        { id: 'price_per_credit', label: 'Price', group: 'agent', unit: 'EUR', value: 0.008, basis: 'input' },
        { id: 'credits_per_run', label: 'Credits', group: 'agent', unit: 'credits', value: 500, basis: 'assumption' },
        { id: 'runs_per_outcome', label: 'Runs', group: 'agent', unit: 'runs', value: 1.2, basis: 'assumption' },
      ],
      notes: ['Earlier note'],
    };
    const c = normaliseCase(old, t);
    expect(c).toMatchObject({ version: 2, currency: 'EUR', legacy: true });
    expect(c.work).toMatchObject({ item: 'claim', perMonth: { value: 1250, basis: 'evidence', quote: 'about 1,250 claims a month' } });
    expect(c.work.hoursToday.value).toBeCloseTo(0.5);
    expect(c.work.hoursWithAgent.value).toBeCloseTo(0.1);
    const [o] = c.outcomes;
    expect(o).toMatchObject({ id: 'o1', name: 'Claim triaged right first time', unit: '%', kind: 'value', headline: true, baseline: { value: 60 }, target: { value: 85 } });
    expect(o.scale?.value).toBe(15000);
    expect(o.worth?.value).toBe(200);
    expect(o.worth?.source).toContain('= 100 * 2');
    expect(c.cost).toMatchObject({ pricePerCredit: { value: 0.008, basis: 'input' }, run: { low: { value: 500 }, high: { value: 500 } }, runsPerItem: { value: 1.2 } });
    expect(c.cost.buildRun.high.value).toBe(400);
    expect(c.notes).toEqual(['Earlier note', t('case.legacy.note')]);
    // 25 points of 15,000 claims a year = 3,750 more right first time, at 200 each.
    expect(compute(c).outcomes[0]).toMatchObject({ units: 3750, money: 750000 });
    const fr = tFor('fr-FR');
    expect(normaliseCase(old, fr).notes).toContain(fr('case.legacy.note'));
  });
});

describe('computing the outcome case', () => {
  it('turns each KPI movement into a yearly count, and money only where there is a price for it', () => {
    const r = compute(recovery());
    expect(r.outcomes[0]).toMatchObject({ delta: 24, improves: true, units: 4176, money: null, kind: 'kpi' });
    expect(r.outcomes[1].delta).toBe(-7);
    expect(r.outcomes[1].improves).toBe(true);
    expect(r.outcomes[1].units).toBeCloseTo(1218);
    expect(r.outcomes[1].money).toBeCloseTo(218265.6);
    expect(r.cash).toBe(0);
    expect(r.value).toBeCloseTo(218265.6);
    expect(r.headline?.id).toBe('o1');
  });

  it('counts a worse target against the case, and cash from external spend that stops', () => {
    const c = recovery();
    const worse = compute({ ...c, outcomes: [{ ...c.outcomes[1], target: fig(20) }] });
    expect(worse.outcomes[0].improves).toBe(false);
    expect(worse.outcomes[0].money).toBeLessThan(0);
    const agency: Outcome = { id: 'o3', name: 'Agency spend', measure: 'agency invoices a month', unit: 'money', better: 'down', baseline: fig(3900), target: fig(0), kind: 'cash', scale: { ...fig(12), label: 'months' }, link: '' };
    const r = compute({ ...c, outcomes: [agency] });
    expect(r.outcomes[0].money).toBe(46800);
    expect(r.cash).toBe(46800);
  });

  it('frees time only as capacity, never as money', () => {
    const r = compute(recovery());
    expect(r.hoursToday).toBeCloseTo((1450 * 22) / 60);
    expect(r.hoursFreed).toBeCloseTo((1450 * 16) / 60);
    expect(r.money).toBeCloseTo(218265.6);
  });

  it('costs the credits by who uses them, with the size each person needs', () => {
    const c = recovery({ work: { ...recovery().work, perMonth: fig(100), people: fig(4) } });
    const r = compute(c);
    const [builders, adopters, team] = r.profiles;
    expect(builders).toMatchObject({ key: 'builders', runs: 50, credits: { low: 25000, high: 50000 }, size: 'L', cost: { low: 250, high: 500 } });
    expect(adopters).toMatchObject({ key: 'earlyAdopters', runs: 20, credits: { low: 10000, high: 20000 }, perPerson: { low: 5000, high: 10000 }, size: 'M' });
    expect(team).toMatchObject({ key: 'team', runs: 100, runsEach: 25, credits: { low: 20000, high: 40000 }, size: 'M', cost: { low: 200, high: 400 } });
    expect(r.credits).toEqual({ low: 55000, high: 110000 });
    expect(r.month).toEqual({ low: 550, high: 1100 });
    expect(r.year).toEqual({ low: 6600, high: 13200 });
    expect(r.pilot).toEqual({ low: 350, high: 700 });
    expect(r.production).toEqual({ low: 200, high: 400 });
    expect(r.perItem).toEqual({ low: 2, high: 4 });
    expect(r.floor).toBe(660000);
    expect(sizeOf(6000)).toBe('S');
    expect(sizeOf(60001)).toBe('XL');
  });

  it('adds any other running cost the outcome brings', () => {
    const c = recovery();
    const r = compute({ ...c, cost: { ...c.cost, other: { ...fig(3900), label: 'extra transfers' } } });
    expect(r.other).toBe(3900);
    expect(r.month!.low - r.creditCost!.low).toBe(3900);
  });

  it('sets the cost against the outcomes: a share, more than they are worth, or the cost of one item', () => {
    const share = compute(recovery()).verdict;
    expect(share.kind).toBe('share');
    const c = recovery();
    const over = compute({ ...c, cost: { ...c.cost, pricePerCredit: fig(10) } }).verdict;
    expect(over.kind).toBe('over');
    const kpiOnly = c.outcomes.map((o) => ({ ...o, kind: 'kpi' as const }));
    expect(compute({ ...c, outcomes: kpiOnly }).verdict.kind).toBe('unit');
    expect(compute(normaliseCase({})).verdict.kind).toBe('unit');
  });

  describe('what is at stake', () => {
    const words = 'the cost to the Board of a decision taken late or on incomplete papers';
    const kpiOnly = () => recovery().outcomes.map((o) => ({ ...o, kind: 'kpi' as const }));
    const stake = (value: number | null, label: string) => ({ ...fig(value), label });

    it('is context only: never set against the cost, in words or in money', () => {
      const [lead, other] = kpiOnly();
      const money = compute({ ...recovery(), outcomes: [{ ...lead, atStake: stake(2_000_000, 'annual contract') }, other] });
      expect(money.atStake).toEqual({ amount: 2_000_000, label: 'annual contract', outcome: 'On-time recovery' });
      expect(money.verdict.kind).toBe('unit');
      expect(chartData(recovery(), money, f)).not.toHaveProperty('stake');
    });

    it('can be words alone: shown as not quantified, and never counted', () => {
      const [lead, other] = kpiOnly();
      const c = { ...recovery(), outcomes: [{ ...lead, atStake: stake(null, words) }, other] };
      const r = compute(c);
      expect(r.atStake).toEqual({ amount: null, label: words, outcome: 'On-time recovery' });
      expect(r.money).toBe(0);
      expect(r.verdict.kind).toBe('unit');
      expect(figureText(c, 'outcome.o1.atStake', f)).toBe('Not quantified');
    });

    it('is the lead outcome’s own, whatever another outcome puts at stake in money', () => {
      const [lead, other] = kpiOnly();
      const both = compute({ ...recovery(), outcomes: [{ ...lead, atStake: stake(null, words) }, { ...other, atStake: stake(2_000_000, 'annual contract') }] });
      expect(both.atStake).toMatchObject({ amount: null, label: words });
      const elsewhere = compute({ ...recovery(), outcomes: [lead, { ...other, atStake: stake(2_000_000, 'annual contract') }] });
      expect(elsewhere.atStake).toMatchObject({ amount: 2_000_000, label: 'annual contract' });
    });

    it('is kept when it is only words, and dropped when it has neither a figure nor words', () => {
      const c = normaliseCase({ outcomes: [
        { id: 'a', name: 'Papers right first time', atStake: { value: null, basis: 'assumption', label: words } },
        { id: 'b', name: 'Papers on time', atStake: { value: null, basis: 'assumption', label: '' } },
      ] }, t);
      expect(c.outcomes[0].atStake).toMatchObject({ value: null, label: words });
      expect(c.outcomes[1].atStake).toBeUndefined();
    });

    it('stays as a person wrote it when the evidence is analysed again', () => {
      const base = recovery();
      const before = { ...base, outcomes: [{ ...base.outcomes[0], atStake: { ...fig(null, 'input'), label: words } }, base.outcomes[1]] };
      const fresh = normaliseCase({ ...base, outcomes: [{ ...base.outcomes[0], atStake: stake(32_000, 'papers a year') }, base.outcomes[1]] }, t);
      expect(keepInputs(fresh, before).outcomes[0].atStake).toMatchObject({ value: null, basis: 'input', label: words });
    });
  });
});

describe('formulas people can read', () => {
  it('writes each calculation as one sentence with every number and its words', () => {
    const c = recovery();
    const r = compute(c);
    expect(movement(c.outcomes[0], f)).toBe('61% → 85%');
    expect(lineText(outcomeLine(c.outcomes[1], r.outcomes[1], f)!)).toMatch(/^7% of 17,400 at-risk orders a year = 1,218 fewer a year × £179\.20 margin kept per order = £218k a year$/i);
    expect(lineText(outcomeLine(c.outcomes[0], r.outcomes[0], f)!)).toBe('24% of 17,400 at-risk orders a year = 4,176 more a year');
    expect(lineText(capacityLine(c, r, f)!)).toBe('1,450 at-risk orders a month × (22 min today − 6 min with the agent) = 387 hours a month');
    expect(lineText(profileLine(c, r.profiles[2], f))).toMatch(/^1,450 at-risk orders a month × 1 runs per at-risk order × 200–400 credits a run = 290k–580k credits a month$/i);
    expect(costLines(c, r, f).map(lineText).at(-1)).toMatch(/× 12 = .* a year$/);
    expect(verdictText(c, r, f)).toMatch(/Even at the high end, the agent costs \d+% of what the outcomes are worth/);
  });

  it('points the arrow from today to the target the way the language reads: ← in Hebrew and Arabic', () => {
    const c = recovery();
    const r = compute(c);
    expect(movement(c.outcomes[0], { ...f, locale: 'he-IL' })).toBe('61% ← 85%');
    // Arabic marks the percent sign's direction (U+200E) around it.
    expect(movement(c.outcomes[0], { ...f, locale: 'ar-AE' }).replace(/\u200e/g, '')).toBe('61% ← 85%');
    expect(movement(c.outcomes[0], { ...f, locale: 'nl-NL' })).toBe('61% → 85%');
    expect(returnLines(c, r, { ...f, locale: 'ar-AE' })?.payback.ops).toEqual(['←']);
    expect(returnLines(c, r, f)?.payback.ops).toEqual(['→']);
  });
});

describe('keeping a person’s own figures', () => {
  it('keeps typed figures and added outcomes when the case is analysed again', () => {
    let before = recovery();
    before = setFigure(before, 'outcome.o1.baseline', fig(55, 'input'));
    before = setFigure(before, 'cost.pricePerCredit', fig(0.008, 'input'));
    before = { ...before, outcomes: [...before.outcomes, { id: 'm1', name: 'Complaints', measure: '', unit: 'number', better: 'down', baseline: fig(null, 'input'), target: fig(null, 'input'), kind: 'kpi', link: '', mine: true }] };
    const fresh = recovery();
    const next = { ...fresh, outcomes: fresh.outcomes.map((o) => ({ ...o, id: o.id === 'o1' ? 'o7' : o.id })) };
    const kept = keepInputs(next, before);
    expect(kept.outcomes.find((o) => o.name === 'On-time recovery')?.baseline).toMatchObject({ value: 55, basis: 'input' });
    expect(kept.cost.pricePerCredit).toMatchObject({ value: 0.008, basis: 'input' });
    expect(kept.outcomes.map((o) => o.name)).toEqual(['On-time recovery', 'Cancellations', 'Complaints']);
  });

  it('keeps the risk adjustment and the months to full benefit a person typed, and takes a new analysis’s own otherwise', () => {
    let before = recovery({ riskAdjustment: fig(15), rampMonths: fig(3) });
    before = setFigure(before, 'riskAdjustment', fig(25, 'input'));
    before = setFigure(before, 'rampMonths', fig(6, 'input'));
    const fresh = recovery({ riskAdjustment: fig(15, 'assumption', 'A planning convention'), rampMonths: fig(3) });
    const kept = keepInputs(fresh, before);
    expect(kept.riskAdjustment).toMatchObject({ value: 25, basis: 'input' });
    expect(kept.rampMonths).toMatchObject({ value: 6, basis: 'input' });
    // Nothing typed: the new analysis’s figures stand.
    const untouched = keepInputs(fresh, recovery({ riskAdjustment: fig(10), rampMonths: fig(2) }));
    expect(untouched.riskAdjustment.value).toBe(15);
    expect(untouched.rampMonths.value).toBe(3);
    // An instruction that changes the allowance makes it the person’s own, with the reason.
    const { c, changed } = markChanged({ ...fresh, riskAdjustment: fig(20, 'assumption', 'model guess') }, fresh, 'Changed by your instruction');
    expect(changed).toEqual(['riskAdjustment']);
    expect(c.riskAdjustment).toMatchObject({ value: 20, basis: 'input', source: 'Changed by your instruction' });
  });

  it('marks what an instruction changed as the person’s own, and leaves the rest with its source', () => {
    const before = recovery();
    const after = { ...before, cost: { ...before.cost, pricePerCredit: fig(0.008, 'assumption', 'model guess') } };
    const { c, changed } = markChanged(after, before, 'Changed by your instruction');
    expect(changed).toEqual(['cost.pricePerCredit']);
    expect(c.cost.pricePerCredit).toMatchObject({ value: 0.008, basis: 'input', source: 'Changed by your instruction' });
    expect(c.work.perMonth).toEqual(before.work.perMonth);
  });

  it('lists every figure once, and sets labelled figures without losing their label', () => {
    const c = recovery();
    const paths = figurePaths(c);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain('outcome.o2.worth');
    expect(paths).not.toContain('outcome.o1.worth');
    const next = setFigure(c, 'outcome.o2.worth', fig(200, 'input'));
    expect(getFigure(next, 'outcome.o2.worth')).toMatchObject({ value: 200, basis: 'input', label: 'margin kept per order' });
  });
});

describe('the Adventure Works sample', () => {
  for (const name of ['recovery', 'seasonal']) {
    it(`${name}: a valid outcome case, every figure sourced, the cost a share of the outcome`, () => {
      const raw = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../../../../fixtures/adventure-works', `${name}.json`), 'utf8')).case;
      expect(CaseSchema.safeParse(raw).success).toBe(true);
      const c = normaliseCase(raw, t);
      expect(c.outcomes.filter((o) => o.headline)).toHaveLength(1);
      for (const p of figurePaths(c)) expect(getFigure(c, p)?.source, p).toBeTruthy();
      const r = compute(c);
      expect(r.verdict.kind).toBe('share');
      expect(r.hoursFreed).toBeGreaterThan(0);
      // The sample uses the latest terms: goals, KPI types, challenge, solution, complexity, and the return.
      expect(c.outcomes.every((o) => o.goal && o.indicator && o.strategy)).toBe(true);
      expect(c.outcomes.some((o) => o.indicator === 'leading')).toBe(true);
      expect([c.challenge, c.solution, c.complexity?.reason].every(Boolean)).toBe(true);
      expect(r.risk).toBeCloseTo(0.15);
      expect(r.ret).not.toBeNull();
      expect(needsTerms(c)).toBe(false);
      // The sample shows the cash-first way: money behind a KPI, or the reason there is none, and a use for the time freed.
      expect(cashOpen(cashAudit(c))).toBe(false);
      expect(c.outcomes.filter((o) => o.kind === 'kpi').every((o) => o.noMoney)).toBe(true);
      expect(c.team.use).toBeTruthy();
    });
  }

  it('recovery: the figures the studio and the deck show, after a 15% risk adjustment', () => {
    const raw = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../../../../fixtures/adventure-works', 'recovery.json'), 'utf8')).case;
    const r = compute(normaliseCase(raw, t));
    // 17,400 at-risk orders × 7.3 points fewer cancelled × 75% genuinely incremental × £179.20 contribution.
    expect(r.gross).toBeCloseTo(170714.88);
    expect(r.money).toBeCloseTo(170714.88 * 0.85);
    // The routine skill works the morning queue in one session, so each order costs its share of it: positive across the range.
    expect(r.ret!.net.low).toBeGreaterThan(25_000);
    expect(r.ret!.roi.low).toBeGreaterThan(0.2);
    expect(r.ret!.payback.atHighCost).toBeLessThanOrEqual(7);
  });
});

describe('the risk adjustment and the return', () => {
  it('is on for a new case and off for one that never had it', () => {
    expect(blankCase(t).riskAdjustment).toMatchObject({ value: 15, basis: 'assumption' });
    expect(normaliseCase({}, t).riskAdjustment).toMatchObject({ value: 0, basis: 'assumption' });
    expect(normaliseCase({ riskAdjustment: { value: 250, basis: 'input' } }).riskAdjustment.value).toBe(100);
    expect(normaliseCase({}, t).rampMonths.value).toBe(3);
  });

  it('leaves a case with no risk adjustment exactly as it was', () => {
    const r = compute(recovery());
    expect(r.risk).toBe(0);
    expect(r.gross).toBe(r.money);
    expect(r.outcomes[1].money).toBe(r.outcomes[1].gross);
  });

  it('takes the allowance off the gains only: a loss counts in full', () => {
    const c = recovery({ riskAdjustment: fig(15) });
    const r = compute(c);
    expect(r.outcomes[1].gross).toBeCloseTo(218265.6);
    expect(r.outcomes[1].money).toBeCloseTo(218265.6 * 0.85);
    expect(r.money).toBeCloseTo(r.gross * 0.85);
    expect(r.value).toBeCloseTo(r.money);
    const worse = compute({ ...c, outcomes: [{ ...c.outcomes[1], target: fig(20) }] });
    expect(worse.outcomes[0].money).toBeLessThan(0);
    expect(worse.outcomes[0].money).toBe(worse.outcomes[0].gross);
  });

  it('shows the allowance in the calculation, before the result', () => {
    const c = recovery({ riskAdjustment: fig(15) });
    const r = compute(c);
    expect(lineText(outcomeLine(c.outcomes[1], r.outcomes[1], f, riskTerm(c, r.risk))!))
      .toBe('7% of 17,400 at-risk orders a year = 1,218 fewer a year × £179.20 margin kept per order × (1 − 15% risk adjustment) = £186K a year');
    expect(riskTerm(c, 0)).toBeUndefined();
  });

  it('keeps unit prices precise and subtracts in the right direction for a financial KPI', () => {
    const c = setFigure(recovery(), 'outcome.o2.worth', fig(134.4, 'input'));
    expect(figureText(c, 'outcome.o2.worth', f)).toBe('£134.40');
    const up: Outcome = { ...c.outcomes[1], unit: 'money', better: 'up', baseline: fig(34600), target: fig(78259), scale: undefined };
    const down = { ...up, better: 'down' as const, scale: { ...fig(1), label: 'year' } };
    const r = compute({ ...c, outcomes: [up, down] });
    expect(lineText(outcomeLine(up, r.outcomes[0], f)!)).toContain('£78,259 − £34,600');
    expect(lineText(outcomeLine(down, r.outcomes[1], f)!)).toContain('-£43,659 × 1 year');
  });

  it('adds up the money by goal, and a goal with no money is KPI only', () => {
    const base = recovery({ riskAdjustment: fig(15) });
    const c = { ...base, outcomes: base.outcomes.map((o, i) => ({ ...o, goal: i ? ('revenue' as const) : ('risk' as const) })) };
    const r = compute(c);
    expect(r.byGoal.revenue).toEqual({ outcomes: 1, money: r.outcomes[1].money });
    expect(r.byGoal.risk).toEqual({ outcomes: 1, money: 0 });
    expect(r.byGoal.cost.outcomes).toBe(0);
    expect(pillars(r).map((p) => p.goal)).toEqual(['revenue', 'risk']);
    expect(pillars(compute(base))).toEqual([]);
  });

  it('works out net benefit, ROI and a payback that waits for the benefit to build', () => {
    const c = recovery({ riskAdjustment: fig(0), rampMonths: fig(3) });
    const r = compute(c);
    const ret = r.ret!;
    expect(ret.benefit).toBeCloseTo(r.money);
    expect(ret.cost).toEqual(r.year);
    expect(ret.net.low).toBeCloseTo(r.money - r.year!.high);
    expect(ret.net.high).toBeCloseTo(r.money - r.year!.low);
    expect(ret.roi.low).toBeCloseTo(ret.net.low / r.year!.high);
    expect(ret.payback.atHighCost).toBe(2);
    // A one-off cost of 100,000 is paid first, then the benefit builds over three months: payback in month 11.
    const once = compute({ ...c, cost: { ...c.cost, oneOff: { ...fig(100000), label: 'enablement' } } });
    expect(once.oneOff).toBe(100000);
    expect(once.year).toEqual(r.year);
    expect(once.ret!.cost.high).toBe(r.year!.high + 100000);
    expect(once.ret!.payback.atHighCost).toBe(11);
    expect(figurePaths({ ...c, cost: { ...c.cost, oneOff: { ...fig(100000), label: 'enablement' } } })).toContain('cost.oneOff');
    expect(figurePaths(c)).not.toContain('cost.oneOff');
    expect(figurePaths(c)).toEqual(expect.arrayContaining(['riskAdjustment', 'rampMonths']));
  });

  it('has no return when no money is claimed or there is nothing to set it against', () => {
    const c = recovery();
    expect(compute({ ...c, outcomes: c.outcomes.map((o) => ({ ...o, kind: 'kpi' as const })) }).ret).toBeNull();
    expect(compute(normaliseCase({})).ret).toBeNull();
  });

  it('keeps the cost visible at zero benefit without pricing a KPI-only case', () => {
    const c = recovery({ riskAdjustment: fig(100) });
    const zero = compute({ ...c, cost: { ...c.cost, oneOff: { ...fig(500), label: 'setup' } } });
    expect(annualBalance(zero)?.net.low).toBe(-zero.year!.high - 500);
    expect(annualBalance(compute({ ...c, outcomes: [c.outcomes[0]] }))).toBeNull();
    const loss = compute(setFigure(c, 'outcome.o2.target', fig(15, 'input')));
    expect(annualBalance(loss)!.net.low).toBeLessThan(-loss.year!.high);
  });

  it('writes the return as sentences, with the allowance editable', () => {
    const c = recovery({ riskAdjustment: fig(15) });
    const r = compute(c);
    const how = returnLines(c, r, f)!;
    expect(lineText(how.benefit!)).toBe('£218K a year × (1 − 15% risk adjustment) = £186K a year');
    expect(lineText(how.net)).toMatch(/^£186K benefit − £\S+ cost = £\S+ a year$/);
    expect(how.payback.terms[0].path).toBe('rampMonths');
    expect(paybackText(r.ret!, f)).toBe('2 months');
    expect(returnLines(recovery({ outcomes: [] }), compute(recovery({ outcomes: [] })), f)).toBeNull();
  });

  it('keeps the new fields through the schema packs use, and fills them for an earlier pack', () => {
    const c = recovery({ challenge: 'Late updates', solution: 'An agent drafts them', complexity: { level: 'high', reason: 'Two systems' }, riskAdjustment: fig(15), rampMonths: fig(4) });
    const outcomes = c.outcomes.map((o, i) => ({ ...o, goal: i ? ('cost' as const) : ('revenue' as const), strategy: 'Improve it', indicator: i ? ('leading' as const) : ('lagging' as const), skill: 'recover-routine-orders' }));
    const parsed = CaseSchema.parse(JSON.parse(JSON.stringify({ ...c, outcomes })));
    expect(parsed).toMatchObject({ challenge: 'Late updates', solution: 'An agent drafts them', complexity: { level: 'high', reason: 'Two systems' }, riskAdjustment: { value: 15 }, rampMonths: { value: 4 } });
    expect(parsed.outcomes[1]).toMatchObject({ goal: 'cost', strategy: 'Improve it', indicator: 'leading', skill: 'recover-routine-orders' });
    const { riskAdjustment: _risk, rampMonths: _ramp, ...earlier } = recovery();
    const old = CaseSchema.parse(JSON.parse(JSON.stringify(earlier)));
    expect(old.riskAdjustment.value).toBe(0);
    expect(old.rampMonths.value).toBe(3);
    expect(normaliseCase(old).outcomes[1].goal).toBeUndefined();
  });
});

describe('the value ladder, the proof of success and the technology', () => {
  it('offers the ladder only when the case has time figures, and says when time is context only', () => {
    const c = recovery({ riskAdjustment: fig(15) });
    const ladder = valueLadder(c, compute(c), f)!;
    expect(ladder.steps.map((s) => s.key)).toEqual(['productivity', 'capacity', 'work', 'outcomes', 'value']);
    expect(ladder.steps[0].value).toBe('22 min → 6 min');
    expect(ladder.steps[1].value).toBe('387 hours');
    expect(ladder.steps[3].value).toBe('61% → 85%');
    expect(ladder.steps[4].value).toBe('£186K');
    expect(ladder.context).toBe(false);
    const none = recovery({ work: { ...c.work, hoursToday: fig(null) } });
    expect(valueLadder(none, compute(none), f)).toBeNull();
    // Whatever holds a team back, the time freed goes somewhere: it is context only just when no use is stated for it.
    const budget = recovery({ team: { ...c.team, constraint: 'budget' } });
    const ladderBudget = valueLadder(budget, compute(budget), f)!;
    expect(ladderBudget.context).toBe(false);
    expect(ladderBudget.steps[2].caption).toBe('Call every at-risk customer before the slot.');
    const unsaid = recovery({ team: { ...c.team, use: '' } });
    expect(valueLadder(unsaid, compute(unsaid), f)!.context).toBe(true);
  });

  it('lists the proof of success: each KPI with its type, the time per item and the cost of an item', () => {
    const base = recovery();
    const c = { ...base, outcomes: base.outcomes.map((o, i) => ({ ...o, indicator: i ? ('leading' as const) : ('lagging' as const) })) };
    const rows = proofOfSuccess(c, compute(c), f);
    expect(rows.map((p) => p.kind)).toEqual(['kpi', 'kpi', 'time', 'cost']);
    expect(rows[0]).toMatchObject({ name: 'On-time recovery', indicator: 'lagging', movement: '61% → 85%' });
    expect(rows[1].indicator).toBe('leading');
  });

  it('reads the technology from what the analysis saved, short and without repeats', () => {
    const skill = (routing: 'cowork' | 'copilot-studio' | 'licence' | 'person', extra: Record<string, unknown> = {}) => ({
      id: routing, name: routing, title: routing, job: '', routing, triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [], ...extra,
    });
    const tech = technologyOf({
      suggestions: [skill('cowork', { builtins: ['SearchM365'] }), skill('cowork'), skill('person')],
      toolNeeds: [{ id: 'a', system: 'Stockline (inventory system of record with van network transfer booking)', why: '', tools: [] }, { id: 'b', system: 'Orbit (OMS): the order management system', why: '', tools: [] }],
      toBe: { lanes: [], edges: [], nodes: [{ id: 'n1', lane: 'l', kind: 'connector', label: 'Plugin', tool: 'Dynamics 365 Sales' }] },
    }, t);
    expect(tech).toEqual({ chips: ['Cowork', 'Work IQ', 'Dynamics 365 Sales', 'Stockline (MCP)', 'Orbit (MCP)'], more: 0 });
    expect(technologyOf({ suggestions: [], toolNeeds: [], toBe: undefined }, t)).toEqual({ chips: [], more: 0 });
    const many = technologyOf({ suggestions: [], toolNeeds: ['A', 'B', 'C', 'D'].map((system) => ({ id: system, system, why: '', tools: [] })) }, t, 2);
    expect(many).toEqual({ chips: ['A (MCP)', 'B (MCP)'], more: 2 });
  });
});

describe('marking an outcome as money', () => {
  const marked = (extra: Partial<Outcome> = {}) => ({ ...recovery().outcomes[0], kind: 'value' as const, ...extra });
  const margin = { ...fig(120, 'assumption', 'Average margin on an order, assumed'), label: 'margin kept per order' };

  it('says what a cash or value outcome still lacks before it counts', () => {
    expect(moneyGaps(recovery().outcomes[0])).toEqual([]);
    expect(moneyGaps(marked())).toEqual(['worth']);
    expect(moneyGaps(marked({ scale: undefined }))).toEqual(['scale', 'worth']);
    expect(moneyGaps(marked({ worth: margin }))).toEqual([]);
    expect(moneyGaps(marked({ worth: margin, baseline: fig(null) }))).toEqual(['baseline']);
    expect(moneyGaps(marked({ unit: 'money', scale: undefined, baseline: fig(null) }))).toEqual(['baseline']);
  });

  it('counts the money once the figures are in', () => {
    const base = recovery();
    const r = compute({ ...base, outcomes: [marked({ worth: margin }), { ...base.outcomes[1], kind: 'kpi' as const }] });
    expect(r.outcomes[0].money).toBeGreaterThan(0);
    expect(r.money).toBeGreaterThan(0);
  });

  it('is not called KPI only on the ladder while its figures are missing', () => {
    const base = recovery();
    const waiting = { ...base, outcomes: [marked(), { ...base.outcomes[1], kind: 'kpi' as const }] };
    const r = compute(waiting);
    expect(r.money).toBe(0);
    expect(valueLadder(waiting, r, f)!.steps[4]).toMatchObject({ key: 'value', value: '—', caption: t('case.ladder.unfinished') });
    const plain = { ...base, outcomes: base.outcomes.map((o) => ({ ...o, kind: 'kpi' as const })) };
    expect(valueLadder(plain, compute(plain), f)!.steps[4]).toMatchObject({ value: 'KPI only', caption: 'No money is claimed' });
  });

  it('keeps the basis and source of figures the model proposed, and makes typed ones the person’s own', () => {
    const base = recovery();
    const before = { ...base, outcomes: [marked(), base.outcomes[1]] };
    const next = normaliseCase({ ...before, outcomes: [marked({ worth: margin }), base.outcomes[1]] }, t);
    const proposed = markChanged(next, before, 'Proposed by the model', true);
    expect(proposed.changed).toEqual(['outcome.o1.worth']);
    expect(getFigure(proposed.c, 'outcome.o1.worth')).toMatchObject({ value: 120, basis: 'assumption', source: 'Average margin on an order, assumed' });
    const typed = markChanged(next, before, 'Changed by your instruction');
    expect(getFigure(typed.c, 'outcome.o1.worth')).toMatchObject({ value: 120, basis: 'input', source: 'Changed by your instruction' });
    // A proposal that gives no reasoning of its own says that it is one.
    const bare = normaliseCase({ ...before, outcomes: [marked({ worth: { ...fig(120), label: 'margin kept per order' } }), base.outcomes[1]] }, t);
    expect(getFigure(markChanged(bare, before, 'Proposed by the model', true).c, 'outcome.o1.worth')).toMatchObject({ basis: 'assumption', source: 'Proposed by the model' });
  });
});

describe('finding the money behind the KPIs', () => {
  it('audits what stands between a case and a money case', () => {
    const start = recovery();
    const base = { ...start, team: { ...start.team, use: '' } };
    const audit = cashAudit(base);
    expect(audit.kpiOnly).toEqual([{ id: 'o1' }]);
    expect(audit.unfinished).toEqual([]);
    expect(audit.assumed).toEqual([{ id: 'o2', parts: ['scale', 'worth'] }]);
    expect(audit.noUse).toBe(true);
    expect(audit.headlineKpiOnly).toBe(true);
    expect(cashOpen(audit)).toBe(true);
    // A reason given for a KPI only is an answer: it no longer calls for the pass, though the pass still sees it.
    const reasoned = { ...start, outcomes: [{ ...start.outcomes[0], noMoney: 'Other factors decide it.' }, start.outcomes[1]] };
    const again = cashAudit(reasoned);
    expect(again.kpiOnly).toEqual([{ id: 'o1', why: 'Other factors decide it.' }]);
    expect(cashOpen(again)).toBe(false);
    const waiting = { ...reasoned, outcomes: [{ ...reasoned.outcomes[0], kind: 'value' as const }, reasoned.outcomes[1]] };
    expect(cashAudit(waiting).unfinished).toEqual([{ id: 'o1', gaps: ['worth'] }]);
    expect(cashOpen(cashAudit(waiting))).toBe(true);
  });

  it('keeps the reason for a KPI only, and drops it once the outcome carries money', () => {
    const start = recovery();
    const kpi = normaliseCase({ ...start, outcomes: [{ ...start.outcomes[0], noMoney: ' Other factors decide it. ' }] }, t);
    expect(kpi.outcomes[0].noMoney).toBe('Other factors decide it.');
    expect(CaseSchema.parse(JSON.parse(JSON.stringify(kpi))).outcomes[0].noMoney).toBe('Other factors decide it.');
    const money = normaliseCase({ ...start, outcomes: [{ ...start.outcomes[0], kind: 'value', noMoney: 'Other factors decide it.' }] }, t);
    expect(money.outcomes[0].noMoney).toBeUndefined();
  });

  it('starts the reason for a KPI only with a lower-case word so it reads after "No money is claimed:", but leaves a name alone', () => {
    const start = recovery();
    const why = (noMoney: string) => normaliseCase({ ...start, outcomes: [{ ...start.outcomes[0], noMoney }] }, t).outcomes[0].noMoney;
    expect(why('The financial route is counted once, under Cancelled at-risk orders.')).toBe('the financial route is counted once, under Cancelled at-risk orders.');
    expect(why('Counted once, under Cancelled at-risk orders.')).toBe('counted once, under Cancelled at-risk orders.');
    expect(why('Larkfield decides the timetable.')).toBe('Larkfield decides the timetable.');
    expect(why('Argus owns the figure.')).toBe('Argus owns the figure.');
    expect(why('la marge est comptée une fois.')).toBe('la marge est comptée une fois.');
  });

  it('never replaces a figure the person typed, and lets research firm up an assumption', () => {
    const base = recovery();
    const worth = (f: ReturnType<typeof fig>) => ({ ...f, label: 'margin kept per order' });
    const typed = { ...base.outcomes[1], worth: worth(fig(150, 'input', 'My own figure')) };
    const before = { ...base, outcomes: [base.outcomes[0], typed] };
    const offered = normaliseCase({ ...before, outcomes: [base.outcomes[0], { ...typed, worth: worth(fig(179.2, 'research', 'FCA Handbook, 2025')) }] }, t);
    const kept = markChanged(offered, before, 'Proposed', true);
    expect(getFigure(kept.c, 'outcome.o2.worth')).toMatchObject({ value: 150, basis: 'input', source: 'My own figure' });
    expect(kept.changed).not.toContain('outcome.o2.worth');
    // The same number found a better footing: an assumption now backed by a source.
    const sourced = normaliseCase({ ...base, outcomes: [base.outcomes[0], { ...base.outcomes[1], worth: worth(fig(179.2, 'research', 'Retail margins, ONS, 2025')) }] }, t);
    const firmed = markChanged(sourced, base, 'Proposed', true);
    expect(getFigure(firmed.c, 'outcome.o2.worth')).toMatchObject({ value: 179.2, basis: 'research', source: 'Retail margins, ONS, 2025' });
    expect(firmed.changed).toEqual(['outcome.o2.worth']);
    // It is never weakened: a proposal that brings the same number back as an assumption leaves the research as it is.
    expect(getFigure(markChanged(base, firmed.c, 'Proposed', true).c, 'outcome.o2.worth')).toMatchObject({ basis: 'research', source: 'Retail margins, ONS, 2025' });
  });

  it('passes every source through a filter, leaving figures without one alone', () => {
    const base = recovery();
    const c = normaliseCase({ ...base, outcomes: [base.outcomes[0], { ...base.outcomes[1], worth: { ...fig(179.2, 'research', 'ONS 2025, https://made.up/page'), label: 'margin kept per order' } }] }, t);
    const out = mapSources(c, (s) => s.replace(/,?\s*https:\/\/\S+/, ''));
    expect(getFigure(out, 'outcome.o2.worth')?.source).toBe('ONS 2025');
    expect(getFigure(out, 'outcome.o1.baseline')).toEqual(getFigure(c, 'outcome.o1.baseline'));
  });

  it('keeps what a person wrote, never drops what they added, and leaves the star where it was', () => {
    const base = recovery();
    const mine: Outcome = { ...base.outcomes[1], id: 'm1', name: 'Complaints', link: 'My words', mine: true, headline: undefined };
    const stored = { ...base, outcomes: [...base.outcomes, mine] };
    const returned = [
      { id: 'o1', name: 'On-time recovery', kind: 'value', link: 'Rewritten' },
      { id: 'o2', name: 'Cancellations', headline: true },
      { id: 'm1', name: 'Complaints about delays', link: 'Model words', kind: 'value' },
      { name: 'Penalties avoided', kind: 'value', unit: 'money' },
    ];
    const merged = mergeOutcomes(stored, returned, { proposal: true }) as Outcome[];
    expect(merged.map((o) => o.id)).toEqual(['o1', 'o2', 'm1', expect.stringMatching(/^n\d+$/)]);
    expect(merged[2]).toMatchObject({ name: 'Complaints', link: 'My words', mine: true });
    expect(merged.filter((o) => o.headline).map((o) => o.id)).toEqual(['o1']);
    expect(merged[3].mine).toBeUndefined();
    // One the model leaves out is kept when the person added it.
    expect((mergeOutcomes(stored, returned.slice(0, 2), { proposal: true }) as Outcome[]).map((o) => o.id)).toEqual(['o1', 'o2', 'm1']);
    // What an instruction adds is the person's own.
    expect((mergeOutcomes(stored, [returned[3]], { proposal: false }) as Outcome[])[0]).toMatchObject({ mine: true });
  });

  it('changes one outcome only when it has a focus, and may add new ones', () => {
    const base = recovery();
    const returned = [
      { id: 'o1', name: 'On-time recovery', kind: 'value', link: 'Rewritten' },
      { id: 'o2', name: 'Cancellations', link: 'Also rewritten' },
      { name: 'Penalties avoided', kind: 'value' },
    ];
    const merged = mergeOutcomes(base, returned, { proposal: true, focus: 'o1' }) as Outcome[];
    expect(merged).toHaveLength(3);
    expect(merged[0]).toMatchObject({ id: 'o1', kind: 'value', link: 'Rewritten' });
    expect(merged[1]).toBe(base.outcomes[1]);
    expect(merged[2]).toMatchObject({ name: 'Penalties avoided' });
  });
});

describe('bringing an earlier case up to the latest terms', () => {
  it('is offered to an analysed case that lacks them, and not to one written by hand or already updated', () => {
    const c = recovery();
    expect(needsTerms(c)).toBe(true);
    expect(needsTerms({ ...c, challenge: 'x' })).toBe(false);
    expect(needsTerms({ ...c, outcomes: c.outcomes.map((o) => ({ ...o, goal: 'revenue' as const })) })).toBe(false);
    expect(needsTerms(normaliseCase({ outcomes: [{ name: 'Mine', mine: true }] }))).toBe(false);
    expect(needsTerms(blankCase(t))).toBe(false);
  });

  it('adds words only: every figure, name, unit and kind stays exactly as it was, whatever the model returned', () => {
    const before = recovery();
    const garbled = {
      outcomes: [
        { id: 'o1', name: 'Renamed by the model', goal: 'revenue' as const, strategy: 'Improve on-time recovery', indicator: 'lagging' as const, skill: 'recover-routine-orders', link: 'Recover more orders on time by finding a free bike in Stockline.', baseline: fig(1), unit: 'days', kind: 'cash' },
        { id: 'o2', name: 'Cancellations', goal: 'risk' as const, indicator: 'leading' as const },
        { id: 'zz', name: 'An outcome that never existed', goal: 'cost' as const },
      ],
      challenge: 'High manual effort', solution: 'An agent works the list', complexity: { level: 'medium' as const, reason: 'Two systems' },
    };
    const after = withTerms(before, garbled, t);
    expect(after.outcomes.map((o) => o.name)).toEqual(['On-time recovery', 'Cancellations']);
    expect(after.outcomes[0]).toMatchObject({ goal: 'revenue', strategy: 'Improve on-time recovery', indicator: 'lagging', skill: 'recover-routine-orders', unit: '%', kind: 'kpi', baseline: before.outcomes[0].baseline, link: 'Recover more orders on time by finding a free bike in Stockline.' });
    expect(after.outcomes[1]).toMatchObject({ goal: 'risk', indicator: 'leading', link: before.outcomes[1].link });
    expect(after).toMatchObject({ challenge: 'High manual effort', solution: 'An agent works the list', complexity: { level: 'medium', reason: 'Two systems' } });
    expect(after.riskAdjustment).toEqual(before.riskAdjustment);
    expect(after.rampMonths).toEqual(before.rampMonths);
    expect(figurePaths(after).map((p) => getFigure(after, p))).toEqual(figurePaths(before).map((p) => getFigure(before, p)));
    expect(compute(after).money).toBe(compute(before).money);
    expect(needsTerms(after)).toBe(false);
  });
});

describe('numbers in every language', () => {
  it('formats money and numbers for the locale', () => {
    expect(money(1234567, 'EUR', 0, 'fr-FR')).toBe(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(1234567));
    expect(num(1234.5, 1, 'ja-JP')).toBe('1,234.5');
  });

  it('keeps two significant figures in short forms, in thousands or ten-thousands', () => {
    const short = (v: number, locale: string) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'GBP', notation: 'compact', maximumFractionDigits: 1 }).format(v);
    expect(compactMoney(13_000, 'GBP', 'en-GB')).toBe('£13K');
    expect(compactMoney(2_600, 'GBP', 'en-GB')).toBe('£2.6K');
    for (const locale of ['ko-KR', 'ja-JP', 'zh-CN']) {
      expect(compactMoney(13_000, 'GBP', locale), locale).toBe(short(13_000, locale));
      expect(compactMoney(13_000, 'GBP', locale), locale).not.toBe(compactMoney(10_000, 'GBP', locale));
    }
    expect(compactNum(27_000, 'ko-KR')).toBe(new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 1 }).format(27_000));
  });

  it('reads numbers typed the way each language writes them', () => {
    expect(parseNumber('0,008', 'fr-FR')).toBe(0.008);
    expect(parseNumber('1 450,5', 'fr-FR')).toBe(1450.5);
    expect(parseNumber('1\u202f450', 'fr-FR')).toBe(1450);
    expect(parseNumber('1.450', 'es-ES')).toBe(1450);
    expect(parseNumber('1.450,75', 'es-ES')).toBe(1450.75);
    expect(parseNumber('1,450', 'en-GB')).toBe(1450);
    expect(parseNumber('£31', 'en-GB')).toBe(31);
    expect(parseNumber('-12,5 %', 'fr-CA')).toBe(-12.5);
    expect(parseNumber('abc', 'en-GB')).toBeNull();
    expect(parseNumber('１２３', 'ja-JP')).toBe(123);
    expect(parseNumber('1.450,75 €', 'de-DE')).toBe(1450.75);
    expect(parseNumber('12.500', 'it-IT')).toBe(12500);
    expect(parseNumber('1.450,75', 'nl-NL')).toBe(1450.75);
    expect(parseNumber('0,008', 'nl-NL')).toBe(0.008);
    expect(parseNumber('1,450.5', 'he-IL')).toBe(1450.5);
    expect(parseNumber('1,450.5', 'ar-AE')).toBe(1450.5);
    expect(parseNumber('١٬٤٥٠٫٧٥', 'ar-AE')).toBe(1450.75);
    expect(parseNumber('٠٫٠٠٨', 'ar-AE')).toBe(0.008);
    expect(parseNumber('١٬٤٥٠', 'ar-AE')).toBe(1450);
    expect(parseNumber('-١٢٫٥ ٪', 'ar-AE')).toBe(-12.5);
    expect(parseNumber('۱۲۳', 'ar-AE')).toBe(123);
    expect(parseNumber('٫', 'ar-AE')).toBeNull();
    expect(inputNumber(0.0075, 'fr-FR')).toBe('0,0075');
    expect(inputNumber(1450, 'en-GB')).toBe('1450');
  });
});

describe('sizing a KPI movement from its mechanism', () => {
  const sized = (o: Partial<Outcome>) => normaliseCase({ outcomes: [{ id: 'o1', name: 'KPI', measure: '', unit: '%', better: 'up', baseline: fig(61, 'evidence'), target: fig(65), kind: 'kpi', link: '', ...o }] }, t).outcomes[0];

  it('closes the gap to 100 for a rate that should rise: today + shortfall × share × effect', () => {
    // 39 points late, 70% of them waiting on a stock check, 80% of that wait removed: 61 + 39 × 0.56 = 82.8.
    expect(impliedTarget({ unit: '%', better: 'up', baseline: fig(61), share: fig(70), effect: fig(80) })).toBe(82.8);
    const o = sized({ share: fig(70, 'evidence'), effect: fig(80) });
    expect(o.target).toMatchObject({ value: 82.8, basis: 'assumption', source: t('case.derivedTarget') });
  });

  it('takes the share of today’s figure for anything that should fall: today × (1 − share × effect)', () => {
    expect(impliedTarget({ unit: '%', better: 'down', baseline: fig(25), share: fig(60), effect: fig(80) })).toBe(13);
    expect(impliedTarget({ unit: 'days', better: 'down', baseline: fig(10), share: fig(75), effect: fig(70) })).toBe(4.8);
    expect(impliedTarget({ unit: 'number', better: 'down', baseline: fig(400), share: fig(50), effect: fig(50) })).toBe(300);
    expect(impliedTarget({ unit: 'money', better: 'down', baseline: fig(200000), share: fig(60), effect: fig(70) })).toBe(116000);
  });

  it('leaves a count that should rise to be set, because demand decides it as much as the work', () => {
    expect(sizable({ unit: 'number', better: 'up' })).toBe(false);
    expect(impliedTarget({ unit: 'number', better: 'up', baseline: fig(120), share: fig(50), effect: fig(80) })).toBeNull();
    expect(sized({ unit: 'number', baseline: fig(120), target: fig(150), share: fig(50), effect: fig(80) }).target.value).toBe(150);
  });

  it('never overrides a target the person typed, and stands no firmer than its weakest driver', () => {
    expect(sized({ target: fig(90, 'input'), share: fig(70), effect: fig(80) }).target).toMatchObject({ value: 90, basis: 'input' });
    expect(sized({ share: fig(70, 'evidence'), effect: fig(80, 'research') }).target.basis).toBe('research');
    expect(sized({ share: fig(70, 'input'), effect: fig(80, 'input') }).target.basis).toBe('input');
    // Without both drivers the target stays as it was.
    expect(sized({ share: fig(70) }).target.value).toBe(65);
    // Out-of-range drivers are held to 0-100.
    expect(sized({ share: fig(140), effect: fig(50) }).share?.value).toBe(100);
  });

  it('writes the derivation as a sentence with editable drivers, and lists the drivers as figures', () => {
    const o = sized({ share: fig(70), effect: fig(80), why: 'Most late orders wait on a stock check; the agent checks stock at once.' });
    const line = changeLine(o, f)!;
    expect(lineText(line)).toBe('39% short of 100% × 70% caused by the problem × 80% of that removed = 21.8% better: 61% → 82.8%');
    expect(line.terms.filter((x) => x.path).map((x) => x.path)).toEqual(['outcome.o1.share', 'outcome.o1.effect']);
    const c = normaliseCase({ outcomes: [o] }, t);
    expect(figurePaths(c)).toEqual(expect.arrayContaining(['outcome.o1.share', 'outcome.o1.effect']));
    expect(figureText(c, 'outcome.o1.share', f)).toBe('70%');
    expect(o.why).toMatch(/stock check/);
    expect(changeLine(sized({}), f)).toBeNull();
  });

  it('flags outcomes whose movement has no mechanism behind it, but not one a person wrote or set', () => {
    const c = normaliseCase({ outcomes: [
      { id: 'a', name: 'Sized', measure: '', unit: '%', better: 'up', baseline: fig(61), target: fig(70), kind: 'kpi', link: '', why: 'Because.', share: fig(50), effect: fig(50) },
      { id: 'b', name: 'No why', measure: '', unit: '%', better: 'up', baseline: fig(61), target: fig(70), kind: 'kpi', link: '' },
      { id: 'c', name: 'Why, no drivers', measure: '', unit: 'days', better: 'down', baseline: fig(9), target: fig(5), kind: 'kpi', link: '', why: 'Because.' },
      { id: 'd', name: 'Count up', measure: '', unit: 'number', better: 'up', baseline: fig(9), target: fig(12), kind: 'kpi', link: '', why: 'Demand is there.' },
      { id: 'e', name: 'Typed', measure: '', unit: '%', better: 'up', baseline: fig(61), target: fig(80, 'input'), kind: 'kpi', link: '' },
      { id: 'g', name: 'Mine', measure: '', unit: '%', better: 'up', baseline: fig(61), target: fig(80), kind: 'kpi', link: '', mine: true },
    ] }, t);
    expect(cashAudit(c).unsized.map((x) => x.id)).toEqual(['b', 'c']);
  });
});

describe('the first year: building and testing months, and an app on Copilot Managed Runtime', () => {
  const months = (b: number, a: number) => recovery({ cost: { ...recovery().cost, builders: { ...recovery().cost.builders, months: fig(b) }, earlyAdopters: { ...recovery().cost.earlyAdopters, months: fig(a) } } });

  it('keeps a case from before months counting building and testing all year, exactly as before', () => {
    const r = compute(recovery());
    expect(r.months).toEqual({ builders: null, earlyAdopters: null });
    expect(r.year).toEqual({ low: r.month!.low * 12, high: r.month!.high * 12 });
    expect(r.floor).toBeCloseTo(r.credits!.low * 12);
  });

  it('counts building and testing only for their months in the first year', () => {
    const old = compute(recovery()), r = compute(months(2, 3));
    const [builders, adopters, team] = r.profiles;
    expect(r.year!.high).toBeCloseTo(team.cost!.high * 12 + builders.cost!.high * 2 + adopters.cost!.high * 3);
    expect(r.year!.high).toBeLessThan(old.year!.high);
    expect(r.ret!.net.low).toBeGreaterThan(old.ret!.net.low);
    expect(r.floor).toBeCloseTo(team.credits!.low * 12 + builders.credits!.low * 2 + adopters.credits!.low * 3);
    // The chart and the budget use the same months.
    const chart = chartData(months(2, 3), r, f);
    expect(chart.cost.find((s) => s.key === 'builders')!.value).toBeCloseTo(((builders.cost!.low + builders.cost!.high) / 2) * 2);
    expect(budgetLines(months(2, 3), r, f)[0]).toContain('for the first 3 months');
    // The year line shows the months as editable figures.
    const lines = costLines(months(2, 3), r, f);
    expect(lines[1].terms.map((x) => x.path).filter(Boolean)).toEqual(['cost.builders.months', 'cost.earlyAdopters.months']);
    expect(lineText(lines[1])).toMatch(/running a month × 12 months \+ .+ building a month × 2 months \+ .+ testing a month × 3 months = .+ in the first year$/);
  });

  it('starts a new analysis with two months of building and three of testing', () => {
    expect(defaultMonths(t)).toMatchObject({ builders: { value: 2, basis: 'assumption' }, earlyAdopters: { value: 3, basis: 'assumption' } });
    expect(figurePaths(months(2, 3))).toEqual(expect.arrayContaining(['cost.builders.months', 'cost.earlyAdopters.months']));
    expect(figurePaths(recovery())).not.toContain('cost.builders.months');
  });

  it('pays back month by month, with building and testing stopping when their months end', () => {
    const r = compute(months(1, 1));
    expect(r.ret!.payback.atHighCost).not.toBeNull();
    expect(r.ret!.payback.atHighCost!).toBeLessThanOrEqual(compute(recovery()).ret!.payback.atHighCost!);
  });

  it('adds an app’s runtime and Work IQ API calls in credits, every month, only when there is an app', () => {
    const base = recovery();
    expect(compute(base).profiles.map((p) => p.key)).toEqual(['builders', 'earlyAdopters', 'team']);
    const app = defaultApp(t, 'Recovery board app', 6);
    expect(app.rate).toMatchObject({ value: 0.1, basis: 'assumption' });
    expect(app.workiqRate.value).toBe(0.1);
    const c = normaliseCase({ ...base, cost: { ...base.cost, app: { ...app, workiqCalls: fig(100) } } }, t);
    const r = compute(c);
    const p = r.profiles.find((x) => x.key === 'app')!;
    // 6 users × (300 calls × 0.1 + 100 Work IQ calls × 0.1) = 240 credits a month = £2.40 at £0.01.
    expect(p.credits).toEqual({ low: 240, high: 240 });
    expect(p.cost!.high).toBeCloseTo(2.4);
    expect(p.size).toBeNull();
    expect(r.production!.high).toBeCloseTo(r.profiles[2].cost!.high + 2.4);
    expect(r.year!.high).toBeCloseTo(compute(base).year!.high + 2.4 * 12);
    expect(lineText(profileLine(c, p, f))).toBe('6 users × (300 API calls a month each × 0.1 credits a call + 100 Work IQ API calls a month each × 0.1 credits a call) = 240 credits a month');
    expect(figurePaths(c)).toEqual(expect.arrayContaining(['cost.app.users', 'cost.app.calls', 'cost.app.rate', 'cost.app.workiqCalls', 'cost.app.workiqRate']));
    expect(getFigure(setFigure(c, 'cost.app.users', fig(10, 'input')), 'cost.app.users')).toMatchObject({ value: 10, basis: 'input' });
    expect(budgetLines(c, r, f).some((l) => l.startsWith('Recovery board app: billed per API call'))).toBe(true);
    // Without Work IQ calls the line leaves them out.
    const plain = normaliseCase({ ...base, cost: { ...base.cost, app } }, t);
    expect(lineText(profileLine(plain, compute(plain).profiles[3], f))).toBe('6 users × 300 API calls a month each × 0.1 credits a call = 180 credits a month');
  });

  it('keeps months and the app through the schema packs use', () => {
    const c = normaliseCase({ ...months(2, 3), cost: { ...months(2, 3).cost, app: defaultApp(t, 'App', 4) } }, t);
    const parsed = CaseSchema.parse(JSON.parse(JSON.stringify(c)));
    expect(parsed.cost.builders.months?.value).toBe(2);
    expect(parsed.cost.app?.label).toBe('App');
    const withWhy = normaliseCase({ outcomes: [{ id: 'o1', name: 'K', measure: '', unit: '%', better: 'up', baseline: fig(50), target: fig(60), kind: 'kpi', link: '', why: 'W', share: fig(40), effect: fig(50) }] }, t);
    expect(CaseSchema.parse(JSON.parse(JSON.stringify(withWhy))).outcomes[0]).toMatchObject({ why: 'W', share: { value: 40 }, effect: { value: 50 } });
  });
});
