import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FOUND } from '../export/scenario';
import { repoPath } from '../env';
import { packagedAll, packagedArtifactId } from '../scenarios/packaged';
import { assertTestKeysAllowed, mcpConfig } from './config';
import { artifactFile, artifactZip, b64, buildPack, call, canvas, CFB, docx, editFirstSkill, evidenceBatch, job, TENANT, newKeys, ok, personToken, prepareEnvironment, serveJwks, waitJob } from './testing';

prepareEnvironment();
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const code = async (token: string, name: string, args: Record<string, unknown>) => (await call(token, name, args)).structuredContent.error?.code as string | undefined;
const isSkill = (f: { path: string }) => f.path.endsWith('SKILL.md');

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await (await import('./library')).ensureLibrary();
}, 600_000);
afterAll(() => vi.unstubAllGlobals());

/** A process, a workshop with evidence, an analysis and forged skills: what an export needs. */
async function withSkills(token: string, customer: string, account?: Record<string, unknown>) {
  const proc = await ok(token, 'create_customer_process', { customer_name: customer, process_name: 'Supplier onboarding and enhanced due diligence', ...(account ? { account } : {}) });
  const ws = await ok(token, 'create_workshop', { process_id: proc.process_id, title: 'Working session' });
  await ok(token, 'add_evidence', { workshop_id: ws.workshop_id, items: await evidenceBatch() });
  expect((await job(token, 'analyse_workshop', { workshop_id: ws.workshop_id, depth: 'quick' })).status).toBe('succeeded');
  expect((await job(token, 'forge_skills', { workshop_id: ws.workshop_id })).status).toBe('succeeded');
  return { processId: proc.process_id as string, workshopId: ws.workshop_id as string };
}

describe('a customer export is checked for internal content', () => {
  it('fails validation for each kind of internal identifier, while an internal export carries them freely', { timeout: 300_000 }, async () => {
    const t = person('exporter');
    const pack = await withSkills(t, 'Gamma Bank (v2 test)', { tpid: 99200001, msx_opportunity_numbers: ['7-V2TOOLS001'], engagement_hub_id: 'hub-gamma-7788' });
    let original = '';
    await editFirstSkill('exporter', pack.workshopId, (files) => { original = files.find(isSkill)!.body; return files; });
    const inject = (text: string) => editFirstSkill('exporter', pack.workshopId, (files) => files.map((f) => (isSkill(f) ? { ...f, body: `${original}\n${text}\n` } : f)));
    const exportOf = async (audience: 'customer' | 'internal') => {
      const done = await job(t, 'export_cowork_plugin', { workshop_id: pack.workshopId, audience, version: '1.0.1' });
      expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
      return done.result.validation;
    };

    expect(await exportOf('customer')).toMatchObject({ passed: true, customer_safe: true, errors: [] });
    const leaks: [string, string][] = [
      [FOUND.opportunity, 'Opportunity 7-V2TOOLS001 sponsors this.'],
      [FOUND.opportunity, 'Opportunity 7-ZZZZZZZZZZ sponsors this.'],
      [FOUND.tpid, 'Account 99200001 reviews this.'],
      [FOUND.hub, 'The history is in HUB-GAMMA-7788.'],
      ['an email address', 'Ask jo.smith@gamma.example about thresholds.'],
      ['a telephone number', 'Ring +44 20 7946 0000 for thresholds.'],
      ['a telephone number', 'Ring (425) 555-0100 for thresholds.'],
    ];
    for (const [finding, text] of leaks) {
      await inject(text);
      const customer = await exportOf('customer');
      expect(customer, text).toMatchObject({ passed: false, customer_safe: false, errors: [`The customer package contains ${finding}.`] });
      const internal = await exportOf('internal');
      expect(internal, text).toMatchObject({ passed: true, errors: [] });
      expect(internal.customer_safe).toBeUndefined();
    }
    // A GUID and a URL are not telephone numbers.
    await inject('See https://example.com/a/0800-000-0000/b and id 3f2b8c1e-0123-4567-8901-234567890123.');
    expect(await exportOf('customer')).toMatchObject({ passed: true, customer_safe: true });
  });
});

