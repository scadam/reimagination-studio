import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSkill, frontMatter, mustFix } from '../forge/check';
import { kitFiles } from '../forge/kit';
import type { SkillSuggestion, TaskCanvas, Workshop } from '../model';
import { factsOf } from './facts';
import { planSkills, systemsOf } from './plan';
import { skillPackage } from './skill';

const CANVAS: TaskCanvas = {
  title: 'Enhanced due diligence pack for a new supplier', persona_role: 'Third-party risk analyst',
  steps: ['Receive the onboarding request', 'Pull the supplier record and screening results', 'Check the policy checklist', 'Draft the due diligence pack', 'Send for review by the third-party risk lead'],
  sources: ['supplier master record', 'sanctions screening result', 'due diligence checklist'],
  output: 'a due diligence pack reviewed by the third-party risk lead', frequency: 'weekly', runners: 40, designers: 2,
  measure: { name: 'days to complete enhanced due diligence', unit: 'days', baseline: 10, target: 3, basis: 'Rounded figure, to be confirmed' },
};
const SPEC = JSON.stringify({ name: 'supplier-records', description: 'Synthetic supplier master records', tools: [{ name: 'search_suppliers' }, { name: 'get_screening_result' }, { name: 'update_supplier_status' }] });

/** A workshop as the studio holds it after an analysis, built in memory from the same plan the scripted analysis saves. */
function analysed(extra: Partial<Workshop> = {}, docs: { name: string; kind?: string; text: string }[] = []): Workshop {
  const base = { context: { customer: 'Contoso Bank', process: 'Supplier onboarding' }, name: 'Workshop', notes: '', engagement: undefined, canvases: extra.canvases };
  const documents = docs.map((d) => ({ ...d, note: '', status: 'read' as const }));
  const f = factsOf(base, documents);
  const systems = systemsOf(f);
  const suggestions: SkillSuggestion[] = planSkills(f, systems).map((p, i) => ({ id: `s_${i}`, ...p }));
  return {
    id: 'w_1', customerId: 'c_1', processId: 'p_1', createdAt: '', updatedAt: '', ...base, evidence: [], suggestions,
    toolNeeds: systems.map((s, i) => ({ id: `t_${i}`, ...s })), servers: [], skills: [], ...extra,
  };
}

const forge = (w: Workshop, suggestion: SkillSuggestion | undefined, docs: { name: string; kind?: string; text: string }[] = [], brief?: string) =>
  skillPackage({ workshop: w, documents: docs.map((d) => ({ ...d, note: '', status: 'read' as const })), suggestion, mode: { kind: 'forge', brief } });

