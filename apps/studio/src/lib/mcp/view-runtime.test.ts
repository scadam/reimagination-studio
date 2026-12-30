// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { tFor } from '../i18n/catalogs';
import { renderView, type AppView } from './apps';
import { execute } from './executor';
import type { Dataset, DemoServer, DemoTool } from './types';
import { VIEW_RUNTIME } from './view-runtime';

/** The view runtime against a stub MCP Apps host that runs tools on a copy of the data. */
type Sent = { method?: string; params?: Record<string, unknown> };
function mount(view: AppView, tools: DemoTool[], data: Dataset, opener: string, args: Record<string, unknown>, fail: string[] = [], locale?: string) {
  const html = renderView({ name: 'Test (demo)', system: 'Test system', tools, locale } as unknown as DemoServer, view, tools);
  document.body.innerHTML = html.slice(html.indexOf('<div class="app">'), html.indexOf('<script>'));
  const embedded = html.match(/<script>(window\.__VIEW__=[\s\S]*?)<\/script>/)![1];
  const sent: Sent[] = [];
  const reply = (data: object) => window.dispatchEvent(new MessageEvent('message', { data }));
  const run = (name: string, a: Record<string, unknown>) => {
    if (fail.includes(name)) return { isError: true, content: [{ type: 'text', text: `${name} failed` }] };
    const tool = tools.find((t) => t.name === name)!;
    const result = execute(tool, data, a).result;
    return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
  };
  window.postMessage = ((m: { id?: number; method?: string; params?: Record<string, unknown> }) => {
    sent.push(m);
    queueMicrotask(() => {
      if (m.method === 'ui/initialize') reply({ jsonrpc: '2.0', id: m.id, result: { hostContext: { theme: 'light' } } });
      else if (m.method === 'ui/notifications/initialized') {
        reply({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: args } });
        reply({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: run(opener, args) });
      } else if (m.method === 'tools/call') reply({ jsonrpc: '2.0', id: m.id, result: run(String(m.params!.name), (m.params!.arguments ?? {}) as Record<string, unknown>) });
      else if (m.id !== undefined) reply({ jsonrpc: '2.0', id: m.id, result: {} });
    });
  }) as typeof window.postMessage;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
  window.eval(embedded);
  window.eval(VIEW_RUNTIME);
  const calls = () => sent.filter((m) => m.method === 'tools/call').map((m) => `${m.params!.name}(${JSON.stringify(m.params!.arguments)})`);
  const messages = () => sent.filter((m) => m.method === 'ui/message').map((m) => (m.params!.content as { text: string }[]).map((c) => c.text).join('\n'));
  return { calls, messages };
}
const settle = () => new Promise((r) => setTimeout(r, 20));
const click = async (el: Element | null) => { expect(el).not.toBeNull(); (el as HTMLElement).click(); await settle(); };
const $ = (s: string) => document.querySelector(s);

const data = (): Dataset => ({
  orders: [
    { order_id: 'A1', store: 'North', group: 'T1', status: 'At risk' },
    { order_id: 'A2', store: 'South', group: 'T1', status: 'At risk' },
    { order_id: 'A3', store: 'North', group: 'T2', status: 'At risk' },
  ],
  batches: [{ batch_id: 'B1', state: 'open' }],
  notes: [],
});
const list: DemoTool = { name: 'list_orders', description: '', readOnly: true, example: {}, inputSchema: { type: 'object', properties: {} }, op: { kind: 'search', collection: 'orders' } };
const cancel: DemoTool = { name: 'cancel_order', description: '', readOnly: false, example: { order_id: 'A1' }, inputSchema: { type: 'object', properties: { order_id: { type: 'string' } } }, op: { kind: 'action', collection: 'orders', key: 'order_id', arg: 'order_id', set: { status: 'Cancelled' }, message: 'Cancelled {order_id}' } };
const close: DemoTool = { name: 'close_batch', description: '', readOnly: false, example: { batch_id: 'B1' }, inputSchema: { type: 'object', properties: { batch_id: { type: 'string' } } }, op: { kind: 'action', collection: 'batches', key: 'batch_id', arg: 'batch_id', set: { state: 'closed' }, message: 'Closed' } };
const note: DemoTool = { name: 'add_note', description: '', readOnly: false, example: { order_id: 'A1' }, inputSchema: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] }, op: { kind: 'create', collection: 'notes', key: 'note_id', prefix: 'N-', fields: [{ arg: 'order_id', field: 'order_id' }] } };
const tools = [list, cancel, close, note];

afterEach(() => { document.body.innerHTML = ''; });

