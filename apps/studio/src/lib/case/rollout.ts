import type { T } from '../i18n/translate';
import type { Case, Rollout, RolloutWave } from '../model';
import { monthPlus } from '../position/format';
import { compute, MAX_WAVES, type Range, RAMP_MONTHS, ROLLOUT_MONTHS, TEST_MONTHS } from './index';

/*
 * The rollout: the finished skill going from the case's team to a pool of people in waves over 24 months, each person running it and
 * bringing value as a person in the team does. The months, the totals and a milestone for each wave come from the case's own figures;
 * nothing here calls a model, and it runs in the browser as well as on the server.
 */

/** One month of a rollout: its number (1 to 24) and yyyy-mm, the people using the skill, and their runs, credits, cost and value. */
export type RolloutMonth = { month: number; date: string; users: number; runs: number; credits: Range; cost: Range | null; value: number };
/** A wave's milestone: due on the first day of its start month, with what the wave adds a month once it is at full use. */
export type RolloutMilestone = { id: string; name: string; due: string; month: number; users: number; runs: number; credits: Range; cost: Range | null; value: number };
/** A rollout worked out: what one person uses and brings a month, each month, a milestone for each wave, and the totals over 24 months. */
export type RolloutResult = {
  perUser: { runs: number; credits: Range; cost: Range | null; value: number };
  months: RolloutMonth[];
  milestones: RolloutMilestone[];
  /** The people once every wave is at full use; the runs, credits, cost and value over the 24 months. */
  totals: { users: number; runs: number; credits: Range; cost: Range | null; value: number };
};

const nextMonth = (today: Date) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);

/**
 * The rollout a case starts with, so that a person only changes the numbers: from next month, a pilot with the early adopters, wave 1
 * with the rest of the team once testing is done, and wave 2 six months later with twice the team (two more teams like it). A wave with
 * nobody in it is left out.
 */
export function defaultRollout(c: Case, t?: T, today = new Date()): Rollout {
  const team = Math.max(0, Math.round(c.work.people.value ?? 0));
  const adopters = Math.max(1, Math.round(c.cost.earlyAdopters.people.value ?? 3));
  const pilot = team ? Math.min(adopters, team) : adopters;
  const live = Math.min(ROLLOUT_MONTHS, Math.max(2, Math.round(c.cost.earlyAdopters.months?.value ?? TEST_MONTHS) + 1));
  const waves: RolloutWave[] = [
    { id: 'pilot', name: t ? t('case.rollout.pilot') : 'Pilot', users: pilot, start: 1 },
    { id: 'wave-1', name: t ? t('case.rollout.wave', { n: 1 }) : 'Wave 1', users: team - pilot, start: live },
    { id: 'wave-2', name: t ? t('case.rollout.wave', { n: 2 }) : 'Wave 2', users: team * 2, start: Math.min(ROLLOUT_MONTHS, live + 6) },
  ];
  const ramp = Math.min(ROLLOUT_MONTHS, Math.max(0, Math.round(c.rampMonths.value ?? RAMP_MONTHS)));
  return { start: nextMonth(today), ramp, waves: waves.filter((w) => w.users > 0) };
}

/** The case's rollout, or the one it starts with; `filled` when it is the Studio's, not yet confirmed or changed by a person. */
export function rolloutFor(c: Case, t?: T, today?: Date): { rollout: Rollout; filled: boolean } {
  return c.rollout ? { rollout: c.rollout, filled: false } : { rollout: defaultRollout(c, t, today), filled: true };
}

/** A wave for a person to add: a free ID, the next number, the team's size, three months after the last wave; null at eight waves. */
export function nextWave(r: Rollout, c: Case, t?: T): RolloutWave | null {
  if (r.waves.length >= MAX_WAVES) return null;
  const n = r.waves.filter((w) => w.id !== 'pilot').length + 1;
  let k = n;
  while (r.waves.some((w) => w.id === `wave-${k}`)) k++;
  const last = Math.max(0, ...r.waves.map((w) => w.start));
  return {
    id: `wave-${k}`, name: t ? t('case.rollout.wave', { n }) : `Wave ${n}`,
    users: Math.max(1, Math.round(c.work.people.value ?? 10)), start: Math.min(ROLLOUT_MONTHS, last + 3),
  };
}

/**
 * Works out a rollout from the case's own figures. One person uses what a person in the team does (the team's runs and credits a month,
 * and any app's credits), at the case's price, and brings a twelfth of the yearly benefit (after the risk adjustment) shared by the team.
 * Each wave builds evenly to full use over the ramp. Null when the case cannot say what one person uses (no people or no volume).
 */
export function computeRollout(c: Case, rollout: Rollout): RolloutResult | null {
  const r = compute(c);
  const team = r.profiles.find((p) => p.key === 'team');
  if (!team?.people || team.people <= 0 || team.runsEach === null || !team.perPerson) return null;
  const app = r.profiles.find((p) => p.key === 'app')?.perPerson?.low ?? 0;
  const price = c.cost.pricePerCredit.value;
  const credits = { low: team.perPerson.low + app, high: team.perPerson.high + app };
  const perUser = {
    runs: team.runsEach, credits,
    cost: price === null ? null : { low: credits.low * price, high: credits.high * price },
    value: r.money > 0 ? r.money / 12 / team.people : 0,
  };
  const times = (k: number) => ({
    runs: k * perUser.runs, credits: { low: k * credits.low, high: k * credits.high },
    cost: perUser.cost && { low: k * perUser.cost.low, high: k * perUser.cost.high }, value: k * perUser.value,
  });
  const built = (month: number, w: RolloutWave) => (month < w.start ? 0 : rollout.ramp <= 0 ? 1 : Math.min(1, (month - w.start + 1) / rollout.ramp));
  const months: RolloutMonth[] = Array.from({ length: ROLLOUT_MONTHS }, (_, i) => {
    const users = rollout.waves.reduce((n, w) => n + w.users * built(i + 1, w), 0);
    return { month: i + 1, date: monthPlus(rollout.start, i), users, ...times(users) };
  });
  const milestones: RolloutMilestone[] = [...rollout.waves].sort((a, b) => a.start - b.start)
    .map((w) => ({ id: w.id, name: w.name, due: `${monthPlus(rollout.start, w.start - 1)}-01`, month: w.start, users: w.users, ...times(w.users) }));
  const sum = (pick: (m: RolloutMonth) => number) => months.reduce((n, m) => n + pick(m), 0);
  return {
    perUser, months, milestones,
    totals: {
      users: rollout.waves.reduce((n, w) => n + w.users, 0), runs: sum((m) => m.runs),
      credits: { low: sum((m) => m.credits.low), high: sum((m) => m.credits.high) },
      cost: perUser.cost && { low: sum((m) => m.cost?.low ?? 0), high: sum((m) => m.cost?.high ?? 0) },
      value: sum((m) => m.value),
    },
  };
}

export { againstTarget, type TargetFit } from '../position/format';
