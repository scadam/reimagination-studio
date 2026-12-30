import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-planned-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
process.env.STUDIO_ANALYTICS = 'off';

import { createCustomer, createProcess, createWorkshop, getWorkshop, keys, updateWorkshop } from './data';
import { addEvidence, removeEvidence } from './evidence';
import { partitionOf, type User } from './identity/session';
import { attachedFiles, forgedBySuggestion, mergeSuggestions } from './links';
import type { Diagram, SkillRef, SkillSuggestion, Workshop } from './model';
import { adoptLooseSkills, planAlternative, planSkill, plannedSkill, removePlanned, renamePlanned, routeTo, setRouting, withoutSkill, workingName, workingTitle } from './planned';
import { putJson } from './store';

const suggestion = (id: string, name: string, title: string, extra: Partial<SkillSuggestion> = {}): SkillSuggestion =>
  ({ id, name, title, job: `${title}.`, routing: 'cowork', triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [], ...extra });
const skill = (id: string, name: string, title: string, suggestionId?: string): SkillRef =>
  ({ id, name, title, target: 'cowork', version: 1, updatedAt: '2026-10-01T00:00:00Z', ...(suggestionId ? { suggestionId } : {}) });

/** To-be: user asks → review skill → its Work IQ search → draft skill → user approves. */
const toBe = (): Diagram => ({
  lanes: [
    { id: 'l1', label: 'User', kind: 'user' }, { id: 'l2', label: 'Control centre', kind: 'skill' },
    { id: 'l3', label: 'Work IQ', kind: 'workiq' }, { id: 'l4', label: 'Draft paper', kind: 'skill' },
  ],
  nodes: [
    { id: 'n1', lane: 'l1', kind: 'user', label: 'Asks for the pack' },
    { id: 'n2', lane: 'l2', kind: 'skill', label: 'Build the control centre', skill: 'control-centre' },
    { id: 'n3', lane: 'l3', kind: 'workiq', label: 'Search the papers', skill: 'control-centre', tool: 'SearchM365' },
    { id: 'n4', lane: 'l4', kind: 'skill', label: 'Draft the paper', skill: 'draft-paper' },
    { id: 'n5', lane: 'l1', kind: 'user', label: 'Approves' },
  ],
  edges: [{ id: 'e1', from: 'n1', to: 'n2' }, { id: 'e2', from: 'n2', to: 'n3' }, { id: 'e3', from: 'n3', to: 'n4' }, { id: 'e4', from: 'n4', to: 'n5' }],
});

