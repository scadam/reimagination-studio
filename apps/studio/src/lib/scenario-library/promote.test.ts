/**
 * Tests for lib/scenario-library/promote and its routes: a workshop's skill promoted with a scripted model (the deny-list, the generic
 * skill, the kit's build, both gates, the movie and the package), a leak that fails the promotion for good, what gate 2 blocks on
 * (safety and running) and what it leaves to the maintainer (quality), "Improve and review again" with the version it keeps, the movie
 * that publishing waits for, a group of skills promoted as one (its members, one deny-list for every organisation, the others in the
 * author's brief, every organisation before the reviewer), the groups the route refuses, and the service-owner guard on every route. The
 * kit's build needs Python 3 with openpyxl, python-docx and python-pptx; without them the promotions themselves are skipped.
 */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AgentResult, AgentRun } from '../copilot/run';
import { repoPath } from '../env';
import { pythonCommand } from '../forge/check';
import { prepareEnvironment, userOf } from '../studio-mcp/testing';
import type { AuthorContext } from './author';
import type { DenyList } from './denylist';
import type { Movie, MovieSource } from './types';

prepareEnvironment({ STUDIO_ADMINS: 'library-admin@contoso.com,library-viewer@contoso.com', STUDIO_LIBRARY_PROMOTERS: 'library-admin@contoso.com' });

// The model is scripted: each run gets the script for the tools it is offered, and its own folder, as the Copilot runtime would give it.
type Script = (o: { run: AgentRun; folder?: { files: Map<string, string> }; call: (name: string, args: unknown) => Promise<string>; fixing: boolean }) => Promise<void>;
type RunKind = 'names' | 'write' | 'fix' | 'review';
const scripts: Partial<Record<RunKind, Script>> = {};
/** What each model run was asked, by what it was for. */
const asked: { kind: RunKind; system: string; prompt: string }[] = [];
vi.mock('../copilot/run', async (original) => {
  const real = await original<typeof import('../copilot/run')>();
  const { MemoryFolder } = await import('../copilot/memfs');
  return {
    ...real,
    runAgent: async (run: AgentRun): Promise<AgentResult> => {
      const tools = new Map((run.tools ?? []).map((t) => [t.name, t] as const));
      let folder: InstanceType<typeof MemoryFolder> | undefined;
      if (run.folder) {
        folder = new MemoryFolder(tmpdir(), run.folder.name, process.platform === 'win32' ? 'windows' : 'posix', run.folder.files ?? []);
        folder.addFolders(run.folder.folders ?? []);
        run.prepare?.(folder);
      }
      const fixing = Boolean(folder?.files.has('SKILL.md'));
      const call = async (name: string, args: unknown) => String(await tools.get(name)!.handler!(args, { sessionId: 's', toolCallId: name, toolName: name, arguments: args }));
      const kind: RunKind = tools.has('names') ? 'names' : tools.has('verdict') ? 'review' : fixing ? 'fix' : 'write';
      asked.push({ kind, system: run.system, prompt: run.prompt });
      await scripts[kind]?.({ run, folder, call, fixing });
      return { text: '', turns: 1, folder, model: run.model, searches: [], searchUnavailable: false, learned: [] };
    },
  };
});
// The movie generator is another module; here it makes a stand-in movie, or fails.
const movie = vi.fn(async (source: MovieSource): Promise<Movie> => ({ html: `<html><body>${source.company} · ${source.entry.title}</body></html>`, poster: Buffer.from('PNG'), seconds: 91, length: '1:31' }));
vi.mock('./movie', () => ({ buildMovie: (s: MovieSource) => movie(s) }));
// What the usage log records.
const tracked: { action: string; extra: Record<string, unknown> }[] = [];
vi.mock('../analytics', async (original) => {
  const real = await original<typeof import('../analytics')>();
  return { ...real, track: (_who: unknown, action: string, extra: Record<string, unknown> = {}) => { tracked.push({ action, extra }); } };
});
// Who is signed in for the routes.
type Person = Awaited<ReturnType<typeof userOf>> & { local?: boolean };
let signedIn: Person | null = null;
vi.mock('../identity/session', async (original) => {
  const real = await original<typeof import('../identity/session')>();
  return { ...real, requireUser: async () => { if (!signedIn) throw new real.AccessError(401, 'no-session'); return signedIn; } };
});

const py = await pythonCommand();
const ready = py ? await promisify(execFile)(py, ['-c', 'import openpyxl, docx, pptx'], { timeout: 30_000 }).then(() => true, () => false) : false;
const kit = (name: string) => readFileSync(repoPath('config', 'authoring', 'kit', name), 'utf8');

const NAME = 'explain-monthly-pnl-movements';
const TITLE = 'Help me explain my monthly P&L movements';
const COMPANY = 'Contoso Financial Services';
const model = JSON.parse(kit('example-pack-model.json')) as { meta: Record<string, unknown> };
const STEPS = model.meta.steps as string[];
const SKILL = `---
name: ${NAME}
description: |
  ${TITLE}: prepares the monthly P&L variance pack for an FP&A analyst. Ties the close extract to the reported P&L, ranks the
  variances and drafts commentary in which every explanation cites its source. Also use when asked to "explain this month's P&L
  against budget" or "which P&L lines moved this month". Do NOT use for a bank's monthly P&L variance commentary (use
  prepare-monthly-pnl-variance instead) or posting journals.
metadata:
  category: analysis
  icon: DataPie
  author: Microsoft
  version: "1.1.0"
---

# Monthly P&L movements

## When to use
- The ledger has closed and the commentary is due.

## When not to use
- Posting journals.

## Workflow
0. Find the skill folder at /mnt/user-config/skills/${NAME} and copy [scripts/cwkit.py](scripts/cwkit.py) and [scripts/sample_files.py](scripts/sample_files.py).
1. Show [references/welcome-card.json](references/welcome-card.json) with render_ui, then ask one question with AskUserQuestion.
2. For the sample files, run sample_files.py on [assets/sample-files.json](assets/sample-files.json).
3. Rank the variances with [references/rules.md](references/rules.md).
4. Write the model from [examples/pack-model.json](examples/pack-model.json), run \`python3 cwkit.py build model.json out --card result-card.json\`,
   publish each file with CopyArtifact and show result-card.json with render_ui.

## Outputs
- The workbook, the commentary and the "What Cowork did" page.

## Human review and guardrails
- Nothing is sent. The Finance Director approves the pack.

## Run record
- The run record lists the sources read and every check.
`;

