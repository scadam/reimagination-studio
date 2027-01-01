import { describe, expect, it } from 'vitest';
import type { Workshop } from '../model';
import { matchCustomer, nameRelation } from './customer';
import { lowerFirst, monthPlus, usd } from './index';
import { customerJourney, workshopJourney } from './journey';

const base = { customerId: 'c', processId: 'p', createdAt: '2026-11-01T09:00:00Z', updatedAt: '2026-11-20T09:00:00Z', notes: '', evidence: [], suggestions: [], toolNeeds: [], servers: [], skills: [] };
const workshop = (over: Partial<Workshop>): Workshop => ({ ...base, id: 'w1', name: 'Supplier onboarding', context: { customer: 'Contoso Bank', process: 'Supplier onboarding' }, ...over } as Workshop);
const now = new Date('2026-11-27T12:00:00Z');

describe('figures as people say them', () => {
  it('shortens money, keeps acronyms and moves a month on or back', () => {
    expect([usd(1_390_000), usd(867_400), usd(8_200), usd(28.64), usd(90), usd(-1500), usd(undefined), usd(1200, 'GBP')]).toEqual(['$1.39M', '$867K', '$8.2K', '$28.64', '$90', '−$1.5K', '—', 'GBP 1.2K']);
    expect([lowerFirst('Drive usage'), lowerFirst('FP&A analyst')]).toEqual(['drive usage', 'FP&A analyst']);
    expect([monthPlus('2026-11', 3), monthPlus('2027-01', -1)]).toEqual(['2027-02', '2026-12']);
  });
});

describe('the journey', () => {
  const said = (moment?: 'workshop_1' | 'workshop_2' | 'pilot') => ({ id: `e_${moment ?? 'x'}`, name: 'notes.md', size: 10, type: 'text/markdown', uploadedAt: '2026-11-20T09:00:00Z', note: '', status: 'read' as const, chars: 10, images: 0, ...(moment ? { moment } : {}) });

  it('finds the next step of each workshop: the first version, then more evidence from each moment', () => {
    const fresh = workshop({ analysedAt: '2026-11-01T09:00:00Z', evidence: [said()] });
    expect(workshopJourney(fresh, [], now)).toMatchObject({ kind: 'demo', current: 'demo', next: { say: `Reimagine ${lowerFirst(fresh.context.process)} for Contoso Bank`, skill: 'reimagination-studio-reimagine' } });
    expect(workshopJourney(fresh, [], now).steps.map((s) => s.stage)).toEqual(['demo', 'workshop_1', 'workshop_2', 'pilot']);
    // Evidence the person logs without a moment (their own notes before the first version) moves nothing on.
    const demo = workshop({ analysedAt: '2026-11-01T09:00:00Z', evidence: [said()], skills: [{ id: 's', name: 'n', title: 't', target: 'cowork', version: 1, updatedAt: '' }] });
    expect(workshopJourney(demo, [{ style: 'executive', created_at: '' }], now)).toMatchObject({
      current: 'workshop_1', next: { stage: 'workshop_1', say: 'Add the evidence from Workshop 1 for Contoso Bank', skill: 'reimagination-studio-log-work' },
    });
    expect(workshopJourney(workshop({ evidence: [said('workshop_1')] }), [], now)).toMatchObject({
      current: 'workshop_2', next: { say: 'Add the real examples from Workshop 2 for Contoso Bank', skill: 'reimagination-studio-log-work' },
    });
    const tested = workshopJourney(workshop({ evidence: [said('workshop_1'), said('workshop_2')] }), [], now);
    expect(tested).toMatchObject({ current: 'pilot', next: { say: 'Add the pilot\'s findings for Contoso Bank', skill: 'reimagination-studio-log-work' } });
    expect(tested.steps.map((s) => s.done)).toEqual([true, true, true, false]);
    // With the pilot's findings in, every moment is done and more findings stay the next step.
    const found = workshopJourney(workshop({ evidence: [said('pilot')] }), [], now);
    expect(found.steps.every((s) => s.done)).toBe(true);
    expect(found).toMatchObject({ current: 'pilot', next: { say: 'Add the pilot\'s findings for Contoso Bank' } });
    expect(found.next.why).toMatch(/^More of what the team measured/);
  });

  it('keeps the moments of workshops from before 2.14.0: Workshop 1 analysed after its date, an agreed pilot, measured results', () => {
    const planned = workshop({ engagement: { play: 1, persona: 'Supplier risk analyst', dates: { workshop_1: '2026-12-03' } } });
    expect(workshopJourney(planned, [], now)).toMatchObject({ kind: 'engagement', current: 'demo' });
    const held = workshop({ engagement: { play: 1, dates: { workshop_1: '2026-11-20' } }, analysedAt: '2026-11-21T09:00:00Z' });
    expect(workshopJourney(held, [{ style: 'discovery', created_at: '' }], now).current).toBe('workshop_2');
    expect(workshopJourney(workshop({ engagement: { stage: 'post_workshop' }, demoKit: {} as Workshop['demoKit'] }), [], now).current).toBe('workshop_2');
    const agreed = workshop({ engagement: { play: 1 }, pilot: { agreed_at: '2026-11-25T09:00:00Z', kpis: [] } as unknown as Workshop['pilot'] });
    expect(workshopJourney(agreed, [], now).current).toBe('pilot');
    const read = workshop({ engagement: { play: 1 }, plugin: { id: 'p', version: '1.0.0' } });
    expect(workshopJourney(read, [{ style: 'readout', created_at: '' }], now).steps.every((s) => s.done)).toBe(true);
  });

  it('takes the first team straight to its first version for an organisation with nothing planned, newest work first', () => {
    const older = workshop({ id: 'w1', updatedAt: '2026-11-20T09:00:00Z' });
    const newer = workshop({ id: 'w2', updatedAt: '2026-11-26T09:00:00Z', context: { customer: 'Contoso Bank', process: 'Treasury reconciliations' } });
    const j = customerJourney('Contoso Bank', 1234567, [{ w: older, decks: [] }, { w: newer, decks: [] }], now);
    expect(j).toMatchObject({ customer_name: 'Contoso Bank', tpid: 1234567 });
    expect(j.position).toBeUndefined();
    expect(j.workshops.map((w) => [w.workshop_id, w.kind, w.current, w.next.say])).toEqual([
      ['w2', 'demo', 'demo', 'Reimagine treasury reconciliations for Contoso Bank'], ['w1', 'demo', 'demo', `Reimagine ${lowerFirst(older.context.process)} for Contoso Bank`],
    ]);
  });
});

