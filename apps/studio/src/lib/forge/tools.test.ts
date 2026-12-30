import { describe, expect, it } from 'vitest';
import type { DemoServer } from '../mcp/types';
import type { ServerRef, SkillSuggestion, ToolNeed, Workshop } from '../model';
import { toolsSection } from './index';

const need = (id: string, system: string, tools: string[], alternative?: string): ToolNeed =>
  ({ id, system, why: '', alternative, tools: tools.map((name, i) => ({ name, description: `Does ${name}.`, readOnly: i === 0 })) });
const suggestion = { id: 's1', name: 'recover-orders', title: 'Recover orders', job: '', routing: 'cowork', triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: ['search_orders'] } as unknown as SkillSuggestion;

describe('forge tool section', () => {
  it('gives skills the planned contract for systems without a server', () => {
    const w = { toolNeeds: [need('t1', 'Dynamics 365 ERP', ['get_supplier_invoice', 'post_payment'], 'No-build option: the AP ageing export in SharePoint')], servers: [], toBe: undefined } as unknown as Workshop;
    const text = toolsSection(w, suggestion);
    expect(text).toContain('Dynamics 365 ERP — planned connector');
    expect(text).toContain('`get_supplier_invoice` (read)');
    expect(text).toContain('`post_payment` (write');
    expect(text).toContain('fall back to the AP ageing export in SharePoint');
    expect(text).not.toContain('No MCP servers');
  });

  it('lists built servers with their views and when to call them, and drops the contract once built', () => {
    const ref: ServerRef = {
      id: 'm1', kind: 'demo', name: 'Orbit (demo)', system: 'Orbit OMS', url: 'https://x/mcp/t', token: 'tok', needId: 't1', createdAt: '',
      toolNames: ['search_orders', 'review_batch', 'reserve_unit'],
      tools: [{ name: 'search_orders', description: 'Search.', readOnly: true }, { name: 'review_batch', description: 'Stage.', readOnly: true }, { name: 'reserve_unit', description: 'Reserve.', readOnly: false }],
    };
    const demo = {
      tools: [{ name: 'review_batch' }, { name: 'search_orders' }],
      views: [
        { id: 'a', title: 'Approve the batch', purpose: 'review', skill: 'recover-orders', moment: 'Step 4 — before reserving', tools: ['review_batch'], blocks: [{ kind: 'review', commit: { tool: 'reserve_unit', args: {}, label: 'Reserve' } }] },
        { id: 'b', title: 'Today', purpose: 'present', tools: ['search_orders'], blocks: [{ kind: 'kpis', items: [] }] },
      ],
    } as unknown as DemoServer;
    const w = { toolNeeds: [need('t1', 'Orbit OMS', ['search_orders'])], servers: [ref], toBe: undefined } as unknown as Workshop;
    const text = toolsSection(w, suggestion, new Map([['tok', demo]]));
    expect(text).toContain('`review_batch` opens "Approve the batch" (review — Step 4 — before reserving)');
    expect(text).toContain('never call `reserve_unit` yourself for items sent for review');
    expect(text).toContain('`search_orders` opens "Today" (present)');
    expect(text).not.toContain('planned connector');
  });
});