describe('the task finder', () => {
  const finder = readFileSync(repoPath('docs', 'reference', 'mcp-endpoint', 'conformance', 'fixtures', 'cowork-task-finder.SKILL.md'));
  let t: string;
  let workshop: string;
  beforeAll(async () => {
    t = person('finder');
    workshop = (await withSkills(t, 'Hazel Bank (v2 test)')).workshopId;
  }, 300_000);

  it('is the Studio\'s own unless the caller supplies one, and a supplied one ships as a skill of its own', async () => {
    const own = await job(t, 'export_cowork_plugin', { workshop_id: workshop, audience: 'customer', include_task_finder: true });
    const ownZip = await artifactZip(t, own.result.artifact.artifact_id);
    expect(Object.keys(ownZip.files)).toContain('skills/cowork-task-finder/SKILL.md');
    expect(await ownZip.file('skills/cowork-task-finder/SKILL.md')!.async('string')).toContain('name: cowork-task-finder');

    const custom = finder.toString('utf8').replace('Cowork task finder', 'Our team\'s Cowork task finder');
    const mine = await job(t, 'export_cowork_plugin', { workshop_id: workshop, audience: 'customer', task_finder_file: b64(custom), version: '1.2.0' });
    expect(mine.status, JSON.stringify(mine.error)).toBe('succeeded');
    expect(mine.result.validation).toMatchObject({ passed: true, customer_safe: true });
    const zip = await artifactZip(t, mine.result.artifact.artifact_id);
    expect(await zip.file('skills/cowork-task-finder/SKILL.md')!.async('string')).toContain('Our team\'s Cowork task finder');
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest.agentSkills.map((s: { folder: string }) => s.folder.replace(/^\.\//, ''))).toContain('skills/cowork-task-finder');

    const without = await job(t, 'export_cowork_plugin', { workshop_id: workshop, audience: 'customer', version: '1.2.1' });
    const bare = await artifactZip(t, without.result.artifact.artifact_id);
    expect(Object.keys(bare.files).some((n) => n.includes('task-finder'))).toBe(false);
  });

  it('makes the workshop\'s next version when no version is asked for, so that it replaces the one installed', async () => {
    await job(t, 'export_cowork_plugin', { workshop_id: workshop, audience: 'customer', version: '2.0.0' });
    const next = await job(t, 'export_cowork_plugin', { workshop_id: workshop, audience: 'customer' });
    expect(next.status, JSON.stringify(next.error)).toBe('succeeded');
    expect(next.result.plugin_version).toBe('2.0.1');
    const manifest = JSON.parse(await (await artifactZip(t, next.result.artifact.artifact_id)).file('manifest.json')!.async('string'));
    expect(manifest.version).toBe('2.0.1');
  });

  it.each([
    ['one with no front matter', '# Task finder\n\nAsk questions.', /front matter/],
    ['one that carries an email address', `${finder.toString('utf8')}\nAsk jo.smith@contoso.example.\n`, /email address/],
    ['one that carries a telephone number', `${finder.toString('utf8')}\nCall 020 7946 0958.\n`, /telephone number/],
    ['one over 64 KB', `${finder.toString('utf8')}\n${'x'.repeat(65 * 1024)}`, /larger than 64 KB/],
  ])('refuses %s', async (_what, text, why) => {
    const r = await call(t, 'export_cowork_plugin', { workshop_id: workshop, audience: 'customer', task_finder_file: b64(text) });
    expect(r.isError).toBe(true);
    expect(r.structuredContent.error).toMatchObject({ code: 'FILE_REJECTED', message: expect.stringMatching(why) });
  });
});

describe('what a call may carry', () => {
  it('refuses arguments outside the contract\'s limits as a tool error', async () => {
    const t = person('limits');
    const cases: [string, Record<string, unknown>][] = [
      ['build_mcp_servers', { workshop_id: 'w_x', hosting_days: 0 }],
      ['build_mcp_servers', { workshop_id: 'w_x', hosting_days: 91 }],
      ['list_jobs', { since: 'yesterday' }],
      ['find_artifacts', { build_tag: 'RS-123' }],
      ['find_artifacts', { build_tag: 'RS-ABC018' }],
      ['find_scenarios', { limit: 26 }],
      ['record_outcome', { workshop_id: 'w_x', event: 'won_the_lottery', date: '2026-10-29' }],
      ['record_outcome', { workshop_id: 'w_x', event: 'demo_shown', date: 'tomorrow' }],
      ['set_demo_hosting', { server_id: 'srv_x', action: 'pause' }],
      ['set_demo_hosting', { server_id: 'srv_x', action: 'extend', days: 91 }],
      ['get_demo_hosting', { expiring_within_days: 0 }],
      ['export_cowork_plugin', { workshop_id: 'w_x', version: '1.0' }],
      ['create_workshop', { process_id: 'p_x', title: 'T', stage: 'someday' }],
      ['add_evidence', { workshop_id: 'w_x', items: [] }],
      ['personalise_scenario', { scenario_id: 's', accounts: [{ customer_name: 'A', msx_opportunity_number: '7 short' }] }],
      ['personalise_scenario', { scenario_id: 's', accounts: [{ customer_name: 'A'.repeat(121) }] }],
      ['publish_scenario', { workshop_id: 'w_x', title: 'T'.repeat(121), industry: 'Banking' }],
      ['create_customer_process', { customer_name: 'A', process_name: 'P', unexpected: true }],
      ['get_job', {}],
    ];
    for (const [name, args] of cases) expect(await code(t, name, args), `${name} ${JSON.stringify(args).slice(0, 80)}`).toBe('VALIDATION_FAILED');
    // The tools that need one of several arguments say which.
    expect(await code(t, 'find_customer_processes', {})).toBe('VALIDATION_FAILED');
    expect(await code(t, 'find_artifacts', {})).toBe('VALIDATION_FAILED');
    expect(await code(t, 'record_outcome', { event: 'demo_shown', date: '2026-10-29' })).toBe('VALIDATION_FAILED');
    expect(await code(t, 'record_outcome', { workshop_id: 'w_x', scenario_id: 's', event: 'demo_shown', date: '2026-10-29' })).toBe('VALIDATION_FAILED');
  });

  it('takes at most eight files in a call, and refuses a file that cannot be evidence without refusing the rest', async () => {
    const t = person('uploads');
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Ivy Bank (v2 test)', process_name: 'Payments review' });
    const ws = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'T' });
    const item = (file_name: string, file: Buffer | string, kind = 'document') => ({ file: b64(file), file_name, kind, classification: 'general' });
    const nine = Array.from({ length: 9 }, (_, i) => item(`note-${i}.md`, `Note ${i}`));
    expect(await code(t, 'add_evidence', { workshop_id: ws.workshop_id, items: nine })).toBe('VALIDATION_FAILED');

    const labelled = new JSZip();
    labelled.file('[Content_Types].xml', '<Types/>');
    labelled.file('word/document.xml', '<w:document><w:body><w:p><w:r><w:t>Policy</w:t></w:r></w:p></w:body></w:document>');
    labelled.file('docMetadata/LabelInfo.xml', '<clbl:labelList/>');
    const limit = mcpConfig().limits.max_evidence_mb;
    mcpConfig().limits.max_evidence_mb = 1;
    let r;
    try {
      r = await ok(t, 'add_evidence', { workshop_id: ws.workshop_id, items: [
        item('Policy.docx', await docx('Policy')),
        item('Labelled.docx', await labelled.generateAsync({ type: 'nodebuffer' })),
        item('tool.exe', 'MZ'),
        item('empty.txt', ' '),
        item('big.csv', Buffer.alloc(1.5 * 1024 * 1024, 'a,b\n')),
        item('broken.json', '{ not json'),
        item('Locked.docx', CFB),
        item('Fake.docx', 'this is not a zip'),
      ] });
    } finally { mcpConfig().limits.max_evidence_mb = limit; }
    expect(r.results.map((x: { status: string }) => x.status)).toEqual(['accepted', 'accepted', 'rejected', 'accepted', 'rejected', 'rejected', 'rejected', 'rejected']);
    expect(r.results[1].label_present).toBe(true);
    expect(r.results[0].label_present).toBeUndefined();
    expect(r.results[2].reason).toMatch(/\.exe is not accepted/);
    expect(r.results[4].reason).toMatch(/larger than 1 MB/);
    expect(r.results[5].reason).toMatch(/JSON file is not valid/);
    expect(r.results[6].reason).toMatch(/encrypted/);
    expect(r.results[7].reason).toMatch(/not a valid Office document/);
    expect([r.accepted, r.rejected]).toEqual([3, 5]);
    // Only what was accepted is in the workshop.
    const view = await ok(t, 'get_workshop', { workshop_id: ws.workshop_id, include: ['evidence'] });
    expect(view.evidence.map((e: { file_name: string }) => e.file_name).sort()).toEqual(['Labelled.docx', 'Policy.docx', 'empty.txt']);
  });

  it('keeps people and contact details out of what comes from a customer meeting, and out of every description', async () => {
    const t = person('contacts');
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Juniper Bank (v2 test)', process_name: 'Payments review' });
    const bad = async (name: string, args: Record<string, unknown>) => (await call(t, name, args)).structuredContent.error;
    expect(await bad('create_customer_process', { customer_name: 'Juniper', process_name: 'P', summary: 'Ask jo@juniper.example.' })).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(await bad('create_workshop', { process_id: proc.process_id, title: 'T', objective: 'Call +44 20 7946 0000 first.' })).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(await bad('create_workshop', { process_id: proc.process_id, title: 'T', task_canvases: [{ ...canvas(), persona_role: 'Analyst (jo@juniper.example)' }] })).toMatchObject({ code: 'VALIDATION_FAILED' });
    const ws = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'T' });
    expect(await bad('record_outcome', { workshop_id: ws.workshop_id, event: 'demo_shown', date: '2026-10-29', note: 'Ring 020 7946 0958 to follow up.' })).toMatchObject({ code: 'VALIDATION_FAILED' });
    const items = [
      { file: b64('Attendees: jo.smith@juniper.example agreed the steps.'), file_name: 'summary.md', kind: 'workshop_summary', classification: 'general' },
      { file: b64('Steps: receive, check, draft. Ring 07700 900123 for the thresholds.'), file_name: 'canvas.md', kind: 'task_canvas', classification: 'general' },
      { file: b64('Steps: receive, check, draft, review.'), file_name: 'canvas-ok.md', kind: 'task_canvas', classification: 'general' },
    ];
    const r = await ok(t, 'add_evidence', { workshop_id: ws.workshop_id, items });
    expect(r.results.map((x: { status: string }) => x.status)).toEqual(['rejected', 'rejected', 'accepted']);
    expect(r.results[0].reason).toMatch(/email address/);
    expect(r.results[1].reason).toMatch(/telephone number/);
  });
});