describe('the package a scripted forge writes', () => {
  const docs = [{ name: 'supplier-records.mcp.json', kind: 'mcp_specification', text: SPEC }];

  it('passes every check without a single warning, for a skill planned from a task canvas and a system', async () => {
    const w = analysed({ canvases: [CANVAS] }, docs);
    expect(w.suggestions[0]).toMatchObject({ name: 'enhanced-due-diligence-pack', canvas: 0 });
    const files = forge(w, w.suggestions[0], docs);
    const report = await checkSkill(files);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(mustFix(report)).toEqual([]);
    expect(report).toMatchObject({ name: 'enhanced-due-diligence-pack' });
    expect(report.chars).toBeLessThan(17_000);
    expect([...files.keys()].sort()).toEqual(['SKILL.md', 'dev/eval-cases.md', 'references/proof-of-concept-measures.md', 'references/rules.md', 'references/run-record.md', 'references/templates.md']);
  });

  it('says when to use it with quoted phrases, names the tools it calls and never claims what it must not', async () => {
    const w = analysed({ canvases: [CANVAS] }, docs);
    const skill = forge(w, w.suggestions[0], docs).get('SKILL.md')!;
    const { data } = frontMatter(skill);
    expect(String(data!.description).length).toBeLessThanOrEqual(1024);
    expect(data!.description).toMatch(/Use when the user asks to "Prepare the enhanced due diligence pack for a new supplier"/);
    expect(skill).toContain('`search_suppliers`');
    expect(skill).toContain('`get_screening_result`');
    expect(skill).toMatch(/Never send, submit, approve, share or file anything/);
    // Nothing of the workshop leaks into what an organisation's team reads.
    expect(skill).not.toMatch(/facilitator|ask the room|canvas node|workshop evidence|demo/i);
  });

  it('wires the run record to the outcome case when there is one', async () => {
    const w = analysed({ canvases: [CANVAS] }, docs);
    const files = forge(w, w.suggestions[0], docs);
    expect(files.get('references/proof-of-concept-measures.md')).toContain('Reviewer minutes per item');
    expect(files.get('SKILL.md')).toContain('Credits per item');
  });

  it('writes a package that passes for a skill with no canvas, no system and no triggers of its own', async () => {
    const w = analysed({}, []);
    const planned: SkillSuggestion = {
      id: 's_mine', name: 'chase-late-papers', title: 'Chase late papers', job: 'Chase the authors of late board papers and list what is still missing for the secretary.',
      routing: 'cowork', triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [], origin: 'person', brief: 'Chase the authors of late board papers.',
    };
    const files = forge({ ...w, suggestions: [planned] }, planned);
    const report = await checkSkill(files);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(files.get('SKILL.md')).toContain('# Chase late papers');
    expect(files.get('SKILL.md')).toContain('No connectors');
  });

  it('forges from a description alone, naming and titling the skill from the person\'s words', async () => {
    const w = analysed({}, []);
    const files = forge(w, undefined, [], 'I want a skill that drafts the monthly treasury report for the finance director');
    const report = await checkSkill(files);
    expect(report.errors).toEqual([]);
    expect(report.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(files.get('SKILL.md')).toContain('monthly treasury report');
  });

  it('keeps a system the workshop has already built, and labels its data as synthetic', async () => {
    const w = analysed({ canvases: [CANVAS] }, docs);
    w.servers = [{
      id: 'm_1', kind: 'demo', name: 'Contoso Bank supplier-records (demo)', system: 'supplier-records', url: 'https://studio.test/mcp/abc', token: 'abc', needId: 't_0',
      toolNames: ['search_suppliers'], tools: [{ name: 'search_suppliers', description: 'Search suppliers.', readOnly: true }], createdAt: '',
    }];
    const files = forge(w, w.suggestions[0], docs);
    const report = await checkSkill(files);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    const skill = files.get('SKILL.md')!;
    expect(skill).toContain('https://studio.test/mcp/abc');
    expect(skill).toMatch(/Label every output that uses them as synthetic/);
    expect(files.get('dev/eval-cases.md')).toContain('synthetic');
  });

  it('writes a Cowork skill in the experience frame whose sample files and pack model build into the three files with the Studio\'s kit', async () => {
    const w = analysed({ canvases: [CANVAS] }, docs);
    const files = new Map([...skillPackage({ workshop: w, documents: docs.map((d) => ({ ...d, note: '', status: 'read' as const })), suggestion: w.suggestions[0], mode: { kind: 'forge' }, frame: true }), ...kitFiles()]);
    const report = await checkSkill(files, { frame: 'require' });
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.chars).toBeLessThan(20_000);
    const skill = files.get('SKILL.md')!;
    expect(skill).toContain('Create four tasks with these exact names: "Reads the sources", "Checks the rules", "Drafts the');
    expect(JSON.parse(files.get('examples/pack-model.json')!).meta.steps).toEqual(JSON.parse(files.get('references/welcome-card.json')!).body
      .filter((b: { type: string }) => b.type === 'ColumnSet').slice(0, 4).map((c: { columns: { items: { text: string }[] }[] }) => c.columns[1]!.items[0]!.text));

    // With Python and the Office libraries Cowork has, the sample files are written and the pack is built, as a run in Cowork would.
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-frame-'));
    for (const [p, body] of files) { mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); writeFileSync(path.join(dir, p), body); }
    if (!officePython) return;
    execFileSync(officePython, [path.join(dir, 'scripts/sample_files.py'), path.join(dir, 'assets/sample-files.json'), path.join(dir, 'inputs')]);
    expect(readdirSync(path.join(dir, 'inputs')).sort()).toEqual(expect.arrayContaining(['About these sample files.docx', expect.stringMatching(/_Register\.xlsx$/), expect.stringMatching(/_Owner_reply\.eml$/)]));
    const out = execFileSync(officePython, [path.join(dir, 'scripts/cwkit.py'), 'build', path.join(dir, 'examples/pack-model.json'), path.join(dir, 'out'), '--card', path.join(dir, 'card.json')]).toString();
    expect(out).not.toMatch(/^Error:/m);
    expect(readdirSync(path.join(dir, 'out')).map((f) => path.extname(f)).sort()).toEqual(['.docx', '.html', '.xlsx']);
  }, 60_000);
});

/** A Python with the Office libraries Copilot Cowork has (openpyxl, python-docx, python-pptx), or none. */
const officePython = ['python3', 'python'].find((p) => { try { execFileSync(p, ['-c', 'import openpyxl, docx, pptx'], { stdio: 'ignore' }); return true; } catch { return false; } });
