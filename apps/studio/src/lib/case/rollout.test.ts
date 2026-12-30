import { describe, expect, it } from 'vitest';
import { tFor } from '../i18n/catalogs';
import type { Case } from '../model';
import { keepInputs, normaliseCase } from './index';
import { computeRollout, defaultRollout, nextWave, rolloutFor } from './rollout';
import { CaseSchema } from './schema';

const t = tFor('en-GB');
const fig = (value: number | null) => ({ value, basis: 'assumption' as const });
const today = new Date('2026-12-10T12:00:00Z');

/** Six advisers working 1,450 orders a month, at 200–400 credits a run and 1p a credit, with £218,266 a year of benefit after the risk. */
function team(extra: Partial<Case> = {}): Case {
  return normaliseCase({
    version: 2, currency: 'GBP', riskAdjustment: fig(0),
    work: { item: 'order', items: 'orders', perMonth: fig(1450), hoursToday: fig(0.4), hoursWithAgent: fig(0.1), people: fig(6) },
    outcomes: [{ id: 'o1', name: 'Cancellations', measure: '', unit: '%', better: 'down', baseline: fig(14), target: fig(7), kind: 'value', scale: { ...fig(17400), label: 'orders a year' }, worth: { ...fig(179.2), label: 'margin' }, link: '' }],
    cost: { pricePerCredit: fig(0.01), run: { low: fig(200), high: fig(400) }, runsPerItem: fig(1), earlyAdopters: { people: fig(2), runs: fig(10) } },
    ...extra,
  }, t);
}

describe('the rollout', () => {
  it('starts from the case: a pilot of the early adopters, the rest of the team after testing, then two more teams', () => {
    const r = defaultRollout(team(), t, today);
    expect(r).toEqual({
      start: '2027-01', ramp: 3,
      waves: [{ id: 'pilot', name: 'Pilot', users: 2, start: 1 }, { id: 'wave-1', name: 'Wave 1', users: 4, start: 4 }, { id: 'wave-2', name: 'Wave 2', users: 12, start: 10 }],
    });
    expect(rolloutFor(team(), t, today).filled).toBe(true);
    expect(nextWave(r, team(), t)).toEqual({ id: 'wave-3', name: 'Wave 3', users: 6, start: 13 });
  });

  it('works out each month from what one person in the team uses and brings, each wave building over the ramp', () => {
    const c = team();
    const result = computeRollout(c, defaultRollout(c, t, today))!;
    // 1,450 runs a month for 6 people: 241.7 runs each, at 200–400 credits.
    expect(result.perUser.runs).toBeCloseTo(1450 / 6);
    expect(result.perUser.credits.low).toBeCloseTo((1450 / 6) * 200);
    expect(result.perUser.value).toBeCloseTo((7 * 174 * 179.2) / 12 / 6);
    expect(result.months.map((m) => m.users).slice(0, 4)).toEqual([2 / 3, 4 / 3, 2, 2 + 4 / 3]);
    expect(result.months[23]).toMatchObject({ month: 24, date: '2028-12', users: 18 });
    expect(result.months[23].cost!.high).toBeCloseTo(18 * (1450 / 6) * 400 * 0.01);
    expect(result.milestones.map((m) => [m.name, m.due, m.users])).toEqual([['Pilot', '2027-01-01', 2], ['Wave 1', '2027-04-01', 4], ['Wave 2', '2027-10-01', 12]]);
    expect(result.totals.users).toBe(18);
    expect(result.totals.value).toBeCloseTo(result.months.reduce((n, m) => n + m.value, 0));
  });

  it('cannot roll out a case that does not say how many people do the work', () => {
    const c = team({ work: { ...team().work, people: fig(null) } });
    expect(computeRollout(c, defaultRollout(c, t, today))).toBeNull();
  });

  it('is kept with the case, cleaned, through a new analysis, and old cases still load without one', () => {
    const c = normaliseCase({ ...team(), rollout: { start: '2027-02', ramp: 99, waves: [{ id: 'Pilot!', name: 'Pilot', users: 2.6, start: 0 }, { id: 'pilot', name: '', users: -5, start: 40 }] } }, t);
    expect(c.rollout).toEqual({ start: '2027-02', ramp: 24, waves: [{ id: 'pilot', name: 'Pilot', users: 3, start: 1 }, { id: 'pilot-2', name: 'Wave 2', users: 0, start: 24 }] });
    expect(CaseSchema.safeParse(JSON.parse(JSON.stringify(c))).success).toBe(true);
    expect(normaliseCase({ ...team(), rollout: { start: '2027-13', waves: [] } }, t).rollout).toBeUndefined();
    expect(keepInputs(team(), c).rollout).toEqual(c.rollout);
    expect(CaseSchema.safeParse(JSON.parse(JSON.stringify(team()))).success).toBe(true);
  });
});
