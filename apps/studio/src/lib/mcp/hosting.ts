import { createHash } from 'node:crypto';
import { keys, readTree } from '../data';
import { shared } from '../shared';
import { getJson, rewriteJson } from '../store';
import type { Workshop } from '../model';
import type { User } from '../identity/session';

/*
 * The demonstration host's book-keeping for one person: which demo servers they have, when each expires, whether it was stopped, and how
 * many calls it answered on each of the last days. One small record per person (`hosting.json`), so that listing a person's servers for a
 * morning brief costs one read. Calls are counted, never recorded: no argument, result or caller is kept. Counts are gathered in memory
 * and written every twenty seconds and when the replica stops.
 */
export type HostedEntry = {
  id: string; token: string; workshopId: string; name: string; createdAt: string; expiresAt: string;
  stopped?: boolean;
  /** Calls by UTC day (YYYY-MM-DD), the last eight days. */
  calls: Record<string, number>;
  lastCalledAt?: string;
};
type Hosting = { version: 1; servers: HostedEntry[]; backfilled?: boolean };

/** The id the connector shows for a demo server: stable, and it does not reveal the token that is the server's address. */
export const hostedId = (token: string) => `srv_${createHash('sha256').update(`hosted:${token}`).digest('hex').slice(0, 16)}`;
const fileOf = (partition: string) => `u/${partition}/hosting.json`;
const empty = (): Hosting => ({ version: 1, servers: [] });
const dayOf = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const KEEP_DAYS = 8;

type Source = { token: string; workshopId: string; name: string; createdAt: string; expiresAt: string; revoked?: boolean };

function upsert(hosting: Hosting, s: Source) {
  const found = hosting.servers.find((e) => e.token === s.token);
  if (found) {
    found.workshopId = s.workshopId; found.name = s.name; found.expiresAt = s.expiresAt;
    if (s.revoked !== undefined) found.stopped = s.revoked || undefined;
    return;
  }
  hosting.servers.push({ id: hostedId(s.token), token: s.token, workshopId: s.workshopId, name: s.name, createdAt: s.createdAt, expiresAt: s.expiresAt, ...(s.revoked ? { stopped: true } : {}), calls: {} });
}

/** Adds a demo server to the person's hosting record, or brings its workshop, name, expiry and stopped state up to date there. */
export async function registerHosted(partition: string, s: Source): Promise<void> {
  await rewriteJson<Hosting, void>(fileOf(partition), empty, (h) => upsert(h, s));
}

/** Passes a change of a demo server's expiry, name or stopped state to the person's hosting record. */
export async function syncHosted(partition: string, token: string, patch: { expiresAt?: string; stopped?: boolean; name?: string }): Promise<void> {
  await rewriteJson<Hosting, void>(fileOf(partition), empty, (h) => {
    const e = h.servers.find((x) => x.token === token);
    if (!e) return;
    if (patch.expiresAt) e.expiresAt = patch.expiresAt;
    if (patch.name) e.name = patch.name;
    if (patch.stopped !== undefined) e.stopped = patch.stopped || undefined;
  });
}

/** Takes a deleted demo server off the person's hosting record; nothing is written when it was not there. */
export async function forgetHosted(partition: string, token: string): Promise<void> {
  const current = await getJson<Hosting>(fileOf(partition));
  if (!current?.servers.some((e) => e.token === token)) return;
  await rewriteJson<Hosting, void>(fileOf(partition), empty, (h) => { h.servers = h.servers.filter((e) => e.token !== token); });
}

const pending = shared('hosted-calls', () => ({ calls: new Map<string, { partition: string; n: number; last: string }>(), timer: undefined as ReturnType<typeof setTimeout> | undefined, hooked: false }));

