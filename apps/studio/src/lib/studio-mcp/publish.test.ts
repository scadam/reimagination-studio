import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { artifactZip, buildPack, call, editFirstSkill, newKeys, ok, personToken, prepareEnvironment, serveJwks, waitJob, zipTexts, type Pack } from './testing';

prepareEnvironment({ STUDIO_CURATORS: 'curator-1@contoso.com' });
const keys = newKeys();
const curator = () => personToken(keys, 'curator-1');
const seller = () => personToken(keys, 'seller-3');
const code = async (token: string, name: string, args: Record<string, unknown>) => (await call(token, name, args)).structuredContent.error?.code as string | undefined;

const TITLE = 'Supplier enhanced due diligence pack';
const publish = (workshop_id: string, extra: Record<string, unknown> = {}) => ({
  workshop_id, title: TITLE, industry: 'Banking', persona_role: 'Third-party risk analyst', segment: 'enterprise', summary: 'A due diligence pack that a reviewer signs off, built from several sources.', ...extra,
});

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await (await import('./library')).ensureLibrary();
}, 600_000);
afterAll(() => vi.unstubAllGlobals());

async function libraryEntry(token: string, scenarioId: string) {
  return (await ok(token, 'find_scenarios', { industry: 'Banking' })).scenarios.find((s: { scenario_id: string }) => s.scenario_id === scenarioId);
}

