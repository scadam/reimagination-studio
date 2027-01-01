import { randomUUID } from 'node:crypto';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deckText } from '../deck/render';
import { mcpConfig } from './config';
import { artifactFile, artifactZip, b64, call, evidenceBatch, job, newKeys, ok, personToken, prepareEnvironment, serveJwks, userOf } from './testing';

prepareEnvironment();
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const code = async (token: string, name: string, args: Record<string, unknown>) => (await call(token, name, args)).structuredContent.error?.code as string | undefined;

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterAll(() => vi.unstubAllGlobals());

/** A process and a workshop with evidence, analysed in full with web research asked for. */
async function analysed(token: string, customer: string): Promise<string> {
  const proc = await ok(token, 'create_customer_process', { customer_name: customer, process_name: 'Supplier onboarding and enhanced due diligence' });
  const ws = await ok(token, 'create_workshop', { process_id: proc.process_id, title: 'Working session' });
  await ok(token, 'add_evidence', { workshop_id: ws.workshop_id, items: await evidenceBatch() });
  const done = await job(token, 'analyse_workshop', { workshop_id: ws.workshop_id, web_research: true });
  expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
  return ws.workshop_id;
}

describe('contract 2.1.0: the case and the diagnosis', () => {
  it('reads the case in figures, each movement with its mechanism, and the diagnosis behind it', { timeout: 300_000 }, async () => {
    const t = person('case-reader');
    const id = await analysed(t, 'Epsilon Bank (case test)');
    const w = await ok(t, 'get_workshop', { workshop_id: id, include: ['case', 'diagnosis'] });
    expect(w.evidence).toBeUndefined();
    const c = w.case;
    expect(c.currency).toEqual(expect.any(String));
    expect(c.outcomes.length).toBeGreaterThan(0);
    for (const o of c.outcomes) expect(o.movement, o.name).toContain('→');
    // The demo analysis sizes "accepted at first review" from its mechanism: share of the shortfall × effect of the redesign.
    const sized = c.outcomes.find((o: { share_percent?: number }) => o.share_percent !== undefined);
    expect(sized).toMatchObject({ share_percent: 75, effect_percent: 85, why: expect.any(String), sizing: expect.stringContaining('×') });
    expect(c.cost.working.length).toBeGreaterThan(0);
    expect(c.open).toMatchObject({ no_money: expect.any(Array), no_mechanism: expect.any(Array) });
    const d = w.diagnosis;
    expect(d.problems.length).toBeGreaterThan(0);
    for (const p of d.problems) {
      expect(['observed', 'statement', 'calculated', 'hypothesis', 'assumption']).toContain(p.evidence);
      expect(['remove', 'prevent', 'delegate', 'prepare', 'keep', 'control']).toContain(p.redesign);
    }
    expect(d.controls.length).toBeGreaterThan(0);
  });

  it('reviews the case in a job, and refuses one with no case yet', { timeout: 300_000 }, async () => {
    const t = person('case-reviewer');
    const id = await analysed(t, 'Zeta Retail (case test)');
    const done = await job(t, 'review_case', { workshop_id: id });
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    expect(done.kind).toBe('case_review');
    expect(done.result.note).toMatch(/demo mode/);
    expect(done.result.changed).toEqual([]);
    expect(done.result.case.outcomes.length).toBeGreaterThan(0);
    expect(done.result.changed).toEqual(expect.any(Array));

    const proc = await ok(t, 'create_customer_process', { customer_name: 'Eta Foods (case test)', process_name: 'Month-end close' });
    const empty = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Not analysed' });
    const refused = await job(t, 'review_case', { workshop_id: empty.workshop_id });
    expect(refused).toMatchObject({ status: 'failed', error: { code: 'NOT_READY' } });
  });
});

