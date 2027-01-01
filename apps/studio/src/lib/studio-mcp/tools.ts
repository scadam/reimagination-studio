// Tool handlers for the Reimagination Studio MCP endpoint (contract 2.2.0). Each handler checks its inputs, calls the Studio through the
// adapter, and returns structured JSON. Long-running work starts a job and returns at once.
import { createHash } from 'node:crypto';
import { actorOf } from '../identity/session';
import type { ElicitParams, ElicitResult } from '../mcp/ask';
import { shared } from '../shared';
import type { StudioAdapter } from './adapter';
import type { McpConfig } from './config';
import { CODES, ToolError } from './errors';
import { contactDetails, inspectUpload, MEETING_KINDS, meetingFileProblem } from './guards';
import { once } from './idempotency';
import { activeJobs, getMcpJob, jobIsLive, jobView, listMcpJobs, startMcpJob, waitForMcpJob, type JobOptions } from './jobs';
import { workshopJobs as studioWorkshopJobs } from '../jobs';
import { principalFor } from './owners';
import { DEMO_ASK, demoForm, demoDetails, mediaPart, openAt } from './scenario-tools';
import { isZip, keptWhole, kindOf, storedZip } from './part-zip';
import { setupSentence } from './setup';
import { startSentence, startState } from './start-app';
import { bestFit, libraryFit, libraryMatches, nextStep } from './discovery';
import { libraryCatalog } from '../scenario-library/catalog';
import { fileOf, libraryArtifacts, type LibraryFileKey } from '../scenario-library/files';
import { libraryLink } from '../scenario-library/links';
import { findSkill, libraryList, skillDemoPlan, skillView, type SkillPart } from '../scenario-library/views';
import type { ArtifactInfo, EvidenceResult, EvidenceUpload, Job, JobContext, JobKind, Principal } from './types';
import { FILM_STYLES, INTERNAL_STYLES, MODEL_FREE_STYLES } from '../deck/render';
import type { CustomerJourney } from '../position/journey';
import type { AnalysisScope } from '../analysis';
import type { Locale } from '../i18n/locales';
import { AGENT_REFUSED, agentMayCall, autopilotEnabled } from '../identity/autopilot';
import type { ExistingRecord, OperationResult } from '../pipeline';
import { ACCOUNT_POSITION } from '../position';
import { TERMS } from '../terms';
import type { GoalInput } from './adapter';
import { pipelineSentence, pipelineState } from './pipeline-app';
import { workshopUrl } from './views';

/** What the tool handlers work with: the Studio through its adapter, the endpoint's settings, the versions, and signed download links. */
export type ToolDeps = {
  adapter: StudioAdapter;
  config: McpConfig;
  /** This deployment's public origin, for the signed links to the scenarios' media. */
  origin: string;
  serverVersion: string;
  contractVersion: string;
  /** A signed, short-lived download link for an artifact (`library`: one that belongs to the scenario library, not to the person). */
  link: (p: Principal, artifactId: string, library?: boolean) => { url: string; expires_at: string };
};
/** A form the tool asks the user to fill in before it answers (elicitation, form mode), under the key its answer comes back with. */
export type ToolAsk = { key: string; params: ElicitParams };
/**
 * What a tool answers: its structured result (and, optionally, the text the model reads instead of that result as JSON, for a tool whose
 * structured result is meant for an app), or the form to ask first.
 */
export type ToolOutput = { structured: Record<string, unknown>; extra?: unknown[]; text?: string; ask?: ToolAsk };
/** Whether this call may ask the user in a form, the answers to a form it asked, and whether the client reads titled single-select lists. */
/** cowork: the call comes from Copilot Cowork (its user agent), whose agent keeps reliably only the ZIPs a connector sends (get_artifact). */
export type ToolContext = { canAsk?: boolean; answers?: Record<string, ElicitResult>; titled?: boolean; cowork?: boolean };
type Args = Record<string, any>;
type Handler = (p: Principal, a: Args, d: ToolDeps, ctx: ToolContext) => Promise<ToolOutput>;

const MB = 1048576;
/**
 * The room each part leaves for the ZIP it comes in (contract 2.10.0), so that the ZIP is no larger than the inline limit: 2 MB, the size
 * Copilot Cowork is known to keep. An entry name never takes more than PART_NAME_MAX of it.
 */
const PART_ROOM = 1024;
const PART_NAME_MAX = 400;
const calls = shared('mcp-calls', () => new Map<string, number[]>());

/** The capabilities get_studio_status lists: one name for each feature this Studio offers, grouped by the contract that added it. */
export const CAPABILITIES = ['account_links', 'task_canvases', 'quick_analysis', 'storyline', 'customer_exports', 'build_tags',
  'task_finder', 'scenario_library', 'personalise_batch', 'job_listing', 'artifact_lookup', 'demo_hosting', 'outcomes',
  'web_research', 'case_review', 'diagnosis', 'demo_production', 'service_insights', 'any_workspace', 'cowork_scenarios',
  // contract 2.4.0
  'demo_design', 'move_workshop', 'job_wait', 'analyse_on_upload',
  // contract 2.5.0
  'artifact_parts',
  // contract 2.6.0
  'studio_setup',
  // contract 2.7.0
  'process_grounding', 'microsoft_learn', 'scenario_fit', 'output_scopes', 'film_video', 'start_card',
  // contract 2.8.0
  'workshop_pack', 'packaged_skills',
  // contract 2.9.0
  'account_position', 'journey',
  // contract 2.10.0
  'artifact_parts_zip',
  // contract 2.11.0
  'engagement_targets',
  // contract 2.12.0
  'case_adjust',
  // contract 2.13.0
  'monthly_review',
  // contract 2.14.0
  'evidence_moment',
  // contract 2.15.0
  'skill_import',
  // contract 2.16.0
  'library_skills',
  // contract 2.17.0
  'guided_analysis', 'goal', 'film_styles', 'film_languages', 'app_package', 'pipeline',
  // contract 2.18.0
  'goal_outcome',
  // contract 2.19.0
  'work_evidence',
  // contract 2.20.0
  'customer_demo'];

/** The tools this Studio does not offer: an account's position needs a module of the organisation's own (lib/position). */
export const HIDDEN_TOOLS: ReadonlySet<string> = new Set(ACCOUNT_POSITION ? [] : ['set_account_position']);

/** The capabilities this Studio offers now: CAPABILITIES, without what it lacks, and autopilot_pairing when Autopilot is switched on (contract 2.17.0). */
export const capabilities = (): string[] => [
  ...CAPABILITIES.filter((c) => ACCOUNT_POSITION || !['account_position', 'engagement_targets'].includes(c)), ...(autopilotEnabled() ? ['autopilot_pairing'] : []),
];

async function requireGithub(p: Principal, d: ToolDeps) {
  const s = await d.adapter.status(p);
  if (s.github.status !== 'connected') {
    throw new ToolError(s.github.status === 'expired' ? CODES.GITHUB_TOKEN_EXPIRED : CODES.GITHUB_NOT_CONNECTED,
      'Your GitHub Copilot connection, which runs the Studio\'s models, is not connected.',
      `Call set_up_studio: ${TERMS.githubConnects} in a card in the conversation. Or open ${s.github.connect_url}, then try again.`);
  }
  return s;
}

async function workshopMeta(p: Principal, d: ToolDeps, wid: string) {
  const w = await d.adapter.getWorkshop(p, wid, ['links']);
  return { customer_name: w.customer_name, tpid: w.links?.tpid };
}

/** Model jobs share a per-user concurrency limit, so that a 07:00 burst of scheduled briefs cannot starve the Studio. */
async function startModelJob(p: Principal, d: ToolDeps, kind: JobKind, workshopId: string, estimateSeconds: number, work: (ctx: JobContext) => Promise<unknown>, meta: { customer_name?: string; tpid?: number } = {}): Promise<Job> {
  const options: JobOptions = { estimateSeconds, maxActive: d.config.rate_limits.concurrent_jobs, ...meta };
  return startMcpJob(p, kind, workshopId, work, options);
}

const started = (job: Job, poll: number, minutes: number) => ({ ...jobView(job), poll_after_seconds: poll, estimated_minutes: minutes });

