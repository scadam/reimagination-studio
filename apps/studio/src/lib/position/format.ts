import type { RolloutResult } from '../case/rollout';
import type { ExistingRecord } from '../pipeline/types';
import type { AccountPosition } from './index';

/*
 * What the journey, the pipeline and the decks share: figures as people say them, and the moments of an organisation's journey. The deck is
 * drawn in the browser too (deck/slides.ts), so this file imports types only. The last part is what an account's position would add to
 * them (see index.ts): this Studio has none.
 */

// ---------------------------------------------------------------------------------------------------------------
// Money and people, in US dollars as Copilot Credits are priced

/** $1.39M, $867K, $8.2K, $28.64, $90. */
export function usd(v: number | undefined, currency = 'USD'): string {
  if (v === undefined || !Number.isFinite(v)) return '—';
  const sign = v < 0 ? '−' : '', a = Math.abs(v), sym = currency === 'USD' ? '$' : `${currency} `;
  if (a >= 1e9) return `${sign}${sym}${(a / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `${sign}${sym}${(a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${sign}${sym}${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return `${sign}${sym}${Number.isInteger(a) ? a : a.toFixed(2)}`;
}
/** The first letter in lower case, unless the word is an acronym: "Drive usage" becomes "drive usage", "FP&A analyst" stays. */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** A month (yyyy-mm) `n` months later, or earlier when `n` is negative. */
export function monthPlus(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

// ---------------------------------------------------------------------------------------------------------------
// Who to target

/** A persona to target: its scenario, work, function and KPI, how many accounts it was seen in, its team size and why. */
export type Persona = {
  scenario_id: string; persona: string; work: string; function: string; kpi: string; seen: number; team: number;
  skill?: { name: string; title: string }; why: string;
  /** found: named in the account's own material (source says where); library: the scenario library's fit. */
  basis?: 'found' | 'library'; source?: string;
};

// ---------------------------------------------------------------------------------------------------------------
// The journey's moments

/**
 * The account can be planned once (plan); each team's work then has four moments (contract 2.14.0): the first version (demo: the plugin,
 * or a demo with its deck), then more evidence three times, each refining the case and the skills: what Workshop 1 heard, the real examples Workshop 2 brought (after which the organisation
 * tests the plugin on their own), and what the pilot found.
 */
export const STAGES = ['plan', 'demo', 'workshop_1', 'workshop_2', 'pilot'] as const;
/** One of the journey's moments, as the connector names it. */
export type Stage = (typeof STAGES)[number];
/** The moments of one team's work, in order. */
export const WORK_STAGES = ['demo', 'workshop_1', 'workshop_2', 'pilot'] as const satisfies readonly Stage[];
/** Each moment's name, as the journey shows it. */
export const STAGE_NAMES: Record<Stage, string> = {
  plan: 'Plan the account', demo: 'Build the first version', workshop_1: 'Workshop 1: add the evidence', workshop_2: 'Workshop 2: add real examples',
  pilot: 'Pilot: add the findings',
};
/** The plugin skill that takes each moment: the first version turns the team's material into a plugin; every later moment adds evidence. */
export const STAGE_SKILL: Record<Stage, string> = {
  plan: 'reimagination-studio-plan-account', demo: 'reimagination-studio-reimagine', workshop_1: 'reimagination-studio-log-work',
  workshop_2: 'reimagination-studio-log-work', pilot: 'reimagination-studio-log-work',
};

// ---------------------------------------------------------------------------------------------------------------
// What an account's position adds to a rollout and to the pipeline: nothing here

/** USD a credit at the account's own rate: the list price, one cent. */
export const ratePerCredit = (_p: AccountPosition) => 0.01;

/** How a rollout's milestones stand against the account's target, at the account's own rate a credit, in USD. */
export type TargetFit = {
  year?: string; target?: number;
  /** What still needs new pipeline this year. */
  gap?: number;
  /** USD a month once every wave is at full use, at the low end. */
  monthly: number;
  /** USD in the year's months still to come, at the low end, and the share of the gap that covers. */
  inYear: number;
  share?: number;
};
/** The milestones against the account's target: undefined, because this Studio knows no targets. */
export const againstTarget = (_result: RolloutResult, _p: AccountPosition): TargetFit | undefined => undefined;

/** What the pipeline's totals say of the account's target. */
export type TargetTotals = { fiscal_year?: string; target?: number; gap?: number; in_year?: number; share_of_gap?: number };
export const targetTotals = (_fit: TargetFit): TargetTotals => ({});

/** The CRM records an account's position lists, for when the CRM itself was not read: none. */
export const positionRecords = (_p?: AccountPosition): ExistingRecord[] => [];
