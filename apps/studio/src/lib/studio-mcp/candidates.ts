import { putJson, getJson } from '../store';
import type { User } from '../identity/session';

/**
 * Where the library can find a colleague's workshop when a curator publishes it. A workshop is listed when an organisation pack is made for it,
 * and only by its id, so a curator reaches a workshop only to publish a pack that exists: no listing of anyone's work is possible.
 */
export type Candidate = { partition: string; workshop_id: string; at: string };
const key = (workshopId: string) => `library/candidates/${workshopId}.json`;

/** Lists a workshop for the library, by its ID, when an organisation pack is made for it; a failure to list it is only logged. */
export async function registerCandidate(user: Pick<User, 'partition'>, workshopId: string): Promise<void> {
  await putJson(key(workshopId), { partition: user.partition, workshop_id: workshopId, at: new Date().toISOString() } satisfies Candidate).catch((error) => console.warn('[library] candidate not recorded:', (error as Error).message));
}

/** Whose space holds a workshop listed for the library, found only by the workshop's ID; null when it is not listed. */
export const findCandidate = (workshopId: string) => getJson<Candidate>(key(workshopId));
