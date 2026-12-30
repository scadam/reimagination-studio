import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { artifactZip, call, newKeys, ok, personToken, prepareEnvironment, serveJwks, waitJob, zipTexts } from './testing';

prepareEnvironment();
const keys = newKeys();
const seller = () => personToken(keys, 'seller-1');
const other = () => personToken(keys, 'seller-2');
const DAY = 86_400_000;

const ACCOUNTS = [
  { customer_name: 'Northwind Traders (conformance)', tpid: 99000011, msx_opportunity_number: '7-NORTHWIND1', engagement_hub_id: 'hub-nw', segment: 'smec', hook: 'Public results show Northwind is growing its store network.' },
  { customer_name: 'Tailspin Toys (conformance)', tpid: 99000012, persona_role: 'Store operations lead' },
  { customer_name: 'Wide World Importers (conformance)', tpid: 99000013 },
];

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  // The library is prepared when the server starts; a test does the same before it asks.
  await (await import('./library')).ensureLibrary();
}, 600_000);
afterAll(() => vi.unstubAllGlobals());

describe('the starting scenarios', () => {
  it('lists the Adventure Works scenarios with their four tests, statistics, reusable files and demo servers', async () => {
    const { scenarios } = await ok(seller(), 'find_scenarios', {});
    expect(scenarios.map((s: { scenario_id: string }) => s.scenario_id).sort()).toEqual(['click-and-collect-order-recovery', 'range-forum-decision-briefs']);
    const recovery = scenarios.find((s: { scenario_id: string }) => s.scenario_id === 'click-and-collect-order-recovery');
    expect(recovery).toMatchObject({ industry: 'Retail', segment: 'smec', library_version: 1 });
    expect(Object.keys(recovery.tests).sort()).toEqual(['designed_by_few_run_by_many', 'has_budget_owner', 'has_number', 'suits_cowork']);
    expect(recovery.stats).toEqual({ times_used: 0, accounts_reached: 0, plugin_downloads: 0, accounts_with_cowork_use: 0, outcomes: 0 });
    expect(recovery.artifacts.map((a: { kind: string }) => a.kind).sort()).toEqual(['cowork_plugin', 'presentation']);
    for (const a of recovery.artifacts) expect(a).toMatchObject({ audience: 'customer', build_tag: expect.stringMatching(/^RS-[A-Z2-7]{6}$/), download_url: expect.stringContaining('p=library') });
    expect(recovery.demo_servers).toHaveLength(2);
    expect(recovery.demo_servers[0].endpoint_url).toMatch(/^https:\/\/studio\.test\/mcp\//);
    const range = scenarios.find((s: { scenario_id: string }) => s.scenario_id === 'range-forum-decision-briefs');
    expect(range.demo_servers).toEqual([]);
  });

  it('filters by words, industry, persona role and segment, and leaves the statistics out when asked', async () => {
    const t = seller();
    const ids = async (args: Record<string, unknown>) => (await ok(t, 'find_scenarios', args)).scenarios.map((s: { scenario_id: string }) => s.scenario_id);
    expect(await ids({ segment: 'smec' })).toEqual(['click-and-collect-order-recovery']);
    expect((await ids({ query: 'decision brief' }))[0]).toBe('range-forum-decision-briefs');
    expect(await ids({ industry: 'retail', persona_role: 'range planner' })).toEqual(['range-forum-decision-briefs']);
    expect(await ids({ industry: 'Banking' })).toEqual([]);
    expect(await ids({ limit: 1 })).toHaveLength(1);
    expect((await ok(t, 'find_scenarios', { include_stats: false })).scenarios[0].stats).toBeUndefined();
  });

  it('hands every user the library files, and finds them by build tag', async () => {
    const { scenarios } = await ok(other(), 'find_scenarios', { segment: 'smec' });
    const plugin = scenarios[0].artifacts.find((a: { kind: string }) => a.kind === 'cowork_plugin');
    const zip = await artifactZip(other(), plugin.artifact_id);
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(['manifest.json', 'rs-build.json', 'README-INSTALL.md']));
    const found = (await ok(other(), 'find_artifacts', { build_tag: plugin.build_tag })).artifacts;
    expect(found.map((a: { artifact_id: string }) => a.artifact_id)).toEqual([plugin.artifact_id]);
    expect(found[0].links).toBeUndefined();
  });
});

