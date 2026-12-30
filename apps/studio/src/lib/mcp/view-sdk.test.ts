// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { renderApp, type AppView } from './apps';
import { execute } from './executor';
import type { Dataset, DemoServer, DemoTool } from './types';
import { wrapScript } from './view-check';
import { VIEW_SDK } from './view-sdk';

/** The view SDK against a stub MCP Apps host: the bridge, the height it reports, and what it lets a view's code do. */
type Sent = { jsonrpc: string; id?: number; method?: string; params?: Record<string, unknown> };

const data = (): Dataset => ({
  orders: [
    { order_id: 'A1', store: 'North', status: 'At risk', value: 899 },
    { order_id: 'A2', store: 'South', status: 'Recovered', value: 2499.5 },
  ],
  notes: [],
});
const list: DemoTool = { name: 'list_orders', description: '', readOnly: true, example: {}, inputSchema: { type: 'object', properties: {} }, op: { kind: 'search', collection: 'orders' } };
const note: DemoTool = { name: 'add_note', description: '', readOnly: false, example: { order_id: 'A1' }, inputSchema: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] }, op: { kind: 'create', collection: 'notes', key: 'note_id', prefix: 'N-', fields: [{ arg: 'order_id', field: 'order_id' }] } };
const tools = [list, note];
const view: AppView = { id: 'orders', title: 'Orders at risk', purpose: 'present', tools: ['list_orders'], blocks: [{ kind: 'table', path: 'items', columns: [{ field: 'order_id', label: 'Order' }] }] };
const server = { name: 'Orbit (demo)', system: 'Orbit OMS', tools, brand: { name: 'Adventure Works', primary: '#1F4E79', accent: '#F2A900', logoText: 'AW', currency: 'GBP' }, locale: 'en-GB' } as unknown as DemoServer;

const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));

