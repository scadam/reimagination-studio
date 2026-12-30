import { getJson } from '../store';
import type { StoredCommentary } from './patterns';

/**
 * Copilot's commentary for scaling, as a service owner last wrote it on the Patterns tab, which is retired: what recurs and is worth
 * packaging is now promoted from the Scenario library tab. A commentary already stored in `analytics/commentary.json` is still read, so
 * that the connector's get_patterns shows it as before, with the numbers beside each pattern worked out again (patterns.ts).
 */
const KEY = 'analytics/commentary.json';

/** The last commentary written, as stored; null when there is none or it cannot be read. */
export const readCommentary = (): Promise<StoredCommentary | null> => getJson<StoredCommentary>(KEY).catch(() => null);
