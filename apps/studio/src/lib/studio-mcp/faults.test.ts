import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { b64, buildPack, call, job, newKeys, ok, personToken, prepareEnvironment, serveJwks, userOf, type Pack } from './testing';

// Storage and the file builder fail on cue: what the connector leaves behind, and what it tells the caller.
const fault = vi.hoisted(() => ({ catalogue: false, attach: false, idempotency: false, plugin: undefined as string | undefined }));

vi.mock('../store', async (importOriginal) => {
  const real = await importOriginal<typeof import('../store')>();
  return {
    ...real,
    rewriteJson: ((key: string, ...rest: unknown[]) => {
      if (fault.catalogue && key === 'library/scenarios.json') return Promise.reject(new Error('injected: the catalogue could not be written'));
      return (real.rewriteJson as (...args: unknown[]) => Promise<unknown>)(key, ...rest);
    }) as typeof real.rewriteJson,
    putJson: (async (key: string, value: unknown) => {
      if (fault.idempotency && key.includes('/mcp/idem/')) throw new Error('injected: the answer record could not be written');
      return real.putJson(key, value);
    }) as typeof real.putJson,
  };
});

// The first change to a library workshop after the cue is the one that attaches a copied pack to it.
vi.mock('../data', async (importOriginal) => {
  const real = await importOriginal<typeof import('../data')>();
  return {
    ...real,
    updateWorkshop: ((user: { partition: string }, ...rest: unknown[]) => {
      if (fault.attach && user.partition === 'library') {
        fault.attach = false;
        return Promise.reject(new Error('injected: the workshop could not be saved'));
      }
      return (real.updateWorkshop as (...args: unknown[]) => Promise<unknown>)(user, ...rest);
    }) as typeof real.updateWorkshop,
  };
});

vi.mock('./packs', async (importOriginal) => {
  const real = await importOriginal<typeof import('./packs')>();
  return {
    ...real,
    makePlugin: async (...args: Parameters<typeof real.makePlugin>) => {
      if (fault.plugin) throw new Error(fault.plugin);
      return real.makePlugin(...args);
    },
  };
});

prepareEnvironment({ STUDIO_CURATORS: 'curator-z@contoso.com' });
const keys = newKeys();
const seller = () => personToken(keys, 'fault-seller');
const curator = () => personToken(keys, 'curator-z');

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await (await import('./library')).ensureLibrary();
}, 600_000);
afterAll(() => vi.unstubAllGlobals());

describe('a publication that fails part way', () => {
  let pack: Pack;
  beforeAll(async () => { pack = await buildPack(seller(), { customer: 'Plover Meridian Bank (fault test)', tpid: 99500001, opportunity: '7-FAULTS0001' }); }, 300_000);
  const publish = () => ({ workshop_id: pack.workshopId, title: 'Supplier enhanced due diligence pack', industry: 'Banking', persona_role: 'Third-party risk analyst', segment: 'enterprise', summary: 'A due diligence pack that a reviewer signs off.' });

  /** Everything the library holds that a failed publication could leave a trace in. */
  async function library() {
    const [{ readTree }, { LIBRARY_USER }, { store, getJson }] = await Promise.all([import('../data'), import('../identity/library'), import('../store')]);
    const tree = await readTree(LIBRARY_USER);
    return { processes: tree.processes.map((p) => p.id), workshops: tree.workshops.map((w) => w.id), demoServers: (await store().list('demo/')).sort(), catalogue: await getJson('library/scenarios.json') };
  }
  const notes = async () => {
    const { getWorkshop } = await import('../data');
    return (await getWorkshop(await userOf('fault-seller'), pack.workshopId)).curatorAccess ?? [];
  };

  it('leaves no demo server behind when the copy fails after the servers were made', async () => {
    const before = await library();
    fault.attach = true;
    const failed = await call(curator(), 'publish_scenario', publish());
    expect(fault.attach, 'the injected failure was not reached').toBe(false);
    expect(failed.isError).toBe(true);
    expect(JSON.stringify(failed.structuredContent)).not.toContain('injected');
    expect(await library()).toEqual(before);
    // The owner's workshop says it was opened for the attempt, though nothing was published.
    expect(await notes()).toHaveLength(1);
  });

  it('leaves the library as it was when the catalogue cannot be written, and a retry then publishes the first version', async () => {
    const before = await library();
    fault.catalogue = true;
    const failed = await call(curator(), 'publish_scenario', publish());
    fault.catalogue = false;
    expect(failed.isError).toBe(true);
    expect(await library()).toEqual(before);
    expect(await notes()).toHaveLength(2);

    const published = await ok(curator(), 'publish_scenario', publish());
    expect(published).toMatchObject({ library_version: 1, scenario_id: expect.stringMatching(/^scn_[0-9a-f]{12}$/) });
    const after = await notes();
    expect(after).toHaveLength(3);
    expect(after.at(-1)).toMatchObject({ scenario_id: published.scenario_id });
    expect((await ok(seller(), 'find_scenarios', { industry: 'Banking' })).scenarios.map((s: { scenario_id: string }) => s.scenario_id)).toContain(published.scenario_id);
  });

  describe('an export that fails', () => {
    it('reports a fault as a failed job without the detail of where, and a mistake of the caller as what to put right', { timeout: 300_000 }, async () => {
      fault.plugin = 'ENOENT: no such file or directory, open C:\\secret\\place\\plugin.json';
      const fault1 = await job(seller(), 'export_cowork_plugin', { workshop_id: pack.workshopId, audience: 'customer' });
      fault.plugin = undefined;
      expect(fault1).toMatchObject({ status: 'failed', error: { code: 'JOB_FAILED', remediation: expect.any(String) } });
      expect(JSON.stringify(fault1.error)).not.toMatch(/secret|ENOENT|plugin\.json/);

      // A task finder named in a way the plugin format does not allow is the caller's to put right.
      const finder = '---\nname: bad--name\ndescription: Finds the tasks that suit Cowork.\n---\n\n# Task finder\n\nAsk about the work.\n';
      const mistake = await job(seller(), 'export_cowork_plugin', { workshop_id: pack.workshopId, audience: 'customer', task_finder_file: b64(finder) });
      expect(mistake).toMatchObject({ status: 'failed', error: { code: 'VALIDATION_FAILED', message: expect.stringMatching(/bad--name/) } });
    });
  });
});

describe('repeating a request when its answer cannot be kept', () => {
  it('still answers, and keeps the answer when it can', async () => {
    const { once } = await import('./idempotency');
    let runs = 0;
    const work = async () => ({ made: ++runs });
    fault.idempotency = true;
    try {
      expect(await once('fault-partition', 'create_customer_process', 'req-lost', work)).toEqual({ made: 1 });
    } finally {
      fault.idempotency = false;
    }
    expect(await once('fault-partition', 'create_customer_process', 'req-kept', work)).toEqual({ made: 2 });
    expect(await once('fault-partition', 'create_customer_process', 'req-kept', work)).toEqual({ made: 2 });
    expect(runs).toBe(2);
  });
});
