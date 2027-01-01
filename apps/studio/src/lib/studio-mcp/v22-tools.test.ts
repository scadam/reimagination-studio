import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { call, evidenceBatch, job, newKeys, ok, personToken, prepareEnvironment, serveJwks } from './testing';

// The service owner is named the way the access policy names them: by email (STUDIO_ADMINS adds to platform_admins).
prepareEnvironment({ STUDIO_ADMINS: 'insights-owner@contoso.com' });
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const code = async (token: string, name: string, args: Record<string, unknown>) => (await call(token, name, args)).structuredContent.error?.code as string | undefined;

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterAll(() => vi.unstubAllGlobals());

const CUSTOMER = 'Kestrel Bank (insights test)';
const PROCESS = 'Supplier onboarding and enhanced due diligence';

/** A colleague's real organisation: a workshop with evidence, the full analysis and forged skills, the organisation marked real by a service owner. */
async function colleaguesWork(): Promise<string> {
  const t = person('insights-colleague');
  const proc = await ok(t, 'create_customer_process', { customer_name: CUSTOMER, process_name: PROCESS });
  const ws = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Discovery session' });
  await ok(t, 'add_evidence', { workshop_id: ws.workshop_id, items: await evidenceBatch() });
  const analysed = await job(t, 'analyse_workshop', { workshop_id: ws.workshop_id, depth: 'full' });
  expect(analysed.status, JSON.stringify(analysed.error)).toBe('succeeded');
  const forged = await job(t, 'forge_skills', { workshop_id: ws.workshop_id });
  expect(forged.status, JSON.stringify(forged.error)).toBe('succeeded');
  const [{ decide }, { nameKey }] = await Promise.all([import('../insights/registry'), import('../insights/names')]);
  await decide(nameKey(CUSTOMER), 'real', 'insights-owner@contoso.com');
  return ws.workshop_id;
}

