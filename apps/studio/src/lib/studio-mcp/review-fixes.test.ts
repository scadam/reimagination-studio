import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FOUND } from '../export/scenario';
import { CONTRACT, mcpConfig } from './config';
import { deckText } from '../deck/package';
import { artifactFile, artifactZip, b64, buildPack, call, canvas, evidenceBatch, job, newKeys, ok, personToken, prepareEnvironment, serveJwks, userOf, type Pack } from './testing';

// What an independent review of the connector found, kept as tests: each of these once went wrong.
prepareEnvironment();
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const DAY = 86_400_000;
const picture = (colour: string) => sharp({ create: { width: 320, height: 180, channels: 3, background: colour } }).png().toBuffer();
const decks = async (t: string, buildTag: string) => ((await ok(t, 'find_artifacts', { build_tag: buildTag })).artifacts as { kind: string; version: number; artifact_id: string }[]).filter((a) => a.kind === 'presentation');

/** A process with its account, a workshop with evidence, and a quick analysis: what building servers or a deck needs. */
async function analysed(t: string, o: { customer: string; title: string; account?: Record<string, unknown> }): Promise<string> {
  const proc = await ok(t, 'create_customer_process', { customer_name: o.customer, process_name: 'Supplier onboarding and enhanced due diligence', industry: 'Banking', ...(o.account ? { account: o.account } : {}) });
  const ws = await ok(t, 'create_workshop', { process_id: proc.process_id, title: o.title, task_canvases: [canvas()] });
  await ok(t, 'add_evidence', { workshop_id: ws.workshop_id, items: await evidenceBatch() });
  const done = await job(t, 'analyse_workshop', { workshop_id: ws.workshop_id, depth: 'quick' });
  expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
  return ws.workshop_id;
}

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await (await import('./library')).ensureLibrary();
}, 600_000);
afterAll(() => vi.unstubAllGlobals());

describe('a hosted demonstration server', () => {
  const t = person('hosting-fixes');
  let pack: Pack;
  beforeAll(async () => { pack = await buildPack(t, { customer: 'Wren Bank (review test)', tpid: 99400001, opportunity: '7-REVIEW0001' }); }, 300_000);
  const hosted = async () => (await ok(t, 'get_demo_hosting', { workshop_id: pack.workshopId })).servers[0];
  const ask = async (url: string) => {
    const { POST } = await import('@/app/mcp/[token]/route');
    return POST(new Request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), { params: Promise.resolve({ token: url.split('/').pop()! }) });
  };

  it('counts the calls of a real client, and not those of the Studio\'s own Try panel', async () => {
    const server = await hosted();
    const { tryTool } = await import('../mcp/servers');
    for (let i = 0; i < 3; i++) await tryTool(server.endpoint_url.split('/').pop()!, pack.server.tools[0], {});
    expect((await hosted()).calls_7d).toBe(0);
    expect((await ask(server.endpoint_url)).status).toBe(200);
    expect((await hosted()).calls_7d).toBe(1);
  });

  it('is neither taken down nor shortened by asking for a package, which an organisation\'s plugin may point to', async () => {
    const before = await hosted();
    expect(before.status).toBe('running');
    const asked = await job(t, 'build_mcp_servers', { workshop_id: pack.workshopId, hosting: 'package', hosting_days: 1 });
    expect(asked.status, JSON.stringify(asked.error)).toBe('succeeded');
    expect(asked.result.built).toHaveLength(1);
    expect(asked.result.built[0]).toMatchObject({ data: 'synthetic', package_artifact_id: expect.any(String) });
    expect(asked.result.built[0].endpoint_url).toBeUndefined();
    expect(await hosted()).toMatchObject({ server_id: before.server_id, status: 'running', expires_at: before.expires_at });
    expect((await ask(before.endpoint_url)).status).toBe(200);
  });

  it('is never shortened by building it again or by extending it, only lengthened', async () => {
    const before = await hosted();
    expect(Math.abs(Date.parse(before.expires_at) - (Date.now() + 30 * DAY))).toBeLessThan(DAY);
    const rebuilt = await job(t, 'build_mcp_servers', { workshop_id: pack.workshopId, hosting: 'demo', hosting_days: 3 });
    expect(rebuilt.status, JSON.stringify(rebuilt.error)).toBe('succeeded');
    expect(rebuilt.result.built[0]).toMatchObject({ server_id: before.server_id, expires_at: before.expires_at });
    expect((await hosted()).expires_at).toBe(before.expires_at);
    // Extending counts days from today, and never to an earlier date than the server has.
    expect((await ok(t, 'set_demo_hosting', { server_id: before.server_id, action: 'extend', days: 5 })).server.expires_at).toBe(before.expires_at);
    const longer = (await ok(t, 'set_demo_hosting', { server_id: before.server_id, action: 'extend', days: 60 })).server;
    expect(Math.abs(Date.parse(longer.expires_at) - (Date.now() + 60 * DAY))).toBeLessThan(DAY);
    const again = await job(t, 'build_mcp_servers', { workshop_id: pack.workshopId, hosting: 'demo', hosting_days: 90 });
    expect(Math.abs(Date.parse(again.result.built[0].expires_at) - (Date.now() + 90 * DAY))).toBeLessThan(DAY);
  });

  it('takes the days asked when it is built for the first time, fewer than thirty included', { timeout: 300_000 }, async () => {
    const id = await analysed(t, { customer: 'Teal Bank (review test)', title: 'Servers for a week' });
    const built = await job(t, 'build_mcp_servers', { workshop_id: id, hosting: 'demo', hosting_days: 7 });
    expect(built.status, JSON.stringify(built.error)).toBe('succeeded');
    expect(Math.abs(Date.parse(built.result.built[0].expires_at) - (Date.now() + 7 * DAY))).toBeLessThan(DAY);
  });
});

