import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { isKey } from '../i18n/translate';
import { partitionOf, type User } from '../identity/session';
import type { Tree } from '../model';
import { CONTRACT } from '../studio-mcp/config';
import { validateArgs } from '../studio-mcp/validate';
import { appFindings, appUriOf, coworkAllow, coworkPolicy, deliveredResult, visibilityOf } from './cowork-rules';
import { contextOf, NO_TEST_PROCESS, NO_TEST_WORKSHOP, studioExamples, TEST } from './endpoint-examples';
import { STUDIO_EFFECTS } from './endpoints';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-endpoints-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.example.com';
process.env.STUDIO_DEMO = '1';
process.env.STUDIO_ADMINS = 'owner@contoso.com';
for (const marker of ['STUDIO_STORAGE_ACCOUNT', 'CONTAINER_APP_NAME', 'CONTAINER_APP_ENV_DNS_SUFFIX', 'STUDIO_LOCAL']) delete process.env[marker];

const owner: User = { ownerKey: 'tenant-1:owner-oid', partition: partitionOf('tenant-1:owner-oid'), name: 'Owner', email: 'owner@contoso.com', upn: 'owner@contoso.com', local: false };
const colleague: User = { ownerKey: 'tenant-1:colleague-oid', partition: partitionOf('tenant-1:colleague-oid'), name: 'Colleague', email: 'colleague@contoso.com', local: false };
const who = vi.hoisted(() => ({ user: undefined as unknown }));
const tracked = vi.hoisted(() => [] as { action: string; extra: Record<string, unknown> }[]);
vi.mock('../identity/session', async (original) => {
  const real = await original<typeof import('../identity/session')>();
  return { ...real, requireUser: async () => who.user as User };
});
vi.mock('../analytics', async (original) => ({
  ...(await original<typeof import('../analytics')>()),
  track: (_user: unknown, action: string, extra: Record<string, unknown> = {}) => { tracked.push({ action, extra }); },
}));

type Route = typeof import('@/app/api/admin/endpoints/route');
let route: Route;
beforeAll(async () => { route = await import('@/app/api/admin/endpoints/route'); }, 240_000);

const URL_ = 'https://studio.example.com/api/admin/endpoints';
const post = async (as: User, json: unknown) => {
  who.user = as;
  const r = await route.POST(new Request(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(json) }), undefined as never);
  return { status: r.status, body: await r.json() as any };
};
const get = async (as: User) => {
  who.user = as;
  const r = await route.GET(new Request(URL_), undefined as never);
  return { status: r.status, body: await r.json() as any };
};

describe('what the tester knows about each tool', () => {
  it('says what every tool of the Studio connector does, and nothing else', () => {
    expect(Object.keys(STUDIO_EFFECTS).sort()).toEqual(CONTRACT.tools.map((t) => t.name).sort());
  });

  // An owner's workspace: the sample (analysed), a real organisation's workshop, one named like the tester's in that organisation's process,
  // and, once the tester has made them, its own test process and workshop.
  const at = (d: string) => `2026-${d}T09:00:00.000Z`;
  const treeOf = (withTest: boolean): Tree => ({
    version: 1,
    customers: [
      { id: 'c_s', name: 'Adventure Works', createdAt: at('01-01'), sample: true },
      { id: 'c_r', name: 'Northwind Bank', createdAt: at('02-01') },
      ...(withTest ? [{ id: 'c_t', name: TEST.customer, createdAt: at('04-01') }] : []),
    ],
    processes: [
      { id: 'p_s', customerId: 'c_s', name: 'Claims intake', createdAt: at('01-01') },
      { id: 'p_r', customerId: 'c_r', name: 'KYC refresh', createdAt: at('02-01') },
      ...(withTest ? [{ id: 'p_t', customerId: 'c_t', name: TEST.process, createdAt: at('04-01'), summary: TEST.summary }] : []),
    ],
    workshops: [
      { id: 'w_s', processId: 'p_s', name: 'Sample workshop', createdAt: at('01-01'), updatedAt: at('01-02'), analysed: true },
      { id: 'w_r', processId: 'p_r', name: 'KYC discovery', createdAt: at('03-01'), updatedAt: at('03-02') },
      { id: 'w_x', processId: 'p_r', name: TEST.workshop, createdAt: at('05-01'), updatedAt: at('05-01') },
      ...(withTest ? [{ id: 'w_t', processId: 'p_t', name: TEST.workshop, createdAt: at('04-02'), updatedAt: at('04-02') }] : []),
    ],
  });

  it('reads the latest analysed workshop, and changes or runs models only on the tester\'s own test workshop', () => {
    const none = contextOf(treeOf(false));
    expect(none).toMatchObject({ workshop: 'w_s', workshopName: 'Sample workshop', testWorkshop: NO_TEST_WORKSHOP, testProcess: NO_TEST_PROCESS, language: 'en-GB' });
    const made = contextOf(treeOf(true), 'fr-FR');
    expect(made).toMatchObject({ workshop: 'w_s', testWorkshop: 'w_t', testProcess: 'p_t', language: 'fr-FR' });
    // A second test process, made after the workshop: the next workshop is made in it.
    const again = treeOf(true);
    again.processes.push({ id: 'p_t2', customerId: 'c_t', name: TEST.process, createdAt: at('06-01'), summary: TEST.summary });
    expect(contextOf(again)).toMatchObject({ testWorkshop: 'w_t', testProcess: 'p_t2' });
    for (const c of [none, made]) {
      const examples = studioExamples(CONTRACT.tools, c);
      for (const tool of CONTRACT.tools) {
        for (const e of examples[tool.name]) {
          expect(validateArgs(tool.inputSchema as never, e.args), `${tool.name}: ${e.key}`).toEqual([]);
          if (STUDIO_EFFECTS[tool.name] === 'read') continue;
          const ids = [e.args.workshop_id, e.args.process_id, ...(Array.isArray(e.args.workshop_ids) ? e.args.workshop_ids : [])].filter((x) => x !== undefined);
          for (const id of ids) expect([c.testWorkshop, c.testProcess], `${tool.name}: ${e.key}`).toContain(id);
        }
      }
    }
    expect(studioExamples(CONTRACT.tools, made).save_studio_setup[0].args).toEqual({ language: 'fr-FR' });
  });

  it('has examples for every tool that its schema accepts, labelled in the catalogue', () => {
    const studio = studioExamples(CONTRACT.tools, contextOf(undefined));
    for (const tool of CONTRACT.tools) {
      expect(studio[tool.name]?.length, tool.name).toBeGreaterThan(0);
      for (const ex of studio[tool.name]) {
        expect(validateArgs(tool.inputSchema as never, ex.args), `${tool.name}: ${ex.key}`).toEqual([]);
        expect(isKey(ex.key), ex.key).toBe(true);
      }
    }
  });
});