describe('the connector\'s quotas', () => {
  it('refuses a burst of calls beyond the rate limit with a retry time, for that person only', async () => {
    const before = mcpConfig().rate_limits.calls_per_minute;
    mcpConfig().rate_limits.calls_per_minute = 6;
    try {
      const burst = person('burst');
      let limited: any;
      for (let i = 0; i < 9 && !limited; i++) {
        const r = await call(burst, 'get_studio_status');
        if (r.isError) limited = r.structuredContent.error;
      }
      expect(limited).toMatchObject({ code: 'RATE_LIMITED', remediation: expect.any(String) });
      expect(limited.retry_after_seconds).toBeGreaterThan(0);
      expect(limited.retry_after_seconds).toBeLessThanOrEqual(60);
      expect((await call(person('burst-other'), 'get_studio_status')).isError).toBe(false);
      // A replay of an answered request is not a new call.
      const rid = randomUUID();
      const quiet = person('burst-replay');
      const first = await ok(quiet, 'create_customer_process', { customer_name: 'Kestrel (v2 test)', process_name: 'Claims', client_request_id: rid });
      for (let i = 0; i < 10; i++) expect((await ok(quiet, 'create_customer_process', { customer_name: 'Kestrel (v2 test)', process_name: 'Claims', client_request_id: rid })).process_id).toBe(first.process_id);
    } finally {
      mcpConfig().rate_limits.calls_per_minute = before;
    }
  });

  it('allows only so many jobs at once for a person, and says how many are running', { timeout: 300_000 }, async () => {
    const t = person('queuer');
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Lark Bank (v2 test)', process_name: 'Payments review' });
    const bare = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'T' });
    const before = mcpConfig().rate_limits.concurrent_jobs;
    mcpConfig().rate_limits.concurrent_jobs = 1;
    try {
      const accounts = [{ customer_name: 'Ivy Retail (v2 test)' }, { customer_name: 'Juniper Retail (v2 test)' }];
      const first = await ok(t, 'personalise_scenario', { scenario_id: 'click-and-collect-order-recovery', accounts });
      expect((await ok(t, 'get_studio_status')).quotas).toMatchObject({ concurrent_jobs: 1, active_jobs: 1 });
      const refused = (await call(t, 'analyse_workshop', { workshop_id: bare.workshop_id })).structuredContent.error;
      expect(refused).toMatchObject({ code: 'RATE_LIMITED', message: expect.stringMatching(/already have 1 Studio jobs/), retry_after_seconds: 30 });
      expect((await ok(t, 'list_jobs', { status: 'running' })).jobs.concat((await ok(t, 'list_jobs', { status: 'queued' })).jobs).map((j: { job_id: string }) => j.job_id)).toContain(first.job_id);
      expect((await waitJob(t, first.job_id)).status).toBe('succeeded');
      expect((await ok(t, 'get_studio_status')).quotas.active_jobs).toBe(0);
      // Room again: the job is accepted (and ends in NOT_READY because the workshop has nothing to analyse, which is not the quota's business).
      const next = await ok(t, 'analyse_workshop', { workshop_id: bare.workshop_id });
      expect((await waitJob(t, next.job_id)).error).toMatchObject({ code: 'NOT_READY', remediation: expect.stringMatching(/add_evidence/) });
    } finally {
      mcpConfig().rate_limits.concurrent_jobs = before;
    }
  });
});