describe('pictures on a deck', () => {
  const t = person('picture-fixes');
  let pack: Pack;
  beforeAll(async () => { pack = await buildPack(t, { customer: 'Heron Bank (review test)', tpid: 99400002, opportunity: '7-REVIEW0002' }); }, 300_000);

  it('are all kept when the ID the deck job returned is used for each, and the deck stays one deck', async () => {
    const { artifact, image_slots: slots } = pack.deck;
    expect(slots.length).toBeGreaterThanOrEqual(2);
    const first = await ok(t, 'set_presentation_image', { artifact_id: artifact.artifact_id, slot_id: slots[0].slot_id, image: b64(await picture('#7B5CF5')), alt_text: 'The first picture' });
    expect(first.artifact.version).toBe(2);
    const second = await ok(t, 'set_presentation_image', { artifact_id: artifact.artifact_id, slot_id: slots[1].slot_id, image: b64(await picture('#2BA84A')), alt_text: 'The second picture' });
    expect(second.artifact).toMatchObject({ version: 3, build_tag: artifact.build_tag });
    expect(second.slots_remaining).toEqual(slots.slice(2).map((s: { slot_id: string }) => s.slot_id));
    expect((await decks(t, artifact.build_tag)).map((d) => d.version)).toEqual([3]);
    const zip = await artifactZip(t, second.artifact.artifact_id);
    expect(Object.keys(zip.files).filter((n) => n.startsWith('ppt/media/rs-slot-'))).toHaveLength(2);
  });

  it('are all kept when two are placed at the same moment', { timeout: 300_000 }, async () => {
    const made = await job(t, 'create_presentation', { workshop_id: pack.workshopId, style: 'customer_pre_read', variant: 'customer' });
    expect(made.status, JSON.stringify(made.error)).toBe('succeeded');
    const { artifact, image_slots: slots } = made.result;
    const [one, two] = await Promise.all([
      ok(t, 'set_presentation_image', { artifact_id: artifact.artifact_id, slot_id: slots[0].slot_id, image: b64(await picture('#7B5CF5')) }),
      ok(t, 'set_presentation_image', { artifact_id: artifact.artifact_id, slot_id: slots[1].slot_id, image: b64(await picture('#2BA84A')) }),
    ]);
    expect([one.artifact.version, two.artifact.version].sort()).toEqual([2, 3]);
    const newest = await decks(t, artifact.build_tag);
    expect(newest.map((d) => d.version)).toEqual([3]);
    expect(Object.keys((await artifactZip(t, newest[0].artifact_id)).files).filter((n) => n.startsWith('ppt/media/rs-slot-'))).toHaveLength(2);
  });

  it('refuse a description with an identifier or contact details on a deck to share, and change nothing', { timeout: 300_000 }, async () => {
    const made = await job(t, 'create_presentation', { workshop_id: pack.workshopId, style: 'customer_pre_read', variant: 'customer' });
    const { artifact, image_slots: slots } = made.result;
    for (const alt of ['Opportunity 7-REVIEW0002 sponsors this', 'Ask jo.smith@heron.example about it', 'Account 99400002']) {
      const refused = (await call(t, 'set_presentation_image', { artifact_id: artifact.artifact_id, slot_id: slots[0].slot_id, image: b64(await picture('#7B5CF5')), alt_text: alt })).structuredContent.error;
      expect(refused, alt).toMatchObject({ code: 'VALIDATION_FAILED', message: expect.stringMatching(/alternative text/) });
    }
    expect((await decks(t, artifact.build_tag)).map((d) => d.version)).toEqual([1]);
    // A description without them is welcome.
    expect((await ok(t, 'set_presentation_image', { artifact_id: artifact.artifact_id, slot_id: slots[0].slot_id, image: b64(await picture('#7B5CF5')), alt_text: 'A team reviewing a supplier file' })).artifact.version).toBe(2);
  });
});

