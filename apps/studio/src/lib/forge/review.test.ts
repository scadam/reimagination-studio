import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AgentResult, AgentRun } from '../copilot/run';
import { MemoryFolder } from '../copilot/memfs';
import { createCustomer, createProcess, createWorkshop, getWorkshop, updateWorkshop, writeSettings } from '../data';
import { addEvidence } from '../evidence';
import { guide } from '../guide';
import { partitionOf, type User } from '../identity/session';
import { planSkill } from '../planned';
import { readFixture } from '../sample';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-forge-review-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;
delete process.env.STUDIO_DEMO;

vi.mock('../scenario-library/catalog', async (original) => {
  const catalog = await original<typeof import('../scenario-library/catalog')>();
  return { ...catalog, discoveryCatalog: async () => catalog.bundledCatalog() };
});
vi.mock('../scenario-library/files', () => ({ librarySkillText: async (name: string) => `Current published example: ${name}` }));
vi.mock('../github', async (original) => ({ ...(await original<typeof import('../github')>()), githubToken: async () => 'gho_test' }));
vi.mock('../copilot/client', async (original) => ({
  ...(await original<typeof import('../copilot/client')>()),
  listModels: async () => [{ id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol' }, { id: 'claude-sonnet-5.5', name: 'Claude Sonnet 5.5' }, { id: 'claude-opus-5.5', name: 'Claude Opus 5.5' }],
}));

type Call = { kind: 'author' | 'fix' | 'review'; model: string; prompt: string };
let calls: Call[] = [];
/** How the scripted author behaves: finishes at once, or keeps polishing until the time box stops it. */
let slow = false;
const FIXED = '\n<!-- reviewed -->\n';
const fixture = readFixture('recovery.json');
const tool = (run: AgentRun, name: string) => run.tools!.find((t) => t.name === name)!.handler as unknown as (args: unknown) => Promise<string>;
const WELCOME = {
  title: 'Help me clear the order recovery queue', decider: 'Operations lead', pack: 'recovery pack',
  steps: [{ name: 'Reads the queue', text: 'Reads the orders.' }, { name: 'Checks the rules', text: 'Applies the rules.' }, { name: 'Drafts the actions', text: 'Drafts each action.' }, { name: 'Lists the decisions', text: 'Lists what to decide.' }],
  outputs: [{ kind: 'excel', name: 'Recovery workbook', text: 'Opens on a Summary sheet' }, { kind: 'word', name: 'Recovery pack', text: 'Actions with sources' }, { kind: 'html', name: 'What Cowork did', text: 'One page for a manager' }],
};
/** The frame steps a Cowork skill's SKILL.md carries, as the exemplar writes them. */
const FRAME = `
## Experience
- Step 0: find the folder (/mnt/user-config/skills/order-recovery) and copy [scripts/cwkit.py](scripts/cwkit.py) and [scripts/sample_files.py](scripts/sample_files.py).
- Step 1: show [references/welcome-card.json](references/welcome-card.json) with render_ui, then ask with AskUserQuestion.
- Step 2: write [assets/sample-files.json](assets/sample-files.json) as files.
- Step 6: fill [examples/pack-model.json](examples/pack-model.json), run cwkit.py build, publish with CopyArtifact and show result-card.json with render_ui.
`;

vi.mock('../copilot/run', async (original) => {
  const real = await original<typeof import('../copilot/run')>();
  return {
    ...real,
    runAgent: async (run: AgentRun): Promise<AgentResult> => {
      if (run.tools?.some((t) => t.name === 'report')) {
        calls.push({ kind: 'review', model: run.model, prompt: run.prompt });
        await tool(run, 'report')({ findings: [{ severity: 'major', file: 'SKILL.md', issue: 'The tolerance rule is missing.', fix: 'Add it.' }] });
        return { text: '', turns: 1, model: run.model, searches: [], searchUnavailable: false, learned: [] };
      }
      const fixing = run.prompt.includes('# Fix the review findings');
      calls.push({ kind: fixing ? 'fix' : 'author', model: run.model, prompt: run.prompt });
      const folder = new MemoryFolder(process.platform === 'win32' ? 'C:\\studio-test' : '/studio-test', run.folder!.name, process.platform === 'win32' ? 'windows' : 'posix', run.folder!.files ?? []);
      run.prepare?.(folder);
      const write = (p: string, body: string) => { folder.files.set(p, body); folder.writes++; };
      if (fixing) write('SKILL.md', `${folder.files.get('SKILL.md')}${FIXED}`);
      else {
        for (const f of fixture.skills[0]!.files) write(f.path, f.body);
        // As the brief says: the Studio's workbook inspector goes when the skill never reads a workbook.
        if (!folder.files.get('SKILL.md')!.includes('xlsx_inspect.py') && folder.files.delete('scripts/xlsx_inspect.py')) folder.writes++;
        // A Cowork skill runs in the experience frame: the welcome card from its tool, the sample files, the model of a run on them.
        if (run.tools!.some((t) => t.name === 'welcome_card')) {
          expect(await tool(run, 'welcome_card')(WELCOME)).toMatch(/^Written references\/welcome-card\.json/);
          write('assets/sample-files.json', guide('kit/example-sample-files.json'));
          write('examples/pack-model.json', guide('kit/example-pack-model.json'));
          write('SKILL.md', `${folder.files.get('SKILL.md')}${FRAME}`);
        }
      }
      expect(await tool(run, 'check_skill')({})).not.toMatch(/MUST FIX/);
      if (slow && !fixing) {
        // Polishing past the soft deadline: the time box keeps the checked package and stops the session.
        for (let i = 0; i < 200 && !run.signal?.aborted; i++) await vi.advanceTimersByTimeAsync(15_000);
        throw new real.AgentError('Stopped.');
      }
      expect(await tool(run, 'finish')({ summary: 'Clears the order recovery queue.' })).toBe('Finished.');
      let turn = 1;
      for (let next = await run.until?.(turn); next; next = await run.until?.(++turn)) {
        // The review's findings come back in the same session: fixed, checked and finished again.
        write('SKILL.md', `${folder.files.get('SKILL.md')}${FIXED}`);
        await tool(run, 'finish')({ summary: 'Clears the order recovery queue.' });
      }
      return { text: 'Done.', turns: turn, folder, model: run.model, searches: [], searchUnavailable: false, learned: [] };
    },
  };
});

const { forgeSkill, skillFiles } = await import('./index');
const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });

