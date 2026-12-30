/** Tests for lib/mcp/apps: bundle and stage tools, views checked against real results and dry runs, and a branded page that parses. */
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { calledBy, normalizeView, renderView, viewForTool, viewProblems, type AppView } from './apps';
import { execute, validateServer } from './executor';
import type { Dataset, DemoServer, DemoTool } from './types';
import { VIEW_RUNTIME } from './view-runtime';

const data = (): Dataset => ({
  orders: [
    { order_id: 'AW-1', store: 'Bristol', sku: 'CM300-M', value: 899, status: 'At risk', promise_at: '2026-10-04T16:00' },
    { order_id: 'AW-2', store: 'Bath', sku: 'RD100-S', value: 2499, status: 'At risk', promise_at: '2026-10-04T12:00' },
    { order_id: 'AW-3', store: 'Bristol', sku: 'CM300-M', value: 749, status: 'Recovered', promise_at: '2026-10-05T10:00' },
  ],
  stock: [
    { position_id: 'SP-1', sku: 'CM300-M', store: 'Gloucester', free: 2 },
    { position_id: 'SP-2', sku: 'RD100-S', store: 'Exeter', free: 1 },
  ],
  reservations: [],
});

const planner: DemoTool = {
  name: 'open_recovery_planner', description: 'Orders at risk and the stock that could fulfil them.', readOnly: true, example: { status: 'At risk' },
  inputSchema: { type: 'object', properties: { status: { type: 'string' } } },
  op: { kind: 'bundle', parts: [{ as: 'orders', collection: 'orders', filters: [{ arg: 'status', field: 'status', match: 'eq' }] }, { as: 'stock', collection: 'stock' }] },
};
const stage: DemoTool = {
  name: 'review_recovery_batch', description: 'Show proposed reservations for approval.', readOnly: true,
  example: { items: [{ order_id: 'AW-1', position_id: 'SP-1', cost_gbp: 12 }, { order_id: 'AW-9', position_id: 'SP-2', cost_gbp: 20 }] },
  inputSchema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object' } } }, required: ['items'] },
  op: { kind: 'stage', items: 'items', collection: 'orders', key: 'order_id', include: ['store', 'sku', 'value'] },
};
const reserve: DemoTool = {
  name: 'reserve_unit', description: 'Reserve a unit.', readOnly: false, example: { order_id: 'AW-1', position_id: 'SP-1' },
  inputSchema: { type: 'object', properties: { order_id: { type: 'string' }, position_id: { type: 'string' } }, required: ['order_id', 'position_id'] },
  op: { kind: 'create', collection: 'reservations', key: 'reservation_ref', prefix: 'RSV-', fields: [{ arg: 'order_id', field: 'order_id' }, { arg: 'position_id', field: 'position_id' }], also: [{ collection: 'stock', key: 'position_id', arg: 'position_id', increment: { free: -1 } }] },
};
const search: DemoTool = {
  name: 'search_orders', description: 'Search orders.', readOnly: true, example: {},
  inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
  op: { kind: 'search', collection: 'orders' },
};
const tools = [planner, stage, reserve, search];

describe('stage and bundle operations', () => {
  it('bundles several filtered lists in one call', () => {
    const r = execute(planner, data(), { status: 'at risk' }).result as { orders: unknown[]; stock: unknown[]; totals: Record<string, number> };
    expect(r.orders).toHaveLength(2);
    expect(r.stock).toHaveLength(2);
    expect(r.totals).toEqual({ orders: 2, stock: 2 });
  });

  it('applies a query only to the parts that name text fields', () => {
    const withText: DemoTool = { ...planner, op: { kind: 'bundle', parts: [{ as: 'orders', collection: 'orders', text: ['store'] }, { as: 'stock', collection: 'stock' }] } };
    const r = execute(withText, data(), { query: 'Bath' }).result as { orders: unknown[]; stock: unknown[] };
    expect(r.orders).toHaveLength(1);
    expect(r.stock).toHaveLength(2);
  });

  it('never matches an item without a key to a record', () => {
    const r = execute(stage, data(), { items: [{ position_id: 'SP-1' }] }).result as { items: Record<string, unknown>[] };
    expect(r.items[0].found).toBe(false);
    expect(r.items[0].store).toBeUndefined();
    expect(validateServer([{ ...stage, op: { ...stage.op, match: 'id' } as DemoTool['op'] }], data()).join(' ')).toMatch(/"id" is not a field of orders/);
  });

  it('stages proposed items, enriched from their records, without writing', () => {
    const d = data();
    const { result, wrote } = execute(stage, d, stage.example);
    const r = result as { items: Record<string, unknown>[]; staged: boolean };
    expect(wrote).toBe(false);
    expect(r.staged).toBe(true);
    expect(r.items[0]).toMatchObject({ order_id: 'AW-1', store: 'Bristol', found: true, cost_gbp: 12 });
    expect(r.items[1]).toMatchObject({ order_id: 'AW-9', found: false });
    expect(d.reservations).toHaveLength(0);
    expect(() => execute(stage, d, { items: [] })).toThrow(/items/);
    expect(() => execute({ ...stage, inputSchema: { ...stage.inputSchema, required: [] } }, d, {})).toThrow(/proposed items/);
    expect((execute(stage, d, { items: JSON.stringify([{ order_id: 'AW-2' }]) }).result as { count: number }).count).toBe(1);
  });

  it('validates stage and bundle definitions', () => {
    expect(validateServer(tools, data())).toEqual([]);
    expect(validateServer([{ ...stage, readOnly: false, example: {} }], data()).join(' ')).toMatch(/readOnly.*realistic proposed items|realistic proposed items.*readOnly/s);
    expect(validateServer([{ ...planner, op: { kind: 'bundle', parts: [{ as: 'x', collection: 'nope' }] } }], data()).join(' ')).toMatch(/does not exist/);
  });
});

