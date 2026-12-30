import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyseQuick } from '../analysis/quick';
import { analyseWorkshop } from '../analysis';
import { compute, normaliseCase } from '../case';
import { createCustomer, createProcess, createWorkshop, getWorkshop, updateWorkshop } from '../data';
import { writeDeckStory } from '../deck/story';
import { addEvidence } from '../evidence';
import { partitionOf, type User } from '../identity/session';
import type { TaskCanvas } from '../model';
import { planSkill } from '../planned';

// Real storage in a folder of its own; demo mode means no model, no GitHub and no network.
process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-demo-analysis-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.test';
process.env.STUDIO_ANALYTICS = 'off';
process.env.STUDIO_DEMO = '1';
delete process.env.STUDIO_STORAGE_ACCOUNT;
for (const marker of ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST']) delete process.env[marker];

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });

const BRIEF = `# Supplier due diligence: solution brief

Business challenge: enhanced due diligence on a new supplier takes ten days because the pack is assembled by hand.

## The skills

- supplier-pack-drafter: drafts the enhanced due diligence pack from the supplier record, the screening result and the checklist.
- screening-result-checker: checks every screening result against the policy checklist and lists what is missing.
- risk-rating-reconciler — reconciles the risk rating with the lead's last decision.
- copilot-studio-agent is not a skill, and neither are out-of-office or end-to-end.

## Why this is a Cowork task

It gathers several sources, produces a document and a person reviews it.`;

const SPEC = { name: 'supplier-records', description: 'Synthetic supplier master records and screening results', tools: [{ name: 'search_suppliers' }, { name: 'get_screening_result' }] };

const CANVASES: TaskCanvas[] = [{
  title: 'Enhanced due diligence pack for a new supplier', persona_role: 'Third-party risk analyst',
  steps: ['Receive the onboarding request', 'Pull the supplier record and screening results', 'Check the policy checklist', 'Draft the due diligence pack', 'Send for review by the third-party risk lead'],
  sources: ['supplier master record', 'sanctions screening result', 'due diligence checklist'],
  output: 'a due diligence pack reviewed by the third-party risk lead', frequency: 'weekly', runners: 40, designers: 2,
  measure: { name: 'days to complete enhanced due diligence', unit: 'days', baseline: 10, target: 3, basis: 'Rounded figure from the banking workshop, to be confirmed' },
  budget_owner_role: 'Chief Procurement Officer',
}, {
  title: 'Quarterly supplier risk review', persona_role: 'Third-party risk analyst',
  steps: ['Export the supplier list', 'Compare each rating with last quarter', 'Write the review summary'], sources: ['supplier list', 'last quarter review'],
  output: 'a review summary for the risk committee', frequency: 'quarterly',
}];

async function newWorkshop(user: User, name: string, customer = 'Contoso Bank (conformance)', process = 'Supplier onboarding and enhanced due diligence') {
  const c = await createCustomer(user, customer);
  const p = await createProcess(user, c.id, process);
  return createWorkshop(user, p.id, name);
}

