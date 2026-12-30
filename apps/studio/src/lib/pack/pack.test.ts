import { describe, expect, it } from 'vitest';
import { tFor } from '@/lib/i18n/catalogs';
import type { Diagram, Workshop } from '@/lib/model';
import { coworkStepsOf, flowOrder, suggestedPath } from './kit';
import { planPilot } from './pilot';
import type { DiscoveryKit } from './types';

const t = tFor('en-GB');
const node = (id: string, kind: Diagram['nodes'][number]['kind'], lane = 'l1') => ({ id, lane, kind, label: id.toUpperCase() });

describe('the order of the work', () => {
  it('follows the arrows through every kind of box, and a rework loop does not hide the start', () => {
    const d: Diagram = {
      lanes: [{ id: 'l1', label: 'Analyst', kind: 'role' }, { id: 'l2', label: 'Cowork', kind: 'skill' }],
      // Drawn out of order, with the review sending work back to the start.
      nodes: [node('review', 'step'), node('draft', 'skill', 'l2'), node('start', 'step'), node('file', 'file'), node('send', 'step')],
      edges: [{ id: 'e1', from: 'start', to: 'file' }, { id: 'e2', from: 'file', to: 'draft' }, { id: 'e3', from: 'draft', to: 'review' }, { id: 'e4', from: 'review', to: 'start' }, { id: 'e5', from: 'review', to: 'send' }],
    };
    expect(flowOrder(d).map((n) => n.id)).toEqual(['review', 'start', 'file', 'draft', 'send']);
    // Without the loop, the start is the box nothing leads to.
    const open = { ...d, edges: d.edges.filter((e) => e.id !== 'e4') };
    expect(flowOrder(open).map((n) => n.id)).toEqual(['start', 'file', 'draft', 'review', 'send']);
    expect(coworkStepsOf(open)).toEqual(['DRAFT']);
  });
});

describe('the path the five answers point to', () => {
  it('counts the yes answers on each side, and says nothing when they balance', () => {
    expect(suggestedPath({ budget_named: true, access_blocker: true, early_adopters: true })).toBe('process');
    expect(suggestedPath({ research_heavy: true, early_adopters: true, budget_named: true })).toBe('personal');
    expect(suggestedPath({ budget_named: true, early_adopters: true })).toBeUndefined();
    expect(suggestedPath({ budget_named: false, price_appetite: false })).toBeUndefined();
  });
});

describe('the pilot\'s dates', () => {
  const kit: DiscoveryKit = { persona: 'Analyst', decider: 'CFO', work: 'Month-end commentary', kpis: [], steps: [], documents: [], options: [], stepsFrom: 'none',
    tests: { suits_cowork: 'likely', has_number: 'unknown', has_budget_owner: 'unknown', designed_by_few_run_by_many: 'unknown' } };
  const w = { suggestions: [], engagement: {}, canvases: [] } as unknown as Workshop;
  const now = new Date('2026-12-02T10:00:00Z'); // a Wednesday

  it('starts two weeks after the next Monday, with a check-in each week until the readout', () => {
    const p = planPilot(w, kit, undefined, t, {}, now);
    expect(p).toMatchObject({ start: '2026-12-21', weeks: 6, readout: '2027-02-01', cohort: { size: 5, user_type: 'Analyst' }, budget_owner_role: 'CFO' });
    expect(p.checkins).toHaveLength(5);
  });

  it('sets the length from a readout asked for, moves the readout when weeks are asked, and keeps within 4 to 13 weeks', () => {
    expect(planPilot(w, kit, undefined, t, { start: '2027-01-04', readout: '2027-02-15' }, now)).toMatchObject({ weeks: 6, readout: '2027-02-15' });
    const before = { ...w, pilot: planPilot(w, kit, undefined, t, { start: '2027-01-04', readout: '2027-02-15' }, now) } as Workshop;
    expect(planPilot(before, kit, undefined, t, { weeks: 8 }, now)).toMatchObject({ start: '2027-01-04', weeks: 8, readout: '2027-03-01' });
    expect(planPilot(w, kit, undefined, t, { start: '2027-01-04', weeks: 30 }, now).weeks).toBe(13);
    expect(planPilot(w, kit, undefined, t, { start: '2027-01-04', weeks: 1 }, now).weeks).toBe(4);
  });
});