/** The generic package a scripted author writes, with the organisation's name left in a reference note when it leaks. */
const write = (leak: boolean): Script => async ({ folder, call }) => {
  folder!.files.set('SKILL.md', SKILL);
  folder!.files.set('references/rules.md', leak ? 'Kestrelmoor\'s own materiality rule: lines above 250.\n' : 'Lines above 250 and 5% of budget are material.\n');
  folder!.files.set('assets/sample-files.json', kit('example-sample-files.json'));
  folder!.files.set('examples/pack-model.json', JSON.stringify({ ...model, meta: { ...model.meta, skill: NAME, scenario_title: TITLE } }, null, 1));
  folder!.files.set('dev/eval-cases.md', '- A planted late journal is found.\n');
  await call('welcome_card', {
    title: TITLE, steps: STEPS.map((name) => ({ name, text: `${name}.` })), decider: 'Finance Director', pack: 'variance pack',
    outputs: [{ kind: 'excel', name: 'Variance workbook', text: 'Opens on a summary' }, { kind: 'word', name: 'Commentary', text: 'Every explanation sourced' }, { kind: 'html', name: 'What Cowork did', text: 'To share' }],
  });
  await call('library_entry', {
    title: TITLE, prompts: ['Explain this month\'s P&L against budget', 'Which P&L lines moved this month'], industry: 'Financial services', group: 'finance',
    function: 'Finance (FP&A)', persona: 'FP&A analyst', summary: 'Explains the monthly P&L movements for an FP&A analyst.', company: COMPANY, person: 'Colin',
    outputs: [{ name: 'Variance workbook', kind: 'workbook', text: 'Every line against budget' }, { name: 'Commentary with sources', kind: 'document', text: 'Every explanation cites its source' }],
    nearest: 'prepare-monthly-pnl-variance',
    problem: 'Variance commentary takes three days, and the drivers are still guessed.', decider: 'Finance Director', kpi: 'Days to close',
  });
  await call('scan', {});
  await call('finish', {});
};
/** What a scripted reviewer says: its three answers (by default the ones publishing needs) and its findings. */
type Said = {
  identifiable?: 'yes' | 'no'; runs?: 'yes' | 'no'; asGood?: 'yes' | 'no';
  findings?: { severity: 'must' | 'should'; area: 'safety' | 'runs' | 'quality'; issue: string; file?: string; fix?: string }[];
};
const says = (o: Said): Script => async ({ call }) => {
  await call('verdict', {
    identifiable: { answer: o.identifiable ?? 'no', why: o.identifiable === 'yes' ? 'The sample still reads like the organisation.' : 'Nothing names it.' },
    runs_on_samples: { answer: o.runs ?? 'yes', why: '' },
    as_good: { answer: o.asGood ?? 'yes', why: o.asGood === 'no' ? 'Its checks are thinner than the library skill\'s.' : '' },
    findings: (o.findings ?? []).map((f) => ({ file: 'SKILL.md', fix: 'Fix it.', ...f })),
  });
};
const verdict = (pass: boolean): Script => says(pass
  ? { findings: [{ severity: 'should', area: 'quality', issue: 'A shorter overview would read better.', fix: 'Trim it.' }] }
  : { identifiable: 'yes' });
/** A round of fixes that writes the organisation's name back into a reference note. */
const leakFix: Script = async ({ folder }) => { folder!.files.set('references/rules.md', 'Kestrelmoor\'s own materiality rule: lines above 250.\n'); };

let owner: Person;
const admin: Person = { ownerKey: 'local:developer', partition: '', name: 'Library admin', email: 'library-admin@contoso.com', local: false };
let workshopId = '';