describe('personalising a scenario for accounts', () => {
  let result: { accounts: any[]; failed: unknown[] };
  let before: Record<string, number>;

  it('makes a process, workshop, pre-read and plugin for every account in one job', { timeout: 300_000 }, async () => {
    const t = seller();
    before = (await ok(t, 'find_scenarios', { segment: 'smec' })).scenarios[0].stats;
    const started = await ok(t, 'personalise_scenario', { scenario_id: 'click-and-collect-order-recovery', accounts: ACCOUNTS, plugin_version: '2.1.0' });
    expect(started).toMatchObject({ kind: 'personalise', status: expect.stringMatching(/queued|running/), poll_after_seconds: 20 });
    const done = await waitJob(t, started.job_id);
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    result = done.result;
    expect(result.failed).toEqual([]);
    expect(result.accounts.map((a) => a.customer_name)).toEqual(ACCOUNTS.map((a) => a.customer_name));
    for (const a of result.accounts) {
      expect(a.artifacts.map((x: { kind: string }) => x.kind).sort()).toEqual(['cowork_plugin', 'presentation']);
      const plugin = a.artifacts.find((x: { kind: string }) => x.kind === 'cowork_plugin');
      expect(plugin.validation).toMatchObject({ passed: true, customer_safe: true });
      expect(plugin.file_name).toMatch(/-2\.1\.0 \(RS-[A-Z2-7]{6}\)\.zip$/);
    }
    const tags = result.accounts.flatMap((a) => a.artifacts.map((x: { build_tag: string }) => x.build_tag));
    expect(new Set(tags).size).toBe(6);
  });

  it('links every workshop to its account, and finds every file by tag with the account behind it', async () => {
    const t = seller();
    for (const [i, a] of result.accounts.entries()) {
      const view = await ok(t, 'get_workshop', { workshop_id: a.workshop_id, include: ['links', 'suggestions', 'artifacts'] });
      expect(view.stage).toBe('self_serve');
      expect(view.links.tpid).toBe(ACCOUNTS[i].tpid);
      expect(view.suggestions.skills.length).toBeGreaterThan(0);
      expect(view.artifacts).toHaveLength(2);
      const deckTag = a.artifacts.find((x: { kind: string }) => x.kind === 'presentation').build_tag;
      const hit = (await ok(t, 'find_artifacts', { build_tag: deckTag })).artifacts[0];
      expect(hit).toMatchObject({ tpid: ACCOUNTS[i].tpid, customer_name: ACCOUNTS[i].customer_name, kind: 'presentation' });
      expect(hit.links.tpid).toBe(ACCOUNTS[i].tpid);
    }
    const first = (await ok(t, 'find_customer_processes', { msx_opportunity_number: '7-NORTHWIND1' })).processes;
    expect(first).toHaveLength(1);
    expect(first[0].account).toMatchObject({ tpid: 99000011, engagement_hub_id: 'hub-nw', segment: 'smec' });
  });

  it('gives each account its own plugin, with its own name and its own demo servers', async () => {
    const t = seller();
    const endpoints: string[] = [];
    for (const [i, a] of result.accounts.entries()) {
      const pluginId = a.artifacts.find((x: { kind: string }) => x.kind === 'cowork_plugin').artifact_id;
      const zip = await artifactZip(t, pluginId);
      const text = await zipTexts(zip);
      const name = ACCOUNTS[i].customer_name;
      expect(text).toContain(name);
      expect(text).not.toContain('Adventure Works');
      expect(text).not.toMatch(/7-[A-Z0-9]{10}/);
      expect(text).not.toContain(String(ACCOUNTS[i].tpid));
      expect(Object.keys(zip.files).some((n) => n.startsWith('dev/'))).toBe(false);
      const build = JSON.parse(await zip.file('rs-build.json')!.async('string'));
      expect(Object.keys(build).sort()).toEqual(['build_tag', 'created_at', 'synthetic_data', 'version']);
      const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
      expect(manifest.version).toBe('2.1.0');
      const urls = (manifest.agentConnectors as { toolSource: { remoteMcpServer: { mcpServerUrl: string } } }[]).map((c) => c.toolSource.remoteMcpServer.mcpServerUrl);
      expect(urls).toHaveLength(2);
      endpoints.push(...urls);
    }
    expect(new Set(endpoints).size).toBe(6);
    const library = (await ok(t, 'find_scenarios', { segment: 'smec' })).scenarios[0].demo_servers.map((s: { endpoint_url: string }) => s.endpoint_url);
    expect(endpoints.some((e) => library.includes(e))).toBe(false);
  });

  it('shows the account\'s servers to the morning brief, with the plugin that uses them and a thirty-day life', async () => {
    const t = seller();
    const servers = (await ok(t, 'get_demo_hosting', { tpid: 99000012 })).servers;
    expect(servers).toHaveLength(2);
    const pluginTag = result.accounts[1].artifacts.find((x: { kind: string }) => x.kind === 'cowork_plugin').build_tag;
    for (const s of servers) {
      expect(s).toMatchObject({ status: 'running', tpid: 99000012, customer_name: 'Tailspin Toys (conformance)', calls_7d: 0, build_tags: [pluginTag] });
      expect(Math.abs(Date.parse(s.expires_at) - (Date.now() + 30 * DAY))).toBeLessThan(DAY);
    }
    expect((await ok(t, 'get_demo_hosting', { expiring_within_days: 7 })).servers).toEqual([]);
    expect((await ok(t, 'get_demo_hosting', { expiring_within_days: 45, tpid: 99000012 })).servers).toHaveLength(2);
    const jobs = (await ok(t, 'list_jobs', { kind: 'personalise' })).jobs;
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ kind: 'personalise', status: 'succeeded', has_result: true });
    expect(jobs[0].result).toBeUndefined();
  });

  it('counts the uses, and moves the statistics with outcomes', async () => {
    const t = seller();
    const stats = async () => (await ok(t, 'find_scenarios', { segment: 'smec' })).scenarios[0].stats;
    expect(await stats()).toMatchObject({ times_used: before.times_used + 3, accounts_reached: before.accounts_reached + 3 });
    const dl = await ok(t, 'record_outcome', { workshop_id: result.accounts[0].workshop_id, event: 'plugin_downloaded', date: '2026-10-29', kit_version: 'workshop-kit@0.2.0', note: 'The tracking tool reports the plugin was downloaded.' });
    expect(dl.scenario_stats.plugin_downloads).toBe(before.plugin_downloads + 1);
    const live = await ok(t, 'record_outcome', { workshop_id: result.accounts[1].workshop_id, event: 'usage_reported', date: '2026-10-29', metrics: { cowork_users: 12, tasks_per_month: 80 } });
    expect(live.scenario_stats.accounts_with_cowork_use).toBe(before.accounts_with_cowork_use + 1);
    await ok(t, 'record_outcome', { workshop_id: result.accounts[1].workshop_id, event: 'pilot_live', date: '2026-10-30' });
    expect((await stats()).accounts_with_cowork_use).toBe(before.accounts_with_cowork_use + 1);
    const direct = await ok(t, 'record_outcome', { scenario_id: 'click-and-collect-order-recovery', event: 'no_go', date: '2026-10-31' });
    expect(direct.scenario_stats.outcomes).toBe(before.outcomes + 4);
    // An outcome on a workshop that was not made from a scenario still records, with no scenario to count it for.
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Fabrikam', process_name: 'Board packs' });
    const ws = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'T' });
    const plain = await ok(t, 'record_outcome', { workshop_id: ws.workshop_id, event: 'workshop_held', date: '2026-10-29' });
    expect(plain.scenario_stats).toBeUndefined();
    expect(plain.outcome_id).toMatch(/^out_/);
  });

  it('reuses an account\'s process when the same scenario is made for it again, and keeps its own work separate', { timeout: 300_000 }, async () => {
    const t = seller();
    const again = await waitJob(t, (await ok(t, 'personalise_scenario', { scenario_id: 'click-and-collect-order-recovery', accounts: [ACCOUNTS[1]], outputs: ['cowork_plugin'] })).job_id);
    expect(again.status, JSON.stringify(again.error)).toBe('succeeded');
    expect(again.result.accounts[0].artifacts.map((a: { kind: string }) => a.kind)).toEqual(['cowork_plugin']);
    const processes = (await ok(t, 'find_customer_processes', { tpid: 99000012 })).processes;
    expect(processes).toHaveLength(1);
    expect(processes[0].workshops).toHaveLength(2);
    // Another person sees none of it.
    expect((await ok(other(), 'find_customer_processes', { tpid: 99000012 })).processes).toEqual([]);
    expect((await ok(other(), 'get_demo_hosting', {})).servers).toEqual([]);
    expect((await call(other(), 'get_workshop', { workshop_id: result.accounts[0].workshop_id })).structuredContent.error.code).toBe('NOT_FOUND');
  });

  it('refuses what cannot be personalised, before and during the job', async () => {
    const t = seller();
    const toolError = async (args: Record<string, unknown>) => (await call(t, 'personalise_scenario', args)).structuredContent.error?.code;
    expect(await toolError({ scenario_id: 'click-and-collect-order-recovery', accounts: Array.from({ length: 51 }, (_, i) => ({ customer_name: `Account ${i}` })) })).toBe('VALIDATION_FAILED');
    expect(await toolError({ scenario_id: 'click-and-collect-order-recovery', accounts: [] })).toBe('VALIDATION_FAILED');
    expect(await toolError({ scenario_id: 'click-and-collect-order-recovery', accounts: [{ customer_name: 'Contoso', hook: 'Ask Sam on sam.lee@contoso.example about it.' }] })).toBe('VALIDATION_FAILED');
    expect(await toolError({ scenario_id: 'click-and-collect-order-recovery', accounts: [{ customer_name: 'Contoso', persona_role: 'Analyst, call +44 20 7946 0000' }] })).toBe('VALIDATION_FAILED');
    expect(await toolError({ scenario_id: 'click-and-collect-order-recovery', accounts: [{ customer_name: 'Contoso', tpid: 0 }] })).toBe('VALIDATION_FAILED');
    const missing = await waitJob(t, (await ok(t, 'personalise_scenario', { scenario_id: 'no-such-scenario', accounts: [{ customer_name: 'Contoso' }] })).job_id);
    expect(missing).toMatchObject({ status: 'failed', error: { code: 'NOT_FOUND' } });
  });
});

describe('what the library keeps to itself', () => {
  it('never carries a person\'s account links in a library file', async () => {
    const { scenarios } = await ok(seller(), 'find_scenarios', {});
    const text = JSON.stringify(scenarios);
    for (const secret of ['99000011', '99000012', '7-NORTHWIND1', 'hub-nw', 'Northwind', 'Tailspin']) expect(text).not.toContain(secret);
    for (const s of scenarios) for (const a of s.artifacts) {
      expect(a.tpid).toBeUndefined();
      expect(a.customer_name).toBeUndefined();
    }
  });

  it('is not an account: the usage report does not count its workshops', async () => {
    const { readTree } = await import('../data');
    const { readPortfolio } = await import('../insights/portfolio');
    const { LIBRARY_USER } = await import('../identity/library');
    expect((await readTree(LIBRARY_USER)).workshops.length).toBeGreaterThanOrEqual(2);
    const portfolio = await readPortfolio();
    expect(portfolio.facts.length).toBeGreaterThan(0);
    expect(portfolio.facts.some((f) => f.owner === LIBRARY_USER.partition)).toBe(false);
  });
});
