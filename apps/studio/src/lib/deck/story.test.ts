/** Tests for the deck story: when it is written again, the return it is briefed with, and only verbatim quotes and known names kept. */
import { describe, expect, it } from 'vitest';
import { normaliseCase, setFigure } from '../case';
import type { Workshop } from '../model';
import { deckBasis, deckFresh } from './basis';
import { StoryArgs, tidyStory, verbatim, workshopBrief } from './story';

const workshop = (): Workshop => ({
  id: 'w1', customerId: 'c', processId: 'p', name: 'W', createdAt: '', updatedAt: '', notes: '', evidence: [],
  context: { customer: 'Adventure Works', process: 'Order recovery' }, analysedAt: '2026-10-01T10:00:00Z',
  case: { outcome: { name: 'Order recovered on time', unit: 'order', definition: '' }, currency: 'GBP', drivers: [], notes: [] },
  suggestions: [{ id: 's1', name: 'recover-orders', title: 'Recover routine orders', job: '', routing: 'cowork', triggers: [], inputs: [], outputs: [], steps: [], builtins: ['SearchM365'], tools: ['get_order'] }],
  toolNeeds: [], skills: [],
  servers: [{ id: 'm1', kind: 'demo', name: 'Orbit (demo)', url: '', toolNames: ['get_order', 'reserve_unit'], views: [{ title: 'Pick this morning’s orders', purpose: 'collect', tool: 'open_report' }], createdAt: '' }],
} as unknown as Workshop);

describe('deck basis', () => {
  it('changes with the analysis, the skills, the views and the language, but not with case figures', () => {
    const w = workshop();
    const base = deckBasis(w, 'en-GB');
    expect(deckBasis(w, 'fr-FR')).not.toBe(base);
    expect(deckBasis({ ...w, analysedAt: '2026-10-02T10:00:00Z' }, 'en-GB')).not.toBe(base);
    expect(deckBasis({ ...w, servers: [{ ...w.servers[0], views: [] }] }, 'en-GB')).not.toBe(base);
    const skill = { id: 'k1', name: 'recover-orders', title: 'Recover', target: 'cowork' as const, version: 1, updatedAt: '' };
    const checked = deckBasis({ ...w, skills: [skill] }, 'en-GB');
    expect(deckBasis({ ...w, skills: [{ ...skill, version: 2 }] }, 'en-GB')).not.toBe(checked);
    expect(deckBasis({ ...w, skills: [{ ...skill, version: 2, contentVersion: 1 }] }, 'en-GB')).toBe(checked);
    expect(deckBasis({ ...w, case: { ...w.case!, drivers: [{ id: 'x', label: 'X', group: 'custom', unit: '', value: 3, basis: 'input' }] } }, 'en-GB')).toBe(base);
    expect(deckFresh(w, 'en-GB')).toBe(false);
    expect(deckFresh({ ...w, deck: { basis: base } as Workshop['deck'] }, 'en-GB')).toBe(true);
    // The goal frames the story: its outcome and measures count; a measure still being written does not.
    const goal = { outcome: 'Every routine order is recovered the same day.', measures: [{ name: 'Orders recovered the same day', target: '90%' }], objective: '', agenda: [], updatedAt: '' };
    const framed = deckBasis({ ...w, brief: goal }, 'en-GB');
    expect(framed).not.toBe(base);
    expect(deckBasis({ ...w, brief: { ...goal, measures: [...goal.measures, { name: '' }] } }, 'en-GB')).toBe(framed);
    expect(deckBasis({ ...w, brief: { ...goal, measures: [{ name: 'Orders recovered the same day', target: '95%' }] } }, 'en-GB')).not.toBe(framed);
    expect(deckBasis({ ...w, brief: { objective: '', agenda: [], expect: ['An idea'], updatedAt: '' } }, 'en-GB')).toBe(base);
  });

  it('is written again when the headline outcome changes, not when a figure does', () => {
    const outcome = { id: 'o1', name: 'On-time recovery', measure: '', unit: '%', better: 'up', baseline: { value: 61, basis: 'evidence' }, target: { value: 85, basis: 'assumption' }, kind: 'kpi', link: '', headline: true };
    const w = { ...workshop(), case: normaliseCase({ team: { role: 'Customer Hub advisers' }, outcomes: [outcome] }) };
    const base = deckBasis(w, 'en-GB');
    expect(deckBasis({ ...w, case: setFigure(w.case, 'outcome.o1.target', { value: 90, basis: 'input' }) }, 'en-GB')).toBe(base);
    expect(deckBasis({ ...w, case: { ...w.case, outcomes: [{ ...w.case.outcomes[0], name: 'Cancellations' }] } }, 'en-GB')).not.toBe(base);
    expect(deckBasis({ ...w, case: { ...w.case, team: { ...w.case.team, role: 'Store teams' } } }, 'en-GB')).not.toBe(base);
  });

  it('gives the story the first-year return as the case computes it now, over figures the summary quotes', () => {
    const outcome = {
      id: 'o1', name: 'At-risk orders cancelled', measure: '', unit: '%', better: 'down', baseline: { value: 14, basis: 'evidence' }, target: { value: 7, basis: 'assumption' },
      kind: 'value', scale: { value: 17400, basis: 'evidence' }, worth: { value: 134.4, basis: 'assumption' }, link: '', headline: true,
    };
    const w = {
      ...workshop(), summary: { headline: 'H', bullets: ['First-year net benefit ranges from about −£38,949 at high cost.'], builtins: [], questions: [] },
      case: normaliseCase({ currency: 'GBP', team: { role: 'Customer Hub advisers' }, work: { item: 'order', perMonth: { value: 1450, basis: 'evidence' } }, outcomes: [outcome] }),
    } as Workshop;
    const brief = workshopBrief(w, '');
    expect(brief).toMatch(/First-year return: net benefit -?£[\d,]+ at the high cost to -?£[\d,]+ at the low cost; ROI -?\d+% to -?\d+%; payback in (month \d+|not within 36 months) at the high cost/);
    expect(brief).toMatch(/base any claim about the return on these figures, not on figures quoted elsewhere in this brief/);
  });
});

