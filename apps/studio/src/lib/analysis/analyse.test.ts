import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tool } from '@github/copilot-sdk';
import { TODAY_FIRST } from '../brief';
import { createCustomer, createProcess, createWorkshop, getWorkshop, updateWorkshop } from '../data';
import { partitionOf, type User } from '../identity/session';
import type { Case, Grounding, Research, Workshop } from '../model';
import { planSkill } from '../planned';
import { designStale } from '../stages';
import { fullAnalysisParts, suggestionsOf, workshopView } from '../studio-mcp/views';
import { analyseWorkshop } from './index';
import { analyseQuick } from './quick';
import { researchBasis } from './research';
import { taskFit } from './storyline';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-analyse-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const seen = { agents: [] as { web?: boolean; learn?: boolean; prompt: string; tools: string[] }[], research: 0, cash: [] as { web?: boolean }[], grounding: [] as { web: boolean }[], asked: [] as string[] };
let grounding: Grounding | undefined;
const GROUNDING: Grounding = {
  primerId: 'pr_0123456789abcdef', locale: 'en-GB', at: '2026-10-24T10:00:00.000Z', reused: false, approved: false,
  primer: {
    process: 'Board paper production for listed companies', aliases: ['Board pack preparation'], industry: 'Financial services', region: 'United Kingdom',
    summary: 'The company secretariat commissions, collates and issues papers for each Board meeting.',
    stages: [{ name: 'Commission papers', what: 'Paper owners are asked for papers by a deadline.', who: 'Company secretary', outputs: ['Paper requests'], source: 1 }],
    roles: [{ role: 'Company secretary', does: 'Runs the Board calendar and issues the pack.' }],
    terms: [{ term: 'Board pack', means: 'The papers issued to directors before a meeting.' }],
    rules: [{ rule: 'Directors should receive papers in good time to prepare.', source: 1 }],
    data: [{ name: 'Board paper cover sheet', kind: 'form', fields: ['Purpose', 'Decision required', 'Author'], source: 1 }],
    practices: [{ practice: 'Issue the pack at least a week before the meeting.', why: 'Directors need time to read it.', source: 1 }],
    measures: [{ kpi: 'Papers issued on time' }],
    sources: [{ title: 'UK Corporate Governance Code', publisher: 'Financial Reporting Council', authority: 'regulator', year: '2024', url: 'https://www.frc.org.uk/' }],
  },
};
// What the stand-in model proposes for the case: a KPI that claims no money yet, or money that rests on assumptions alone.
const KPI_ONLY = [{ name: 'Papers issued on time', kind: 'kpi', link: 'Chase papers sooner by watching the deadline', headline: true }];
const ASSUMED_MONEY = [{
  name: 'Papers issued on time', kind: 'value', unit: '%', baseline: 61, target: 85, headline: true, link: 'Chase papers sooner by watching the deadline',
  scale: { value: 1200, label: 'papers a year', basis: 'assumption' }, worth: { value: 900, label: 'cost of a late paper', basis: 'assumption' },
  why: 'Most late papers wait on a missing appendix; the agent finds the gaps on day one, so the wait goes.',
  share: { value: 70, basis: 'assumption', source: 'Seven in ten late papers wait on a missing appendix.' }, effect: { value: 80, basis: 'assumption', source: 'Gaps found on day one.' },
}];
const DIAGNOSIS = {
  outcome: 'Every paper reaches the Board on time.',
  problems: [{
    kind: 'waiting', title: 'Papers wait for missing appendices', steps: ['Chase the papers'],
    evidence: { class: 'statement', text: 'The notes say papers are chased by hand.' }, redesign: 'prevent',
    change: 'The agent finds missing appendices on the first day.', outcomes: ['Papers issued on time'],
  }],
  human: ['The secretary decides what goes to the Board.'], controls: ['On-time rate reviewed monthly.'],
};
let diagnosis: unknown;
let outcomes: unknown[] = KPI_ONLY;
// What else the stand-in model saves: today's steps, its answers about the seller's ideas, and its skills.
const STEPS = [{ id: 'a', lane: 'team', kind: 'step', label: 'Chase the papers' }, { id: 'b', lane: 'team', kind: 'step', label: 'Issue the pack' }];
let steps: unknown[] = STEPS;
let verdicts: unknown;
const SKILLS = [{ name: 'board-papers', title: 'Board papers', job: 'Assemble the board pack' }];
let skills: unknown[] = SKILLS;
let qualification: Workshop['qualification'];
let story: unknown;
// The new way the stand-in model draws (the same boxes as today unless a test draws skills), and what it does when the run asks for more
// after its first turn (nothing unless a test says).
let toBe: unknown;
type Call = (name: string, args: unknown) => Promise<unknown>;
let answer: ((call: Call, asked: string) => Promise<void>) | undefined;
/** A new way that draws each named skill as its request, its two steps and what it hands back. */
const drawing = (names: string[]) => ({
  lanes: [{ id: 'user', label: 'User', kind: 'user' }, ...names.map((n) => ({ id: n, label: n, kind: 'skill' })), { id: 'files', label: 'Files', kind: 'file' }],
  nodes: names.flatMap((n) => [
    { id: `${n}-ask`, lane: 'user', kind: 'user', label: `Ask for ${n}` },
    { id: `${n}-1`, lane: n, kind: 'skill', label: 'Reads the papers', skill: n },
    { id: `${n}-2`, lane: n, kind: 'skill', label: 'Drafts the note', skill: n },
    { id: `${n}-out`, lane: 'files', kind: 'file', label: `Draft from ${n}` },
  ]),
  edges: names.flatMap((n) => [{ from: `${n}-ask`, to: `${n}-1` }, { from: `${n}-1`, to: `${n}-2` }, { from: `${n}-2`, to: `${n}-out` }]),
});
const research = (w: Workshop, extra: Partial<Research> = {}): Research => ({
  basis: researchBasis(w, 'en-GB'), createdAt: '2026-10-24T10:00:00.000Z', role: 'Board secretariat', industry: 'Retail banking',
  outcomes: [{ name: 'Papers issued on time', kpi: '% of papers issued a week before the meeting', why: 'The Chair holds the team to it.', link: 'A missing paper is found earlier.' }],
  avoid: [], pages: [], ...extra,
});