/** Loads a designed view into the document with a host that answers the bridge and runs tools on the data. */
function mount(js: string, store: Dataset = data()) {
  const html = renderApp(server, view, { js });
  document.documentElement.className = '';
  document.body.innerHTML = html.slice(html.indexOf('<div class="app"'), html.indexOf('<script>'));
  const embedded = html.match(/<script>(window\.__VIEW__=[\s\S]*?)<\/script>/)![1]!;
  const sent: Sent[] = [];
  const reply = (m: object) => window.dispatchEvent(new MessageEvent('message', { data: m }));
  const run = (name: string, args: Record<string, unknown>) => {
    const result = execute(tools.find((t) => t.name === name)!, store, args).result as Record<string, unknown>;
    return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
  };
  const host = {
    postMessage: (m: Sent) => {
      sent.push(m);
      queueMicrotask(() => {
        if (m.method === 'ui/initialize') reply({ jsonrpc: '2.0', id: m.id, result: { hostContext: { theme: 'dark', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'] } } });
        else if (m.method === 'ui/notifications/initialized') {
          reply({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: {} } });
          reply({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: run('list_orders', {}) });
        } else if (m.method === 'tools/call') reply({ jsonrpc: '2.0', id: m.id, result: run(String(m.params!.name), (m.params!.arguments ?? {}) as Record<string, unknown>) });
        else if (m.method === 'ui/request-display-mode') reply({ jsonrpc: '2.0', id: m.id, result: { mode: m.params!.mode } });
        else if (m.id !== undefined) reply({ jsonrpc: '2.0', id: m.id, result: {} });
      });
    },
  };
  // The view lives in a frame: its parent is the host until the SDK hides it.
  Object.defineProperty(window, 'parent', { value: host, configurable: true, writable: true });
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
  const app = document.getElementById('app')!;
  app.getBoundingClientRect = () => ({ height: 321.4, width: 640, top: 0, left: 0, right: 640, bottom: 321.4, x: 0, y: 0, toJSON() {} }) as DOMRect;
  (window as unknown as { __STUDIO_TEST__: boolean }).__STUDIO_TEST__ = true;
  window.eval(embedded);
  window.eval(VIEW_SDK);
  window.eval(wrapScript(js));
  const of = (method: string) => sent.filter((m) => m.method === method);
  return { sent, of, store, errors: () => (window as unknown as { __viewErrors: string[] }).__viewErrors };
}

const $ = (s: string) => document.querySelector(s) as HTMLElement | null;
const click = async (el: HTMLElement | null) => { expect(el).not.toBeNull(); el!.click(); await settle(); };

afterEach(() => {
  document.body.innerHTML = '';
  for (const k of ['app', '__viewErrors', 'parent', 'frames', 'opener']) {
    try { delete (window as unknown as Record<string, unknown>)[k]; } catch { /* not configurable */ }
  }
});

const SHOW = `app.render((data) => app.html\`<div class="answer">\${data.items.length} orders</div><b id="v">\${app.fmt.money(app.sum(data.items, 'value'))}</b><span id="t">\${data.items[0].store}</span>\`);`;

describe('the view SDK', () => {
  it('completes the MCP Apps handshake, draws the result in the host\'s theme and reports its height', async () => {
    const host = mount(SHOW);
    await settle(60);
    const init = host.of('ui/initialize')[0]!;
    expect(init.params).toMatchObject({ appInfo: { name: expect.any(String), version: expect.any(String) }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2026-01-26' });
    expect(host.of('ui/notifications/initialized')).toHaveLength(1);
    expect($('.answer')!.textContent).toBe('2 orders');
    expect($('#v')!.textContent).toBe('£3,398.50');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(host.of('ui/notifications/size-changed').at(-1)!.params).toEqual({ height: 322 });
    expect(($('[data-sdk="fullscreen"]') as HTMLButtonElement).hidden).toBe(false);
  });

  it('hides the host from the view\'s code: its window is its own parent', async () => {
    mount(`window.__seen = window.parent === window && typeof top === 'undefined'; ${SHOW}`);
    await settle(60);
    expect((window as unknown as { __seen: boolean }).__seen).toBe(true);
  });

  it('escapes every value, and shows a plain string as text', async () => {
    const store = data();
    store.orders[0]!.store = '<img src=x onerror="window.__xss=1">';
    const host = mount(`${SHOW} app.on('click', '#plain', () => { app.render(() => '<b class="raw">raw</b>'); });`, store);
    await settle(60);
    expect($('#t')!.textContent).toBe('<img src=x onerror="window.__xss=1">');
    expect($('img')).toBeNull();
    const plain = document.createElement('button'); plain.id = 'plain'; $('#view')!.appendChild(plain);
    await click(plain);
    expect($('.raw')).toBeNull();
    expect($('#view')!.textContent).toBe('<b class="raw">raw</b>');
    expect(host.errors().join(' ')).toMatch(/plain string/);
  });

  it('sends nothing to the conversation without a click, and sends a message from one', async () => {
    const host = mount(`app.say('Sent on load'); app.render(() => app.html\`<button id="go">Go</button>\`); app.on('click', '#go', () => app.say('Recover A1 first.'));`);
    await settle(60);
    expect(host.of('ui/message')).toHaveLength(0);
    expect(host.errors().join(' ')).toMatch(/without a click/);
    await click($('#go'));
    expect(host.of('ui/message').map((m) => m.params)).toEqual([{ role: 'user', content: [{ type: 'text', text: 'Recover A1 first.' }] }]);
  });

  it('writes only after the person confirms in its own sheet, and reads without asking', async () => {
    const host = mount(`app.render(() => app.html\`<button id="w">Write</button>\`); app.on('click', '#w', async () => { const r = await app.call('add_note', { order_id: 'A1' }, { confirm: 'Write a note on A1?' }); if (r) app.say('Noted ' + r.created.note_id); });`);
    await settle(60);
    await click($('#w'));
    expect($('.sdk-sheet .sdk-q')!.textContent).toBe('Write a note on A1?');
    expect(host.of('tools/call')).toHaveLength(0);
    await click($('[data-sdk="cancel"]'));
    expect($('.sdk-sheet')).toBeNull();
    expect(host.of('tools/call')).toHaveLength(0);
    await click($('#w'));
    await click($('[data-sdk="confirm"]'));
    await settle(40);
    expect(host.of('tools/call').map((m) => m.params!.name)).toEqual(['add_note']);
    expect(host.store.notes).toHaveLength(1);
    expect(host.of('ui/message')[0]!.params!.content).toEqual([{ type: 'text', text: 'Noted N-0001' }]);
  });

  it('opens full screen only from a click, and draws for it', async () => {
    const host = mount(`app.fullscreen(); app.render((d, ctx) => app.html\`<div id="m">\${ctx.full ? 'full' : 'inline'}</div>\`);`);
    await settle(60);
    expect(host.of('ui/request-display-mode')).toHaveLength(0);
    await click($('[data-sdk="fullscreen"]'));
    await settle(40);
    expect(host.of('ui/request-display-mode')[0]!.params).toEqual({ mode: 'fullscreen' });
    expect($('#m')!.textContent).toBe('full');
    expect(document.documentElement.classList.contains('full')).toBe(true);
  });

  it('formats in the server\'s language and reads tones from status words', async () => {
    mount(`app.render(() => app.html\`<i id="a">\${app.fmt.money(72277.8)}</i><i id="b">\${app.fmt.money(6930)}</i><i id="c">\${app.fmt.pct(24)}</i><i id="d">\${app.fmt.datetime('2026-11-17T08:15:00Z')}</i><i id="e">\${[app.tone('Overdue'), app.tone('Awaiting approval'), app.tone('Not reserved'), app.tone('Paid')].join()}</i>\`);`);
    await settle(60);
    expect(['a', 'b', 'c', 'e'].map((id) => $(`#${id}`)!.textContent)).toEqual(['£72,277.80', '£6,930', '24%', 'bad,warn,warn,good']);
    expect($('#d')!.textContent).toMatch(/17 Nov.*08:15/);
  });
});

describe('a designed view against the official MCP Apps host bridge', () => {
  it('completes the handshake, reports its size, sends a message from a click and asks for full screen, all accepted as Cowork accepts them', async () => {
    const { AppBridge } = await import('@modelcontextprotocol/ext-apps/app-bridge');
    const store = data();
    const html = renderApp(server, view, { js: `${SHOW} app.on('click', '.answer', () => app.say('Work the two orders.'));` });
    document.body.innerHTML = html.slice(html.indexOf('<div class="app"'), html.indexOf('<script>'));
    const embedded = html.match(/<script>(window\.__VIEW__=[\s\S]*?)<\/script>/)![1]!;
    const events: string[] = [];
    type Msg = { jsonrpc: '2.0'; id?: number; method?: string; error?: { message: string } };
    const transport = {
      onmessage: undefined as ((m: Msg) => void) | undefined, onclose: undefined, onerror: undefined,
      async start() {}, async close() {},
      async send(m: Msg) { if (m.error) events.push(`refused ${m.error.message}`); queueMicrotask(() => window.dispatchEvent(new MessageEvent('message', { data: m }))); },
    };
    Object.defineProperty(window, 'parent', { value: { postMessage: (m: Msg) => queueMicrotask(() => transport.onmessage?.(m)) }, configurable: true, writable: true });
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
    document.getElementById('app')!.getBoundingClientRect = () => ({ height: 300, width: 640, top: 0, left: 0, right: 640, bottom: 300, x: 0, y: 0, toJSON() {} }) as DOMRect;
    const bridge = new AppBridge(null, { name: 'Cowork-like host', version: '1.0.0' }, { serverTools: {}, openLinks: {} }, {
      hostContext: { theme: 'light', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'], locale: 'en-GB' },
    });
    const result = execute(list, store, {}).result as Record<string, unknown>;
    bridge.oninitialized = () => { events.push('initialized'); void bridge.sendToolInput({ arguments: {} }).then(() => bridge.sendToolResult({ content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result })); };
    bridge.onmessage = async (p) => { events.push(`ui/message ${(p.content as { text: string }[]).map((c) => c.text).join('')}`); return {}; };
    bridge.onsizechange = (p) => { events.push(`size ${p.height}`); };
    bridge.onrequestdisplaymode = async (p) => { events.push(`mode ${p.mode}`); return { mode: p.mode }; };
    await bridge.connect(transport as unknown as Parameters<InstanceType<typeof AppBridge>['connect']>[0]);
    (window as unknown as { __STUDIO_TEST__: boolean }).__STUDIO_TEST__ = true;
    window.eval(embedded);
    window.eval(VIEW_SDK);
    window.eval(wrapScript(`${SHOW} app.on('click', '.answer', () => app.say('Work the two orders.'));`));
    for (let i = 0; i < 100 && !$('.answer'); i++) await settle(10);
    expect($('.answer')!.textContent).toBe('2 orders');
    await click($('.answer'));
    await click($('[data-sdk="fullscreen"]'));
    await settle(40);
    expect(events.filter((e) => e.startsWith('refused'))).toEqual([]);
    expect(events).toEqual(expect.arrayContaining(['initialized', 'size 300', 'ui/message Work the two orders.', 'mode fullscreen']));
  });
});
