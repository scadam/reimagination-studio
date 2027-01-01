import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { analyseWorkshop } from '../analysis';
import { adjustCase } from '../case/adjust';
import { findCash } from '../case/cash';
import { createCustomer, createProcess, createWorkshop, getWorkshop, updateWorkshop } from '../data';
import { serverDetails } from '../deck/details';
import { deckText, renderDeckBuffer } from '../deck/render';
import { writeDeckStory } from '../deck/story';
import { addEvidence } from '../evidence';
import { loadSkills } from '../export/plugin';
import { buildScenarioPlugin } from '../export/scenario';
import { forgeSkill, readVersion, refineSkill, skillFiles } from '../forge';
import { checkSkill } from '../forge/check';
import { partitionOf, type User } from '../identity/session';
import { buildDemoServer } from '../mcp/build';
import { handleRpc, readDemoServer } from '../mcp/servers';
import { DECK_NOTES, type TaskCanvas } from '../model';

// Nothing may start the Copilot runtime, and nothing may reach the network.
vi.mock('@github/copilot-sdk', () => ({
  CopilotClient: class { constructor() { throw new Error('The Copilot runtime must not start in demo mode.'); } },
}));

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-demo-sequence-'));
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

## Why this is a Cowork task

It gathers several sources, produces a document and a person reviews it.`;
const SPEC = { name: 'supplier-records', description: 'Synthetic supplier master records and screening results', tools: [{ name: 'search_suppliers' }, { name: 'get_screening_result' }] };
const NOTES = 'Today a pack takes ten days. We chase the screening team by email every time and wait for the checklist to come back.\nThe lead reviews every pack before it goes to the business.';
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

describe('analysis, forge, build and deck story, end to end in demo mode', () => {
  const dana = person('tenant:dana');
  const say = () => undefined;
  const started = Date.now();
  let id = '';
  let fetched = 0;
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    globalThis.fetch = (() => { fetched++; throw new Error('No network in demo mode.'); }) as typeof fetch;
    const c = await createCustomer(dana, 'Contoso Bank (conformance)');
    const p = await createProcess(dana, c.id, 'Supplier onboarding and enhanced due diligence');
    const w = await createWorkshop(dana, p.id, 'Supplier due diligence: working session', { notes: NOTES });
    id = w.id;
    await addEvidence(dana, id, 'Solution Brief.md', Buffer.from(BRIEF), '', { kind: 'solution_brief' });
    await addEvidence(dana, id, 'supplier-records.mcp.json', Buffer.from(JSON.stringify(SPEC)), '', { kind: 'mcp_specification' });
    await updateWorkshop(dana, id, (x) => { x.canvases = CANVASES; x.engagement = { persona: 'Third-party risk analyst', stage: 'pre_workshop', buyer: 'Chief Procurement Officer' }; });
  });
  afterAll(() => { globalThis.fetch = realFetch; });

  it('analyses the workshop, whichever way it is asked', async () => {
    await analyseWorkshop(dana, id, say, { web: true, focus: 'Target Copilot Cowork' });
    const w = await getWorkshop(dana, id);
    expect(w.suggestions.map((s) => s.name)).toEqual(['supplier-pack-drafter', 'screening-result-checker', 'enhanced-due-diligence-pack', 'quarterly-supplier-risk-review']);
    expect(w.toolNeeds.map((n) => n.tools.map((t) => t.name))).toEqual([['search_suppliers', 'get_screening_result']]);
    // No research was asked of the web, and no model was asked to find the money.
    expect(w.research).toBeUndefined();
    expect(w.caseHistory).toBeUndefined();
    expect(w.analysisModel).toBe('demo-model');
  });

  it('forges a skill for each suggestion that passes every check, and a second version when forged again', async () => {
    const w = await getWorkshop(dana, id);
    const ref = await forgeSkill(dana, id, { suggestionId: w.suggestions[0]!.id }, say);
    expect(ref).toMatchObject({ name: 'supplier-pack-drafter', version: 1, target: 'cowork', suggestionId: w.suggestions[0]!.id, check: { errors: 0, warnings: 0 }, model: 'demo-model' });
    const saved = await skillFiles(dana, await getWorkshop(dana, id), ref.id);
    expect(saved.files.map((f) => f.path)).toEqual([
      'SKILL.md', 'assets/sample-files.json', 'dev/eval-cases.md', 'examples/pack-model.json', 'references/proof-of-concept-measures.md', 'references/rules.md',
      'references/run-record.md', 'references/templates.md', 'references/welcome-card.json', 'scripts/cwkit.py', 'scripts/sample_files.py',
    ]);
    expect(saved.report!.errors).toEqual([]);
    expect((await checkSkill(new Map(saved.files.map((f) => [f.path, f.body])))).warnings).toEqual([]);
    // A Cowork skill runs in the experience frame, and carries the Studio's own output kit.
    const framed = await checkSkill(new Map(saved.files.map((f) => [f.path, f.body])), { frame: 'require' });
    expect(framed.errors).toEqual([]);
    expect(framed.warnings).toEqual([]);
    const second = await forgeSkill(dana, id, { suggestionId: w.suggestions[3]!.id }, say);
    expect(second).toMatchObject({ name: 'quarterly-supplier-risk-review', version: 1, check: { errors: 0 } });
    const again = await forgeSkill(dana, id, { suggestionId: w.suggestions[0]!.id }, say);
    expect(again).toMatchObject({ id: ref.id, version: 2 });
    expect((await getWorkshop(dana, id)).skills).toHaveLength(2);
  });

  it('builds a demo server whose tools are the planned names, and which answers like a server', async () => {
    const w = await getWorkshop(dana, id);
    const ref = await buildDemoServer(dana, id, { needId: w.toolNeeds[0]!.id }, say);
    expect(ref.toolNames).toEqual(['search_suppliers', 'get_screening_result']);
    expect(ref.needId).toBe(w.toolNeeds[0]!.id);
    expect(ref.views).toHaveLength(1);
    const server = (await readDemoServer(ref.token!))!;
    expect(server.brand).toMatchObject({ name: 'Contoso Bank (conformance)' });
    expect(server.views).toHaveLength(1);

    const list = (await handleRpc(ref.token!, { jsonrpc: '2.0', id: 1, method: 'tools/list' })) as { result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] } };
    expect(list.result.tools.map((t) => [t.name, t.annotations.readOnlyHint])).toEqual([['search_suppliers', true], ['get_screening_result', true]]);
    const call = (await handleRpc(ref.token!, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_suppliers', arguments: { status: 'In review', limit: 3 } } })) as {
      result: { isError: boolean; structuredContent: { total: number; items: { supplier_id: string; status: string }[] } };
    };
    expect(call.result.isError).toBe(false);
    expect(call.result.structuredContent.items.length).toBeGreaterThan(0);
    expect(call.result.structuredContent.items.every((r) => r.status === 'In review')).toBe(true);
    const get = (await handleRpc(ref.token!, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_screening_result', arguments: { screening_result_id: 'SCR-2001' } } })) as { result: { isError: boolean } };
    expect(get.result.isError).toBe(false);
  });

  it('forges again with the server built: the skill names its connector and still passes every check', async () => {
    const w = await getWorkshop(dana, id);
    const ref = await forgeSkill(dana, id, { suggestionId: w.suggestions[0]!.id }, say);
    expect(ref).toMatchObject({ version: 3, check: { errors: 0, warnings: 0 } });
    const { files } = await skillFiles(dana, await getWorkshop(dana, id), ref.id);
    const skill = files.find((f) => f.path === 'SKILL.md')!.body;
    expect(skill).toContain(w.servers[0]?.url ?? (await getWorkshop(dana, id)).servers[0]!.url);
    expect(skill).toMatch(/Label every output that uses them as synthetic/);
  });

  it('refines a skill with the requested rule, or says nothing changed', async () => {
    const before = await getWorkshop(dana, id);
    const skill = before.skills.find((k) => k.name === 'supplier-pack-drafter')!;
    const refined = await refineSkill(dana, id, skill.id, 'Always list any supplier that appears on more than one screening list', say);
    expect(refined).toMatchObject({ version: skill.version + 1, check: { errors: 0 } });
    const { files } = await skillFiles(dana, await getWorkshop(dana, id), skill.id);
    expect(files.find((f) => f.path === 'SKILL.md')!.body).toContain('- Always list any supplier that appears on more than one screening list.');
    await expect(refineSkill(dana, id, skill.id, 'Always list any supplier that appears on more than one screening list', say)).rejects.toThrow('The change could not be applied');
    expect((await readVersion(dana, id, skill.id, skill.version)).files.length).toBeGreaterThan(5);
  });

  it('writes the deck story, valid for its schema and true to the workshop', async () => {
    await writeDeckStory(dana, id, say);
    const w = await getWorkshop(dana, id);
    const deck = w.deck!;
    expect(deck).toMatchObject({ locale: 'en-GB', model: 'demo-model' });
    expect(deck.heard).toHaveLength(3);
    expect(deck.heard[0]!.quote).toBeTruthy();
    expect(Object.keys(deck.notes).sort()).toEqual([...DECK_NOTES].sort());
    expect(deck.skills.map((s) => s.name)).toEqual(w.suggestions.map((s) => s.name));
    expect(deck.demo.length).toBeGreaterThanOrEqual(4);
    expect(deck.demo.every((d) => !d.skill || w.suggestions.some((s) => s.name === d.skill))).toBe(true);
    expect(deck.demo.some((d) => d.tool === 'search_suppliers' && d.view)).toBe(true);
    expect(deck.demo[0]!.say).toContain('Contoso Bank (conformance)');
    expect(deck.next).toHaveLength(3);
    expect(deck.today.length).toBe(3);
    expect(deck.title.length).toBeLessThanOrEqual(60);
  });

  it('renders the deck, and packages the skills and the server as a plugin for the organisation\'s tenant that passes every check', async () => {
    const w = await getWorkshop(dana, id);
    const details = await serverDetails(w);
    for (const variant of ['customer', 'internal'] as const) {
      const deck = await renderDeckBuffer({ workshop: w, details, locale: 'en-GB', style: 'workshop', variant });
      expect(deck.slideCount).toBeGreaterThanOrEqual(6);
      expect(await deckText(deck.bytes)).toContain('Contoso Bank (conformance)');
    }
    const skills = await loadSkills(dana, w, []);
    for (const audience of ['customer', 'internal'] as const) {
      const plugin = await buildScenarioPlugin({
        user: dana, workshop: w, skills, version: '1.0.0', audience, includeConnectors: true, includeTaskFinder: true, buildTag: 'RS-ABC234', locale: 'en-GB',
      });
      expect(plugin.validation.errors).toEqual([]);
      expect(plugin.validation.passed).toBe(true);
      if (audience === 'customer') expect(plugin.validation.customer_safe).toBe(true);
      expect(plugin.connectors).toHaveLength(1);
      expect(plugin.connectors[0]!.url).toMatch(/^https:\/\/studio\.test\//);
    }
  });

  it('leaves the steps that need a model unavailable, rather than pretending', async () => {
    await expect(adjustCase(dana, id, 'Raise the risk adjustment to 20%', say)).rejects.toThrow('This step is not available in demo mode.');
    await expect(findCash(dana, id, say)).rejects.toThrow('This step is not available in demo mode.');
    const w = await getWorkshop(dana, id);
    await expect(buildDemoServer(dana, id, { serverId: w.servers[0]!.id, instruction: 'Use Scottish place names' }, say)).rejects.toThrow('This step is not available in demo mode.');
  });

  it('does all of it offline and in moments', () => {
    expect(fetched).toBe(0);
    // Seconds on an idle machine; the bound only has to show that nothing waited on a model or a network.
    expect(Date.now() - started).toBeLessThan(60_000);
  });
});