describe('the tester route', () => {
  it('is for service owners only', async () => {
    expect((await get(colleague)).status).toBe(403);
    expect((await post(colleague, { endpoint: 'studio', message: { jsonrpc: '2.0', id: 1, method: 'ping' } })).status).toBe(403);
  });

  it('offers only the Studio connector, with its sign-in and examples', async () => {
    const r = await get(owner);
    expect(r.status).toBe(200);
    expect(r.body.endpoints).toHaveLength(1);
    const [studio] = r.body.endpoints;
    expect(studio).toMatchObject({ id: 'studio', url: 'https://studio.example.com/api/mcp', auth: 'entra', contract: CONTRACT.contract_version });
    expect(studio.effects.build_customer_demo).toBe('model');
    expect(Object.keys(studio.examples)).toHaveLength(CONTRACT.tools.length);
  });

  it('rejects stale Launchpad calls and reach checks rather than sending them to Studio', async () => {
    const message = { jsonrpc: '2.0', id: 1, method: 'ping' };
    expect((await post(owner, { endpoint: 'launchpad', message })).status).toBe(400);
    expect((await post(owner, { endpoint: 'launchpad', action: 'reach' })).status).toBe(400);
  });

  it('calls the Studio connector as the signed-in owner, counted as the tester and not as a connector call', async () => {
    tracked.length = 0;
    const r = await post(owner, { endpoint: 'studio', message: { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'get_studio_status', arguments: {} } } });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe(200);
    expect(r.body.body.id).toBe(7);
    expect(r.body.body.result.structuredContent.user).toMatchObject({ upn: 'owner@contoso.com', tenant_id: 'tenant-1' });
    expect(tracked.find((e) => e.action === 'admin.endpoint')?.extra).toMatchObject({ d: 'studio · get_studio_status', ok: true });
    expect(tracked.some((e) => e.action === 'connector.call')).toBe(false);
  }, 60_000);

  it('answers the Studio tester handshake and lists its own tools and apps', async () => {
    const batch = await post(owner, { endpoint: 'studio', message: [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      { jsonrpc: '2.0', id: 3, method: 'resources/list', params: {} },
    ] });
    const [init, tools, resources] = batch.body.body;
    expect(init.result.serverInfo.name).toBe('reimagination-studio');
    expect(tools.result.tools.map((t: { name: string }) => t.name)).toContain('browse_cowork_scenarios');
    expect(resources.result.resources.map((r: { uri: string }) => r.uri)).toContain('ui://reimagination-studio/cowork-scenarios.html');
  });

  it('passes text that is not JSON as it is, and refuses an unknown endpoint', async () => {
    const raw = await post(owner, { endpoint: 'studio', raw: '{"jsonrpc": "2.0",' });
    expect(raw.body.status).toBe(400);
    expect(raw.body.body.error.code).toBe(-32700);
    expect((await post(owner, { endpoint: 'elsewhere', message: {} })).status).toBe(400);
    expect((await post(owner, { endpoint: 'studio' })).status).toBe(400);
  });

  it('follows the test process and workshop the tester makes, for the next examples', async () => {
    const examples = async () => (await get(owner)).body.endpoints[0].examples as Record<string, { args: Record<string, unknown> }[]>;
    const callWith = async (name: string, args: Record<string, unknown>) =>
      (await post(owner, { endpoint: 'studio', message: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } } })).body.body.result.structuredContent;
    const process = await callWith('create_customer_process', (await examples()).create_customer_process[0].args);
    const next = await examples();
    expect(next.create_workshop[0].args.process_id).toBe(process.process_id);
    const workshop = await callWith('create_workshop', next.create_workshop[0].args);
    const after = await examples();
    for (const tool of ['add_evidence', 'analyse_workshop', 'record_outcome', 'produce_demo', 'forge_skills']) expect(after[tool][0].args.workshop_id, tool).toBe(workshop.workshop_id);
    expect(after.move_workshop[0].args).toMatchObject({ workshop_id: workshop.workshop_id, process_id: process.process_id });
  }, 60_000);

  it('finds nothing Cowork would refuse in the Studio\'s own apps', async () => {
    const list = await post(owner, { endpoint: 'studio', message: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} } });
    const tools = list.body.body.result.tools as { name: string; _meta?: Record<string, unknown> }[];
    const opening = tools.filter((t) => appUriOf(t).uri);
    expect(opening.length).toBeGreaterThan(0);
    for (const tool of opening) {
      const read = await post(owner, { endpoint: 'studio', message: { jsonrpc: '2.0', id: 2, method: 'resources/read', params: { uri: appUriOf(tool).uri } } });
      const c = read.body.body.result.contents[0];
      expect(appFindings(tool, { uri: c.uri, mimeType: c.mimeType, text: c.text, blob: c.blob, ui: c._meta?.ui }), tool.name).toEqual([]);
    }
  }, 60_000);
});

