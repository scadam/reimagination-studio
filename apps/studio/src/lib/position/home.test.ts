import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Evidence, WorkshopReview } from '../model';
import { prepareEnvironment, userOf } from '../studio-mcp/testing';
import type { CustomerAreas } from './load';

// The home page: each of an organisation's teams, processes and functions with how far it has got (/api/journey), and customers kept by account number.
prepareEnvironment();

type Person = Awaited<ReturnType<typeof userOf>>;
let signedIn: Person | null = null;
vi.mock('../identity/session', async (original) => {
  const real = await original<typeof import('../identity/session')>();
  return { ...real, requireUser: async () => { if (!signedIn) throw new real.AccessError(401, 'no-session'); return signedIn; } };
});

const CUSTOMER = 'Woodgrove (home test)';
const notes = (moment: Evidence['moment']): Evidence => ({
  id: `e_${moment}`, name: 'notes.md', size: 10, type: 'text/markdown', uploadedAt: '2026-12-01T10:00:00.000Z', note: '', status: 'read', chars: 10, images: 0, moment,
});
const blocked: WorkshopReview = { date: '2026-12-01', status: 'blocked', blockers: 'Waiting for the data extract.' };
let owner: Person;
let customerId = '';
let outage = '';
let meter = '';
let further = '';
let newer = '';

beforeAll(async () => {
  owner = await userOf('home-owner');
  const { createCustomerProcess, createProcess, createWorkshop, updateWorkshop } = await import('../data');
  const first = await createCustomerProcess(owner, CUSTOMER, 'Outage reporting', { account: { tpid: 7654321 } });
  customerId = first.process.customerId;
  outage = first.process.id;
  // Two workshops for one team: the older one is further along (Workshop 1's evidence is in); the newer one has the latest review.
  further = (await createWorkshop(owner, outage, 'Outage reporting - November')).id;
  await updateWorkshop(owner, further, (w) => { w.evidence = [notes('workshop_1')]; w.reviews = [{ date: '2026-11-15', status: 'at_risk' }]; });
  newer = (await createWorkshop(owner, outage, 'Outage reporting - December')).id;
  await updateWorkshop(owner, newer, (w) => { w.reviews = [blocked]; });
  // Cowork names the organisation without its account number: the same organisation, by its name.
  const second = await createCustomerProcess(owner, CUSTOMER, 'Meter reading exceptions');
  expect(second.process.customerId).toBe(customerId);
  meter = second.process.id;
  await createWorkshop(owner, meter, 'Meter reading exceptions');
  await createProcess(owner, customerId, 'Billing disputes', { businessUnit: 'Woodgrove Energy' });
}, 120_000);

const areas = async (customer?: string) =>
  (await import('@/app/api/journey/route')).GET(new Request(`http://localhost/api/journey${customer ? `?customer=${customer}` : ''}`), undefined as never);
const post = async (json: object) =>
  (await import('@/app/api/tree/route')).POST(new Request('http://localhost/api/tree', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(json) }), undefined as never);

describe('how far each of an organisation\'s teams has got', () => {
  it('gives each team the moment of its furthest workshop, its next step and its latest review; each workshop its moment', async () => {
    signedIn = owner;
    const res = await areas(customerId);
    expect(res.status).toBe(200);
    const body = await res.json() as CustomerAreas;
    expect(body.account).toBeUndefined();
    // A team with no workshop yet has no status.
    expect(body.areas.map((a) => a.process_id).sort()).toEqual([meter, outage].sort());
    expect(body.areas.find((a) => a.process_id === outage)).toEqual({
      process_id: outage, workshop_id: further, current: 'workshop_2', done: 2, total: 4,
      next: { stage: 'workshop_2', say: `Add the real examples from Workshop 2 for ${CUSTOMER}` }, review: blocked,
    });
    expect(body.areas.find((a) => a.process_id === meter)).toMatchObject({ current: 'demo', done: 0, next: { say: `Reimagine meter reading exceptions for ${CUSTOMER}` } });
    expect(body.areas.find((a) => a.process_id === meter)?.review).toBeUndefined();
    expect(body.workshops.find((w) => w.workshop_id === newer)).toEqual({ workshop_id: newer, current: 'demo', done: 0, total: 4 });
  });

  it('shows nothing of another person\'s organisation or of the sample, and needs an organisation', async () => {
    signedIn = await userOf('home-other');
    expect(await (await areas(customerId)).json()).toEqual({ areas: [], workshops: [] });
    expect((await areas()).status).toBe(400);
    signedIn = owner;
    const { createCustomer } = await import('../data');
    const sample = await createCustomer(owner, 'Adventure Works (home test)', true);
    expect(await (await areas(sample.id)).json()).toEqual({ areas: [], workshops: [] });
  });
});

