import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { normaliseCase } from '../case';
import { tFor } from '../i18n/catalogs';
import { AGENT_REFUSED } from '../identity/autopilot';
import { RELEASES } from '../whats-new';
import { mcpConfig } from './config';
import { artifactZip, call, evidenceBatch, job, mint, newKeys, ok, personToken, prepareEnvironment, serveJwks, userOf } from './testing';

prepareEnvironment();
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const fail = async (token: string, name: string, args: Record<string, unknown> = {}) =>
  (await call(token, name, args)).structuredContent.error as { code: string; message: string; remediation?: string } | undefined;

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterEach(() => { delete process.env.STUDIO_AUTOPILOT; });
afterAll(() => vi.unstubAllGlobals());

/** A process and a workshop, with nothing in it yet. */
async function workshopFor(token: string, customer: string): Promise<string> {
  const proc = await ok(token, 'create_customer_process', { customer_name: customer, process_name: 'Supplier onboarding and enhanced due diligence' });
  return (await ok(token, 'create_workshop', { process_id: proc.process_id, title: 'Working session' })).workshop_id;
}

/** A process and a workshop with evidence, not analysed yet. */
async function withEvidence(token: string, customer: string): Promise<string> {
  const id = await workshopFor(token, customer);
  await ok(token, 'add_evidence', { workshop_id: id, items: await evidenceBatch() });
  return id;
}

async function analysed(token: string, customer: string): Promise<string> {
  const id = await withEvidence(token, customer);
  const done = await job(token, 'analyse_workshop', { workshop_id: id });
  expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
  return id;
}

describe('contract 2.17.0: what is new, and the goal of the session', () => {
  it('says what is new in the person\'s language, and offers Autopilot pairing only when it is on', async () => {
    const t = person('news-reader');
    const s = await ok(t, 'get_studio_status');
    expect(s.capabilities).toEqual(expect.arrayContaining(['guided_analysis', 'goal', 'film_styles', 'film_languages', 'app_package', 'pipeline']));
    expect(s.capabilities).not.toContain('autopilot_pairing');
    // The newest release comes first, in the person's language (British English until they choose another).
    const en = tFor('en-GB');
    expect(s.whats_new[0]).toEqual({ id: RELEASES[0].id, version: RELEASES[0].version, title: en(RELEASES[0].title), points: RELEASES[0].points.map((k) => en(k)) });
    expect(s.whats_new[0].title).not.toMatch(/^whatsNew\./);
    process.env.STUDIO_AUTOPILOT = 'on';
    expect((await ok(t, 'get_studio_status')).capabilities).toContain('autopilot_pairing');
  });

  it('sets the goal field by field, confirms it, drafts it in a job, and shows it with the stages', { timeout: 120_000 }, async () => {
    const t = person('goal-setter');
    const id = await withEvidence(t, 'Goal Bank (goal test)');
    const set = await ok(t, 'set_goal', {
      workshop_id: id, objective: 'Agree how supplier checks work today.', agenda: [{ minutes: 20, item: 'Today' }, { item: '' }], minutes: 60,
      attendees: 'Third-party risk analyst, risk lead', expect: ['Screening results are copied by hand'],
    });
    expect(set).toEqual({
      workshop_id: id, web_url: expect.stringContaining(`/w/${id}?tab=goal`), next_step: expect.stringContaining('confirm true'),
      review_text: expect.stringContaining('Agree how supplier checks work today.'),
      goal: { objective: 'Agree how supplier checks work today.', agenda: [{ minutes: 20, item: 'Today' }], minutes: 60, attendees: 'Third-party risk analyst, risk lead', expect: ['Screening results are copied by hand'] },
    });
    const agreed = await ok(t, 'set_goal', { workshop_id: id, confirm: true });
    expect(agreed.goal.confirmed_at).toEqual(expect.any(String));
    expect(agreed).not.toHaveProperty('next_step');
    expect(agreed).not.toHaveProperty('review_text');
    // Who attends can change without a new agreement; a new objective needs one.
    expect((await ok(t, 'set_goal', { workshop_id: id, attendees: 'Risk analysts' })).goal.confirmed_at).toBe(agreed.goal.confirmed_at);
    expect((await ok(t, 'set_goal', { workshop_id: id, objective: 'Agree the new way.' })).goal).not.toHaveProperty('confirmed_at');
    expect((await fail(t, 'set_goal', { workshop_id: id, draft: true, confirm: true }))?.code).toBe('VALIDATION_FAILED');
    expect((await fail(t, 'set_goal', { workshop_id: id, attendees: 'Ask jo.bloggs@contoso.com' }))?.code).toBe('VALIDATION_FAILED');

    const drafted = await job(t, 'set_goal', { workshop_id: id, draft: true, minutes: 45 });
    expect(drafted, JSON.stringify(drafted.error)).toMatchObject({ status: 'succeeded', kind: 'goal' });
    expect(drafted.result).toMatchObject({ workshop_id: id, goal: { objective: expect.any(String), minutes: 45 }, next_step: expect.any(String) });
    expect(drafted.result.goal.agenda.length).toBeGreaterThan(2);
    const w = await ok(t, 'get_workshop', { workshop_id: id, include: ['links'] });
    expect(w.goal).toEqual(drafted.result.goal);
    expect(w.stages).toEqual({ done: { goal: false, evidence: true, today: false, design: false, build: false, demo: false }, next: 'today' });
    expect((await fail(t, 'get_workshop', { workshop_id: id, include: ['goal'] }))?.code).toBe('VALIDATION_FAILED');
  });
});

