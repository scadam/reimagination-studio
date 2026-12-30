// @vitest-environment jsdom
import { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { afterEach, describe, expect, it } from 'vitest';
import { renderView, type AppView } from './apps';
import { execute } from './executor';
import type { Dataset, DemoServer, DemoTool } from './types';
import { VIEW_RUNTIME } from './view-runtime';

/**
 * Conformance with the official MCP Apps host bridge (@modelcontextprotocol/ext-apps), which validates every message
 * the way Cowork does. Cowork replaces a view that has not completed the ui/initialize handshake within 10 seconds
 * with an error card, so these tests run the real view runtime against the real bridge.
 */
type Message = { jsonrpc: '2.0'; id?: number | string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { code: number; message: string } };
type CallResult = { content: { type: 'text'; text: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };

const data = (): Dataset => ({
  orders: [
    { order_id: 'A1', store: 'North', status: 'At risk' },
    { order_id: 'A2', store: 'South', status: 'At risk' },
    { order_id: 'A3', store: 'North', status: 'At risk' },
  ],
  notes: [],
});
const list: DemoTool = { name: 'list_orders', description: '', readOnly: true, example: {}, inputSchema: { type: 'object', properties: {} }, op: { kind: 'search', collection: 'orders' } };
const note: DemoTool = { name: 'add_note', description: '', readOnly: false, example: { order_id: 'A1' }, inputSchema: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] }, op: { kind: 'create', collection: 'notes', key: 'note_id', prefix: 'N-', fields: [{ arg: 'order_id', field: 'order_id' }] } };
const tools = [list, note];
const review: AppView = { id: 'r', title: 'Approve notes', purpose: 'review', tools: ['list_orders'], blocks: [
  { kind: 'review', title: 'Notes', path: 'items', key: 'order_id', titleField: 'order_id', commit: { tool: 'add_note', args: { order_id: '{order_id}' }, label: 'Write notes' }, line: '{order_id}', message: '{done} written:\n{list}' },
] };

const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, ms = 3000) {
  for (const end = Date.now() + ms; Date.now() < end; await settle(10)) if (check()) return;
  throw new Error('timed out');
}

/** Loads a rendered view into the document and connects its runtime to a host through window messages. */
function load(view: AppView, store: Dataset) {
  const html = renderView({ name: 'Orbit (demo)', system: 'Orbit', tools } as unknown as DemoServer, view, tools);
  document.body.innerHTML = html.slice(html.indexOf('<div class="app">'), html.indexOf('<script>'));
  const embedded = html.match(/<script>(window\.__VIEW__=[\s\S]*?)<\/script>/)![1];
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
  const run = (name: string, args: Record<string, unknown>): CallResult => {
    const result = execute(tools.find((t) => t.name === name)!, store, args).result as Record<string, unknown>;
    return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
  };
  const toView = (m: Message) => window.dispatchEvent(new MessageEvent('message', { data: m }));
  return { run, toView, start: () => { window.eval(embedded); window.eval(VIEW_RUNTIME); } };
}

