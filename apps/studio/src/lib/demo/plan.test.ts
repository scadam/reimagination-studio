import { describe, expect, it } from 'vitest';
import type { SkillSuggestion, TaskCanvas } from '../model';
import { type Doc, factsOf } from './facts';
import { describeTool, isWrite, kindOf, outName, planSkills, systemsOf } from './plan';

const doc = (name: string, kind: string, text: string): Doc => ({ name, kind, text, note: '', status: 'read' });
const spec = (name: string, tools: string[]) => doc(`${name}.mcp.json`, 'mcp_specification', JSON.stringify({ name, description: `Synthetic ${name}`, tools: tools.map((t) => ({ name: t })) }));
const workshop = (canvases?: TaskCanvas[]) => ({ context: { customer: 'Contoso Bank', process: 'Supplier onboarding' }, name: 'Workshop', notes: '', engagement: undefined, canvases });
const CANVAS: TaskCanvas = {
  title: 'Enhanced due diligence pack for a new supplier', persona_role: 'Third-party risk analyst',
  steps: ['Receive the onboarding request', 'Pull the supplier record and screening results', 'Check the policy checklist', 'Draft the due diligence pack', 'Send for review by the third-party risk lead'],
  sources: ['supplier master record', 'sanctions screening result'], output: 'a due diligence pack reviewed by the third-party risk lead',
};
const BRIEF = doc('brief.md', 'solution_brief', 'The skills\n- supplier-pack-drafter: drafts the pack.\n- screening-result-checker: checks the screening result.\nWhy this is a Cowork task');

describe('the tools a plan names', () => {
  it('tell reads from writes by the verb, and say how the server runs each', () => {
    expect(['search_suppliers', 'get_screening_result', 'count_open_orders', 'update_supplier_status', 'create_ticket', 'send_notification', 'book_van', 'approve_refund'].map(isWrite))
      .toEqual([false, false, false, true, true, true, true, true]);
    expect([kindOf('search_suppliers', true), kindOf('get_order', true), kindOf('count_orders', true), kindOf('create_ticket', false), kindOf('update_order', false), kindOf('cancel_order', false)])
      .toEqual(['search', 'get', 'aggregate', 'create', 'update', 'action']);
  });

  it('are described by what they work on, not by the attribute they change', () => {
    expect(describeTool('update_supplier_status', 'supplier-records')).toMatch(/^Update the status, priority, owner or notes of a supplier in supplier-records\./);
    expect(describeTool('search_suppliers', 'supplier-records')).toMatch(/^Search suppliers in supplier-records\./);
    expect(describeTool('get_screening_result', 'supplier-records')).toBe('Get one screening result from supplier-records by its reference, with the related records.');
    expect(describeTool('add_order_note', 'Orbit')).toMatch(/^Add an order note against a record in Orbit\. Write:/);
    expect(describeTool('cancel_order', 'Orbit')).toMatch(/^Cancel an order in Orbit\. Write:/);
  });

  it('open the first search as the place for an app, and say why the system is needed', () => {
    const [system] = systemsOf(factsOf(workshop([CANVAS]), [spec('supplier-records', ['get_screening_result', 'search_suppliers', 'update_supplier_status'])]));
    expect(system!.tools.map((t) => [t.name, t.readOnly, t.app])).toEqual([['get_screening_result', true, undefined], ['search_suppliers', true, 'present'], ['update_supplier_status', false, undefined]]);
    expect(system!.why).toMatch(/system of record outside Microsoft 365/);
    expect(system!.alternative).toMatch(/^No-build alternative/);
  });
});

describe('the skills a plan proposes', () => {
  const tools = ['search_suppliers', 'get_screening_result', 'update_supplier_status', 'list_regions', 'search_policies'];
  const docs = [BRIEF, spec('supplier-records', tools)];

  it('give every tool to some skill, and every skill the sources, the output and the review its work needs', () => {
    const f = factsOf(workshop([CANVAS]), docs);
    const plans = planSkills(f, systemsOf(f));
    expect(plans.map((p) => p.name)).toEqual(['supplier-pack-drafter', 'screening-result-checker', 'enhanced-due-diligence-pack']);
    expect(new Set(plans.flatMap((p) => p.tools))).toEqual(new Set(tools));
    for (const p of plans) {
      expect(p.steps.some((s) => s.uses === 'human')).toBe(true);
      expect(p.steps.at(-1)).toMatchObject({ uses: 'cowork', tool: 'Excel' });
      expect(p.triggers.length).toBeGreaterThanOrEqual(3);
      expect(p.outputs).toHaveLength(2);
      expect(p.steps.filter((s) => s.uses === 'mcp').every((s) => p.tools.includes(s.tool!))).toBe(true);
    }
  });

  it('name what a skill produces by what it does: a checker writes a check report, a drafter the thing itself', () => {
    const f = factsOf(workshop([CANVAS]), docs);
    const [drafter, checker, canvas] = planSkills(f, systemsOf(f));
    expect(outName(drafter!)).toBe('supplier pack');
    expect(outName(checker!)).toBe('screening result check report');
    expect(outName(canvas!)).toBe('due diligence pack');
    expect(checker!.job).toMatch(/^Checks the screening result\. It works from the sources the request names/);
    // The brief gives a drafter too little to go on, so the plan writes the job from the output and the role.
    expect(drafter!.job).toMatch(/^Drafts the supplier pack for the third-party risk analyst from the sources the request names/);
  });

  it('write one skill for each canvas, numbered from the first, and name one after the process when there is nothing else', () => {
    const second: TaskCanvas = { title: 'Quarterly supplier risk review', persona_role: 'Third-party risk analyst' };
    const f = factsOf(workshop([CANVAS, second]), []);
    expect(planSkills(f, []).map((p) => [p.name, p.canvas])).toEqual([['enhanced-due-diligence-pack', 0], ['quarterly-supplier-risk-review', 1]]);
    expect(planSkills(factsOf(workshop(), []), []).map((p) => [p.name, p.canvas])).toEqual([['supplier-onboarding-assistant', undefined]]);
  });

  it('keep what a person planned, fit it with the tools about its work when it names none, and never count it against the cap', () => {
    const planned: SkillSuggestion = {
      id: 's_1', name: 'draft-sanctions-screening-summary', title: 'Draft the sanctions screening summary', job: 'Draft the sanctions summary for each new supplier.', routing: 'cowork',
      triggers: ['Summarise sanctions'], inputs: ['The screening list'], outputs: ['Summary (Word)'], steps: [{ text: 'Read the list.', uses: 'workiq', tool: 'SearchM365' }], builtins: ['SearchM365'], tools: [], origin: 'person',
    };
    const f = factsOf(workshop([CANVAS]), [spec('supplier-records', ['search_suppliers', 'get_screening_result'])]);
    const plans = planSkills(f, systemsOf(f), [planned], 1);
    expect(plans.map((p) => p.name)).toEqual(['draft-sanctions-screening-summary', 'enhanced-due-diligence-pack']);
    expect(plans[0]).toMatchObject({ title: planned.title, job: planned.job, triggers: planned.triggers, inputs: planned.inputs, steps: planned.steps, outputs: planned.outputs });
    expect(plans[0]!.tools).toEqual(['get_screening_result']);
    expect(new Set(plans.flatMap((p) => p.tools))).toEqual(new Set(['search_suppliers', 'get_screening_result']));
    // Tools the person already named stay as they were.
    const named = planSkills(f, systemsOf(f), [{ ...planned, tools: ['search_suppliers'] }], 1);
    expect(named[0]!.tools).toEqual(['search_suppliers']);
  });
});