describe('contract 2.18.0: the goal leads with what success looks like', () => {
  const outcome = 'Every amended contract is billed right the first time, and nobody chases billing errors at month end.';
  const errors = { name: 'Contracts billed wrong', today: 'about 6%', target: 'under 1%', by: 'June 2027' };

  it('lists goal_outcome', async () => {
    const s = await ok(person('outcome-reader'), 'get_studio_status');
    expect(s.contract_version).toBe('2.20.0');
    expect(s.capabilities).toContain('goal_outcome');
  });

  it('keeps the outcome and up to three measures within the limits, each list replacing the one before', { timeout: 120_000 }, async () => {
    const t = person('outcome-setter');
    const id = await workshopFor(t, 'Outcome Bank (outcome test)');
    // Ideas alone are nothing to agree: the answer asks what success looks like, and confirming needs the outcome.
    const ideas = await ok(t, 'set_goal', { workshop_id: id, expect: ['Amendments are billed by hand'] });
    expect(ideas.next_step).toContain('what success looks like');
    expect(await fail(t, 'set_goal', { workshop_id: id, confirm: true })).toMatchObject({ code: 'VALIDATION_FAILED', message: 'Write the outcome first.', remediation: expect.stringContaining('outcome') });

    const set = await ok(t, 'set_goal', { workshop_id: id, outcome, measures: [errors, { name: 'Days to bill an amendment', target: '2' }] });
    expect(set).toMatchObject({ next_step: expect.stringContaining('confirm true'), web_url: expect.stringContaining('?tab=goal') });
    expect(set.review_text).toContain('Contracts billed wrong: today about 6%, target under 1%, by June 2027');
    expect(set.review_text).toContain('Days to bill an amendment: target 2');
    expect(set.goal).toEqual({ outcome, measures: [errors, { name: 'Days to bill an amendment', target: '2' }], objective: '', agenda: [], expect: ['Amendments are billed by hand'] });
    // The list given replaces the one before; a row with no name yet is not shown, and an empty list clears it.
    expect((await ok(t, 'set_goal', { workshop_id: id, measures: [{ name: '' }, errors] })).goal.measures).toEqual([errors]);
    expect((await ok(t, 'set_goal', { workshop_id: id, measures: [] })).goal).not.toHaveProperty('measures');
    expect((await ok(t, 'get_workshop', { workshop_id: id, include: ['links'] })).goal).toEqual({ outcome, objective: '', agenda: [], expect: ['Amendments are billed by hand'] });

    for (const wrong of [
      { outcome: 'x'.repeat(401) }, { measures: [errors, errors, errors, errors] }, { measures: [{ today: 'about 6%' }] }, { measures: [{ name: 'x'.repeat(81) }] },
      { measures: [{ name: 'Errors', target: 'x'.repeat(41) }] }, { measures: [{ name: 'Errors', owner: 'Billing lead' }] },
      { measures: [{ name: 'Errors', today: 'ask 0161 496 0000' }] }, { outcome: 'Ask jo.bloggs@contoso.com' },
    ]) {
      expect((await fail(t, 'set_goal', { workshop_id: id, ...wrong }))?.code, JSON.stringify(wrong)).toBe('VALIDATION_FAILED');
    }
  });

  it('is confirmed with the outcome, needs confirming again when a measure changes or a draft replaces it, and still takes an older client\'s objective', { timeout: 120_000 }, async () => {
    const t = person('outcome-agreer');
    const id = await workshopFor(t, 'Outcome Insurance (agreement test)');
    await ok(t, 'set_goal', { workshop_id: id, outcome, measures: [errors] });
    const agreed = await ok(t, 'set_goal', { workshop_id: id, confirm: true });
    expect(agreed.goal).toMatchObject({ outcome, measures: [errors], confirmed_at: expect.any(String) });
    expect(agreed).not.toHaveProperty('next_step');
    // The ideas and who attends change without a new agreement; the measures are part of what the organisation agreed.
    expect((await ok(t, 'set_goal', { workshop_id: id, expect: ['Amendments wait for a credit note'], attendees: 'Billing lead' })).goal.confirmed_at).toBe(agreed.goal.confirmed_at);
    const changed = await ok(t, 'set_goal', { workshop_id: id, measures: [{ ...errors, target: 'under 2%' }] });
    expect(changed.goal).not.toHaveProperty('confirmed_at');
    expect(changed.next_step).toContain('confirm true');
    expect((await ok(t, 'get_workshop', { workshop_id: id, include: ['links'] })).goal).toEqual(changed.goal);

    // The draft writes the outcome, the measures and the session plan anew, and keeps the ideas, for the user to confirm again.
    await ok(t, 'set_goal', { workshop_id: id, confirm: true });
    const drafted = await job(t, 'set_goal', { workshop_id: id, draft: true });
    expect(drafted, JSON.stringify(drafted.error)).toMatchObject({ status: 'succeeded', kind: 'goal' });
    const goal = drafted.result.goal;
    expect(goal).toMatchObject({ outcome: expect.any(String), objective: expect.any(String), expect: ['Amendments wait for a credit note'] });
    expect(goal.measures.length).toBeGreaterThan(0);
    expect(goal.measures.every((m: { name: string }) => m.name)).toBe(true);
    expect(goal).not.toHaveProperty('confirmed_at');
    expect(drafted.result.review_text).toContain(goal.outcome);
    for (const measure of goal.measures) expect(drafted.result.review_text).toContain(measure.name);
    expect(drafted.result.review_text).toContain(drafted.result.web_url);
    expect(drafted.result.next_step).toContain('confirm true');

    // A client from before 2.18.0 sends an objective and no outcome, and confirms it as before.
    const older = await workshopFor(t, 'Outcome Retail (older client)');
    await ok(t, 'set_goal', { workshop_id: older, objective: 'Agree how supplier checks work today.' });
    expect((await ok(t, 'set_goal', { workshop_id: older, confirm: true })).goal).toEqual({ objective: 'Agree how supplier checks work today.', agenda: [], confirmed_at: expect.any(String) });
  });
});

