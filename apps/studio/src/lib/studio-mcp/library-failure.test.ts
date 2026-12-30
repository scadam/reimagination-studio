import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { CODES, ToolError } from './errors';
import { call, newKeys, ok, personToken, prepareEnvironment, serveJwks, waitJob } from './testing';

// The scenario library is prepared in the background. A caller who comes too early, or after a failure, is told to retry; nothing else stops working.
const gate = vi.hoisted(() => ({ mode: 'hang' as 'hang' | 'fail' | 'ok', release: undefined as undefined | (() => void), built: 0 }));
vi.mock('./packs', async (importOriginal) => {
  const real = await importOriginal<typeof import('./packs')>();
  return {
    ...real,
    makePlugin: async (...args: Parameters<typeof real.makePlugin>) => {
      if (gate.mode === 'hang') await new Promise<void>((resolve) => { gate.release = resolve; });
      if (gate.mode !== 'ok') throw new ToolError(CODES.VALIDATION_FAILED, 'The plugin did not pass validation: injected by the test.');
      gate.built++;
      return real.makePlugin(...args);
    },
  };
});

prepareEnvironment({ STUDIO_CURATORS: 'curator-f@contoso.com' });
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const errorOf = async (t: string, name: string, args: Record<string, unknown> = {}) => (await call(t, name, args)).structuredContent.error as { code: string; message: string; retry_after_seconds?: number } | undefined;

beforeAll(() => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
});
afterAll(() => vi.unstubAllGlobals());

describe('while the library is not ready', () => {
  it('tells a caller who comes too early to retry, and keeps its other tools working', { timeout: 120_000 }, async () => {
    const t = person('early');
    const started = Date.now();
    const early = await errorOf(t, 'find_scenarios');
    expect(Date.now() - started).toBeGreaterThanOrEqual(7_500);
    expect(early).toMatchObject({ code: 'NOT_READY', message: 'The scenario library is being prepared.', retry_after_seconds: 30 });
    // Nothing else waits for the library.
    expect((await call(t, 'get_studio_status')).isError).toBe(false);
    expect((await call(t, 'create_customer_process', { customer_name: 'Early Bank', process_name: 'P' })).isError).toBe(false);
    expect((await call(t, 'find_customer_processes', { customer_name: 'Early' })).isError).toBe(false);
    expect((await call(t, 'list_jobs')).isError).toBe(false);
    expect((await call(t, 'get_demo_hosting')).isError).toBe(false);
    // An outcome recorded against a scenario is told the same, in time, and does not wait for the whole build (which here never ends).
    const asked = Date.now();
    expect(await errorOf(t, 'record_outcome', { scenario_id: 'click-and-collect-order-recovery', event: 'plugin_downloaded', date: '2026-10-29' }))
      .toMatchObject({ code: 'NOT_READY', message: 'The scenario library is being prepared.', retry_after_seconds: 30 });
    expect(Date.now() - asked).toBeLessThan(20_000);
    // So is a curator's publication: its own work takes seconds, so its wait must leave room inside Cowork's 30 seconds.
    const publishing = Date.now();
    expect(await errorOf(person('curator-f'), 'publish_scenario', { workshop_id: 'w_notbuiltyet1', title: 'A pack', industry: 'Banking' }))
      .toMatchObject({ code: 'NOT_READY', message: 'The scenario library is being prepared.', retry_after_seconds: 30 });
    expect(Date.now() - publishing).toBeLessThan(12_000);
  });

  it('says why when the build failed, at once and as NOT_READY whatever went wrong inside, and leaves no half-built scenario', { timeout: 120_000 }, async () => {
    gate.mode = 'fail';
    gate.release?.();
    const t = person('after');
    let failed: Awaited<ReturnType<typeof errorOf>>;
    await vi.waitFor(async () => {
      failed = await errorOf(t, 'find_scenarios');
      expect(failed?.message).toMatch(/could not be prepared/);
    }, { timeout: 30_000, interval: 250 });
    expect(failed).toMatchObject({ code: 'NOT_READY', retry_after_seconds: 60 });
    expect(failed!.message).toContain('did not pass validation');

    const started = Date.now();
    expect(await errorOf(t, 'find_scenarios')).toMatchObject({ code: 'NOT_READY', retry_after_seconds: 60 });
    expect(Date.now() - started).toBeLessThan(2_000);

    const proc = await ok(t, 'create_customer_process', { customer_name: 'After Bank', process_name: 'P' });
    expect(proc.process_id).toBeTruthy();
    const job = await waitJob(t, (await ok(t, 'personalise_scenario', { scenario_id: 'click-and-collect-order-recovery', accounts: [{ customer_name: 'After Retail' }] })).job_id);
    expect(job).toMatchObject({ status: 'failed', error: { code: 'NOT_READY', retry_after_seconds: 60 } });
    expect((await ok(t, 'find_customer_processes', { customer_name: 'After Retail' })).processes).toEqual([]);

    const curator = person('curator-f');
    const bare = await ok(curator, 'create_workshop', { process_id: (await ok(curator, 'create_customer_process', { customer_name: 'Pub Bank', process_name: 'P' })).process_id, title: 'T' });
    expect(await errorOf(curator, 'publish_scenario', { workshop_id: bare.workshop_id, title: 'A pack', industry: 'Banking' })).toMatchObject({ code: 'NOT_READY' });

    // The half-built seed was removed with its process and its servers.
    const { readTree } = await import('../data');
    const { LIBRARY_USER } = await import('../identity/library');
    const tree = await readTree(LIBRARY_USER);
    expect(tree.workshops).toEqual([]);
    expect(tree.processes).toEqual([]);
    const { getJson } = await import('../store');
    expect(await getJson('library/scenarios.json')).toBeFalsy();
  });
});