describe('one organisation for each account, by its number', () => {
  it('keeps the account number Cowork gave with the organisation, and finds the organisation by it whatever name Cowork uses', async () => {
    signedIn = owner;
    const { createCustomerProcess, readTree } = await import('../data');
    expect((await readTree(owner)).customers.find((c) => c.id === customerId)?.tpid).toBe(7654321);
    const again = await createCustomerProcess(owner, 'Woodgrove Group plc', 'Field scheduling', { account: { tpid: 7654321 } });
    expect(again).toMatchObject({ newCustomer: false, customer: { id: customerId } });
    // An organisation of the same name with another number is another account.
    const other = await createCustomerProcess(owner, CUSTOMER, 'Payroll', { account: { tpid: 1111111 } });
    expect(other.newCustomer).toBe(true);
    expect(other.customer.tpid).toBe(1111111);
  });

  it('takes the account number as people type it, refuses one that is not a number or that another organisation has, and edits it', async () => {
    signedIn = owner;
    const made = await (await post({ action: 'create', kind: 'customer', name: 'Fabrikam (home test)', tpid: ' 2 345 678 ' })).json() as { created: { id: string; tpid?: number } };
    expect(made.created.tpid).toBe(2345678);
    const taken = await post({ action: 'create', kind: 'customer', name: 'Fabrikam again', tpid: '2345678' });
    expect(taken.status).toBe(400);
    expect((await taken.json()).error).toBe('Fabrikam (home test) already has account number 2345678.');
    const bad = await post({ action: 'create', kind: 'customer', name: 'Fabrikam typo', tpid: '23A' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe('An account number is a whole number, such as 1234567.');
    expect((await post({ action: 'edit', kind: 'customer', id: customerId, tpid: '2345678' })).status).toBe(400);

    expect((await post({ action: 'edit', kind: 'customer', id: made.created.id, name: 'Fabrikam', tpid: '' })).status).toBe(200);
    const area = await (await post({ action: 'create', kind: 'process', parentId: made.created.id, name: 'Claims', businessUnit: '  Fabrikam   Insurance ' })).json() as { created: { id: string; businessUnit?: string } };
    expect(area.created.businessUnit).toBe('Fabrikam Insurance');
    expect((await post({ action: 'edit', kind: 'process', id: area.created.id, name: 'Claims triage', businessUnit: '' })).status).toBe(200);
    const { readTree } = await import('../data');
    const tree = await readTree(owner);
    const customer = tree.customers.find((c) => c.id === made.created.id);
    expect(customer?.name).toBe('Fabrikam');
    expect(customer?.tpid).toBeUndefined();
    expect(tree.processes.find((p) => p.id === area.created.id)).toMatchObject({ name: 'Claims triage' });
    expect(tree.processes.find((p) => p.id === area.created.id)?.businessUnit).toBeUndefined();
  });
});

describe('a workshop with no journey', () => {
  it('has no account position, and its one deck is still drawn (the sample organisation\'s)', async () => {
    signedIn = owner;
    const { createCustomer, createProcess, createWorkshop } = await import('../data');
    const sample = await createCustomer(owner, 'Adventure Works (deck test)', true);
    const w = await createWorkshop(owner, (await createProcess(owner, sample.id, 'Click-and-collect order recovery')).id, 'Click-and-collect order recovery');
    const { customerPosition } = await import('./load');
    expect(await customerPosition(owner, w.id)).toEqual({});
    const { GET } = await import('@/app/api/workshops/[id]/deck/route');
    const res = await GET(new Request(`http://localhost/api/workshops/${w.id}/deck?style=executive&variant=internal`), { params: Promise.resolve({ id: w.id }) } as never);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toContain(' - Deck.pptx');
  }, 120_000);
});
