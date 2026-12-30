import { shared } from '../shared';
import { getJson, putJson, store } from '../store';
import type { User } from './session';

/**
 * Who each workspace belongs to, for the service owners: the home screen's workspace switch and the connector's `as_user` find a
 * colleague here. A record is written when a person visits (at most every half hour) and holds what their sign-in says: name, email,
 * sign-in name and when they were last seen. Nothing about their work.
 */
export type Person = { partition: string; name: string; email: string; upn?: string; lastSeen?: string };

const DIR = 'people/';
const keyOf = (partition: string) => `${DIR}${partition}.json`;
/** A person's storage partition: the hash the sign-in gives (lib/identity/session.ts). */
export const PARTITION = /^[0-9a-f]{32}$/;

/**
 * Writes the person's record: name, email, sign-in name and when they were last seen. Nothing is written while a service owner works in
 * a colleague's workspace, nor for an Autopilot (it is not a person), and a failure is only logged.
 */
export async function notePerson(user: User): Promise<void> {
  if (user.actor || user.agent || !PARTITION.test(user.partition)) return;
  try {
    await putJson(keyOf(user.partition), {
      partition: user.partition, name: user.name, email: user.email, ...(user.upn ? { upn: user.upn } : {}), lastSeen: new Date().toISOString(),
    } satisfies Person);
  } catch (error) {
    console.warn('[people] a visit could not be noted:', (error as Error).message);
  }
}

const seen = shared('people-seen', () => new Map<string, number>());
/** Notes a person at most every half hour: the Cowork connector calls this for each tool call, so people who work only in Cowork are known too. */
export function noteVisit(user: User): void {
  if (user.actor || user.agent) return;
  const last = seen.get(user.partition) ?? 0;
  if (Date.now() - last < 30 * 60_000) return;
  seen.set(user.partition, Date.now());
  void notePerson(user);
}

/** One person's record by their partition; null when there is none or the partition is not a valid one. */
export async function readPerson(partition: string): Promise<Person | null> {
  if (!PARTITION.test(partition)) return null;
  const record = await getJson<Person>(keyOf(partition)).catch(() => null);
  return record && record.partition === partition ? record : null;
}

/** Every person's record, read forty at a time; one that cannot be read is left out. */
export async function readPeople(): Promise<Person[]> {
  const keys = (await store().list(DIR)).filter((k) => k.endsWith('.json'));
  const out: Person[] = [];
  for (let i = 0; i < keys.length; i += 40) {
    const chunk = await Promise.all(keys.slice(i, i + 40).map((k) => getJson<Person>(k).catch(() => null)));
    for (const p of chunk) if (p && PARTITION.test(p.partition)) out.push(p);
  }
  return out;
}