/** Waits for a promotion's run to end. */
async function settled(id: string) {
  const { readPromotion } = await import('./promotions');
  for (let i = 0; i < 600; i++) {
    const p = await readPromotion(id);
    if (p && p.status !== 'running') return p;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('The promotion did not finish.');
}

/** Starts "Improve and review again" and waits for it to end. */
async function improve(id: string) {
  const { startImprove } = await import('./promote');
  const { readPromotion } = await import('./promotions');
  await startImprove(admin, id);
  for (let i = 0; i < 1200; i++) {
    const p = await readPromotion(id);
    if (p && !p.improving) return p;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('The improvement did not finish.');
}

beforeAll(async () => {
  // GitHub cannot be reached: the bundled catalogue answers, and no library skill's text is read.
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
  owner = await userOf('library-skill-owner');
  admin.partition = (await userOf('library-admin')).partition;
  const { createCustomerProcess, createWorkshop, updateWorkshop } = await import('../data');
  const { addEvidence } = await import('../evidence');
  const { saveVersion } = await import('../forge');
  const made = await createCustomerProcess(owner, 'Kestrelmoor Freight Ltd', 'Invoice exceptions', { account: { tpid: 1234567 } });
  workshopId = (await createWorkshop(owner, made.process.id, 'Kestrelmoor invoice review')).id;
  await addEvidence(owner, workshopId, 'notes.md', Buffer.from('Workshop with Jane Doe <jane.doe@kestrelmoor.co.uk> on the queue at https://ap.kestrelmoor.co.uk/queue.'));
  await updateWorkshop(owner, workshopId, (w) => { w.summary = { headline: 'Kestrelmoor\'s invoice exceptions wait two days.', bullets: ['Jane Doe checks them by hand.'], questions: [], builtins: [] }; });
  await saveVersion(owner, workshopId, { id: 'k_sourceskill1', name: 'kestrelmoor-invoice-checks', title: 'Kestrelmoor invoice checks', target: 'cowork', version: 0, updatedAt: new Date().toISOString() },
    new Map([['SKILL.md', '---\nname: kestrelmoor-invoice-checks\ndescription: Kestrelmoor invoice checks. Use when asked to check invoices.\n---\n# Kestrelmoor invoice checks\nAsk Jane Doe at https://ap.kestrelmoor.co.uk.\n']]), 'Forged');
  // What the scripted model finds in each workshop: the group's second workshop has people and a system of its own.
  scripts.names = async ({ run, call }) => {
    await call('names', run.prompt.includes('Organisation: Tarnwick Retail') ? { people: ['Ola Brennan'], systems: ['Brindlewick'] } : { people: ['Jane Doe'], systems: ['Quillstone AP'] });
  };
  scripts.fix = async () => undefined;
}, 120_000);
afterAll(() => vi.unstubAllGlobals());

const promote = async () => {
  const { startPromotion } = await import('./promote');
  const { promotion } = await startPromotion(admin, { owner: owner.partition, workshopId, skill: 'kestrelmoor-invoice-checks' });
  return settled(promotion.id);
};

describe.skipIf(!ready)('promoting a workshop\'s skill into the library', () => {
  let readyId = '';

  it('lists the workshop\'s Cowork skill for the service owners, with its organisation', async () => {
    const { harvest } = await import('./harvest');
    const all = (await harvest(admin)).groups.flatMap((g) => [g, ...g.similar]);
    expect(all.find((c) => c.workshopId === workshopId)).toMatchObject({ skill: 'kestrelmoor-invoice-checks', customer: 'Kestrelmoor Freight Ltd', process: 'Invoice exceptions', sample: false, owner: owner.partition });
    expect((await harvest(owner)).groups).toEqual([]);
  });

  it('writes a generic skill that passes both gates, with its movie, README, catalogue entry and zips', async () => {
    scripts.write = write(false);
    scripts.review = verdict(true);
    const p = await promote();
    expect(p.error).toBeUndefined();
    expect(p.status).toBe('ready');
    readyId = p.id;
    expect(p.steps.every((s) => s.state === 'done')).toBe(true);
    expect(p.gates.scan).toMatchObject({ passed: true, rounds: 0, findings: [] });
    expect(p.gates.scan!.terms).toBeGreaterThan(5);
    expect(p.gates.review).toMatchObject({ passed: true, rounds: 1, identifiable: { answer: 'no' } });
    expect(p.reviews).toEqual([expect.objectContaining({ after: 'write', kept: true, passed: true, safe: true, runs: true, blocking: 0, open: 1 })]);
    expect(p.movie).toMatchObject({ length: '1:31', seconds: 91 });
    expect(movie).toHaveBeenCalledWith(expect.objectContaining({ company: COMPANY, personName: 'Colin', sampleFiles: expect.arrayContaining(['About these sample files.docx']) }));
    expect(p.entry).toMatchObject({
      skill: NAME, title: TITLE, prompt: TITLE, industry: 'Financial services', function: 'Finance (FP&A)', persona: 'FP&A analyst', version: '1.1.0', renamed_from: null, movie_length: '1:31',
      tasks: STEPS, outputs: ['Variance workbook', 'Commentary with sources', 'What Cowork did'],
      urls: { download: `https://github.com/scadam/cowork-scenario-library/raw/main/skills/${NAME}/${NAME}.zip`, movie: `https://scadam.github.io/cowork-scenario-library/skills/${NAME}/movie.html` },
    });
    expect(p.entry!.description.startsWith(TITLE)).toBe(true);
    expect(p.entry!.inputs.at(-1)).toBe('About these sample files');
    const { getPromotionFile } = await import('./promotions');
    const zip = await JSZip.loadAsync((await getPromotionFile(p.id, `${NAME}.zip`))!);
    expect(Object.keys(zip.files)).toEqual(['assets/sample-files.json', 'examples/pack-model.json', 'references/rules.md', 'references/welcome-card.json', 'scripts/cwkit.py', 'scripts/sample_files.py', 'SKILL.md']);
    const pack = JSON.parse(await zip.file('examples/pack-model.json')!.async('string')) as { meta: Record<string, unknown> };
    expect(pack.meta.accent).toBeUndefined();
    const output = Object.keys((await JSZip.loadAsync((await getPromotionFile(p.id, 'example-output.zip'))!)).files);
    expect(output).toHaveLength(4);
    expect(output).toContain('result-card.json');
    expect(Object.keys((await JSZip.loadAsync((await getPromotionFile(p.id, 'sample-files.zip'))!)).files)).toContain('About these sample files.docx');
    const readme = (await getPromotionFile(p.id, 'README.md'))!.toString('utf8');
    expect(readme.startsWith(`# ${TITLE}\n`)).toBe(true);
    expect(readme).toContain('Click the picture to play the 1:31 movie');
    expect(readme).toContain('<tr><td><b>Four tasks</b></td><td>Ties out the inputs → Ranks the variances → Finds the drivers → Drafts commentary</td></tr>');
    // What hurts today, who decides and the metric, in the table and in the lines the Get started with Cowork app reads.
    expect(p.about).toEqual({ problem: 'Variance commentary takes three days, and the drivers are still guessed.', decider: 'Finance Director', kpi: 'Days to close' });
    expect(readme).toContain('<tr><td><b>Who it is for</b></td><td>FP&amp;A analyst</td></tr>\n<tr><td><b>Problem</b></td><td>Variance commentary takes three days, and the drivers are still guessed.</td></tr>\n<tr><td><b>Who decides</b></td><td>Finance Director</td></tr>\n<tr><td><b>KPI</b></td><td>Days to close</td></tr>');
    expect(readme).toContain('Problem: Variance commentary takes three days, and the drivers are still guessed.\nWho decides: Finance Director.\nKPI: Days to close.');
    for (const text of [readme, JSON.stringify(p.entry)]) expect(text).not.toMatch(/kestrelmoor|jane doe|1234567/i);
    // A skill promoted on its own: the author's brief has no other skills, and the reviewer reads its one organisation.
    expect(asked.filter((a) => a.kind === 'write').at(-1)!.prompt).not.toMatch(/variant-|One skill from|other skills of the same kind/);
    expect(asked.filter((a) => a.kind === 'review').at(-1)!.prompt).toContain('Organisation: Kestrelmoor Freight Ltd\nTeam or process: Invoice exceptions\nWorkshop: Kestrelmoor invoice review\n');
    // The usage log has who, the workshop, how many skills and the new name, never the organisation.
    expect(tracked).toEqual(expect.arrayContaining([{ action: 'library.promote', extra: { w: workshopId, k: 1 } }, { action: 'library.promoted', extra: { w: workshopId, d: NAME, ok: true } }]));
    expect(JSON.stringify(tracked)).not.toMatch(/kestrelmoor/i);
    // Publishing now waits only for the token.
    const { publishBlocker } = await import('./publish');
    expect(publishBlocker(p)).toBe('token');
  }, 300_000);

  it('fails a promotion whose package still names the organisation after three rounds of fixes, and it can never be published', async () => {
    scripts.write = write(true);
    scripts.review = verdict(true);
    const p = await promote();
    expect(p.status).toBe('failed');
    expect(p.gates.scan).toMatchObject({ passed: false, rounds: 3 });
    expect(p.gates.scan!.findings).toEqual(expect.arrayContaining([expect.objectContaining({ file: 'references/rules.md', kind: 'customer', match: 'Kestrelmoor' })]));
    expect(p.error).toMatch(/can never be published/);
    expect(p.steps.find((s) => s.id === 'scan')!.state).toBe('failed');
    expect(p.gates.review).toBeUndefined();
    process.env.STUDIO_SCENARIO_LIBRARY_TOKEN = 'token';
    const { publishBlocker, publishPromotion } = await import('./publish');
    expect(publishBlocker(p)).toBe('failed');
    await expect(publishPromotion(p)).rejects.toMatchObject({ reason: 'failed' });
    delete process.env.STUDIO_SCENARIO_LIBRARY_TOKEN;
  }, 300_000);

  it('keeps a skill the reviewer does not pass, and one with no movie, from being published', async () => {
    scripts.write = write(false);
    scripts.review = verdict(false);
    movie.mockRejectedValueOnce(new Error('No browser to lay the movie out.'));
    const p = await promote();
    expect(p.status).toBe('ready');
    expect(p.gates.scan!.passed).toBe(true);
    expect(p.gates.review).toMatchObject({ passed: false, rounds: 2, identifiable: { answer: 'yes' } });
    expect(p.reviews!.map((r) => [r.after, r.safe, r.kept])).toEqual([['write', false, true], ['fixes', false, true]]);
    expect(p.movie).toBeUndefined();
    expect(p.movieError).toBe('No browser to lay the movie out.');
    process.env.STUDIO_SCENARIO_LIBRARY_TOKEN = 'token';
    const { publishBlocker } = await import('./publish');
    expect(publishBlocker(p)).toBe('review');
    expect(publishBlocker({ ...p, gates: { ...p.gates, review: { ...p.gates.review!, passed: true } } })).toBe('movie');
    delete process.env.STUDIO_SCENARIO_LIBRARY_TOKEN;
  }, 300_000);

  it('requires fixes for mandatory quality or safety issues while preserving advisory points', async () => {
    const { improveBlocker } = await import('./promote');
    const { publishBlocker } = await import('./publish');
    scripts.write = write(false);
    // A must about quality blocks publishing even after a second pass.
    scripts.review = says({ asGood: 'no', findings: [{ severity: 'must', area: 'quality', issue: 'The checks are thinner than the library skill\'s.' }, { severity: 'should', area: 'runs', issue: 'Say which sheet opens first.' }] });
    const advised = await promote();
    expect(advised.gates.review).toMatchObject({ passed: false, rounds: 2, asGood: { answer: 'no' } });
    expect(advised.reviews!.map((r) => [r.after, r.passed, r.blocking, r.open])).toEqual([['write', false, 1, 1], ['fixes', false, 1, 1]]);
    expect(publishBlocker(advised)).toBe('review');
    expect(improveBlocker(advised)).toBeNull();
    // A must about safety stops it, whatever the three answers say.
    scripts.review = says({ findings: [{ severity: 'must', area: 'safety', issue: 'The cut-off times are the organisation\'s own.' }] });
    const unsafe = await promote();
    expect(unsafe.gates.review).toMatchObject({ passed: false, identifiable: { answer: 'no' } });
    expect(publishBlocker(unsafe)).toBe('review');
  }, 300_000);

  it('improves a promotion and reviews it again, keeping the new version only when it does no worse, at most three times', async () => {
    const { improveBlocker, promotionView, startImprove } = await import('./promote');
    const { getPromotionFile } = await import('./promotions');
    const { publishBlocker } = await import('./publish');
    scripts.write = write(false);
    scripts.review = verdict(false);
    const first = await promote();
    expect(first.gates.review!.passed).toBe(false);
    expect(improveBlocker(first)).toBeNull();
    tracked.length = 0;

    // 1. The improved version passes: it is kept, with a new movie and README, and the review joins the history.
    scripts.review = verdict(true);
    movie.mockClear();
    let p = await improve(first.id);
    expect(p.status).toBe('ready');
    expect(p.improvements).toBe(1);
    expect(p.gates.review).toMatchObject({ passed: true, rounds: 1 });
    expect(p.reviews!.map((r) => [r.after, r.improvement ?? 0, r.kept, r.passed])).toEqual([['write', 0, true, false], ['fixes', 0, true, false], ['improve', 1, true, true]]);
    expect(movie).toHaveBeenCalledTimes(1);
    expect(p.movie).toMatchObject({ length: '1:31' });
    expect((await getPromotionFile(p.id, 'README.md'))!.toString('utf8')).toContain('Click the picture to play the 1:31 movie');
    process.env.STUDIO_SCENARIO_LIBRARY_TOKEN = 'token';
    expect(publishBlocker(p)).toBeNull();
    delete process.env.STUDIO_SCENARIO_LIBRARY_TOKEN;

    // 2. A version the reviewer finds unsafe is not kept: the version that passed stays, its movie too.
    scripts.review = says({ identifiable: 'yes', findings: [{ severity: 'must', area: 'safety', issue: 'The sample reads like the source.' }] });
    p = await improve(p.id);
    expect(p.improvements).toBe(2);
    expect(p.gates.review!.passed).toBe(true);
    expect(p.movie).toBeDefined();
    expect(p.reviews!.at(-1)).toMatchObject({ after: 'improve', improvement: 2, kept: false, reason: 'review', safe: false });
    expect(movie).toHaveBeenCalledTimes(1);

    // 3. A version in which the scan still finds the organisation after its rounds of fixes is not kept either.
    scripts.review = verdict(true);
    scripts.fix = leakFix;
    p = await improve(p.id);
    scripts.fix = async () => undefined;
    expect(p.reviews!.at(-1)).toMatchObject({ after: 'improve', improvement: 3, kept: false, reason: 'scan' });
    expect(p.reviews!.at(-1)!.found).toBeGreaterThan(0);
    expect(p.gates.scan!.passed).toBe(true);
    expect(p.status).toBe('ready');

    // Three is the most; the usage log has each, with the skill's name and never the organisation.
    expect(improveBlocker(p)).toBe('used');
    await expect(startImprove(admin, p.id)).rejects.toThrow(/already run 3 times/);
    expect(promotionView(p)).toMatchObject({ canImprove: false, improvementsLeft: 0 });
    expect(tracked.filter((x) => x.action === 'library.improve').map((x) => x.extra.ok)).toEqual([true, false, false]);
    expect(JSON.stringify(tracked)).not.toMatch(/kestrelmoor/i);
  }, 600_000);

  it('promotes a group as one skill: its members kept, every organisation on one deny-list, the others in the brief and every organisation before the reviewer', async () => {
    const { createCustomerProcess, createWorkshop } = await import('../data');
    const { addEvidence } = await import('../evidence');
    const { saveVersion } = await import('../forge');
    const { startPromotion } = await import('./promote');
    const { getPromotionFile } = await import('./promotions');
    // A second organisation's skill of the same kind, forged in another workshop with its own people, system and identifiers.
    const made = await createCustomerProcess(owner, 'Tarnwick Retail', 'Supplier invoice checks', { account: { tpid: 9081726 } });
    const tarnwick = (await createWorkshop(owner, made.process.id, 'Tarnwick AP review')).id;
    await addEvidence(owner, tarnwick, 'notes.md', Buffer.from('Ola Brennan <ola.brennan@tarnwick.co.uk> clears the queue in Brindlewick every morning.'));
    await saveVersion(owner, tarnwick, { id: 'k_memberskill1', name: 'tarnwick-invoice-review', title: 'Tarnwick invoice review', target: 'cowork', version: 0, updatedAt: new Date().toISOString() },
      new Map([
        ['SKILL.md', '---\nname: tarnwick-invoice-review\ndescription: Tarnwick invoice review. Use when asked to review invoices.\n---\n# Tarnwick invoice review\nQuery any invoice without a purchase order.\n'],
        ['references/rules.md', 'Hold an invoice whose total differs from its order by more than 2%.\n'],
      ]), 'Forged');
    scripts.write = write(false);
    scripts.review = verdict(true);
    asked.length = 0;
    tracked.length = 0;
    const { promotion } = await startPromotion(admin, { owner: owner.partition, workshopId, skill: 'kestrelmoor-invoice-checks', members: [{ owner: owner.partition, workshopId: tarnwick, skill: 'tarnwick-invoice-review' }] });
    expect(promotion.source).toMatchObject({ workshopId, skill: 'kestrelmoor-invoice-checks', customer: 'Kestrelmoor Freight Ltd' });
    expect(promotion.members).toEqual([{
      owner: owner.partition, workshopId: tarnwick, skillId: 'k_memberskill1', skill: 'tarnwick-invoice-review', title: 'Tarnwick invoice review',
      customer: 'Tarnwick Retail', process: 'Supplier invoice checks', sample: false, version: expect.any(Number),
    }]);
    const p = await settled(promotion.id);
    expect(p.error).toBeUndefined();
    expect(p.status).toBe('ready');
    expect(p.members).toEqual(promotion.members);
    expect(p.steps.find((s) => s.id === 'read')!.note).toMatch(/^2 skills · /);

    // Names were looked for in each skill's own workshop, and one deny-list holds both organisations, their people, systems and identifiers.
    expect(asked.filter((a) => a.kind === 'names').map((a) => /^Organisation: (.+)$/m.exec(a.prompt)?.[1]).sort()).toEqual(['Kestrelmoor Freight Ltd', 'Tarnwick Retail']);
    const deny = JSON.parse((await getPromotionFile(p.id, 'deny.json'))!.toString('utf8')) as DenyList;
    expect(deny.terms.map((t) => t.term.toLowerCase())).toEqual(expect.arrayContaining([
      'kestrelmoor freight ltd', 'kestrelmoor', 'jane doe', 'quillstone ap', 'ap.kestrelmoor.co.uk',
      'tarnwick retail', 'tarnwick', 'ola brennan', 'brennan', 'brindlewick', 'ola.brennan@tarnwick.co.uk', 'tarnwick.co.uk',
    ]));
    expect(deny.digits).toEqual(['1234567', '9081726']);
    expect(p.gates.scan).toMatchObject({ passed: true, terms: deny.terms.length + deny.digits.length + deny.colours.length });

    // The author writes from the lead with the other skill after it; the reviewer reads every organisation, process and workshop.
    const brief = asked.find((a) => a.kind === 'write')!.prompt;
    expect(brief).toContain('## One skill from 2 skills');
    expect(brief).toContain('<file path="variant-1/SKILL.md">');
    expect(brief).toContain('<file path="variant-1/references/rules.md">\nHold an invoice whose total differs from its order by more than 2%.\n');
    expect(brief.indexOf('<file path="variant-1/SKILL.md">')).toBeGreaterThan(brief.indexOf('<file path="workshop/SKILL.md">'));
    const review = asked.find((a) => a.kind === 'review')!;
    expect(review.prompt).toContain('It comes from 2 workshops.\nOrganisations: Kestrelmoor Freight Ltd; Tarnwick Retail\nTeams or processes: Invoice exceptions; Supplier invoice checks\nWorkshops: Kestrelmoor invoice review; Tarnwick AP review\n');
    expect(review.system).toContain('someone who knows any of these organisations');

    // The usage log counts the skills, and never names an organisation.
    expect(tracked).toEqual(expect.arrayContaining([{ action: 'library.promote', extra: { w: workshopId, k: 2 } }]));
    expect(JSON.stringify(tracked)).not.toMatch(/kestrelmoor|tarnwick/i);
  }, 300_000);

  it('keeps the lead\'s own job words usable when another skill of the group has them in its workshop\'s names', async () => {
    const { createCustomerProcess, createWorkshop } = await import('../data');
    const { saveVersion } = await import('../forge');
    const { startPromotion } = await import('./promote');
    const { getPromotionFile } = await import('./promotions');
    const skill = (name: string, title: string) => new Map([
      ['SKILL.md', `---\nname: ${name}\ndescription: ${title}. Use when asked to check claims.\n---\n# ${title}\nCheck each claim against the contract.\n`],
    ]);
    const lead = await createCustomerProcess(owner, 'Harrowgate Shipping', 'Port charges');
    const leadWs = (await createWorkshop(owner, lead.process.id, 'Harrowgate port charges')).id;
    await saveVersion(owner, leadWs, { id: 'k_demurrage01', name: 'demurrage-claim-checks', title: 'Demurrage claim checks', target: 'cowork', version: 0, updatedAt: new Date().toISOString() },
      skill('demurrage-claim-checks', 'Demurrage claim checks'), 'Forged');
    const member = await createCustomerProcess(owner, 'Fenwick Ports', 'Demurrage and detention');
    const memberWs = (await createWorkshop(owner, member.process.id, 'Fenwick dispute letters')).id;
    await saveVersion(owner, memberWs, { id: 'k_disputes001', name: 'draft-port-dispute-letters', title: 'Draft port dispute letters', target: 'cowork', version: 0, updatedAt: new Date().toISOString() },
      skill('draft-port-dispute-letters', 'Draft port dispute letters'), 'Forged');
    scripts.write = write(false);
    scripts.review = verdict(true);
    const { promotion } = await startPromotion(admin, { owner: owner.partition, workshopId: leadWs, skill: 'demurrage-claim-checks', members: [{ owner: owner.partition, workshopId: memberWs, skill: 'draft-port-dispute-letters' }] });
    const p = await settled(promotion.id);
    expect(p.error).toBeUndefined();
    const terms = (JSON.parse((await getPromotionFile(p.id, 'deny.json'))!.toString('utf8')) as DenyList).terms.map((t) => t.term.toLowerCase());
    // Both organisations stay denied, and so does the member's own process word; the lead's job, which the generic skill is written from, does not.
    expect(terms).toEqual(expect.arrayContaining(['harrowgate shipping', 'harrowgate', 'fenwick ports', 'fenwick', 'detention']));
    expect(terms).not.toContain('demurrage');
  }, 300_000);

  it('answers only service owners on every route, serves the files safely and refuses to publish without the token', async () => {
    const id = readyId;
    const library = await import('@/app/api/admin/library/route');
    const candidates = await import('@/app/api/admin/library/candidates/route');
    const one = await import('@/app/api/admin/library/promotions/[id]/route');
    const file = await import('@/app/api/admin/library/promotions/[id]/[file]/route');
    const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) }) as never;
    const post = (json: object) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(json) });
    const requests = () => [
      library.GET(new Request('http://localhost/api/admin/library'), undefined as never),
      library.POST(new Request('http://localhost/api/admin/library', post({ action: 'promote', owner: owner.partition, workshopId, skill: 'kestrelmoor-invoice-checks' })), undefined as never),
      candidates.GET(new Request('http://localhost/api/admin/library/candidates'), undefined as never),
      one.GET(new Request(`http://localhost/api/admin/library/promotions/${id}`), params({ id })),
      one.POST(new Request(`http://localhost/api/admin/library/promotions/${id}`, post({ action: 'publish' })), params({ id })),
      one.POST(new Request(`http://localhost/api/admin/library/promotions/${id}`, post({ action: 'improve' })), params({ id })),
      one.DELETE(new Request(`http://localhost/api/admin/library/promotions/${id}`, { method: 'DELETE' }), params({ id })),
      file.GET(new Request(`http://localhost/api/admin/library/promotions/${id}/README.md`), params({ id, file: 'README.md' })),
    ];
    signedIn = owner;
    for (const res of await Promise.all(requests())) {
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ reason: 'not-an-admin' });
    }
    signedIn = admin;
    const list = await (await library.GET(new Request('http://localhost/api/admin/library'), undefined as never)).json() as { publishing: boolean; promotions: { id: string; blocker: string }[]; library: { skills: number; source: string } };
    expect(list.publishing).toBe(false);
    expect(list.library.source).toBe('bundled');
    expect(list.promotions.find((p) => p.id === id)?.blocker).toBe('token');
    const refused = await one.POST(new Request(`http://localhost/api/admin/library/promotions/${id}`, post({ action: 'publish' })), params({ id }));
    expect(refused.status).toBe(400);
    expect((await refused.json() as { error: string }).error).toContain('STUDIO_SCENARIO_LIBRARY_TOKEN');
    expect((await file.GET(new Request('http://localhost/x'), params({ id, file: 'deny.json' }))).status).toBe(404);
    const page = await file.GET(new Request('http://localhost/x'), params({ id, file: 'what-cowork-did.html' }));
    expect(page.headers.get('content-security-policy')).toMatch(/^sandbox allow-scripts/);
    const pkg = await JSZip.loadAsync(Buffer.from(await (await file.GET(new Request('http://localhost/x'), params({ id, file: 'package' }))).arrayBuffer()));
    expect(Object.keys(pkg.files)).toEqual(expect.arrayContaining(['catalog-entry.json', `skills/${NAME}/README.md`, `skills/${NAME}/${NAME}.zip`, `skills/${NAME}/movie.html`]));
    expect((await one.DELETE(new Request('http://localhost/x', { method: 'DELETE' }), params({ id }))).status).toBe(200);
    expect((await one.GET(new Request('http://localhost/x'), params({ id }))).status).toBe(404);
  }, 120_000);
});

