import type { DeckCtx, DeckKit } from './slides';

/**
 * The account briefing: the deck an account's position is drawn as. This Studio keeps no positions (lib/position), so it has no slides; an
 * organisation that keeps them writes its own version of this file, with the same exports.
 */
export const BRIEFING_PARTS = [] as const satisfies readonly string[];
/** One part (one slide) of the account briefing. */
export type BriefingPart = (typeof BRIEFING_PARTS)[number];

/** Draws one part of the account briefing. */
export async function briefingPart(_kit: DeckKit, _deck: DeckCtx, _part: BriefingPart): Promise<void> {}
