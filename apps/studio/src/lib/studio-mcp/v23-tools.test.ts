import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bundledCatalogText } from '../scenario-library/testing';
import { mcpConfig } from './config';
import { call, evidenceBatch, job, newKeys, ok, ORIGIN, personToken, prepareEnvironment, rpc, serveJwks, unzipOne } from './testing';

// The service owner is named the way the access policy names them: by email (STUDIO_ADMINS adds to platform_admins).
prepareEnvironment({ STUDIO_ADMINS: 'workspace-owner@contoso.com' });
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const code = async (token: string, name: string, args: Record<string, unknown>) => (await call(token, name, args)).structuredContent.error?.code as string | undefined;
const OWNER = 'workspace-owner', COLLEAGUE = 'ws-colleague', OTHER = 'ws-other';

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterAll(() => vi.unstubAllGlobals());

describe('contract 2.3.0: service owners work in anyone\'s workspace', () => {
  let processId = '', workshopId = '';
  beforeAll(async () => {
    const t = person(COLLEAGUE);
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Heron Mutual (any workspace test)', process_name: 'Claims triage' });
    processId = proc.process_id;
    workshopId = (await ok(t, 'create_workshop', { process_id: processId, title: 'Discovery session' })).workshop_id;
    await ok(person(OTHER), 'get_studio_status');
  }, 120_000);

  it('says who may, and finds a colleague\'s workshop, process and its files by their IDs', { timeout: 120_000 }, async () => {
    const owner = person(OWNER);
    const status = await ok(owner, 'get_studio_status');
    expect(status.features.any_workspace).toBe(true);
    expect(status.capabilities).toEqual(expect.arrayContaining(['any_workspace', 'cowork_scenarios']));
    expect((await ok(person(COLLEAGUE), 'get_studio_status')).features.any_workspace).toBe(false);

    const seen = await ok(owner, 'get_workshop', { workshop_id: workshopId });
    expect(seen).toMatchObject({ workshop_id: workshopId, customer_name: 'Heron Mutual (any workspace test)' });
    // What the owner adds lands in the colleague's workspace.
    const added = await ok(owner, 'add_evidence', { workshop_id: workshopId, items: (await evidenceBatch()).slice(0, 1) });
    expect(added.accepted).toBe(1);
    const mine = await ok(person(COLLEAGUE), 'get_workshop', { workshop_id: workshopId, include: ['evidence'] });
    expect(mine.evidence).toHaveLength(1);
    // A second workshop under the colleague's process, by the process ID.
    const second = await ok(owner, 'create_workshop', { process_id: processId, title: 'Follow-up session' });
    const listed = await ok(person(COLLEAGUE), 'find_customer_processes', { customer_name: 'Heron Mutual' });
    expect(listed.processes[0].workshops.map((w: { workshop_id: string }) => w.workshop_id)).toEqual(expect.arrayContaining([workshopId, second.workshop_id]));
  });

  it('runs a job in the colleague\'s workspace that the owner follows as their own', { timeout: 180_000 }, async () => {
    const owner = person(OWNER);
    const done = await job(owner, 'analyse_workshop', { workshop_id: workshopId, depth: 'quick' });
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    expect(done.workshop_id).toBe(workshopId);
    const jobs = await ok(owner, 'list_jobs', { workshop_id: workshopId });
    expect(jobs.jobs.map((j: { job_id: string }) => j.job_id)).toContain(done.job_id);
    // The analysis is in the colleague's workshop.
    const after = await ok(person(COLLEAGUE), 'get_workshop', { workshop_id: workshopId, include: ['analysis'] });
    expect(after.analysis).toBeTruthy();
  });

  it('works in a named colleague\'s workspace with as_user', { timeout: 120_000 }, async () => {
    const owner = person(OWNER);
    const found = await ok(owner, 'find_customer_processes', { customer_name: 'Heron Mutual', as_user: `${COLLEAGUE}@contoso.com` });
    expect(found.processes.map((p: { process_id: string }) => p.process_id)).toContain(processId);
    // Not in the owner's own workspace.
    expect((await ok(owner, 'find_customer_processes', { customer_name: 'Heron Mutual' })).processes).toEqual([]);
    const made = await ok(owner, 'create_customer_process', { customer_name: 'Osprey Freight (as_user test)', process_name: 'Customs filings', as_user: `${COLLEAGUE.toUpperCase()}@CONTOSO.COM` });
    const theirs = await ok(person(COLLEAGUE), 'find_customer_processes', { customer_name: 'Osprey Freight' });
    expect(theirs.processes.map((p: { process_id: string }) => p.process_id)).toContain(made.process_id);
    expect(await code(owner, 'find_customer_processes', { customer_name: 'x', as_user: 'nobody-here@contoso.com' })).toBe('NOT_FOUND');
  });

  it('refuses as_user to anyone else, and keeps colleagues\' work out of their reach', { timeout: 60_000 }, async () => {
    const other = person(OTHER);
    expect(await code(other, 'find_customer_processes', { customer_name: 'Heron Mutual', as_user: `${COLLEAGUE}@contoso.com` })).toBe('FORBIDDEN');
    expect(await code(other, 'get_workshop', { workshop_id: workshopId })).toBe('NOT_FOUND');
    expect(await code(other, 'add_evidence', { workshop_id: workshopId, items: (await evidenceBatch()).slice(0, 1) })).toBe('NOT_FOUND');
    // Tools that read only the caller's own records take no as_user.
    expect(await code(person(OWNER), 'get_job', { job_id: 'job_00000000000000000000', as_user: `${COLLEAGUE}@contoso.com` })).toBe('VALIDATION_FAILED');
  });
});