/**
 * A file with its download link: a library skill's file (lib_<skill>__<key>) by the library's signed link, which needs no sign-in and lasts
 * 12 hours; anything else by the artifact link (`library`: one that belongs to the scenario library, not to the person).
 */
function withLinks(p: Principal, d: ToolDeps, a: ArtifactInfo, library = false) {
  const lib = /^lib_([a-z0-9]+(?:-[a-z0-9]+)*)__([a-z_]+)$/.exec(a.artifact_id);
  if (lib) {
    const url = libraryLink(lib[1]!, fileOf(lib[1]!, lib[2] as LibraryFileKey), d.origin);
    return { ...a, download_url: url, download_url_expires_at: new Date(Number(new URL(url).searchParams.get('exp')) * 1000).toISOString() };
  }
  const l = d.link(p, a.artifact_id, library);
  return { ...a, download_url: l.url, download_url_expires_at: l.expires_at };
}

/**
 * A file in parts a little smaller than the inline size (PART_ROOM), each with its SHA-256. Copilot Cowork's sandbox cannot reach the
 * Studio's download links, so a file larger than the inline limit reaches it only as parts, each an embedded resource no larger than
 * the files known to arrive, and each sent as a ZIP holding it, which Cowork keeps (part-zip.ts).
 */
function partsOf(bytes: Buffer, size: number) {
  const count = Math.max(1, Math.ceil(bytes.length / size));
  return Array.from({ length: count }, (_, i) => {
    const slice = bytes.subarray(i * size, (i + 1) * size);
    return { part: i + 1, offset: i * size, bytes: slice.length, sha256: createHash('sha256').update(slice).digest('hex') };
  });
}
/** The parts as one argument for the plugin's fetch_artifact.py (--parts), so that nothing has to be copied figure by figure. */
const partsArg = (parts: ReturnType<typeof partsOf>) => parts.map((x) => `${x.sha256}:${x.bytes}`).join(',');

function decodeFile(b64: string, what: string): Buffer {
  const buf = Buffer.from(b64, 'base64');
  if (buf.length === 0) throw new ToolError(CODES.VALIDATION_FAILED, `${what} is empty or not base64 content.`);
  return buf;
}

function refuseContact(text: string, what: string, remedy = 'Replace people with their roles and remove contact details, then try again.') {
  const why = contactDetails(text);
  if (why) throw new ToolError(CODES.VALIDATION_FAILED, `${what} was refused. ${why}`, remedy);
}

/** One line in the Studio's console log for each file asked for, so that what reached a client can be traced: IDs and sizes only. */
function traceArtifact(ctx: ToolContext, o: Record<string, unknown>) {
  if (process.env.NODE_ENV !== 'test') console.info('[mcp] get_artifact', JSON.stringify({ ...o, cowork: Boolean(ctx.cowork) }));
}

/** The library skill a call names (skill, or the scenario_id the catalogue gives it; a skill's earlier name works too), with the library. */
async function skillOf(a: Args) {
  if (!a.skill && !a.scenario_id) {
    throw new ToolError(CODES.VALIDATION_FAILED, 'Name the skill, or give its scenario_id.', 'Take the skill from browse_cowork_scenarios or find_scenarios.');
  }
  const lib = await libraryCatalog();
  const s = findSkill(lib, a);
  if (!s) {
    throw new ToolError(CODES.NOT_FOUND, `There is no skill ${String(a.skill ?? a.scenario_id)} in the Copilot Cowork scenario library.`,
      'Take the skill from browse_cowork_scenarios or find_scenarios.');
  }
  return { lib, s };
}

/** Analyses waiting for the one in progress, by workspace and workshop: files added meanwhile join the waiting one. */
const followUps = shared('mcp-analysis-follow-ups', () => new Map<string, string>());
const WAITING_STEP = 'Waiting for the analysis in progress';

/**
 * The full analysis after an upload, started without waiting for it. When the workshop is being analysed already, one more analysis
 * runs after it (so the new files are read); more uploads meanwhile join that one rather than queue another.
 */
async function analyseAfterUpload(p: Principal, d: ToolDeps, workshopId: string) {
  const s = await d.adapter.status(p);
  if (s.github.status !== 'connected') {
    return { status: 'not_started', reason: 'Your GitHub Copilot connection, which runs the Studio\'s models, is not connected, so the files were added but not analysed.', connect_url: s.github.connect_url };
  }
  const key = `${p.user.partition}:${workshopId}`;
  const queued = followUps.get(key);
  if (queued) {
    const job = await getMcpJob(p, queued);
    if (job && jobIsLive(job)) return { status: 'queued', job_id: job.job_id, note: 'An analysis is already waiting to start; it will read these files too.' };
  }
  const me = { id: '' };
  const busy = async () => (await studioWorkshopJobs(p.user, workshopId)).some((j) => j.kind === 'analyse' && (j.status === 'running' || j.status === 'queued') && j.target !== me.id);
  const job = await startModelJob(p, d, 'analysis', workshopId, 420, async (ctx) => {
    while (!me.id) await new Promise((r) => setTimeout(r, 50));
    if (await busy()) {
      ctx.say(WAITING_STEP);
      while (await busy()) await new Promise((r) => setTimeout(r, 5000));
    }
    if (followUps.get(key) === me.id) followUps.delete(key);
    return d.adapter.analyse(p, workshopId, undefined, 'full', ctx, { web: false });
  }, await workshopMeta(p, d, workshopId));
  me.id = job.job_id;
  followUps.set(key, job.job_id);
  return { status: job.status, job_id: job.job_id, note: 'The full analysis runs in the Studio; there is no need to wait for it.' };
}

/**
 * The tool handlers by name, called through runTool. Where it matters they check what the schema cannot (contact details in free text,
 * file sizes and types, roles), then call the Studio through the adapter. Long work runs as a job, and work that runs a model needs the
 * person's own GitHub Copilot connection.
 */