describe('what a deck to share carries', () => {
  it('is checked in its file name too, which the workshop title is part of', { timeout: 300_000 }, async () => {
    const t = person('title-fixes');
    const id = await analysed(t, { customer: 'Sage Bank (review test)', title: 'Working session 7-REVIEW0003', account: { tpid: 99400003, msx_opportunity_numbers: ['7-REVIEW0003'] } });
    const refused = await job(t, 'create_presentation', { workshop_id: id, style: 'customer_pre_read', variant: 'customer' });
    expect(refused).toMatchObject({ status: 'failed', error: { code: 'VALIDATION_FAILED', message: expect.stringContaining(`file name of the deck to share contains ${FOUND.opportunity}`), remediation: expect.stringMatching(/rename the workshop/) } });
    expect((await ok(t, 'list_artifacts', { workshop_id: id })).artifacts).toEqual([]);
    // Inside the firm the number is allowed to appear.
    const internal = await job(t, 'create_presentation', { workshop_id: id, style: 'workshop', variant: 'internal' });
    expect(internal.status, JSON.stringify(internal.error)).toBe('succeeded');
  });

  it('leaves out an email address or telephone number the Studio wrote, rather than refusing a deck nobody can fix by hand', { timeout: 300_000 }, async () => {
    const t = person('contact-fixes');
    const id = await analysed(t, { customer: 'Teal Bank (review test)', title: 'Supplier onboarding working session' });
    const first = await job(t, 'create_presentation', { workshop_id: id, style: 'customer_pre_read', variant: 'customer' });
    expect(first.status, JSON.stringify(first.error)).toBe('succeeded');
    expect(first.result).not.toHaveProperty('contacts_removed');
    // The demo design's first request, as a model may write it: an address and a number nobody typed, so none of the evidence holds them.
    const { updateWorkshop } = await import('../data');
    await updateWorkshop(await userOf('contact-fixes'), id, (w) => { w.demoKit!.steps[0].ask = 'Send the checked file to onboarding@teal.example and ring +44 20 7946 0000 if it is late'; });
    const made = await job(t, 'create_presentation', { workshop_id: id, style: 'customer_pre_read', variant: 'customer' });
    expect(made.status, JSON.stringify(made.error)).toBe('succeeded');
    expect(made.result.contacts_removed).toMatchObject({
      email_addresses: 1, telephone_numbers: 1, slides: [expect.any(Number)], say: expect.stringMatching(/^The copy to share leaves out 2 contact details on slide \d+: /),
    });
    const text = await deckText(await artifactFile(t, made.result.artifact.artifact_id));
    expect(text).toContain('Send the checked file to [email address] and ring [telephone number] if it is late');
    expect(text).not.toMatch(/onboarding@teal|7946/);
  });
});