describe('contract 2.12.0: the cost and benefit brought up to date from Cowork', () => {
  it('adjusts the case in a job, and in demo mode says nothing changed', { timeout: 300_000 }, async () => {
    const t = person('case-adjuster');
    const status = await ok(t, 'get_studio_status');
    expect(status.capabilities).toContain('case_adjust');
    const id = await analysed(t, 'Theta Insurance (case test)');
    const done = await job(t, 'adjust_case', { workshop_id: id, instruction: 'The team is six advisers; the operations lead gave the figure.' });
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    expect(done.kind).toBe('case_adjust');
    expect(done.result.note).toMatch(/demo mode/);
    expect(done.result.changed).toEqual([]);
    expect(done.result.case.outcomes.length).toBeGreaterThan(0);
  });

  it('refuses an empty instruction or one with contact details at once, and a workshop with no case in the job', { timeout: 300_000 }, async () => {
    const t = person('case-adjust-refused');
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Iota Energy (case test)', process_name: 'Outage reporting' });
    const empty = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Not analysed' });
    expect(await code(t, 'adjust_case', { workshop_id: empty.workshop_id, instruction: '   ' })).toBe('VALIDATION_FAILED');
    expect(await code(t, 'adjust_case', { workshop_id: empty.workshop_id, instruction: 'Ask jo.bloggs@contoso.com for the baseline.' })).toBe('VALIDATION_FAILED');
    const refused = await job(t, 'adjust_case', { workshop_id: empty.workshop_id, instruction: 'The team is six advisers.' });
    expect(refused).toMatchObject({ status: 'failed', error: { code: 'NOT_READY' } });
  });
});

