import JSZip from 'jszip';
import { describe, expect, it, vi } from 'vitest';
import type { ServerRef, Workshop } from '../model';
import type { User } from '../identity/session';

let stored: Workshop;
vi.mock('../data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data')>()),
  updateWorkshop: async (_user: unknown, _id: string, fn: (w: Workshop) => unknown) => fn(stored),
}));
type Discover = typeof import('./servers').discoverServer;
/** Replaces the discovery for a test; undefined uses the real one (the live test). */
let discover: Discover | undefined;
vi.mock('./servers', async (importOriginal) => {
  const real = await importOriginal<typeof import('./servers')>();
  return { ...real, discoverServer: ((url, o) => (discover ?? real.discoverServer)(url, o)) as Discover };
});

import { authType, checkAuth, cleanHeaders, ConfigError, parseServerConfig } from './config';
import { SignInNeeded } from './servers';

const COUPA = process.env.STUDIO_LIVE_COUPA_URL || 'https://coupa-simulator.example.com/coupa/mcp';
const user = { partition: 'p_test', email: 'someone@contoso.com', name: 'Someone' } as unknown as User;
const fails = (input: string, message: RegExp) => expect(() => parseServerConfig(input)).toThrow(message);

describe('a connected server as a person gives it', () => {
  it('takes a bare https address, and keeps the Studio\'s own (translated) messages for a wrong one', () => {
    expect(parseServerConfig(` ${COUPA} `)).toEqual([{ url: COUPA, auth: { type: 'None' } }]);
    expect(() => parseServerConfig('not a url')).toThrow(/^Enter a valid https URL\.$/);
    expect(() => parseServerConfig('http://example.com/mcp')).toThrow(/^Only https MCP servers can be connected\.$/);
    fails('', /Paste the server/);
  });

  it('reads VS Code\'s mcp.json and Claude\'s mcpServers, leaving out servers that run on a computer', () => {
    const vscode = parseServerConfig(JSON.stringify({ servers: { coupa: { type: 'http', url: COUPA, headers: { Authorization: 'Bearer abc', 'X-Token': '${input:token}' } }, local: { command: 'node', args: ['x.js'] } } }));
    expect(vscode).toEqual([{ url: COUPA, name: 'coupa', auth: { type: 'None' }, headers: { Authorization: 'Bearer abc' } }]);
    const claude = parseServerConfig(JSON.stringify({ mcpServers: { 'Coupa (mock)': { url: COUPA, auth: { type: 'oauth', reference_id: 'coupa-oauth-1' } } } }));
    expect(claude).toEqual([{ url: COUPA, name: 'Coupa (mock)', auth: { type: 'OAuthPluginVault', referenceId: 'coupa-oauth-1' } }]);
    fails(JSON.stringify({ mcpServers: { local: { command: 'npx', args: ['server'] } } }), /run on a computer/);
  });

  it('reads the MCP registry\'s server.json and a plugin manifest\'s agentConnectors, with their sign-in', () => {
    const registry = parseServerConfig(JSON.stringify({ name: 'io.github.contoso/coupa', title: 'Coupa', remotes: [{ type: 'streamable-http', url: COUPA, headers: [{ name: 'x-api-key', value: 'k-123', isSecret: true }] }] }));
    expect(registry).toEqual([{ url: COUPA, name: 'Coupa', auth: { type: 'None' }, headers: { 'x-api-key': 'k-123' } }]);
    const manifest = parseServerConfig(JSON.stringify({ agentConnectors: [
      { id: 'coupa', displayName: 'Coupa', description: 'Procurement', toolSource: { remoteMcpServer: { mcpServerUrl: COUPA, authorization: { type: 'ApiKeyPluginVault', referenceId: 'key-ref-9' } } } },
      { id: 'open', toolSource: { remoteMcpServer: { mcpServerUrl: 'https://open.example.com/mcp', authorization: { type: 'None' } } } },
    ] }));
    expect(manifest).toEqual([
      { url: COUPA, name: 'Coupa', auth: { type: 'ApiKeyPluginVault', referenceId: 'key-ref-9' } },
      { url: 'https://open.example.com/mcp', name: 'open', auth: { type: 'None' } },
    ]);
  });

  it('reads a plain entry or a list of them, with tools listed for a server that hides them', () => {
    const [one] = parseServerConfig(JSON.stringify({ url: COUPA, name: 'Coupa', authorization: { type: 'DynamicClientRegistration', referenceId: 'dcr-1' }, tools: [{ name: 'list_suppliers', description: 'List suppliers.' }, { name: 'bad name!' }] }));
    expect(one).toEqual({ url: COUPA, name: 'Coupa', auth: { type: 'DynamicClientRegistration', referenceId: 'dcr-1' }, tools: [{ name: 'list_suppliers', description: 'List suppliers.' }] });
    expect(parseServerConfig(JSON.stringify([{ url: COUPA }, { url: 'https://b.example.com/mcp' }]))).toHaveLength(2);
    fails(JSON.stringify(Array.from({ length: 11 }, (_, i) => ({ url: `https://s${i}.example.com/mcp` }))), /at most 10/);
    fails('{ not json', /not valid JSON/);
    fails(JSON.stringify({ servers: { a: { url: 'http://insecure.example.com' } } }), /Server "a": only https/);
  });

  it('holds the sign-in to the manifest\'s types, with a reference ID wherever one is needed', () => {
    expect(['None', 'none', 'OAuth', 'oauth2', 'api_key', 'ApiKey', 'DCR', 'AzureKeyVault'].map(authType))
      .toEqual(['None', 'None', 'OAuthPluginVault', 'OAuthPluginVault', 'ApiKeyPluginVault', 'ApiKeyPluginVault', 'DynamicClientRegistration', 'AzureKeyVault']);
    expect(authType('basic')).toBeUndefined();
    expect(checkAuth(undefined)).toEqual({ type: 'None' });
    expect(checkAuth({ type: 'None', referenceId: 'ignored' })).toEqual({ type: 'None' });
    expect(() => checkAuth({ type: 'OAuthPluginVault' })).toThrow(/needs the reference ID/);
    expect(() => checkAuth({ type: 'basic' })).toThrow(/must be one of None, OAuthPluginVault/);
    expect(() => checkAuth({ type: 'OAuth', referenceId: 'x'.repeat(129) })).toThrow(/longer than 128/);
    expect(() => checkAuth({ type: 'OAuth', referenceId: 'has space' })).toThrow(ConfigError);
  });

  it('sends only headers that can be sent as they are, and never the protocol\'s own', () => {
    expect(cleanHeaders({ Authorization: 'Bearer x', 'Content-Type': 'text/plain', 'mcp-session-id': 's', Cookie: 'c', 'X-Empty': ' ', 'Bad Header': 'v', 'X-Multi': 'a\r\nb' })).toEqual({ Authorization: 'Bearer x' });
    expect(cleanHeaders(undefined)).toBeUndefined();
  });
});

