/** Tests for lib/mcp/executor: demo tools search, get, create and aggregate, side effects never go below zero, examples are checked. */
import { describe, expect, it } from 'vitest';
import { execute, validateServer, ToolError } from './executor';
import type { Dataset, DemoTool } from './types';

const data = (): Dataset => ({
  orders: [
    { order_id: 'AW-1', store: 'Bristol', value: 899, status: 'at_risk', promise_at: '2026-09-12T16:00' },
    { order_id: 'AW-2', store: 'Bath', value: 2499, status: 'at_risk', promise_at: '2026-09-12T12:00' },
    { order_id: 'AW-3', store: 'Bristol', value: 749, status: 'recovered', promise_at: '2026-09-13T10:00' },
  ],
  notes: [{ note_id: 'N1', order_id: 'AW-1', text: 'Customer called' }],
});

const search: DemoTool = {
  name: 'search_orders', description: 'Search orders', readOnly: true, example: { store: 'bristol' },
  inputSchema: { type: 'object', properties: { query: { type: 'string' }, store: { type: 'string' }, min_value: { type: 'number' }, limit: { type: 'integer' } } },
  op: { kind: 'search', collection: 'orders', text: ['order_id', 'status'], filters: [{ arg: 'store', field: 'store', match: 'eq' }, { arg: 'min_value', field: 'value', match: 'gte' }], sort: { field: 'promise_at', dir: 'asc' } },
};
const get: DemoTool = {
  name: 'get_order', description: 'Get one order', readOnly: true, example: { order_id: 'AW-1' },
  inputSchema: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] },
  op: { kind: 'get', collection: 'orders', key: 'order_id', arg: 'order_id', include: [{ collection: 'notes', field: 'order_id', as: 'notes' }] },
};
const add: DemoTool = {
  name: 'add_note', description: 'Add a note', readOnly: false, example: { order_id: 'AW-2', text: 'Transfer booked' },
  inputSchema: { type: 'object', properties: { order_id: { type: 'string' }, text: { type: 'string' } }, required: ['order_id', 'text'] },
  op: { kind: 'create', collection: 'notes', key: 'note_id', prefix: 'N-', fields: [{ arg: 'order_id', field: 'order_id' }, { arg: 'text', field: 'text' }] },
};
const count: DemoTool = {
  name: 'orders_by_status', description: 'Count by status', readOnly: true, example: {},
  inputSchema: { type: 'object', properties: {} },
  op: { kind: 'aggregate', collection: 'orders', metric: 'sum', field: 'value', groupBy: 'status' },
};

describe('demo MCP executor', () => {
  it('filters, searches and sorts', () => {
    const r = execute(search, data(), { store: 'BRISTOL', min_value: 800 }).result as { total: number; items: { order_id: string }[] };
    expect(r.total).toBe(1);
    expect(r.items[0].order_id).toBe('AW-1');
    const q = execute(search, data(), { query: 'recovered' }).result as { total: number };
    expect(q.total).toBe(1);
  });
  it('gets a record with related records and refuses unknown ids', () => {
    const r = execute(get, data(), { order_id: 'aw-1' }).result as { item: { value: number }; notes: unknown[] };
    expect(r.item.value).toBe(899);
    expect(r.notes).toHaveLength(1);
    expect(() => execute(get, data(), { order_id: 'nope' })).toThrow(ToolError);
    expect(() => execute(get, data(), {})).toThrow(/Missing required argument/);
  });
  it('creates records with generated ids and persists into the dataset', () => {
    const d = data();
    const r = execute(add, d, { order_id: 'AW-2', text: 'Transfer booked' });
    expect(r.wrote).toBe(true);
    expect(d.notes).toHaveLength(2);
    expect((r.result as { created: { note_id: string } }).created.note_id).toBe('N-0002');
  });
  it('aggregates by group', () => {
    const r = execute(count, data(), {}).result as { groups: { group: string; value: number }[] };
    expect(r.groups.find((g) => g.group === 'at_risk')?.value).toBe(3398);
  });
  it('applies side effects to related records and refuses to go below zero', () => {
    const d: Dataset = { stock: [{ position_id: 'SP-1', free: 1, committed: 0 }], reservations: [] };
    const reserve: DemoTool = {
      name: 'reserve_unit', description: 'Reserve', readOnly: false, example: { position_id: 'SP-1' },
      inputSchema: { type: 'object', properties: { position_id: { type: 'string' } }, required: ['position_id'] },
      op: { kind: 'create', collection: 'reservations', key: 'reservation_id', prefix: 'RSV-', fields: [{ arg: 'position_id', field: 'position_id' }],
        also: [{ collection: 'stock', key: 'position_id', arg: 'position_id', increment: { free: -1, committed: 1 } }] },
    };
    execute(reserve, d, { position_id: 'SP-1' });
    expect(d.stock[0]).toMatchObject({ free: 0, committed: 1 });
    expect(d.reservations).toHaveLength(1);
    expect(() => execute(reserve, d, { position_id: 'SP-1' })).toThrow(/no free left/);
    expect(d.reservations).toHaveLength(1);
  });
  it('validates tools against the data and their own examples', () => {
    expect(validateServer([search, get, add, count], data())).toEqual([]);
    const broken: DemoTool = { ...search, name: 'Bad Name', example: { store: 'Leeds' } };
    const problems = validateServer([broken], data());
    expect(problems.join(' ')).toMatch(/snake_case/);
    expect(problems.join(' ')).toMatch(/return no records/);
  });
});