vi.mock('../copilot/client', async (original) => ({
  ...(await original<typeof import('../copilot/client')>()),
  listModels: async () => [{ id: 'test-model', name: 'Test', efforts: [], promptTokens: 1_000_000, outputTokens: 100_000, vision: false }],
}));
vi.mock('../github', async (original) => ({ ...(await original<typeof import('../github')>()), githubToken: async () => null }));
// The model is a stand-in: it saves a small result through each tool the studio gave it, with a KPI that claims no money yet.
vi.mock('../copilot/run', async (original) => ({
  ...(await original<typeof import('../copilot/run')>()),
  runAgent: async (run: { tools?: Tool[]; prompt: string; web?: boolean; learn?: boolean; until?: (turn: number) => string | undefined | Promise<string | undefined> }) => {
    seen.agents.push({ web: run.web, learn: run.learn, prompt: run.prompt, tools: run.tools!.map((t) => t.name) });
    const call = async (name: string, args: unknown) => run.tools!.find((t) => t.name === name)?.handler!(args, {} as never);
    const diagram = {
      lanes: [{ id: 'team', label: 'Board secretariat', kind: 'role' }],
      nodes: [{ id: 'a', lane: 'team', kind: 'step', label: 'Chase the papers' }, { id: 'b', lane: 'team', kind: 'step', label: 'Issue the pack' }],
      edges: [{ from: 'a', to: 'b' }],
    };
    await call('save_summary', { headline: 'Board papers arrive late.', bullets: ['Papers are chased by hand.'] });
    await call('save_as_is', { ...diagram, nodes: steps });
    if (diagnosis) await call('save_diagnosis', diagnosis);
    await call('save_to_be', toBe ?? diagram);
    await call('save_case', {
      team: {}, work: {}, cost: { run: {}, buildRun: {}, builders: {}, earlyAdopters: {}, drivers: {} }, outcomes,
    });
    if (story) await call('save_storyline', story);
    await call('save_skills', { skills, qualification });
    await call('save_tools', { systems: [] });
    if (verdicts) await call('save_verdicts', verdicts);
    // What the run asks once the turn ends, and the stand-in's answer when a test gives one.
    for (let turn = 1; turn <= 3; turn++) {
      const next = await run.until?.(turn);
      if (!next) break;
      seen.asked.push(next);
      if (!answer) break;
      await answer(call, next);
    }
    return { text: '', turns: 1, model: 'test-model', searches: [], searchUnavailable: false };
  },
}));
vi.mock('../case/cash', async (original) => ({
  ...(await original<typeof import('../case/cash')>()),
  findCash: async (_user: User, _id: string, _say: unknown, options: { web?: boolean } = {}) => { seen.cash.push(options); return { note: '', changed: [] }; },
}));
vi.mock('./research', async (original) => {
  const real = await original<typeof import('./research')>();
  return { ...real, researchOutcomes: async (_user: User, w: Workshop) => { seen.research++; return research(w, { outcomes: [{ ...research(w).outcomes[0], name: 'Researched on the web' }] }); } };
});
// The grounding has its own tests (primer.test.ts): here it is what the library or the primer run would give.
vi.mock('./primer', async (original) => {
  const real = await original<typeof import('./primer')>();
  return { ...real, groundWorkshop: async (_user: User, _w: Workshop, _model: string, _locale: string, _say: unknown, options: { web: boolean }) => { seen.grounding.push({ web: options.web }); return grounding; } };
});

const ann: User = { ownerKey: 'ann', partition: partitionOf('ann'), name: 'Ann', email: 'ann@contoso.com', local: false };
const say = () => undefined;
async function workshop(): Promise<Workshop> {
  const customer = await createCustomer(ann, 'Larkfield');
  const process = await createProcess(ann, customer.id, 'Board papers');
  return createWorkshop(ann, process.id, 'Board paper production', { notes: 'Papers reach the Board late and are chased by hand.' });
}