describe('who may publish, and what must be ready', () => {
  let mine: Pack;
  beforeAll(async () => { mine = await buildPack(curator(), { customer: 'Contoso Meridian Bank (publish test)', tpid: 99100001, opportunity: '7-PUBTEST001' }); }, 300_000);

  it('knows the curators by their verified email, and nobody else', async () => {
    expect((await ok(curator(), 'get_studio_status')).roles).toContain('curator');
    expect((await ok(seller(), 'get_studio_status')).roles).not.toContain('curator');
    expect(await code(seller(), 'publish_scenario', publish(mine.workshopId))).toBe('FORBIDDEN');
    // A look-alike address does not count.
    expect((await ok(personToken(keys, 'curator-10'), 'get_studio_status')).roles).not.toContain('curator');
  });

  it('refuses text that names the organisation or carries contact details', async () => {
    const t = curator();
    expect(await code(t, 'publish_scenario', publish(mine.workshopId, { title: 'Contoso Meridian Bank supplier pack' }))).toBe('VALIDATION_FAILED');
    expect(await code(t, 'publish_scenario', publish(mine.workshopId, { summary: 'Built for Contoso Meridian Bank.' }))).toBe('VALIDATION_FAILED');
    expect(await code(t, 'publish_scenario', publish(mine.workshopId, { persona_role: 'Analyst at contoso meridian bank' }))).toBe('VALIDATION_FAILED');
    expect(await code(t, 'publish_scenario', publish(mine.workshopId, { summary: 'Ask jo.smith@contoso.example for the files.' }))).toBe('VALIDATION_FAILED');
    expect(await code(t, 'publish_scenario', publish(mine.workshopId, { summary: 'Call +44 20 7946 0000.' }))).toBe('VALIDATION_FAILED');
    expect((await ok(curator(), 'find_scenarios', { industry: 'Banking' })).scenarios).toEqual([]);
  });

  it('wants a pre-read and a plugin for the organisation\'s tenant that passed validation', async () => {
    const t = curator();
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Fabrikam', process_name: 'Board packs' });
    const bare = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Board packs' });
    const e = (await call(t, 'publish_scenario', publish(bare.workshop_id))).structuredContent.error;
    expect(e.code).toBe('NOT_READY');
    expect(e.message).toMatch(/pre-read deck and a plugin for the organisation's tenant/);
    expect(await code(t, 'publish_scenario', publish('w_doesnotexist'))).toBe('NOT_FOUND');
  });

  it('refuses a pack whose only plugin to share failed validation', async () => {
    const t = curator();
    const unsafe = await buildPack(t, {
      customer: 'Alpine Bank (publish test)', tpid: 99100003, opportunity: '7-PUBTEST003',
      between: (id) => editFirstSkill('curator-1', id, (files) => files.map((f) => (f.path.endsWith('SKILL.md') ? { ...f, body: `${f.body}\nAsk jo.smith@alpine.example about the thresholds.\n` } : f))),
    });
    expect(unsafe.plugin.validation).toMatchObject({ passed: false, customer_safe: false });
    const e = (await call(t, 'publish_scenario', publish(unsafe.workshopId, { title: 'Alpine screening pack' }))).structuredContent.error;
    expect(e.code).toBe('NOT_READY');
  });

  it('refuses a skill that carries a logo or a template, which could identify the organisation', async () => {
    const t = curator();
    const branded = await buildPack(t, { customer: 'Birch Bank (publish test)', tpid: 99100004, opportunity: '7-PUBTEST004' });
    await editFirstSkill('curator-1', branded.workshopId, (files) => [...files, { path: 'assets/logo.png', body: 'data:image/png;base64,iVBORw0KGgo=' }]);
    const e = (await call(t, 'publish_scenario', publish(branded.workshopId, { title: 'Birch screening pack' }))).structuredContent.error;
    expect(e).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(e.message).toMatch(/logo or a template/);
  });

  it('leaves nothing behind when the copy still carries contact details, so a retry starts clean', async () => {
    const t = curator();
    const risky = await buildPack(t, { customer: 'Cedar Bank (publish test)', tpid: 99100005, opportunity: '7-PUBTEST005' });
    // Added after the plugin for the organisation's tenant passed: the library copy is built again from the skills as they are now, and checked.
    await editFirstSkill('curator-1', risky.workshopId, (files) => files.map((f) => (f.path.endsWith('SKILL.md') ? { ...f, body: `${f.body}\nRing 020 7946 0958 for the thresholds.\n` } : f)));
    const { readTree } = await import('../data');
    const { LIBRARY_USER } = await import('../identity/library');
    const shape = async () => { const tree = await readTree(LIBRARY_USER); return [tree.processes.length, tree.workshops.length]; };
    const had = await shape();
    expect(await code(t, 'publish_scenario', publish(risky.workshopId, { title: 'Cedar screening pack' }))).toBe('VALIDATION_FAILED');
    expect(await shape()).toEqual(had);
    expect((await ok(t, 'find_scenarios', { industry: 'Banking' })).scenarios).toEqual([]);
  });
});

describe('a published pack', () => {
  let source: Pack;
  let scenarioId = '';
  let v1: { artifacts: { artifact_id: string; file_name: string; kind: string }[]; demo_servers: { endpoint_url: string; name: string }[] };

  it('is a de-identified copy: the library names the industry, never the organisation, its account or its servers', async () => {
    source = await buildPack(curator(), { customer: 'Delta Meridian Bank (publish test)', tpid: 99100010, opportunity: '7-PUBTEST010' });
    const out = await ok(curator(), 'publish_scenario', publish(source.workshopId));
    expect(out).toMatchObject({ scenario_id: expect.stringMatching(/^scn_[0-9a-f]{12}$/), library_version: 1 });
    scenarioId = out.scenario_id;
    // Anyone finds it.
    const entry = await libraryEntry(seller(), scenarioId);
    expect(entry).toMatchObject({ title: TITLE, industry: 'Banking', persona_role: 'Third-party risk analyst', segment: 'enterprise', library_version: 1 });
    expect(entry.tests).toEqual({ suits_cowork: 'met', has_number: 'likely', has_budget_owner: 'likely', designed_by_few_run_by_many: 'met' });
    expect(entry.artifacts.map((a: { kind: string }) => a.kind).sort()).toEqual(['cowork_plugin', 'presentation']);
    v1 = entry;

    const leaks = ['Delta', 'Meridian', String(source.tpid), source.opportunity, source.hubId, 'publish test'];
    for (const a of entry.artifacts) {
      expect(a.file_name).not.toMatch(/Delta|Meridian/);
      const text = await zipTexts(await artifactZip(seller(), a.artifact_id));
      for (const leak of leaks) expect(text, `${a.kind} mentions ${leak}`).not.toContain(leak);
      expect(text).toMatch(/A banking organisation/i);
    }
    expect(entry.demo_servers.length).toBeGreaterThan(0);
    for (const s of entry.demo_servers) {
      expect(s.name).not.toMatch(/Delta|Meridian/);
      expect(s.endpoint_url).not.toBe(source.server?.endpoint_url);
    }
    // The source keeps its own pack, servers and name.
    const mine = await ok(curator(), 'get_workshop', { workshop_id: source.workshopId, include: ['artifacts'] });
    expect(mine.artifacts.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(entry)).not.toMatch(/Delta|Meridian|99100010/);
  });

  it('can be personalised for another account, whose name replaces the industry in every file', { timeout: 300_000 }, async () => {
    const t = seller();
    const started = await ok(t, 'personalise_scenario', { scenario_id: scenarioId, accounts: [{ customer_name: 'Fabrikam Bank (publish test)', tpid: 99100020 }] });
    const done = await waitJob(t, started.job_id);
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    const plugin = done.result.accounts[0].artifacts.find((a: { kind: string }) => a.kind === 'cowork_plugin');
    expect(plugin.validation).toMatchObject({ passed: true, customer_safe: true });
    const text = await zipTexts(await artifactZip(t, plugin.artifact_id));
    expect(text).toContain('Fabrikam Bank (publish test)');
    expect(text).not.toMatch(/\b(?:banking organisation|Delta|Meridian)\b/i);
    expect((await libraryEntry(t, scenarioId)).stats).toMatchObject({ times_used: 1, accounts_reached: 1 });
  });

  it('is replaced by a newer copy of the same title and industry, which keeps its identity and its statistics', async () => {
    const out = await ok(curator(), 'publish_scenario', publish(source.workshopId, { title: ` ${TITLE.toUpperCase()} `, summary: 'The second version.' }));
    expect(out).toMatchObject({ scenario_id: scenarioId, library_version: 2, web_url: expect.stringMatching(/^https:\/\/studio\.test/) });
    const hits = (await ok(seller(), 'find_scenarios', { industry: 'Banking' })).scenarios.filter((s: { title: string }) => s.title.trim().toLowerCase() === TITLE.toLowerCase());
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ scenario_id: scenarioId, library_version: 2, summary: 'The second version.', stats: { times_used: 1 } });
    // The old files are gone with the old copy; the new copy has its own.
    const next = hits[0].artifacts.map((a: { artifact_id: string }) => a.artifact_id);
    for (const old of v1.artifacts) {
      expect(next).not.toContain(old.artifact_id);
      expect(await code(seller(), 'get_artifact', { artifact_id: old.artifact_id })).toBe('NOT_FOUND');
    }
    expect(hits[0].demo_servers.map((s: { endpoint_url: string }) => s.endpoint_url)).not.toEqual(v1.demo_servers.map((s) => s.endpoint_url));
  });
});

