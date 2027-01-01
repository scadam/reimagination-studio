import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { CODES, ToolError } from './errors';
import { call, newKeys, ok, personToken, prepareEnvironment, serveJwks, waitJob } from './testing';

// A pack that cannot be built for one account must leave nothing of it behind, and must not stop the other accounts of the same job.
const gate = vi.hoisted(() => ({ failFor: new Set<string>(), injected: 0 }));
vi.mock('./packs', async (importOriginal) => {
  const real = await importOriginal<typeof import('./packs')>();
  return {
    ...real,
    makePlugin: async (...args: Parameters<typeof real.makePlugin>) => {
      const customer = (args[2] as { customerName?: string }).customerName;
      if (customer && gate.failFor.has(customer)) {
        gate.injected++;
        throw new ToolError(CODES.VALIDATION_FAILED, `The plugin for ${customer} did not pass validation: injected by the test.`);
      }
      return real.makePlugin(...args);
    },
  };
});

prepareEnvironment();
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const SCENARIO = 'click-and-collect-order-recovery';

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await (await import('./library')).ensureLibrary();
}, 600_000);
afterAll(() => vi.unstubAllGlobals());

const stats = async (t: string) => (await ok(t, 'find_scenarios', { segment: 'smec' })).scenarios[0].stats;
const run = async (t: string, accounts: Record<string, unknown>[]) => waitJob(t, (await ok(t, 'personalise_scenario', { scenario_id: SCENARIO, accounts })).job_id);

describe('personalising when a pack cannot be built', () => {
  it('leaves nothing behind for the account that failed, and still serves the others in the same job', { timeout: 300_000 }, async () => {
    const t = person('rollback-1');
    const bad = 'Bad Retail (rollback test)';
    gate.failFor.add(bad);
    const before = await stats(t);
    const done = await run(t, [{ customer_name: 'Good One Retail (rollback test)', tpid: 99300001 }, { customer_name: bad, tpid: 99300002 }, { customer_name: 'Good Two Retail (rollback test)', tpid: 99300003 }]);
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    expect(done.result.accounts.map((a: { customer_name: string }) => a.customer_name)).toEqual(['Good One Retail (rollback test)', 'Good Two Retail (rollback test)']);
    expect(done.result.failed).toEqual([{ customer_name: bad, error: expect.stringContaining('did not pass validation') }]);

    // Nothing of the failed account is left: no organisation, no process, no file, no running server.
    expect((await ok(t, 'find_customer_processes', { customer_name: 'Bad Retail' })).processes).toEqual([]);
    expect((await ok(t, 'find_customer_processes', { tpid: 99300002 })).processes).toEqual([]);
    expect((await ok(t, 'find_artifacts', { customer_name: 'Bad Retail' })).artifacts).toEqual([]);
    const hosted = (await ok(t, 'get_demo_hosting', {})).servers as { customer_name: string; status: string }[];
    expect(hosted.map((s) => s.customer_name).sort()).toEqual(['Good One Retail (rollback test)', 'Good One Retail (rollback test)', 'Good Two Retail (rollback test)', 'Good Two Retail (rollback test)']);
    const { store } = await import('../store');
    const { partitionOf } = await import('../identity/session');
    const { TENANT } = await import('./testing');
    const partition = partitionOf(`${TENANT}:rollback-1`.toLowerCase());
    const demos = await Promise.all((await store().list('demo/')).map(async (k) => JSON.parse((await store().read(k))!.bytes.toString('utf8')) as { token: string; partition: string; revoked?: boolean }));
    const live = new Set((hosted as unknown as { endpoint_url: string }[]).map((s) => s.endpoint_url.split('/').pop()));
    // The failed account's pack had its servers copied before its plugin failed; they are gone, not just stopped.
    expect(gate.injected).toBe(1);
    const mine = demos.filter((d) => d.partition === partition);
    expect(mine).toHaveLength(4);
    expect(mine.every((d) => live.has(d.token) && !d.revoked)).toBe(true);

    // Only the accounts that were served count as uses.
    const after = await stats(t);
    expect(after.times_used).toBe(before.times_used + 2);
    expect(after.accounts_reached).toBe(before.accounts_reached + 2);
  });

  it('fails the job when no account could be served, with the reason and nothing left behind', { timeout: 300_000 }, async () => {
    const t = person('rollback-2');
    const only = 'Only Retail (rollback test)';
    gate.failFor.add(only);
    const before = await stats(t);
    const done = await run(t, [{ customer_name: only, tpid: 99300004 }]);
    expect(done).toMatchObject({ status: 'failed', error: { code: 'VALIDATION_FAILED', message: expect.stringContaining('did not pass validation') } });
    expect((await ok(t, 'find_customer_processes', { tpid: 99300004 })).processes).toEqual([]);
    expect((await ok(t, 'get_demo_hosting', {})).servers).toEqual([]);
    expect(await stats(t)).toEqual(before);
    expect((await ok(t, 'list_jobs', { status: 'failed', kind: 'personalise' })).jobs).toHaveLength(1);
  });

  it('removes only the new workshop when the account\'s process already existed', { timeout: 300_000 }, async () => {
    const t = person('rollback-3');
    const name = 'Reuse Retail (rollback test)';
    const first = await run(t, [{ customer_name: name, tpid: 99300005 }]);
    expect(first.status, JSON.stringify(first.error)).toBe('succeeded');
    const kept = first.result.accounts[0];

    gate.failFor.add(name);
    const second = await run(t, [{ customer_name: name, tpid: 99300005 }]);
    expect(second.status).toBe('failed');
    const processes = (await ok(t, 'find_customer_processes', { tpid: 99300005 })).processes;
    expect(processes).toHaveLength(1);
    expect(processes[0].workshops.map((w: { workshop_id: string }) => w.workshop_id)).toEqual([kept.workshop_id]);
    // What the first run made is untouched, files and servers included.
    const artifacts = (await ok(t, 'list_artifacts', { workshop_id: kept.workshop_id })).artifacts;
    expect(artifacts.map((a: { kind: string }) => a.kind).sort()).toEqual(['cowork_plugin', 'presentation']);
    expect((await ok(t, 'get_demo_hosting', { workshop_id: kept.workshop_id })).servers.every((s: { status: string }) => s.status === 'running')).toBe(true);
    expect(((await call(t, 'get_workshop', { workshop_id: kept.workshop_id })).structuredContent as { workshop_id: string }).workshop_id).toBe(kept.workshop_id);
  });
});
