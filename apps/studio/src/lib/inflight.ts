import { shared } from './shared';

/** Requests being handled now: a stopping replica lets them finish before it exits (lib/shutdown.ts). */
const state = shared('inflight', () => ({ count: 0 }));

/** Runs a request's work, counted as in flight until it ends: a stopping replica waits for it before it exits. */
export async function counted<T>(work: () => Promise<T>): Promise<T> {
  state.count++;
  try {
    return await work();
  } finally {
    state.count--;
  }
}

/** How many requests this replica is handling. */
export const requestsInFlight = () => state.count;