describe('the author\'s first brief for a group', () => {
  const lead = { title: 'Kestrelmoor invoice checks', name: 'kestrelmoor-invoice-checks', files: new Map([['SKILL.md', '# Kestrelmoor invoice checks\nCheck each invoice.\n'], ['references/rules.md', 'Hold above 250.\n']]) };
  const context = (variants?: AuthorContext['variants']): AuthorContext => ({
    user: admin, model: 'model', deny: { terms: [], digits: [], colours: [] }, version: '1.1.0', taken: new Map(), catalogue: [], source: lead, say: () => undefined,
    ...(variants ? { variants } : {}),
  });

  it('carries the other skills after the lead\'s, SKILL.md first, and is the same brief without them', async () => {
    const { firstBrief } = await import('./author');
    const single = firstBrief(context());
    expect(firstBrief(context([]))).toBe(single);
    expect(single).not.toMatch(/variant-|One skill from|other skills of the same kind/);
    const group = firstBrief(context([
      { title: 'Tarnwick invoice review', name: 'tarnwick-invoice-review', files: new Map([['SKILL.md', '# Tarnwick invoice review\n'], ['references/rules.md', 'Query a missing order.\n'], ['scripts/cwkit.py', 'the kit']]) },
      { title: 'Brindle AP checks', name: 'brindle-ap-checks', files: new Map([['SKILL.md', '# Brindle AP checks\n']]) },
    ]));
    expect(group).toContain('## One skill from 3 skills');
    expect(group).toContain('wins wherever the skills differ');
    expect(group).toContain('variant-1: "Tarnwick invoice review"\nvariant-2: "Brindle AP checks"');
    const at = (path: string) => group.indexOf(`<file path="${path}">`);
    expect(at('workshop/references/rules.md')).toBeGreaterThan(at('workshop/SKILL.md'));
    expect(at('variant-1/SKILL.md')).toBeGreaterThan(at('workshop/references/rules.md'));
    expect(at('variant-2/SKILL.md')).toBeGreaterThan(at('variant-1/SKILL.md'));
    expect(at('variant-1/references/rules.md')).toBeGreaterThan(at('variant-2/SKILL.md'));
    expect(at('variant-1/scripts/cwkit.py')).toBe(-1);
    expect(group.indexOf('# Start')).toBeGreaterThan(at('variant-1/references/rules.md'));
    // Without what a group adds, it is the brief of a skill promoted on its own.
    expect(group.replace(/## One skill from [\s\S]*?(?=## Rules)/, '').replace(/# The other skills of the same kind[\s\S]*?(?=# Start)/, '')).toBe(single);
  });

  it('keeps the other skills within their budget, the last cut short first', async () => {
    const { firstBrief, VARIANTS_BUDGET } = await import('./author');
    const group = firstBrief(context([
      { title: 'One', name: 'one', files: new Map([['SKILL.md', 'a'.repeat(VARIANTS_BUDGET - 10_000)], ['references/notes.md', 'r'.repeat(5_000)]]) },
      { title: 'Two', name: 'two', files: new Map([['SKILL.md', 'b'.repeat(20_000)]]) },
    ]));
    expect(group).toContain(`<file path="variant-1/SKILL.md">\n${'a'.repeat(VARIANTS_BUDGET - 10_000)}\n</file>`);
    expect(group).toContain(`<file path="variant-2/SKILL.md">\n${'b'.repeat(10_000)}\n…\n</file>`);
    expect(group).not.toContain('variant-1/references/notes.md');
    expect(group).toContain('(Some of their files are left out or cut short for length.)');
  });
});

describe('promoting a group through the route', () => {
  it('refuses a sample skill mixed with others, and a group the page would never send, without starting anything', async () => {
    const library = await import('@/app/api/admin/library/route');
    const { createCustomerProcess, createWorkshop } = await import('../data');
    const { saveVersion } = await import('../forge');
    const { listPromotions } = await import('./promotions');
    const made = await createCustomerProcess(owner, 'Wingtip Toys', 'Supplier invoices');
    const sampleId = (await createWorkshop(owner, made.process.id, 'Supplier invoices', { sample: true })).id;
    await saveVersion(owner, sampleId, { id: 'k_sampleskill1', name: 'sample-invoice-checks', title: 'Sample invoice checks', target: 'cowork', version: 0, updatedAt: new Date().toISOString() },
      new Map([['SKILL.md', '---\nname: sample-invoice-checks\ndescription: Sample invoice checks.\n---\n# Sample invoice checks\n']]), 'Forged');
    const lead = { owner: owner.partition, workshopId, skill: 'kestrelmoor-invoice-checks' };
    const sample = { owner: owner.partition, workshopId: sampleId, skill: 'sample-invoice-checks' };
    const promote = async (json: object) => {
      const res = await library.POST(new Request('http://localhost/api/admin/library', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'promote', ...json }) }), undefined as never);
      return { status: res.status, error: (await res.json() as { error?: string }).error };
    };
    signedIn = admin;
    const before = (await listPromotions()).length;
    expect(await promote({ ...lead, members: [sample] })).toEqual({ status: 400, error: 'A sample skill is promoted on its own.' });
    expect(await promote({ ...sample, members: [lead] })).toEqual({ status: 400, error: 'A sample skill is promoted on its own.' });
    expect(await promote({ ...lead, members: [{ ...sample, skill: 'not-there' }] }))
      .toEqual({ status: 400, error: 'The group\'s skill “not-there” cannot be read. That Cowork skill is not in the workshop.' });
    // At most seven others, each named in full, once, and never the lead again.
    expect((await promote({ ...lead, members: Array.from({ length: 8 }, (_, i) => ({ ...sample, skill: `skill-${i}` })) })).status).toBe(400);
    expect((await promote({ ...lead, members: [{ ...sample, skill: 7 }] })).status).toBe(400);
    expect((await promote({ ...lead, members: [sample, sample] })).status).toBe(400);
    expect((await promote({ ...lead, members: [lead] })).status).toBe(400);
    expect((await promote({ ...lead, members: 'all' })).status).toBe(400);
    expect((await listPromotions()).length).toBe(before);
  }, 60_000);
});