describe('repeating a request', () => {
  it('answers the first answer for every write that takes a client_request_id, for that person and tool only', { timeout: 300_000 }, async () => {
    const t = person('idem');
    const rid = randomUUID();
    const same = { customer_name: 'Kestrel Bank (v2 test)', process_name: 'Claims triage', client_request_id: rid };
    // Two copies at once, and one after: one process.
    const [a, b] = await Promise.all([ok(t, 'create_customer_process', same), ok(t, 'create_customer_process', same)]);
    expect(a.process_id).toBe(b.process_id);
    expect((await ok(t, 'create_customer_process', same)).process_id).toBe(a.process_id);
    expect((await ok(t, 'find_customer_processes', { customer_name: 'Kestrel Bank' })).processes).toHaveLength(1);

    // The same value for another tool is another request.
    const w1 = await ok(t, 'create_workshop', { process_id: a.process_id, title: 'First', client_request_id: rid });
    expect(w1.workshop_id).not.toBe(a.process_id);
    expect((await ok(t, 'create_workshop', { process_id: a.process_id, title: 'First', client_request_id: rid })).workshop_id).toBe(w1.workshop_id);
    expect((await ok(t, 'find_customer_processes', { customer_name: 'Kestrel Bank' })).processes[0].workshops).toHaveLength(1);

    // The same value from another person is another request, and sees nothing of the first.
    const o = await ok(person('idem-other'), 'create_customer_process', same);
    expect(o.process_id).not.toBe(a.process_id);

    // Jobs: the same job comes back, and no second one starts.
    const personalise = { scenario_id: 'click-and-collect-order-recovery', accounts: [{ customer_name: 'Mallard Retail (v2 test)' }], outputs: ['cowork_plugin'], client_request_id: randomUUID() };
    const j1 = await ok(t, 'personalise_scenario', personalise);
    const j2 = await ok(t, 'personalise_scenario', personalise);
    expect(j2.job_id).toBe(j1.job_id);
    expect((await waitJob(t, j1.job_id)).status).toBe('succeeded');
    expect((await ok(t, 'list_jobs', { kind: 'personalise' })).jobs).toHaveLength(1);
    const stats = async () => (await ok(t, 'find_scenarios', { segment: 'smec' })).scenarios[0].stats;
    const used = (await stats()).times_used;

    // Outcomes count once.
    const outcome = { scenario_id: 'click-and-collect-order-recovery', event: 'demo_shown', date: '2026-10-29', client_request_id: randomUUID() };
    const first = await ok(t, 'record_outcome', outcome);
    const again = await ok(t, 'record_outcome', outcome);
    expect(again.outcome_id).toBe(first.outcome_id);
    expect(again.scenario_stats.outcomes).toBe(first.scenario_stats.outcomes);
    expect((await stats()).times_used).toBe(used);

    // A failed call is not remembered: the same request can be tried again.
    const failing = { workshop_id: 'w_nothing', event: 'demo_shown', date: '2026-10-29', client_request_id: randomUUID() };
    expect(await code(t, 'record_outcome', failing)).toBe('NOT_FOUND');
    expect(await code(t, 'record_outcome', failing)).toBe('NOT_FOUND');
  });
});