describe('analysing the evidence', () => {
  beforeEach(() => {
    seen.agents = []; seen.research = 0; seen.cash = []; seen.grounding = []; grounding = undefined; outcomes = KPI_ONLY; diagnosis = undefined;
    steps = STEPS; verdicts = undefined; skills = SKILLS;
  });

  it('grounds the analysis in how this kind of process works, and checks it against recommended practice with Microsoft Learn', async () => {
    const w = await workshop();
    grounding = GROUNDING;
    diagnosis = {
      ...DIAGNOSIS,
      practices: [
        { practice: 'Issue the pack a week before the meeting.', today: 'Papers go out two days before.', why: 'Directors cannot prepare.', change: 'The agent tracks each paper against the deadline.', source: 'UK Corporate Governance Code', url: 'https://www.frc.org.uk/', evidence: 'statement', steps: ['Issue the pack'] },
        { practice: 'Use a cover sheet.', today: 'No cover sheet.', why: 'Decisions are unclear.', change: 'The agent drafts one.', source: 'Made-up guide', url: 'https://example.com/never-seen', evidence: 'hypothesis', steps: [] },
      ],
    };
    await analyseWorkshop(ann, w.id, say, { web: true });
    expect(seen.grounding).toEqual([{ web: true }]);
    expect(seen.agents[0].learn).toBe(true);
    expect(seen.agents[0].prompt).toContain('# How this kind of process works');
    expect(seen.agents[0].prompt).toContain('Board paper cover sheet (form): Purpose | Decision required | Author [1]');
    const saved = await getWorkshop(ann, w.id);
    expect(saved.grounding?.primer.process).toBe('Board paper production for listed companies');
    // A practice's address stays only when the run saw it: the grounding's source, not one the model made up.
    expect(saved.diagnosis?.practices?.map((p) => [p.id, p.url])).toEqual([['g1', 'https://www.frc.org.uk/'], ['g2', undefined]]);
  });

  it('uses only the library\'s grounding without the web, and leaves Microsoft Learn out', async () => {
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    expect(seen.grounding).toEqual([{ web: false }]);
    expect(seen.agents[0].learn).toBe(false);
    expect(seen.agents[0].prompt).not.toContain('# How this kind of process works');
    expect((await getWorkshop(ann, w.id)).grounding).toBeUndefined();
  });

  it('does not search the web unless asked, but still looks for the money behind a KPI, without web access', async () => {
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    expect(seen.research).toBe(0);
    expect(seen.cash).toEqual([{ web: false }]);
    expect(seen.agents).toHaveLength(1);
    expect(seen.agents[0].web).toBeFalsy();
    expect(seen.agents[0].prompt).toContain('No web research was done for this run');
    const saved = await getWorkshop(ann, w.id);
    expect(saved.analysedAt).toBeTruthy();
    expect((saved.case as Case).outcomes).toHaveLength(1);
    expect(saved.research).toBeUndefined();
  });

  it('researches the web and then finds the cash when asked to', async () => {
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say, { web: true });
    expect(seen.research).toBe(1);
    expect(seen.cash).toEqual([{ web: true }]);
    expect(seen.agents[0].prompt).toContain('Researched on the web — measured as');
    expect(seen.agents[0].prompt).not.toContain('No web research was done');
    expect((await getWorkshop(ann, w.id)).research?.outcomes[0].name).toBe('Researched on the web');
  });

  it('asks for the web only when it is exactly true', async () => {
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say, { web: 'yes' as unknown as boolean });
    expect(seen.research).toBe(0);
    expect(seen.cash).toEqual([{ web: false }]);
  });

  it('looks again at a KPI that claims no money even when the analysis gave a reason', async () => {
    outcomes = [{ ...KPI_ONLY[0], noMoney: 'the route to money runs through decisions that many other factors shape' }];
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    expect(seen.cash).toEqual([{ web: false }]);
  });

  it('leaves figures that rest on assumptions alone without the web, which is what would firm them up', async () => {
    outcomes = ASSUMED_MONEY;
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    expect(seen.cash).toEqual([]);
    const again = await workshop();
    await analyseWorkshop(ann, again.id, say, { web: true });
    expect(seen.cash).toEqual([{ web: true }]);
  });

  it('sizes a KPI whose movement has no mechanism behind it, even without the web', async () => {
    outcomes = [{ ...ASSUMED_MONEY[0], why: undefined, share: undefined, effect: undefined }];
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    expect(seen.cash).toEqual([{ web: false }]);
  });

  it('works the target out from why the KPI moves, and saves the diagnosis with it', async () => {
    outcomes = ASSUMED_MONEY;
    diagnosis = DIAGNOSIS;
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    const saved = await getWorkshop(ann, w.id);
    const o = (saved.case as Case).outcomes[0];
    // 61% on time: 39 points late, 70% of them waiting on an appendix, 80% of that wait removed: 61 + 39 × 0.56 = 82.8%.
    expect(o.target).toMatchObject({ value: 82.8, basis: 'assumption' });
    expect(o.why).toMatch(/missing appendix/);
    expect(saved.diagnosis?.problems).toHaveLength(1);
    expect(saved.diagnosis?.problems[0]).toMatchObject({ id: 'p1', kind: 'waiting', redesign: 'prevent', evidence: { class: 'statement' } });
    // A new analysis counts building and testing for their months only.
    expect((saved.case as Case).cost.builders.months?.value).toBe(2);
    expect((saved.case as Case).cost.earlyAdopters.months?.value).toBe(3);
    expect(seen.agents[0].prompt).toContain('save_diagnosis');
  });

  it('still saves everything else when the model writes no diagnosis', async () => {
    outcomes = ASSUMED_MONEY;
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    const saved = await getWorkshop(ann, w.id);
    expect(saved.analysedAt).toBeTruthy();
    expect(saved.diagnosis).toBeUndefined();
  });

  it('still uses research saved earlier for the same names, however old, without searching again', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.research = research(x, { createdAt: '2026-01-01T00:00:00.000Z', outcomes: [{ ...research(x).outcomes[0], name: 'Saved earlier' }] }); });
    await analyseWorkshop(ann, w.id, say);
    expect(seen.research).toBe(0);
    expect(seen.agents[0].prompt).toContain('Saved earlier — measured as');
    expect(seen.agents[0].prompt).not.toContain('No web research was done');
    expect((await getWorkshop(ann, w.id)).research?.outcomes[0].name).toBe('Saved earlier');
  });

  it('leaves out research that was done for other names', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.research = research(x, { basis: 'another-customer', outcomes: [{ ...research(x).outcomes[0], name: 'Somebody else' }] }); });
    await analyseWorkshop(ann, w.id, say);
    expect(seen.agents[0].prompt).not.toContain('Somebody else');
    expect(seen.agents[0].prompt).toContain('No web research was done');
  });
});

