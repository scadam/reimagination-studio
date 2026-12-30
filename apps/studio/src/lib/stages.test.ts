/** Tests for lib/stages: which stages of a piece of work are done, the next one, and when the new way no longer follows today. */
import { describe, expect, it } from 'vitest';
import type { Diagram, Workshop } from './model';
import { designStale, hasToday, nextStage, stagesDone, todayTime, undrawnSkills } from './stages';

const MAP: Diagram = { lanes: [{ id: 'l1', label: 'Team', kind: 'role' }], nodes: [{ id: 'n1', lane: 'l1', kind: 'step', label: 'Chase the papers' }], edges: [] };
const work = (extra: Partial<Workshop> = {}): Workshop => ({
  id: 'w', customerId: 'c', processId: 'p', name: 'W', createdAt: '', updatedAt: '', context: { customer: 'C', process: 'P' },
  notes: '', evidence: [], suggestions: [], toolNeeds: [], servers: [], skills: [], ...extra,
}) as Workshop;
const evidence = { notes: 'Papers are chased by hand.' };

describe('the stages of a piece of work', () => {
  it('counts the goal and today as done for work analysed in full before the stages, and asks nothing again', () => {
    const w = work({ ...evidence, analysedAt: '2026-11-01T10:00:00Z', analysisDepth: 'full', asIs: MAP, toBe: MAP });
    expect(todayTime(w)).toBe('2026-11-01T10:00:00Z');
    expect(hasToday(w)).toBe(true);
    expect(designStale(w)).toBe(false);
    expect(stagesDone(w)).toMatchObject({ goal: true, evidence: true, today: true, design: true, build: false });
    expect(nextStage(w)).toBe('build');
  });

  it('has no today and no new way after a quick analysis, which draws no maps', () => {
    const w = work({ ...evidence, analysedAt: '2026-11-01T10:00:00Z', analysisDepth: 'quick' });
    expect(todayTime(w)).toBeUndefined();
    expect(hasToday(w)).toBe(false);
    expect(stagesDone(w)).toMatchObject({ goal: false, today: false, design: false });
    expect(nextStage(w)).toBe('today');
    expect(nextStage({ ...w, brief: { objective: 'Agree today', agenda: [], signedOffAt: '2026-11-01T09:00:00Z', updatedAt: '' } })).toBe('today');
  });

  it('waits for the seller to confirm today once it is drawn, and only then moves on to the new way', () => {
    const drawn = work({ ...evidence, todayAt: '2026-11-02T10:00:00Z', asIs: MAP, brief: { objective: 'Agree today', agenda: [], signedOffAt: '2026-11-01T09:00:00Z', updatedAt: '' } });
    expect(hasToday(drawn)).toBe(true);
    expect(stagesDone(drawn)).toMatchObject({ goal: true, today: false, design: false });
    expect(nextStage(drawn)).toBe('today');
    const confirmed = { ...drawn, todayConfirmedAt: '2026-11-02T11:00:00Z' };
    expect(stagesDone(confirmed)).toMatchObject({ today: true, design: false });
    expect(nextStage(confirmed)).toBe('design');
  });

  it('counts the new way as done once it is made from today, and as out of date when today is drawn again', () => {
    const made = work({
      ...evidence, asIs: MAP, toBe: MAP, todayAt: '2026-11-02T10:00:00Z', todayConfirmedAt: '2026-11-02T11:00:00Z',
      analysedAt: '2026-11-02T12:00:00Z', analysisDepth: 'full',
    });
    expect(designStale(made)).toBe(false);
    expect(stagesDone(made)).toMatchObject({ today: true, design: true });
    const stale = { ...made, todayAt: '2026-11-03T10:00:00Z', todayConfirmedAt: undefined };
    expect(designStale(stale)).toBe(true);
    expect(stagesDone(stale)).toMatchObject({ today: false, design: false });
    expect(nextStage({ ...stale, brief: { objective: 'Agree today', agenda: [], signedOffAt: '2026-11-01T09:00:00Z', updatedAt: '' } })).toBe('today');
  });

  it('keeps the new way current after a run that makes both, which still leaves today to confirm', () => {
    const both = work({ ...evidence, asIs: MAP, toBe: MAP, todayAt: '2026-11-02T10:00:00Z', analysedAt: '2026-11-02T10:00:00Z', analysisDepth: 'full' });
    expect(designStale(both)).toBe(false);
    expect(stagesDone(both)).toMatchObject({ goal: false, today: false, design: true });
  });

  it('only leads forward: new work starts at the goal, and work that went past the goal or a confirmation is not sent back', () => {
    expect(nextStage(work())).toBe('goal');
    expect(nextStage(work(evidence))).toBe('today');
    const both = work({ ...evidence, asIs: MAP, toBe: MAP, todayAt: '2026-11-02T10:00:00Z', analysedAt: '2026-11-02T10:00:00Z', analysisDepth: 'full' });
    expect(nextStage(both)).toBe('build');
    expect(nextStage({ ...both, skills: [{ id: 'k' }] as Workshop['skills'], demoKit: {} as Workshop['demoKit'] })).toBe('downloads');
  });

  it('directs the seller to Build when a saved demo outlives its package or target', () => {
    const w = work({ ...evidence, demoKit: {} as Workshop['demoKit'], skills: [
      { id: 'k', name: 'check', title: 'Check', target: 'cowork', suggestionId: 's', version: 1, updatedAt: '' },
    ], suggestions: [{ id: 's', name: 'check', title: 'Check', job: 'Check', routing: 'autopilot', triggers: [], steps: [], inputs: [], outputs: [], tools: [], builtins: [] }] });
    expect(stagesDone(w).build).toBe(false);
    expect(nextStage(w)).toBe('build');
    w.skills[0].target = 'autopilot';
    expect(stagesDone(w).build).toBe(true);
    w.skills[0].check = { errors: 1, warnings: 0, chars: 10, files: 1 };
    expect(nextStage(w)).toBe('build');
    w.skills = [];
    expect(nextStage(w)).toBe('build');
  });

  it('names the planned skills the With agent picture does not draw, and only plans that become skills', () => {
    const plan = (name: string, routing: Workshop['suggestions'][number]['routing'], extra = {}) =>
      ({ id: `s_${name}`, name, title: name, job: 'j', routing, triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [], ...extra }) as Workshop['suggestions'][number];
    const toBe: Diagram = { ...MAP, nodes: [...MAP.nodes, { id: 'n2', lane: 'l1', kind: 'skill', label: 'Drafts page one', skill: 'paper-drafting' }] };
    const suggestions = [
      plan('paper-drafting', 'cowork'), plan('blind-scoring', 'cowork'), plan('chase-authors', 'autopilot', { origin: 'person' }),
      plan('commission-portal', 'cmr'), plan('read-the-papers', 'person'),
    ];
    expect(undrawnSkills(suggestions, toBe).map((s) => s.name)).toEqual(['blind-scoring', 'chase-authors']);
    expect(undrawnSkills(suggestions, undefined)).toEqual([]);
  });
});