describe('what a quick analysis leaves out', () => {
  // Cowork chose a quick analysis for speed, then forged, built servers and made the pre-read: the workshop had no process maps or
  // case, the deck had none of their slides, and nothing had said so.
  it('is said where Cowork reads it: the tool, the job result, the workshop and a deck made after it', { timeout: 300_000 }, async () => {
    const tool = CONTRACT.tools.find((x) => x.name === 'analyse_workshop')!;
    const depth = (tool.inputSchema.properties as Record<string, { description: string }>).depth;
    expect(tool.description).toMatch(/quick.*draws no process maps and builds no case, so run the full analysis after it and before create_presentation/s);
    expect(depth.description).toMatch(/^quick: .*draws no process maps and builds no case, so run full after it\. full: .*process maps and the outcome case\. Default full\.$/s);

    const t = person('quick-fixes');
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Wren Bank (review test)', process_name: 'Supplier onboarding and enhanced due diligence', industry: 'Banking' });
    const ws = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'A quick look before a call', task_canvases: [canvas()] });
    await ok(t, 'add_evidence', { workshop_id: ws.workshop_id, items: await evidenceBatch() });
    const quick = await job(t, 'analyse_workshop', { workshop_id: ws.workshop_id, depth: 'quick' });
    expect(quick.status, JSON.stringify(quick.error)).toBe('succeeded');
    expect(quick.result).toMatchObject({
      depth: 'quick', process_maps: false, outcome_case: false,
      next_step: expect.stringMatching(/^This workshop has only a quick analysis, so it has no process maps and no outcome case\. Run analyse_workshop with depth full .*before create_presentation/),
    });
    const view = await ok(t, 'get_workshop', { workshop_id: ws.workshop_id, include: ['analysis'] });
    expect(view.analysis).toMatchObject({ status: 'analysed', depth: 'quick', process_maps: false, outcome_case: false, next_step: quick.result.next_step });

    const deck = await job(t, 'create_presentation', { workshop_id: ws.workshop_id, style: 'workshop', variant: 'internal' });
    expect(deck.status, JSON.stringify(deck.error)).toBe('succeeded');
    expect(deck.result).toMatchObject({ process_maps: false, outcome_case: false, next_step: expect.stringMatching(/The deck was made without them\. Run analyse_workshop with depth full, then create_presentation again\.$/) });
  });
});

describe('the steps that run a model', () => {
  it('refuse a target the Studio does not shape skills for at once, with no job started', { timeout: 300_000 }, async () => {
    const t = person('target-fixes');
    const id = await analysed(t, { customer: 'Finch Bank (review test)', title: 'Skills for a target' });
    const before = (await ok(t, 'list_jobs', { workshop_id: id })).jobs.length;
    const refused = (await call(t, 'forge_skills', { workshop_id: id, target: 'github-copilot' })).structuredContent.error;
    expect(refused).toMatchObject({ code: 'VALIDATION_FAILED', remediation: expect.stringMatching(/cowork.*copilot-studio/) });
    expect((await ok(t, 'list_jobs', { workshop_id: id })).jobs).toHaveLength(before);
    expect((await job(t, 'forge_skills', { workshop_id: id, target: 'copilot-studio' })).status).toBe('succeeded');
  });

  it('are not needed to personalise a scenario for an account: no model runs, so no GitHub connection is asked for', { timeout: 300_000 }, async () => {
    vi.stubEnv('STUDIO_DEMO', '');
    try {
      const t = person('personalise-fixes');
      expect((await ok(t, 'get_studio_status')).github.status).toBe('not_connected');
      const done = await job(t, 'personalise_scenario', { scenario_id: 'click-and-collect-order-recovery', accounts: [{ customer_name: 'Egret Retail (review test)' }], outputs: ['cowork_plugin'] });
      expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
      expect(done.result.accounts[0].customer_name).toBe('Egret Retail (review test)');
      // The steps that do run a model still say what is missing, before any job starts.
      const proc = await ok(t, 'create_customer_process', { customer_name: 'Egret Retail (review test two)', process_name: 'Order recovery' });
      const bare = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Needs a model' });
      expect((await call(t, 'analyse_workshop', { workshop_id: bare.workshop_id })).structuredContent.error).toMatchObject({ code: 'GITHUB_NOT_CONNECTED' });
      expect((await ok(t, 'list_jobs', { workshop_id: bare.workshop_id })).jobs).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