describe('demonstration hosting', () => {
  it('counts calls without keeping them, stops a server (410 Gone), extends it again, and finds servers by expiry', { timeout: 300_000 }, async () => {
    const t = person('hoster');
    const pack = await buildPack(t, { customer: 'Nightjar Bank (v2 test)', tpid: 99200010, opportunity: '7-V2TOOLS010' });
    const listed = (await ok(t, 'get_demo_hosting', { workshop_id: pack.workshopId })).servers;
    expect(listed.length).toBeGreaterThan(0);
    const server = listed[0];
    expect(server).toMatchObject({ status: 'running', calls_7d: 0, tpid: 99200010, customer_name: 'Nightjar Bank (v2 test)', workshop_id: pack.workshopId });
    expect(server.server_id).toMatch(/^srv_[0-9a-f]{16}$/);
    expect(server.endpoint_url).not.toContain(server.server_id);
    const pluginTag = pack.plugin.build_tag;
    expect(server.build_tags).toEqual([pluginTag]);

    const { POST } = await import('@/app/mcp/[token]/route');
    const token = server.endpoint_url.split('/').pop()!;
    const ask = (method = 'tools/list') => POST(
      new Request(server.endpoint_url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method }) }),
      { params: Promise.resolve({ token }) },
    );
    for (let i = 0; i < 3; i++) expect((await ask()).status).toBe(200);
    const counted = (await ok(t, 'get_demo_hosting', {})).servers.find((s: { server_id: string }) => s.server_id === server.server_id);
    expect(counted.calls_7d).toBe(3);
    expect(Math.abs(Date.now() - Date.parse(counted.last_called_at))).toBeLessThan(60_000);
    // A notification is not a call.
    await POST(new Request(server.endpoint_url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }), { params: Promise.resolve({ token }) });
    expect((await ok(t, 'get_demo_hosting', { workshop_id: pack.workshopId })).servers[0].calls_7d).toBe(3);

    // Counts, never contents.
    await (await import('../mcp/hosting')).flushCalls();
    const { getJson } = await import('../store');
    const { partitionOf } = await import('../identity/session');
    const raw = JSON.stringify(await getJson(`u/${partitionOf(`${TENANT}:hoster`.toLowerCase())}/hosting.json`));
    expect(raw).toContain('"calls"');
    expect(raw).not.toContain('tools/list');

    // Stop: gone at once, and shown as stopped.
    const stopped = (await ok(t, 'set_demo_hosting', { server_id: server.server_id, action: 'stop' })).server;
    expect(stopped.status).toBe('stopped');
    expect((await ask()).status).toBe(410);
    expect((await ok(t, 'get_demo_hosting', { expiring_within_days: 90 })).servers.find((s: { server_id: string }) => s.server_id === server.server_id).status).toBe('stopped');

    // Extend: back for the days asked, however many were left.
    const back = (await ok(t, 'set_demo_hosting', { server_id: server.server_id, action: 'extend', days: 10 })).server;
    expect(back.status).toBe('running');
    expect(Math.abs(Date.parse(back.expires_at) - (Date.now() + 10 * 86_400_000))).toBeLessThan(86_400_000);
    expect((await ask()).status).toBe(200);
    const soon = async (days: number) => (await ok(t, 'get_demo_hosting', { expiring_within_days: days })).servers.map((s: { server_id: string }) => s.server_id);
    expect(await soon(7)).not.toContain(server.server_id);
    expect(await soon(15)).toContain(server.server_id);
    // The default is thirty days, and ninety is the most there is.
    expect(Math.abs(Date.parse((await ok(t, 'set_demo_hosting', { server_id: server.server_id, action: 'extend' })).server.expires_at) - (Date.now() + 30 * 86_400_000))).toBeLessThan(86_400_000);
    expect(Math.abs(Date.parse((await ok(t, 'set_demo_hosting', { server_id: server.server_id, action: 'extend', days: 90 })).server.expires_at) - (Date.now() + 90 * 86_400_000))).toBeLessThan(86_400_000);
    // Someone else's server, and one that does not exist, are the same answer.
    expect(await code(person('hoster-other'), 'set_demo_hosting', { server_id: server.server_id, action: 'stop' })).toBe('NOT_FOUND');
    expect(await code(t, 'set_demo_hosting', { server_id: 'srv_0000000000000000', action: 'stop' })).toBe('NOT_FOUND');
  });
});