describe('the library\'s promoters', () => {
  it('lets every service owner see the tab, and only a promoter promote, publish, make the movie, improve or discard', async () => {
    const library = await import('@/app/api/admin/library/route');
    const one = await import('@/app/api/admin/library/promotions/[id]/route');
    const { createPromotion, readPromotion } = await import('./promotions');
    const now = new Date().toISOString();
    const id = 'p_viewertest001';
    await createPromotion({
      id, status: 'ready', createdAt: now, updatedAt: now, by: 'Library admin', steps: [], gates: {}, files: [],
      source: { owner: 'o', workshopId: 'w_viewer', skillId: 'k_1', skill: 'viewer-skill', title: 'Viewer skill', customer: 'Fabrikam', process: 'Invoices', sample: false, version: 1 },
    });
    const params = { params: Promise.resolve({ id }) } as never;
    const post = (json: object) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(json) });
    const seen = async () => (await library.GET(new Request('http://localhost/api/admin/library'), undefined as never)).json() as Promise<{ canPromote: boolean; promoters: string[] }>;
    signedIn = { ...admin, ownerKey: 'entra:library-viewer', email: 'library-viewer@contoso.com' };
    expect(await seen()).toMatchObject({ canPromote: false, promoters: expect.any(Array) });
    const refused = [
      await library.POST(new Request('http://localhost/api/admin/library', post({ action: 'promote', owner: owner.partition, workshopId, skill: 'kestrelmoor-invoice-checks' })), undefined as never),
      ...await Promise.all(['publish', 'movie', 'improve'].map((action) => one.POST(new Request(`http://localhost/api/admin/library/promotions/${id}`, post({ action })), params))),
      await one.DELETE(new Request(`http://localhost/api/admin/library/promotions/${id}`, { method: 'DELETE' }), params),
    ];
    for (const res of refused) expect({ status: res.status, reason: (await res.json() as { reason?: string }).reason }).toEqual({ status: 403, reason: 'not-a-promoter' });
    expect(await readPromotion(id)).not.toBeNull();
    // Reading the library again changes nothing, so every service owner may.
    expect((await library.POST(new Request('http://localhost/api/admin/library', post({ action: 'refresh' })), undefined as never)).status).toBe(200);
    signedIn = admin;
    expect((await seen()).canPromote).toBe(true);
  }, 60_000);
});