describe('contract 2.2.0: the service owners\' view', () => {
  let workshopId = '';
  beforeAll(async () => { workshopId = await colleaguesWork(); }, 300_000);

  it('says who is a service owner, and refuses everyone else every one of the three tools', { timeout: 60_000 }, async () => {
    const owner = await ok(person('insights-owner'), 'get_studio_status');
    expect(owner.roles).toContain('admin');
    expect(owner.features.service_insights).toBe(true);
    expect(owner.capabilities).toContain('service_insights');
    const colleague = person('insights-colleague');
    const status = await ok(colleague, 'get_studio_status');
    expect(status.roles).not.toContain('admin');
    expect(status.features.service_insights).toBe(false);
    expect(await code(colleague, 'get_usage_report', {})).toBe('FORBIDDEN');
    expect(await code(colleague, 'get_patterns', {})).toBe('FORBIDDEN');
    expect(await code(colleague, 'inspect_workshops', { workshop_ids: [workshopId] })).toBe('FORBIDDEN');
    // The arguments are checked against the contract as for any tool.
    expect(await code(person('insights-owner'), 'get_usage_report', { days: 14 })).toBe('VALIDATION_FAILED');
    expect(await code(person('insights-owner'), 'inspect_workshops', { workshop_ids: [] })).toBe('VALIDATION_FAILED');
  });

  it('reads the usage report, with the lists behind it when asked for', { timeout: 60_000 }, async () => {
    const owner = person('insights-owner');
    const bare = await ok(owner, 'get_usage_report', {});
    expect(bare.period.days).toBe(30);
    expect(bare.summary_text).toEqual(expect.stringContaining('30'));
    expect(bare.customers.real).toBeGreaterThanOrEqual(1);
    expect(bare.insights.every((i: { text: string }) => typeof i.text === 'string' && i.text.length > 0)).toBe(true);
    expect(bare.workshops).toEqual(expect.objectContaining({ real_worked_on: expect.any(Number) }));
    expect(bare.customers).not.toHaveProperty('length');

    const full = await ok(owner, 'get_usage_report', { days: 90, include: ['customers', 'workshops', 'people', 'activity'], limit: 50 });
    expect(full.period.days).toBe(90);
    expect(full.customers).toEqual(expect.arrayContaining([expect.objectContaining({ name: CUSTOMER, customer_kind: 'real', workshops: 1 })]));
    const row = full.workshops.find((w: { workshop_id: string }) => w.workshop_id === workshopId);
    expect(row).toMatchObject({ customer_name: CUSTOMER, process_name: PROCESS, customer_kind: 'real', stage: expect.any(String), skills: expect.any(Number) });
    expect(Array.isArray(full.people)).toBe(true);
    expect(full).toHaveProperty('daily');
    expect(full).toHaveProperty('runs');
  });

  it('reads the patterns: each kind of work with its organisations, value and workshops, and the commentary once written', { timeout: 60_000 }, async () => {
    const p = await ok(person('insights-owner'), 'get_patterns', {});
    expect(p.scope.real_workshops).toBeGreaterThanOrEqual(1);
    const kind = p.kinds_of_work.find((k: { workshops: { workshop_id: string }[] }) => k.workshops.some((w) => w.workshop_id === workshopId));
    expect(kind).toMatchObject({ kind_of_work: expect.any(String), readiness: expect.stringMatching(/package|emerging|single/), customers: expect.any(Number), counts: { workshops: expect.any(Number) } });
    if (kind.value) expect(kind.value).toMatchObject({ currency: expect.any(String), typical_per_year: expect.any(Number), best_per_year: expect.any(Number), total_per_year: expect.any(Number) });
    expect(p.value_cases).toMatchObject({ cases: expect.any(Number), outcomes: expect.any(Object) });
    expect(p.diagnosis).toMatchObject({ workshops: expect.any(Number), kinds: expect.any(Array) });
    expect(p.commentary).toBeNull();
    expect(p.note).toMatch(/modelled/);
  });

  it('inspects a colleague\'s workshop: the evidence summary, the case and what each skill does, never the notes or a server\'s address', { timeout: 60_000 }, async () => {
    const owner = person('insights-owner');
    const got = await ok(owner, 'inspect_workshops', { workshop_ids: [workshopId, 'w_notthereatall'] });
    expect(got.workshops).toHaveLength(2);
    const w = got.workshops[0];
    expect(w).toMatchObject({ workshop_id: workshopId, customer_name: CUSTOMER, process_name: PROCESS, customer_kind: 'real' });
    // The owner is named from the usage log, which is off in tests: with nothing to say, the field is left out rather than guessed.
    expect(w).not.toHaveProperty('owner');
    expect(w.evidence.files.map((f: { file_name: string }) => f.file_name)).toEqual(expect.arrayContaining(['Solution Brief.docx', 'supplier-records.mcp.json']));
    expect(w.evidence.summary).toMatchObject({ headline: expect.any(String), points: expect.any(Array) });
    expect(w.case).toMatchObject({ currency: expect.any(String), outcomes: expect.any(Array) });
    const forged = w.skills.filter((s: { status: string }) => s.status === 'forged');
    expect(forged.length).toBeGreaterThan(0);
    for (const s of forged) {
      expect(s).toMatchObject({ name: expect.any(String), skill_id: expect.any(String), version: expect.any(Number) });
      expect(s.what_it_does ?? s.description ?? s.summary).toEqual(expect.any(String));
      expect(s).not.toHaveProperty('skill_md');
    }
    expect(w.skills.some((s: { steps?: unknown[] }) => (s.steps ?? []).length > 0)).toBe(true);
    expect(w.tools).toMatchObject({ servers: expect.any(Array), needed: expect.any(Array) });
    expect(JSON.stringify(w)).not.toMatch(/\/mcp\/[A-Za-z0-9_-]{20,}/);
    expect(w).not.toHaveProperty('notes');
    expect(got.workshops[1]).toEqual({ workshop_id: 'w_notthereatall', error: expect.stringMatching(/not found/i) });

    // Only the parts asked for; the SKILL.md itself only with skill_text.
    const text = await ok(owner, 'inspect_workshops', { workshop_ids: [workshopId], include: ['skill_text'] });
    const one = text.workshops[0];
    expect(one).not.toHaveProperty('case');
    expect(one).not.toHaveProperty('evidence');
    expect(one.skills.find((s: { status: string }) => s.status === 'forged').skill_md).toMatch(/^---/);
  });

  it('contract 2.4.0: reads the text of each evidence file and drafts a scenario-library entry, only when asked', { timeout: 60_000 }, async () => {
    const owner = person('insights-owner');
    const got = await ok(owner, 'inspect_workshops', { workshop_ids: [workshopId], include: ['evidence_text', 'library_entry'] });
    const w = got.workshops[0];
    expect(w).not.toHaveProperty('case');
    expect(w).not.toHaveProperty('evidence');
    const brief = w.evidence_text.find((f: { file_name: string }) => f.file_name === 'Solution Brief.docx');
    expect(brief).toMatchObject({ read: expect.any(String), chars: expect.any(Number), text: expect.any(String) });
    expect(brief.text.length).toBeGreaterThan(100);
    for (const f of w.evidence_text) expect(f.text === null || f.text.length <= 20_000).toBe(true);
    const lib = w.library_entry;
    expect(lib).toMatchObject({ draft: true, source: { workshop_id: workshopId, customer_kind: 'real' }, to_check: expect.any(Array) });
    expect(lib.entry).toMatchObject({
      id: expect.stringMatching(/^[a-z0-9]+(-[a-z0-9]+)*$/), work: expect.any(String), today: expect.any(Array), cowork: expect.any(Array),
      goal: expect.stringMatching(/^(revenue|cost|risk)$/), kpis: expect.any(Array), skills: expect.any(Array), process_findings: expect.any(Array),
    });
    expect(lib.entry.skills.length).toBeGreaterThan(0);
    for (const s of lib.entry.skills) for (const step of s.steps) expect(['person', 'cowork']).toContain(step.by);
    for (const o of lib.entry.outputs) expect(['doc', 'sheet', 'slides', 'mail']).toContain(o.type);
    // An organisation's name left in the draft is pointed out, for the service owner to anonymise.
    if (JSON.stringify(lib.entry).includes('Kestrel')) expect(lib.to_check.join(' ')).toMatch(/anonymise/);
    // Without asking, neither part comes back.
    const plain = await ok(owner, 'inspect_workshops', { workshop_ids: [workshopId] });
    expect(plain.workshops[0]).not.toHaveProperty('evidence_text');
    expect(plain.workshops[0]).not.toHaveProperty('library_entry');
  });

  it('shows a stored commentary of Copilot\'s with the Studio\'s own numbers, the best case among them', { timeout: 60_000 }, async () => {
    // A second real organisation of the same kind, so the commentary has a pattern to name.
    const t = person('insights-second');
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Halden Mutual (insights test)', process_name: 'Third-party due diligence' });
    const ws = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Discovery session' });
    await ok(t, 'add_evidence', { workshop_id: ws.workshop_id, items: await evidenceBatch() });
    expect((await job(t, 'analyse_workshop', { workshop_id: ws.workshop_id, depth: 'full' })).status).toBe('succeeded');
    const [{ decide, recordChecks }, { nameKey }] = await Promise.all([import('../insights/registry'), import('../insights/names')]);
    await decide(nameKey('Halden Mutual (insights test)'), 'real', 'insights-owner@contoso.com');
    await recordChecks([], [
      { key: (await import('../insights/registry')).themeKey(CUSTOMER, PROCESS), theme: 'Procurement & supply chain' },
      { key: (await import('../insights/registry')).themeKey('Halden Mutual (insights test)', 'Third-party due diligence'), theme: 'Procurement & supply chain' },
    ], new Date().toISOString());
    // The Patterns tab that wrote commentaries is retired; one written before is still read.
    const { putJson } = await import('../store');
    await putJson('analytics/commentary.json', {
      version: 1, at: new Date().toISOString(), by: 'insights-owner@contoso.com', model: 'm', read: 2, headline: 'Due diligence recurs.',
      patterns: [{ name: 'Procurement & supply chain', why: 'Recurs', reuse: 'The skills', readiness: 'package', ids: [workshopId, ws.workshop_id] }],
      findings: ['Two banks'], gaps: [], actions: ['Package it'],
    });

    const p = await ok(person('insights-owner'), 'get_patterns', {});
    expect(p.commentary).toMatchObject({ headline: expect.any(String), written_by: 'insights-owner@contoso.com', findings: expect.any(Array), next_steps: expect.any(Array) });
    const named = p.commentary.patterns.find((x: { workshop_ids: string[] }) => x.workshop_ids.includes(workshopId));
    expect(named).toMatchObject({ name: 'Procurement & supply chain', customers: 2, workshops: 2, workshop_ids: expect.arrayContaining([workshopId, ws.workshop_id]) });
    if (named.value) expect(named.value.best_per_year).toBeGreaterThanOrEqual(named.value.typical_per_year);
    const kind = p.kinds_of_work.find((k: { kind_of_work: string }) => k.kind_of_work === 'Procurement & supply chain');
    expect(kind).toMatchObject({ customers: 2, readiness: expect.stringMatching(/package|emerging/) });
  });
});