describe('deck story', () => {
  const corpus = 'workshop notes: "the customer update is often late because the adviser is still on the phone to stores" — grace morgan.';

  it('keeps only quotes found word for word in the evidence', () => {
    expect(verbatim('The customer update is often late', corpus)).toBe(true);
    expect(verbatim('“The customer update is often late … still on the phone to stores”', corpus)).toBe(true);
    expect(verbatim('Customers are always unhappy with stores', corpus)).toBe(false);
  });

  it('drops names the workshop does not have, and quotes it cannot find', () => {
    const v = StoryArgs.parse({
      title: 'Orders recovered first time', subtitle: 's', problem: 'p', outcome: 'o', todayTitle: 't', agentTitle: 'a',
      heard: [{ headline: 'Late updates', detail: 'd', quote: 'the customer update is often late', source: 'notes.md' }, { headline: 'Made up', detail: 'd', quote: 'nobody said this at all' }],
      today: ['one'], withAgent: ['two'],
      skills: [{ name: 'Recover-Orders', summary: 'Recovers routine orders.' }, { name: 'invented-skill', summary: 'x' }],
      demo: [{ title: 'Ask', say: '“Recover this morning’s orders”', shows: 'The list opens', skill: 'recover-orders', tool: 'GET_ORDER', view: 'pick this morning’s orders' }, { title: 'Imagine', shows: 'x', tool: 'made_up_tool', view: 'No such view' }],
      next: [{ title: 'Pilot', detail: 'Four weeks' }],
      notes: { cover: 'Open with the outcome.', nonsense: 'x' },
    });
    const story = tidyStory(v, workshop(), corpus);
    expect(story.heard[0].quote).toBe('the customer update is often late');
    const example = tidyStory({ ...v, heard: [{ ...v.heard[0]!, source: 'Reference scenario - order-recovery.md' }] }, workshop(), corpus);
    expect(example.heard[0].quote).toBeUndefined();
    expect(story.heard[1].quote).toBeUndefined();
    expect(story.skills).toEqual([{ name: 'recover-orders', summary: 'Recovers routine orders.' }]);
    expect(story.demo[0]).toMatchObject({ say: 'Recover this morning’s orders', skill: 'recover-orders', tool: 'get_order', view: 'Pick this morning’s orders' });
    expect(story.demo[1]).toEqual({ title: 'Imagine', shows: 'x' });
    expect(story.notes).toEqual({ cover: 'Open with the outcome.' });
  });
});