describe('contract 2.4.0: the demo pack, made from the design', () => {
  it('does not start a customer-only build or return a placeholder if the movie service is unavailable', async () => {
    const t = person('customer-only-no-film');
    const customer_name = 'Fabrikam Manufacturing';
    vi.stubEnv('STUDIO_FILMS', '0');
    try {
      expect(await code(t, 'build_customer_demo', { customer_name })).toBe('FEATURE_DISABLED');
      expect((await ok(t, 'find_customer_processes', { customer_name })).processes).toEqual([]);
      expect((await ok(t, 'list_jobs')).jobs).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('creates no placeholder when both movie attempts fail and keeps the workshop available for recovery', { timeout: 300_000 }, async () => {
    const t = person('customer-only-render-error');
    const film = await import('../film/render');
    vi.spyOn(film, 'filmAvailable').mockReturnValue({ ok: true });
    const draw = vi.spyOn(film, 'renderFilmVideo').mockRejectedValue(new Error('Renderer unavailable.'));
    try {
      const done = await job(t, 'build_customer_demo', { customer_name: 'Fabrikam Manufacturing' });
      expect(done).toMatchObject({ status: 'failed', error: { code: 'NOT_READY', message: 'Renderer unavailable.', remediation: expect.stringContaining('Keep this workshop') } });
      expect(draw).toHaveBeenCalledTimes(2);
      const w = await ok(t, 'get_workshop', { workshop_id: done.workshop_id });
      expect(w.artifacts).toEqual([]);
      expect(w.suggestions.skills[0].status).toBe('forged');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('builds from just an organisation\'s name in one job, retrying only a failed movie, without changing a previous workshop', { timeout: 300_000 }, async () => {
    const t = person('customer-only');
    const customer_name = 'Fabrikam Manufacturing';
    const old = await ok(t, 'create_customer_process', { customer_name, process_name: 'Account plan' });
    const prior = await ok(t, 'create_workshop', { process_id: old.process_id, title: 'Existing plan' });
    const film = await import('../film/render');
    const clip = Buffer.from('test-only-film-bytes');
    vi.spyOn(film, 'filmAvailable').mockReturnValue({ ok: true });
    const draw = vi.spyOn(film, 'renderFilmVideo').mockRejectedValueOnce(new Error('temporary render failure')).mockResolvedValue(clip);
    vi.spyOn(film, 'filmPart').mockResolvedValue(Buffer.from('poster'));
    try {
      const args = { customer_name, client_request_id: randomUUID() };
      const result = await job(t, 'build_customer_demo', args);
      expect(result.status, JSON.stringify(result.error)).toBe('succeeded');
      expect((await ok(t, 'build_customer_demo', args)).job_id).toBe(result.job_id);
      expect(draw).toHaveBeenCalledTimes(2);
      const pack = result.result;
      expect(pack.workshop_id).not.toBe(prior.workshop_id);
      expect(result.workshop_id).toBe(pack.workshop_id);
      expect(pack).toMatchObject({
        reference: { skill: expect.any(String), persona: expect.any(String), illustrative: true },
        deck: { kind: 'presentation' }, film: { status: 'made', embedded_in_deck: true },
        plugin: { kind: 'cowork_plugin', validation: { passed: true, errors: [] } }, demo_documents: { kind: 'demo_documents' },
      });
      expect(pack).not.toHaveProperty('video');
      const w = await ok(t, 'get_workshop', { workshop_id: pack.workshop_id });
      expect(w).toMatchObject({ stage: 'pre_workshop', analysis: { process_maps: true, outcome_case: true } });
      expect(w.evidence).toHaveLength(1);
      expect(w.evidence[0].file_name).toMatch(/^Reference scenario/);
      expect([w.goal?.confirmed_at, w.today_confirmed_at, w.pilot]).toEqual([undefined, undefined, undefined]);
      expect((await ok(t, 'get_workshop', { workshop_id: prior.workshop_id })).artifacts).toEqual([]);
      expect((await ok(t, 'list_jobs', { workshop_id: pack.workshop_id })).jobs).toHaveLength(1);
      const deck = await artifactFile(t, pack.deck.artifact_id);
      const text = await deckText(deck);
      expect(text).toContain('Demo (sample data)');
      expect(text).not.toMatch(/what we heard|told us|team's own material|notes from the room|what (you|they) have shared|led by Not yet named|Help withs/i);
      const zip = await JSZip.loadAsync(deck);
      expect(await zip.file(/^ppt\/media\/.+\.mp4$/)[0]?.async('nodebuffer')).toEqual(clip);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('resumes a pre-workshop refusal from the saved map and brief, without signing off the example or the pilot', { timeout: 300_000 }, async () => {
    const t = person('demo-retry');
    const plan = await ok(t, 'prepare_cowork_demo', { customer_name: 'Fabrikam', skill: 'board-and-committee-papers' });
    const proc = await ok(t, 'create_customer_process', { customer_name: plan.customer.customer_name, process_name: plan.brief_inputs.process });
    const { workshop_id } = await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Board papers demo', persona: plan.customer.persona_role, stage: plan.customer.stage });
    const brief = 'Proposed example: each month a secretary checks the papers against the agenda and prepares a pack with missing items flagged for the Chair. Synthetic files only. Pilot owner, baseline and date to confirm.';
    const added = await ok(t, 'add_evidence', { workshop_id, items: [
      { file_name: 'Brief.md', file: b64(brief), classification: 'general', kind: 'solution_brief' },
      { file_name: plan.evidence_file.file_name, file: b64(plan.evidence_file.content), classification: 'general', kind: 'document' },
    ] });
    expect(added.accepted, JSON.stringify(added.results)).toBe(2);
    const goal = await job(t, 'set_goal', { workshop_id, draft: true });
    expect(goal.result.review_text).toContain(goal.result.goal.outcome);
    const analysis = { workshop_id, depth: 'full', web_research: false };
    const today = await job(t, 'analyse_workshop', { ...analysis, scope: 'today', client_request_id: randomUUID() });
    expect(today.result.review_text).toContain(today.result.as_is_steps.join(' → '));

    // A completed design on the old Studio was a saved no-skill decision, not a failed job.
    const { updateWorkshop } = await import('../data');
    await updateWorkshop(await userOf('demo-retry'), workshop_id, (w) => {
      w.analysedAt = w.todayAt;
      w.analysisDepth = 'full';
      w.qualification = { route: 'clarify', reason: 'Pilot owner, measure and date unconfirmed.', next: 'Hold Workshop 1.' };
    });
    expect(await code(t, 'produce_demo', { workshop_id, scope: 'interactive' })).toBe('NOT_READY');
    const retry = await job(t, 'analyse_workshop', { ...analysis, scope: 'design', client_request_id: randomUUID() });
    expect(retry.status, JSON.stringify(retry.error)).toBe('succeeded');
    expect(retry.result).toMatchObject({ process_maps: true, outcome_case: true });
    const w = await ok(t, 'get_workshop', { workshop_id, include: ['analysis', 'evidence'] });
    expect(w.analysis.as_is_steps).toEqual(today.result.as_is_steps);
    expect(w.today_at).toBe(today.result.today_at);
    expect(w.evidence).toHaveLength(2);
    expect([w.qualification, w.goal.confirmed_at, w.today_confirmed_at, w.pilot]).toEqual([undefined, undefined, undefined, undefined]);
    expect((await job(t, 'review_case', { workshop_id, web_research: false })).status).toBe('succeeded');
    expect((await job(t, 'forge_skills', { workshop_id })).status).toBe('succeeded');
    vi.stubEnv('STUDIO_FILMS', '0');
    try {
      const pack = await job(t, 'produce_demo', { workshop_id, scope: 'interactive' });
      expect(pack.status, JSON.stringify(pack.error)).toBe('succeeded');
      const { deck, plugin, demo_documents, design } = pack.result;
      expect(plugin.validation.passed).toBe(true);
      expect((await artifactZip(t, plugin.artifact_id)).file(/\/SKILL\.md$/).length).toBeGreaterThan(0);
      const samples = await artifactZip(t, demo_documents.artifact_id);
      for (const document of design.documents) expect(samples.file(document.file_name)).not.toBeNull();
      expect(await deckText(await artifactFile(t, deck.artifact_id))).toContain(design.steps[0].prompt);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('says what this Studio can make, and refuses a workshop that is not ready', { timeout: 300_000 }, async () => {
    const t = person('pack-checker');
    const status = await ok(t, 'get_studio_status');
    expect(status.capabilities).toEqual(expect.arrayContaining(['web_research', 'case_review', 'diagnosis', 'demo_production']));
    const f = status.features.demo_production;
    expect(f).toMatchObject({ film: expect.any(Boolean), busy: false, runs_per_day: expect.any(Number) });
    expect(f).not.toHaveProperty('recording');
    expect(f).not.toHaveProperty('last_sign_in');
    if (!f.film) expect(f.film_reason).toEqual(expect.any(String));
    const id = await analysed(t, 'Theta Health (pack test)');
    // Analysed but nothing forged: the plugin would carry nothing.
    expect(await code(t, 'produce_demo', { workshop_id: id })).toBe('NOT_READY');
    const design = await ok(t, 'get_demo_design', { workshop_id: id });
    expect(design).toMatchObject({ status: 'not_designed', web_url: expect.stringContaining(`/w/${id}`) });
  });

  it('designs the demo once and makes the deck, the plugin and the documents from it, saying why when there is no movie', { timeout: 400_000 }, async () => {
    const before = process.env.STUDIO_FILMS;
    process.env.STUDIO_FILMS = '0';
    try {
      const t = person('producer');
      const id = await analysed(t, 'Iota Insurance (pack test)');
      expect((await job(t, 'forge_skills', { workshop_id: id })).status).toBe('succeeded');
      // Older plugins still send the 2.1.0 options: they are accepted and ignored.
      const made = await job(t, 'produce_demo', { workshop_id: id, sizzle_video: true, demo_recording: true, theme: 'dark', music: 'calm' });
      expect(made.status, JSON.stringify(made.error)).toBe('succeeded');
      const r = made.result;
      expect(r).not.toHaveProperty('sizzle_video');
      expect(r).not.toHaveProperty('demo_video');
      expect(r.film).toEqual({ status: 'skipped', reason: 'Movies are switched off on this Studio.', embedded_in_deck: false });
      expect(r.plugin).toMatchObject({ plugin_version: '1.0.0', validation: { passed: true }, download_url: expect.any(String) });
      expect(r.demo_documents).toMatchObject({ kind: 'demo_documents', mime_type: 'application/zip', file_name: expect.stringMatching(/Demonstration documents \(RS-[A-Z2-7]{6}\)\.zip$/), download_url: expect.any(String) });
      expect(r.deck).toMatchObject({ kind: 'presentation', download_url: expect.any(String) });
      const d = r.design;
      expect(d).toMatchObject({ status: 'designed', version: 1, language: 'en-GB', matches_workshop: true, film: { status: 'not_drawn' } });
      expect(d.steps.length).toBeGreaterThanOrEqual(3);
      expect(d.documents.length).toBeGreaterThanOrEqual(2);
      expect(d.narration.length).toBeGreaterThanOrEqual(6);
      expect(d.planted_issue).toMatchObject({ document: expect.any(String), caught_at_step: expect.any(Number) });
      // Everything agrees: each step's documents are the design's, and the deck carries every prompt in full in its notes.
      const files = d.documents.map((x: { file_name: string }) => x.file_name);
      for (const s of d.steps) for (const f of s.documents) expect(files).toContain(f);
      const pptx = await artifactFile(t, r.deck.artifact_id);
      const text = await deckText(pptx);
      for (const s of d.steps) expect(text).toContain(s.prompt);
      expect(Object.keys((await JSZip.loadAsync(pptx)).files).filter((f) => f.endsWith('.mp4'))).toEqual([]);
      // The documents' zip holds the design's documents, each named as the prompts name it.
      const zip = await artifactZip(t, r.demo_documents.artifact_id);
      expect(Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort()).toEqual([...files].sort());

      // The design reads back the same, and hands over the documents again on request.
      const read = await ok(t, 'get_demo_design', { workshop_id: id, documents: true });
      expect(read.steps).toEqual(d.steps);
      expect(read.documents_zip).toMatchObject({ kind: 'demo_documents', download_url: expect.any(String) });
      expect((await ok(t, 'get_demo_design', { workshop_id: id })).documents_zip).toBeUndefined();

      // Made again: a new plugin version, the same design while the workshop is unchanged; designed afresh when asked.
      const again = (await job(t, 'produce_demo', { workshop_id: id })).result;
      expect(again.plugin.plugin_version).toBe('1.0.1');
      expect(again.design.version).toBe(1);
      const fresh = (await job(t, 'produce_demo', { workshop_id: id, redesign: true })).result;
      expect(fresh.design.version).toBe(2);
    } finally {
      if (before === undefined) delete process.env.STUDIO_FILMS; else process.env.STUDIO_FILMS = before;
    }
  });

  it('counts packs against a daily allowance per person', { timeout: 60_000 }, async () => {
    const user = await userOf('allowance');
    const { claimRun, runsLeft, ProductionLimit } = await import('../production');
    const { productionConfig } = await import('../production/config');
    const cfg = { ...productionConfig(), dailyRuns: 2 };
    expect(await runsLeft(user, cfg)).toBe(2);
    expect(await claimRun(user, cfg)).toBe(1);
    expect(await claimRun(user, cfg)).toBe(0);
    await expect(claimRun(user, cfg)).rejects.toBeInstanceOf(ProductionLimit);
    expect(await runsLeft(user, cfg)).toBe(0);
    // A new day starts again.
    expect(await claimRun(user, cfg, '2999-01-01')).toBe(1);
  });
});

describe('contract 2.7.0: what the demo is grounded in, and packs of different sizes', () => {
  it('reads the grounding and the practice gaps, and makes only what the scope asks for, with no skills for the movie and the deck', { timeout: 400_000 }, async () => {
    const before = process.env.STUDIO_FILMS;
    process.env.STUDIO_FILMS = '0';
    try {
      const t = person('scoper');
      const id = await analysed(t, 'Kappa Utilities (scope test)');
      // Demo mode runs no research, so the grounding a live analysis keeps is laid in as the analysis would.
      const { updateWorkshop } = await import('../data');
      await updateWorkshop(await userOf('scoper'), id, (w) => {
        w.grounding = {
          primerId: 'pr_test', locale: 'en-GB', at: new Date().toISOString(), reused: false, approved: false,
          primer: {
            process: 'Supplier onboarding and due diligence', aliases: [], industry: 'utilities', region: 'United Kingdom', summary: 'How suppliers are checked before they are paid.',
            stages: [{ name: 'Request', what: 'A buyer asks for a new supplier.', who: 'Buyer', outputs: ['Request'] }], roles: [], terms: [], rules: [], data: [], practices: [], measures: [],
            sources: [{ title: 'Supplier due diligence guidance', publisher: 'A regulator', authority: 'regulator', url: 'https://example.gov.uk/guidance' }],
          },
        };
        if (w.diagnosis) w.diagnosis.practices = [{ id: 'pg1', practice: 'Screen sanctions before payment', today: 'Screened after the first order.', why: 'A payment could reach a sanctioned party.', change: 'Cowork screens at intake.', source: 'A regulator', evidence: 'statement', steps: [] }];
      });
      const w = await ok(t, 'get_workshop', { workshop_id: id, include: ['grounding', 'diagnosis'] });
      expect(w.grounding).toMatchObject({ process: 'Supplier onboarding and due diligence', sources: [{ authority: 'regulator', url: 'https://example.gov.uk/guidance' }] });
      expect(w.diagnosis.practice_gaps).toEqual([expect.objectContaining({ practice: 'Screen sanctions before payment', source: 'A regulator' })]);
      expect(w.case).toBeUndefined();

      // The film and the deck need only the analysis: no plugin, no documents.
      const deck = await job(t, 'produce_demo', { workshop_id: id, scope: 'video_deck' });
      expect(deck.status, JSON.stringify(deck.error)).toBe('succeeded');
      expect(deck.result).toMatchObject({ scope: 'video_deck', deck: { kind: 'presentation' }, film: { status: 'skipped' } });
      for (const part of ['plugin', 'demo_documents', 'video']) expect(deck.result).not.toHaveProperty(part);
      // A live demo adds the documents; with no skills forged there is still no plugin.
      const live = await job(t, 'produce_demo', { workshop_id: id, scope: 'interactive' });
      expect(live.status, JSON.stringify(live.error)).toBe('succeeded');
      expect(live.result).toMatchObject({ scope: 'interactive', demo_documents: { kind: 'demo_documents' } });
      expect(live.result).not.toHaveProperty('plugin');
      // The whole pack still needs the skills its plugin carries.
      expect(await code(t, 'produce_demo', { workshop_id: id, scope: 'full' })).toBe('NOT_READY');
    } finally {
      if (before === undefined) delete process.env.STUDIO_FILMS; else process.env.STUDIO_FILMS = before;
    }
  });
});