describe('analysing in stages: today first, then the new way', () => {
  const TODAY = {
    outcome: 'Every paper reaches the Board on time.',
    problems: [{ kind: 'waiting', title: 'Papers wait for missing appendices', steps: ['Chase the papers'], evidence: { class: 'statement', text: 'The notes say papers are chased by hand.' }, cause: 'Nobody checks the pack early.' }],
    practices: [{ practice: 'Issue the pack a week before the meeting.', today: 'Papers go out two days before.', why: 'Directors cannot prepare.', source: 'UK Corporate Governance Code', evidence: 'statement', steps: ['Issue the pack'] }],
  };
  const GOAL = {
    outcome: 'Every paper reaches the Board on time.', measures: [{ name: 'Papers issued a week ahead', today: 'about 60%', target: 'all' }],
    objective: 'Agree how Board papers are made today', agenda: [{ minutes: 20, item: 'Walk through today' }], signedOffAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z',
  };
  beforeEach(() => {
    seen.agents = []; seen.cash = []; grounding = undefined; outcomes = KPI_ONLY; diagnosis = undefined; steps = STEPS; verdicts = undefined; skills = SKILLS;
  });

  it('draws today alone, keeps where each step comes from only as the evidence bears it out, and tests the seller\'s ideas', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => {
      x.brief = { ...GOAL, expect: ['Papers are chased by hand', 'The Chair reads papers on paper'] };
      x.todayConfirmedAt = '2026-12-01T10:00:00.000Z';
    });
    steps = [
      { id: 'a', lane: 'team', kind: 'step', label: 'Chase the papers', source: 'Notes from the room', quote: 'chased by hand' },
      { id: 'b', lane: 'team', kind: 'step', label: 'Issue the pack', source: 'Notes from the room', quote: 'The pack always goes out on Friday' },
      { id: 'c', lane: 'team', kind: 'step', label: 'File the minutes', source: 'Minutes register.xlsx', quote: 'reach the Board late' },
    ];
    diagnosis = TODAY;
    verdicts = { verdicts: [{ idea: 'papers are chased by hand', verdict: 'yes', why: 'The notes say so.' }, { idea: 'The Chair reads papers on paper', verdict: 'no', why: 'Nothing shows it.', effect: 'Do not design for paper.' }] };
    await analyseWorkshop(ann, w.id, say, { scope: 'today' });
    expect(seen.agents[0].tools).toEqual(['save_summary', 'save_as_is', 'save_diagnosis', 'save_verdicts']);
    expect(seen.agents[0].prompt).toContain([
      '# What the customer wants to achieve (agreed with the customer)',
      'The outcome (the end state when this works): Every paper reaches the Board on time.',
      'How success is measured:', '- Papers issued a week ahead: today about 60%, target all',
      '## The working session', 'Objective: Agree how Board papers are made today',
    ].join('\n'));
    // The analysis aims at what moves the customer's measures, and says so when the evidence points elsewhere.
    expect(seen.agents[0].prompt).toContain('that move this outcome and its measures most.\nIf the evidence shows that another outcome or measure matters more, say so plainly');
    expect(seen.agents[0].prompt).toContain('# What the seller expects to find (ideas to test, never evidence)');
    expect(seen.agents[0].prompt).toContain('- The Chair reads papers on paper');
    expect(seen.agents[0].prompt).not.toContain('# Capability guide');
    const saved = await getWorkshop(ann, w.id);
    expect(saved.asIs!.nodes.map((n) => [n.label, n.source, n.quote])).toEqual([
      ['Chase the papers', 'Notes from the room', 'chased by hand'], ['Issue the pack', 'Notes from the room', undefined], ['File the minutes', undefined, undefined],
    ]);
    expect(saved.diagnosis!.problems[0]).toMatchObject({ id: 'p1', title: 'Papers wait for missing appendices', cause: 'Nobody checks the pack early.', change: '', outcomes: [] });
    expect(saved.diagnosis!.practices![0]).toMatchObject({ id: 'g1', practice: 'Issue the pack a week before the meeting.', change: '' });
    // Each verdict carries the seller's own words for the idea.
    expect(saved.verdicts).toEqual([
      { idea: 'Papers are chased by hand', verdict: 'yes', why: 'The notes say so.' },
      { idea: 'The Chair reads papers on paper', verdict: 'no', why: 'Nothing shows it.', effect: 'Do not design for paper.' },
    ]);
    expect(saved.todayAt).toBeTruthy();
    expect(saved.todayConfirmedAt).toBeUndefined();
    expect([saved.analysedAt, saved.analysisDepth, saved.toBe, saved.case]).toEqual([undefined, undefined, undefined, undefined]);
    expect(saved.suggestions).toEqual([]);
    expect(seen.cash).toEqual([]);
  });

  it('keeps a person\'s arrangement of today when it is drawn again, with the new sources', async () => {
    const w = await workshop();
    diagnosis = TODAY;
    await analyseWorkshop(ann, w.id, say, { scope: 'today' });
    await updateWorkshop(ann, w.id, (x) => { x.asIs = { ...x.asIs!, grid: true, nodes: x.asIs!.nodes.map((n, i) => ({ ...n, x: 400 * i, y: 200 })) }; });
    steps = [{ ...STEPS[0], source: 'Notes from the room', quote: 'chased by hand' }, STEPS[1]];
    await analyseWorkshop(ann, w.id, say, { scope: 'today' });
    expect((await getWorkshop(ann, w.id)).asIs!.nodes.map((n) => [n.x, n.y, n.quote])).toEqual([[0, 200, 'chased by hand'], [400, 200, undefined]]);
  });

  it('says the analysis is only partly done when an idea gets no verdict', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.brief = { ...GOAL, expect: ['Papers are chased by hand', 'The Chair reads papers on paper'] }; });
    verdicts = { verdicts: [{ idea: 'Papers are chased by hand', verdict: 'yes', why: 'The notes say so.' }] };
    diagnosis = TODAY;
    await expect(analyseWorkshop(ann, w.id, say, { scope: 'today' })).rejects.toThrow('Partly done: verdicts could not be produced. Run Analyse again.');
  });

  it('makes the new way only from today, keeping today\'s problems as they are and adding what changes for each', async () => {
    const w = await workshop();
    await expect(analyseWorkshop(ann, w.id, say, { scope: 'design' })).rejects.toThrow(TODAY_FIRST);
    diagnosis = TODAY;
    await analyseWorkshop(ann, w.id, say, { scope: 'today' });
    await updateWorkshop(ann, w.id, (x) => { x.todayConfirmedAt = '2026-12-02T10:00:00.000Z'; });
    const today = await getWorkshop(ann, w.id);
    diagnosis = {
      problems: [{ id: 'P1', redesign: 'prevent', change: 'Cowork finds missing appendices on day one.', outcomes: ['Papers issued on time'] }],
      practices: [{ id: 'g1', change: 'Cowork tracks each paper against the deadline.' }],
      human: ['The secretary decides what goes to the Board.'], controls: ['On-time rate reviewed monthly.'],
    };
    seen.agents = [];
    await analyseWorkshop(ann, w.id, say, { scope: 'design' });
    expect(seen.agents[0].tools).toEqual(['save_diagnosis', 'save_to_be', 'save_case', 'save_skills', 'save_tools']);
    expect(seen.agents[0].prompt).toContain('# Today\'s process (confirmed by the seller with the customer; authoritative)');
    expect(seen.agents[0].prompt).toContain('- p1 [waiting; statement]: Papers wait for missing appendices');
    expect(seen.agents[0].prompt).toContain('# Capability guide');
    const saved = await getWorkshop(ann, w.id);
    expect(saved.diagnosis!.problems).toEqual([{ ...today.diagnosis!.problems[0], redesign: 'prevent', change: 'Cowork finds missing appendices on day one.', outcomes: ['Papers issued on time'] }]);
    expect(saved.diagnosis!.practices![0].change).toBe('Cowork tracks each paper against the deadline.');
    expect(saved.diagnosis!.human).toEqual(['The secretary decides what goes to the Board.']);
    expect([saved.asIs, saved.summary, saved.todayAt, saved.todayConfirmedAt]).toEqual([today.asIs, today.summary, today.todayAt, '2026-12-02T10:00:00.000Z']);
    expect(saved.analysisDepth).toBe('full');
    expect(saved.toBe).toBeTruthy();
    expect(saved.suggestions.map((s) => s.name)).toEqual(['board-papers']);
    expect(designStale(saved)).toBe(false);
    expect(seen.cash).toEqual([{ web: false }]);
  });

  it('makes both in one run as before, with today as new as the new way', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.brief = { objective: '', agenda: [], expect: ['Papers are chased by hand'], updatedAt: '' }; });
    verdicts = { verdicts: [{ idea: 'Papers are chased by hand', verdict: 'partly', why: 'Some are, by the secretary.' }] };
    await analyseWorkshop(ann, w.id, say);
    expect(seen.agents[0].tools).toEqual(['save_summary', 'save_as_is', 'save_diagnosis', 'save_to_be', 'save_case', 'save_skills', 'save_tools', 'save_verdicts']);
    const saved = await getWorkshop(ann, w.id);
    expect(saved.todayAt).toBe(saved.analysedAt);
    expect(saved.verdicts).toEqual([{ idea: 'Papers are chased by hand', verdict: 'partly', why: 'Some are, by the secretary.' }]);
  });

  it('keeps why a skill takes its part of the work, the other parts it could take on and where it runs', async () => {
    skills = [{
      ...SKILLS[0], routing: 'CMR', why: 'It moves papers on time and is simple to build.',
      alternatives: [{ title: 'Check the pack', job: 'Check each paper before review.', why: 'Quicker to build, but the chasing stays.' }, { title: '', job: 'A choice with no title' }],
    }];
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    expect((await getWorkshop(ann, w.id)).suggestions[0]).toMatchObject({
      routing: 'cmr', why: 'It moves papers on time and is simple to build.',
      alternatives: [{ title: 'Check the pack', job: 'Check each paper before review.', why: 'Quicker to build, but the chasing stays.' }],
    });
  });
});