describe('view runtime', () => {
  it('confirms only the prompt that is showing', async () => {
    const view: AppView = { id: 'v', title: 'Orders', purpose: 'present', tools: ['list_orders'], blocks: [
      { kind: 'table', title: 'Orders', path: 'items', columns: [{ field: 'order_id', label: 'Order' }], actions: [{ label: 'Cancel', tool: 'cancel_order', args: { order_id: '{order_id}' }, confirm: 'Cancel {order_id}?' }] },
      { kind: 'actions', path: 'input', actions: [{ label: 'Close batch', tool: 'close_batch', args: { batch_id: 'B1' }, confirm: 'Close the batch?' }] },
    ] };
    const host = mount(view, tools, data(), 'list_orders', {});
    await settle();
    await click($('[data-act="0:0:0"]'));
    expect($('[data-b="0"] [data-yes]')).not.toBeNull();
    await click($('[data-act="1:-1:0"]'));
    expect($('[data-b="0"] [data-yes]')).toBeNull();
    await click($('[data-b="1"] [data-yes]'));
    expect(host.calls()[0]).toBe('close_batch({"batch_id":"B1"})');
    // The opening tool is read-only, so the view re-reads it to show the change.
    expect(host.calls()[1]).toBe('list_orders({})');
  });

  it('never re-runs a write that opened the view', async () => {
    const view: AppView = { id: 'w', title: 'Note', purpose: 'record', tools: ['add_note'], blocks: [
      { kind: 'actions', path: 'created', actions: [{ label: 'Cancel order', tool: 'cancel_order', args: { order_id: '{order_id}' } }] },
    ] };
    const host = mount(view, tools, data(), 'add_note', { order_id: 'A2' });
    await settle();
    await click($('[data-act="0:-1:0"]'));
    expect(host.calls()).toEqual(['cancel_order({"order_id":"A2"})']);
  });

  it('commits approved rows once, keeps the result after a row action, and reports to the chat', async () => {
    const view: AppView = { id: 'r', title: 'Approve notes', purpose: 'review', tools: ['list_orders'], blocks: [
      { kind: 'review', title: 'Notes', path: 'items', key: 'order_id', titleField: 'order_id', commit: { tool: 'add_note', args: { order_id: '{order_id}' }, label: 'Write notes' }, line: '{order_id}: {result.created.note_id}', message: '{done} written, {skipped} skipped:\n{list}' },
      { kind: 'table', title: 'Orders', path: 'items', columns: [{ field: 'order_id', label: 'Order' }], actions: [{ label: 'Cancel', tool: 'cancel_order', args: { order_id: '{order_id}' }, confirm: 'Cancel?' }] },
    ] };
    const host = mount(view, tools, data(), 'list_orders', {});
    await settle();
    const boxes = document.querySelectorAll<HTMLInputElement>('[data-sel^="0:"]');
    boxes[1].checked = false; boxes[1].dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect($('.rv-sum .sum')!.textContent).toContain('2 of 3 selected');
    expect(($('#decision') as HTMLElement).hidden).toBe(false);
    await click($('[data-commit="0"]'));
    await settle();
    expect(host.calls()).toEqual(['add_note({"order_id":"A1"})', 'add_note({"order_id":"A3"})']);
    expect(host.messages()[0]).toBe('2 written, 1 skipped:\n- A1: N-0001\n- A3: N-0002');
    await click($('[data-act="1:0:0"]'));
    await click($('[data-b="1"] [data-yes]'));
    expect($('[data-commit="0"]')).toBeNull();
    expect($('[data-b="0"] .foot')!.textContent).toContain('2 committed');
    expect(($('#decision') as HTMLElement).hidden).toBe(true);
  });

  it('keeps ticks and edits on the same records when a re-read shifts the rows', async () => {
    const atRisk: DemoTool = { ...list, name: 'list_at_risk', example: { status: 'At risk' }, inputSchema: { type: 'object', properties: { status: { type: 'string' } } }, op: { kind: 'search', collection: 'orders', filters: [{ arg: 'status', field: 'status', match: 'eq' }] } };
    const view: AppView = { id: 'k', title: 'Pick and approve', purpose: 'collect', tools: ['list_at_risk'], blocks: [
      { kind: 'picker', title: 'Orders', path: 'items', key: 'order_id', titleField: 'order_id', line: '{order_id}', submit: { label: 'Go', message: '{count}: {list}' } },
      { kind: 'review', title: 'Notes', path: 'items', key: 'order_id', titleField: 'order_id', edit: [{ field: 'store', label: 'Store' }], commit: { tool: 'add_note', args: { order_id: '{order_id}', store: '{store}' }, label: 'Write' }, message: '{list}', line: '{order_id} {store}' },
      { kind: 'table', title: 'Orders', path: 'items', columns: [{ field: 'order_id', label: 'Order' }], actions: [{ label: 'Cancel', tool: 'cancel_order', args: { order_id: '{order_id}' }, confirm: 'Cancel?' }] },
    ] };
    const noteWithStore: DemoTool = { ...note, inputSchema: { type: 'object', properties: { order_id: { type: 'string' }, store: { type: 'string' } }, required: ['order_id'] } };
    const host = mount(view, [atRisk, cancel, close, noteWithStore], data(), 'list_at_risk', { status: 'At risk' });
    await settle();
    const pick = document.querySelectorAll<HTMLInputElement>('[data-sel^="0:"]');
    pick[1].checked = true; pick[1].dispatchEvent(new Event('change', { bubbles: true }));
    const edit = document.querySelectorAll<HTMLInputElement>('[data-edit^="1:1:"]')[0];
    edit.value = 'East'; edit.dispatchEvent(new Event('input', { bubbles: true }));
    for (const n of [0, 2]) {
      const box = document.querySelectorAll<HTMLInputElement>('[data-sel^="1:"]')[n];
      box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await settle();
    // Cancelling A1 removes it from the at-risk list, so every row moves up one place.
    await click($('[data-act="2:0:0"]'));
    await click($('[data-b="2"] [data-yes]'));
    expect(document.querySelectorAll('[data-b="0"] .pk').length).toBe(2);
    await click($('[data-submit="0"]'));
    expect(host.messages()[0]).toBe('1: - A2');
    await click($('[data-commit="1"]'));
    await settle();
    expect(host.calls().filter((c) => c.startsWith('add_note'))).toEqual(['add_note({"order_id":"A2","store":"East"})']);
  });

  it('keeps rows with the same key apart', async () => {
    const twoLines: DemoTool = { ...list, name: 'stage_lines', example: {}, op: { kind: 'search', collection: 'lines' } };
    const d = { ...data(), lines: [{ order_id: 'A1', position: 'P1' }, { order_id: 'A1', position: 'P2' }] };
    const noteWithPos: DemoTool = { ...note, inputSchema: { type: 'object', properties: { order_id: { type: 'string' }, position: { type: 'string' } }, required: ['order_id'] } };
    const view: AppView = { id: 'd', title: 'Lines', purpose: 'review', tools: ['stage_lines'], blocks: [
      { kind: 'review', title: 'Lines', path: 'items', key: 'order_id', titleField: 'order_id', edit: [{ field: 'position', label: 'Position' }], commit: { tool: 'add_note', args: { order_id: '{order_id}', position: '{position}' }, label: 'Write' }, message: '{list}' },
    ] };
    const host = mount(view, [twoLines, noteWithPos], d, 'stage_lines', {});
    await settle();
    const edit = document.querySelectorAll<HTMLInputElement>('[data-edit^="0:1:"]')[0];
    edit.value = 'P9'; edit.dispatchEvent(new Event('input', { bubbles: true }));
    await click($('[data-commit="0"]'));
    await settle();
    expect(host.calls()).toEqual(['add_note({"order_id":"A1","position":"P1"})', 'add_note({"order_id":"A1","position":"P9"})']);
  });

  it('remembers the chosen option itself, not its place in the list', async () => {
    const d: Dataset = { orders: [{ order_id: 'O1', sku: 'S' }], stock: [{ position_id: 'P1', sku: 'S', free: 1 }, { position_id: 'P2', sku: 'S', free: 1 }, { position_id: 'P3', sku: 'S', free: 1 }] };
    const options: DemoTool = { ...list, name: 'open_options', example: { min_free: 1 }, inputSchema: { type: 'object', properties: { min_free: { type: 'number' } } }, op: { kind: 'bundle', parts: [{ as: 'orders', collection: 'orders' }, { as: 'stock', collection: 'stock', filters: [{ arg: 'min_free', field: 'free', match: 'gte' }] }] } };
    const hold: DemoTool = { name: 'hold_unit', description: '', readOnly: false, example: { position_id: 'P1' }, inputSchema: { type: 'object', properties: { position_id: { type: 'string' } } }, op: { kind: 'action', collection: 'stock', key: 'position_id', arg: 'position_id', set: { free: 0 }, message: 'Held' } };
    const view: AppView = { id: 'o', title: 'Options', purpose: 'collect', tools: ['open_options'], blocks: [
      { kind: 'picker', title: 'Orders', path: 'orders', key: 'order_id', titleField: 'order_id', assign: { label: 'From', path: 'stock', match: 'sku', on: 'sku', titleField: 'position_id' }, line: '{order_id} from {option.position_id}', submit: { label: 'Go', message: '{list}' } },
      { kind: 'table', title: 'Stock', path: 'stock', columns: [{ field: 'position_id', label: 'Position' }], actions: [{ label: 'Hold', tool: 'hold_unit', args: { position_id: '{position_id}' }, confirm: 'Hold?' }] },
    ] };
    const host = mount(view, [options, hold], d, 'open_options', { min_free: 1 });
    await settle();
    const box = $('[data-sel="0:0"]') as HTMLInputElement;
    box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    const select = $('[data-pick="0:0"]') as HTMLSelectElement;
    select.value = 'position_id=P2'; select.dispatchEvent(new Event('change', { bubbles: true }));
    // Holding P1 removes it from the options, so P2 moves to the top of the list.
    await click($('[data-act="1:0:0"]'));
    await click($('[data-b="1"] [data-yes]'));
    await click($('[data-submit="0"]'));
    expect(host.messages()[0]).toBe('- O1 from P2');
  });

  it('selects only visible rows in a group and unlocks after a failed submit', async () => {
    const view: AppView = { id: 'p', title: 'Pick', purpose: 'collect', tools: ['list_orders'], blocks: [
      { kind: 'picker', title: 'Orders', path: 'items', key: 'order_id', titleField: 'order_id', groupBy: 'group', facets: ['store'], line: '{order_id}', submit: { label: 'Go', message: '{count}: {list}', tool: 'cancel_order', args: { order_id: '{keys}' } } },
    ] };
    const host = mount(view, tools, data(), 'list_orders', {}, ['cancel_order']);
    await settle();
    await click($('[data-facet="0"][data-v="North"]'));
    await click($('[data-grp="0"][data-g="T1"]'));
    await click($('[data-submit="0"]'));
    expect(host.calls()).toEqual(['cancel_order({"order_id":["A1"]})']);
    expect(host.messages()).toEqual([]);
    expect($('[data-submit="0"]')).not.toBeNull();
    expect(document.querySelector('.err')!.textContent).toContain('cancel_order failed');
  });

  it('speaks the language the server was designed in: messages and number formats', async () => {
    const view = { id: 'v', title: 'Commandes', purpose: 'present', tools: ['list_orders'], blocks: [
      { kind: 'kpis', path: 'items', items: [{ label: 'Total', metric: 'sum', field: 'amount', format: 'number' }] },
      { kind: 'chart', type: 'bar', title: 'Vide', path: 'none', groupBy: 'store' },
    ] } as unknown as AppView;
    const d = data();
    d.orders = d.orders.map((o, i) => ({ ...o, amount: 1234.5 * (i + 1) }));
    mount(view, tools, d, 'list_orders', {}, [], 'fr-FR');
    await settle();
    expect($('.kpi .v')!.textContent).toBe(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(7407));
    expect($('.empty')!.textContent).toBe(tFor('fr-FR')('view.noData'));
    expect($('footer')!.textContent).toBe(tFor('fr-FR')('view.footer', { system: 'Test system' }));
  });

  it('colours status chips from whole status words in each language', async () => {
    const statuses = ['未確定', 'awaiting activation', 'Annulées', 'En retard', 'Aprobado', 'Pendientes', '已完成', 'Unique visitors'];
    const d: Dataset = { orders: statuses.map((status, i) => ({ order_id: `S${i}`, status })), batches: [], notes: [] };
    const view = { id: 'v', title: 'T', purpose: 'present', tools: ['list_orders'], blocks: [
      { kind: 'table', path: 'items', columns: [{ field: 'order_id', label: 'Id' }, { field: 'status', label: 'Status' }], statusField: 'status' },
    ] } as unknown as AppView;
    mount(view, tools, d, 'list_orders', {});
    await settle();
    const tone = (text: string) => [...document.querySelectorAll('.chip')].find((c) => c.textContent === text)?.className.replace('chip', '').trim();
    expect(tone('未確定')).toBe('warn');
    expect(tone('awaiting activation')).toBe('');
    expect(tone('Annulées')).toBe('bad');
    expect(tone('En retard')).toBe('bad');
    expect(tone('Aprobado')).toBe('good');
    expect(tone('Pendientes')).toBe('warn');
    expect(tone('已完成')).toBe('good');
    expect(tone('Unique visitors')).toBe('');
  });
});