describe('a colleague\'s pack', () => {
  let theirs: Pack;
  beforeAll(async () => { theirs = await buildPack(seller(), { customer: 'Elm Meridian Bank (publish test)', tpid: 99100030, opportunity: '7-PUBTEST030' }); }, 300_000);

  it('is reached by a curator only by its id, only because a pack to share was made for it, and its owner is told', async () => {
    // No other way in.
    expect(await code(curator(), 'get_workshop', { workshop_id: theirs.workshopId })).toBe('NOT_FOUND');
    expect(await code(curator(), 'list_artifacts', { workshop_id: theirs.workshopId })).toBe('NOT_FOUND');
    expect((await ok(curator(), 'find_customer_processes', { tpid: 99100030 })).processes).toEqual([]);
    expect(await code(seller(), 'publish_scenario', publish(theirs.workshopId, { title: 'Screening gap review pack' }))).toBe('FORBIDDEN');

    const out = await ok(curator(), 'publish_scenario', publish(theirs.workshopId, { title: 'Screening gap review pack', summary: 'Shows where screening results are missing.' }));
    expect(out).toMatchObject({ scenario_id: expect.stringMatching(/^scn_/), library_version: 1 });

    const view = await ok(seller(), 'get_workshop', { workshop_id: theirs.workshopId });
    expect(view.curator_access).toEqual([{ at: expect.any(String), by: 'Test curator-1', scenario_id: out.scenario_id }]);
    // Still no other way in after publishing.
    expect(await code(curator(), 'get_workshop', { workshop_id: theirs.workshopId })).toBe('NOT_FOUND');

    const entry = await libraryEntry(curator(), out.scenario_id);
    for (const a of entry.artifacts) {
      const text = await zipTexts(await artifactZip(curator(), a.artifact_id));
      for (const leak of ['Elm', 'Meridian', '99100030', '7-PUBTEST030', theirs.hubId]) expect(text).not.toContain(leak);
    }
  });

  it('is not reachable when no pack to share was made for it', async () => {
    const proc = await ok(seller(), 'create_customer_process', { customer_name: 'Fir Bank (publish test)', process_name: 'Payments review' });
    const bare = await ok(seller(), 'create_workshop', { process_id: proc.process_id, title: 'Payments review' });
    expect(await code(curator(), 'publish_scenario', publish(bare.workshop_id, { title: 'Payments review pack' }))).toBe('NOT_FOUND');
    expect((await ok(seller(), 'get_workshop', { workshop_id: bare.workshop_id })).curator_access).toBeUndefined();
  });
});