describe('contract 2.17.0: the analysis in steps', () => {
  it('draws today for the user to check, then makes the new way once they confirm it', { timeout: 300_000 }, async () => {
    const t = person('step-analyst');
    const id = await withEvidence(t, 'Step Insurance (guided test)');
    expect((await fail(t, 'analyse_workshop', { workshop_id: id, depth: 'quick', scope: 'today' }))?.code).toBe('VALIDATION_FAILED');
    expect((await fail(t, 'analyse_workshop', { workshop_id: id, scope: 'today', confirm_today: true }))?.code).toBe('VALIDATION_FAILED');
    expect(await fail(t, 'analyse_workshop', { workshop_id: id, scope: 'design' })).toMatchObject({ code: 'NOT_READY', remediation: expect.stringContaining('scope today') });

    const today = await job(t, 'analyse_workshop', { workshop_id: id, scope: 'today' });
    expect(today.status, JSON.stringify(today.error)).toBe('succeeded');
    expect(today.result).toMatchObject({ scope: 'today', as_is_steps: expect.arrayContaining([expect.any(String)]), web_url: expect.stringContaining('?tab=today'), next_step: expect.stringContaining('confirm_today') });
    expect(today.result.review_text).toContain(today.result.as_is_steps.join(' → '));
    expect(today.result.review_text).toContain(today.result.web_url);
    const drawn = await ok(t, 'get_workshop', { workshop_id: id, include: ['analysis'] });
    expect(drawn).toMatchObject({ status: 'new', today_at: expect.any(String), analysis: { status: 'today', as_is_steps: today.result.as_is_steps }, stages: { done: { today: false, design: false } } });
    expect(drawn.analysis.review_text).toBe(today.result.review_text);
    expect(drawn).not.toHaveProperty('today_confirmed_at');

    const design = await job(t, 'analyse_workshop', { workshop_id: id, scope: 'design', confirm_today: true });
    expect(design.status, JSON.stringify(design.error)).toBe('succeeded');
    expect(design.result).toMatchObject({ scope: 'design', process_maps: true });
    const made = await ok(t, 'get_workshop', { workshop_id: id, include: ['analysis'] });
    expect(made).toMatchObject({ status: 'analysed', today_confirmed_at: expect.any(String), analysis: { status: 'analysed' }, stages: { done: { today: true, design: true } } });
  });
});