describe('jobs', () => {
  it('survive a restart: the stored record answers when no replica holds the job, and a run cut short is reported as such', { timeout: 300_000 }, async () => {
    const t = person('restarter');
    const done = await job(t, 'personalise_scenario', { scenario_id: 'click-and-collect-order-recovery', accounts: [{ customer_name: 'Osprey Retail (v2 test)' }], outputs: ['cowork_plugin'] });
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');

    // No replica holds it any more (once its last record is written: the memory answers a moment before the store does).
    const { shared } = await import('../shared');
    const held = shared('mcp-jobs', () => new Map<string, { writing?: Promise<void> }>());
    await held.get(done.job_id)?.writing;
    held.clear();
    const stored = await ok(t, 'get_job', { job_id: done.job_id });
    expect(stored).toMatchObject({ status: 'succeeded', progress: 100, kind: 'personalise' });
    expect(stored.result.accounts[0].customer_name).toBe('Osprey Retail (v2 test)');
    expect(stored.owner_oid).toBeUndefined();
    expect((await ok(t, 'list_jobs', { kind: 'personalise' })).jobs[0]).toMatchObject({ job_id: done.job_id, status: 'succeeded', has_result: true });

    // A run whose heartbeat stopped was ended by the restart; one that beat a moment ago is still somebody's.
    const { putJson } = await import('../store');
    const { partitionOf } = await import('../identity/session');
    const partition = partitionOf(`${TENANT}:restarter`.toLowerCase());
    const record = (ago: number, suffix: string) => {
      const at = new Date(Date.now() - ago).toISOString();
      const id = `job_${(Date.now() - ago).toString(36).padStart(8, '0')}${suffix}`;
      return { id, body: { job_id: id, kind: 'analysis', owner_oid: 'restarter', workshop_id: 'w_x', status: 'running', progress: 40, step: 'Reading the evidence', created_at: at, started_at: at, beat_at: at } };
    };
    const cut = record(10 * 60_000, 'abcdef012345');
    const fresh = record(5_000, '012345abcdef');
    for (const r of [cut, fresh]) await putJson(`u/${partition}/mcp/jobs/${r.id}.json`, r.body);
    const failed = await ok(t, 'get_job', { job_id: cut.id });
    expect(failed).toMatchObject({ status: 'failed', step: 'Failed', error: { code: 'JOB_FAILED', message: 'This job stopped when the Studio restarted.', remediation: 'Start the step again.' } });
    expect(failed.poll_after_seconds).toBe(0);
    expect((await ok(t, 'get_job', { job_id: fresh.id })).status).toBe('running');
    const statuses = Object.fromEntries((await ok(t, 'list_jobs', { kind: 'analysis' })).jobs.map((j: { job_id: string; status: string }) => [j.job_id, j.status]));
    expect(statuses).toMatchObject({ [cut.id]: 'failed', [fresh.id]: 'running' });

    // Not found is the answer for a malformed id, an unknown id and another person's job alike. The unknown id differs from the real one
    // in its last character, whatever that character is.
    const nextTo = done.job_id.replace(/.$/, (c: string) => (c === '0' ? '1' : '0'));
    for (const id of ['job_1', 'x', `job_00000000${'0'.repeat(12)}`, nextTo]) expect(await code(t, 'get_job', { job_id: id }), id).toBe('NOT_FOUND');
    expect(await code(person('restarter-other'), 'get_job', { job_id: done.job_id })).toBe('NOT_FOUND');
    expect(await code(person('restarter-other'), 'get_job', { job_id: cut.id })).toBe('NOT_FOUND');
  });

  it('lists the newest first, and by kind, status, workshop, account and time', { timeout: 300_000 }, async () => {
    const t = person('lister');
    const pack = await withSkills(t, 'Plover Bank (v2 test)', { tpid: 99200020 });
    const jobs = (await ok(t, 'list_jobs', {})).jobs as { kind: string; status: string; created_at: string; workshop_id: string; tpid?: number; customer_name?: string }[];
    expect(jobs.map((j) => j.kind)).toEqual(['forge', 'analysis']);
    expect(jobs.map((j) => j.created_at)).toEqual([...jobs.map((j) => j.created_at)].sort().reverse());
    expect(jobs[0]).toMatchObject({ workshop_id: pack.workshopId, tpid: 99200020, customer_name: 'Plover Bank (v2 test)', status: 'succeeded' });
    const count = async (args: Record<string, unknown>) => (await ok(t, 'list_jobs', args)).jobs.length;
    expect(await count({ kind: 'analysis' })).toBe(1);
    expect(await count({ status: 'failed' })).toBe(0);
    expect(await count({ workshop_id: pack.workshopId })).toBe(2);
    expect(await count({ tpid: 99200020 })).toBe(2);
    expect(await count({ tpid: 1 })).toBe(0);
    expect(await count({ since: new Date(Date.now() + 60_000).toISOString() })).toBe(0);
    expect(await count({ since: new Date(Date.now() - 3_600_000).toISOString() })).toBe(2);
    expect(await count({ limit: 1 })).toBe(1);
  });
});