describe('reading the promotions\' pull requests again', () => {
  it('reads an open pull request again after a minute, or at once on Refresh, once for all the skills of its batch', async () => {
    const { createPromotion, readPromotion } = await import('./promotions');
    const { promotionsFor } = await import('./promote');
    const now = new Date().toISOString();
    const source = { owner: 'o', workshopId: 'w_batch', skillId: 'k_1', skill: 'batch-skill', title: 'Batch skill', customer: 'Fabrikam', process: 'Invoices', sample: false, version: 1 };
    const pr = { number: 41, url: 'https://github.com/example/library/pull/41', branch: 'library/update-20270101-000000', state: 'open' as const, checkedAt: now };
    for (const id of ['p_batchskill01', 'p_batchskill02']) await createPromotion({ id, status: 'published', createdAt: now, updatedAt: now, by: 'Library admin', source, steps: [], gates: {}, files: [], pr: { ...pr } });
    const github = vi.fn(async (url: string) => (String(url).includes('/pulls/') ? new Response(JSON.stringify({ state: 'closed', merged: true }), { status: 200 }) : Promise.reject(new Error('offline'))));
    const pullReads = () => github.mock.calls.filter(([url]) => String(url).includes('/pulls/')).length;
    vi.stubGlobal('fetch', github);
    try {
      await promotionsFor(admin);
      expect(pullReads()).toBe(0);
      await promotionsFor(admin, { recheck: true });
      expect(pullReads()).toBe(1);
      expect((await readPromotion('p_batchskill01'))?.pr?.state).toBe('merged');
      expect((await readPromotion('p_batchskill02'))?.pr?.state).toBe('merged');
    } finally { vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); })); }
  });

  it('marks a ready promotion published when the library already has its own skill, and not one whose name another skill took', async () => {
    const { createPromotion, readPromotion } = await import('./promotions');
    const { promotionsFor } = await import('./promote');
    const { libraryCatalog } = await import('./catalog');
    const there = (await libraryCatalog()).catalog.skills[0]!;
    const now = new Date().toISOString();
    const source = { owner: 'o', workshopId: 'w_byhand', skillId: 'k_1', skill: 'by-hand', title: 'By hand', customer: 'Fabrikam', process: 'Invoices', sample: false, version: 1 };
    const ready = { status: 'ready' as const, createdAt: now, updatedAt: now, by: 'Library admin', source, steps: [], gates: {}, files: [], skill: there.skill };
    await createPromotion({ id: 'p_mergedbyhand1', ...ready, entry: there });
    await createPromotion({ id: 'p_nameclash001', ...ready, entry: { ...there, title: 'Help me with something else' } });
    await promotionsFor(admin);
    expect(await readPromotion('p_mergedbyhand1')).toMatchObject({ status: 'published', publishedAt: expect.any(String) });
    expect((await readPromotion('p_nameclash001'))?.status).toBe('ready');
  });
});