describe('connecting servers to a workshop', () => {
  it('lists the tools, keeps the sign-in (never the headers), and refreshes a server already connected at that address', async () => {
    const seen: (Record<string, string> | undefined)[] = [];
    discover = async (_url, o) => {
      seen.push(o?.headers);
      return { name: 'coupa', tools: [{ name: 'list_suppliers', description: 'List suppliers.', readOnly: true }] };
    };
    const { connectServers, setServerAuth } = await import('./connect');
    stored = { id: 'w1', servers: [] } as unknown as Workshop;
    const [first] = await connectServers(user, 'w1', { config: COUPA, auth: { type: 'OAuthPluginVault', referenceId: 'coupa-oauth' }, headers: { Authorization: 'Bearer once' } });
    expect(first).toMatchObject({ kind: 'connected', name: 'coupa', url: COUPA, toolNames: ['list_suppliers'], auth: { type: 'OAuthPluginVault', referenceId: 'coupa-oauth' } });
    expect(seen).toEqual([{ Authorization: 'Bearer once' }]);
    expect(JSON.stringify(stored)).not.toContain('Bearer once');
    const [again] = await connectServers(user, 'w1', { config: COUPA });
    expect(stored.servers).toHaveLength(1);
    expect(again.id).toBe(first.id);
    expect(stored.servers[0].auth).toBeUndefined();
    expect(await setServerAuth(user, 'w1', first.id, { type: 'api_key', referenceId: 'key-1' })).toEqual({ type: 'ApiKeyPluginVault', referenceId: 'key-1' });
    expect(stored.servers[0].auth).toEqual({ type: 'ApiKeyPluginVault', referenceId: 'key-1' });
    await setServerAuth(user, 'w1', first.id, { type: 'None' });
    expect(stored.servers[0].auth).toBeUndefined();
    discover = undefined;
  });

  it('connects a server that hides its tools with the tools its configuration lists, and otherwise says how to', async () => {
    discover = async () => { throw new SignInNeeded('The server needs sign-in even to list its tools.'); };
    const { connectServers } = await import('./connect');
    stored = { id: 'w1', servers: [] } as unknown as Workshop;
    const config = JSON.stringify({ url: COUPA, name: 'Coupa', auth: { type: 'OAuth', referenceId: 'r1' }, tools: [{ name: 'list_suppliers', description: 'List suppliers.' }] });
    const [ref] = await connectServers(user, 'w1', { config });
    expect(ref).toMatchObject({ name: 'Coupa', toolNames: ['list_suppliers'], auth: { type: 'OAuthPluginVault', referenceId: 'r1' } });
    await expect(connectServers(user, 'w1', { config: COUPA })).rejects.toThrow(/needs sign-in even to list its tools/);
    discover = undefined;
  });

  it('keeps the server\'s own apps with it, and drops them when it no longer has any', async () => {
    const apps = [{ uri: 'ui://widget/coupa-supplier-list.html', name: 'coupa-supplier-list', description: 'Supplier search results from Coupa.' }];
    discover = async () => ({ name: 'coupa', tools: [{ name: 'list_suppliers', description: 'List suppliers.', readOnly: true, app: apps[0].uri }], apps });
    const { connectServers } = await import('./connect');
    stored = { id: 'w1', servers: [] } as unknown as Workshop;
    const [ref] = await connectServers(user, 'w1', { config: COUPA });
    expect(ref.tools?.[0].app).toBe(apps[0].uri);
    expect(stored.servers[0].apps).toEqual(apps);
    discover = async () => ({ name: 'coupa', tools: [{ name: 'list_suppliers', description: 'List suppliers.', readOnly: true }] });
    await connectServers(user, 'w1', { config: COUPA });
    expect(stored.servers).toHaveLength(1);
    expect(stored.servers[0].apps).toBeUndefined();
    discover = undefined;
  });
});

