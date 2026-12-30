import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { callPublic } = vi.hoisted(() => ({ callPublic: vi.fn() }));
vi.mock('../net', async (original) => ({ ...(await original<typeof import('../net')>()), callPublic }));

import { outputOf, withOpenAi } from './apps-sdk';
import { appUri, callConnectedTool, discoverServer, readConnectedApp } from './servers';

// jsdom (a dev dependency) ships no types: only its constructor is needed, to run a widget's page with its scripts.
const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new (html: string, o: { runScripts: 'dangerously' }) => { window: Window & typeof globalThis } };

const URL_ = 'https://mcp.example.com/coupa/mcp';
const WIDGET = '<!doctype html><html><head><title>Suppliers</title></head><body><div id="app"></div>'
  + '<script>var d = window.openai && window.openai.toolOutput; document.getElementById("app").textContent = d ? d.suppliers[0].id : "SAMPLE";</script></body></html>';
const TOOLS = [
  { name: 'list_suppliers', description: 'List suppliers.', inputSchema: { type: 'object', properties: { query: { type: 'string' } } }, annotations: { readOnlyHint: true }, _meta: { 'openai/outputTemplate': 'ui://widget/coupa-supplier-list.html', 'openai/toolInvocation/invoking': 'Searching…' } },
  { name: 'get_board', description: 'A board.', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true }, _meta: { ui: { resourceUri: 'ui://board/app.html' } } },
  { name: 'reject_invoice', description: 'Reject an invoice.', inputSchema: { type: 'object', required: ['invoice_id'] }, annotations: { readOnlyHint: false }, _meta: { 'openai/outputTemplate': 'ui://widget/coupa-confirm-action.html' } },
  { name: 'list_invoices', description: 'Invoices.', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true }, _meta: { fastmcp: { tags: [] } } },
];
const RESOURCES = [{ uri: 'ui://widget/coupa-supplier-list.html', name: 'coupa-supplier-list', description: 'Supplier search results from Coupa.', mimeType: 'text/html+skybridge' }];
const CONTENTS: Record<string, object> = {
  'ui://widget/coupa-supplier-list.html': { mimeType: 'text/html+skybridge', text: WIDGET, _meta: { 'openai/widgetCSP': { connect_domains: [], resource_domains: ['https://cdn.example.com'] } } },
  'ui://board/app.html': { mimeType: 'text/html;profile=mcp-app', text: '<html><body>board</body></html>', _meta: { ui: { csp: { connectDomains: ['https://api.example.com'] } } } },
};
const asked: string[] = [];

/** A Streamable HTTP MCP server with apps, as the Studio's outbound call sees it. */
function serve(tools: object[] = TOOLS) {
  callPublic.mockImplementation(async (_url: URL, o: { body: string }) => {
    const m = JSON.parse(o.body) as { id?: number; method: string; params?: { uri?: string } };
    asked.push(m.method);
    if (m.id === undefined) return { status: 202, headers: {}, body: Buffer.alloc(0) };
    const result = m.method === 'initialize' ? { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'coupa' } }
      : m.method === 'tools/list' ? { tools }
        : m.method === 'resources/list' ? { resources: RESOURCES }
          : m.method === 'resources/read' ? { contents: [CONTENTS[m.params!.uri!]] }
            : m.method === 'tools/call' ? { structuredContent: { suppliers: [{ id: 'SUP-4101' }] }, content: [{ type: 'text', text: '{"suppliers":[{"id":"SUP-4101"}]}' }], _meta: { 'openai/widgetSessionId': 'w1' } }
              : {};
    return { status: 200, headers: { 'content-type': 'application/json', 'mcp-session-id': 's1' }, body: Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: m.id, result })) };
  });
}
afterEach(() => { vi.unstubAllGlobals(); asked.length = 0; });

