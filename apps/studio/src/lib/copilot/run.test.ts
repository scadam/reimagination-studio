import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.STUDIO_ANALYTICS = 'off';

/** A Copilot runtime session that says only what a test tells it to, and whose disconnect can hang like a runtime that has gone. */
const fake = vi.hoisted(() => {
  type Listener = (event: { type: string; data?: Record<string, unknown> }) => void;
  const listeners = new Set<Listener>();
  const state = { disconnectHangs: false };
  const session = {
    on: (listener: Listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    send: async () => 'message-1',
    abort: async () => undefined,
    disconnect: () => (state.disconnectHangs ? new Promise<void>(() => undefined) : Promise.resolve()),
  };
  const emit = (type: string, data?: Record<string, unknown>) => { for (const listener of [...listeners]) listener({ type, data }); };
  return { listeners, state, session, emit };
});

vi.mock('../github', () => ({ githubToken: async () => 'token' }));
vi.mock('./client', () => ({
  conventions: 'posix',
  bestEffort: () => undefined,
  listModels: async () => [{ id: 'model', name: 'Model', efforts: [], promptTokens: 1_000, outputTokens: 1_000, vision: false }],
  copilotClient: async () => ({ createSession: async () => fake.session }),
}));

import type { User } from '../identity/session';
import { RESTARTED } from '../jobs';
import { runAgent } from './run';

const jobs = (globalThis as unknown as { __studio_jobs: { draining: boolean } }).__studio_jobs;
const user = { ownerKey: 'tenant:ann', partition: 'p_ann', name: 'Ann', email: 'ann@example.com', local: false } as User;
const run = { user, model: 'model', system: 'You write.', prompt: 'Write.' };
const outcomeOf = () => runAgent(run).then((result) => `done: ${result.text}`, (error: Error) => `failed: ${error.message}`);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  fake.listeners.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  jobs.draining = false;
  fake.state.disconnectHangs = false;
});

describe('a model run when the replica is stopping', () => {
  it('ends once the runtime has been quiet for a minute, and does not wait on a runtime that has gone', async () => {
    fake.state.disconnectHangs = true;
    let outcome: string | undefined;
    void outcomeOf().then((o) => { outcome = o; });
    await vi.advanceTimersByTimeAsync(5_000);
    fake.emit('assistant.message_delta', { deltaContent: 'Half a' });
    jobs.draining = true;
    await vi.advanceTimersByTimeAsync(50_000);
    expect(outcome).toBeUndefined();
    // Quiet for over a minute, then at most ten seconds for the disconnect nobody answers.
    await vi.advanceTimersByTimeAsync(25_000);
    expect(outcome).toBe(`failed: ${RESTARTED}`);
  });

  it('carries on while the runtime is still answering', async () => {
    let outcome: string | undefined;
    void outcomeOf().then((o) => { outcome = o; });
    jobs.draining = true;
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(30_000);
      fake.emit('assistant.message_delta', { deltaContent: 'x' });
    }
    fake.emit('session.idle');
    await vi.advanceTimersByTimeAsync(0);
    expect(outcome).toBe('done: xxxxx');
  });

  it('is not ended by a quiet minute when the replica is not stopping', async () => {
    let outcome: string | undefined;
    void outcomeOf().then((o) => { outcome = o; });
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(outcome).toBeUndefined();
    fake.emit('assistant.message_delta', { deltaContent: 'Late but fine' });
    fake.emit('session.idle');
    await vi.advanceTimersByTimeAsync(0);
    expect(outcome).toBe('done: Late but fine');
  });
});

describe('a model thinking without a word', () => {
  it('is waited for up to the run\'s idle limit, and only then taken to have stalled', async () => {
    let outcome: string | undefined;
    void runAgent({ ...run, idleMs: 10 * 60_000 }).then(() => { outcome = 'done'; }, (error: Error) => { outcome = `failed: ${error.message}`; });
    await vi.advanceTimersByTimeAsync(1_000);
    // Its searches start, and then nothing comes while it reads the results.
    fake.emit('tool.execution_start', { toolName: 'web_search', toolCallId: 'c1', arguments: { query: 'supplier quotation cycle time' } });
    await vi.advanceTimersByTimeAsync(9 * 60_000);
    expect(outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(outcome).toBe('failed: The model stopped responding.');
  });
});
