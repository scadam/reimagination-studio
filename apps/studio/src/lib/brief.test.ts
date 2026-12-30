/** Tests for lib/brief: the goal as the Goal tab changes it, how a model reads it, the confirmation of today, and a first draft without a model. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyBrief, applyConfirmToday, briefText, draftBrief, TODAY_FIRST } from './brief';
import { createCustomer, createProcess, createWorkshop, getWorkshop, updateWorkshop } from './data';
import { partitionOf, type User } from './identity/session';
import type { Workshop } from './model';

// Real storage in a folder of its own; demo mode means no model, no GitHub and no network.
process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-brief-'));
process.env.STUDIO_ANALYTICS = 'off';
process.env.STUDIO_DEMO = '1';
delete process.env.STUDIO_STORAGE_ACCOUNT;
for (const marker of ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST']) delete process.env[marker];

const blank = (): Workshop => ({
  id: 'w', customerId: 'c', processId: 'p', name: 'W', createdAt: '', updatedAt: '', context: { customer: 'C', process: 'P' },
  notes: '', evidence: [], suggestions: [], toolNeeds: [], servers: [], skills: [],
}) as Workshop;

describe('the goal', () => {
  it('takes the fields it is given within the limits, and never the time or the sign-off', () => {
    const w = blank();
    const b = applyBrief(w, {
      outcome: '  Every paper   reaches the Board on time. ',
      measures: [{ name: ' Papers late ', today: 'about 1 in 3', target: 'none', by: 'June 2027', owner: 'x' }, { name: '', today: ' ' }],
      objective: '  Agree   how papers are made  ', agenda: [{ minutes: '20', item: 'Walk through today' }, { minutes: -5, item: '' }], minutes: 90.4,
      attendees: 'Company secretary', expect: 'Papers are chased by hand\n\n  The Chair reads on paper ', signedOffAt: 'never', updatedAt: 'never',
    }, '2026-12-01T09:00:00.000Z');
    expect(b).toEqual({
      outcome: 'Every paper reaches the Board on time.',
      // A measure still being written stays, so the row does not vanish as it is typed in; readers skip it.
      measures: [{ name: 'Papers late', today: 'about 1 in 3', target: 'none', by: 'June 2027' }, { name: '' }],
      objective: 'Agree how papers are made', agenda: [{ minutes: 20, item: 'Walk through today' }, { minutes: 0, item: '' }], minutes: 90,
      attendees: 'Company secretary', expect: ['Papers are chased by hand', 'The Chair reads on paper'], updatedAt: '2026-12-01T09:00:00.000Z',
    });
    const long = applyBrief(w, {
      outcome: 'o'.repeat(500), measures: Array.from({ length: 5 }, () => ({ name: 'n'.repeat(100), today: 't'.repeat(60), target: 'g'.repeat(60), by: 'b'.repeat(60) })),
      objective: 'x'.repeat(400), agenda: Array.from({ length: 20 }, () => ({ minutes: 999, item: 'y'.repeat(300) })),
    });
    expect([long.outcome!.length, long.measures!.length, ...Object.values(long.measures![0]).map((v) => v!.length)]).toEqual([400, 3, 80, 40, 40, 40]);
    expect([long.objective.length, long.agenda.length, long.agenda[0].minutes, long.agenda[0].item.length]).toEqual([300, 12, 480, 160]);
    const cleared = applyBrief(w, { outcome: ' ', measures: [] });
    expect(['outcome' in cleared, 'measures' in cleared]).toEqual([false, false]);
    expect(() => applyBrief(w, 'a goal')).toThrow('Invalid goal.');
    expect(() => applyBrief(w, { agenda: 'not a list' })).toThrow('Invalid goal.');
    expect(() => applyBrief(w, { measures: 'not a list' })).toThrow('Invalid goal.');
  });

  it('is confirmed with the outcome, and stays confirmed unless what the customer agreed to changes', () => {
    const w = blank();
    expect(() => applyBrief(w, { signOff: true })).toThrow('Write the outcome first.');
    applyBrief(w, { outcome: 'Every paper reaches the Board on time.', measures: [{ name: 'Papers late', target: 'none' }], signOff: true }, 'T1');
    expect(w.brief!.signedOffAt).toBe('T1');
    // Who attends, the length, the ideas, and rows still being written change nothing the customer agreed to.
    applyBrief(w, {
      attendees: 'Company secretary', expect: ['Papers are chased by hand'], minutes: 60,
      measures: [{ name: 'Papers late', target: 'none' }, { name: '', today: 'about 1 in 3' }], agenda: [{ minutes: 0, item: '' }],
    }, 'T2');
    expect(w.brief!.signedOffAt).toBe('T1');
    applyBrief(w, { measures: [{ name: 'Papers late', target: 'one a year' }] }, 'T3');
    expect(w.brief!.signedOffAt).toBeUndefined();
    applyBrief(w, { signOff: true }, 'T4');
    applyBrief(w, { outcome: 'Every paper reaches the Board a week early.' }, 'T5');
    expect(w.brief!.signedOffAt).toBeUndefined();
  });

  it('still confirms a goal written before the outcome led, by its objective, and takes the sign-off back when the agenda changes', () => {
    const w = blank();
    applyBrief(w, { objective: 'Agree how papers are made', agenda: [{ minutes: 20, item: 'Walk through today' }], signOff: true }, 'T1');
    expect(w.brief!.signedOffAt).toBe('T1');
    applyBrief(w, { agenda: [{ minutes: 30, item: 'Walk through today' }] }, 'T2');
    expect(w.brief!.signedOffAt).toBeUndefined();
  });

  it('reads for a model with the outcome and its measures first, then the working session', () => {
    expect(briefText({
      outcome: 'Every paper reaches the Board on time.', measures: [{ name: 'Papers late', today: 'about 1 in 3', target: 'none', by: 'June 2027' }, { name: '' }, { name: 'Papers sent back', target: 'half of today' }],
      objective: 'Agree how papers are made', agenda: [{ minutes: 20, item: 'Walk through today' }, { minutes: 0, item: '' }], minutes: 60, signedOffAt: 'T1', updatedAt: 'T1',
    })).toBe([
      '# What the customer wants to achieve (agreed with the customer)',
      'The outcome (the end state when this works): Every paper reaches the Board on time.',
      'How success is measured:', '- Papers late: today about 1 in 3, target none, by June 2027', '- Papers sent back: target half of today',
      '## The working session', 'Objective: Agree how papers are made', 'Agenda:', '- 20 min: Walk through today', 'Session length: 60 minutes',
    ].join('\n'));
    expect(briefText({ outcome: 'Every paper reaches the Board on time.', objective: '', agenda: [], updatedAt: '' }))
      .toBe('# What the customer wants to achieve (a draft the customer has not agreed yet)\nThe outcome (the end state when this works): Every paper reaches the Board on time.');
    expect(briefText({ objective: '', agenda: [{ minutes: 10, item: '' }], measures: [{ name: '' }], expect: ['An idea'], updatedAt: '' })).toBe('');
  });

  it('confirms today only when there is a today to confirm', () => {
    const w = blank();
    expect(() => applyConfirmToday(w)).toThrow(TODAY_FIRST);
    w.asIs = { lanes: [], nodes: [{ id: 'n1', lane: 'l1', kind: 'step', label: 'Chase the papers' }], edges: [] };
    w.todayAt = 'T1';
    applyConfirmToday(w, 'T2');
    expect(w.todayConfirmedAt).toBe('T2');
  });
});

describe('drafting the goal without a model', () => {
  it('drafts the outcome and measures with no figures made up, then a session that fits, to be confirmed again, keeping the length, the people and the ideas', async () => {
    const user: User = { ownerKey: 'tenant:gil', partition: partitionOf('tenant:gil'), name: 'Gil', email: 'gil@contoso.com', local: false };
    const c = await createCustomer(user, 'Contoso Bank');
    const p = await createProcess(user, c.id, 'Supplier onboarding');
    const w = await createWorkshop(user, p.id, 'Working session');
    await updateWorkshop(user, w.id, (x) => {
      x.brief = {
        outcome: 'Old outcome', measures: [{ name: 'Old measure', today: '30 days' }], objective: 'Old goal', agenda: [],
        minutes: 90, attendees: 'Risk lead', expect: ['Checks wait for the risk lead'], signedOffAt: 'T0', updatedAt: 'T0',
      };
    });
    await draftBrief(user, w.id, () => undefined);
    const b = (await getWorkshop(user, w.id)).brief!;
    expect(b.outcome).toBe('Contoso Bank does supplier onboarding right the first time, with no waiting and no chasing.');
    expect(b.measures).toEqual([{ name: 'Days from start to finish' }, { name: 'Work sent back to be fixed' }]);
    expect(b.objective).toBe('Agree how Contoso Bank does supplier onboarding today, and where an agent could help.');
    expect(b.agenda.reduce((n, r) => n + r.minutes, 0)).toBe(90);
    expect(b.agenda.map((r) => r.item)).toEqual(expect.arrayContaining(['Agree the outcome and how to measure it', 'Check our ideas against the evidence']));
    expect([b.minutes, b.attendees, b.expect, b.signedOffAt, b.model]).toEqual([90, 'Risk lead', ['Checks wait for the risk lead'], undefined, 'demo-model']);
  });
});
