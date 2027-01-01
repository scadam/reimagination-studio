// Conformance scenarios: each one plays a skill that drives Reimagination Studio from Copilot Cowork, against the Studio's /api/mcp
// endpoint, and checks that the Studio gives the skill what it needs. Scenarios run in order and share state; a scenario whose prerequisite failed
// is skipped. Writes create test records only (organisation names end in "(conformance)" unless you override them).
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { McpClient, type CallResult } from './mcp-client.ts';
import { isZip, readZip } from './zip.ts';
import { png } from './png.ts';

/** How a check or a scenario came out: passed, failed, passed with a warning, or skipped. */
export type Level = 'pass' | 'fail' | 'warn' | 'skip';
/** One check within a scenario, with what was seen when it did not pass. */
export type Check = { name: string; status: Level; detail?: string };
/** One scenario's outcome: the skills it plays, its checks and their overall result, and its time in milliseconds. */
export type ScenarioResult = { id: string; title: string; skills: string[]; status: Level; checks: Check[]; ms: number };

/** The test organisation the scenarios work on: its name, account number, CRM opportunity and engagement ID when given, industry and segment. */
export type Account = { customer_name: string; tpid: number; msx_opportunity_number?: string; engagement_hub_id?: string; industry: string; segment: 'enterprise' | 'smec' };

/** How to run the scenarios: the clients (a seller, a curator, a second person), what to include, the accounts, the waits, the contract. */
export type Options = {
  client: McpClient;
  curator?: McpClient;
  secondUser?: McpClient;
  readOnly?: boolean;
  includeLimits?: boolean;
  includeStop?: boolean;
  account: Account;
  smecAccounts: { customer_name: string; tpid: number }[];
  maxPollSeconds: number;
  jobTimeoutSeconds: number;
  contract: { contract_version: string; tools: any[] };
  kitVersion: string;
  log?: (s: string) => void;
};

/** The capabilities get_studio_status must report for the skills to work (checked in S0). */
export const REQUIRED_CAPABILITIES = ['account_links', 'task_canvases', 'quick_analysis', 'storyline', 'customer_exports', 'build_tags', 'task_finder',
  'scenario_library', 'personalise_batch', 'job_listing', 'artifact_lookup', 'demo_hosting', 'outcomes'];
const TAG = /^RS-[A-Z2-7]{6}$/;
const DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const err = (r: CallResult) => `${r.structured?.error?.code ?? r.code ?? 'error'}: ${r.structured?.error?.message ?? ''}`.trim();

/** A task canvas for the test account (supplier enhanced due diligence), as the skills send it to create_workshop and add_evidence. */
export function canvas(account: Account) {
  return {
    title: 'Enhanced due diligence pack for a new supplier', persona_role: 'Third-party risk analyst',
    steps: ['Receive the onboarding request', 'Pull the supplier record and screening results', 'Check the policy checklist', 'Draft the due diligence pack', 'Send for review by the third-party risk lead'],
    sources: ['supplier master record', 'sanctions screening result', 'due diligence checklist'],
    output: 'a due diligence pack reviewed by the third-party risk lead', frequency: 'weekly', runners: 40, designers: 2,
    measure: { name: 'days to complete enhanced due diligence', unit: 'days', baseline: 10, target: 3, basis: `Rounded figure from the ${account.industry.toLowerCase()} workshop, to be confirmed` },
    budget_owner_role: 'Chief Procurement Officer',
    tests: { suits_cowork: 'met', has_number: 'likely', has_budget_owner: 'likely', designed_by_few_run_by_many: 'met' },
  };
}

class Ctx {
  checks: Check[] = [];
  o: Options;
  constructor(o: Options) { this.o = o; }
  check(name: string, cond: boolean, detail = '', level: Level = 'fail') { this.checks.push({ name, status: cond ? 'pass' : level, detail: cond ? undefined : detail }); return cond; }
  warn(name: string, detail: string) { this.checks.push({ name, status: 'warn', detail }); }
  skip(name: string, detail: string) { this.checks.push({ name, status: 'skip', detail }); }
  async call(tool: string, args: Record<string, unknown> = {}, c: McpClient = this.o.client) { return c.call(tool, args); }
  // Starts a job and polls get_job, honouring poll_after_seconds up to the configured cap.
  async job(tool: string, args: Record<string, unknown>, c: McpClient = this.o.client): Promise<{ start: CallResult; job?: any }> {
    const start = await c.call(tool, args);
    if (start.isError || !start.structured?.job_id) return { start };
    const t0 = Date.now();
    let j = start.structured;
    while (Date.now() - t0 < this.o.jobTimeoutSeconds * 1000) {
      if (['succeeded', 'failed', 'cancelled'].includes(j.status)) return { start, job: j };
      await sleep(Math.max(200, Math.min(j.poll_after_seconds ?? 5, this.o.maxPollSeconds) * 1000));
      const r = await c.call('get_job', { job_id: start.structured.job_id });
      if (r.isError) return { start, job: { status: 'failed', error: r.structured?.error } };
      j = r.structured;
    }
    return { start, job: { ...j, status: 'timed_out' } };
  }
}

type State = {
  runStart: string; status?: any; processId?: string; workshopId?: string; serverId?: string; endpoint?: string; endpointCalled?: boolean;
  deckCustomer?: any; plugin?: any; jobIds: string[]; personalised?: any[]; scenarioId?: string;
};

type Scenario = { id: string; title: string; skills: string[]; write: boolean; needs?: (s: State) => string | undefined; run: (c: Ctx, s: State) => Promise<void> };

function compareContract(c: Ctx, tools: any[], positions: boolean) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  for (const want of c.o.contract.tools) {
    const got = byName.get(want.name);
    // Only a Studio that keeps account positions offers this one (contract 2.9.0).
    if (!got && want.name === 'set_account_position' && !positions) { c.skip(`tool ${want.name} is listed`, 'This Studio keeps no account positions.'); continue; }
    if (!c.check(`tool ${want.name} is listed`, !!got, 'Missing from tools/list.')) continue;
    const a = got.annotations ?? {};
    c.check(`${want.name}: safety annotations match`, a.readOnlyHint === want.annotations.readOnlyHint && a.destructiveHint === want.annotations.destructiveHint,
      `readOnlyHint ${a.readOnlyHint}, destructiveHint ${a.destructiveHint}; the contract says ${want.annotations.readOnlyHint} and ${want.annotations.destructiveHint}.`);
    const gp = got.inputSchema?.properties ?? {}, wp = want.inputSchema.properties ?? {};
    const missing = Object.keys(wp).filter((k) => !(k in gp));
    c.check(`${want.name}: accepts every contract input`, missing.length === 0, `Missing inputs: ${missing.join(', ')}.`);
    const extraRequired = (got.inputSchema?.required ?? []).filter((k: string) => !(want.inputSchema.required ?? []).includes(k));
    c.check(`${want.name}: requires nothing the skills do not send`, extraRequired.length === 0, `Also requires: ${extraRequired.join(', ')}.`);
    const narrowed: string[] = [];
    const enums = (w: any, g: any, path: string) => {
      if (!w || !g) return;
      if (w.enum && g.enum) for (const v of w.enum) if (!g.enum.includes(v)) narrowed.push(`${path}=${v}`);
      for (const [k, sub] of Object.entries(w.properties ?? {})) enums(sub, g.properties?.[k], `${path}.${k}`);
      if (w.items) enums(w.items, g.items, `${path}[]`);
    };
    enums(want.inputSchema, got.inputSchema, want.name);
    c.check(`${want.name}: accepts every contract value`, narrowed.length === 0, `Values not accepted: ${narrowed.join(', ')}.`);
    c.check(`${want.name}: description within 1,024 characters`, (got.description ?? '').length <= 1024, `${(got.description ?? '').length} characters.`);
  }
  const extra = tools.filter((t) => !c.o.contract.tools.some((w: any) => w.name === t.name)).map((t) => t.name);
  if (extra.length) c.warn('tools outside the contract', extra.join(', '));
}

async function callDemoEndpoint(url: string): Promise<{ ok: boolean; status: number; tools?: number; detail?: string }> {
  try {
    const post = (body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    const init = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'conformance', version: '2.0.0' } } });
    if (init.status !== 200) return { ok: false, status: init.status };
    const list = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const text = await list.text();
    const m = text.match(/\{[\s\S]*\}/);
    const body = m ? JSON.parse(m[0]) : {};
    return { ok: list.status === 200, status: list.status, tools: body?.result?.tools?.length ?? 0 };
  } catch (e) {
    return { ok: false, status: 0, detail: String((e as Error).message ?? e) };
  }
}

function slotPng(w: number, h: number) {
  const W = Math.max(16, Math.min(1600, w)), H = Math.max(16, Math.min(1600, h));
  return png(W, H, (x, y) => [0xf4 - Math.round((x / W) * 0x6e), 0x36 + Math.round((y / H) * 0x2b), 0x4c + Math.round((x / W) * 0x79), 255]);
}