const reviewView: AppView = {
  id: 'approve-batch', title: 'Approve the recovery batch', purpose: 'review', skill: 'recover-orders', moment: 'Step 4 — before reserving', tools: ['review_recovery_batch'],
  blocks: [
    { kind: 'note', text: 'Routine recoveries up to **£35** are pre-approved.', tone: 'brand' },
    {
      kind: 'review', title: 'Proposed reservations', path: 'items', key: 'order_id', titleField: 'order_id',
      columns: [{ field: 'store', label: 'Store' }, { field: 'cost_gbp', label: 'Cost', format: 'money' }],
      edit: [{ field: 'position_id', label: 'Stock position' }], total: { field: 'cost_gbp', label: 'Total', format: 'money' },
      commit: { tool: 'reserve_unit', args: { order_id: '{order_id}', position_id: '{position_id}' }, label: 'Reserve', confirm: 'Reserve {count} units?' },
      line: '{order_id}: {result.created.reservation_ref}', message: '{done} reserved, {failed} failed:\n{list}',
    },
  ],
};
const pickerView: AppView = {
  id: 'choose-orders', title: 'Choose orders to recover', purpose: 'collect', tools: ['open_recovery_planner'],
  blocks: [{
    kind: 'picker', title: 'At-risk orders', path: 'orders', key: 'order_id', titleField: 'order_id', subtitleField: 'store', groupBy: 'store', facets: ['store'],
    assign: { label: 'Fulfil from', path: 'stock', match: 'sku', on: 'sku', titleField: 'store', fields: [{ field: 'free', label: 'Free' }] },
    line: '{order_id} from {option.store}', submit: { label: 'Plan recovery', message: 'Plan recovery for {count} orders:\n{list}' },
  }],
};
const dashboardView: AppView = {
  id: 'recovery-board', title: 'Today’s recoveries', purpose: 'present', tools: ['search_orders'],
  blocks: [
    { kind: 'kpis', path: 'items', items: [{ label: 'Orders', metric: 'count' }, { label: 'Value', metric: 'sum', field: 'value', format: 'money' }, { label: 'At risk', metric: 'count', where: { field: 'status', equals: 'At risk' }, tone: 'bad' }] },
    { kind: 'chart', title: 'By status', path: 'items', type: 'donut', groupBy: 'status', metric: 'count', width: 'half' },
    { kind: 'timeline', title: 'Promises', path: 'items', dateField: 'promise_at', titleField: 'order_id', statusField: 'status', width: 'half' },
    { kind: 'board', title: 'By status', path: 'items', laneField: 'status', titleField: 'order_id', subtitleField: 'store' },
  ],
};