export const HANDLERS: Record<string, Handler> = {
  async get_studio_status(p, _a, d) {
    const s = await d.adapter.status(p);
    const l = d.config.limits;
    return { structured: { user: { name: p.name, upn: p.upn, tenant_id: p.tid }, roles: s.roles, github: s.github, setup: s.setup, features: s.features,
      contract_version: d.contractVersion, capabilities: capabilities(),
      limits: { max_evidence_mb: l.max_evidence_mb, max_files_per_call: l.max_files_per_call, inline_max_mb: l.inline_max_mb, max_image_mb: l.max_image_mb,
        tool_call_seconds: l.tool_call_seconds, max_accounts_per_personalise: l.max_accounts_per_personalise },
      quotas: { calls_per_minute: d.config.rate_limits.calls_per_minute, concurrent_jobs: d.config.rate_limits.concurrent_jobs, active_jobs: activeJobs(actorOf(p.user).partition) },
      web_url: s.web_url, server_version: d.serverVersion, ...(s.whats_new ? { whats_new: s.whats_new } : {}) } };
  },
  async find_customer_processes(p, a, d) {
    if (!a.customer_name && !a.tpid && !a.msx_opportunity_number) {
      throw new ToolError(CODES.VALIDATION_FAILED, `Give an organisation name, an ${TERMS.accountNumber} or ${TERMS.anOpportunityNumber}.`);
    }
    return { structured: { processes: await d.adapter.findProcesses(p, { customer_name: a.customer_name, process_name: a.process_name, tpid: a.tpid, msx_opportunity_number: a.msx_opportunity_number }) } };
  },
  async create_customer_process(p, a, d) {
    const { client_request_id: _c, ...input } = a;
    if (a.summary) refuseContact(String(a.summary), 'The process summary');
    return { structured: await d.adapter.createProcess(p, input as never) };
  },
  async create_workshop(p, a, d) {
    const { client_request_id: _c, ...input } = a;
    refuseContact(JSON.stringify(a.task_canvases ?? []), 'The task canvases');
    refuseContact(`${a.objective ?? ''} ${a.buyer ?? ''} ${a.persona ?? ''}`, 'The workshop description');
    return { structured: await d.adapter.createWorkshop(p, input as never) };
  },
  async add_evidence(p, a, d) {
    await d.adapter.getWorkshop(p, a.workshop_id, ['evidence']);
    const results: (EvidenceResult & { label_present?: boolean })[] = [];
    const uploads: EvidenceUpload[] = [];
    const order: number[] = [];
    const maxBytes = d.config.limits.max_evidence_mb * MB;
    for (const [i, it] of (a.items as Args[]).entries()) {
      const buf = Buffer.from(String(it.file), 'base64');
      const insp = await inspectUpload(buf, it.file_name, maxBytes);
      if (!insp.ok) { results[i] = { file_name: it.file_name, bytes: buf.length, status: 'rejected', reason: insp.reason }; continue; }
      if (MEETING_KINDS.includes(it.kind)) {
        const why = await meetingFileProblem(buf, it.file_name);
        if (why) { results[i] = { file_name: it.file_name, bytes: buf.length, status: 'rejected', reason: why }; continue; }
      }
      uploads.push({ file: buf, file_name: it.file_name, kind: it.kind, classification: it.classification, description: it.description, purpose: it.purpose, ...(a.moment ? { moment: a.moment } : {}) });
      order.push(i);
      results[i] = { file_name: it.file_name, bytes: buf.length, status: 'accepted', label_present: insp.label_present || undefined };
    }
    if (uploads.length) {
      const added = await d.adapter.addEvidence(p, a.workshop_id, uploads);
      added.forEach((r, k) => { results[order[k]] = { ...results[order[k]], ...r }; });
    }
    const accepted = results.filter((r) => r.status === 'accepted').length;
    // The person logs work and moves on: the analysis runs in the Studio and nobody waits for it.
    const analysis = a.analyse === true && accepted ? await analyseAfterUpload(p, d, a.workshop_id) : undefined;
    return { structured: { results, accepted, rejected: results.filter((r) => r.status === 'rejected').length, ...(analysis ? { analysis } : {}) } };
  },
  async analyse_workshop(p, a, d) {
    const depth = a.depth === 'quick' ? 'quick' : 'full';
    // contract 2.17.0: the guided steps, today then design, are steps of the full analysis; all (the default) is both in one run.
    const scope: AnalysisScope = a.scope ?? 'all';
    if (depth === 'quick' && scope !== 'all') {
      throw new ToolError(CODES.VALIDATION_FAILED, 'A quick analysis has no steps: scope today and design are for the full analysis.', 'Leave out depth (or use depth full) with scope today or design.');
    }
    if (a.confirm_today === true && scope !== 'design') {
      throw new ToolError(CODES.VALIDATION_FAILED, 'confirm_today goes with scope design only.',
        'Run scope today and show today\'s process to the user. When they confirm it, run scope design with confirm_today true.');
    }
    await requireGithub(p, d);
    const meta = await workshopMeta(p, d, a.workshop_id);
    if (depth === 'full') await d.adapter.prepareAnalysis(p, a.workshop_id, { scope, confirmToday: a.confirm_today === true });
    // Web research reads the company's published figures and the process's benchmarks first: several minutes more.
    const web = depth === 'full' && a.web_research === true;
    const job = await startModelJob(p, d, 'analysis', a.workshop_id, depth === 'quick' ? 120 : web ? 840 : 420,
      (ctx) => d.adapter.analyse(p, a.workshop_id, a.focus, depth, ctx, { web, ...(scope !== 'all' ? { scope } : {}) }), meta);
    return { structured: started(job, depth === 'quick' ? 10 : 20, depth === 'quick' ? 2 : web ? 12 : 5) };
  },
  async get_job(p, a, _d) {
    const waits = Number.isInteger(a.wait_seconds) && a.wait_seconds > 0;
    const job = waits ? await waitForMcpJob(p, a.job_id, a.wait_seconds) : await getMcpJob(p, a.job_id);
    if (!job) throw new ToolError(CODES.NOT_FOUND, `Job ${a.job_id} was not found.`);
    return { structured: jobView(job, waits) };
  },
  async get_workshop(p, a, d) {
    const w = await d.adapter.getWorkshop(p, a.workshop_id, a.include);
    return { structured: { ...w, artifacts: w.artifacts?.map((x) => withLinks(p, d, x)) } };
  },
  async forge_skills(p, a, d) {
    if (a.approved_asset_ids?.length && a.suggestion_ids?.length !== 1) {
      throw new ToolError(CODES.VALIDATION_FAILED, 'An approved asset is for one named skill.', 'Pass exactly one suggestion_id in suggestion_ids, or omit approved_asset_ids.');
    }
    // A target the contract lists but the Studio does not shape skills for is refused here, before a job slot or a model run is spent on it.
    if (a.target !== undefined && !['cowork', 'autopilot', 'copilot-studio'].includes(a.target)) {
      throw new ToolError(CODES.VALIDATION_FAILED, `The Studio shapes skills for Cowork, Autopilot and Copilot Studio, not for ${a.target}.`, 'Use the target cowork, autopilot or copilot-studio.');
    }
    await requireGithub(p, d);
    const meta = await workshopMeta(p, d, a.workshop_id);
    const job = await startModelJob(p, d, 'forge', a.workshop_id, 600, (ctx) => d.adapter.forgeSkills(p, a.workshop_id, a.suggestion_ids, a.target, ctx, a.approved_asset_ids), meta);
    return { structured: started(job, 20, 8) };
  },
  async build_mcp_servers(p, a, d) {
    await requireGithub(p, d);
    const meta = await workshopMeta(p, d, a.workshop_id);
    const days = Math.min(a.hosting_days ?? d.config.hosting.default_days, d.config.hosting.max_days);
    // Each server's MCP App views are written by a model and proved in a browser (lib/mcp/view-author.ts): a server takes 10 to 25 minutes.
    const job = await startModelJob(p, d, 'mcp_build', a.workshop_id, 20 * 60, (ctx) => d.adapter.buildMcpServers(p, a.workshop_id, a.suggestion_ids, a.hosting ?? 'demo', days, ctx), meta);
    return { structured: started(job, 20, 18) };
  },
  async create_presentation(p, a, d) {
    const style = a.style ?? 'executive';
    // The pilot plan, the readout and the account plan are drawn from the workshop alone: no model runs, so no GitHub Copilot is needed.
    if (!MODEL_FREE_STYLES.includes(style)) await requireGithub(p, d);
    // The account briefing needs the organisation's account position: said at once rather than when the job fails.
    if (style === 'account_briefing' && !(await d.adapter.journey(p, { workshop_id: a.workshop_id })).customers[0]?.position) {
      throw new ToolError(CODES.NOT_READY, 'There is no account position for this organisation yet.',
        ACCOUNT_POSITION ? 'Plan the account (reimagination-studio-plan-account): it builds the position with the account-position skill (reimagination-studio-account-position), sends it with set_account_position and then makes the account briefing.'
          : 'This Studio keeps no account positions. Make the deck for a team\'s work instead: style executive.');
    }
    const meta = await workshopMeta(p, d, a.workshop_id);
    const variant = a.variant === 'customer' && !INTERNAL_STYLES.includes(style) ? 'customer' : 'internal';
    // The internal executive, workshop, discovery and build decks carry the concept film: drawn once for the design (a few minutes), then reused.
    const film = variant === 'internal' && FILM_STYLES.includes(style);
    const job = await startModelJob(p, d, 'presentation', a.workshop_id, film ? 480 : 150, async (ctx) => {
      const res = await d.adapter.createPresentation(p, a.workshop_id, style, a.audience, variant, ctx);
      return {
        artifact: withLinks(p, d, res.artifact), image_slots: res.image_slots, build_tag: res.build_tag,
        ...(res.process_maps !== undefined ? { process_maps: res.process_maps, outcome_case: res.outcome_case } : {}),
        ...(res.next_step ? { next_step: res.next_step } : {}), ...(res.film ? { film: res.film } : {}),
        ...(res.contacts_removed ? { contacts_removed: res.contacts_removed } : {}),
      };
    }, meta);
    return { structured: started(job, film ? 25 : 10, film ? 8 : 3) };
  },
  async set_presentation_image(p, a, d) {
    const img = decodeFile(a.image, 'The image');
    const mime = img[0] === 0x89 && img[1] === 0x50 ? 'image/png' : img[0] === 0xff && img[1] === 0xd8 ? 'image/jpeg' : '';
    if (!mime) throw new ToolError(CODES.FILE_REJECTED, 'The image must be a PNG or JPEG file.');
    const max = d.config.limits.max_image_mb * MB;
    if (img.length > max) throw new ToolError(CODES.FILE_REJECTED, `The image is larger than ${d.config.limits.max_image_mb} MB.`);
    const res = await d.adapter.setPresentationImage(p, a.artifact_id, a.slot_id, img, mime, a.alt_text);
    return { structured: { artifact: withLinks(p, d, res.artifact), slots_remaining: res.slots_remaining } };
  },
  async export_cowork_plugin(p, a, d) {
    const meta = await workshopMeta(p, d, a.workshop_id);
    let taskFinder: string | undefined;
    if (a.task_finder_file) {
      const buf = decodeFile(a.task_finder_file, 'The task finder file');
      const max = d.config.limits.max_task_finder_kb * 1024;
      if (buf.length > max) throw new ToolError(CODES.FILE_REJECTED, `The task finder file is larger than ${d.config.limits.max_task_finder_kb} KB.`);
      taskFinder = buf.toString('utf8');
      if (!/^---\s*\n[\s\S]*?\bname:\s*[a-z0-9-]+[\s\S]*?\n---/.test(taskFinder)) throw new ToolError(CODES.FILE_REJECTED, 'The task finder file must be a SKILL.md with front matter that names the skill.');
      const why = contactDetails(taskFinder);
      if (why) throw new ToolError(CODES.FILE_REJECTED, `The task finder file was refused. ${why}`);
    }
    const job = await startModelJob(p, d, 'plugin_export', a.workshop_id, 60, async (ctx) => {
      const res = await d.adapter.exportPlugin(p, a.workshop_id, { skillIds: a.skill_ids, includeConnectors: a.include_connectors ?? true, version: a.version,
        audience: a.audience === 'customer' ? 'customer' : 'internal', includeTaskFinder: a.include_task_finder === true || taskFinder !== undefined, taskFinder }, ctx);
      return { ...res, artifact: withLinks(p, d, res.artifact) };
    }, meta);
    return { structured: started(job, 10, 1) };
  },
  async list_artifacts(p, a, d) {
    return { structured: { artifacts: (await d.adapter.listArtifacts(p, a.workshop_id)).map((x) => withLinks(p, d, x)) } };
  },
  async get_artifact(p, a, d, ctx) {
    const { info, bytes, library } = await d.adapter.readArtifact(p, a.artifact_id);
    const meta = withLinks(p, d, info, library);
    const limit = Math.max(4096, Math.floor(d.config.limits.inline_max_mb * MB));
    const parts = partsOf(bytes, limit - PART_ROOM);
    // A public library ZIP can travel as itself if the host did not retain the outer part archive.
    const libraryZip = ctx.cowork && library && info.artifact_id.startsWith('lib_') && info.mime_type === 'application/zip' && isZip(bytes) && parts.length === 1;
    if (a.part !== undefined) {
      const part = parts[Number(a.part) - 1];
      if (!part) throw new ToolError(CODES.VALIDATION_FAILED, `${info.file_name} comes in ${parts.length} part${parts.length === 1 ? '' : 's'}.`, `Ask for part 1${parts.length > 1 ? ` to ${parts.length}` : ''}.`);
      const tail = `.part${part.part}of${parts.length}`;
      const name = `${info.file_name}${tail}`;
      // Contract 2.10.0: the part as a ZIP holding it, which Copilot Cowork keeps (see part-zip.ts).
      const zip = storedZip(Buffer.byteLength(name) <= PART_NAME_MAX ? name : `${info.artifact_id}${tail}`, bytes.subarray(part.offset, part.offset + part.bytes));
      traceArtifact(ctx, { artifact: info.artifact_id, part: part.part, of: parts.length, bytes: part.bytes, zip: zip.length });
      // Each answer says what comes next, so that a long conversation does not lose its place; the last one carries what joins them.
      const last = part.part === parts.length;
      return {
        structured: {
          artifact: meta,
          part: { ...part, of: parts.length, file_name: name, zip: { file_name: `${name}.zip`, bytes: zip.length, sha256: createHash('sha256').update(zip).digest('hex') } },
          ...(libraryZip ? { if_not_saved: { artifact_id: info.artifact_id, inline: true } } : {}),
          next_step: libraryZip
            ? 'Run fetch_artifact.py with parts_arg to verify the library ZIP. If Cowork did not save this part, call get_artifact once with if_not_saved (inline true, no part) for the original ZIP. Verify it against artifact.sha256 and artifact.bytes without --parts. Do not download it over the network or recreate it.'
            : last
            ? `That was the last part. Join the ${parts.length} part${parts.length === 1 ? '' : 's'} in order into ${info.file_name} (sha256 ${info.sha256}, ${bytes.length} bytes); each came as a ZIP holding it. With the Reimagination Studio plugin, run fetch_artifact.py with --parts set to parts_arg: it opens the ZIPs and joins them. A plugin older than 2.7.2 cannot open them: then take the one file out of each ZIP Cowork saved, in part order, join them and check the sha256, and tell the user to install the newer plugin from Reimagination Studio's home page.`
            : `Ask for part ${part.part + 1} of ${parts.length} next, with the same artifact_id.`,
          ...(last ? { parts_arg: partsArg(parts) } : {}),
        },
        extra: [{ type: 'resource', resource: { uri: `rs://artifacts/${info.artifact_id}/${encodeURIComponent(name)}.zip`, mimeType: 'application/zip', blob: zip.toString('base64') } }],
      };
    }
    // Contract 2.10.0: a file Copilot Cowork would not keep as it is (a video, a web page, a text file) comes in parts, as ZIPs, unless the
    // caller asks for it inline (the scenarios app, which hands it to the host to save). Contract 2.11.1: Cowork does not always keep even a
    // whole Office file (an account briefing never reached the agent's files on 1 December 2026, while every ZIP part has), so to Cowork
    // every file comes in parts unless the caller asks for it inline.
    const fits = bytes.length <= limit;
    const kept = keptWhole(bytes);
    const inline = fits && (a.inline === true || (a.inline !== false && kept && !ctx.cowork));
    traceArtifact(ctx, { artifact: info.artifact_id, bytes: bytes.length, inline, parts: inline ? 0 : parts.length, asked: a.inline ?? null });
    const extra: unknown[] = [{ type: 'resource_link', uri: meta.download_url, name: info.file_name, mimeType: info.mime_type,
      description: `Download link for ${info.file_name}, valid until ${meta.download_url_expires_at}.` }];
    if (inline) extra.push({ type: 'resource', resource: { uri: `rs://artifacts/${info.artifact_id}/${encodeURIComponent(info.file_name)}`, mimeType: info.mime_type, blob: bytes.toString('base64') } });
    const why = !fits || a.inline === false ? ''
      : !kept ? `Copilot Cowork does not keep ${kindOf(info.mime_type)} that a connector sends as it is, so it comes as a ZIP. `
        : ctx.cowork ? 'Copilot Cowork reliably keeps only the ZIPs a connector sends, so every file comes as a ZIP holding it. ' : '';
    const inParts = inline ? {
      next_step: libraryZip
        ? 'This is the original library ZIP. Run fetch_artifact.py with artifact.sha256 and artifact.bytes, no --parts. Publish only a verified file. If neither form arrived, open the skill in browse_cowork_scenarios for its download controls. Do not generate a replacement.'
        : 'The file is in this answer, whole. With the Reimagination Studio plugin, run fetch_artifact.py with --sha256 and --bytes from this answer and no '
          + '--parts: it finds the file where Cowork saved it and checks it. If it is not there, call get_artifact again with inline: false: the file then comes '
          + 'in parts, each a ZIP holding it.',
    } : {
      parts,
      parts_arg: partsArg(parts),
      next_step: parts.length === 1
        ? `${why}Call get_artifact again with part 1 to receive the file, as a ZIP holding it; with the Reimagination Studio plugin, then run fetch_artifact.py with --parts set to parts_arg, which opens it.`
        : `${why}The file comes in ${parts.length} parts: call get_artifact with this artifact_id and part 1, then part 2, and so on to ${parts.length}, one at a time, then join the parts in order; the joined file matches the artifact's sha256. Each part comes as a ZIP holding it, which Copilot Cowork keeps. parts_arg lists the parts for the Reimagination Studio plugin's fetch_artifact.py (--parts), which opens the ZIPs and joins them.`,
    };
    return { structured: { artifact: meta, inline, ...inParts }, extra };
  },
  async deliver_artifacts(p, a, d) {
    if (!d.config.onedrive_delivery || !d.adapter.deliverToOneDrive) {
      throw new ToolError(CODES.FEATURE_DISABLED, 'OneDrive delivery is not configured on this Studio.', 'Use the download links from list_artifacts instead.');
    }
    const delivered = await d.adapter.deliverToOneDrive(p, a.artifact_ids);
    // contract 2.17.0: each file says where it goes, as list_artifacts does.
    const where = async (id: string) => (await d.adapter.readArtifact(p, id).catch(() => undefined))?.info.destination;
    return { structured: { delivered: await Promise.all(delivered.map(async (x) => ({ ...x, destination: await where(x.artifact_id) }))) } };
  },

  // ---- contract 2.0.0 ----
  async find_scenarios(p, a, d) {
    const q = { query: a.query, industry: a.industry, persona_role: a.persona_role };
    const scenarios = await d.adapter.findScenarios(p, { query: a.query, industry: a.industry, persona_role: a.persona_role, segment: a.segment,
      include_stats: a.include_stats !== false, limit: a.limit ?? 10 });
    // contract 2.7.0: how closely each fits, across the library and the Copilot Cowork scenario library's skills (2.16.0), and what to do
    // when nothing fits closely.
    const library = scenarios.map((s) => ({ s, f: libraryFit(s, q) }));
    const cowork = a.include_cowork === false ? [] : await libraryMatches(q, Math.min(a.limit ?? 10, 8));
    const best = bestFit(library.map(({ s, f }) => ({ scenario_id: s.scenario_id, title: s.title, fit: f.fit, coverage: f.coverage })), cowork);
    return {
      structured: {
        scenarios: library.map(({ s, f }) => ({ ...s, fit: f.fit, matched: f.matched, artifacts: s.artifacts.map((x) => withLinks(p, d, x, true)) })),
        ...(a.include_cowork === false ? {} : { cowork_scenarios: cowork.map(({ coverage: _c, ...x }) => x) }),
        best_fit: best, next_step: nextStep(best),
      },
    };
  },
  async personalise_scenario(p, a, d) {
    // No model runs here: the skills, plan and servers are copied and the pre-read and plugin are drawn and packed, so a person whose GitHub
    // Copilot connection is not made can still prepare a campaign.
    for (const acc of a.accounts as Args[]) refuseContact(`${acc.persona_role ?? ''} ${acc.hook ?? ''}`, `The account entry for ${acc.customer_name}`, 'Name roles, never people, and remove contact details.');
    if ((a.accounts as Args[]).length > d.config.limits.max_accounts_per_personalise) {
      throw new ToolError(CODES.VALIDATION_FAILED, `At most ${d.config.limits.max_accounts_per_personalise} accounts can be personalised in one call.`);
    }
    const outputs: string[] = a.outputs?.length ? a.outputs : ['customer_pre_read', 'cowork_plugin'];
    const one = a.accounts.length === 1 ? { customer_name: a.accounts[0].customer_name, tpid: a.accounts[0].tpid } : {};
    const job = await startModelJob(p, d, 'personalise', '', 60 + a.accounts.length * 8, (ctx) => d.adapter.personaliseScenario(p, a.scenario_id, a.accounts, outputs, a.plugin_version ?? '1.0.0', ctx), one);
    return { structured: started(job, 20, Math.max(1, Math.ceil(a.accounts.length / 10))) };
  },
  async publish_scenario(p, a, d) {
    const s = await d.adapter.status(p);
    if (!s.roles.includes('curator')) throw new ToolError(CODES.FORBIDDEN, 'Only scenario library curators can publish.', 'Ask a library curator to review and publish the pack.');
    refuseContact(`${a.title} ${a.summary ?? ''}`, 'The scenario text', 'Describe the scenario without people or contact details.');
    const { client_request_id: _c, ...input } = a;
    return { structured: await d.adapter.publishScenario(p, input as never) };
  },
  async list_jobs(p, a, _d) {
    const jobs = await listMcpJobs(p, { status: a.status, kind: a.kind, since: a.since, workshop_id: a.workshop_id, tpid: a.tpid, limit: a.limit ?? 25 });
    // A list is a summary: results stay behind get_job so that a brief stays small.
    return { structured: { jobs: jobs.map((j) => ({ ...jobView(j), has_result: j.status === 'succeeded' })) } };
  },
  async find_artifacts(p, a, d) {
    if (!a.build_tag && !a.file_name && !a.tpid && !a.customer_name) throw new ToolError(CODES.VALIDATION_FAILED, `Give a build tag, a file name, an ${TERMS.accountNumber} or an organisation name.`);
    const found = await d.adapter.findArtifacts(p, { build_tag: a.build_tag, file_name: a.file_name, tpid: a.tpid, customer_name: a.customer_name, kind: a.kind, limit: a.limit ?? 10 });
    return { structured: { artifacts: found.map((x) => ({ ...withLinks(p, d, x, x.library), library: undefined })) } };
  },
  async get_demo_hosting(p, a, d) {
    return { structured: { servers: await d.adapter.listHosting(p, { workshop_id: a.workshop_id, tpid: a.tpid, expiring_within_days: a.expiring_within_days }) } };
  },
  async set_demo_hosting(p, a, d) {
    return { structured: { server: await d.adapter.setHosting(p, a.server_id, a.action, Math.min(a.days ?? d.config.hosting.default_days, d.config.hosting.max_days)) } };
  },
  async record_outcome(p, a, d) {
    if (!a.workshop_id === !a.scenario_id) throw new ToolError(CODES.VALIDATION_FAILED, 'Give either a workshop or a library scenario, not both.');
    refuseContact(a.note ?? '', 'The note', 'Figures and roles only, no contact details.');
    const { client_request_id: _c, ...input } = a;
    return { structured: await d.adapter.recordOutcome(p, input as never) };
  },

  // ---- contract 2.1.0 ----
  async review_case(p, a, d) {
    await requireGithub(p, d);
    const meta = await workshopMeta(p, d, a.workshop_id);
    const web = a.web_research !== false;
    const job = await startModelJob(p, d, 'case_review', a.workshop_id, web ? 480 : 240, (ctx) => d.adapter.reviewCase(p, a.workshop_id, web, ctx), meta);
    return { structured: started(job, 20, web ? 8 : 4) };
  },
  // ---- contract 2.12.0: the cost and benefit brought up to date from Cowork ----
  async adjust_case(p, a, d) {
    const instruction = String(a.instruction ?? '').trim();
    if (!instruction) throw new ToolError(CODES.VALIDATION_FAILED, 'Say what to change in the case.', 'Give the change in plain words, with each figure and where it comes from.');
    refuseContact(instruction, 'The instruction', 'Figures and roles only: replace people with their roles and remove contact details, then try again.');
    await requireGithub(p, d);
    const meta = await workshopMeta(p, d, a.workshop_id);
    const job = await startModelJob(p, d, 'case_adjust', a.workshop_id, 180, (ctx) => d.adapter.adjustCase(p, a.workshop_id, instruction, ctx), meta);
    return { structured: started(job, 15, 3) };
  },
  async build_customer_demo(p, a, d) {
    const customer = String(a.customer_name ?? '').trim();
    if (!customer || /[\r\n]/.test(customer)) throw new ToolError(CODES.VALIDATION_FAILED, 'Give one organisation name.');
    refuseContact(customer, 'The organisation name');
    const { features } = await requireGithub(p, d);
    if (!features.demo_production?.film) {
      throw new ToolError(CODES.FEATURE_DISABLED, features.demo_production?.film_reason ?? 'The Studio cannot make the required movie.', 'Try again when movie production is available.');
    }
    const job = await startModelJob(p, d, 'production', '', 30 * 60, async (ctx) => {
      const pack = await d.adapter.buildCustomerDemo(p, customer, ctx);
      return {
        ...pack, deck: withLinks(p, d, pack.deck), plugin: withLinks(p, d, pack.plugin), demo_documents: withLinks(p, d, pack.demo_documents),
        next_step: 'Fetch plugin, deck and demo_documents by ID with get_artifact. Use ZIP parts for the deck and inline true for small ZIPs. Check each size and SHA-256 before publishing to output/. The movie is in the deck. This is an illustration with assumptions, not how the organisation works or a live run.',
      };
    }, { customer_name: customer });
    return { structured: started(job, 25, 30) };
  },
  async produce_demo(p, a, d) {
    await requireGithub(p, d);
    const scope = a.scope ?? 'full';
    await d.adapter.checkProduction(p, a.workshop_id, scope);
    const meta = await workshopMeta(p, d, a.workshop_id);
    // contract 2.17.0: each version of the film in another language takes about six minutes more.
    const languages = [...new Set((a.film_languages ?? []) as Locale[])];
    const more = languages.length * 6;
    // sizzle_video, demo_recording, theme and music are accepted for older plugins and ignored: the deck carries the concept film, and
    // film_style sets its style.
    const job = await startModelJob(p, d, 'production', a.workshop_id, ((scope === 'video_deck' ? 8 : 10) + more) * 60, async (ctx) => {
      const res = await d.adapter.produceDemo(p, a.workshop_id, {
        redesign: a.redesign === true, scope, ...(a.plugin_audience === 'customer' ? { pluginAudience: 'customer' as const } : {}),
        ...(a.film_style ? { theme: a.film_style } : {}), ...(languages.length ? { languages } : {}),
      }, ctx);
      return {
        ...res, deck: withLinks(p, d, res.deck), ...(res.video ? { video: withLinks(p, d, res.video) } : {}),
        ...(res.plugin ? { plugin: withLinks(p, d, res.plugin) } : {}), ...(res.demo_documents ? { demo_documents: withLinks(p, d, res.demo_documents) } : {}),
        ...(res.film_languages ? { film_languages: res.film_languages.map((v) => (v.video ? { ...v, video: withLinks(p, d, v.video) } : v)) } : {}),
      };
    }, meta);
    return { structured: started(job, 25, 10 + more) };
  },

  // ---- contract 2.2.0: the service owners' view (the adapter refuses anyone else with FORBIDDEN) ----
  async get_usage_report(p, a, d) {
    return { structured: await d.adapter.usageReport(p, { days: a.days ?? 30, include: a.include ?? [], limit: a.limit ?? 200 }) };
  },
  async get_patterns(p, _a, d) {
    return { structured: await d.adapter.patterns(p) };
  },
  async inspect_workshops(p, a, d) {
    return { structured: await d.adapter.inspectWorkshops(p, a.workshop_ids, a.include ?? []) };
  },

  // ---- contract 2.4.0: moving work, and the demo designed on the Studio ----
  async move_workshop(p, a, d) {
    return { structured: await d.adapter.moveWorkshop(p, a.workshop_id, a.process_id) };
  },
  async get_demo_design(p, a, d) {
    const design = await d.adapter.demoDesign(p, a.workshop_id, a.documents === true);
    const { documents_zip: zip, ...rest } = design;
    return { structured: { ...rest, ...(zip ? { documents_zip: withLinks(p, d, zip) } : {}) } };
  },

  // ---- contract 2.3.0, on the Copilot Cowork scenario library since 2.16.0 (read-only, the same for everyone) ----
  async browse_cowork_scenarios(_p, a, d) {
    const [list, open] = await Promise.all([libraryList(d.origin), openAt(a)]);
    const hits = open.matches.slice(0, 12);
    return {
      // The app reads the library; the model reads the sentence, so that its context stays small.
      structured: { app: 'cowork-scenarios', open: open.at, ...list },
      text: `The Copilot Cowork scenario library is open${open.label ? ` at ${open.label}` : ''}: ${list.meta.skills} ready-made skills across ${list.meta.industries} `
        + `industries and ${list.meta.functions} functions, each with a movie of Cowork at work, made-up sample files and an example of what it produces.`
        + `${hits.length ? ` Skills there: ${hits.map((s) => `${s.title} (${s.persona}; skill ${s.skill})`).join('; ')}.` : ''}`
        + ' The user browses, watches a movie and chooses Build this for my organisation; the app then sends their request (the skill, the organisation, the persona'
        + ' and what they know) as their next message. Wait for it, then call prepare_cowork_demo. Do not describe the app\'s contents unless the user asks.',
    };
  },
  async list_cowork_scenarios(_p, _a, d) {
    const list = await libraryList(d.origin);
    // For the app only: it reads the structured result; a short text keeps the whole answer inside the 64 KiB Cowork passes to an app.
    return { structured: list, text: `The Copilot Cowork scenario library, version ${list.library.version}: ${list.meta.skills} skills across ${list.meta.industries} industries.` };
  },
  async get_cowork_scenario(p, a, d) {
    const { lib, s } = await skillOf(a);
    // The skill's files, each fetched with get_artifact (or opened by a person with its signed link).
    const [view, files] = await Promise.all([skillView(s, lib, d.origin, (a.include ?? []) as SkillPart[]), libraryArtifacts(s.skill)]);
    return { structured: {
      ...view, files: files.map((f) => withLinks(p, d, f, true)),
      next_step: 'For a tailored pre-workshop demo, use prepare_cowork_demo. No library download is required. For the original files, use get_artifact with each files[].artifact_id and inline false, then its parts. If a ZIP part is missing use if_not_saved. Never substitute newly generated files for library originals.',
    } };
  },
  async get_cowork_media(_p, a) {
    const part = await mediaPart(a.kind, a.name, a.offset ?? 0);
    return { structured: part, text: `${a.name}: bytes ${part.offset} to ${part.next_offset} of ${part.total_bytes}${part.done ? ', the last part' : ''}.` };
  },
  async prepare_cowork_demo(_p, a, d, ctx) {
    const { lib, s } = await skillOf(a);
    let details = demoDetails(a);
    if (!details.customer_name) {
      const answer = ctx.answers?.[DEMO_ASK];
      if (answer && answer.action !== 'accept') {
        return { structured: { status: answer.action === 'decline' ? 'declined' : 'cancelled', changed: false,
          message: `The form was closed without naming the organisation, so nothing was prepared. Ask the user who the demo of "${s.title}" is for.` } };
      }
      if (answer) details = demoDetails({ ...a, ...answer.content });
      else if (ctx.canAsk) return { structured: {}, ask: { key: DEMO_ASK, params: demoForm(s, a, ctx.titled ?? false) } };
    }
    if (!details.customer_name) {
      return { structured: { status: 'needs_input', missing: ['customer_name'], scenario: { skill: s.skill, scenario_id: s.scenario_id, title: s.title, persona: s.persona },
        message: `Ask the user which organisation the demo of "${s.title}" is for, the persona to target (the skill's is ${s.persona}) and what they know, then call prepare_cowork_demo again.` } };
    }
    refuseContact(`${details.persona_role ?? ''} ${details.business_unit ?? ''} ${details.notes ?? ''}`, 'The demo details', 'Name roles, never people, and remove contact details.');
    const plan = await skillDemoPlan(s, lib, details, d.origin);
    const file = plan.evidence_file;
    // The model reads the plan without the file's body; the file itself comes with the result, and in full in structuredContent.
    const { content: _body, ...brief } = file;
    return {
      structured: plan,
      text: JSON.stringify({ ...plan, evidence_file: { ...brief, content: 'Attached to this result as a file (and in structuredContent.evidence_file.content).' } }),
      extra: [{ type: 'resource', resource: { uri: `rs://scenario-library/${s.skill}/${encodeURIComponent(file.file_name)}`, mimeType: 'text/markdown', text: file.content } }],
    };
  },

  // ---- contract 2.6.0: setting up from Cowork, always the signed-in person's own connection and choices ----
  async set_up_studio(p, _a, d) {
    const s = await d.adapter.setup(p, { shown: true });
    // The card reads the setup; the model reads what to do next.
    return { structured: s, text: setupSentence(s) };
  },
  async get_studio_setup(p, _a, d) {
    return { structured: await d.adapter.setup(p) };
  },
  async save_studio_setup(p, a, d) {
    const { state, saved } = await d.adapter.saveSetup(p, a);
    return { structured: { ...state, saved } };
  },

  // ---- contract 2.7.0: what the Studio can do ----
  async show_studio_start(p, _a, d) {
    // Where they left off is a courtesy: the card opens without it rather than wait on, or fail with, the journey.
    const customers = await d.adapter.journey(p, { limit: 3 }).then((j) => j.customers, () => undefined);
    const state = startState(p, await d.adapter.status(p), customers);
    return { structured: state, text: startSentence(state) };
  },

  // ---- contract 2.8.0: the workshop pack (no model runs) ----
  async set_engagement(p, a, d) {
    const { workshop_id: id, client_request_id: _c, ...input } = a;
    // Roles and figures only: what the account team writes here reaches the internal decks.
    refuseContact([input.objective, input.persona, input.buyer, input.sponsor_role, input.budget_owner_role, ...(input.attendees ?? []), input.account?.note, input.cohort?.user_type,
      ...Object.values(input.leads ?? {}), ...(input.targets ?? []).flatMap((t: Record<string, string>) => [t.persona, t.work, t.why, t.source])].filter(Boolean).join('\n'), 'The engagement');
    return { structured: await d.adapter.setEngagement(p, id, input) };
  },
  async get_question_bank(p, a, d) {
    return { structured: await d.adapter.questionBank(p, a.workshop_id, a.sets ?? []) };
  },
  async next_questions(p, a, d) {
    return { structured: await d.adapter.nextQuestions(p, a.workshop_id, String(a.notes ?? ''), a.limit ?? 3) };
  },
  async plan_pilot(p, a, d) {
    const { workshop_id: id, client_request_id: _c, ...input } = a;
    refuseContact([input.user_type, input.budget_owner_role, input.scope, input.usage?.note, ...(input.kpis ?? []).flatMap((k: Record<string, string>) => [k.name, k.owner, k.source, k.how])].filter(Boolean).join('\n'), 'The pilot plan');
    return { structured: await d.adapter.planPilot(p, id, input) };
  },

  // ---- contract 2.9.0: the account position and the journey (no model runs) ----
  async set_account_position(p, a, d) {
    const pos = a.position;
    if (pos && typeof pos === 'object') {
      // Figures are not scanned (a long number is not a telephone number); the words are.
      const words = [pos.statement, ...(pos.levers?.top_down ?? []), ...(pos.levers?.bottom_up ?? []), ...(pos.caveats ?? []),
        ...(pos.engagements ?? []).flatMap((e: Args) => [e.summary, e.use_cases, e.personas, e.risks, e.next])].filter((v) => typeof v === 'string').join('\n');
      refuseContact(words, 'The account position', 'Run rs_position.py again (it removes addresses and telephone numbers) and send the file it writes.');
    }
    return { structured: await d.adapter.setAccountPosition(p, { position: pos, workshop_id: a.workshop_id, customer_name: a.customer_name, new_customer: a.new_customer === true }) };
  },
  async get_journey(p, a, d) {
    const { customers } = await d.adapter.journey(p, { customer_name: a.customer_name, tpid: a.tpid, workshop_id: a.workshop_id, limit: a.limit });
    return { structured: { customers, next_step: journeyNext(customers, a.customer_name) } };
  },

  // ---- contract 2.13.0: the programme in view (no model runs) ----
  async record_review(p, a, d) {
    const input = { status: a.status, blockers: a.blockers, help_needed: a.help_needed, learnings: a.learnings, next_steps: a.next_steps };
    const words = [input.blockers, input.help_needed, input.learnings, input.next_steps].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    if (!input.status && !words.length) {
      throw new ToolError(CODES.VALIDATION_FAILED, 'Say how the work stands, or what was said about it.',
        'Give the status (on_track, at_risk, blocked or done) and what is in the way, the help needed, what was learned or the next steps.');
    }
    refuseContact(words.join('\n'), 'The review');
    return { structured: await d.adapter.recordReview(p, a.workshop_id, input) };
  },

  // ---- contract 2.15.0: skills built with the team in Cowork (no model runs) ----
  async import_skills(p, a, d) {
    const file = decodeFile(a.file, 'The file');
    const max = d.config.limits.max_evidence_mb;
    if (file.length > max * MB) throw new ToolError(CODES.FILE_REJECTED, `The file is larger than ${max} MB.`, 'Send fewer skills at a time, or leave out large sample files.');
    return { structured: await d.adapter.importSkills(p, a.workshop_id, { name: String(a.file_name), bytes: file }, a.moment) };
  },

  // ---- contract 2.17.0: the goal, an app's package, the pipeline and Autopilot ----
  async set_goal(p, a, d) {
    const { workshop_id: id, client_request_id: _c, draft, confirm, ...fields } = a;
    if (draft === true && confirm === true) {
      throw new ToolError(CODES.VALIDATION_FAILED, 'A draft cannot be confirmed in the same call: the user has not seen it yet.',
        'Call set_goal with draft true, show the goal to the user, then call set_goal with confirm true when they agree.');
    }
    // Roles and ideas only: the goal reaches the decks.
    const measures = (fields.measures ?? []).flatMap((m: Args) => [m.name, m.today, m.target, m.by]);
    refuseContact([fields.outcome, ...measures, fields.objective, fields.attendees, ...(fields.agenda ?? []).map((r: Args) => r.item), ...(fields.expect ?? [])]
      .filter((v) => typeof v === 'string' && v).join('\n'), 'The goal', 'Name roles, never people, and remove contact details, then try again.');
    const input: GoalInput = { ...fields, ...(confirm !== undefined ? { confirm } : {}) };
    if (draft !== true) return { structured: await d.adapter.setGoal(p, id, input) };
    await requireGithub(p, d);
    const meta = await workshopMeta(p, d, id);
    // What is given (the outcome in the user's words, the length, who attends, the ideas) is saved first: the draft is written from it.
    if (Object.keys(input).length) await d.adapter.setGoal(p, id, input);
    const job = await startModelJob(p, d, 'goal', id, 60, (ctx) => d.adapter.draftGoal(p, id, ctx), meta);
    return { structured: started(job, 10, 1) };
  },
  async export_app_package(p, a, d) {
    const made = await d.adapter.exportAppPackage(p, a.workshop_id, String(a.plan_id));
    return {
      structured: {
        ...made, artifact: withLinks(p, d, made.artifact),
        next_step: 'Fetch the zip with get_artifact and give it to the user. To build the app, they give prompt.md to Cowork\'s app builder or Copilot Code; README.md says how to publish it on Copilot Managed Runtime.',
      },
    };
  },
  async get_pipeline_proposal(p, a, d) {
    const proposal = await d.adapter.pipelineProposal(p, a.workshop_id, existingOf(a.existing));
    const state = pipelineState(proposal);
    // The app reads the proposal; the model reads the sentence, which says what to do next.
    return {
      structured: { ...state, counts: proposal.counts, existing_from: proposal.existing_from, web_url: workshopUrl(a.workshop_id, 'design') },
      text: pipelineSentence(state),
    };
  },
  async approve_pipeline_proposal(p, a, d) {
    const out = await d.adapter.approvePipeline(p, a.workshop_id, String(a.proposal_id), existingOf(a.existing), a.include ?? []);
    const toDo = Array.isArray(out.to_do) ? out.to_do.length : 0;
    return { structured: { ...out, next_step: toDo ? WRITE_PIPELINE : 'Nothing to write: the CRM already has every line. Tell the user.' } };
  },
  async record_pipeline_result(p, a, d) {
    const results = (a.results as Args[]).map(resultOf);
    const out = await d.adapter.recordPipeline(p, a.workshop_id, results, a.proposal_id);
    const counts = out.counts as { committed: number; unresolved: number; outstanding: number } | undefined;
    const next = !results.length || !counts
      ? `Nothing was recorded. excel is the pipeline as an Excel sheet: fetch it with get_artifact and give it to the user to enter in ${TERMS.crm} by hand.`
      : counts.unresolved
        ? 'Some writes did not work (state unresolved). For a result that was not clear, read the CRM again before any retry. Give the user the Excel sheet (excel) for what is not in the CRM.'
        : counts.outstanding
          ? 'Write the next operation in to_do with the CRM tool, then record it here.'
          : 'Everything is in the CRM. Tell the user.';
    return { structured: { ...out, ...(out.excel ? { excel: withLinks(p, d, out.excel) } : {}), next_step: next } };
  },
  async pair_autopilot(p, a, d) {
    const paired = await d.adapter.pairAutopilot(p, String(a.code ?? ''));
    return { structured: { ...paired, next_step: `You now work in the Studio for ${paired.owner || 'your owner'}. Call get_studio_status to start.` } };
  },
};

