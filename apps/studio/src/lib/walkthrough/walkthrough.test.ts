/** Tests for lib/walkthrough: the scenes put together without a model, what a model's scenes keep, names hidden, the basis, and the run. */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCustomer, createProcess, createWorkshop, getWorkshop, keys, updateWorkshop } from '../data';
import { tFor } from '../i18n/catalogs';
import { partitionOf, type User } from '../identity/session';
import type { DemoKit, Workshop } from '../model';
import { putJson } from '../store';
import { walkthroughBasis, walkthroughFresh } from './basis';
import { hideScenes } from './hide';
import { readExampleRun } from './run';
import { factsFor, fallbackScenes, LIMIT, mainSteps, MAX_SCENES, tidyScenes, WalkthroughArgs } from './scenes';
import { writeWalkthrough } from './write';

// Real storage in a folder of its own; demo mode means no model, no GitHub and no network.
process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-walkthrough-'));
process.env.STUDIO_ANALYTICS = 'off';
process.env.STUDIO_DEMO = '1';
delete process.env.STUDIO_STORAGE_ACCOUNT;
for (const marker of ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST']) delete process.env[marker];

const AT = '2026-12-01T09:00:00.000Z';
const t = tFor('en-GB');
const fixtures = path.resolve(import.meta.dirname, '../../../../../fixtures/adventure-works');
const fixture = JSON.parse(readFileSync(path.join(fixtures, 'recovery.json'), 'utf8'));

/** The sample's click-and-collect work (fictional data throughout), with its goal agreed, as the Demo tab sees it. */
function sample(): Workshop {
  return {
    id: 'w_walkthrough1', customerId: 'c', processId: 'p', name: fixture.name, createdAt: AT, updatedAt: AT,
    context: { customer: 'Adventure Works', process: 'Click-and-collect order promise recovery' },
    notes: '', evidence: [], analysedAt: AT, summary: fixture.summary, asIs: fixture.asIs, toBe: fixture.toBe, case: fixture.case,
    diagnosis: fixture.diagnosis, questions: fixture.questions, suggestions: fixture.suggestions, toolNeeds: fixture.toolNeeds, servers: [],
    skills: (fixture.skills as { name: string; title: string; summary: string }[]).map((k, i) => ({ id: `k_${i + 1}`, name: k.name, title: k.title, summary: k.summary, target: 'cowork', version: 1, updatedAt: AT })),
    demoKit: { ...(fixture.demoKit as DemoKit), media: undefined },
    brief: {
      outcome: 'Every at-risk click-and-collect order is ready by its promised slot, and no customer has to chase us.',
      measures: [{ name: 'At-risk orders recovered on time', today: '61%', target: '85%', by: 'June 2027' }, { name: 'Adviser minutes per at-risk order', today: '22 min', target: 'under 6 min' }],
      objective: '', agenda: [], expect: ['Advisers phone stores to find stock'], updatedAt: AT,
    },
  } as Workshop;
}

/** An example run in the shape of round 5's PACK MODEL: a reply that ends in an email, with how it was done and what to check. */
const MESSAGE_RUN = {
  schema: 'cowork-pack/1',
  meta: { persona: 'Customer Hub adviser', decider: 'Duty Trading Manager', work: 'Recover a routine at-risk order', steps: ['Read the order and the stock', 'Find a plan within the limit', 'Draft the customer update'] },
  headline: 'Two orders can be recovered with a local transfer; one needs approval [S1] [S2].',
  sources: [{ id: 'S1', title: 'Morning orders' }, { id: 'S2', title: 'Store replies' }],
  page: {
    manager_note: 'Cowork prepared the recoveries.',
    how: [
      { step: 'Read the order and the stock', read: ['S1', 'S2'], found: 'Three orders are at risk [S1].', did: 'Matched each order to free stock, so no bike is promised twice.' },
      { step: 'Find a plan within the limit', read: ['S2'], did: 'Costed each transfer against the £35 limit.', left: 'The adviser confirms each plan.' },
      { step: 'Draft the customer update', read: ['S1'], did: 'Drafted one update for each customer from the approved templates.' },
    ],
    check: ['The third order’s cost', 'The store’s stock count'],
  },
  outputs: {
    make: ['message', 'answer'],
    message: { channel: 'email', to: 'Duty Trading Manager', subject: 'Approval needed for order SIM-AW-20103', body: ['The third order costs £48, above the £35 limit [S2].'] },
    answer: { title: 'What needs you', text: ['Two plans are ready to confirm; the third needs approval [S2].'] },
  },
};

describe('the walkthrough put together without a model', () => {
  it('explains the real run of the sample in at most twelve scenes, in order: the ask as typed, the files with the planted issue, the steps and the outputs', () => {
    const w = sample();
    const kit = w.demoKit!;
    // The flaw is caught at the first step, so the second main step is the first one that runs another skill.
    expect(mainSteps(kit)).toEqual([1, 3]);
    const f = factsFor(w, new Map(), 'en-GB', t)!;
    const scenes = fallbackScenes(f, t);
    // The third step uses the files the first one showed already, so it has no scene of its own for them.
    expect(scenes.map((s) => `${s.kind}${s.step ?? ''}`)).toEqual(['person', 'goal', 'ask1', 'reads1', 'does1', 'gets1', 'ask3', 'does3', 'gets3', 'matters', 'next']);
    for (const s of scenes) {
      expect(s.title.length, s.kind).toBeGreaterThan(0);
      expect(s.say.length, s.kind).toBeGreaterThan(0);
      expect(s.say.length, s.kind).toBeLessThanOrEqual(LIMIT.say);
      expect(s.title.length, s.kind).toBeLessThanOrEqual(LIMIT.title);
      expect(s.items.length, s.kind).toBeLessThanOrEqual(6);
    }
    const [person, goal, ask, reads, does, gets] = scenes;
    // Today: the problems that hurt most, firm evidence first (the organisation's words count), each with how firm it is.
    expect(person.title).toBe('Customer Hub adviser at Adventure Works');
    expect(person.items.map((i) => i.kind)).toEqual(['problem', 'problem', 'problem']);
    expect(person.items.map((i) => i.tag)).toEqual(['The team’s words', 'The team’s words', 'Seen in the evidence']);
    // Success in the team's words, with the goal's own measures.
    expect(goal.lead).toBe(w.brief!.outcome);
    expect(goal.items.map((i) => [i.title, i.text])).toEqual([['At-risk orders recovered on time', 'Today: 61% · Target: 85% · By June 2027'], ['Adviser minutes per at-risk order', 'Today: 22 min · Target: under 6 min']]);
    // The ask exactly as the presenter types it, with its files and the skill it starts.
    expect(ask.prompt).toBe(kit.steps[0].prompt);
    expect(ask.items.filter((i) => i.file).map((i) => i.file)).toEqual(kit.steps[0].documents);
    expect(ask.items[0]).toMatchObject({ kind: 'skill', title: 'Recover routine at-risk orders', tag: 'recover-routine-orders' });
    // Every file the step reads, by its real name, what it stands for, and the planted issue on its own file.
    expect(reads.items.map((i) => i.file)).toEqual(kit.steps[0].documents);
    expect(reads.items.find((i) => i.file === 'morning-orders.csv')?.tag).toBe('Stands for: At-risk collection queue and recovery case');
    expect(reads.items.filter((i) => i.note).map((i) => [i.file, i.note])).toEqual([['morning-handover.eml', kit.flaw!.what]]);
    expect(reads.say).not.toContain('morning-handover.eml');
    // The first result leads with the completed job. The optional check stays on its source file.
    expect(does.items.map((i) => i.title)).toEqual((kit.film as { steps: string[] }).steps);
    expect(gets.items.map((i) => i.kind)).toEqual(['workbook', 'document', 'document']);
    expect(gets.lead).toBe(kit.steps[0].shows);
    // The other skill's step follows its plan: the person's steps are kept and marked as theirs.
    expect(scenes[7].items.length).toBe(6);
    expect(scenes[7].items.filter((i) => i.note).length).toBeGreaterThan(0);
    // Why it matters: the headline measure from today to the target, the value modelled, and what stays with people.
    expect(scenes[9].items.map((i) => i.kind)).toEqual(['measure', 'value', 'people']);
    expect(scenes[9].items[0].tag).toBe('61% → 85%');
    // What next: a question the evidence left open, and a pilot, since the skills are made.
    expect(scenes[10].items[0].text).toBe(fixture.diagnosis.problems.find((p: { question?: string }) => p.question).question);
    expect(scenes[10].items[1].title).toBe('Next step: a pilot');
  });

  it('never has more than twelve scenes, and has eight for a demo of one step', () => {
    const w = sample();
    const kit = w.demoKit!;
    // Two main steps, each with a file of its own: the most scenes a walkthrough has.
    const [a, b, c, d] = kit.steps[0].documents;
    const own: DemoKit = { ...kit, steps: [{ ...kit.steps[0], documents: [a, b, c] }, { ...kit.steps[1], documents: [d, a] }, ...kit.steps.slice(2)], flaw: { ...kit.flaw!, step: 2 } };
    const twelve = fallbackScenes(factsFor({ ...w, demoKit: own }, new Map(), 'en-GB', t)!, t);
    expect(twelve.map((s) => `${s.kind}${s.step ?? ''}`)).toEqual(['person', 'goal', 'ask1', 'reads1', 'does1', 'gets1', 'ask2', 'reads2', 'does2', 'gets2', 'matters', 'next']);
    expect(twelve.length).toBe(MAX_SCENES);
    const one: DemoKit = { ...kit, steps: [kit.steps[0]], flaw: { ...kit.flaw!, step: 1 } };
    expect(fallbackScenes(factsFor({ ...w, demoKit: one }, new Map(), 'en-GB', t)!, t).length).toBe(8);
  });

  it('follows the forged skill\'s example run when it has one: how each step was done and why, the outputs it made and the result card', () => {
    const run = readExampleRun(JSON.stringify(MESSAGE_RUN))!;
    expect(run.how[0]).toEqual({ step: 'Read the order and the stock', read: ['Morning orders', 'Store replies'], found: 'Three orders are at risk.', did: 'Matched each order to free stock, so no bike is promised twice.' });
    const f = factsFor(sample(), new Map([['recover-routine-orders', run]]), 'en-GB', t)!;
    const scenes = fallbackScenes(f, t);
    const does = scenes.find((s) => s.kind === 'does' && s.step === 1)!;
    expect(does.lead).toBe('How the skill did it in its example run, and why it took each step.');
    expect(does.items.map((i) => [i.title, i.tag, i.note])).toEqual([
      ['Read the order and the stock', 'Morning orders, Store replies', undefined],
      ['Find a plan within the limit', 'Store replies', 'The adviser confirms each plan.'],
      ['Draft the customer update', 'Morning orders', undefined],
    ]);
    const gets = scenes.find((s) => s.kind === 'gets' && s.step === 1)!;
    // A message and an answer, not a workbook: the outputs the run made, the page that explains it, and the result card.
    expect(gets.items.map((i) => i.kind)).toEqual(['message', 'answer', 'page', 'card']);
    expect(gets.items[0]).toMatchObject({ title: 'A draft email to Duty Trading Manager', text: 'Approval needed for order SIM-AW-20103' });
    expect(gets.items[3]).toMatchObject({ text: 'Two plans are ready to confirm; the third needs approval.', note: 'Check first: The third order’s cost.' });
  });

  it('reads a pack model from before the outputs were chosen as what the kit built for it: a workbook and a Word document', () => {
    const run = readExampleRun(readFileSync(path.resolve(fixtures, '../../config/authoring/kit/example-pack-model.json'), 'utf8'))!;
    expect(run.make).toEqual(['workbook', 'document']);
    expect(run.steps.length).toBeGreaterThanOrEqual(2);
    expect(run.headline).not.toMatch(/\[S\d/);
    expect(readExampleRun('not json')).toBeUndefined();
    expect(readExampleRun({ outputs: {} })).toBeUndefined();
  });

  it('hides the organisation\'s name in every word the screen and the talk track show when names are hidden', () => {
    const scenes = fallbackScenes(factsFor(sample(), new Map(), 'en-GB', t)!, t);
    expect(JSON.stringify(scenes)).toMatch(/Adventure Works/);
    const hidden = hideScenes(scenes, 'Adventure Works', 'Organisation');
    expect(JSON.stringify(hidden)).not.toMatch(/adventure works/i);
    expect(hidden[0].title).toBe('Customer Hub adviser at Organisation');
    expect(hidden.map((s) => s.kind)).toEqual(scenes.map((s) => s.kind));
    expect(hideScenes(scenes, '', 'Organisation')).toBe(scenes);
  });
});

describe('the walkthrough a model writes', () => {
  it('keeps the model\'s words, but the prompt as designed, the step\'s own files and the planted issue; a scene it leaves out is put together', () => {
    const w = sample();
    const kit = w.demoKit!;
    const f = factsFor(w, new Map(), 'en-GB', t)!;
    const parsed = WalkthroughArgs.parse({
      scenes: [
        { kind: 'PERSON', title: 'An adviser who spends the morning on the phone', say: 'This is Erin’s team.', items: { title: 'Fourteen of twenty-two minutes go on calls', kind: 'problem' } },
        { kind: 'goal', title: 'Every promise kept', say: 'Success is simple.' },
        { kind: 'ask', step: '1', title: 'One request starts the morning run', say: 'I ask in plain words.', items: [{ title: 'Recover routine orders', kind: 'skill' }, { title: 'made-up.xlsx', file: 'made-up.xlsx' }] },
        { kind: 'reads', step: 1, title: 'Four files, one with a planted issue', say: 'Watch the handover.', items: [{ title: 'The morning orders', file: 'MORNING-ORDERS.CSV', text: 'Three orders and their promises.' }, { title: 'Invented', file: 'invented.docx' }] },
        { kind: 'unknown', title: 'Dropped', say: 'Dropped.' },
      ],
    });
    const { scenes, missing } = tidyScenes(parsed.scenes, f, t);
    expect(missing).toEqual(['does (step 1)', 'gets (step 1)', 'ask (step 3)', 'does (step 3)', 'gets (step 3)', 'matters', 'next']);
    expect(scenes.length).toBe(11);
    expect(scenes[0]).toMatchObject({ kind: 'person', title: 'An adviser who spends the morning on the phone', items: [{ title: 'Fourteen of twenty-two minutes go on calls', kind: 'problem' }] });
    // The goal scene had no items: the measures are put in.
    expect(scenes[1].items.map((i) => i.title)).toEqual(['At-risk orders recovered on time', 'Adviser minutes per at-risk order']);
    expect(scenes[2].prompt).toBe(kit.steps[0].prompt);
    expect(scenes[2].items.map((i) => i.file ?? i.title)).toEqual(['Recover routine orders', ...kit.steps[0].documents]);
    expect(scenes[3].items.map((i) => i.file)).toEqual(kit.steps[0].documents);
    expect(scenes[3].items.find((i) => i.file === 'morning-orders.csv')).toMatchObject({ title: 'The morning orders', text: 'Three orders and their promises.' });
    expect(scenes[3].items.find((i) => i.file === 'morning-handover.eml')?.note).toBe(kit.flaw!.what);
    expect(scenes[4]).toEqual(fallbackScenes(f, t)[4]);
  });
});

describe('whether the walkthrough is out of date', () => {
  it('changes when the design, a skill, the goal, the verdicts or the language change, and not when the film is styled', () => {
    const w = sample();
    const basis = walkthroughBasis(w, 'en-GB');
    expect(walkthroughBasis(sample(), 'en-GB')).toBe(basis);
    const changed = [
      walkthroughBasis({ ...w, demoKit: { ...w.demoKit!, version: w.demoKit!.version + 1 } }, 'en-GB'),
      walkthroughBasis({ ...w, skills: w.skills.map((k, i) => (i ? k : { ...k, version: 2 })) }, 'en-GB'),
      walkthroughBasis({ ...w, brief: { ...w.brief!, outcome: 'Another outcome.' } }, 'en-GB'),
      walkthroughBasis({ ...w, brief: { ...w.brief!, measures: [{ name: 'Orders cancelled', target: 'under 7%' }] } }, 'en-GB'),
      walkthroughBasis({ ...w, verdicts: [{ idea: 'Advisers phone stores to find stock', verdict: 'yes', why: 'The notes say so.' }] }, 'en-GB'),
      walkthroughBasis({ ...w, analysedAt: '2026-12-02T09:00:00.000Z' }, 'en-GB'),
      walkthroughBasis(w, 'he-IL'),
    ];
    expect(new Set([basis, ...changed]).size).toBe(changed.length + 1);
    expect(walkthroughBasis({ ...w, demoKit: { ...w.demoKit!, theme: 'story' } }, 'en-GB')).toBe(basis);
    expect(walkthroughFresh(w, 'en-GB')).toBe(false);
    expect(walkthroughFresh({ ...w, walkthrough: { scenes: [], locale: 'en-GB', basis, createdAt: AT } }, 'en-GB')).toBe(true);
    expect(walkthroughFresh({ ...w, walkthrough: { scenes: [], locale: 'en-GB', basis, createdAt: AT } }, 'he-IL')).toBe(false);
  });
});

describe('writing the walkthrough without a model', () => {
  it('saves the scenes, made from the skill\'s example run, with what they were made from and no model named', async () => {
    const user: User = { ownerKey: 'tenant:wren', partition: partitionOf('tenant:wren'), name: 'Wren', email: 'wren@contoso.com', local: false };
    const c = await createCustomer(user, 'Adventure Works');
    const p = await createProcess(user, c.id, 'Click-and-collect order promise recovery');
    const made = await createWorkshop(user, p.id, 'Recovery');
    await expect(writeWalkthrough(user, made.id, () => undefined)).rejects.toThrow('Design the demo first.');
    const { id: _id, customerId: _c, processId: _p, context: _x, ...rest } = sample();
    await updateWorkshop(user, made.id, (x) => { Object.assign(x, rest); });
    await putJson(keys.skillVersion(user, made.id, 'k_1', 1), { files: [{ path: 'SKILL.md', body: '# Recover routine at-risk orders' }, { path: 'examples/pack-model.json', body: JSON.stringify(MESSAGE_RUN) }], createdAt: AT, note: 'Test' });
    const notes: string[] = [];
    const saved = await writeWalkthrough(user, made.id, (n) => notes.push(n));
    const w = await getWorkshop(user, made.id);
    expect(w.walkthrough).toEqual(saved);
    expect(saved.model).toBeUndefined();
    expect(saved.locale).toBe('en-GB');
    expect(walkthroughFresh(w, 'en-GB')).toBe(true);
    expect(notes).toEqual(expect.arrayContaining(['Writing the walkthrough', 'save walkthrough']));
    expect(saved.scenes.length).toBe(11);
    expect(saved.scenes.find((s) => s.kind === 'does' && s.step === 1)?.items.map((i) => i.title)).toEqual(MESSAGE_RUN.page.how.map((h) => h.step));
    expect(saved.scenes.find((s) => s.kind === 'gets' && s.step === 1)?.items.map((i) => i.kind)).toEqual(['message', 'answer', 'page', 'card']);
  });
});