describe('contract 2.3.0, since 2.16.0 the Copilot Cowork scenario library', () => {
  const t = () => person('scenarios-user');
  const APP = 'ui://reimagination-studio/cowork-scenarios.html';
  const skills = () => (JSON.parse(bundledCatalogText()) as { skills: { skill: string; scenario_id: string }[] }).skills;
  // find_scenarios searches the Studio's own scenario library too, which is prepared when the server starts; the tests do the same first.
  beforeAll(async () => { await (await import('./library')).ensureLibrary(); }, 600_000);

  it('declares the app: a resource, the tool that opens it, and the tools only the app calls', async () => {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }, t());
    expect(init.body.result.capabilities).toMatchObject({ resources: { listChanged: false }, extensions: { 'io.modelcontextprotocol/ui': {} } });
    // No forms declared, so no session.
    expect(init.headers.get('mcp-session-id')).toBeNull();
    const tools = (await rpc('tools/list', {}, t())).body.result.tools as { name: string; _meta?: { ui?: { resourceUri?: string; visibility?: string[] } } }[];
    const by = (n: string) => tools.find((x) => x.name === n)!;
    expect(by('browse_cowork_scenarios')._meta?.ui?.resourceUri).toBe(APP);
    expect(by('list_cowork_scenarios')._meta?.ui?.visibility).toEqual(['app']);
    expect(by('get_cowork_media')._meta?.ui?.visibility).toEqual(['app']);
    expect(by('get_cowork_scenario')._meta?.ui?.visibility).toEqual(['model', 'app']);
    const listed = (await rpc('resources/list', {}, t())).body.result.resources;
    expect(listed).toEqual([expect.objectContaining({ uri: APP, mimeType: 'text/html;profile=mcp-app' }), expect.objectContaining({ uri: 'ui://reimagination-studio/studio-setup.html' }),
      expect.objectContaining({ uri: 'ui://reimagination-studio/studio-start.html' }), expect.objectContaining({ uri: 'ui://reimagination-studio/pipeline-proposal.html' })]);
    const read = (await rpc('resources/read', { uri: APP }, t())).body.result.contents[0];
    expect(read).toMatchObject({ uri: APP, mimeType: 'text/html;profile=mcp-app' });
    expect(read.text).toMatch(/^<!doctype html>/);
    expect(read.text).toContain('Copilot Cowork scenario library');
    expect(read).not.toHaveProperty('blob');
    expect(read._meta.ui.csp).toEqual({ connectDomains: [ORIGIN], resourceDomains: [ORIGIN] });
    expect((await rpc('resources/read', { uri: 'ui://nope.html' }, t())).body.error.code).toBe(-32002);
  });

  it('opens the library with the skills for the app and a sentence for the model, under 64 KiB', async () => {
    const r = await call(t(), 'browse_cowork_scenarios', { industry: 'insurance' });
    expect(r.isError).toBe(false);
    expect(r.structuredContent.open).toEqual({ view: 'industry', id: 'insurance' });
    expect(r.structuredContent.skills).toHaveLength(skills().length);
    expect(r.structuredContent.industries).toHaveLength(13);
    expect(r.structuredContent.functions).toHaveLength(8);
    expect(r.content[0].text).toMatch(new RegExp(`^The Copilot Cowork scenario library is open at Insurance: ${skills().length} ready-made skills across 13 industries`));
    expect(r.content[0].text).toContain('skill policy-renewal-pack');
    // Cowork pushes a result to the app only up to 64 KiB.
    expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThan(64 * 1024);
    const listed = await call(t(), 'list_cowork_scenarios', {});
    expect(listed.structuredContent.skills).toHaveLength(skills().length);
    expect(Buffer.byteLength(JSON.stringify(listed))).toBeLessThan(64 * 1024);
    // At a skill, by its name, an earlier name, or the scenario_id the catalogue gives it.
    expect((await ok(t(), 'browse_cowork_scenarios', { skill: 'client-call-preparation-and-report' })).open).toEqual({ view: 'skill', id: 'client-call-preparation-and-follow-up' });
    expect((await ok(t(), 'browse_cowork_scenarios', { scenario_id: 'monthly-p-and-l-variance-commentary' })).open).toEqual({ view: 'skill', id: 'prepare-monthly-pnl-variance' });
    expect((await ok(t(), 'browse_cowork_scenarios', { function: 'finance', query: 'variance' })).open).toEqual({ view: 'function', id: 'finance' });
    expect(await code(t(), 'browse_cowork_scenarios', { industry: 'nowhere' })).toBe('VALIDATION_FAILED');
  });

  it('reads a skill with signed links to its files, which the library route serves, and its files as artifacts', async () => {
    const s = await ok(t(), 'get_cowork_scenario', { scenario_id: 'monthly-p-and-l-variance-commentary', include: ['readme'] });
    expect(s).toMatchObject({ skill: 'prepare-monthly-pnl-variance', prompt: 'Help me write my monthly P&L variance commentary', persona: 'FP&A analyst',
      industry: { id: 'financial-services', name: 'Financial services' }, function: { group: { id: 'finance' } } });
    expect(s.tasks).toHaveLength(4);
    expect(s.readme).toContain('What a good run finds');
    expect(s.files.map((f: { artifact_id: string }) => f.artifact_id)).toContain('lib_prepare-monthly-pnl-variance__skill');
    const { GET } = await import('@/app/api/scenarios/library/[skill]/[file]/route');
    const fetchFile = async (url: string) => {
      const u = new URL(url);
      const [, , , , skill, file] = u.pathname.split('/');
      return GET(new Request(u), { params: Promise.resolve({ skill: skill!, file: file! }) });
    };
    const zip = await fetchFile(s.links.skill);
    expect(zip.status).toBe(200);
    expect(zip.headers.get('content-type')).toBe('application/zip');
    expect(zip.headers.get('content-disposition')).toContain('filename="prepare-monthly-pnl-variance.zip"');
    const download = s.files.find((f: { artifact_id: string }) => f.artifact_id === 'lib_prepare-monthly-pnl-variance__samples');
    expect((await fetchFile(download.download_url)).status).toBe(200);
    // A link that was changed, or that names another file, is refused.
    expect((await fetchFile(s.links.poster.replace('sig=', 'sig=x'))).status).toBe(403);
    expect((await fetchFile(s.links.poster.replace('/poster.png', '/movie.html'))).status).toBe(403);
    // Old callers' parts are accepted and ignored.
    expect((await ok(t(), 'get_cowork_scenario', { skill: 'prepare-monthly-pnl-variance', include: ['film', 'media'] })).skill).toBe('prepare-monthly-pnl-variance');
    expect(await code(t(), 'get_cowork_scenario', { skill: 'no-such-skill' })).toBe('NOT_FOUND');
    expect(await code(t(), 'get_cowork_scenario', {})).toBe('VALIDATION_FAILED');
  });

  it('delivers a library file with get_artifact, whole or in parts, and through get_cowork_media for the app', async () => {
    const whole = await call(t(), 'get_artifact', { artifact_id: 'lib_board-and-committee-papers__poster', inline: true });
    expect(whole.structuredContent).toMatchObject({ inline: true, artifact: { artifact_id: 'lib_board-and-committee-papers__poster', mime_type: 'image/png' } });
    expect(whole.structuredContent.artifact.download_url).toContain('/api/scenarios/library/board-and-committee-papers/poster.png?exp=');
    const blob = Buffer.from(whole.content.find((c: { type: string }) => c.type === 'resource').resource.blob, 'base64');
    expect(blob.subarray(1, 4).toString()).toBe('PNG');
    const listed = await ok(t(), 'get_artifact', { artifact_id: 'lib_board-and-committee-papers__skill', inline: false });
    expect(listed).toMatchObject({ inline: false, parts: [{ part: 1 }] });
    const parts: Buffer[] = [];
    for (let offset = 0, done = false; !done;) {
      const p = await ok(t(), 'get_cowork_media', { kind: 'library', name: 'board-and-committee-papers/movie.html', offset });
      parts.push(Buffer.from(p.data, 'base64'));
      expect(p.bytes).toBeLessThanOrEqual(384 * 1024);
      offset = p.next_offset;
      done = p.done;
    }
    expect(Buffer.concat(parts).toString()).toContain('Cowork demo: board-and-committee-papers');
    expect(await code(t(), 'get_cowork_media', { kind: 'library', name: 'board-and-committee-papers/secrets.txt' })).toBe('NOT_FOUND');
    expect(await code(t(), 'get_cowork_media', { kind: 'library', name: '../catalog.json' })).toBe('VALIDATION_FAILED');
    expect(await code(t(), 'get_artifact', { artifact_id: 'lib_no-such-skill__skill' })).toBe('NOT_FOUND');
  });

  it('finds the library\'s skills that fit a request, and says what to do with the closest', async () => {
    const found = await ok(t(), 'find_scenarios', { query: 'monthly P&L variance commentary', persona_role: 'FP&A analyst', limit: 5 });
    expect(found.cowork_scenarios[0]).toMatchObject({ skill: 'prepare-monthly-pnl-variance', scenario_id: 'monthly-p-and-l-variance-commentary', fit: 'close' });
    expect(found.best_fit).toMatchObject({ source: 'cowork', skill: 'prepare-monthly-pnl-variance', fit: 'close' });
    expect(found.next_step).toContain('browse_cowork_scenarios with skill prepare-monthly-pnl-variance');
    const none = await ok(t(), 'find_scenarios', { query: 'quantum telescope calibration', limit: 5 });
    expect(none.best_fit).toBeNull();
    expect(none.next_step).toMatch(/^Nothing in the Studio's scenario library or the Copilot Cowork scenario library fits/);
  });

  it('can recover the original library ZIP if Cowork does not save the wrapped part', async () => {
    const scenario = await ok(t(), 'get_cowork_scenario', { skill: 'prepare-monthly-pnl-variance' });
    for (const key of ['skill', 'samples']) {
      const artifact_id = `lib_${scenario.skill}__${key}`;
      const part = await call(t(), 'get_artifact', { artifact_id, part: 1 });
      const retry = part.structuredContent.if_not_saved;
      expect(retry).toEqual({ artifact_id, inline: true });
      const original = await call(t(), 'get_artifact', retry);
      expect(original.structuredContent.artifact.sha256).toBe(part.structuredContent.artifact.sha256);
      const raw = Buffer.from(original.content.find((c) => c.type === 'resource').resource.blob, 'base64');
      expect(raw).toEqual(await unzipOne(Buffer.from(part.content[1].resource.blob, 'base64')));
    }
    const movie = await ok(t(), 'get_artifact', { artifact_id: `lib_${scenario.skill}__movie`, part: 1 });
    expect(movie).not.toHaveProperty('if_not_saved');
  });

  it('prepares a demo for an organisation from a skill: the brief\'s inputs and the evidence file, attached', async () => {
    const r = await call(t(), 'prepare_cowork_demo', {
      skill: 'prepare-monthly-pnl-variance', customer_name: 'Contoso Bank', persona_role: 'Group FP&A lead',
      notes: 'Close takes nine days; forty cost centres.', look_in_microsoft_365: false,
    });
    expect(r.isError).toBe(false);
    const plan = r.structuredContent;
    expect(plan).toMatchObject({ status: 'ready', scenario: { skill: 'prepare-monthly-pnl-variance' }, customer: { customer_name: 'Contoso Bank', persona_role: 'Group FP&A lead', look_in_microsoft_365: false } });
    expect(plan.brief_inputs).toMatchObject({ process: 'Monthly P&L variance commentary', skill: 'prepare-monthly-pnl-variance', persona: 'Group FP&A lead' });
    expect(plan.evidence_file).toMatchObject({ kind: 'document', classification: 'general', file_name: 'Reference scenario - monthly-p-l-variance-commentary.md' });
    expect(plan.evidence_file.content).toContain('## For Contoso Bank');
    expect(plan.next_steps.join(' ')).toContain('reimagination-studio-build-demo');
    // The model reads the plan without the file's body, which comes with the result as a file.
    expect(r.content[0].text).not.toContain('## For Contoso Bank');
    expect(r.content[1]).toMatchObject({ type: 'resource', resource: { mimeType: 'text/markdown', text: plan.evidence_file.content } });
    expect(await code(t(), 'prepare_cowork_demo', { skill: 'prepare-monthly-pnl-variance', customer_name: 'Contoso', notes: 'Ask jane.doe@contoso.com' })).toBe('VALIDATION_FAILED');
    expect(await code(t(), 'prepare_cowork_demo', { customer_name: 'Contoso' })).toBe('VALIDATION_FAILED');
  });

  it('asks for the organisation in a form, by input request, from a client that sends its capabilities with the call', async () => {
    const caps = { _meta: { 'io.modelcontextprotocol/clientCapabilities': { elicitation: { form: {} } } } };
    const plain = await ok(t(), 'prepare_cowork_demo', { scenario_id: 'client-call-preparation-and-follow-up' });
    expect(plain).toMatchObject({ status: 'needs_input', missing: ['customer_name'], scenario: { skill: 'client-call-preparation-and-follow-up' } });
    const first = await rpc('tools/call', { name: 'prepare_cowork_demo', arguments: { skill: 'client-call-preparation-and-follow-up' }, ...caps }, t());
    expect(first.body.result.resultType).toBe('input_required');
    const form = first.body.result.inputRequests.demo;
    expect(form).toMatchObject({ method: 'elicitation/create', params: { mode: 'form', requestedSchema: { type: 'object', required: ['customer_name'] } } });
    expect(Object.keys(form.params.requestedSchema.properties)).toHaveLength(5);
    expect(form.params.requestedSchema.properties.persona_role.default).toBe('Relationship manager');
    expect(form.params.requestedSchema.properties.look_in_microsoft_365.default).toBe(false);
    const answered = await rpc('tools/call', {
      name: 'prepare_cowork_demo', arguments: { skill: 'client-call-preparation-and-follow-up' }, ...caps,
      inputResponses: { demo: { action: 'accept', content: { customer_name: 'Fabrikam Bank', persona_role: 'Relationship manager', stage: 'post_workshop', look_in_microsoft_365: true } } },
    }, t());
    expect(answered.body.result.resultType).toBe('complete');
    expect(answered.body.result.structuredContent).toMatchObject({ status: 'ready', customer: { customer_name: 'Fabrikam Bank', stage: 'post_workshop', look_in_microsoft_365: true } });
    const declined = await rpc('tools/call', { name: 'prepare_cowork_demo', arguments: { skill: 'client-call-preparation-and-follow-up' }, ...caps, inputResponses: { demo: { action: 'decline' } } }, t());
    expect(declined.body.result.structuredContent).toMatchObject({ status: 'declined', changed: false });
  });
  it('asks for the organisation in a form on an event stream, for a client that declared forms at initialize', { timeout: 30_000 }, async () => {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: { elicitation: {} }, clientInfo: { name: 'cowork-like', version: '1' } }, t());
    const session = init.headers.get('mcp-session-id')!;
    expect(session).toMatch(/^e\./);
    const { POST } = await import('@/app/api/mcp/route');
    const post = (body: unknown) => POST(new Request(`${ORIGIN}/api/mcp`, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${t()}`, 'mcp-session-id': session, 'mcp-protocol-version': '2025-06-18' },
    }));
    const res = await post({ jsonrpc: '2.0', id: 41, method: 'tools/call', params: { name: 'prepare_cowork_demo', arguments: { scenario_id: 'kyc-refresh-and-client-due-diligence-file' } } });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const nextEvent = async () => {
      for (;;) {
        const at = buffer.indexOf('\n\n');
        if (at >= 0) { const block = buffer.slice(0, at); buffer = buffer.slice(at + 2); const data = block.split('\n').find((l) => l.startsWith('data: ')); if (data) return JSON.parse(data.slice(6)); continue; }
        const { value, done } = await reader.read();
        if (done) throw new Error('the stream ended');
        buffer += decoder.decode(value, { stream: true });
      }
    };
    const ask = await nextEvent();
    expect(ask).toMatchObject({ jsonrpc: '2.0', method: 'elicitation/create', params: { requestedSchema: { required: ['customer_name'] } } });
    // Titled single-select lists arrived in 2025-11-25; this client speaks 2025-06-18.
    expect(ask.params.requestedSchema.properties.stage.enumNames).toHaveLength(2);
    const ack = await post({ jsonrpc: '2.0', id: ask.id, result: { action: 'accept', content: { customer_name: 'Northwind Bank' } } });
    expect(ack.status).toBe(202);
    const result = await nextEvent();
    expect(result).toMatchObject({ jsonrpc: '2.0', id: 41, result: { isError: false, structuredContent: { status: 'ready', customer: { customer_name: 'Northwind Bank', stage: 'pre_workshop', look_in_microsoft_365: false } } } });
  });
});