async function workshopFor(user: User): Promise<string> {
  const c = await createCustomer(user, 'Adventure Works');
  const p = await createProcess(user, c.id, 'Order recovery');
  const w = await createWorkshop(user, p.id, 'Order recovery');
  await updateWorkshop(user, w.id, (x) => { x.suggestions = [fixture.suggestions[0]!]; });
  return w.id;
}

async function forge(user: User, authorModel: string): Promise<string> {
  await writeSettings(user, { authorModel, language: 'en-GB' });
  const id = await workshopFor(user);
  const ref = await forgeSkill(user, id, { suggestionId: fixture.suggestions[0]!.id }, () => undefined);
  return (await skillFiles(user, await getWorkshop(user, id), ref.id)).files.find((f) => f.path === 'SKILL.md')!.body;
}

describe('the automatic review of a skill (Settings → Reviewer: Automatic)', () => {
  beforeAll(() => { expect(fixture.skills[0]!.files.some((f) => f.path === 'SKILL.md')).toBe(true); });
  afterEach(() => { calls = []; slow = false; vi.useRealTimers(); });

  it('has a skill written by GPT reviewed by Claude, and the author fixes what it finds in the same session', async () => {
    const body = await forge(person('gpt-in-time'), 'gpt-6.1-sol');
    expect(calls.map((c) => `${c.kind}:${c.model}`)).toEqual(['author:gpt-6.1-sol', 'review:claude-sonnet-5.5']);
    expect(body).toContain(FIXED);
  });

  it('still reviews a package the time box kept before its review, and the author fixes the findings in a short second session', async () => {
    slow = true;
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const body = await forge(person('gpt-slow'), 'gpt-6.1-sol');
    expect(calls.map((c) => `${c.kind}:${c.model}`)).toEqual(['author:gpt-6.1-sol', 'review:claude-sonnet-5.5', 'fix:gpt-6.1-sol']);
    const fix = calls.find((c) => c.kind === 'fix')!;
    // The same brief, with the findings in place of the instruction to write the package.
    expect(fix.prompt).toContain('The tolerance rule is missing.');
    expect(fix.prompt).not.toContain('\n# Start\n');
    expect(fix.prompt).toContain(calls[0]!.prompt.slice(0, calls[0]!.prompt.lastIndexOf('\n# Start\n')));
    expect(body).toContain(FIXED);
  });

  it('leaves a skill Claude Opus wrote without a second model, unless the person chose one', async () => {
    const body = await forge(person('opus'), 'claude-opus-5.5');
    expect(calls.map((c) => `${c.kind}:${c.model}`)).toEqual(['author:claude-opus-5.5']);
    expect(body).not.toContain(FIXED);
  });
});