describe('a skill the person describes', () => {
  it('gets a working title and name from their words', () => {
    expect(workingTitle('A skill that builds an interactive control centre for the monthly close. It shows variances.')).toBe('Builds an interactive control centre for the monthly close');
    expect(workingTitle('I want a skill to draft the variance commentary')).toBe('Draft the variance commentary');
    expect(workingTitle('月次決算のコントロールセンターを作る。差異を表示する')).toBe('月次決算のコントロールセンターを作る');
    const long = workingTitle('Reconcile every intercompany balance across all forty-two entities before the close and flag the differences');
    // A long title keeps its leading phrase, never an ending cut off with an ellipsis.
    expect(long).toBe('Reconcile every intercompany balance');
    expect(workingName('Draft the variance commentary', new Set())).toBe('draft-variance-commentary');
    expect(workingName('Draft the variance commentary', new Set(['draft-variance-commentary']))).toBe('draft-variance-commentary-2');
    expect(workingName('Préparer la synthèse', new Set())).toBe('preparer-la-synthese');
    expect(workingName('差異を表示する', new Set())).toBe('planned-skill');
  });

  it('is planned as the person’s own skill, never confused with evidence', () => {
    const s = plannedSkill('  A skill that builds the close control centre.  ', { suggestions: [], skills: [] });
    expect(s).toMatchObject({ origin: 'person', brief: 'A skill that builds the close control centre.', job: 'A skill that builds the close control centre.', routing: 'cowork', title: 'Builds the close control centre', name: 'builds-close-control-centre' });
    expect(s.fittedAt).toBeUndefined();
  });

  it('takes the name its forge gives it, everywhere the plan shows it', () => {
    const w = {
      suggestions: [suggestion('s1', 'control-centre', 'Control centre', { origin: 'person' }), suggestion('s2', 'draft-paper', 'Draft paper')],
      toBe: toBe(),
      servers: [{ id: 'm1', kind: 'demo', name: 'Board portal', url: '', toolNames: [], createdAt: '', views: [{ title: 'Pack', purpose: 'present', tool: 'show_pack', skill: 'control-centre' }] }],
    } as unknown as Workshop;
    renamePlanned(w, 's1', 'close-control-centre', 'Close control centre');
    expect(w.suggestions[0]).toMatchObject({ name: 'close-control-centre', title: 'Close control centre' });
    expect(w.toBe!.nodes.filter((n) => n.skill === 'close-control-centre').map((n) => n.id)).toEqual(['n2', 'n3']);
    expect(w.toBe!.lanes.find((l) => l.id === 'l2')?.label).toBe('Close control centre');
    expect(w.servers[0].views?.[0].skill).toBe('close-control-centre');
    // A name another skill already has is not taken; the analysis's own skills are never renamed.
    renamePlanned(w, 's1', 'draft-paper', 'Close control centre');
    expect(w.suggestions[0].name).toBe('close-control-centre');
    renamePlanned(w, 's2', 'something-else', 'Something else');
    expect(w.suggestions[1].name).toBe('draft-paper');
  });

  it('leaves the to-be process joined up when it is removed', () => {
    const d = withoutSkill(toBe(), { name: 'control-centre', title: 'Control centre' });
    expect(d.nodes.map((n) => n.id)).toEqual(['n1', 'n4', 'n5']);
    expect(d.lanes.map((l) => l.label)).toEqual(['User', 'Draft paper']);
    expect(d.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(['n1>n4', 'n4>n5']);
    expect(withoutSkill(toBe(), { name: 'nothing', title: 'Nothing' })).toEqual(toBe());
  });

  it('is kept by analysis: same id, name, title and words, with the analysis’s detail', () => {
    const at = '2026-10-08T15:00:00.000Z';
    const previous = [
      suggestion('s_mine', 'close-control-centre', 'Close control centre', { origin: 'person', brief: 'An HTML control centre for the close.' }),
      suggestion('s_unfitted', 'variance-explainer', 'Variance explainer', { origin: 'person', brief: 'Explain variances.' }),
      suggestion('s_old', 'draft-paper', 'Draft paper'),
    ];
    const next = [
      suggestion('s_n1', 'draft-paper', 'Draft paper', { job: 'Drafts the paper.' }),
      suggestion('s_n2', 'close-control-centre', 'Month-end control centre', { job: 'Builds the close control centre from the ledger.', routing: 'licence', steps: [{ text: 'Read the ledger', uses: 'mcp', tool: 'get_ledger' }], tools: ['get_ledger'] }),
      suggestion('s_n3', 'route-approvals', 'Route approvals'),
    ];
    const merged = mergeSuggestions(next, previous, at);
    expect(merged.map((s) => s.id)).toEqual(['s_mine', 's_unfitted', 's_old', 's_n3']);
    expect(merged[0]).toMatchObject({
      name: 'close-control-centre', title: 'Close control centre', routing: 'cowork', origin: 'person', brief: 'An HTML control centre for the close.',
      job: 'Builds the close control centre from the ledger.', tools: ['get_ledger'], fittedAt: at,
    });
    expect(merged[0].steps).toHaveLength(1);
    // One the analysis left out stays as it was, and is not marked as fitted.
    expect(merged[1]).toEqual(previous[1]);
    expect(merged[2].job).toBe('Drafts the paper.');
    // Fitted by an earlier analysis but left out of this one: no longer in the to-be process, so shown as not fitted.
    const again = mergeSuggestions([next[0]], merged, '2026-10-09T09:00:00.000Z');
    expect(again.find((s) => s.id === 's_mine')?.fittedAt).toBeUndefined();
    expect(again.find((s) => s.id === 's_mine')?.steps).toHaveLength(1);
  });

  it('brings skills described before this change into the plan, once', () => {
    const w = {
      suggestions: [suggestion('s1', 'draft-paper', 'Draft paper')],
      skills: [skill('k1', 'draft-paper', 'Draft paper', 's1'), { ...skill('k2', 'close-pack', 'Close pack'), summary: 'Builds the close pack.' }],
    } as unknown as Workshop;
    const adopted = adoptLooseSkills(w);
    expect(adopted).toHaveLength(1);
    expect(w.suggestions[0]).toMatchObject({ name: 'close-pack', title: 'Close pack', origin: 'person', brief: 'Builds the close pack.' });
    expect(w.skills[1].suggestionId).toBe(w.suggestions[0].id);
    expect(forgedBySuggestion(w.suggestions, w.skills).get(w.suggestions[0].id)?.id).toBe('k2');
    expect(adoptLooseSkills(w)).toHaveLength(0);
  });

  it('is added at the top of the plan and can be taken out again', async () => {
    const user: User = { ownerKey: 'tenant:planner', partition: partitionOf('tenant:planner'), name: 'Planner', email: 'planner@contoso.com', local: false };
    const c = await createCustomer(user, 'Contoso');
    const p = await createProcess(user, c.id, 'Month-end close');
    const w = await createWorkshop(user, p.id, 'Close workshop');
    await updateWorkshop(user, w.id, (x) => { x.suggestions = [suggestion('s_a', 'draft-paper', 'Draft paper')]; x.toBe = toBe(); });
    const planned = await planSkill(user, w.id, 'An interactive control centre for the close');
    let saved = await getWorkshop(user, w.id);
    expect(saved.suggestions.map((s) => s.id)).toEqual([planned.id, 's_a']);
    expect(saved.suggestions[0].origin).toBe('person');
    await expect(removePlanned(user, w.id, 's_a')).rejects.toThrow('Skill not found.');
    await updateWorkshop(user, w.id, (x) => renamePlanned(x, planned.id, 'control-centre', 'Control centre'));
    await removePlanned(user, w.id, planned.id);
    saved = await getWorkshop(user, w.id);
    expect(saved.suggestions.map((s) => s.id)).toEqual(['s_a']);
    expect(saved.toBe?.nodes.some((n) => n.skill === 'control-centre')).toBe(false);
  });

  it('names the files the person attached to it, while they are in the evidence', async () => {
    const user: User = { ownerKey: 'tenant:attacher', partition: partitionOf('tenant:attacher'), name: 'Attacher', email: 'attacher@contoso.com', local: false };
    const c = await createCustomer(user, 'Contoso');
    const p = await createProcess(user, c.id, 'Bank reconciliation');
    const w = await createWorkshop(user, p.id, 'Reconciliation workshop');
    const bank = await addEvidence(user, w.id, 'bank.csv', Buffer.from('date,amount\n2026-11-02,1200\n'));
    const ledger = await addEvidence(user, w.id, 'ledger.csv', Buffer.from('date,amount\n2026-11-02,1250\n'));
    // Each file once, only files in this workshop's evidence, in the order attached.
    const planned = await planSkill(user, w.id, 'Reconcile these two files and list the breaks.', [ledger.id, bank.id, ledger.id, 'e_other']);
    expect(planned.files).toEqual([ledger.id, bank.id]);
    let saved = await getWorkshop(user, w.id);
    expect(attachedFiles(saved.suggestions[0], saved.evidence).map((e) => e.name)).toEqual(['ledger.csv', 'bank.csv']);
    // Without files, the plan carries none.
    expect(plannedSkill('Draft the commentary', saved).files).toBeUndefined();
    // A file taken out of the evidence is no longer named; the last one gone leaves no list.
    await removeEvidence(user, w.id, ledger.id);
    saved = await getWorkshop(user, w.id);
    expect(saved.suggestions[0].files).toEqual([bank.id]);
    await removeEvidence(user, w.id, bank.id);
    saved = await getWorkshop(user, w.id);
    expect(saved.suggestions[0].files).toBeUndefined();
    expect(attachedFiles(saved.suggestions[0], saved.evidence)).toEqual([]);
  });

  it('keeps its files through an analysis, which may make it an app skill', () => {
    const previous = [suggestion('s_mine', 'review-board-paper', 'Review board paper', { origin: 'person', brief: 'Review this paper in Word.', files: ['e_paper'] })];
    const next = [suggestion('s_n1', 'review-board-paper', 'Board paper review', { routing: 'app', job: 'Reviews the open board paper against the template.' })];
    const [merged] = mergeSuggestions(next, previous, '2026-11-15T12:00:00.000Z');
    expect(merged).toMatchObject({ id: 's_mine', routing: 'app', files: ['e_paper'], brief: 'Review this paper in Word.', job: 'Reviews the open board paper against the template.' });
  });

  it('never loses a change another replica saves at the same moment', async () => {
    const user: User = { ownerKey: 'tenant:replicas', partition: partitionOf('tenant:replicas'), name: 'Replicas', email: 'replicas@contoso.com', local: false };
    const c = await createCustomer(user, 'Contoso');
    const p = await createProcess(user, c.id, 'Close');
    const w = await createWorkshop(user, p.id, 'Close workshop');
    let calls = 0;
    await updateWorkshop(user, w.id, async (x) => {
      calls++;
      // The first time, the other replica (the one finishing a forge during a deploy) saves in between.
      if (calls === 1) await putJson(keys.workshop(user, w.id), { ...(await getWorkshop(user, w.id)), skills: [skill('k_other', 'close-pack', 'Close pack')] });
      x.notes = 'Said in the room.';
    });
    const saved = await getWorkshop(user, w.id);
    expect(calls).toBe(2);
    expect(saved.notes).toBe('Said in the room.');
    expect(saved.skills.map((k) => k.id)).toEqual(['k_other']);
  });
});

describe('where a planned skill runs, and other parts of the work', () => {
  it('keeps the seller’s choice of where it runs through a new analysis, beside the analysis’s own', () => {
    const s = suggestion('s_a', 'clear-queue', 'Clear the queue');
    routeTo(s, 'autopilot');
    expect(s).toMatchObject({ routing: 'autopilot', recommended: 'cowork' });
    // The analysis still recommends a Cowork skill: the seller's Autopilot stays.
    const [kept] = mergeSuggestions([suggestion('s_n', 'clear-queue', 'Clear the queue')], [s], '2026-12-10T10:00:00.000Z');
    expect(kept).toMatchObject({ id: 's_a', routing: 'autopilot', recommended: 'cowork' });
    // Once the analysis agrees, nothing is kept apart.
    const [agreed] = mergeSuggestions([suggestion('s_n', 'clear-queue', 'Clear the queue', { routing: 'autopilot' })], [kept], '2026-12-10T10:00:00.000Z');
    expect(agreed.routing).toBe('autopilot');
    expect(agreed.recommended).toBeUndefined();
    // Choosing the recommendation again clears the choice, and the next analysis decides.
    routeTo(kept, 'cowork');
    expect(kept.recommended).toBeUndefined();
    expect(mergeSuggestions([suggestion('s_n', 'clear-queue', 'Clear the queue', { routing: 'cmr' })], [kept], '2026-12-10T10:00:00.000Z')[0].routing).toBe('cmr');
  });

  it('plans another part of the work as the person’s own skill, below the one it came from, once', async () => {
    const user: User = { ownerKey: 'tenant:chooser', partition: partitionOf('tenant:chooser'), name: 'Chooser', email: 'chooser@contoso.com', local: false };
    const c = await createCustomer(user, 'Contoso');
    const p = await createProcess(user, c.id, 'Board papers');
    const w = await createWorkshop(user, p.id, 'Board papers workshop');
    const alternatives = [{ title: 'Check the pack', job: 'Checks each pack before review.', why: 'Most send-backs are for a missing appendix.' }];
    await updateWorkshop(user, w.id, (x) => { x.suggestions = [suggestion('s_a', 'draft-paper', 'Draft paper', { routing: 'autopilot', alternatives }), suggestion('s_b', 'route-approvals', 'Route approvals')]; });
    const planned = await planAlternative(user, w.id, 's_a', 0);
    expect(planned).toMatchObject({ origin: 'person', name: 'check-pack', title: 'Check the pack', job: 'Checks each pack before review.', why: alternatives[0].why, routing: 'autopilot' });
    expect((await getWorkshop(user, w.id)).suggestions.map((s) => s.id)).toEqual(['s_a', planned.id, 's_b']);
    expect((await planAlternative(user, w.id, 's_a', 0)).id).toBe(planned.id);
    expect((await getWorkshop(user, w.id)).suggestions).toHaveLength(3);
    await expect(planAlternative(user, w.id, 's_a', 3)).rejects.toThrow('Skill not found.');
    expect(await setRouting(user, w.id, planned.id, 'cmr')).toMatchObject({ routing: 'cmr', recommended: 'autopilot' });
    await expect(setRouting(user, w.id, 's_gone', 'cowork')).rejects.toThrow('Skill not found.');
  });
});