describe('Cowork\'s rules for an app', () => {
  it('builds the content security policy from the declared origins, as Cowork does', () => {
    expect(coworkPolicy(undefined).policy).toContain("connect-src 'none'");
    expect(coworkPolicy(undefined).policy).toContain("font-src 'none'");
    const p = coworkPolicy({ csp: { connectDomains: ['https://api.example.com', 'http://insecure.example.com'], resourceDomains: ['https://cdn.example.com'], baseUriDomains: ['https://base.example.com'] } });
    expect(p.policy).toContain('connect-src https://api.example.com');
    expect(p.policy).toContain("img-src 'self' data: https://cdn.example.com");
    expect(p.dropped).toEqual(['http://insecure.example.com']);
    expect(p.ignored).toEqual(['https://base.example.com']);
    // Without connectDomains, resource domains do nothing.
    const loose = coworkPolicy({ csp: { resourceDomains: ['https://cdn.example.com'] } });
    expect(loose.policy).not.toContain('cdn.example.com');
    expect(loose.ignored).toEqual(['https://cdn.example.com']);
    expect(coworkPolicy({ csp: { connectDomains: Array.from({ length: 20 }, (_, i) => `https://h${i}.example.com`) } }).dropped).toHaveLength(4);
  });

  it('grants only the four permissions Cowork offers, and nothing for a list', () => {
    expect(coworkAllow({ clipboardWrite: {}, camera: {}, usb: {} })).toEqual({ allow: 'clipboard-write; camera', ignored: ['usb'], array: false });
    expect(coworkAllow(['camera'])).toMatchObject({ allow: '', array: true });
  });

  it('leaves a result\'s data out when it is an error or larger than 64 KiB', () => {
    const small = { content: [{ type: 'text', text: 'ok' }], structuredContent: { a: 1 } };
    expect(deliveredResult(small).withheld).toBeNull();
    expect(deliveredResult({ ...small, isError: true })).toMatchObject({ withheld: 'error', result: { content: [], isError: true } });
    expect(deliveredResult({ content: [], structuredContent: { big: 'x'.repeat(70_000) } })).toMatchObject({ withheld: 'size', result: { content: [] } });
  });

  it('reads the app and the visibility as Cowork does', () => {
    expect(appUriOf({ name: 'a', _meta: { ui: { resourceUri: 'ui://x/a.html' } } })).toEqual({ uri: 'ui://x/a.html', legacyOnly: false });
    expect(appUriOf({ name: 'b', _meta: { 'ui/resourceUri': 'ui://x/b.html' } })).toEqual({ uri: 'ui://x/b.html', legacyOnly: true });
    expect(appFindings({ name: 'b', _meta: { 'ui/resourceUri': 'ui://x/b.html' } }, undefined).map((f) => f.key)).toEqual(['admin.ep.check.legacyUri']);
    expect(visibilityOf({ name: 'c' })).toEqual({ model: true, app: true, declared: false });
    expect(visibilityOf({ name: 'd', _meta: { ui: { visibility: ['app'] } } })).toEqual({ model: false, app: true, declared: true });
    expect(appFindings(undefined, { uri: 'https://x/a.html', mimeType: 'text/html', text: '' }).map((f) => f.key)).toEqual(['admin.ep.check.scheme', 'admin.ep.check.mime']);
  });
});