/** What the model does with an approved pipeline proposal (contract 2.17.0). */
const WRITE_PIPELINE = 'Write each operation in to_do with the connected CRM tool (such as Dynamics 365 Sales), one at a time, the opportunity first, '
  + 'each description exactly as given: its reference finds the record again. After each write, call record_pipeline_result with its key and state: '
  + 'committed with crm_id, failed with the error, or unknown. After a timeout or an answer that is not clear, read the CRM again before any retry. '
  + 'If no CRM tool is connected, record each key as failed with the error "No CRM tool is connected": the answer has the Excel sheet.';

/** What the connected CRM tool read for the account (get_pipeline_proposal, approve_pipeline_proposal), as the pipeline reconciles it. */
function existingOf(e: Args | undefined): ExistingRecord[] | undefined {
  if (!e || typeof e !== 'object') return undefined;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const one = (kind: ExistingRecord['kind'], r: Args): ExistingRecord => {
    const [id, number, due, workload, status, commitment, description, parent] = [r.id, r.number, r.due, r.workload, r.status, r.commitment, r.description, r.opportunity].map(text);
    return {
      kind, name: text(r.name) ?? number ?? id ?? '', ...(id ? { id } : {}), ...(number ? { number } : {}), ...(due ? { due } : {}),
      ...(typeof r.monthly === 'number' && Number.isFinite(r.monthly) ? { monthly: r.monthly } : {}), ...(workload ? { workload } : {}),
      ...(status ? { status } : {}), ...(commitment ? { commitment } : {}), ...(description ? { text: description } : {}),
      ...(kind === 'milestone' && parent ? { parent } : {}),
    };
  };
  return [...((e.opportunities ?? []) as Args[]).map((r) => one('opportunity', r)), ...((e.milestones ?? []) as Args[]).map((r) => one('milestone', r))];
}