/** The official host bridge, wired to the view through a window-message transport (no sandbox proxy needed in a test). */
async function officialHost(view: AppView, store: Dataset, deliver: (bridge: AppBridge, run: (n: string, a: Record<string, unknown>) => CallResult) => Promise<void>) {
  const { run, toView, start } = load(view, store);
  const events: string[] = [];
  const transport = {
    onmessage: undefined as ((m: Message) => void) | undefined,
    onclose: undefined as (() => void) | undefined,
    onerror: undefined as ((e: Error) => void) | undefined,
    async start() {},
    async close() {},
    async send(m: Message) {
      if (m.error) events.push(`refused ${m.error.message}`);
      queueMicrotask(() => toView(m));
    },
  };
  window.postMessage = ((m: Message) => queueMicrotask(() => transport.onmessage?.(m))) as typeof window.postMessage;
  const bridge = new AppBridge(null, { name: 'Cowork-like host', version: '1.0.0' }, { serverTools: {}, openLinks: {} }, {
    hostContext: { theme: 'dark', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'], locale: 'en-GB' },
  });
  bridge.oninitialized = () => { events.push('initialized'); void deliver(bridge, run); };
  bridge.oncalltool = async (params) => { events.push(`tools/call ${params.name}`); return run(params.name, (params.arguments ?? {}) as Record<string, unknown>); };
  bridge.onmessage = async (params) => { events.push(`ui/message ${(params.content as { text: string }[]).map((c) => c.text).join('\n')}`); return {}; };
  bridge.onsizechange = () => { events.push('size-changed'); };
  await bridge.connect(transport as unknown as Parameters<AppBridge['connect']>[0]);
  start();
  return events;
}

afterEach(() => { document.body.innerHTML = ''; document.documentElement.className = ''; });

describe('MCP Apps host conformance (official bridge)', () => {
  it('completes the handshake the bridge accepts, then renders the tool result with the host theme', async () => {
    const store = data();
    const events = await officialHost(review, store, async (bridge, run) => {
      await bridge.sendToolInput({ arguments: {} });
      await bridge.sendToolResult(run('list_orders', {}));
    });
    await until(() => events.includes('initialized'));
    expect(events.filter((e) => e.startsWith('refused'))).toEqual([]);
    await until(() => document.querySelectorAll('.rv').length === 3);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(events).toContain('size-changed');
  });

  it('writes approved items with tools/call and reports to the chat with a message the bridge accepts', async () => {
    const store = data();
    const events = await officialHost(review, store, async (bridge, run) => {
      await bridge.sendToolInput({ arguments: {} });
      await bridge.sendToolResult(run('list_orders', {}));
    });
    await until(() => document.querySelectorAll('.rv').length === 3);
    (document.querySelector('[data-commit="0"]') as HTMLElement).click();
    await until(() => events.some((e) => e.startsWith('ui/message')));
    expect(events.filter((e) => e.startsWith('tools/call'))).toEqual(['tools/call add_note', 'tools/call add_note', 'tools/call add_note']);
    expect(events.find((e) => e.startsWith('ui/message'))).toBe('ui/message 3 written:\n- A1\n- A2\n- A3');
    expect(events.filter((e) => e.startsWith('refused'))).toEqual([]);
    expect(store.notes).toHaveLength(3);
  });

  it('fetches the data itself when the host leaves a large result out', async () => {
    const store = data();
    const events = await officialHost(review, store, async (bridge) => {
      await bridge.sendToolInput({ arguments: {} });
      await bridge.sendToolResult({ content: [] });
    });
    await until(() => document.querySelectorAll('.rv').length === 3);
    expect(events).toContain('tools/call list_orders');
  });
});

describe('a host that refuses or ignores the handshake', () => {
  it('still tells the host the view is ready, so the host does not time out', async () => {
    const { toView, start } = load(review, data());
    const sent: Message[] = [];
    window.postMessage = ((m: Message) => {
      sent.push(m);
      if (m.method === 'ui/initialize') queueMicrotask(() => toView({ jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'Invalid params' } }));
    }) as typeof window.postMessage;
    start();
    await until(() => sent.some((m) => m.method === 'ui/notifications/initialized'));
    const init = sent.find((m) => m.method === 'ui/initialize')!;
    expect(init.params).toMatchObject({ appInfo: { name: expect.any(String), version: expect.any(String) }, appCapabilities: expect.any(Object), protocolVersion: '2026-01-26' });
  });

  it('answers requests from the host, including ping', async () => {
    const { toView, start } = load(review, data());
    const sent: Message[] = [];
    window.postMessage = ((m: Message) => { sent.push(m); }) as typeof window.postMessage;
    start();
    toView({ jsonrpc: '2.0', id: 'p1', method: 'ping' });
    toView({ jsonrpc: '2.0', id: 'x1', method: 'ui/something-new', params: {} });
    await settle();
    expect(sent.find((m) => m.id === 'p1')).toMatchObject({ result: {} });
    expect(sent.find((m) => m.id === 'x1')).toMatchObject({ error: { code: -32601 } });
  });
});
