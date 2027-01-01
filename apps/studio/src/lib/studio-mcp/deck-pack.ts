import { tFor } from '../i18n/catalogs';
import type { Locale } from '../i18n/locales';
import type { User } from '../identity/session';
import type { Workshop } from '../model';
import { packData, type PackData } from '../pack';
import { packWithPosition, type AccountPosition } from '../position';
import { customerPosition } from '../position/load';
import { latestUsage } from './outcomes';

/**
 * The workshop pack's data for a deck drawn on the Studio: the one deck (executive, since contract 2.14.0) and the workshop-pack styles draw
 * from it, with the pilot's use as last reported. It starts from the account's own figures when the organisation's position is known (the
 * account team's entries win); a caller that has read the position already passes it.
 */
export async function deckPack(user: User, w: Workshop, locale: Locale, position?: AccountPosition | null): Promise<PackData> {
  const known = position === undefined ? (await customerPosition(user, w.id)).position : position ?? undefined;
  return packWithPosition(packData(w, tFor(locale), locale, await latestUsage(user, w.id)), known);
}