/** A CRM record number (7-0000000001), as opposed to a record's ID. */
const CRM_NUMBER = /^\d+-[A-Z0-9]{4,}$/i;
/** One write as record_pipeline_result takes it: committed with the record it made or changed, or failed or unknown with what went wrong. */
function resultOf(r: Args): OperationResult {
  const id = typeof r.crm_id === 'string' ? r.crm_id.trim() : '';
  const record = id ? (CRM_NUMBER.test(id) ? { number: id } : { id }) : {};
  if (r.state === 'committed') return { key: String(r.key), ok: true, ...record };
  const said = typeof r.error === 'string' ? r.error.trim() : '';
  return { key: String(r.key), ok: false, error: said || (r.state === 'unknown' ? 'The CRM tool gave no clear answer. Read the CRM again before any retry.' : 'The CRM tool said the write failed.') };
}

/** What to do with a journey: the next step to offer, or how to start when the organisation has no work in the Studio. */
function journeyNext(customers: CustomerJourney[], asked?: string): string {
  if (!customers.length) {
    const who = asked?.trim() || 'the organisation';
    if (!ACCOUNT_POSITION) return `Nothing for ${who} is in Reimagination Studio yet. Offer to reimagine one team's process from its own material (reimagination-studio-reimagine), or to suggest work worth changing (reimagination-studio-suggest-demo).`;
    return `Nothing for ${who} is in Reimagination Studio yet. Offer two ways to start: plan the account, once (reimagination-studio-plan-account: `
      + `the account's figures with reimagination-studio-account-position, the play, and the teams' work to target, in the account briefing deck), or build a `
      + 'demo for one team\'s work (reimagination-studio-build-demo).';
  }
  return 'For each organisation, offer its newest workshop\'s next step (next.say, taken by the skill in next.skill), most recent first, and let the user choose; '
    + 'when an organisation has a position, lead with its headline and plays. The account\'s own workshop (process "Account plan") keeps the account plan: '
    + 'a demo it suggests goes to a workshop of its own for that team\'s work, so hand it over without that workshop\'s ID. Never start a step the user did not choose.';
}