describe('a skill the person described with files (Skills tab → Describe your own)', () => {
  afterEach(() => { calls = []; });

  it('is written around the files they attached: named in the brief, read first, and named to the reviewer', async () => {
    const user = person('own-files');
    await writeSettings(user, { authorModel: 'gpt-6.1-sol', language: 'en-GB' });
    const id = await workshopFor(user);
    await addEvidence(user, id, 'workshop-notes.md', Buffer.from('# Notes\nThe team reconciles the bank account every morning.'));
    const bank = await addEvidence(user, id, 'bank-statement.csv', Buffer.from('date,amount,reference\n2026-11-02,1200.00,INV-1\n'));
    const ledger = await addEvidence(user, id, 'ledger-extract.csv', Buffer.from('date,amount,document\n2026-11-02,1250.00,INV-1\n'));
    const planned = await planSkill(user, id, 'Reconcile these two files and list the breaks with their likely cause.', [bank.id, ledger.id, 'e_gone']);
    expect(planned.files).toEqual([bank.id, ledger.id]);
    await forgeSkill(user, id, { suggestionId: planned.id }, () => undefined);
    const author = calls.find((c) => c.kind === 'author')!.prompt;
    expect(author).toContain('Files the person attached to these words');
    expect(author).toMatch(/- bank-statement\.csv\n- ledger-extract\.csv/);
    // The attached files lead the evidence, in the order they were attached; the rest follow as uploaded.
    const order = ['bank-statement.csv', 'ledger-extract.csv', 'workshop-notes.md'].map((n) => author.indexOf(`name="${n}"`));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(calls.find((c) => c.kind === 'review')!.prompt).toContain('Files the person attached to it (in the evidence): bank-statement.csv, ledger-extract.csv');
  });
});

describe('a Cowork skill for work a packaged skill already does', () => {
  afterEach(() => { calls = []; });

  it('is written to meet or beat the packaged skill, which the reviewer compares it with, and says which one it was measured against', async () => {
    const user = person('pnl-benchmark');
    await writeSettings(user, { authorModel: 'gpt-6.1-sol', language: 'en-GB' });
    const id = await workshopFor(user);
    const planned = await planSkill(user, id, 'Prepare the monthly P&L variance pack: explain this month against budget and draft the commentary for the CFO.', []);
    const ref = await forgeSkill(user, id, { suggestionId: planned.id }, () => undefined);
    expect(ref.benchmark).toEqual({ skill: 'prepare-monthly-pnl-variance', title: 'Help me write my monthly P&L variance commentary', scenario_id: 'monthly-p-and-l-variance-commentary' });
    const author = calls.find((c) => c.kind === 'author')!.prompt;
    expect(author).toContain('# The packaged skill to match or beat');
    expect(author).toContain('Current published example: prepare-monthly-pnl-variance');
    expect(calls.find((c) => c.kind === 'review')!.prompt).toContain('# The library skill to match or beat');
    // Work no packaged skill does is written on its own terms.
    calls = [];
    const other = await planSkill(user, id, 'Summarise the overnight order recovery queue for the shift lead.', []);
    expect((await forgeSkill(user, id, { suggestionId: other.id }, () => undefined)).benchmark).toBeUndefined();
    expect(calls.find((c) => c.kind === 'author')!.prompt).not.toContain('# The packaged skill to match or beat');
  });
});

describe('a plan for an Autopilot, and a plan that is an app', () => {
  afterEach(() => { calls = []; });

  it('makes the Autopilot’s skill for unattended runs with its profile, and never forges an app', async () => {
    const user = person('autopilot');
    await writeSettings(user, { authorModel: 'claude-opus-5.5', language: 'en-GB' });
    const id = await workshopFor(user);
    const plan = fixture.suggestions[0]!;
    const routine = { trigger: 'Monday at 08:00 London time', delivery: 'Draft the update for the trading group', followUp: 'Report reply counts to the owner at 17:00 daily', stop: 'Stop after seven days' };
    await updateWorkshop(user, id, (w) => { w.suggestions = [{ ...plan, routing: 'autopilot', routine }]; });
    const ref = await forgeSkill(user, id, { suggestionId: plan.id }, () => undefined);
    expect(ref.target).toBe('autopilot');
    const author = calls.find((c) => c.kind === 'author')!.prompt;
    expect(author).toContain('Target: a skill for an Autopilot');
    expect(author).toContain('No questions mid-run');
    expect(author).not.toContain('# The Cowork experience');
    // The scripted author left the profile out: the skill carries one written from the plan.
    const { files } = await skillFiles(user, await getWorkshop(user, id), ref.id);
    expect(files.find((f) => f.path === 'autopilot.md')?.body).toMatch(/## Trigger or schedule[\s\S]*## What it remembers between runs[\s\S]*## Approval points[\s\S]*## Identity and permissions/);
    for (const text of Object.values(routine)) expect(files.find((f) => f.path === 'autopilot.md')?.body).toContain(text);
    await updateWorkshop(user, id, (w) => { w.suggestions[0]!.routing = 'cmr'; });
    await expect(forgeSkill(user, id, { suggestionId: plan.id }, () => undefined)).rejects.toThrow('This plan is an app, not a skill. Download its app package instead.');
  });
});