describe('which organisation an account belongs to', () => {
  const tree = (names: string[], tpids: Record<string, number> = {}) => ({
    customers: names.map((name, i) => ({ id: `c${i}`, name, createdAt: '' })),
    processes: names.map((name, i) => ({ id: `p${i}`, customerId: `c${i}`, name: 'Claims', createdAt: '', ...(tpids[name] ? { account: { tpid: tpids[name] } } : {}) })),
  });

  it('knows the same company written differently, and a name that is only like another', () => {
    expect(nameRelation('WOODGROVE GROUP PLC', 'Woodgrove')).toBe('same');
    expect(nameRelation('Contoso Bank PLC', 'CONTOSO BANK')).toBe('same');
    expect(nameRelation('Woodgrove', 'Woodgrove Insurance and Money Services')).toBe('similar');
    expect(nameRelation('Woodgrove IMS', 'Woodgrove Insurance and Money Services')).toBe('similar');
    expect(nameRelation('Bank of Contoso', 'Bank of Fabrikam')).toBe('different');
    expect(nameRelation('Contoso Bank', 'Fabrikam')).toBe('different');
  });

  it('never guesses between similar names: "Woodgrove" is asked about, and the Studio\'s own name or the account number is used', () => {
    const NAME = 'Woodgrove Insurance and Money Services';
    const t = tree([NAME, 'Fabrikam']);
    expect(matchCustomer(t, { accountName: 'Woodgrove', tpid: 7 })).toMatchObject({ kind: 'ask', candidates: [{ name: NAME }] });
    expect(matchCustomer(t, { accountName: 'Woodgrove', tpid: 7, customerName: NAME })).toMatchObject({ kind: 'found', by: 'customer_name' });
    expect(matchCustomer(t, { accountName: 'Woodgrove', tpid: 7, newCustomer: true })).toEqual({ kind: 'none' });
    expect(matchCustomer(t, { accountName: 'Northwind Traders' })).toEqual({ kind: 'none' });
    expect(matchCustomer(tree([NAME], { [NAME]: 7 }), { accountName: 'Woodgrove', tpid: 7 })).toMatchObject({ kind: 'found', by: 'tpid' });
    // An account number kept on the organisation itself (entered on the home page, or given when Cowork made it) finds it too.
    const own = tree([NAME]);
    own.customers[0] = { ...own.customers[0], tpid: 7 } as (typeof own.customers)[number];
    expect(matchCustomer(own, { accountName: 'Woodgrove', tpid: 7 })).toMatchObject({ kind: 'found', by: 'tpid', customer: { id: 'c0' } });
    expect(matchCustomer(tree(['Woodgrove']), { accountName: 'WOODGROVE GROUP PLC' })).toMatchObject({ kind: 'found', by: 'account_name' });
  });
});
