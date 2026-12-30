import { createHash } from 'node:crypto';
import { shared } from '../shared';
import { deletePrefix, getJson, putJson, store } from '../store';

/*
 * Idempotency on client_request_id: repeating a call with the same value (per person and tool) within 24 hours returns the first answer
 * instead of doing the work again. Answers are kept in the person's space in day folders, so that old ones are removed by folder.
 */
const DAY = 86_400_000;
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const keyOf = (partition: string, on: string, tool: string, requestId: string) => `u/${partition}/mcp/idem/${on}/${createHash('sha256').update(`${tool}:${requestId}`).digest('hex').slice(0, 40)}.json`;
const inflight = shared('mcp-idempotency', () => new Map<string, Promise<unknown>>());
const swept = shared('mcp-idempotency-swept', () => new Map<string, number>());

/**
 * Runs a tool call once for each person, tool and client_request_id: a repeat within 24 hours gets the first answer, and one made while
 * the first still runs on this replica waits for it. Without an ID the call simply runs. Only answers `keep` accepts are stored, and a
 * failure to store one is only logged.
 */
export async function once<T>(partition: string, tool: string, requestId: string | undefined, run: () => Promise<T>, keep: (out: T) => boolean = () => true): Promise<T> {
  if (!requestId) return run();
  const flight = `${partition}:${tool}:${requestId}`;
  const running = inflight.get(flight) as Promise<T> | undefined;
  if (running) return running;
  const work = (async () => {
    const now = Date.now();
    for (const on of [day(now), day(now - DAY)]) {
      const hit = await getJson<{ at: number; out: T }>(keyOf(partition, on, tool, requestId));
      if (hit && now - hit.at < DAY) return hit.out;
    }
    const out = await run();
    if (!keep(out)) return out;
    // The work is done: a record that cannot be written must not turn it into a failure, or a retry would do the work a second time.
    await putJson(keyOf(partition, day(now), tool, requestId), { at: now, out }).catch((error) => console.error('[mcp] idempotency record not saved:', (error as Error).message));
    void sweep(partition);
    return out;
  })().finally(() => inflight.delete(flight));
  inflight.set(flight, work);
  return work;
}

/** Answers older than two day folders are removed, at most once an hour for a person. */
async function sweep(partition: string): Promise<void> {
  if (Date.now() - (swept.get(partition) ?? 0) < 3_600_000) return;
  swept.set(partition, Date.now());
  const keep = new Set([day(Date.now()), day(Date.now() - DAY)]);
  for (const folder of await store().children(`u/${partition}/mcp/idem/`).catch(() => [] as string[])) {
    if (!keep.has(folder)) await deletePrefix(`u/${partition}/mcp/idem/${folder}/`).catch(() => undefined);
  }
}