function rateLimit(p: Principal, d: ToolDeps) {
  const max = d.config.rate_limits.calls_per_minute;
  const now = Date.now();
  const me = actorOf(p.user).partition;
  const recent = (calls.get(me) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= max) {
    calls.set(me, recent);
    throw new ToolError(CODES.RATE_LIMITED, `More than ${max} Studio calls in a minute.`, 'Wait and try again.', Math.max(1, Math.ceil((60_000 - (now - recent[0])) / 1000)));
  }
  recent.push(now);
  calls.set(me, recent);
}

/** Tools that read across workspaces already, or only the caller's own records: they always run as the caller. */
const AS_CALLER = new Set(['get_studio_status', 'get_job', 'list_jobs', 'get_usage_report', 'get_patterns', 'inspect_workshops',
  'set_up_studio', 'get_studio_setup', 'save_studio_setup', 'show_studio_start', 'pair_autopilot', 'build_customer_demo']);

/**
 * contract 2.17.0: an Autopilot calls only the tools lib/identity/autopilot.ts allows it, never the pipeline's approval or its
 * record of CRM writes, and nothing but pair_autopilot until its owner has paired it.
 */
function guardAgent(name: string, p: Principal): void {
  const agent = actorOf(p.user).agent;
  if (!agent) return;
  if (!agent.owner && name !== 'pair_autopilot') {
    throw new ToolError(CODES.FORBIDDEN, 'This Autopilot is not paired with a person yet.',
      'Its owner opens Settings in Reimagination Studio, chooses Pair my Autopilot and gives it the code. Then call pair_autopilot with that code.');
  }
  if (!agentMayCall(name)) throw new ToolError(CODES.FORBIDDEN, AGENT_REFUSED, 'Tell your owner what is needed. They do it in Reimagination Studio.');
}