describe('qualifying the work before proposing skills', () => {
  const noPlan = {
    route: 'clarify', reason: 'The notes say papers are late but do not name the check that holds them up.',
    next: 'Ask the secretary to show one late paper and the rule it failed.',
  } as const;
  const todayOnly = { headline: 'The secretary chases late papers.', today_steps: ['Chase papers'], cowork_steps: [] };
  const runs = [['full', analyseWorkshop], ['quick', analyseQuick]] as const;
  beforeEach(() => {
    seen.agents = []; seen.asked = []; seen.cash = []; skills = []; qualification = noPlan; story = todayOnly;
  });
  afterEach(() => {
    skills = SKILLS; qualification = undefined; story = undefined; toBe = undefined; outcomes = KPI_ONLY; diagnosis = undefined; answer = undefined;
  });

  it('reconsiders a pilot-only refusal on a pre-workshop design without inventing customer sign-off', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => {
      x.engagement = { stage: 'pre_workshop', persona: 'Board secretary' };
      x.notes = 'Illustrative brief: each month compare the papers with the agenda, flag missing attachments and prepare a register for the Chair. Pilot owner, measure and review period to confirm.';
      x.brief = { outcome: 'Papers are ready for review.', objective: '', agenda: [], signedOffAt: w.createdAt, updatedAt: w.createdAt };
    });
    diagnosis = DIAGNOSIS;
    await analyseWorkshop(ann, w.id, say, { scope: 'today' });
    const today = await getWorkshop(ann, w.id);
    qualification = { route: 'clarify', reason: 'The customer has not agreed an owner, measure or review date.', next: 'Get agreement in Workshop 1.' };
    toBe = {}; outcomes = [];
    answer = async (call, asked) => {
      if (!asked.includes('save_skills')) return;
      await call('save_skills', { skills: SKILLS });
      await call('save_diagnosis', { ...DIAGNOSIS, problems: [{ ...DIAGNOSIS.problems[0], id: today.diagnosis!.problems[0].id }] });
      await call('save_to_be', drawing(['board-papers']));
      await call('save_case', { team: {}, work: {}, cost: { run: {}, buildRun: {}, builders: {}, earlyAdopters: {}, drivers: {} }, outcomes: KPI_ONLY });
    };
    await analyseWorkshop(ann, w.id, say, { scope: 'design' });
    const saved = await getWorkshop(ann, w.id);
    expect(seen.asked).toHaveLength(1);
    expect(seen.agents[1].prompt).not.toMatch(/Plan a skill only when all three|agreed with the customer|process above is settled/);
    expect(saved.qualification).toBeUndefined();
    expect(saved.suggestions.map((s) => s.name)).toEqual(['board-papers']);
    expect(saved.suggestions[0].conversion).toBeUndefined();
    expect(fullAnalysisParts(saved)).toMatchObject({ process_maps: true, outcome_case: true });
    expect(saved.asIs).toEqual(today.asIs);
    expect(saved.todayConfirmedAt).toBeUndefined();
    expect(saved.pilot).toBeUndefined();
  });

  it.each(runs)('keeps a genuine %s work gap after one pre-workshop check, without weakening later qualification', async (_depth, analyse) => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.engagement = { stage: 'pre_workshop' }; });
    await analyse(ann, w.id, say);
    expect(seen.asked).toHaveLength(1);
    expect((await getWorkshop(ann, w.id)).qualification).toEqual(noPlan);
    seen.asked = [];
    await updateWorkshop(ann, w.id, (x) => { x.engagement = { stage: 'post_workshop' }; });
    await analyse(ann, w.id, say);
    expect(seen.asked).toEqual([]);
    expect((await getWorkshop(ann, w.id)).qualification).toEqual(noPlan);
  });

  it('checks a late no-skill decision once, even when the first turn omitted the decision', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.engagement = { stage: 'pre_workshop' }; });
    qualification = undefined;
    const decision = { route: 'person', reason: 'Only the Chair can decide.', next: 'The Chair reviews the papers.' };
    answer = async (call) => { await call('save_skills', { skills: [], qualification: decision }); };
    await analyseWorkshop(ann, w.id, say);
    expect(seen.asked).toHaveLength(2);
    expect(seen.asked[0]).toContain('save_skills');
    expect((await getWorkshop(ann, w.id)).qualification).toEqual(decision);
  });

  it('does not treat a follow-up as a fresh demo or change a Chat recommendation', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.engagement = { stage: 'pre_workshop' }; });
    qualification = { route: 'chat', reason: 'Only a one-off rewrite.', next: 'Ask Chat to rewrite the introduction.' };
    await analyseWorkshop(ann, w.id, say);
    expect((await getWorkshop(ann, w.id)).qualification).toEqual(qualification);
    const { addEvidence } = await import('../evidence');
    await addEvidence(ann, w.id, 'review.md', Buffer.from('Workshop 1: the check is still unclear.'), '', { moment: 'workshop_1' });
    qualification = noPlan;
    await analyseWorkshop(ann, w.id, say);
    expect(seen.asked).toEqual([]);
    expect((await getWorkshop(ann, w.id)).qualification).toEqual(noPlan);
  });

  it.each(runs)('accepts an explicit %s no-skill result and clears it on a later plan', async (depth, analyse) => {
    const w = await workshop();
    await analyse(ann, w.id, say);
    const saved = await getWorkshop(ann, w.id);
    expect(saved).toMatchObject({ analysisDepth: depth, analysedAt: expect.any(String), qualification: noPlan, suggestions: [], toolNeeds: [] });
    expect([saved.case, saved.toBe, seen.cash, seen.asked]).toEqual([undefined, undefined, [], []]);
    if (depth === 'quick') expect(saved.storyline).toMatchObject({ today_steps: todayOnly.today_steps, cowork_steps: [] });
    expect(fullAnalysisParts(saved)).toMatchObject({ qualification: noPlan, next_step: noPlan.next });
    const view = workshopView(saved, undefined, undefined, ['analysis', 'suggestions'], []);
    expect(view).toMatchObject({ qualification: noPlan, analysis: { status: 'analysed', next_step: noPlan.next } });

    skills = SKILLS; qualification = undefined; story = { ...todayOnly, cowork_steps: ['Check the pack for review'] };
    await analyse(ann, w.id, say);
    const withPlan = await getWorkshop(ann, w.id);
    expect(withPlan.suggestions[0].name).toBe('board-papers');
    expect(withPlan.qualification).toBeUndefined();
  });

  it.each(runs)('still reports an accidentally empty %s response as incomplete', async (_depth, analyse) => {
    qualification = undefined;
    story = { ...todayOnly, cowork_steps: ['Check the pack for review'] };
    const w = await workshop();
    await expect(analyse(ann, w.id, say)).rejects.toThrow('Partly done: skills could not be produced.');
    expect(seen.asked[0]).toContain('save_skills');
    expect((await getWorkshop(ann, w.id)).qualification).toBeUndefined();
  });

  it.each(runs)('keeps the person’s own plan and imported package on a %s run with no new suggestions', async (_depth, analyse) => {
    const w = await workshop();
    const mine = await planSkill(ann, w.id, 'Check the appendices every Monday');
    const imported = {
      id: 'k_1', name: mine.name, title: mine.title, target: 'autopilot', suggestionId: mine.id,
      version: 2, updatedAt: '2026-10-01', imported: '2026-10-01',
    } as const;
    await updateWorkshop(ann, w.id, (x) => { x.skills = [imported]; });
    await analyse(ann, w.id, say);
    const saved = await getWorkshop(ann, w.id);
    expect(saved.suggestions).toEqual([mine]);
    expect(saved.skills).toEqual([imported]);
    expect(saved.qualification).toBeUndefined();
    expect(suggestionsOf(saved).skills[0]).toMatchObject({
      routing: 'cowork', target: 'autopilot', imported: true, skill_id: imported.id, next_step: expect.stringContaining('imported'),
    });
  });

  it('accepts a design that can only recommend Copilot Studio, with no invented case or workflow', async () => {
    const w = await workshop();
    await updateWorkshop(ann, w.id, (x) => { x.notes = 'Customers ask for service in the portal. Escalate to an adviser.'; });
    qualification = {
      route: 'copilot-studio', reason: 'The notes require a customer channel with escalation to an adviser.',
      next: 'Map the portal conversation and hand-off in Copilot Studio with the service owner.',
    };
    outcomes = []; toBe = {};
    await analyseWorkshop(ann, w.id, say);
    expect(seen.asked).toEqual([]);
    expect((await getWorkshop(ann, w.id)).qualification).toEqual(qualification);
    expect(seen.cash).toEqual([]);
  });

  it('does not replace a full plan on a quick look or lose imported work when a later design recommends a person', async () => {
    const w = await workshop();
    skills = SKILLS; qualification = undefined; toBe = drawing(['board-papers']);
    await analyseWorkshop(ann, w.id, say);
    const before = await getWorkshop(ann, w.id);
    const plan = before.suggestions[0];
    await updateWorkshop(ann, w.id, (x) => {
      x.notes = 'The Chair alone decides which papers are ready. No preparation is needed.';
      x.skills = [{ id: 'k_1', name: plan.name, title: plan.title, target: 'cowork', suggestionId: plan.id, version: 1, updatedAt: '2026-10-01', imported: '2026-10-01' }];
    });
    skills = [];
    qualification = { route: 'person', reason: 'The notes leave this decision to the Chair.', next: 'The Chair confirms the papers.' };
    await analyseQuick(ann, w.id, say);
    const quick = await getWorkshop(ann, w.id);
    expect(quick.suggestions).toEqual(before.suggestions);
    expect(quick.qualification).toBeUndefined();
    await analyseWorkshop(ann, w.id, say, { scope: 'design' });
    const saved = await getWorkshop(ann, w.id);
    expect(saved).toMatchObject({ qualification, suggestions: [], skills: quick.skills, case: before.case });
    expect(workshopView(saved, undefined, undefined, ['analysis', 'suggestions'], [])).toMatchObject({
      analysis: { qualification, to_be_steps: [] }, suggestions: { unplanned_skills: [{ skill_id: 'k_1', imported: true, target: 'cowork' }] },
    });
  });
});