describe('a full analysis in demo mode', () => {
  const dana = person('tenant:dana');
  let id = '';

  beforeAll(async () => {
    const w = await newWorkshop(dana, 'Supplier due diligence: working session');
    id = w.id;
    await addEvidence(dana, id, 'Solution Brief.md', Buffer.from(BRIEF), '', { kind: 'solution_brief' });
    await addEvidence(dana, id, 'supplier-records.mcp.json', Buffer.from(JSON.stringify(SPEC)), '', { kind: 'mcp_specification' });
    await updateWorkshop(dana, id, (x) => { x.canvases = CANVASES; x.engagement = { persona: 'Third-party risk analyst', stage: 'pre_workshop' }; });
    // Web research is asked for and ignored: nothing in demo mode leaves the machine.
    await analyseWorkshop(dana, id, () => undefined, { web: true });
  });

  it('fills the summary, both processes, the skills and the tools', async () => {
    const w = await getWorkshop(dana, id);
    expect(w.analysisDepth).toBe('full');
    expect(w.analysisModel).toBe('demo-model');
    expect(w.summary!.headline).toContain('enhanced due diligence');
    expect(w.asIs!.nodes.length).toBeGreaterThanOrEqual(6);
    expect(w.toBe!.lanes.map((l) => l.label)).toEqual(expect.arrayContaining(['User', 'Work IQ', 'Systems', 'Files']));
    expect(w.suggestions.map((s) => s.name).slice(0, 3)).toEqual(['supplier-pack-drafter', 'screening-result-checker', 'risk-rating-reconciler']);
    expect(w.toolNeeds.map((n) => n.system)).toEqual(['supplier-records']);
    expect(w.toolNeeds[0]!.tools.map((t) => t.name)).toEqual(['search_suppliers', 'get_screening_result']);
    expect(w.questions).toEqual([]);
    expect(w.research).toBeUndefined();
  });

  it('writes a case with three outcomes, one of them the headline, built on the canvas measure', async () => {
    const c = normaliseCase((await getWorkshop(dana, id)).case);
    expect(c.outcomes).toHaveLength(3);
    expect(c.outcomes.filter((o) => o.headline)).toHaveLength(1);
    expect(c.outcomes[0]).toMatchObject({ unit: 'days', better: 'down', baseline: { value: 10 }, target: { value: 3 }, headline: true });
    expect(c.outcomes.every((o) => o.goal && o.strategy && o.indicator)).toBe(true);
    expect(compute(c).money).toBeGreaterThan(0);
  });

  it('draws a to-be process in which every skill, tool and lane is used', async () => {
    const w = await getWorkshop(dana, id);
    const toBe = w.toBe!;
    const lanes = new Set(toBe.lanes.map((l) => l.id));
    expect(toBe.nodes.every((n) => lanes.has(n.lane))).toBe(true);
    const ids = new Set(toBe.nodes.map((n) => n.id));
    expect(toBe.edges.every((e) => ids.has(e.from) && ids.has(e.to))).toBe(true);
    const names = new Set(w.suggestions.map((s) => s.name));
    for (const n of toBe.nodes) if (n.skill) expect(names.has(n.skill)).toBe(true);
    const planned = new Set(w.toolNeeds.flatMap((t) => t.tools.map((x) => x.name)));
    for (const n of toBe.nodes.filter((x) => x.kind === 'mcp')) expect(planned.has(n.tool ?? '')).toBe(true);
    for (const n of toBe.nodes.filter((x) => x.kind === 'workiq')) expect(n.tool).toBeTruthy();
    for (const lane of toBe.lanes.filter((l) => l.kind === 'skill')) expect(w.suggestions.some((s) => s.title === lane.label)).toBe(true);
    for (const s of w.suggestions) expect(s.tools.every((t) => planned.has(t))).toBe(true);
  });

  it('reads like a consultant wrote it, with no mention of a demo', async () => {
    const w = await getWorkshop(dana, id);
    const text = JSON.stringify({ summary: w.summary, asIs: w.asIs, toBe: w.toBe, case: w.case, suggestions: w.suggestions, toolNeeds: w.toolNeeds });
    expect(text).not.toMatch(/\bdemo\b|lorem|ipsum|scripted|canned/i);
    expect(text).toContain('Contoso Bank (conformance)');
  });

  it('can be run again without piling up skills', async () => {
    const before = (await getWorkshop(dana, id)).suggestions.map((s) => s.name);
    await analyseWorkshop(dana, id, () => undefined);
    const after = await getWorkshop(dana, id);
    expect(after.suggestions.map((s) => s.name)).toEqual(before);
    expect(after.toolNeeds).toHaveLength(1);
  });
});

describe('an analysis that keeps the skills a person planned', () => {
  const kai = person('tenant:kai');

  it('fits a planned skill into the plan first, under the name and title it was given', async () => {
    const w = await newWorkshop(kai, 'Planned skills');
    await updateWorkshop(kai, w.id, (x) => { x.canvases = CANVASES; });
    const planned = await planSkill(kai, w.id, 'Draft the sanctions screening summary for each new supplier');
    await analyseWorkshop(kai, w.id, () => undefined);
    const done = await getWorkshop(kai, w.id);
    expect(done.suggestions[0]).toMatchObject({ id: planned.id, name: planned.name, title: planned.title, origin: 'person' });
    expect(done.suggestions[0]!.steps.length).toBeGreaterThan(0);
    expect(done.suggestions.map((s) => s.name)).toEqual([planned.name, 'enhanced-due-diligence-pack', 'quarterly-supplier-risk-review']);
    expect(done.toBe!.lanes.some((l) => l.kind === 'skill' && l.label === planned.title)).toBe(true);
    expect(done.toBe!.nodes.some((n) => n.skill === planned.name)).toBe(true);
  });
});

