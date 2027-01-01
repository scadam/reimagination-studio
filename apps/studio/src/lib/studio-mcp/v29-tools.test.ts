import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { call, newKeys, ok, personToken, prepareEnvironment, rpc, serveJwks } from './testing';

prepareEnvironment();
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const code = async (token: string, name: string, args: Record<string, unknown> = {}) => (await call(token, name, args)).structuredContent.error?.code as string | undefined;

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterAll(() => vi.unstubAllGlobals());

describe('contract 2.9.0: the journey, in a Studio that keeps no account positions', () => {
  const t = person('journey-seller');

  it('shows where each organisation is on the journey, newest first, with the next step to take', async () => {
    for (const [customer, process] of [['Contoso Bank', 'Supplier onboarding'], ['Fabrikam', 'Claims triage']]) {
      const proc = await ok(t, 'create_customer_process', { customer_name: customer, process_name: process });
      await ok(t, 'create_workshop', { process_id: proc.process_id, title: `${process} - December 2026` });
    }
    const all = await ok(t, 'get_journey', {});
    expect(all.customers.map((c: { customer_name: string }) => c.customer_name)).toEqual(['Fabrikam', 'Contoso Bank']);
    expect(all.customers[0].workshops[0]).toMatchObject({ kind: 'demo', current: 'demo', next: { say: 'Reimagine claims triage for Fabrikam', skill: 'reimagination-studio-reimagine' } });
    expect(all.customers[0]).not.toHaveProperty('position');
    const one = await ok(t, 'get_journey', { customer_name: 'contoso' });
    expect(one.customers).toHaveLength(1);
    const none = await ok(t, 'get_journey', { customer_name: 'Northwind' });
    expect(none.customers).toEqual([]);
    expect(none.next_step).toContain('reimagination-studio-reimagine');
    expect(none.next_step).not.toContain('account-position');
  });

  it('offers to build a demo, never to plan an account, and does not know the tool that keeps a position', async () => {
    const start = (await call(t, 'show_studio_start', {})).structuredContent;
    expect(start.choices.map((c: { id: string }) => c.id)).toEqual(['workshop']);
    expect(start.resume.map((x: { customer: string }) => x.customer)).toEqual(['Fabrikam', 'Contoso Bank']);
    expect((await ok(t, 'get_studio_status')).capabilities).not.toContain('account_position');
    const refused = await rpc('tools/call', { name: 'set_account_position', arguments: { position: { account: { name: 'Contoso Bank' } } } }, t);
    expect(refused.body.error).toMatchObject({ code: -32602, message: 'Unknown tool: set_account_position' });
  });
});

describe('contract 2.13.0: the programme in view', () => {
  const r = person('account-programme');
  const target = (i: number) => ({ persona: `Team ${i}`, work: `Piece of work ${i}`, why: 'Chosen from the long list.' });

  it('keeps each piece of work\'s monthly review, and the journey shows the latest', async () => {
    expect((await ok(r, 'get_studio_status')).capabilities).toContain('monthly_review');
    const proc = await ok(r, 'create_customer_process', { customer_name: 'Woodgrove Utilities', process_name: 'Outage reporting' });
    const w = await ok(r, 'create_workshop', { process_id: proc.process_id, title: 'Outage reporting - Dec 2026' });
    const first = await ok(r, 'record_review', { workshop_id: w.workshop_id, status: 'at_risk', blockers: 'The partner is waiting for the outage data extract.', help_needed: 'Data access from the IT data team.' });
    expect(first).toMatchObject({ workshop_id: w.workshop_id, reviews: 1, review: { status: 'at_risk', blockers: 'The partner is waiting for the outage data extract.', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } });
    expect(first.previous).toBeUndefined();
    // The same day again: only the fields given change, tidied.
    const again = await ok(r, 'record_review', { workshop_id: w.workshop_id, learnings: '  Start with the  exceptions. ' });
    expect(again).toMatchObject({ reviews: 1, review: { status: 'at_risk', help_needed: 'Data access from the IT data team.', learnings: 'Start with the exceptions.' } });
    const j = (await ok(r, 'get_journey', { customer_name: 'Woodgrove Utilities' })).customers[0];
    expect(j.workshops[0].review).toMatchObject({ status: 'at_risk', learnings: 'Start with the exceptions.' });
    // Another person cannot see the workshop, so cannot review it.
    expect(await code(person('account-programme-other'), 'record_review', { workshop_id: w.workshop_id, status: 'on_track' })).toBe('NOT_FOUND');
  });

  it('refuses a review with nothing in it, an unknown status or contact details', async () => {
    const proc = await ok(r, 'create_customer_process', { customer_name: 'Woodgrove Utilities', process_name: 'Meter reading exceptions' });
    const w = await ok(r, 'create_workshop', { process_id: proc.process_id, title: 'Meter reading exceptions' });
    expect(await code(r, 'record_review', { workshop_id: w.workshop_id })).toBe('VALIDATION_FAILED');
    expect(await code(r, 'record_review', { workshop_id: w.workshop_id, blockers: '   ' })).toBe('VALIDATION_FAILED');
    expect(await code(r, 'record_review', { workshop_id: w.workshop_id, status: 'late' })).toBe('VALIDATION_FAILED');
    expect(await code(r, 'record_review', { workshop_id: w.workshop_id, help_needed: 'Ask jo.bloggs@contoso.com for access.' })).toBe('VALIDATION_FAILED');
  });

  it('takes up to six targets, the few a long list\'s triage proposes', async () => {
    const proc = await ok(r, 'create_customer_process', { customer_name: 'Woodgrove Utilities', process_name: 'Account plan' });
    const w = await ok(r, 'create_workshop', { process_id: proc.process_id, title: 'Account briefing' });
    const six = await ok(r, 'set_engagement', { workshop_id: w.workshop_id, targets: [1, 2, 3, 4, 5, 6].map(target) });
    expect(six.engagement.targets.map((t: { work: string }) => t.work)).toEqual([1, 2, 3, 4, 5, 6].map((i) => `Piece of work ${i}`));
    expect(await code(r, 'set_engagement', { workshop_id: w.workshop_id, targets: [1, 2, 3, 4, 5, 6, 7].map(target) })).toBe('VALIDATION_FAILED');
  });
});