describe('MCP App views', () => {
  it('accepts well-formed views checked against real results and dry runs', () => {
    expect(viewProblems(reviewView, tools, data())).toEqual([]);
    expect(viewProblems(pickerView, tools, data())).toEqual([]);
    expect(viewProblems(dashboardView, tools, data())).toEqual([]);
  });

  it('reports wrong paths and fields with what is available', () => {
    const bad: AppView = { ...dashboardView, blocks: [{ kind: 'table', title: 'Orders', path: 'rows', columns: [{ field: 'order_id', label: 'Order' }] }, { kind: 'board', title: 'X', path: 'items', laneField: 'stage', titleField: 'order_id' }] };
    const problems = viewProblems(bad, tools, data()).join('\n');
    expect(problems).toMatch(/path "rows" is not a list.*Lists there: items/);
    expect(problems).toMatch(/laneField "stage" is not a field of items\. Fields: order_id, store/);
  });

  it('dry-runs commits and rejects read-only commits, missing arguments and unknown result paths', () => {
    const broken: AppView = {
      ...reviewView,
      blocks: [{ ...reviewView.blocks![1], commit: { tool: 'reserve_unit', args: { order_id: '{order_id}' }, label: 'Reserve' }, line: '{order_id}: {result.created.nope}' }],
    };
    const problems = viewProblems(broken, tools, data()).join('\n');
    expect(problems).toMatch(/Missing required argument: position_id/);
    const readOnly: AppView = { ...reviewView, blocks: [{ ...reviewView.blocks![1], commit: { tool: 'search_orders', args: {}, label: 'Go' } }] };
    expect(viewProblems(readOnly, tools, data()).join('\n')).toMatch(/read-only/);
    const wrongPath: AppView = { ...reviewView, blocks: [{ ...reviewView.blocks![1], line: '{order_id}: {result.created.nope}' }] };
    expect(viewProblems(wrongPath, tools, data()).join('\n')).toMatch(/result\.created\.nope/);
  });

  it('requires confirm text on write actions and a dependency that links', () => {
    const act: AppView = { ...dashboardView, blocks: [{ kind: 'table', title: 'Orders', path: 'items', columns: [{ field: 'order_id', label: 'Order' }], actions: [{ label: 'Reserve', tool: 'reserve_unit', args: { order_id: '{order_id}', position_id: 'SP-1' } }] }] };
    expect(viewProblems(act, tools, data()).join('\n')).toMatch(/add confirm text/);
    const unlinked: AppView = { ...pickerView, blocks: [{ ...pickerView.blocks![0], assign: { ...pickerView.blocks![0].assign!, on: 'store' } }] };
    expect(viewProblems(unlinked, tools, data()).join('\n')).toMatch(/no item's store matches/);
  });

  it('binds each tool to the view it opens, never to a write the view calls', () => {
    const bad: AppView = { ...reviewView, tools: ['review_recovery_batch', 'reserve_unit'] };
    expect(viewProblems(bad, tools, data()).join('\n')).toMatch(/reserve_unit is called by the view/);
    const misfit: AppView = { ...dashboardView, tools: ['search_orders', 'open_recovery_planner'] };
    expect(viewProblems(misfit, tools, data()).join('\n')).toMatch(/open_recovery_planner's result does not fit/);
    const views = [bad, dashboardView];
    expect(viewForTool(views, reserve)).toBeUndefined();
    expect(viewForTool(views, stage)?.id).toBe('approve-batch');
    expect(viewForTool(views, search)?.id).toBe('recovery-board');
  });

  it('never opens a designed view from a write its app calls, while the tool that opens it still does', () => {
    const app = { js: "app.render(() => app.html`x`); app.call('reserve_unit', {}); app.call('search_orders', {});", calls: ['reserve_unit', 'search_orders'], at: '' };
    const designed: AppView = { ...dashboardView, app };
    expect([...calledBy(designed)]).toEqual(['reserve_unit']);
    expect(viewProblems(designed, tools, data())).toEqual([]);
    expect(viewForTool([designed], reserve)).toBeUndefined();
    expect(viewForTool([designed], search)?.id).toBe('recovery-board');
  });

  it('converts views saved before blocks existed', () => {
    const legacy = normalizeView({
      id: 'old', kind: 'record', title: 'Order', tools: ['search_orders'],
      record: { titleField: 'order_id', statusField: 'status', sections: [{ title: 'Details', fields: [{ field: 'store', label: 'Store' }] }], related: [{ path: 'item.notes', title: 'Notes', columns: [] }] },
    });
    expect(legacy.purpose).toBe('record');
    expect(legacy.blocks.map((b) => b.kind)).toEqual(['hero', 'fields', 'table']);
    expect(normalizeView({ id: 'd', kind: 'dashboard', title: 'D', tools: ['x'], chart: { title: 'c', groupBy: 's', metric: 'count' } }).blocks.map((b) => b.kind)).toEqual(['chart', 'table']);
    expect(normalizeView({ id: 'f', kind: 'form', title: 'F', tools: ['x'], form: { tool: 'x', submitLabel: 'Go' } }).purpose).toBe('collect');
  });

  it('renders a self-contained, branded document whose script parses', () => {
    const server = { name: 'Orbit (demo)', system: 'Orbit OMS', tools, brand: { name: 'Adventure Works', primary: '#F2F2F2', accent: '#E0E0E0', logoText: 'AW', header: 'light', font: 'serif' } } as unknown as DemoServer;
    const html = renderView(server, reviewView);
    expect(html).toContain('hdr-light');
    expect(html).toContain('--on-brand:#101828');
    expect(html).toContain('Georgia');
    expect(html).toContain('Needs approval');
    expect(html).not.toContain('</script><script>alert');
    const script = html.match(/<script>window\.__VIEW__=([\s\S]*?);window\.__TOOLS__/)![1];
    expect(JSON.parse(script).blocks).toHaveLength(2);
    expect(() => new Script(VIEW_RUNTIME)).not.toThrow();
    expect(VIEW_RUNTIME).not.toContain('${');
  });
});