/**
 * Calls a handler with a per-user rate limit and idempotency on client_request_id (per user and tool, kept for 24 hours). A service
 * owner's call may run in a colleague's workspace: the one `as_user` names, or the one that holds the workshop, process, artifact or
 * demo server it names (lib/studio-mcp/owners.ts). Limits and idempotency stay the caller's. An Autopilot calls only what it may.
 */
export async function runTool(name: string, p: Principal, args: Args, d: ToolDeps, ctx: ToolContext = {}): Promise<ToolOutput> {
  const h = HANDLERS[name];
  if (!h) throw new ToolError(CODES.NOT_FOUND, `Unknown tool ${name}.`);
  guardAgent(name, p);
  const { as_user: asUser, ...rest } = args;
  // A question (a form to fill, or needs_input) is not an answer to keep: the same call made again after it is answered does the work.
  const final = (out: ToolOutput) => !out.ask && (out.structured as { status?: unknown } | undefined)?.status !== 'needs_input';
  return once(actorOf(p.user).partition, name, typeof rest.client_request_id === 'string' ? rest.client_request_id : undefined, async () => {
    rateLimit(p, d);
    const q = AS_CALLER.has(name) ? p : await principalFor(name, p, rest, typeof asUser === 'string' ? asUser : undefined);
    // The workspace is made current first (a newer Adventure Works sample, as opening the Studio gives); that never stops the tool.
    if (!AS_CALLER.has(name)) await d.adapter.prepareWorkspace?.(q).catch((error) => console.error('[mcp] preparing the workspace:', (error as Error)?.message));
    return h(q, rest, d, ctx);
  }, final);
}