describe('the plugin\'s connector for a connected server', () => {
  it('writes the sign-in into the manifest as v1.29 has it, and a demo server always without one', async () => {
    const { connectorAuth } = await import('../export/plugin');
    const base = { id: 's', name: 'Coupa', url: COUPA, toolNames: [] as string[], createdAt: '' };
    expect(connectorAuth({ ...base, kind: 'connected', auth: { type: 'OAuthPluginVault', referenceId: 'ref-1' } })).toEqual({ type: 'OAuthPluginVault', referenceId: 'ref-1' });
    expect(connectorAuth({ ...base, kind: 'connected' })).toEqual({ type: 'None' });
    expect(connectorAuth({ ...base, kind: 'demo', token: 't', auth: { type: 'OAuthPluginVault', referenceId: 'ref-1' } })).toEqual({ type: 'None' });
  });
});

/**
 * Against a hosted Coupa server from github.com/scadam/ess-mcp (mocked data, no sign-in): run with STUDIO_LIVE_COUPA_URL. It lists the tools, puts
 * them in the forge's prompt, binds a skill to them, packages the plugin with its connector, and runs the skill's tool steps through MCP.
 */
describe.runIf(process.env.STUDIO_LIVE_COUPA_URL)('the hosted Coupa MCP server (live)', () => {
  async function callTool(name: string, args: Record<string, unknown>) {
    const post = async (body: object, session?: string) => {
      const r = await fetch(COUPA, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(session ? { 'mcp-session-id': session } : {}) }, body: JSON.stringify(body) });
      const text = await r.text();
      return { session: r.headers.get('mcp-session-id') ?? session, json: text ? JSON.parse(text.trimStart().startsWith('{') ? text : text.match(/^data: (.*)$/m)?.[1] ?? '{}') : {} };
    };
    const init = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'studio-test', version: '1' } } });
    await post({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }, init.session ?? undefined);
    const res = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }, init.session ?? undefined);
    return res.json.result as { isError?: boolean; structuredContent?: Record<string, unknown>; content?: { type: string; text?: string }[] };
  }

  it('binds a skill to its tools, packages the connector, and the skill\'s steps run against it', { timeout: 60_000 }, async () => {
    const { discoverServer } = await import('./servers');
    const found = await discoverServer(COUPA);
    expect(found.tools.length).toBeGreaterThan(20);
    const names = found.tools.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['list_suppliers', 'get_supplier', 'list_invoice_exceptions']));
    const ref: ServerRef = { id: 'm_coupa', kind: 'connected', name: found.name, url: COUPA, toolNames: names, tools: found.tools, ...(found.apps ? { apps: found.apps } : {}), createdAt: new Date().toISOString() };

    // Its own apps: the tools that open one say which, and the Studio reads a read's app as Cowork does, live data and all.
    expect(found.tools.find((t) => t.name === 'get_supplier')?.app).toBe('ui://widget/coupa-supplier-profile.html');
    expect(found.apps?.length).toBeGreaterThan(10);
    const { readConnectedApp } = await import('./servers');
    const page = await readConnectedApp(ref, 'ui://widget/coupa-supplier-list.html');
    expect(page.flavour).toBe('apps-sdk');
    expect(page.html).toContain('window.openai');

    // The forge's prompt names every tool with its schema, so the skill it writes calls them by these names.
    const { toolsSection } = await import('../forge');
    const section = toolsSection({ servers: [ref], toolNeeds: [], toBe: undefined } as unknown as Workshop);
    expect(section).toContain('connected MCP server');
    expect(section).toContain('`list_suppliers`');
    expect(section).toContain('`get_supplier`');
    expect(section).toContain('Cowork shows its app "coupa-supplier-profile"');

    // A skill bound to two of its tools, packaged: the plugin carries the Coupa connector, without sign-in.
    const { coworkPlugin } = await import('../export/plugin');
    const md = '---\nname: supplier-check\ndescription: Checks a supplier in Coupa before onboarding.\n---\n\n1. Call `list_suppliers` to find the supplier.\n2. Call `get_supplier` with its id and report its status.\n';
    const skill = { ref: { id: 'k_1', name: 'supplier-check', title: 'Supplier check', target: 'cowork' as const, version: 1, updatedAt: new Date().toISOString() }, files: [{ path: 'SKILL.md', body: md }] };
    stored = { id: 'w1', context: { customer: 'Contoso', process: 'Supplier onboarding' }, servers: [ref], skills: [skill.ref] } as unknown as Workshop;
    const { zip } = await coworkPlugin(user, stored, [skill]);
    const manifest = JSON.parse(await (await JSZip.loadAsync(zip)).file('manifest.json')!.async('string'));
    expect(manifest.agentConnectors).toEqual([expect.objectContaining({ toolSource: { remoteMcpServer: { mcpServerUrl: COUPA, authorization: { type: 'None' } } } })]);

    // The skill's steps, as Cowork would run them: list the suppliers, then read one.
    const list = await callTool('list_suppliers', {});
    expect(list.isError).not.toBe(true);
    const listed = JSON.stringify(list.structuredContent ?? list.content);
    const supplierId = /"(?:id|supplier_id)"\s*:\s*"?([A-Za-z0-9_-]+)"?/.exec(listed)?.[1];
    expect(supplierId, listed.slice(0, 400)).toBeTruthy();
    const one = await callTool('get_supplier', { supplier_id: supplierId });
    expect(one.isError, JSON.stringify(one).slice(0, 400)).not.toBe(true);
  });

  it.runIf(process.env.STUDIO_LIVE_JIRA_URL)('connects a server whose tools run with the user\'s own sign-in (ess-mcp Jira, STUDIO_LIVE_JIRA_URL): it lists its tools, and the plugin carries the OAuth registration, never a token', { timeout: 60_000 }, async () => {
    const JIRA = process.env.STUDIO_LIVE_JIRA_URL!;
    const { connectServers } = await import('./connect');
    stored = { id: 'w2', context: { customer: 'Contoso', process: 'Service desk' }, servers: [], skills: [] } as unknown as Workshop;
    // The header is for listing the tools once; Jira checks the token only when a tool runs, which Cowork does with the user's sign-in.
    const [ref] = await connectServers(user, 'w2', { config: JIRA, auth: { type: 'OAuthPluginVault', referenceId: 'jira-oauth-ref' }, headers: { Authorization: 'Bearer used-once' } });
    expect(ref.tools!.length).toBeGreaterThan(10);
    expect(ref.auth).toEqual({ type: 'OAuthPluginVault', referenceId: 'jira-oauth-ref' });
    expect(JSON.stringify(stored)).not.toContain('used-once');

    const { coworkPlugin } = await import('../export/plugin');
    const md = `---\nname: issue-check\ndescription: Reads a Jira issue before the stand-up.\n---\n\n1. Call \`${ref.toolNames[0]}\`.\n`;
    const skill = { ref: { id: 'k_2', name: 'issue-check', title: 'Issue check', target: 'cowork' as const, version: 1, updatedAt: new Date().toISOString() }, files: [{ path: 'SKILL.md', body: md }] };
    stored = { ...stored, skills: [skill.ref] } as unknown as Workshop;
    const { zip } = await coworkPlugin(user, stored, [skill]);
    const manifest = JSON.parse(await (await JSZip.loadAsync(zip)).file('manifest.json')!.async('string'));
    expect(manifest.agentConnectors).toEqual([expect.objectContaining({ toolSource: { remoteMcpServer: { mcpServerUrl: JIRA, authorization: { type: 'OAuthPluginVault', referenceId: 'jira-oauth-ref' } } } })]);
    expect(JSON.stringify(manifest)).not.toContain('used-once');
  });
});