describe('contract 2.17.0: where the work runs, and the movie', () => {
  it('labels evidence without shipping it, then adds only an approved logo to one named skill', { timeout: 180_000 }, async () => {
    const t = person('asset-seller');
    const id = await analysed(t, 'Synthetic Asset Example');
    const image = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#2464b4' } }).png().toBuffer();
    const item = { kind: 'document', classification: 'non_business' };
    const added = await ok(t, 'add_evidence', { workshop_id: id, items: [
      { ...item, file: image.toString('base64'), file_name: 'mark.png', purpose: 'logo' },
      { ...item, file: Buffer.from('Field,Value\nAmount,24').toString('base64'), file_name: 'accepted.csv', purpose: 'output' },
    ] });
    const [logo, output] = added.results.map((r: { evidence_id: string }) => r.evidence_id);
    const work = await ok(t, 'get_workshop', { workshop_id: id, include: ['suggestions', 'evidence'] });
    expect(work.evidence).toEqual(expect.arrayContaining([expect.objectContaining({ purpose: 'logo', evidence_id: logo }), expect.objectContaining({ purpose: 'output', evidence_id: output })]));
    const request = { workshop_id: id, approved_asset_ids: [logo] };
    expect((await fail(t, 'forge_skills', request))?.code).toBe('VALIDATION_FAILED');
    const suggestion_ids = [work.suggestions.skills[0].suggestion_id];
    const wrong = await job(t, 'forge_skills', { ...request, suggestion_ids, approved_asset_ids: [output] });
    expect(wrong.status).toBe('failed');
    const made = await job(t, 'forge_skills', { ...request, suggestion_ids });
    expect(made.status, JSON.stringify(made.error)).toBe('succeeded');
    const pack = await job(t, 'export_cowork_plugin', { workshop_id: id, audience: 'internal', version: '1.0.0' });
    const zip = await artifactZip(t, pack.result.artifact.artifact_id);
    const file = Object.keys(zip.files).find((key) => key.endsWith('/assets/logo-mark.png'));
    expect(file).toBeTruthy();
    expect(Object.keys(zip.files).some((key) => key.endsWith('/accepted.csv'))).toBe(false);
    expect(await zip.file(file!.replace('assets/logo-mark.png', 'SKILL.md'))!.async('string')).toContain('assets/logo-mark.png');
  });

  it('forges a skill for an Autopilot, leaves a plan that is an app to its package, and makes the package', { timeout: 300_000 }, async () => {
    const t = person('target-builder');
    const id = await analysed(t, 'Target Retail (targets test)');
    const plans = (await ok(t, 'get_workshop', { workshop_id: id, include: ['suggestions'] })).suggestions.skills as { suggestion_id: string; name: string; routing: string }[];
    expect(plans.length).toBeGreaterThan(1);
    for (const p of plans) expect(['cowork', 'autopilot', 'cmr', 'app']).toContain(p.routing);
    const [first, second] = plans;
    const { setRouting } = await import('../planned');
    await setRouting(await userOf('target-builder'), id, second.suggestion_id, 'cmr');

    const apps = await job(t, 'forge_skills', { workshop_id: id, suggestion_ids: [second.suggestion_id] });
    expect(apps.result).toEqual({ forged: [], failed: [], kept: [], apps: [{ suggestion_id: second.suggestion_id, name: second.name, next_step: expect.stringContaining('export_app_package') }] });
    const autopilot = await job(t, 'forge_skills', { workshop_id: id, suggestion_ids: [first.suggestion_id], target: 'autopilot' });
    expect(autopilot.status, JSON.stringify(autopilot.error)).toBe('succeeded');
    expect(autopilot.result.forged).toEqual([expect.objectContaining({ suggestion_id: first.suggestion_id, target: 'autopilot' })]);

    const pack = await ok(t, 'export_app_package', { workshop_id: id, plan_id: second.suggestion_id });
    expect(pack).toMatchObject({
      workshop_id: id, plan: { plan_id: second.suggestion_id }, next_step: expect.stringContaining('prompt.md'),
      artifact: { kind: 'app_package', destination: 'customer_tenant', file_name: expect.stringMatching(/App package \(RS-[A-Z2-7]{6}\)\.zip$/), download_url: expect.any(String) },
    });
    expect(Object.keys((await artifactZip(t, pack.artifact.artifact_id)).files)).toEqual(expect.arrayContaining(['README.md', 'app-brief.md', 'prompt.md']));
    expect((await fail(t, 'export_app_package', { workshop_id: id, plan_id: first.suggestion_id }))?.code).toBe('VALIDATION_FAILED');
    expect((await fail(t, 'export_app_package', { workshop_id: id, plan_id: 's_none' }))?.code).toBe('NOT_FOUND');
    const listed = (await ok(t, 'list_artifacts', { workshop_id: id })).artifacts as { artifact_id: string; destination: string }[];
    expect(listed.find((a) => a.artifact_id === pack.artifact.artifact_id)?.destination).toBe('customer_tenant');
  });

  it('makes the movie in the style asked for, and says why a version in another language was not made', { timeout: 300_000 }, async () => {
    const before = process.env.STUDIO_FILMS;
    process.env.STUDIO_FILMS = '0';
    try {
      const t = person('film-stylist');
      const id = await analysed(t, 'Movie Utilities');
      const made = await job(t, 'produce_demo', { workshop_id: id, scope: 'video_deck', film_style: 'presales', film_languages: ['en-GB', 'de-DE'] });
      expect(made.status, JSON.stringify(made.error)).toBe('succeeded');
      expect(made.result).toMatchObject({ film_style: 'presales', design: { film: { style: 'presales' } } });
      expect(made.result.film_languages).toEqual([
        { language: 'en-GB', status: 'skipped', reason: 'The movie is in British English already.' },
        { language: 'de-DE', status: 'skipped', reason: 'Movies are switched off on this Studio.' },
      ]);
    } finally {
      if (before === undefined) delete process.env.STUDIO_FILMS; else process.env.STUDIO_FILMS = before;
    }
  });
});

