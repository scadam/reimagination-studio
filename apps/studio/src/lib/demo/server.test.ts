/** Tests for lib/demo/server: a scripted demo server has only the planned tools, linked synthetic data and views that pass the checks. */
import { describe, expect, it } from 'vitest';
import { viewProblems, type AppView } from '../mcp/apps';
import { execute, validateServer } from '../mcp/executor';
import type { Dataset, DemoTool } from '../mcp/types';
import type { ToolNeed, Workshop } from '../model';
import { describeTool, isWrite, kindOf } from './plan';
import { designServer } from './server';

const workshop = (customer = 'Contoso Bank (conformance)'): Workshop => ({
  id: 'w_1', customerId: 'c_1', processId: 'p_1', name: 'Workshop', createdAt: '', updatedAt: '', context: { customer, process: 'Supplier onboarding' }, notes: '',
  evidence: [], suggestions: [], toolNeeds: [], servers: [], skills: [],
});
const needOf = (system: string, names: string[]): ToolNeed => ({
  id: 't_1', system, why: 'It is a system of record outside Microsoft 365, so Work IQ cannot read it.',
  tools: names.map((name) => ({ name, readOnly: !isWrite(name), description: describeTool(name, system) })),
});

const NEEDS: [string, ToolNeed][] = [
  ['the reference specification', needOf('supplier-records', ['search_suppliers', 'get_screening_result'])],
  ['an order system with reads and writes', needOf('Orbit (OMS)', ['search_at_risk_orders', 'get_order', 'add_order_note', 'update_order_collection', 'reserve_unit', 'book_van_transfer', 'cancel_order'])],
  ['names that carry no noun', needOf('Dashboard', ['dashboard', 'status_report', 'approve', 'summarise_claims'])],
  ['writes only', needOf('Notices', ['send_notice'])],
  ['a system named like a plural', needOf('Claims', ['search_claims', 'get_claim', 'create_claim_note', 'update_claim', 'escalate_claim', 'count_claims'])],
];

describe('the demo server a scripted build saves', () => {
  const today = new Date('2026-10-29T12:00:00Z');

  for (const [label, need] of NEEDS) {
    describe(label, () => {
      const { server, views } = designServer({ need, workshop: workshop(), users: [] }, today);
      const tools = server.tools as DemoTool[];
      const data = server.collections as Dataset;

      it('has one tool for each planned name, exactly, and nothing else', () => {
        expect(tools.map((t) => t.name)).toEqual(need.tools.map((t) => t.name));
        expect(tools.map((t) => t.readOnly)).toEqual(need.tools.map((t) => t.readOnly));
      });

      it('passes the studio\'s own validation, with every example call answering from the data', () => {
        expect(validateServer(tools, JSON.parse(JSON.stringify(data)) as Dataset)).toEqual([]);
        for (const t of tools) expect(() => execute(t, JSON.parse(JSON.stringify(data)) as Dataset, t.example), t.name).not.toThrow();
      });

      it('gives reads the read operations and writes the write operations', () => {
        for (const t of tools) {
          const read = ['search', 'get', 'aggregate'].includes(t.op.kind);
          expect(read, `${t.name} is ${t.op.kind}`).toBe(t.readOnly);
          expect(t.op.kind).toBe(kindOf(t.name, t.readOnly));
        }
      });

      it('holds three small collections whose records link to each other, all marked synthetic', () => {
        const names = Object.keys(data);
        expect(names).toHaveLength(3);
        for (const rows of Object.values(data)) {
          expect(rows.length).toBeGreaterThanOrEqual(12);
          expect(rows.length).toBeLessThanOrEqual(20);
          expect(rows.every((r) => r.synthetic === true)).toBe(true);
        }
        const [main, ...others] = Object.values(data);
        const key = Object.keys(main![0]!)[0]!;
        const ids = new Set(main!.map((r) => r[key]));
        expect(ids.size).toBe(main!.length);
        for (const rows of others) expect(rows.every((r) => ids.has(r[key]))).toBe(true);
      });

      it('is branded for the organisation, with no real people in it', () => {
        expect(server.brand).toMatchObject({ name: 'Contoso Bank (conformance)', logoText: 'CB', currency: 'GBP' });
        expect((server.brand as { primary: string }).primary).toMatch(/^#[0-9A-F]{6}$/i);
        expect(server.name).toBe('Contoso Bank (conformance) ' + need.system + ' (demo)');
        expect(JSON.stringify(data)).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
      });

      it('designs views that pass the studio\'s own checks against the real results', () => {
        expect(views.length).toBeLessThanOrEqual(1);
        for (const v of views) expect(viewProblems(v as unknown as AppView, tools, data)).toEqual([]);
      });

      it('is the same every time it is designed on the same day', () => {
        expect(JSON.stringify(designServer({ need, workshop: workshop(), users: [] }, today))).toBe(JSON.stringify({ server, views }));
      });
    });
  }

  it('opens one present view for a system that has a search, and none for a system that has not', () => {
    const search = designServer({ need: NEEDS[0]![1], workshop: workshop(), users: [] }, today);
    expect(search.views).toHaveLength(1);
    expect(search.views[0]).toMatchObject({ purpose: 'present', tools: ['search_suppliers'] });
    const none = designServer({ need: NEEDS[3]![1], workshop: workshop(), users: [] }, today);
    expect(none.views).toEqual([]);
  });

  it('reads records of a write tool back, so a repeat search shows the change', () => {
    const { server } = designServer({ need: NEEDS[4]![1], workshop: workshop(), users: [] }, today);
    const tools = server.tools as DemoTool[];
    const data = JSON.parse(JSON.stringify(server.collections)) as Dataset;
    const escalate = tools.find((t) => t.name === 'escalate_claim')!;
    const search = tools.find((t) => t.name === 'search_claims')!;
    const id = Object.keys(data)[0]!;
    const first = data[id]![0]!;
    const key = Object.keys(first)[0]!;
    execute(escalate, data, { [key]: first[key] });
    const after = execute(search, data, { status: 'Escalated', limit: 100 }).result as { items: Record<string, unknown>[] };
    expect(after.items.some((r) => r[key] === first[key])).toBe(true);
  });
});