describe('the skills and the new way kept in step', () => {
  const plan = (...names: string[]) => names.map((name) => ({ name, title: `The ${name.replace(/-/g, ' ')}`, job: `Does the ${name.replace(/-/g, ' ')}.` }));
  const skillsOn = (w: Workshop) => [...new Set(w.toBe!.nodes.flatMap((n) => (n.skill ? [n.skill] : [])))];
  beforeEach(() => {
    seen.agents = []; seen.cash = []; seen.asked = []; grounding = undefined; outcomes = KPI_ONLY; diagnosis = DIAGNOSIS; steps = STEPS; verdicts = undefined;
  });
  afterEach(() => { skills = SKILLS; toBe = undefined; answer = undefined; diagnosis = undefined; });

  it.each(['app', 'cmr', 'autopilot', 'cowork'])('keeps canvas links but infers Cowork fit only for a Cowork job (%s)', async (routing) => {
    const w = await workshop();
    skills = [{ ...SKILLS[0], routing, canvas: 1 }];
    await analyseWorkshop(ann, w.id, say);
    const saved = await getWorkshop(ann, w.id);
    saved.canvases = [{ title: 'Board papers', persona_role: 'Secretary' }];
    const [fit] = taskFit(saved);
    expect(fit.suggestion_ids).toEqual([saved.suggestions[0].id]);
    expect(fit.tests.suits_cowork).toBe(routing === 'cowork' ? 'likely' : 'unknown');
    saved.canvases[0].tests = { suits_cowork: 'not_met' };
    expect(taskFit(saved)[0].tests.suits_cowork).toBe('not_met');
  });

  it('asks the model to draw or remove the skills the new way leaves out, and ends with only those it draws', async () => {
    skills = plan('chase-late-papers', 'check-appendices', 'draft-cover-sheets', 'issue-the-pack');
    toBe = drawing(['chase-late-papers', 'issue-the-pack']);
    const notes: string[] = [];
    const w = await workshop();
    await analyseWorkshop(ann, w.id, (note) => notes.push(note));
    expect(seen.asked[0]).toContain('save_skills proposes 4 skills besides those the person defined: keep at most 2');
    expect(seen.asked[0]).toContain('Saved but not drawn on the map: check-appendices, draft-cover-sheets. Draw each');
    const saved = await getWorkshop(ann, w.id);
    expect(saved.suggestions.map((s) => s.name)).toEqual(['chase-late-papers', 'issue-the-pack']);
    expect(skillsOn(saved)).toEqual(['chase-late-papers', 'issue-the-pack']);
    expect(notes).toContain('Left out check-appendices, draft-cover-sheets: not drawn on the With agent map');
  });

  it('asks for a skill the new way draws but the plan does not save, and keeps it once saved', async () => {
    skills = plan('chase-late-papers');
    toBe = drawing(['chase-late-papers', 'check-appendices']);
    answer = async (call, asked) => {
      if (asked.includes('Drawn on the map but not saved: check-appendices.')) await call('save_skills', { skills: plan('chase-late-papers', 'check-appendices') });
    };
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    expect(seen.asked).toEqual([expect.stringContaining('- Drawn on the map but not saved: check-appendices. Save each in save_skills under that name, or take its steps off the map.')]);
    const saved = await getWorkshop(ann, w.id);
    expect(saved.suggestions.map((s) => s.name)).toEqual(['chase-late-papers', 'check-appendices']);
    expect(skillsOn(saved)).toEqual(['chase-late-papers', 'check-appendices']);
  });

  it('keeps the skills the person described, holds the others to two, and takes what it leaves out off the new way', async () => {
    const w = await workshop();
    const theirs = await planSkill(ann, w.id, 'Check every board paper has its appendices');
    skills = plan('chase-late-papers', 'draft-cover-sheets', 'issue-the-pack');
    toBe = drawing(['chase-late-papers', 'draft-cover-sheets', 'issue-the-pack', 'brief-the-chair']);
    const notes: string[] = [];
    await analyseWorkshop(ann, w.id, (note) => notes.push(note));
    const saved = await getWorkshop(ann, w.id);
    expect(saved.suggestions.map((s) => s.name)).toEqual([theirs.name, 'chase-late-papers', 'draft-cover-sheets']);
    // Left out of this analysis, the person's own skill stays, marked as not fitted.
    expect(saved.suggestions[0]).toMatchObject({ id: theirs.id, origin: 'person' });
    expect(saved.suggestions[0]!.fittedAt).toBeUndefined();
    expect(skillsOn(saved)).toEqual(['chase-late-papers', 'draft-cover-sheets']);
    expect(saved.toBe!.lanes.map((l) => l.label)).not.toContain('issue-the-pack');
    expect(notes).toEqual(expect.arrayContaining([
      'Left out issue-the-pack: the plan keeps at most 2 skills besides the ones described',
      'Took issue-the-pack, brief-the-chair off the With agent map: not in the plan',
    ]));
  });

  it('reads a skill drawn under a name that slipped as the one saved', async () => {
    skills = plan('chase-late-papers');
    toBe = drawing(['Chase Late Paper']);
    const w = await workshop();
    await analyseWorkshop(ann, w.id, say);
    const saved = await getWorkshop(ann, w.id);
    expect(saved.suggestions.map((s) => s.name)).toEqual(['chase-late-papers']);
    expect(skillsOn(saved)).toEqual(['chase-late-papers']);
  });

  it('says the skills could not be made when nothing it saved is on the new way', async () => {
    skills = plan('chase-late-papers');
    toBe = drawing(['brief-the-chair', 'issue-the-pack']);
    const w = await workshop();
    await expect(analyseWorkshop(ann, w.id, say)).rejects.toThrow('Partly done: skills could not be produced. Run Analyse again.');
    const saved = await getWorkshop(ann, w.id);
    expect(saved.suggestions).toEqual([]);
    expect(skillsOn(saved)).toEqual([]);
  });
});