describe('contract 2.17.0: the pipeline for the CRM', () => {
  const fig = (value: number) => ({ value, basis: 'assumption' as const });

  it('shows the proposal beside what the CRM holds, approves only what was shown, records each write, and gives the Excel sheet', { timeout: 120_000 }, async () => {
    const t = person('pipeline-seller');
    const none = await withEvidence(t, 'Pipeline Bank (no case)');
    expect((await fail(t, 'record_pipeline_result', { workshop_id: none, results: [] }))?.code).toBe('NOT_READY');
    const id = await withEvidence(t, 'Pipeline Bank (pipeline test)');
    const { updateWorkshop } = await import('../data');
    await updateWorkshop(await userOf('pipeline-seller'), id, (w) => {
      w.case = normaliseCase({ currency: 'USD', work: { perMonth: fig(600), people: fig(6) }, cost: { pricePerCredit: fig(0.01), run: { low: fig(100), high: fig(200) }, runsPerItem: fig(1) }, rollout: { start: '2027-01', ramp: 0, waves: [{ id: 'pilot', name: 'Pilot', users: 6, start: 1 }] } });
    });

    // Before any approval, no results gives the sheet: the app's Excel button, or no CRM tool connected.
    const sheet = await ok(t, 'record_pipeline_result', { workshop_id: id, results: [] });
    expect(sheet).toMatchObject({ excel_needed: true, excel: { kind: 'report', destination: 'you', mime_type: expect.stringContaining('spreadsheetml'), download_url: expect.any(String) } });

    const existing = { opportunities: [], milestones: [{ number: '7-0000000001', name: 'Board papers', due: '2027-03-31', monthly: 4000, status: 'On Track' }] };
    const shown = await call(t, 'get_pipeline_proposal', { workshop_id: id, existing });
    const p = shown.structuredContent;
    expect(p).toMatchObject({ app: 'studio-pipeline', workshop_id: id, existing_from: 'crm', counts: { new: 2 }, lines: [{ kind: 'opportunity', state: 'new' }, { kind: 'milestone', state: 'new' }] });
    expect(p.existing).toEqual([expect.objectContaining({ kind: 'milestone', number: '7-0000000001', name: 'Board papers' })]);
    expect(shown.content[0].text).toContain(`"I approve pipeline proposal ${p.proposal_id}"`);
    expect(shown.content[0].text).toContain('approve_pipeline_proposal');

    expect((await fail(t, 'approve_pipeline_proposal', { workshop_id: id, proposal_id: 'p_0000000000000000', existing }))?.code).toBe('CONFLICT');
    const approved = await ok(t, 'approve_pipeline_proposal', { workshop_id: id, proposal_id: p.proposal_id, existing });
    expect(approved.to_do.map((o: { kind: string }) => o.kind)).toEqual(['opportunity', 'milestone']);
    expect(approved.next_step).toContain('record_pipeline_result');
    const [opportunity, milestone] = approved.to_do;

    // An opportunity number is kept as the record's number, and the milestone then goes under that opportunity.
    const first = await ok(t, 'record_pipeline_result', { workshop_id: id, results: [{ key: opportunity.key, state: 'committed', crm_id: '7-ABCDEFGHIJ' }] });
    expect(first.counts).toEqual({ committed: 1, unresolved: 0, outstanding: 1 });
    expect(first.to_do).toEqual([expect.objectContaining({ key: milestone.key, parent: { number: '7-ABCDEFGHIJ' } })]);
    expect(first.next_step).toContain('to_do');
    const unclear = await ok(t, 'record_pipeline_result', { workshop_id: id, results: [{ key: milestone.key, state: 'unknown' }] });
    expect(unclear).toMatchObject({ counts: { committed: 1, unresolved: 1, outstanding: 0 }, excel_needed: true, excel: { kind: 'report', build_tag: sheet.excel.build_tag } });
    expect(unclear.excel.version).toBeGreaterThan(sheet.excel.version);
    expect(unclear.operations.find((o: { key: string }) => o.key === milestone.key)).toMatchObject({ state: 'unresolved', error: expect.stringContaining('Read the CRM again') });
    // One sheet a workshop: each new version replaces the one before in the lists.
    const sheets = ((await ok(t, 'list_artifacts', { workshop_id: id })).artifacts as { artifact_id: string; kind: string }[]).filter((a) => a.kind === 'report');
    expect(sheets.map((a) => a.artifact_id)).toEqual([unclear.excel.artifact_id]);
  });
});