describe('features that are off, and the status the connector reports', () => {
  it('answers FEATURE_DISABLED for OneDrive delivery, with the way round it', async () => {
    const r = await call(person('status'), 'deliver_artifacts', { artifact_ids: ['art_000000000000000000'] });
    expect(r.isError).toBe(true);
    expect(r.structuredContent.error).toMatchObject({ code: 'FEATURE_DISABLED', remediation: expect.stringMatching(/download links/) });
    expect((await ok(person('status'), 'get_studio_status')).features).toMatchObject({ onedrive_delivery: false });
  });

  it('reports the limits the person can rely on, and what the studio is called', async () => {
    const s = await ok(person('status'), 'get_studio_status');
    expect(s.limits).toEqual({ max_evidence_mb: 25, max_files_per_call: 8, inline_max_mb: 2, max_image_mb: 20, tool_call_seconds: 30, max_accounts_per_personalise: 50 });
    expect(s.quotas).toMatchObject({ calls_per_minute: expect.any(Number), concurrent_jobs: 3, active_jobs: 0 });
    expect(s.user).toMatchObject({ tenant_id: TENANT });
    expect(s.web_url).toBe('https://studio.test/');
  });
});

describe('contract 2.5.0: a file larger than the inline limit comes back in parts', () => {
  it('lists the parts with their sha256, returns each as an embedded resource, and the parts join into the file', { timeout: 300_000 }, async () => {
    const t = person('parts');
    const pack = await withSkills(t, 'Kappa Bank (parts test)');
    const exported = await job(t, 'export_cowork_plugin', { workshop_id: pack.workshopId, audience: 'internal', version: '1.0.0' });
    expect(exported.status, JSON.stringify(exported.error)).toBe('succeeded');
    const art = exported.result.artifact as { artifact_id: string; bytes: number; sha256: string; file_name: string };
    const whole = await artifactFile(t, art.artifact_id);
    const size = 4096;
    const count = Math.ceil(art.bytes / size);
    expect(count).toBeGreaterThan(2);
    const limit = mcpConfig().limits.inline_max_mb;
    // Each part leaves 1 KB of the inline limit for the ZIP it comes in (contract 2.10.0).
    mcpConfig().limits.inline_max_mb = (size + 1024) / 1048576;
    try {
      const got = await call(t, 'get_artifact', { artifact_id: art.artifact_id });
      expect(got.isError).toBe(false);
      const s = got.structuredContent;
      expect(s).toMatchObject({ inline: false, next_step: expect.stringContaining(`part 1, then part 2, and so on to ${count}, one at a time`) });
      expect(s.parts).toHaveLength(count);
      expect(s.parts.reduce((sum: number, p: { bytes: number }) => sum + p.bytes, 0)).toBe(art.bytes);
      // The parts as one argument for the plugin's script, so that nothing is copied figure by figure.
      expect(s.parts_arg).toBe(s.parts.map((p: { sha256: string; bytes: number }) => `${p.sha256}:${p.bytes}`).join(','));
      expect(got.content.map((c) => c.type)).toEqual(['text', 'resource_link']);

      const second = await call(t, 'get_artifact', { artifact_id: art.artifact_id, part: 2 });
      // Contract 2.10.0: the part comes as a ZIP holding it, which Copilot Cowork keeps (it drops a part sent as raw bytes).
      const zipped = Buffer.from(second.content[1].resource.blob, 'base64');
      // No larger than the inline limit, the size Cowork is known to keep.
      expect(zipped.length).toBeLessThanOrEqual(size + 1024);
      expect(second.structuredContent.part).toEqual({ part: 2, of: count, offset: size, bytes: size, sha256: s.parts[1].sha256, file_name: `${art.file_name}.part2of${count}`,
        zip: { file_name: `${art.file_name}.part2of${count}.zip`, bytes: zipped.length, sha256: createHash('sha256').update(zipped).digest('hex') } });
      expect(second.structuredContent.next_step).toBe(`Ask for part 3 of ${count} next, with the same artifact_id.`);
      expect(second.structuredContent.parts_arg).toBeUndefined();
      expect(second.content[1]).toEqual({ type: 'resource', resource: { uri: expect.stringMatching(/\.part2of\d+\.zip$/), mimeType: 'application/zip', blob: expect.any(String) } });
      const entries = Object.values((await JSZip.loadAsync(zipped)).files);
      expect(entries.map((f) => f.name)).toEqual([`${art.file_name}.part2of${count}`]);
      expect((await entries[0]!.async('nodebuffer')).equals(whole.subarray(size, 2 * size))).toBe(true);
      // The same part is the same ZIP every time, so that its figures hold between calls.
      expect((await call(t, 'get_artifact', { artifact_id: art.artifact_id, part: 2 })).content[1].resource.blob).toBe(second.content[1].resource.blob);
      // The last part says the file is complete and carries what joins it.
      const last = (await call(t, 'get_artifact', { artifact_id: art.artifact_id, part: count })).structuredContent;
      expect(last.next_step).toMatch(new RegExp(`^That was the last part\\. Join the ${count} parts in order into .+ \\(sha256 ${art.sha256}, ${art.bytes} bytes\\)`));
      expect(last.parts_arg).toBe(s.parts_arg);
      // A client that cannot follow the link joins the parts into the very file.
      expect((await artifactFile(t, art.artifact_id)).equals(whole)).toBe(true);
      expect(await code(t, 'get_artifact', { artifact_id: art.artifact_id, part: count + 1 })).toBe('VALIDATION_FAILED');
      expect(await code(t, 'get_artifact', { artifact_id: art.artifact_id, part: 0 })).toBe('VALIDATION_FAILED');
    } finally { mcpConfig().limits.inline_max_mb = limit; }

    // A small file asked for without its content is a single part.
    const plain = await ok(t, 'get_artifact', { artifact_id: art.artifact_id, inline: false });
    expect(plain).toMatchObject({ inline: false, parts: [{ part: 1, offset: 0, bytes: art.bytes, sha256: art.sha256 }] });
  });

  it('sends Copilot Cowork every file as ZIP parts unless it is asked for inline; another client still gets a ZIP or Office file whole', async () => {
    const t = person('parts-kinds');
    const pk = packagedAll().find((x) => x.files.page && x.files.skill && x.files.page.bytes <= mcpConfig().limits.inline_max_mb * 1048576 - 1024)!;
    const page = packagedArtifactId(pk.skill, 'page');
    const html = await ok(t, 'get_artifact', { artifact_id: page });
    expect(html).toMatchObject({ inline: false, artifact: { mime_type: 'text/html' }, parts: [{ part: 1, offset: 0 }] });
    expect(html.next_step).toMatch(/^Copilot Cowork does not keep a web page that a connector sends as it is, so it comes as a ZIP\. Call get_artifact again with part 1/);
    const one = await call(t, 'get_artifact', { artifact_id: page, part: 1 });
    expect(one.content[1].resource).toMatchObject({ mimeType: 'application/zip', uri: expect.stringMatching(/\.html\.part1of1\.zip$/) });
    // Whole, from the parts, it is the very page; asked for inline (as the scenarios app does), it comes whole as it is.
    const whole = await artifactFile(t, page);
    expect(createHash('sha256').update(whole).digest('hex')).toBe(html.artifact.sha256);
    const asked = await call(t, 'get_artifact', { artifact_id: page, inline: true });
    expect(asked.structuredContent).toMatchObject({ inline: true, next_step: expect.stringContaining('call get_artifact again with inline: false') });
    expect(Buffer.from(asked.content.find((c) => c.type === 'resource').resource.blob, 'base64').equals(whole)).toBe(true);
    // To Cowork even a ZIP (the packaged skill) comes as a ZIP part: Cowork has not always kept a whole file (2.11.1).
    const skillId = packagedArtifactId(pk.skill, 'skill');
    const skill = await call(t, 'get_artifact', { artifact_id: skillId });
    expect(skill.structuredContent).toMatchObject({ inline: false, parts: [{ part: 1 }] });
    expect(skill.structuredContent.next_step).toMatch(/^Copilot Cowork reliably keeps only the ZIPs a connector sends, so every file comes as a ZIP holding it\. Call get_artifact again with part 1/);
    expect(skill.content.some((c) => c.type === 'resource')).toBe(false);
    // Another client gets the ZIP whole, as before; a web page still comes in parts.
    const other = { 'user-agent': 'another-mcp-client/1.0' };
    const direct = await call(t, 'get_artifact', { artifact_id: skillId }, other);
    expect(direct.structuredContent).toMatchObject({ inline: true });
    expect(direct.content.find((c) => c.type === 'resource').resource.mimeType).toBe('application/zip');
    expect((await call(t, 'get_artifact', { artifact_id: page }, other)).structuredContent).toMatchObject({ inline: false, parts: [{ part: 1 }] });
  });
});

describe('the test signing keys', () => {
  it('are refused wherever real data could be: production, and every deployed environment', () => {
    vi.stubEnv('MCP_TEST_JWKS_FILE', 'C:\\dev\\jwks.json');
    try {
      expect(() => assertTestKeysAllowed()).not.toThrow();
      vi.stubEnv('NODE_ENV', 'production');
      expect(() => assertTestKeysAllowed()).toThrow(/production or deployed/);
      vi.stubEnv('NODE_ENV', 'test');
      for (const marker of ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST']) {
        vi.stubEnv(marker, '1');
        expect(() => assertTestKeysAllowed(), marker).toThrow(/Refusing to start/);
        vi.stubEnv(marker, '');
      }
      vi.stubEnv('MCP_TEST_JWKS_FILE', '');
      vi.stubEnv('NODE_ENV', 'production');
      expect(() => assertTestKeysAllowed()).not.toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