describe('an analysis of a workshop with only notes', () => {
  const lou = person('tenant:lou');

  it('names one skill after the process, plans no tools and keeps the case honest about its assumptions', async () => {
    const w = await newWorkshop(lou, 'Notes only', 'Northwind Logistics', 'Customs clearance');
    await updateWorkshop(lou, w.id, (x) => {
      x.notes = 'The customs team receives each shipment booking by email, then gathers the commercial invoice and the packing list. They draft the declaration and a senior clerk reviews it before it is filed. It takes most of a day.';
    });
    await analyseWorkshop(lou, w.id, () => undefined);
    const done = await getWorkshop(lou, w.id);
    expect(done.suggestions.map((s) => s.name)).toEqual(['customs-clearance-assistant']);
    expect(done.toolNeeds).toEqual([]);
    expect(done.asIs!.nodes.length).toBeGreaterThanOrEqual(5);
    expect(done.toBe!.lanes.map((l) => l.label)).not.toContain('Systems');
    const c = normaliseCase(done.case);
    expect(c.outcomes).toHaveLength(3);
    expect(JSON.stringify(c)).toMatch(/assum/i);
    expect(JSON.stringify(done.summary)).toContain('Northwind Logistics');
  });

  it('refuses to analyse an empty workshop, as the real service does', async () => {
    const w = await newWorkshop(lou, 'Nothing here');
    await expect(analyseWorkshop(lou, w.id, () => undefined)).rejects.toThrow('Add evidence or notes first.');
  });

  it('writes a deck that shows no figure the team did not give', async () => {
    const w = await newWorkshop(lou, 'Notes only, with a deck', 'Northwind Logistics', 'Customs clearance');
    await updateWorkshop(lou, w.id, (x) => { x.notes = 'The customs team receives each shipment booking by email and drafts the declaration by hand. A senior clerk reviews it before it is filed.'; });
    await analyseWorkshop(lou, w.id, () => undefined);
    await writeDeckStory(lou, w.id, () => undefined);
    const deck = (await getWorkshop(lou, w.id)).deck!;
    expect(deck.title).toBe('Customs clearance, with an agent');
    expect(deck.heard[1]).toEqual({ headline: 'No agreed number yet', detail: 'The pilot records a baseline before any claim is made.' });
    expect(deck.outcome).toMatch(/^Decisions on .+ come when the business needs them/);
    expect(JSON.stringify([deck.title, deck.outcome, deck.today])).not.toMatch(/\d/);
  });
});

describe('a quick analysis in demo mode', () => {
  const erin = person('tenant:erin');

  it('writes a storyline and the top skills from the canvases', async () => {
    const w = await newWorkshop(erin, 'Quick look');
    await updateWorkshop(erin, w.id, (x) => { x.canvases = CANVASES; });
    await analyseQuick(erin, w.id, () => undefined);
    const done = await getWorkshop(erin, w.id);
    expect(done.analysisDepth).toBe('quick');
    expect(done.storyline!.today_steps.length).toBeGreaterThan(2);
    expect(done.storyline!.benefit).toMatchObject({ unit: 'days', baseline: 10, target: 3 });
    expect(done.suggestions.map((s) => s.canvas)).toEqual([0, 1]);
    expect(done.toolNeeds).toEqual([]);
  });

  it('plans the systems an MCP specification describes', async () => {
    const w = await newWorkshop(erin, 'Quick look with a specification');
    await addEvidence(erin, w.id, 'supplier-records.mcp.json', Buffer.from(JSON.stringify(SPEC)), '', { kind: 'mcp_specification' });
    await updateWorkshop(erin, w.id, (x) => { x.canvases = [CANVASES[0]!]; });
    await analyseQuick(erin, w.id, () => undefined);
    const done = await getWorkshop(erin, w.id);
    expect(done.toolNeeds.map((n) => n.system)).toEqual(['supplier-records']);
    expect(done.toolNeeds[0]!.tools.map((t) => [t.name, t.readOnly])).toEqual([['search_suppliers', true], ['get_screening_result', true]]);
  });
});