/** One request answered by a demo server. Nothing about the request is kept, only that it happened. */
export function recordCall(partition: string, token: string): void {
  const e = pending.calls.get(token) ?? { partition, n: 0, last: '' };
  e.n++;
  e.last = new Date().toISOString();
  pending.calls.set(token, e);
  if (!pending.hooked) { pending.hooked = true; process.once('SIGTERM', () => void flushCalls()); }
  if (!pending.timer) {
    pending.timer = setTimeout(() => { pending.timer = undefined; void flushCalls(); }, 20_000);
    pending.timer.unref?.();
  }
}

const trim = (e: HostedEntry) => {
  const first = dayOf(Date.now() - (KEEP_DAYS - 1) * 86_400_000);
  for (const d of Object.keys(e.calls)) if (d < first) delete e.calls[d];
};

/**
 * Writes the call counts gathered in memory to each person's hosting record, by day, keeping the last eight days. Counts that fail to
 * save go back into memory for the next try. Runs twenty seconds after the first call it has not written, and when the replica stops.
 */
export async function flushCalls(): Promise<void> {
  if (!pending.calls.size) return;
  const taken = [...pending.calls.entries()];
  pending.calls.clear();
  const today = dayOf();
  const byPartition = new Map<string, [string, { partition: string; n: number; last: string }][]>();
  for (const item of taken) byPartition.set(item[1].partition, [...(byPartition.get(item[1].partition) ?? []), item]);
  for (const [partition, items] of byPartition) {
    try {
      await rewriteJson<Hosting, void>(fileOf(partition), empty, (h) => {
        for (const [token, c] of items) {
          const e = h.servers.find((x) => x.token === token);
          if (!e) continue;
          e.calls[today] = (e.calls[today] ?? 0) + c.n;
          if (!e.lastCalledAt || c.last > e.lastCalledAt) e.lastCalledAt = c.last;
          trim(e);
        }
      });
    } catch (error) {
      console.error('[hosting] call counts not saved:', (error as Error).message);
      for (const [token, c] of items) { const again = pending.calls.get(token); if (again) again.n += c.n; else pending.calls.set(token, c); }
    }
  }
}

/** The person's demo servers as they stand now, counts from this replica's memory included. Backfilled once from the workshops. */
export async function readHosting(user: User): Promise<HostedEntry[]> {
  let h = await getJson<Hosting>(fileOf(user.partition));
  if (!h?.backfilled) h = await backfill(user);
  const live = structuredClone(h.servers);
  for (const e of live) {
    const c = pending.calls.get(e.token);
    if (c) { e.calls[dayOf()] = (e.calls[dayOf()] ?? 0) + c.n; if (!e.lastCalledAt || c.last > e.lastCalledAt) e.lastCalledAt = c.last; }
  }
  return live;
}

/** Servers made before the book-keeping existed (or by the sample, an import or a copy) are found once in the workshops. */
async function backfill(user: User): Promise<Hosting> {
  const { readDemoServer } = await import('./servers');
  const tree = await readTree(user);
  const found: Source[] = [];
  for (let i = 0; i < tree.workshops.length; i += 6) {
    await Promise.all(tree.workshops.slice(i, i + 6).map(async (ref) => {
      const w = await getJson<Workshop>(keys.workshop(user, ref.id)).catch(() => null);
      for (const s of w?.servers ?? []) {
        if (s.kind !== 'demo' || !s.token) continue;
        const demo = await readDemoServer(s.token).catch(() => null);
        if (demo) found.push({ token: s.token, workshopId: ref.id, name: demo.name, createdAt: demo.createdAt, expiresAt: demo.expiresAt, revoked: demo.revoked });
      }
    }));
  }
  return rewriteJson<Hosting, Hosting>(fileOf(user.partition), empty, (h) => {
    for (const s of found) if (!h.servers.some((e) => e.token === s.token)) upsert(h, s);
    h.backfilled = true;
    return h;
  });
}

/** How many calls a demo server answered over the last `days` days, today included. */
export const callsInLast = (e: HostedEntry, days: number, now = Date.now()) => {
  const first = dayOf(now - (days - 1) * 86_400_000);
  return Object.entries(e.calls).filter(([d]) => d >= first).reduce((n, [, c]) => n + c, 0);
};