describe('a connected server\'s own apps', () => {
  it('reads the app a tool names, the MCP Apps way or the Apps SDK way, and nothing else', () => {
    expect(appUri({ ui: { resourceUri: 'ui://coupa/suppliers.html' } })).toBe('ui://coupa/suppliers.html');
    expect(appUri({ 'ui/resourceUri': 'ui://older/view.html' })).toBe('ui://older/view.html');
    expect(appUri({ 'openai/outputTemplate': 'ui://widget/coupa-supplier-list.html' })).toBe('ui://widget/coupa-supplier-list.html');
    expect(appUri({ ui: { resourceUri: 'https://example.com/x.html' } })).toBeUndefined();
    expect(appUri({ fastmcp: { tags: [] } })).toBeUndefined();
    expect(appUri(undefined)).toBeUndefined();
  });

  it('lists which tool opens which app, with the names and descriptions its resources give (or its address)', async () => {
    serve();
    const found = await discoverServer(URL_);
    expect(found.tools.map((t) => t.app)).toEqual(['ui://widget/coupa-supplier-list.html', 'ui://board/app.html', 'ui://widget/coupa-confirm-action.html', undefined]);
    expect(found.apps).toEqual([
      { uri: 'ui://widget/coupa-supplier-list.html', name: 'coupa-supplier-list', description: 'Supplier search results from Coupa.' },
      { uri: 'ui://board/app.html', name: 'board/app' },
      { uri: 'ui://widget/coupa-confirm-action.html', name: 'coupa-confirm-action' },
    ]);
  });

  it('never asks a server without apps for its resources', async () => {
    serve(TOOLS.slice(3));
    const found = await discoverServer(URL_);
    expect(found.apps).toBeUndefined();
    expect(asked).not.toContain('resources/list');
  });

  it('reads an app only when one of the server\'s tools opens it, and says how it talks and what it loads from outside', async () => {
    serve();
    const { tools } = await discoverServer(URL_);
    const ref = { url: URL_, tools };
    expect(await readConnectedApp(ref, 'ui://widget/coupa-supplier-list.html')).toMatchObject({ flavour: 'apps-sdk', domains: ['https://cdn.example.com'], html: WIDGET });
    expect(await readConnectedApp(ref, 'ui://board/app.html')).toMatchObject({ flavour: 'mcp-apps', domains: ['https://api.example.com'] });
    asked.length = 0;
    await expect(readConnectedApp(ref, 'ui://widget/something-else.html')).rejects.toThrow(/None of this server/);
    expect(asked).toEqual([]);
  });

  it('gives an app the whole result of a read, and still never calls a tool that changes the system', async () => {
    serve();
    const { tools } = await discoverServer(URL_);
    const r = await callConnectedTool({ url: URL_, tools }, 'list_suppliers', {});
    expect(r).toMatchObject({ ok: true, result: { suppliers: [{ id: 'SUP-4101' }] }, raw: { _meta: { 'openai/widgetSessionId': 'w1' } } });
    await expect(callConnectedTool({ url: URL_, tools }, 'reject_invoice', { invoice_id: 'INV-1' })).rejects.toThrow(/can change data/);
  });
});

describe('an Apps SDK widget in the Studio\'s preview', () => {
  const result = { structuredContent: { suppliers: [{ id: 'SUP-4101', name: '</script><script>alert(1)</script>' }] } };

  it('finds window.openai with the live result as it starts, before its own scripts run', () => {
    const html = withOpenAi(WIDGET, { args: { query: 'Tech' }, result, locale: 'en-GB' });
    expect(html.indexOf('window.openai=')).toBeLessThan(html.indexOf('<title>'));
    // The data cannot close the script it is written into.
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    const dom = new JSDOM(html, { runScripts: 'dangerously' });
    const w = dom.window as unknown as { openai: { toolInput: unknown; toolOutput: unknown; locale: string }; document: Document };
    expect(w.document.getElementById('app')!.textContent).toBe('SUP-4101');
    expect(w.openai.toolInput).toEqual({ query: 'Tech' });
    expect(w.openai.locale).toBe('en-GB');
    dom.window.close();
  });

  it('shows the widget\'s own example when its tool was not called, and reads JSON text as the output', () => {
    const dom = new JSDOM(withOpenAi(WIDGET, { args: {}, result: null, locale: 'en-GB' }), { runScripts: 'dangerously' });
    expect(dom.window.document.getElementById('app')!.textContent).toBe('SAMPLE');
    dom.window.close();
    expect(outputOf({ content: [{ type: 'text', text: '{"a":1}' }] })).toEqual({ a: 1 });
    expect(outputOf({ content: [{ type: 'text', text: 'plain' }] })).toBe('plain');
    expect(outputOf(null)).toBeNull();
  });

  it('passes its calls, messages and height to the Studio, and the answers back', async () => {
    const html = withOpenAi('<html><body><p>hi</p></body></html>', { args: {}, result: null, locale: 'en-GB' });
    const dom = new JSDOM(html, { runScripts: 'dangerously' });
    const w = dom.window as unknown as Window & { openai: { callTool: (n: string, a: object) => Promise<unknown>; sendFollowUpMessage: (m: object) => Promise<void>; notifyIntrinsicHeight: (h: number) => void } };
    const seen: { source?: string; type?: string; id?: number; name?: string; text?: string; height?: number }[] = [];
    // In a page of its own, the widget's parent is itself: the Studio's side answers there.
    w.addEventListener('message', (e) => {
      const m = (e as MessageEvent).data as { source?: string; type?: string; id?: number };
      if (m?.source !== 'studio-openai') return;
      seen.push(m);
      if (m.type === 'call') w.postMessage({ source: 'studio-host', id: m.id, result: { structuredContent: { ok: true } } }, '*');
    });
    const answer = await w.openai.callTool('list_suppliers', { query: 'Tech' });
    await w.openai.sendFollowUpMessage({ prompt: 'Show TechDirect' });
    w.openai.notifyIntrinsicHeight(480);
    await new Promise((r) => setTimeout(r, 20));
    expect(answer).toEqual({ structuredContent: { ok: true } });
    expect(seen).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'call', name: 'list_suppliers' }),
      expect.objectContaining({ type: 'message', text: 'Show TechDirect' }),
      expect.objectContaining({ type: 'height', height: 480 }),
    ]));
    dom.window.close();
  });
});