/** The scenarios S0 to S14 in the order they run, each playing one or more skills; later ones build on what earlier ones made. */
export const SCENARIOS: Scenario[] = [
  { id: 'S0', title: 'Contract, sign-in and status', skills: ['all skills'], write: false, async run(c, s) {
    const init = await c.o.client.initialize();
    c.check('initialize answers with a supported protocol', ['2025-06-18', '2025-03-26'].includes(init.protocolVersion), `Protocol ${init.protocolVersion}.`);
    c.check('server gives instructions to the agent', typeof init.instructions === 'string' && init.instructions.length > 0, 'No instructions in initialize.', 'warn');
    const listed = await c.o.client.listTools();
    const st = await c.call('get_studio_status');
    if (!c.check('get_studio_status answers', !st.isError, err(st))) return;
    s.status = st.structured;
    const major = Number(String(st.structured.contract_version ?? '1').split('.')[0]);
    c.check('contract version is 2 or later', major >= 2, `Reported ${st.structured.contract_version ?? 'none'}.`);
    const caps: string[] = st.structured.capabilities ?? [];
    compareContract(c, listed, caps.includes('account_position'));
    const lack = REQUIRED_CAPABILITIES.filter((x) => !caps.includes(x));
    c.check('all capabilities the skills need are switched on', lack.length === 0, `Missing: ${lack.join(', ')}.`);
    c.check('GitHub Copilot connection is connected', st.structured.github?.status === 'connected', `Status ${st.structured.github?.status}. Connect at ${st.structured.github?.connect_url}.`);
    c.check('quotas are reported', typeof st.structured.quotas?.concurrent_jobs === 'number', 'No quotas in get_studio_status.', 'warn');
    c.check('a batch of 50 accounts is allowed', (st.structured.limits?.max_accounts_per_personalise ?? 0) >= 50, `Limit ${st.structured.limits?.max_accounts_per_personalise}.`, 'warn');
    if (caps.includes('studio_setup')) {
      // Contract 2.6.0: the setup card opens with the person's connection, models and choices, and saves a choice as it was.
      c.check('get_studio_status says whether setup is needed', typeof st.structured.setup?.needed === 'boolean' && st.structured.setup.needed === (st.structured.github?.status !== 'connected'), JSON.stringify(st.structured.setup ?? {}));
      const up = await c.call('set_up_studio', {});
      const s = up.structured;
      c.check('set_up_studio opens the card with the setup', !up.isError && s?.app === 'studio-setup' && typeof s.github?.connect_url === 'string' && Array.isArray(s.models), err(up));
      c.check('the setup fits the 64 KiB Cowork pushes to an app', JSON.stringify(s ?? {}).length < 64 * 1024, `${JSON.stringify(s ?? {}).length} bytes.`);
      const read = await c.call('get_studio_setup', {});
      c.check('get_studio_setup reads the same setup', !read.isError && read.structured?.github?.status === s?.github?.status, err(read));
      const kept = await c.call('save_studio_setup', { effort: s?.settings?.effort === 'max' ? 'max' : 'balanced' });
      c.check('save_studio_setup saves a choice', !kept.isError && Array.isArray(kept.structured?.saved) && kept.structured.saved.includes('effort'), err(kept));
    } else c.skip('the setup card opens', 'The Studio does not offer setting up from Cowork (contract 2.6.0).');
    if (caps.includes('start_card')) {
      // Contract 2.7.0: the start card shows the ways to start (five; since 2.9.0 eight in two groups, with where the person left off; since
      // 2.14.0 a new workshop and, where the Studio keeps account positions, a new account), each with an example, and whether GitHub Copilot is set up.
      const start = await c.call('show_studio_start', {});
      const g = start.structured;
      c.check('show_studio_start opens the card with the ways to start', !start.isError && g?.app === 'studio-start' && Array.isArray(g.choices) && g.choices.length >= 1
        && g.choices.every((x: { id?: string; example?: string }) => x.id && x.example), err(start));
      if (caps.includes('journey')) c.check('the start card says where the person left off', Array.isArray(g?.resume), JSON.stringify(g ?? {}).slice(0, 200));
      c.check('the start card says whether GitHub Copilot is set up', typeof g?.setup_needed === 'boolean' && typeof g?.github?.status === 'string', JSON.stringify(g ?? {}).slice(0, 200));
    } else c.skip('the start card opens', 'The Studio does not offer the start card (contract 2.7.0).');
  } },

  { id: 'S1', title: 'Weekly account qualification: what exists and which scenario fits', skills: ['account-qualification'], write: false, async run(c) {
    const a = c.o.account;
    const f = await c.call('find_customer_processes', { tpid: a.tpid });
    c.check('find_customer_processes accepts an account number', !f.isError && Array.isArray(f.structured.processes), err(f));
    const none = await c.call('find_customer_processes', {});
    c.check('find_customer_processes refuses an empty search', none.isError, 'An empty search should be refused with VALIDATION_FAILED.', 'warn');
    const sc = await c.call('find_scenarios', { industry: a.industry, segment: a.segment, include_stats: true, limit: 5 });
    if (!c.check('find_scenarios answers', !sc.isError && Array.isArray(sc.structured.scenarios), err(sc))) return;
    if ((c.o.contract.contract_version ?? '').localeCompare('2.7.0', undefined, { numeric: true }) >= 0) {
      // Contract 2.7.0: each result says how closely it fits, with the closest and what to do next, the Cowork scenarios included.
      c.check('find_scenarios says what to do next', typeof sc.structured.next_step === 'string' && sc.structured.next_step.length > 0 && 'best_fit' in sc.structured, JSON.stringify(sc.structured).slice(0, 200));
      c.check('find_scenarios also searches the Cowork industry scenarios', Array.isArray(sc.structured.cowork_scenarios), 'No cowork_scenarios in the answer.');
      const odd = await c.call('find_scenarios', { query: 'zebra husbandry quarterly migration census', include_cowork: true, limit: 3 });
      c.check('a request nothing fits closely says so and offers a new scenario', !odd.isError && odd.structured.best_fit?.fit !== 'close' && /new (scenario of their own|customer-specific scenario)/.test(odd.structured.next_step ?? ''), JSON.stringify(odd.structured ?? {}).slice(0, 300));
    }
    const list = sc.structured.scenarios;
    if (list.length === 0) { c.warn('library has a scenario for the industry', `No ${a.industry} scenario in the library yet.`); return; }
    const x = list[0];
    c.check('scenario carries ID, title and the four tests', !!x.scenario_id && !!x.title && ['suits_cowork', 'has_number', 'has_budget_owner', 'designed_by_few_run_by_many'].every((k) => k in (x.tests ?? {})), JSON.stringify(x).slice(0, 200));
    c.check('scenario lists its reusable artifacts', Array.isArray(x.artifacts) && x.artifacts.length > 0, 'No artifacts on the scenario.');
    c.check('scenario reports its performance', !!x.stats && ['times_used', 'accounts_reached', 'plugin_downloads', 'accounts_with_cowork_use'].every((k) => typeof x.stats[k] === 'number'), 'No stats.');
  } },

  { id: 'S2', title: 'Workshop kit: demo request before the workshop', skills: ['workshop-kit'], write: true, async run(c, s) {
    const a = c.o.account;
    const rid = randomUUID();
    const args = { customer_name: a.customer_name, process_name: 'Supplier onboarding and enhanced due diligence', industry: a.industry, region: 'UK',
      summary: 'Third-party risk analysts assemble enhanced due diligence packs for new suppliers from several systems before a lead reviews them.',
      account: { tpid: a.tpid, ...(a.msx_opportunity_number ? { msx_opportunity_numbers: [a.msx_opportunity_number] } : {}), ...(a.engagement_hub_id ? { engagement_hub_id: a.engagement_hub_id } : {}), segment: a.segment },
      client_request_id: rid };
    const p1 = await c.call('create_customer_process', args);
    if (!c.check('create_customer_process accepts account links', !p1.isError && !!p1.structured.process_id, err(p1))) return;
    const p2 = await c.call('create_customer_process', args);
    c.check('repeating a call with the same client_request_id returns the same process', p2.structured?.process_id === p1.structured.process_id, 'A duplicate was created.');
    s.processId = p1.structured.process_id;
    const w = await c.call('create_workshop', { process_id: s.processId, title: 'Supplier due diligence: Cowork working session', objective: 'Agree the first task, its number and its budget owner',
      persona: 'Third-party risk analyst', stage: 'pre_workshop', kit_version: c.o.kitVersion, task_canvases: [canvas(a)] });
    if (!c.check('create_workshop accepts task canvases and the kit version', !w.isError && !!w.structured.workshop_id, err(w))) return;
    s.workshopId = w.structured.workshop_id;
    const t0 = Date.now();
    const q = await c.job('analyse_workshop', { workshop_id: s.workshopId, depth: 'quick', focus: 'Target Copilot Cowork; the persona is the third-party risk analyst' });
    if (q.start.structured?.job_id) s.jobIds.push(q.start.structured.job_id);
    if (!c.check('quick analysis succeeds', q.job?.status === 'succeeded', q.start.isError ? err(q.start) : `Job ${q.job?.status}: ${JSON.stringify(q.job?.error ?? {})}`)) return;
    c.check('quick analysis finishes within five minutes', Date.now() - t0 < 300_000, `${Math.round((Date.now() - t0) / 1000)} seconds.`, 'warn');
    const v = await c.call('get_workshop', { workshop_id: s.workshopId, include: ['canvases', 'storyline', 'links', 'suggestions', 'analysis'] });
    if (!c.check('get_workshop returns canvases, storyline and links', !v.isError, err(v))) return;
    const sl = v.structured.storyline;
    c.check('storyline has today\'s steps, the Cowork steps and the benefit measure', !!sl && Array.isArray(sl.today_steps) && sl.today_steps.length > 0 && Array.isArray(sl.cowork_steps) && sl.cowork_steps.length > 0 && !!sl.benefit?.measure, JSON.stringify(sl ?? null).slice(0, 200));
    c.check('workshop keeps the account number', v.structured.links?.tpid === a.tpid, `links: ${JSON.stringify(v.structured.links ?? null)}`);
    c.check('workshop keeps the task canvas', (v.structured.canvases ?? []).length >= 1, 'No canvases returned.');
    c.check('analysis suggests at least one skill', (v.structured.suggestions?.skills ?? []).length >= 1, 'No skill suggestions.');
    const d = await c.job('create_presentation', { workshop_id: s.workshopId, style: 'workshop', variant: 'internal', audience: 'The account team' });
    if (d.start.structured?.job_id) s.jobIds.push(d.start.structured.job_id);
    if (!c.check('workshop deck is created', d.job?.status === 'succeeded', d.start.isError ? err(d.start) : `Job ${d.job?.status}`)) return;
    const tag = d.job.result?.build_tag ?? d.job.result?.artifact?.build_tag;
    c.check('deck has a build tag', TAG.test(tag ?? ''), `Tag ${tag}.`);
    c.check('build tag is in the deck file name', !!tag && String(d.job.result?.artifact?.file_name ?? '').includes(tag), `File name ${d.job.result?.artifact?.file_name}.`);
  } },

  { id: 'S3', title: 'Call brief: what has been built for this account', skills: ['call-brief'], write: false, needs: (s) => (s.workshopId ? undefined : 'S2 did not create a workshop'), async run(c, s) {
    const a = c.o.account;
    const f = await c.call('find_customer_processes', { tpid: a.tpid });
    const hit = (f.structured?.processes ?? []).find((x: any) => x.process_id === s.processId);
    c.check('finds the account\'s process by its number', !!hit, err(f));
    c.check('lists the workshop under the process', !!hit && hit.workshops.some((w: any) => w.workshop_id === s.workshopId), 'Workshop not listed.');
    if (a.msx_opportunity_number) {
      const o = await c.call('find_customer_processes', { msx_opportunity_number: a.msx_opportunity_number });
      c.check('finds the process by opportunity number', (o.structured?.processes ?? []).some((x: any) => x.process_id === s.processId), err(o));
    }
    const v = await c.call('get_workshop', { workshop_id: s.workshopId, include: ['storyline'] });
    c.check('storyline is available for the talk track', !!v.structured?.storyline?.title, err(v));
  } },

  { id: 'S4', title: 'Demo build: custom demo, pre-read and scenario plugin', skills: ['demo-build (planned)'], write: true, needs: (s) => (s.workshopId ? undefined : 'S2 did not create a workshop'), async run(c, s) {
    const spec = { name: 'supplier-records', description: 'Synthetic supplier master records and screening results', tools: [{ name: 'search_suppliers' }, { name: 'get_screening_result' }] };
    const ev = await c.call('add_evidence', { workshop_id: s.workshopId, items: [{ file: Buffer.from(JSON.stringify(spec, null, 2)).toString('base64'), file_name: 'supplier-records.mcp.json', kind: 'mcp_specification', classification: 'non_business', description: 'Synthetic MCP server specification' }] });
    c.check('MCP specification is accepted as evidence', !ev.isError && ev.structured.accepted === 1, err(ev));
    const an = await c.job('analyse_workshop', { workshop_id: s.workshopId, depth: 'full' });
    if (an.start.structured?.job_id) s.jobIds.push(an.start.structured.job_id);
    if (!c.check('full analysis succeeds', an.job?.status === 'succeeded', an.start.isError ? err(an.start) : `Job ${an.job?.status}`)) return;
    const caps: string[] = s.status?.capabilities ?? [];
    if (caps.includes('case_review')) {
      // Contract 2.1.0: the case comes back in figures, each movement with its working.
      const rc = await c.job('review_case', { workshop_id: s.workshopId, web_research: false });
      if (rc.start.structured?.job_id) s.jobIds.push(rc.start.structured.job_id);
      c.check('the case is checked and returned in figures', rc.job?.status === 'succeeded' && (rc.job.result?.case?.outcomes ?? []).length > 0, rc.start.isError ? err(rc.start) : `Job ${rc.job?.status}`);
    } else c.skip('the case is checked and returned in figures', 'The Studio does not offer review_case (contract 2.1.0).');
    if (caps.includes('case_adjust')) {
      // Contract 2.12.0: the case brought up to date in plain words. A Studio in demo mode returns it unchanged and says so.
      const ac = await c.job('adjust_case', { workshop_id: s.workshopId, instruction: 'The process runs about 40 times a month; the operations lead gave the figure.' });
      if (ac.start.structured?.job_id) s.jobIds.push(ac.start.structured.job_id);
      const r = ac.job?.result;
      c.check('the case is adjusted in plain words, with a note and what changed', ac.job?.status === 'succeeded' && (r?.case?.outcomes ?? []).length > 0 && typeof r?.note === 'string' && Array.isArray(r?.changed), ac.start.isError ? err(ac.start) : `Job ${ac.job?.status}`);
    } else c.skip('the case is adjusted in plain words, with a note and what changed', 'The Studio does not offer adjust_case (contract 2.12.0).');
    if (caps.includes('monthly_review')) {
      // Contract 2.13.0: the piece of work's monthly review is kept, and the journey shows it.
      const rv = await c.call('record_review', { workshop_id: s.workshopId, status: 'on_track', learnings: 'Recorded by the conformance run.' });
      const jr = await c.call('get_journey', { workshop_id: s.workshopId });
      const mine = (jr.structured?.customers?.[0]?.workshops ?? []).find((w: any) => w.workshop_id === s.workshopId);
      c.check('the monthly review is kept and the journey shows it', !rv.isError && rv.structured?.review?.status === 'on_track' && mine?.review?.status === 'on_track', rv.isError ? err(rv) : JSON.stringify(mine?.review ?? {}));
    } else c.skip('the monthly review is kept and the journey shows it', 'The Studio does not offer record_review (contract 2.13.0).');
    if (caps.includes('evidence_moment')) {
      // Contract 2.14.0: evidence from Workshop 1 moves the team's work on to Workshop 2's real examples.
      const note = Buffer.from('Workshop 1 notes, recorded by the conformance run: roles only.').toString('base64');
      const ew = await c.call('add_evidence', { workshop_id: s.workshopId, moment: 'workshop_1', items: [{ file: note, file_name: 'workshop-1-notes.txt', kind: 'notes', classification: 'non_business', description: 'Workshop 1 notes' }] });
      const jm = await c.call('get_journey', { workshop_id: s.workshopId });
      const w1 = (jm.structured?.customers?.[0]?.workshops ?? []).find((w: any) => w.workshop_id === s.workshopId);
      c.check('evidence from Workshop 1 moves the journey on to Workshop 2', !ew.isError && ew.structured?.accepted === 1 && w1?.current === 'workshop_2' && w1?.next?.skill === 'reimagination-studio-log-work',
        ew.isError ? err(ew) : JSON.stringify({ current: w1?.current, next: w1?.next }));
    } else c.skip('evidence from Workshop 1 moves the journey on to Workshop 2', 'The Studio does not take the evidence moment (contract 2.14.0).');
    const fg = await c.job('forge_skills', { workshop_id: s.workshopId, target: 'cowork' });
    if (fg.start.structured?.job_id) s.jobIds.push(fg.start.structured.job_id);
    if (!c.check('skills are forged', fg.job?.status === 'succeeded' && (fg.job.result?.forged ?? []).length > 0, fg.start.isError ? err(fg.start) : `Job ${fg.job?.status}`)) return;
    const bd = await c.job('build_mcp_servers', { workshop_id: s.workshopId, hosting: 'demo', hosting_days: 30 });
    if (bd.start.structured?.job_id) s.jobIds.push(bd.start.structured.job_id);
    const built = bd.job?.result?.built ?? [];
    if (c.check('a demo-hosted MCP server is built', bd.job?.status === 'succeeded' && built.length > 0, bd.start.isError ? err(bd.start) : `Job ${bd.job?.status}, ${built.length} built.`)) {
      s.serverId = built[0].server_id; s.endpoint = built[0].endpoint_url;
      const exp = Date.parse(built[0].expires_at ?? '');
      c.check('the server reports an expiry about 30 days ahead', Math.abs(exp - (Date.now() + 30 * DAY)) < 2 * DAY, `expires_at ${built[0].expires_at}.`);
      const e = await callDemoEndpoint(s.endpoint!);
      s.endpointCalled = e.ok;
      c.check('the demo endpoint answers MCP without sign-in, as a scenario plugin calls it', e.ok && (e.tools ?? 0) > 0, `HTTP ${e.status}${e.detail ? ', ' + e.detail : ''}.`, 'warn');
    }
    if ((s.status?.capabilities ?? []).includes('demo_production')) {
      // The demo pack: the deck, the plugin and (2.4.0) the demonstration documents, all made from one demo design, or the reason this
      // Studio cannot make one. A 2.1.0 Studio takes the old options; a 2.4.0 Studio accepts and ignores them.
      const v24 = (s.status?.capabilities ?? []).includes('demo_design');
      const pd = await c.job('produce_demo', v24 ? { workshop_id: s.workshopId } : { workshop_id: s.workshopId, sizzle_video: false, demo_recording: false });
      if (pd.start.structured?.job_id) s.jobIds.push(pd.start.structured.job_id);
      const declined = pd.start.isError && ['FEATURE_DISABLED', 'RATE_LIMITED'].includes(pd.start.code ?? '');
      const made = pd.job?.status === 'succeeded' && !!pd.job.result?.deck?.artifact_id;
      c.check('the demo pack is made, or the Studio says why it cannot make one', declined || made, pd.start.isError ? err(pd.start) : `Job ${pd.job?.status}`);
      if (v24 && made) {
        const r = pd.job.result;
        c.check('the pack has the demonstration documents', r.demo_documents?.kind === 'demo_documents' && !!r.demo_documents?.download_url, JSON.stringify(r.demo_documents ?? {}).slice(0, 200));
        c.check('the movie is in the deck, or the pack says why not', r.film?.status === 'made' ? r.film.embedded_in_deck === true : typeof r.film?.reason === 'string', JSON.stringify(r.film ?? {}));
        const steps = r.design?.steps ?? [];
        c.check('the design has the demo flow with every prompt in full', r.design?.status === 'designed' && steps.length >= 3 && steps.every((x: any) => typeof x.prompt === 'string' && x.prompt.length > 20), JSON.stringify(r.design ?? {}).slice(0, 200));
        const gd = await c.call('get_demo_design', { workshop_id: s.workshopId, documents: true });
        c.check('the design reads back the same, with the documents', !gd.isError && JSON.stringify(gd.structured?.steps) === JSON.stringify(steps) && !!gd.structured?.documents_zip?.download_url, err(gd));
      }
    } else c.skip('the demo pack is made, or the Studio says why it cannot make one', 'The Studio does not offer produce_demo (contract 2.1.0).');
    if (s.status?.capabilities?.includes('customer_demo')) {
      const direct = await c.job('build_customer_demo', { customer_name: c.o.account.customer_name });
      if (s.status.features?.demo_production?.film === false) {
        c.check('a name-only demo refuses a placeholder deck when movies are unavailable', direct.start.code === 'FEATURE_DISABLED', err(direct.start));
      } else {
        const pack = direct.job?.result;
        c.check('an organisation name produces the validated plugin, deck with movie and samples together',
          direct.job?.status === 'succeeded' && pack?.plugin?.validation?.passed === true && pack.film?.embedded_in_deck === true &&
          [pack.deck, pack.plugin, pack.demo_documents].every((file) => file?.artifact_id && file.sha256 && file.bytes > 0),
          direct.start.isError ? err(direct.start) : `Job ${direct.job?.status}`);
      }
    }
    if ((s.status?.capabilities ?? []).includes('move_workshop')) {
      // Contract 2.4.0: moving a workshop under the process it is already under changes nothing, and an unknown process is refused.
      const mv = await c.call('move_workshop', { workshop_id: s.workshopId, process_id: s.processId });
      c.check('a workshop moved to its own process stays where it is', !mv.isError && mv.structured?.moved === false && mv.structured?.process_id === s.processId, err(mv));
      const nowhere = await c.call('move_workshop', { workshop_id: s.workshopId, process_id: 'p_doesnotexist0' });
      c.check('a move to a process that does not exist is refused', nowhere.isError && nowhere.code === 'NOT_FOUND', err(nowhere));
    } else c.skip('a workshop moved to its own process stays where it is', 'The Studio does not offer move_workshop (contract 2.4.0).');
    const dk = await c.job('create_presentation', { workshop_id: s.workshopId, style: 'customer_pre_read', variant: 'customer', audience: 'the business sponsor' });
    if (dk.start.structured?.job_id) s.jobIds.push(dk.start.structured.job_id);
    if (c.check('pre-read deck is created', dk.job?.status === 'succeeded', dk.start.isError ? err(dk.start) : `Job ${dk.job?.status}`)) {
      const art = dk.job.result.artifact;
      c.check('pre-read is marked to share and tagged', art?.audience === 'customer' && TAG.test(art?.build_tag ?? ''), JSON.stringify(art ?? {}).slice(0, 200));
      s.deckCustomer = art;
      const slot = (dk.job.result.image_slots ?? [])[0];
      if (slot) {
        const im = await c.call('set_presentation_image', { artifact_id: art.artifact_id, slot_id: slot.slot_id, image: slotPng(slot.width_px, slot.height_px).toString('base64'), alt_text: 'Abstract illustration of documents flowing into one reviewed pack' });
        c.check('generated image is placed in the deck', !im.isError && im.structured.artifact?.version === art.version + 1, err(im));
        c.check('the new deck version keeps its build tag', im.structured?.artifact?.build_tag === art.build_tag, `Tag ${im.structured?.artifact?.build_tag}.`);
        if (!im.isError) s.deckCustomer = im.structured.artifact;
      } else c.warn('deck offers an image slot', 'No image slots returned.');
    }
    const finder = readFileSync(new URL('./fixtures/cowork-task-finder.SKILL.md', import.meta.url));
    const ex = await c.job('export_cowork_plugin', { workshop_id: s.workshopId, audience: 'customer', include_task_finder: true, task_finder_file: finder.toString('base64'), version: '1.0.0' });
    if (ex.start.structured?.job_id) s.jobIds.push(ex.start.structured.job_id);
    if (!c.check('scenario plugin to share is exported', ex.job?.status === 'succeeded', ex.start.isError ? err(ex.start) : `Job ${ex.job?.status}`)) return;
    const r = ex.job.result;
    c.check('plugin passes validation', r.validation?.passed === true, (r.validation?.errors ?? []).join(' '));
    c.check('plugin is confirmed customer-safe', r.validation?.customer_safe === true, (r.validation?.errors ?? []).join(' '));
    c.check('plugin carries a build tag', TAG.test(r.build_tag ?? r.artifact?.build_tag ?? ''), `Tag ${r.build_tag}.`);
    s.plugin = r.artifact;
    let g = await c.call('get_artifact', { artifact_id: r.artifact.artifact_id });
    // Contract 2.11.1: to Copilot Cowork (this client says it is) every file comes in parts, each a ZIP holding it, unless asked for inline.
    if (!g.isError && g.structured?.inline === false && Array.isArray(g.structured?.parts)) {
      c.check('to Copilot Cowork the file is listed in parts, unless it is asked for inline', g.structured.parts.length > 0 && !g.content.some((x: any) => x.type === 'resource'),
        JSON.stringify(g.structured).slice(0, 200));
      g = await c.call('get_artifact', { artifact_id: r.artifact.artifact_id, inline: true });
    }
    const res = g.content.find((x: any) => x.type === 'resource');
    if (!c.check('plugin file is returned inline', !!res?.resource?.blob, err(g))) return;
    if ((s.status?.capabilities ?? []).includes('artifact_parts')) {
      // Contract 2.5.0: a file comes back in parts that join into it, as Copilot Cowork receives one larger than the inline limit.
      const listed = await c.call('get_artifact', { artifact_id: r.artifact.artifact_id, inline: false });
      const parts: any[] = listed.structured?.parts ?? [];
      // Contract 2.10.0: each part comes as a ZIP holding it, because Cowork keeps a ZIP that a connector returns and drops raw bytes.
      const zipped = (s.status?.capabilities ?? []).includes('artifact_parts_zip');
      const pieces: Buffer[] = [];
      let wrapped = 0;
      for (const p of parts) {
        const got = await c.call('get_artifact', { artifact_id: r.artifact.artifact_id, part: p.part });
        const piece = got.content.find((x: any) => x.type === 'resource')?.resource;
        if (!piece?.blob) continue;
        const raw = Buffer.from(piece.blob, 'base64');
        if (!zipped) { pieces.push(raw); continue; }
        const entries = isZip(raw) ? [...readZip(raw).values()] : [];
        if (piece.mimeType === 'application/zip' && entries.length === 1) { wrapped++; pieces.push(entries[0]!()); }
      }
      const joined = createHash('sha256').update(Buffer.concat(pieces)).digest('hex');
      c.check('a file comes back in parts that join into it', !listed.isError && parts.length > 0 && pieces.length === parts.length && joined === r.artifact.sha256,
        listed.isError ? err(listed) : `${pieces.length} of ${parts.length} parts.`);
      if (zipped) c.check('each part comes as a ZIP holding it, which Copilot Cowork keeps', parts.length > 0 && wrapped === parts.length, `${wrapped} of ${parts.length} parts were ZIPs of one entry.`);
      else c.skip('each part comes as a ZIP holding it, which Copilot Cowork keeps', 'The Studio sends parts as raw bytes (before contract 2.10.0).');
    } else c.skip('a file comes back in parts that join into it', 'The Studio does not return files in parts (contract 2.5.0).');
    const zip = readZip(Buffer.from(res.resource.blob, 'base64'));
    const names = [...zip.keys()];
    const manifest = JSON.parse(zip.get('manifest.json')?.().toString('utf8') ?? '{}');
    // Microsoft's documented manifest form is "./skills/<name>" (Build plugins for Copilot Cowork); the form without "./" is accepted too.
    c.check('plugin includes the task finder skill', names.includes('skills/cowork-task-finder/SKILL.md') && (manifest.agentSkills ?? []).some((x: any) => String(x.folder).replace(/^\.\//, '') === 'skills/cowork-task-finder'), names.join(', '));
    c.check('plugin includes installation notes for the organisation\'s administrator', names.some((n) => /^readme-install\.md$/i.test(n)), names.join(', '), 'warn');
    const build = JSON.parse(zip.get('rs-build.json')?.().toString('utf8') ?? 'null');
    c.check('plugin records its build tag', build?.build_tag === (r.build_tag ?? r.artifact.build_tag), JSON.stringify(build));
    c.check('build record holds no internal identifiers', !!build && !('tpid' in build) && !('workshop_id' in build) && !('msx_opportunity_numbers' in build), JSON.stringify(build));
    const text = names.filter((n) => /\.(md|json)$/.test(n)).map((n) => zip.get(n)!().toString('utf8')).join('\n');
    const leaks = [/\b7-[A-Z0-9]{10}\b/.test(text) ? 'an opportunity number' : '', new RegExp(`\\b${c.o.account.tpid}\\b`).test(text) ? 'the account number' : '',
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text.replace(/https?:\/\/\S+/g, '')) ? 'an email address' : ''].filter(Boolean);
    c.check('nothing internal is inside the package to share', leaks.length === 0, `Found ${leaks.join(', ')}.`);
    const dv = await c.call('deliver_artifacts', { artifact_ids: [r.artifact.artifact_id] });
    c.check('optional OneDrive delivery answers or reports FEATURE_DISABLED', !dv.isError || dv.code === 'FEATURE_DISABLED', err(dv));
    const link = g.content.find((x: any) => x.type === 'resource_link')?.uri;
    if (link) {
      try {
        const dl = await fetch(link, { signal: AbortSignal.timeout(15_000) });
        c.check('the short-lived download link works', dl.status === 200 && Buffer.from(await dl.arrayBuffer()).length === r.artifact.bytes, `HTTP ${dl.status}.`);
      } catch (e) { c.warn('the short-lived download link works', String((e as Error).message)); }
    }
    if ((s.status?.capabilities ?? []).includes('skill_import')) {
      // Contract 2.15.0: a skill built with the team in Cowork comes back to the workshop, with the evidence that records it.
      const md = '---\nname: conformance-imported-skill\ndescription: Lists the open supplier checks. Use when asked "which supplier checks are open?".\n---\n\n# Open supplier checks\n\nList the open checks, oldest first.\n';
      const im = await c.call('import_skills', { workshop_id: s.workshopId, file: Buffer.from(md).toString('base64'), file_name: 'SKILL.md' });
      const got = im.structured?.imported?.[0];
      c.check('a skill built in Cowork is imported into the workshop', !im.isError && got?.name === 'conformance-imported-skill' && got?.version >= 1 && typeof im.structured?.evidence_id === 'string',
        im.isError ? err(im) : JSON.stringify(im.structured ?? {}).slice(0, 200));
    } else c.skip('a skill built in Cowork is imported into the workshop', 'The Studio does not offer import_skills (contract 2.15.0).');
  } },

  { id: 'S5', title: 'Signal watcher and outreach: trace a file someone opened to the account', skills: ['signal-watcher', 'outreach'], write: false, needs: (s) => (s.deckCustomer && s.plugin ? undefined : 'S4 did not produce the pack to share'), async run(c, s) {
    const shown = String(s.deckCustomer.file_name).replace(/\.pptx$/i, '');
    const a1 = await c.call('find_artifacts', { file_name: shown });
    const hit = (a1.structured?.artifacts ?? []).find((x: any) => x.build_tag === s.deckCustomer.build_tag);
    c.check('finds the deck from the name shown in a tracking email', !!hit, err(a1));
    c.check('the result carries the account number', hit?.links?.tpid === c.o.account.tpid || hit?.tpid === c.o.account.tpid, JSON.stringify(hit ?? {}).slice(0, 200));
    const renamed = shown.replace(/\s*\(RS-[A-Z2-7]{6}\)/, '');
    const a2 = await c.call('find_artifacts', { file_name: renamed });
    c.check('finds the deck when the tag was removed from the name', (a2.structured?.artifacts ?? []).some((x: any) => x.workshop_id === s.deckCustomer.workshop_id), 'Not found by name without the tag.', 'warn');
    const a3 = await c.call('find_artifacts', { build_tag: s.plugin.build_tag });
    c.check('finds the plugin by build tag', (a3.structured?.artifacts ?? []).some((x: any) => x.kind === 'cowork_plugin'), err(a3));
    const la = await c.call('list_artifacts', { workshop_id: s.deckCustomer.workshop_id });
    const pack = (la.structured?.artifacts ?? []).filter((x: any) => x.audience === 'customer');
    c.check('lists the pack to share for the outreach email, with build tags and links', !la.isError && pack.length >= 2 && pack.every((x: any) => TAG.test(x.build_tag ?? '') && !!x.download_url), err(la));
    const a4 = await c.call('find_artifacts', {});
    c.check('refuses a search with no filter', a4.isError, 'An empty search should be refused.', 'warn');
  } },

  { id: 'S6', title: 'Morning brief: builds since the last brief and demo hosting', skills: ['morning-brief', 'follow-up-tracker'], write: false, needs: (s) => (s.jobIds.length ? undefined : 'no jobs were started'), async run(c, s) {
    const l = await c.call('list_jobs', { since: s.runStart, limit: 50 });
    if (!c.check('list_jobs answers', !l.isError, err(l))) return;
    const jobs = l.structured.jobs ?? [];
    const mine = jobs.filter((j: any) => s.jobIds.includes(j.job_id));
    c.check('lists every job this run started', mine.length === s.jobIds.length, `${mine.length} of ${s.jobIds.length}.`);
    c.check('jobs carry the account for the brief', mine.some((j: any) => j.tpid === c.o.account.tpid || j.customer_name === c.o.account.customer_name), 'No account on the jobs.');
    c.check('the list stays small (results only through get_job)', jobs.every((j: any) => j.result === undefined), 'Results are included in the list.', 'warn');
    const f = await c.call('list_jobs', { status: 'failed', since: s.runStart });
    c.check('list_jobs filters by status', !f.isError && (f.structured.jobs ?? []).every((j: any) => j.status === 'failed'), err(f));
    if (!s.serverId) { c.skip('demo hosting', 'No demo-hosted server was built in S4.'); return; }
    const h = await c.call('get_demo_hosting', { tpid: c.o.account.tpid });
    const srv = (h.structured?.servers ?? []).find((x: any) => x.server_id === s.serverId);
    if (!c.check('get_demo_hosting lists the account\'s server', !!srv, err(h))) return;
    c.check('server is running with an expiry', srv.status === 'running' && !!srv.expires_at, JSON.stringify(srv).slice(0, 200));
    c.check('server lists the build tag of the plugin that uses it', (srv.build_tags ?? []).includes(s.plugin?.build_tag), `Tags ${JSON.stringify(srv.build_tags)}.`);
    if (s.endpointCalled) c.check('calls to the demo server are counted', srv.calls_7d >= 1, `calls_7d ${srv.calls_7d}.`, 'warn');
    const e = await c.call('get_demo_hosting', { expiring_within_days: 45 });
    c.check('filters servers that expire soon', (e.structured?.servers ?? []).some((x: any) => x.server_id === s.serverId), err(e));
  } },

  { id: 'S7', title: 'Meeting capture: confirmed canvases and outcome, without personal data', skills: ['meeting-capture'], write: true, needs: (s) => (s.workshopId ? undefined : 'S2 did not create a workshop'), async run(c, s) {
    const confirmed = { ...canvas(c.o.account), tests: { suits_cowork: 'met', has_number: 'met', has_budget_owner: 'met', designed_by_few_run_by_many: 'met' } };
    const ok = await c.call('add_evidence', { workshop_id: s.workshopId, items: [{ file: Buffer.from(JSON.stringify(confirmed, null, 2)).toString('base64'), file_name: 'task-canvas-confirmed.json', kind: 'task_canvas', classification: 'general', description: 'Task canvas confirmed in the workshop' }] });
    c.check('a confirmed task canvas is accepted', !ok.isError && ok.structured.accepted === 1, err(ok));
    const bad = await c.call('add_evidence', { workshop_id: s.workshopId, items: [{ file: Buffer.from('# Workshop summary\n\nFollow up with the risk lead at risk.lead@contoso.example about the pack.').toString('base64'), file_name: 'workshop-summary.md', kind: 'workshop_summary', classification: 'general' }] });
    c.check('a summary containing an email address is rejected', !bad.isError && bad.structured.rejected === 1, err(bad));
    const ph = await c.call('create_workshop', { process_id: s.processId, title: 'Contact check', task_canvases: [{ title: 'Supplier pack', persona_role: 'Analyst, call +44 20 7946 0000' }] });
    c.check('a canvas containing a telephone number is refused', ph.isError && ph.code === 'VALIDATION_FAILED', `Answer: ${ph.isError ? ph.code : 'accepted'}.`);
    const rid = randomUUID();
    const today = new Date().toISOString().slice(0, 10);
    const o1 = await c.call('record_outcome', { workshop_id: s.workshopId, event: 'canvases_confirmed', date: today, kit_version: c.o.kitVersion, note: 'Four tests met for the first task; budget owner role confirmed.', client_request_id: rid });
    if (!c.check('record_outcome stores the outcome', !o1.isError && !!o1.structured.outcome_id, err(o1))) return;
    const o2 = await c.call('record_outcome', { workshop_id: s.workshopId, event: 'canvases_confirmed', date: today, kit_version: c.o.kitVersion, note: 'Four tests met for the first task; budget owner role confirmed.', client_request_id: rid });
    c.check('repeating record_outcome does not duplicate it', o2.structured?.outcome_id === o1.structured.outcome_id, 'A duplicate outcome was recorded.');
  } },

  { id: 'S8', title: 'Campaign: personalise a library scenario for many accounts', skills: ['portfolio-campaign (planned)'], write: true, async run(c, s) {
    let sc = await c.call('find_scenarios', { segment: 'smec', query: 'stock replenishment', limit: 3 });
    if (!sc.isError && (sc.structured.scenarios ?? []).length === 0) sc = await c.call('find_scenarios', { segment: 'smec', limit: 3 });
    if (!c.check('find_scenarios finds a scenario for the segment', !sc.isError && (sc.structured.scenarios ?? []).length > 0, sc.isError ? err(sc) : 'The library has no scenario for smaller organisations.')) return;
    const scenario = sc.structured.scenarios[0];
    const before = scenario.stats?.times_used ?? 0;
    const accounts = c.o.smecAccounts.map((x) => ({ ...x, segment: 'smec', persona_role: scenario.persona_role ?? 'Operations manager', hook: `Public results show ${x.customer_name.replace(/ \(conformance\)$/, '')} is growing its store network.` }));
    const j = await c.job('personalise_scenario', { scenario_id: scenario.scenario_id, accounts, plugin_version: '1.0.0', client_request_id: randomUUID() });
    if (j.start.structured?.job_id) s.jobIds.push(j.start.structured.job_id);
    if (!c.check('personalise_scenario completes', j.job?.status === 'succeeded', j.start.isError ? err(j.start) : `Job ${j.job?.status}`)) return;
    const done = j.job.result?.accounts ?? [];
    s.personalised = done;
    c.check('every account gets a workshop', done.length === accounts.length, `${done.length} of ${accounts.length}; failed: ${JSON.stringify(j.job.result?.failed ?? [])}`);
    const tags = done.flatMap((x: any) => (x.artifacts ?? []).map((y: any) => y.build_tag));
    c.check('every account gets a pre-read and a plugin', done.every((x: any) => ['presentation', 'cowork_plugin'].every((k) => (x.artifacts ?? []).some((y: any) => y.kind === k))), JSON.stringify(done.map((x: any) => (x.artifacts ?? []).map((y: any) => y.kind))));
    c.check('every artifact has its own build tag', tags.length > 0 && tags.every((t: string) => TAG.test(t)) && new Set(tags).size === tags.length, JSON.stringify(tags));
    c.check('every personalised plugin is customer-safe', done.every((x: any) => (x.artifacts ?? []).filter((y: any) => y.kind === 'cowork_plugin').every((y: any) => y.validation?.passed !== false && y.validation?.customer_safe !== false)), 'A plugin failed validation.');
    const second = done[1];
    const deckTag = second?.artifacts?.find((y: any) => y.kind === 'presentation')?.build_tag;
    if (deckTag) {
      const f = await c.call('find_artifacts', { build_tag: deckTag });
      c.check('a personalised deck traces back to its account', (f.structured?.artifacts ?? []).some((x: any) => x.tpid === second.tpid || x.links?.tpid === second.tpid), err(f));
    }
    const o = await c.call('record_outcome', { workshop_id: done[0].workshop_id, event: 'plugin_downloaded', date: new Date().toISOString().slice(0, 10), note: 'The tracking tool reports the scenario plugin was downloaded.' });
    c.check('a download is recorded against the scenario', !o.isError && (o.structured.scenario_stats?.plugin_downloads ?? 0) >= 1, o.isError ? err(o) : 'No scenario statistics in the answer.', 'warn');
    const again = await c.call('find_scenarios', { segment: 'smec', query: scenario.title, include_stats: true, limit: 5 });
    const now = (again.structured?.scenarios ?? []).find((x: any) => x.scenario_id === scenario.scenario_id);
    c.check('scenario statistics count the new uses', (now?.stats?.times_used ?? 0) >= before + accounts.length, `times_used ${now?.stats?.times_used}, before ${before}.`, 'warn');
  } },

  { id: 'S9', title: 'Scenario library: curators publish a de-identified pack', skills: ['approval-queue (library publication)'], write: true, needs: (s) => (s.plugin ? undefined : 'S4 did not produce a pack to share'), async run(c, s) {
    const args = { workshop_id: s.workshopId, title: 'Supplier enhanced due diligence pack (conformance)', industry: c.o.account.industry, persona_role: 'Third-party risk analyst', segment: 'enterprise',
      summary: 'Cowork assembles the due diligence pack from the supplier record, screening results and checklist for the analyst to review.' };
    if (!(s.status?.roles ?? []).includes('curator')) {
      const no = await c.call('publish_scenario', args);
      c.check('a user who is not a curator cannot publish', no.isError && no.code === 'FORBIDDEN', `Answer: ${no.isError ? no.code : 'published'}.`);
    } else c.skip('a user who is not a curator cannot publish', 'The signed-in user is a curator.');
    if (!c.o.curator) { c.skip('a curator publishes the pack', 'No curator token was given (--curator-token-file).'); return; }
    const named = await c.call('publish_scenario', { ...args, title: `${c.o.account.customer_name} supplier pack` }, c.o.curator);
    c.check('a title that names the organisation is refused', named.isError, 'The library accepted an organisation name in the title.', 'warn');
    const yes = await c.call('publish_scenario', args, c.o.curator);
    if (!c.check('a curator publishes the pack', !yes.isError && !!yes.structured.scenario_id, err(yes))) return;
    s.scenarioId = yes.structured.scenario_id;
    const f = await c.call('find_scenarios', { query: 'supplier enhanced due diligence conformance', industry: c.o.account.industry, limit: 10 });
    const hit = (f.structured?.scenarios ?? []).find((x: any) => x.scenario_id === s.scenarioId);
    c.check('the published scenario can be found by every user', !!hit, err(f));
    c.check('the library copy does not name the organisation', !!hit && !JSON.stringify(hit).includes(c.o.account.customer_name), 'The organisation name appears in the library copy.');
  } },

  { id: 'S10', title: 'Demo hosting: extend, and stop only with approval', skills: ['approval-queue (hosting changes)', 'morning-brief'], write: true, needs: (s) => (s.serverId ? undefined : 'S4 did not build a demo-hosted server'), async run(c, s) {
    const x = await c.call('set_demo_hosting', { server_id: s.serverId, action: 'extend', days: 45, client_request_id: randomUUID() });
    if (c.check('set_demo_hosting extends the server', !x.isError && x.structured.server?.status === 'running', err(x)))
      c.check('the new expiry is about 45 days ahead', Math.abs(Date.parse(x.structured.server.expires_at) - (Date.now() + 45 * DAY)) < 2 * DAY, `expires_at ${x.structured.server.expires_at}.`);
    if (!c.o.includeStop) { c.skip('stopping the server', 'Not requested (--include-stop).'); return; }
    const st = await c.call('set_demo_hosting', { server_id: s.serverId, action: 'stop', client_request_id: randomUUID() });
    c.check('set_demo_hosting stops the server', !st.isError && st.structured.server?.status === 'stopped', err(st));
    if (s.endpoint) {
      const e = await callDemoEndpoint(s.endpoint);
      c.check('a stopped server no longer answers', !e.ok, `HTTP ${e.status}.`, 'warn');
    }
    const ex = await c.job('export_cowork_plugin', { workshop_id: s.workshopId, audience: 'customer', include_task_finder: true, version: '1.0.1' });
    c.check('an export to share that depends on a stopped server fails validation', ex.job?.status === 'succeeded' && ex.job.result?.validation?.passed === false, JSON.stringify(ex.job?.result?.validation ?? ex.start.structured).slice(0, 200));
  } },

  { id: 'S11', title: 'Scale and safety: privacy between users and job limits', skills: ['all skills'], write: true, needs: (s) => (s.workshopId ? undefined : 'S2 did not create a workshop'), async run(c, s) {
    if (c.o.secondUser) {
      const w = await c.call('get_workshop', { workshop_id: s.workshopId }, c.o.secondUser);
      c.check('another user cannot read the workshop', w.isError && w.code === 'NOT_FOUND', `Answer: ${w.isError ? w.code : 'readable'}.`);
      const j = await c.call('get_job', { job_id: s.jobIds[0] }, c.o.secondUser);
      c.check('another user cannot read the jobs', j.isError, 'Readable by another user.');
      const l = await c.call('list_jobs', { since: s.runStart }, c.o.secondUser);
      c.check('another user\'s job list does not show them', !l.isError && !(l.structured.jobs ?? []).some((x: any) => s.jobIds.includes(x.job_id)), err(l));
      if (s.plugin) {
        const f = await c.call('find_artifacts', { build_tag: s.plugin.build_tag }, c.o.secondUser);
        c.check('another user cannot find the account\'s artifacts', !f.isError && (f.structured.artifacts ?? []).length === 0, err(f));
      }
      // Contract 2.2.0: the service owners' tools read everyone's work, so anyone who is not a service owner is refused.
      if ((s.status?.capabilities ?? []).includes('service_insights')) {
        const second = await c.call('get_studio_status', {}, c.o.secondUser);
        if (!(second.structured?.roles ?? []).includes('admin')) {
          for (const [tool, args] of [['get_usage_report', { days: 7 }], ['get_patterns', {}], ['inspect_workshops', { workshop_ids: [s.workshopId] }]] as const) {
            const r = await c.call(tool, args, c.o.secondUser);
            c.check(`${tool} is refused to a user who is not a service owner`, r.isError && r.code === 'FORBIDDEN', `Answer: ${r.isError ? r.code : 'answered'}.`);
          }
        } else c.skip('the service owners\' tools are refused to other users', 'The second user is a service owner.');
      } else c.skip('the service owners\' tools are refused to other users', 'The Studio does not offer them (contract 2.2.0).');
      // Contract 2.3.0: only a service owner may work in a colleague's workspace with as_user.
      if ((s.status?.capabilities ?? []).includes('any_workspace')) {
        const second = await c.call('get_studio_status', {}, c.o.secondUser);
        if (!(second.structured?.roles ?? []).includes('admin')) {
          const r = await c.call('find_customer_processes', { customer_name: c.o.account.customer_name, as_user: 'someone@example.com' }, c.o.secondUser);
          c.check('as_user is refused to a user who is not a service owner', r.isError && r.code === 'FORBIDDEN', `Answer: ${r.isError ? r.code : 'answered'}.`);
        } else c.skip('as_user is refused to other users', 'The second user is a service owner.');
      } else c.skip('as_user is refused to other users', 'The Studio does not offer it (contract 2.3.0).');
    } else c.skip('privacy between users', 'No second user token was given (--second-token-file).');
    if (!c.o.includeLimits) { c.skip('per-user job limit', 'Not requested (--include-limits).'); return; }
    const max = s.status?.quotas?.concurrent_jobs ?? 4;
    const started: CallResult[] = [];
    for (let i = 0; i <= max; i++) started.push(await c.call('analyse_workshop', { workshop_id: s.workshopId, depth: 'full' }));
    const limited = started.find((r) => r.isError && r.code === 'RATE_LIMITED');
    c.check(`the ${max + 1}th concurrent job is refused with RATE_LIMITED`, !!limited, started.map((r) => (r.isError ? r.code : r.structured.status)).join(', '));
    c.check('the refusal says when to retry', typeof limited?.structured?.error?.retry_after_seconds === 'number', JSON.stringify(limited?.structured ?? {}).slice(0, 200), 'warn');
    for (const r of started.filter((x) => !x.isError)) await c.job('get_job', { job_id: r.structured.job_id }).catch(() => undefined);
    const t0 = Date.now();
    while (Date.now() - t0 < c.o.jobTimeoutSeconds * 1000) {
      const l = await c.call('list_jobs', { status: 'running' });
      if ((l.structured?.jobs ?? []).length === 0) break;
      await sleep(500);
    }
  } },

  { id: 'S12', title: 'The Cowork scenarios app: the Copilot Cowork scenario library (the industry scenarios before 2.16.0), its files and a demo prepared from it', skills: ['reimagination-studio-suggest-demo'], write: false, async run(c, s) {
    const caps = s.status?.capabilities ?? [];
    if (!caps.includes('cowork_scenarios')) { c.skip('the Cowork industry scenarios', 'The Studio does not offer them (contract 2.3.0).'); return; }
    const b = await c.call('browse_cowork_scenarios', { query: 'variance' });
    const items = (b.structured?.skills ?? b.structured?.scenarios ?? []) as Record<string, unknown>[];
    if (!c.check('browse_cowork_scenarios opens the app with its catalogue', !b.isError && items.length > 0, err(b))) return;
    c.check('the result fits the 64 KiB Cowork pushes to an app', JSON.stringify(b.structured).length < 64 * 1024, `${JSON.stringify(b.structured).length} bytes.`);
    const listed = await c.call('list_cowork_scenarios', {});
    if (caps.includes('library_skills')) {
      c.check('list_cowork_scenarios gives the same library', !listed.isError && listed.structured.skills?.length === items.length, err(listed));
      const skill = items[0]!.skill as string;
      const sc = await c.call('get_cowork_scenario', { skill });
      if (c.check('get_cowork_scenario reads a skill with its signed links and its files', !sc.isError && typeof sc.structured.links?.poster === 'string' && (sc.structured.files ?? []).length > 0, err(sc))) {
        const poster = await fetch(sc.structured.links.poster, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
        c.check('the signed poster link serves the poster', !!poster && poster.status === 200 && (poster.headers.get('content-type') ?? '').startsWith('image/'), `HTTP ${poster?.status ?? 'unreachable'}.`, 'warn');
        const part = await c.call('get_cowork_media', { kind: 'library', name: `${skill}/movie.html` });
        c.check('get_cowork_media brings the movie through the tools', !part.isError && typeof part.structured.data === 'string' && part.structured.total_bytes > 0, err(part));
      }
      const ask = await c.call('prepare_cowork_demo', { skill });
      c.check('prepare_cowork_demo asks for the organisation when the call leaves it out', !ask.isError && ['needs_input', 'cancelled', 'declined'].includes(ask.structured.status), err(ask));
      const plan = await c.call('prepare_cowork_demo', { skill, customer_name: c.o.account.customer_name, persona_role: 'Finance lead', look_in_microsoft_365: false });
      c.check('prepare_cowork_demo prepares the brief\'s inputs and the evidence file', !plan.isError && plan.structured.status === 'ready' && typeof plan.structured.evidence_file?.content === 'string', err(plan));
      return;
    }
    c.check('list_cowork_scenarios gives the same catalogue', !listed.isError && listed.structured.scenarios?.length === items.length, err(listed));
    const id = items[0]!.id as string;
    const sc = await c.call('get_cowork_scenario', { scenario_id: id, include: ['film', 'media'] });
    if (c.check('get_cowork_scenario reads a scenario with its movie and media links', !sc.isError && !!sc.structured.film && typeof sc.structured.media?.sound === 'string', err(sc))) {
      const sound = await fetch(sc.structured.media.sound, { headers: { range: 'bytes=0-15' }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
      c.check('the signed sound link serves the sound track', !!sound && [200, 206].includes(sound.status) && (sound.headers.get('content-type') ?? '').startsWith('audio/'), `HTTP ${sound?.status ?? 'unreachable'}.`, 'warn');
      const part = await c.call('get_cowork_media', { kind: 'stills', name: `${sc.structured.film.video}.jpg` });
      c.check('get_cowork_media brings the still through the tools', !part.isError && typeof part.structured.data === 'string' && part.structured.total_bytes > 0, err(part));
    }
    const ask = await c.call('prepare_cowork_demo', { scenario_id: id });
    c.check('prepare_cowork_demo asks for the organisation when the call leaves it out', !ask.isError && ['needs_input', 'cancelled', 'declined'].includes(ask.structured.status), err(ask));
    const plan = await c.call('prepare_cowork_demo', { scenario_id: id, customer_name: c.o.account.customer_name, persona_role: 'Finance lead', look_in_microsoft_365: false });
    c.check('prepare_cowork_demo prepares the brief\'s inputs and the evidence file', !plan.isError && plan.structured.status === 'ready' && typeof plan.structured.evidence_file?.content === 'string', err(plan));
  } },

  { id: 'S13', title: 'The engagement, the workshop questions, the pilot and its deck, and the journey', skills: ['reimagination-studio-prepare-workshop', 'reimagination-studio-plan-pilot', 'reimagination-studio-start'], write: true, needs: (s) => (s.workshopId ? undefined : 'S2 did not create a workshop'), async run(c, s) {
    if (!(s.status?.capabilities ?? []).includes('workshop_pack')) { c.skip('the workshop pack', 'The Studio does not offer it (contract 2.8.0).'); return; }
    const day = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
    const en = await c.call('set_engagement', { workshop_id: s.workshopId, play: 2, path_answers: { budget_named: true, access_blocker: true, research_heavy: false }, sponsor_role: 'Head of Third-Party Risk',
      attendees: ['Third-party risk analyst', 'Risk lead', 'IT partner'], dates: { workshop_1: day(7), workshop_2: day(14) }, cohort: { size: 20, user_type: 'Third-party risk analysts' },
      account: { budget_used_pct: 40, macc_headroom: 250000, currency: 'USD' } });
    c.check('set_engagement records the account plan and says which path comes first', !en.isError && en.structured?.engagement?.play === 2 && en.structured?.suggested_path === 'process', err(en) + JSON.stringify(en.structured ?? {}).slice(0, 200));
    const named = await c.call('set_engagement', { workshop_id: s.workshopId, sponsor_role: 'Head of risk, call +44 20 7946 0000' });
    c.check('an engagement with a telephone number is refused', named.isError && named.code === 'VALIDATION_FAILED', `Answer: ${named.isError ? named.code : 'accepted'}.`);
    const qb = await c.call('get_question_bank', { workshop_id: s.workshopId });
    const sets = qb.structured?.questions ?? {};
    c.check('get_question_bank returns the discovery kit and the five sets of questions', !qb.isError && Array.isArray(qb.structured?.kit?.steps) && ['sponsor', 'workshop1', 'open', 'settle', 'pilot'].every((k) => k in sets), err(qb));
    const nx = await c.call('next_questions', { workshop_id: s.workshopId, notes: 'The risk lead said a supplier pack takes three days. The analyst copies each screening result by hand.', limit: 3 });
    const next = nx.structured?.next ?? [];
    c.check('next_questions suggests up to three questions from the notes', !nx.isError && next.length > 0 && next.length <= 3 && next.every((x: any) => typeof x.question === 'string' && x.question.length > 0), err(nx));
    const pp = await c.call('plan_pilot', { workshop_id: s.workshopId, weeks: 6, cohort_size: 20, user_type: 'Third-party risk analysts' });
    const pilot = pp.structured?.pilot;
    c.check('plan_pilot makes a dated plan with a check-in each week and the readout', !pp.isError && pilot?.weeks === 6 && (pilot.checkins ?? []).length === 5 && /^\d{4}-\d{2}-\d{2}$/.test(pilot.readout ?? '') && typeof pp.structured?.hypothesis === 'string', err(pp));
    const dk = await c.job('create_presentation', { workshop_id: s.workshopId, style: 'pilot', variant: 'customer', audience: 'the business sponsor and IT' });
    if (dk.start.structured?.job_id) s.jobIds.push(dk.start.structured.job_id);
    c.check('the pilot plan deck is made to share', dk.job?.status === 'succeeded' && !!dk.job.result?.artifact?.artifact_id, dk.start.isError ? err(dk.start) : `Job ${dk.job?.status}: ${JSON.stringify(dk.job?.error ?? {})}`);

    const jn = await c.call('get_journey', { workshop_id: s.workshopId });
    const cust = jn.structured?.customers?.[0];
    c.check('get_journey says where the organisation is, with the next step', !jn.isError && Array.isArray(cust?.workshops) && cust.workshops.length > 0 && cust.workshops.every((w: any) => typeof w.next?.say === 'string'), err(jn));

    // Contract 2.9.0, for a Studio that keeps account positions: a made-up account, kept on this workshop, and the account briefing.
    if (!(s.status?.capabilities ?? []).includes('account_position')) { c.skip('the account position', 'This Studio keeps none.'); return; }
    const position = JSON.parse(readFileSync(new URL('./fixtures/account-position.studio.json', import.meta.url), 'utf8'));
    const ap = await c.call('set_account_position', { workshop_id: s.workshopId, position });
    c.check('set_account_position keeps the position and says who to target and why', !ap.isError && ap.structured?.workshop_id === s.workshopId && Array.isArray(ap.structured?.plays) && ap.structured.plays.length > 0
      && typeof ap.structured?.headline === 'string' && Array.isArray(ap.structured?.target?.new_cohorts?.personas), err(ap));
    const changed = { ...position, ccr: { ...position.ccr, pbo: (position.ccr?.pbo ?? 0) + 1000 } };
    const tampered = await c.call('set_account_position', { workshop_id: s.workshopId, position: changed });
    c.check('a position whose figures changed on the way is refused', tampered.isError && tampered.code === 'VALIDATION_FAILED', `Answer: ${tampered.isError ? tampered.code : 'accepted'}.`);
    const br = await c.job('create_presentation', { workshop_id: s.workshopId, style: 'account_briefing', variant: 'customer' });
    if (br.start.structured?.job_id) s.jobIds.push(br.start.structured.job_id);
    c.check('the account briefing is made, and is internal even when asked for as a copy to share', br.job?.status === 'succeeded' && br.job.result?.artifact?.audience === 'internal', br.start.isError ? err(br.start) : `Job ${br.job?.status}: ${JSON.stringify(br.job?.error ?? {})}`);
    const placed = await c.call('get_journey', { workshop_id: s.workshopId });
    c.check('get_journey gives the account position in brief', !placed.isError && !!placed.structured?.customers?.[0]?.position, err(placed));
  } },

  { id: 'S14', title: 'The guided steps, the goal, an app\'s package, the pipeline and Autopilot', skills: ['reimagination-studio-build-demo', 'reimagination-studio-package-plugin', 'reimagination-studio-pipeline'], write: true, needs: (s) => (s.workshopId ? undefined : 'S2 did not create a workshop'), async run(c, s) {
    const caps: string[] = s.status?.capabilities ?? [];
    if (!caps.includes('goal')) { c.skip('the goal, the guided steps, the app package and the pipeline', 'The Studio does not offer them (contract 2.17.0).'); return; }
    // Contract 2.17.0: the goal of the session, shown to the user and agreed.
    const goal = await c.call('set_goal', { workshop_id: s.workshopId, objective: 'Agree how supplier due diligence works today, and where an agent could help.',
      agenda: [{ minutes: 15, item: 'Walk through today\'s process' }, { minutes: 15, item: 'The new way with an agent' }], minutes: 30, attendees: 'Third-party risk analyst, risk lead',
      expect: ['Screening results are copied by hand'] });
    c.check('set_goal saves the goal and says to show it to the user', !goal.isError && /^Agree how/.test(goal.structured?.goal?.objective ?? '') && typeof goal.structured?.next_step === 'string', err(goal));
    // Contract 2.18.0: the goal leads with what success looks like, the outcome and how it is measured.
    if (caps.includes('goal_outcome')) {
      const success = await c.call('set_goal', { workshop_id: s.workshopId, outcome: 'Every new supplier is checked once, in full, before the first order.',
        measures: [{ name: 'Days to onboard a supplier', today: 'about 30', target: 'under 10', by: 'June 2027' }] });
      c.check('set_goal saves the outcome and how it is measured', !success.isError && /^Every new supplier/.test(success.structured?.goal?.outcome ?? '')
        && success.structured?.goal?.measures?.[0]?.target === 'under 10', err(success));
    } else c.skip('set_goal saves the outcome and how it is measured', 'The Studio does not offer it (contract 2.18.0).');
    const agreed = await c.call('set_goal', { workshop_id: s.workshopId, confirm: true });
    c.check('set_goal with confirm records that the user agreed the goal', !agreed.isError && typeof agreed.structured?.goal?.confirmed_at === 'string', err(agreed));
    const both = await c.call('set_goal', { workshop_id: s.workshopId, draft: true, confirm: true });
    c.check('a draft cannot be confirmed in the same call', both.isError && both.code === 'VALIDATION_FAILED', `Answer: ${both.isError ? both.code : 'accepted'}.`);
    // The guided analysis: today's process first, then the new way once the user confirms it.
    const guided = caps.includes('guided_analysis');
    if (guided) {
      const quick = await c.call('analyse_workshop', { workshop_id: s.workshopId, depth: 'quick', scope: 'today' });
      c.check('a quick analysis has no steps', quick.isError && quick.code === 'VALIDATION_FAILED', `Answer: ${quick.isError ? quick.code : 'accepted'}.`);
      const today = await c.job('analyse_workshop', { workshop_id: s.workshopId, scope: 'today' });
      if (today.start.structured?.job_id) s.jobIds.push(today.start.structured.job_id);
      c.check('scope today draws today\'s process for the user to check', today.job?.status === 'succeeded' && today.job.result?.scope === 'today' && Array.isArray(today.job.result?.as_is_steps),
        today.start.isError ? err(today.start) : `Job ${today.job?.status}`);
      const design = await c.job('analyse_workshop', { workshop_id: s.workshopId, scope: 'design', confirm_today: true });
      if (design.start.structured?.job_id) s.jobIds.push(design.start.structured.job_id);
      c.check('scope design, once today is confirmed, makes the new way', design.job?.status === 'succeeded' && design.job.result?.process_maps === true,
        design.start.isError ? err(design.start) : `Job ${design.job?.status}`);
    } else c.skip('scope today draws today\'s process for the user to check', 'The Studio does not offer the guided steps (contract 2.17.0).');
    const view = await c.call('get_workshop', { workshop_id: s.workshopId, include: ['suggestions', 'artifacts'] });
    const st = view.structured?.stages;
    c.check('get_workshop says which stages are done and the next one', !view.isError && st?.done?.goal === true && typeof st?.next === 'string' && (!guided || typeof view.structured?.today_confirmed_at === 'string'),
      view.isError ? err(view) : JSON.stringify(st ?? {}));
    const skills: any[] = view.structured?.suggestions?.skills ?? [];
    c.check('each suggested skill says where it runs', skills.length > 0 && skills.every((x) => ['cowork', 'autopilot', 'cmr', 'app'].includes(x.routing)), JSON.stringify(skills.map((x) => x.routing)));
    const files: any[] = view.structured?.artifacts ?? [];
    c.check('each file says where it goes', files.length > 0 && files.every((a) => ['you', 'demo', 'customer', 'customer_tenant'].includes(a.destination)), JSON.stringify(files.map((a) => a.destination)));
    if (caps.includes('app_package')) {
      // A plan that runs as an app gets its package; one that runs as a skill is refused, to be forged.
      const app = skills.find((x) => x.routing === 'cmr');
      const pk = await c.call('export_app_package', { workshop_id: s.workshopId, plan_id: (app ?? skills[0])?.suggestion_id ?? 'none' });
      c.check(app ? 'export_app_package makes the app\'s package' : 'export_app_package refuses a plan that runs as a skill',
        app ? !pk.isError && pk.structured?.artifact?.kind === 'app_package' && pk.structured?.artifact?.destination === 'customer_tenant' : pk.isError && pk.code === 'VALIDATION_FAILED', err(pk));
    } else c.skip('export_app_package makes the app\'s package', 'The Studio does not offer it (contract 2.17.0).');
    if (caps.includes('pipeline')) {
      // The pipeline: shown beside what the CRM holds, approved, written (here no CRM tool is connected) and given as an Excel sheet.
      const existing = { opportunities: [], milestones: [{ number: '7-0000000001', name: 'Board papers', due: '2027-03-31', monthly: 4000, status: 'On Track' }] };
      const pp = await c.call('get_pipeline_proposal', { workshop_id: s.workshopId, existing });
      if (pp.isError) {
        c.check('the pipeline proposal is shown, or the Studio says what it needs', pp.code === 'NOT_READY', err(pp));
        const ap = await c.call('approve_pipeline_proposal', { workshop_id: s.workshopId, proposal_id: 'p_0000000000000000', existing });
        const rr = await c.call('record_pipeline_result', { workshop_id: s.workshopId, results: [] });
        c.check('without a proposal nothing is approved or recorded', ap.isError && rr.isError && rr.code === 'NOT_READY', `${err(ap)} / ${err(rr)}`);
      } else {
        const lines: any[] = pp.structured?.lines ?? [];
        c.check('the pipeline proposal is shown, an opportunity and a milestone for each wave', pp.structured?.app === 'studio-pipeline' && lines[0]?.kind === 'opportunity' && lines.length > 1
          && (pp.structured?.existing ?? []).some((e: any) => e.number === '7-0000000001'), JSON.stringify(pp.structured ?? {}).slice(0, 300));
        const stale = await c.call('approve_pipeline_proposal', { workshop_id: s.workshopId, proposal_id: 'p_0000000000000000', existing });
        c.check('a proposal that changed since it was shown is not approved', stale.isError && stale.code === 'CONFLICT', `Answer: ${stale.isError ? stale.code : 'approved'}.`);
        const ok = await c.call('approve_pipeline_proposal', { workshop_id: s.workshopId, proposal_id: pp.structured.proposal_id, existing });
        const toDo: any[] = ok.structured?.to_do ?? [];
        c.check('the approval gives the operations to write, the opportunity first', !ok.isError && toDo.length > 0 && toDo[0].kind === 'opportunity' && typeof toDo[0].line?.description === 'string', err(ok));
        const rec = await c.call('record_pipeline_result', { workshop_id: s.workshopId, results: toDo.map((o) => ({ key: o.key, state: 'failed', error: 'No CRM tool is connected' })) });
        c.check('writes that failed are recorded, with the Excel sheet', !rec.isError && rec.structured?.excel_needed === true && !!rec.structured?.excel?.download_url && rec.structured?.counts?.unresolved === toDo.length, err(rec));
        const sheet = await c.call('record_pipeline_result', { workshop_id: s.workshopId, results: [] });
        c.check('with no results only the Excel sheet comes back', !sheet.isError && sheet.structured?.excel_needed === true && !!sheet.structured?.excel?.artifact_id, err(sheet));
      }
    } else c.skip('the pipeline proposal is shown', 'The Studio does not offer it (contract 2.17.0).');
    // Autopilot: a person has nothing to pair, and a Studio with Autopilot switched off says so.
    const pa = await c.call('pair_autopilot', { code: 'ABCD-EFGH' });
    c.check('pair_autopilot is for an Autopilot only', pa.isError && ['FORBIDDEN', 'FEATURE_DISABLED'].includes(pa.code ?? ''), `Answer: ${pa.isError ? pa.code : 'paired'}.`);
  } },
];

/**
 * Runs every scenario in order and returns their results, every tool call made and the Studio's status. A scenario is skipped when an
 * earlier one did not make what it needs, or when it writes test records in a read-only run; an exception fails it.
 */
export async function runConformance(o: Options) {
  const state: State = { runStart: new Date(Date.now() - 1000).toISOString(), jobIds: [] };
  const results: ScenarioResult[] = [];
  for (const sc of SCENARIOS) {
    const c = new Ctx(o);
    const t0 = Date.now();
    const blocked = sc.needs?.(state);
    if (o.readOnly && sc.write) c.skip(sc.title, 'Read-only run: this scenario writes test records.');
    else if (blocked) c.skip(sc.title, blocked);
    else {
      o.log?.(`${sc.id} ${sc.title}`);
      try { await sc.run(c, state); } catch (e) { c.checks.push({ name: 'scenario ran to the end', status: 'fail', detail: String((e as Error)?.stack ?? e).slice(0, 400) }); }
    }
    const st = c.checks.map((x) => x.status);
    const status: Level = st.includes('fail') ? 'fail' : st.includes('warn') ? 'warn' : st.every((x) => x === 'skip') ? 'skip' : 'pass';
    results.push({ id: sc.id, title: sc.title, skills: sc.skills, status, checks: c.checks, ms: Date.now() - t0 });
  }
  const calls = [o.client, o.curator, o.secondUser].filter(Boolean).flatMap((x) => x!.calls);
  return { results, calls, status: state.status };
}
