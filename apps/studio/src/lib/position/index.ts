import type { EngagementPlan } from '../pack/types';
import type { Workshop } from '../model';
import type { Persona } from './format';

export * from './format';

/*
 * The account position: where one account stands on a date (its use, its targets, its pipeline), which an organisation can feed the Studio
 * from its own systems. It is an extension point, and this Studio has nothing behind it: ACCOUNT_POSITION is false, so the connector does
 * not list set_account_position, the start card does not offer to plan an account, and nothing below is reached with a position.
 *
 * To add one, write your own versions of this file, format.ts and deck/briefing.ts, with the same exports, and set ACCOUNT_POSITION.
 */

/** Whether this Studio keeps account positions. */
export const ACCOUNT_POSITION: boolean = false;

/** A made-up position for the service owners' endpoint tester: none here. */
export const EXAMPLE_POSITION: Record<string, unknown> | undefined = undefined;

/** One account's position on a date. */
export type AccountPosition = { as_at: string; currency?: string; account: { name: string; tpid?: number; industry?: string } };
/** What a workshop keeps of each earlier position, for the trend. */
export type PositionSnapshot = { as_at: string };

/** A position the Studio refuses, with the remedy: what to do so that it is accepted. */
export class PositionError extends Error {
  constructor(message: string, readonly remedy: string) { super(message); }
}

/** The position as set_account_position received it, checked: refused, as this Studio keeps none. */
export function parsePosition(_raw: unknown): AccountPosition {
  throw new PositionError('This Studio keeps no account positions.', 'Work on a team\'s demo instead: build-demo needs no account figures.');
}

/** The few figures a workshop keeps of a position for the trend: its date. */
export const snapshotOf = (p: AccountPosition): PositionSnapshot => ({ as_at: p.as_at });

/** The ways to fund the work that the account's data points to, the first being the one to lead with. */
export const playsFor = (_p: AccountPosition): { play: 1 | 2 | 3; name: string; why: string }[] => [];

/** Who to target for the account, leaving out work already in progress in one of its workshops. */
export const briefingPersonas = (_p: AccountPosition, _workshops: Workshop[] = [], _limit = 3): Persona[] => [];

/** One sentence for the account. */
export const headline = (p: AccountPosition): string => `${p.account.name}, as at ${p.as_at}.`;

/** What set_account_position returns about the position. */
export const positionSummary = (p: AccountPosition, _personas: Persona[] = []) => ({
  account: { name: p.account.name, ...(p.account.tpid ? { tpid: p.account.tpid } : {}) }, as_at: p.as_at, headline: headline(p),
});

/** The workshop-pack decks with the account's figures filled in from its position: as they are, without one. */
export const packWithPosition = <T extends { engagement: EngagementPlan }>(pack: T, _p?: AccountPosition): T => pack;
