import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { call, canvas, job, newKeys, ok, personToken, prepareEnvironment, serveJwks } from './testing';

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

describe('contract 2.8.0: the workshop pack', () => {
  const t = person('pack-seller');
  let workshop = '';

  beforeAll(async () => {
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Woodgrove Bank', process_name: 'Supplier onboarding and enhanced due diligence', industry: 'Banking' });
    workshop = (await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Working session: supplier due diligence', stage: 'pre_workshop', task_canvases: [canvas()] })).workshop_id;
  }, 60_000);

  it('records the account plan field by field, and says which path the five answers point to', async () => {
    const first = await ok(t, 'set_engagement', {
      workshop_id: workshop, play: 2, sponsor_role: 'Chief Procurement Officer', path_answers: { budget_named: true, access_blocker: true, early_adopters: true },
      dates: { workshop_1: '2027-01-12', pilot_start: '2027-02-01' }, cohort: { size: 8, user_type: 'Third-party risk analyst' },
      account: { budget_used_pct: 35, macc_headroom: 900000, currency: 'USD' },
    });
    expect(first).toMatchObject({ workshop_id: workshop, suggested_path: 'process', engagement: { play: 2, sponsor_role: 'Chief Procurement Officer', stage: 'pre_workshop' } });
    // Only the fields given change; nested ones merge.
    const second = await ok(t, 'set_engagement', { workshop_id: workshop, path: 'personal', dates: { workshop_2: '2027-01-19' }, attendees: ['Chief Procurement Officer', 'Third-party risk lead', 'IT platform lead'] });
    expect(second.engagement).toMatchObject({ play: 2, path: 'personal', dates: { workshop_1: '2027-01-12', workshop_2: '2027-01-19', pilot_start: '2027-02-01' }, cohort: { size: 8 } });
    expect(second.engagement.attendees).toHaveLength(3);
  });

  it('refuses people\'s contact details and a scenario that does not exist', async () => {
    expect(await code(t, 'set_engagement', { workshop_id: workshop, attendees: ['jane.doe@woodgrove.example'] })).toBe('VALIDATION_FAILED');
    expect(await code(t, 'set_engagement', { workshop_id: workshop, scenario_id: 'no-such-scenario' })).toBe('NOT_FOUND');
  });

  it('gives the discovery kit and the question sets, made from the canvas', async () => {
    const bank = await ok(t, 'get_question_bank', { workshop_id: workshop });
    expect(bank.persona).toBe('Third-party risk analyst');
    expect(bank.kit.steps_from).toBe('workshop');
    expect(bank.kit.steps.map((s: { step: string }) => s.step)).toEqual(canvas().steps);
    expect(bank.kit.steps[0].probes).toHaveLength(6);
    expect(bank.kit.kpis[0]).toMatchObject({ name: 'days to complete enhanced due diligence', today: '10 days', goal: '3 days', basis: 'case' });
    expect(bank.kit.tests).toEqual(canvas().tests);
    expect(Object.keys(bank.questions)).toEqual(['sponsor', 'workshop1', 'open', 'settle', 'pilot']);
    expect(bank.questions.workshop1.map((s: { minutes: number }) => s.minutes).reduce((a: number, b: number) => a + b, 0)).toBe(175);
    const some = await ok(t, 'get_question_bank', { workshop_id: workshop, sets: ['sponsor'] });
    expect(Object.keys(some.questions)).toEqual(['sponsor']);
    expect(some.questions.sponsor.length).toBeGreaterThanOrEqual(8);
  });

  it('suggests what to ask next from the running notes, without a model', async () => {
    const empty = await ok(t, 'next_questions', { workshop_id: workshop, notes: '' });
    expect(empty.next).toHaveLength(3);
    const notes = 'Receive the onboarding request: it takes about 2 days because the analyst re-keys the request into the supplier master record.';
    const after = await ok(t, 'next_questions', { workshop_id: workshop, notes, limit: 5 });
    const first = after.steps.find((s: { step: string }) => s.step === 'Receive the onboarding request');
    expect(first).toMatchObject({ mentioned: true });
    expect(first.answered).toEqual(expect.arrayContaining(['how long', 'why so long', 'files and systems']));
    expect(after.next.some((q: { step?: string }) => q.step === 'Pull the supplier record and screening results')).toBe(true);
  });

  it('plans the pilot from the engagement, then takes the results and the use', async () => {
    const plan = await ok(t, 'plan_pilot', { workshop_id: workshop, weeks: 6 });
    expect(plan.pilot).toMatchObject({ start: '2027-02-01', weeks: 6, readout: '2027-03-15', cohort: { size: 8, user_type: 'Third-party risk analyst' }, budget_owner_role: 'Chief Procurement Officer' });
    expect(plan.pilot.checkins).toEqual(['2027-02-08', '2027-02-15', '2027-02-22', '2027-03-01', '2027-03-08']);
    expect(plan.hypothesis).toContain('8 × Third-party risk analyst');
    expect(plan.finops.map((g: { group: string }) => g.group)).toEqual(['Billing', 'Set-up', 'Tracking']);
    const lead = plan.pilot.kpis[0].name;
    const later = await ok(t, 'plan_pilot', { workshop_id: workshop, kpis: [{ name: lead, actual: '4 days' }], usage: { active_users: 7, focused_runs: 60, credits_used: 1200, credits_budget: 5000 }, agreed: true });
    expect(later.pilot.kpis[0]).toMatchObject({ name: lead, actual: '4 days', baseline: plan.pilot.kpis[0].baseline });
    expect(later.pilot.usage).toMatchObject({ active_users: 7, focused_runs: 60 });
    expect(later.pilot.agreed_at).toEqual(expect.any(String));
    expect(await code(t, 'plan_pilot', { workshop_id: workshop, scope: 'Call jane.doe@woodgrove.example' })).toBe('VALIDATION_FAILED');
  });

  it('makes the pilot deck and the account plan without a model, and keeps the account plan internal', { timeout: 180_000 }, async () => {
    const pilot = await job(t, 'create_presentation', { workshop_id: workshop, style: 'pilot', variant: 'customer' });
    expect(pilot.status, JSON.stringify(pilot.error)).toBe('succeeded');
    expect(pilot.result.artifact.file_name).toMatch(/Pilot plan \(RS-[A-Z2-7]{6}\)\.pptx$/);
    expect(pilot.result.artifact.audience).toBe('customer');
    expect(pilot.result.film).toBeUndefined();
    const account = await job(t, 'create_presentation', { workshop_id: workshop, style: 'account_plan', variant: 'customer' });
    expect(account.status, JSON.stringify(account.error)).toBe('succeeded');
    expect(account.result.artifact.audience).toBe('internal');
    expect(account.result.artifact.file_name).toMatch(/Sponsor prep/);
  });
});