describe('contract 2.17.0: an Autopilot paired with its owner', () => {
  const AGENT_APP = 'aaaaaaaa-0000-4000-8000-000000000001';
  /** An Autopilot's token as its own user account gets it (Entra Agent ID). */
  const agentToken = (oid: string) => mint(keys, {
    oid, azp: AGENT_APP, idtyp: 'user', xms_act_fct: '11', xms_sub_fct: '13', name: 'Olive’s Autopilot', preferred_username: 'autopilot-olive@contoso.com',
    email: undefined, xms_edov: undefined,
  });

  it('refuses every tool until the Autopilot is paired, then works in its owner\'s workspace, never approving or recording pipeline writes', { timeout: 120_000 }, async () => {
    process.env.STUDIO_AUTOPILOT = 'on';
    const owner = person('autopilot-owner');
    const proc = await ok(owner, 'create_customer_process', { customer_name: 'Owner Bank (autopilot test)', process_name: 'Claims triage' });
    const w = await ok(owner, 'create_workshop', { process_id: proc.process_id, title: 'Claims triage' });
    const agent = agentToken('autopilot-agent');

    expect(await fail(agent, 'get_studio_status')).toMatchObject({ code: 'FORBIDDEN', remediation: expect.stringContaining('pair_autopilot') });
    expect((await fail(agent, 'get_workshop', { workshop_id: w.workshop_id }))?.code).toBe('FORBIDDEN');
    expect((await fail(agent, 'pair_autopilot', { code: 'ABCD-EFGH' }))?.code).toBe('VALIDATION_FAILED');
    const { startPairing } = await import('../identity/autopilot');
    const { code } = await startPairing(await userOf('autopilot-owner'));
    expect(await ok(agent, 'pair_autopilot', { code })).toEqual({ paired: true, owner: 'autopilot-owner', next_step: expect.stringContaining('get_studio_status') });

    expect((await ok(agent, 'get_workshop', { workshop_id: w.workshop_id })).workshop_id).toBe(w.workshop_id);
    expect((await ok(agent, 'set_goal', { workshop_id: w.workshop_id, objective: 'Agree how claims are triaged.' })).goal.objective).toBe('Agree how claims are triaged.');
    expect(await fail(agent, 'approve_pipeline_proposal', { workshop_id: w.workshop_id, proposal_id: 'p_0000000000000000' })).toMatchObject({ code: 'FORBIDDEN', message: AGENT_REFUSED });
    expect(await fail(agent, 'record_pipeline_result', { workshop_id: w.workshop_id, results: [] })).toMatchObject({ code: 'FORBIDDEN', message: AGENT_REFUSED });
    // A person has nothing to pair.
    expect((await fail(owner, 'pair_autopilot', { code }))?.code).toBe('FORBIDDEN');
  });

  it('answers FEATURE_DISABLED to pair_autopilot when Autopilot is off', async () => {
    expect((await fail(person('autopilot-off'), 'pair_autopilot', { code: 'ABCD-EFGH' }))?.code).toBe('FEATURE_DISABLED');
  });
});
