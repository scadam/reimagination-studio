import JSZip from 'jszip';
import { z } from 'zod';
import { analyseWorkshop, type AnalysisScope } from '../analysis';
import { analyseQuick } from '../analysis/quick';
import { storylineFor, taskFit } from '../analysis/storyline';
import { isAdmin, track } from '../analytics';
import { confirmToday, draftBrief, updateBrief } from '../brief';
import { adjustCase as adjustStudioCase } from '../case/adjust';
import { findCash } from '../case/cash';
import { createCustomerProcess, createWorkshop as createStudioWorkshop, getWorkshop, keys, moveWorkshop, NotFound, now, readSettings, readTree, serialise, updateTree, updateWorkshop } from '../data';
import { FILM_STYLES, INTERNAL_STYLES, MODEL_FREE_STYLES, PACK_STYLES, placeDeckImage, type ContactsRemoved, type DeckStyle } from '../deck/render';
import { isDemo } from '../env';
import { addEvidence as addStudioEvidence } from '../evidence';
import { cmrAppPackage } from '../export/cmr-app';
import { PluginInputError, scanInternalIdentifiers } from '../export/scenario';
import { filmAvailable, renderVariantVideo } from '../film/render';
import { forgeSkill } from '../forge';
import { importSkills as importStudioSkills, SkillImportError } from '../forge/import';
import { connection } from '../github';
import { BadRequest } from '../http';
import { DEFAULT_LOCALE, localeInfo, type Locale } from '../i18n/locales';
import { tFor } from '../i18n/catalogs';
import { redeemPairing } from '../identity/autopilot';
import type { User } from '../identity/session';
import { LIBRARY_USER, spaceOf } from '../identity/library';
import { readInsights } from '../insights/load';
import { namesOf, patternInputs } from '../insights/report';
import { canAddLanguage, writeFilmLanguage } from '../kit/language';
import { themeOf } from '../kit/theme';
import { forgedBySuggestion, serverByNeed } from '../links';
import { buildDemoServer } from '../mcp/build';
import { callsInLast, hostedId, readHosting, type HostedEntry } from '../mcp/hosting';
import { demoUrl, readDemoServer, revokeDemoServer, updateDemoServer } from '../mcp/servers';
import { routingNow, type EvidenceMoment, type FilmTheme, type Process, type ServerRef, type TaskCanvas, type Workshop, type WorkshopReview } from '../model';
import { caseView as packCase, discoveryKit, finopsChecklist, hypothesis, libraryView, nextQuestions as nextFrom, packData, planPilot as makePilot, suggestedPath, type PilotInput } from '../pack';
import {
  approvePipelineProposal, getPipelineProposal, journalCounts, PipelineError, pipelineWorkbook, recordPipelineResult, type ExistingRecord, type OperationResult, type PipelineProposal,
} from '../pipeline';
import { briefingPersonas, headline, parsePosition, PositionError, positionSummary, snapshotOf, type AccountPosition } from '../position';
import { ACCOUNT_PROCESS, ACCOUNT_WORKSHOP, isAccountProcess, matchCustomer } from '../position/customer';
import type { CustomerJourney } from '../position/journey';
import { customerPosition, journeys, type JourneyQuery } from '../position/load';
import { scenarioById } from '../scenarios/catalog';
import { TERMS } from '../terms';
import { claimRun, nextVersion, prepareDeck, produceDemo, productionFeatures, ProductionLimit, productionNeeds, ProductionNotReady, runsLeft } from '../production';
import { productionConfig } from '../production/config';
import { packagedArtifact } from '../scenarios/packaged';
import { libraryCatalog } from '../scenario-library/catalog';
import { libraryArtifact } from '../scenario-library/files';
import { hasToday, todayTime } from '../stages';
import { unseenReleases } from '../whats-new';
import type {
  StudioAdapter, AnalysisParts, ArtifactQuery, ContactsRemovedResult, EngagementInput, FilmLanguageResult, FilmResult, GoalInput, GoalResult, ProcessQuery, ProcessSummary,
  ProductionResult, ProductionScope, ReviewInput, ScenarioQuery, StudioStatus, WorkshopView,
} from './adapter';
import { demoDesignView, designView } from './design';
import { addArtifact, artifactBytes, findStored, freshTag, listForWorkshop, readIndex, searchArtifacts, toInfo, type StoredArtifact } from './artifacts';
import { isCurator, mcpConfig } from './config';
import { buildCustomerDemo } from './customer-demo';
import { CODES, ToolError } from './errors';
import { findScenarios, libraryReady, personaliseScenario, publishScenario } from './library';
import { makeDeck, makePlugin, identifiersOf, taggedName, ZIP } from './packs';
import { deckPack } from './deck-pack';
import { recordOutcome } from './outcomes';
import { refreshSample } from '../sample';
import { connectUrl, saveSetup, setupAdvice, setupState, type SetupInput } from './setup';
import type { AccountLinks, ArtifactInfo, Audience, EvidenceResult, EvidenceUpload, HostedServer, ImageSlot, JobContext, OutcomeInput, PersonaliseAccount, Principal, Scenario, Segment } from './types';
import { DEFAULT_PARTS, EVIDENCE_TEXT_BUDGET, EVIDENCE_TEXT_CHARS, INSPECT_PARTS, inspectView, MAX_INSPECT, patternsView, usageView, type EvidenceRead, type InspectPart } from './insights';
import { getJson, putJson, store } from '../store';
import { asIsSteps, caseView, fullAnalysisParts, gapsOf, goalResult, goalView, linksOf, processSummary, todayReview, webUrl, workshopUrl, workshopView } from './views';

const DAY = 86_400_000;
const MAX_CANVASES = 12;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** The targets forge_skills shapes skills for (autopilot since contract 2.17.0). */
const FORGE_TARGETS = ['cowork', 'autopilot', 'copilot-studio'] as const;
type ForgeTarget = (typeof FORGE_TARGETS)[number];

const text = (max: number) => z.string().max(max);
const Status = z.enum(['met', 'likely', 'unknown', 'not_met']);
const CanvasSchema = z.object({
  title: text(120).min(1), persona_role: text(120).min(1), steps: z.array(text(200)).max(12).optional(), sources: z.array(text(120)).max(12).optional(), output: text(200).optional(),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'ad_hoc']).optional(), runners: z.number().int().min(1).optional(), designers: z.number().int().min(1).optional(),
  measure: z.object({ name: text(120), unit: text(40).optional(), baseline: z.number().optional(), target: z.number().optional(), basis: text(300).optional() }).optional(),
  budget_owner_role: text(120).optional(),
  tests: z.object({ suits_cowork: Status.optional(), has_number: Status.optional(), has_budget_owner: Status.optional(), designed_by_few_run_by_many: Status.optional() }).optional(),
});

const messageOf = (error: unknown): string => (error instanceof Error && error.message ? error.message : 'The Studio could not complete this step.');

/** The organisation, the process and the account links behind a workshop. */
async function contextOf(user: User, w: Workshop) {
  const tree = await readTree(user);
  const process = tree.processes.find((x) => x.id === w.processId);
  const customer = tree.customers.find((c) => c.id === process?.customerId);
  return { tree, process, customer, customerName: customer?.name ?? w.context.customer, links: linksOf(process) };
}

const localeOf = async (user: User): Promise<Locale> => (await readSettings(user)).language ?? DEFAULT_LOCALE;

const hostedStatus = (e: Pick<HostedEntry, 'stopped' | 'expiresAt'>): HostedServer['status'] => (e.stopped ? 'stopped' : Date.parse(e.expiresAt) < Date.now() ? 'expired' : 'running');

/**
 * Sets a server's expiry `days` from today and brings it back to life. With `keepLonger`, an expiry already further away stays, so that
 * extending a server, or building one that already exists again, never shortens a trial that is running.
 */
async function setExpiry(user: User, workshopId: string, token: string, days: number, keepLonger = false): Promise<string> {
  const until = Date.now() + days * DAY;
  let expiresAt = '';
  await updateDemoServer(token, (s) => {
    const current = s.revoked ? 0 : Date.parse(s.expiresAt) || 0;
    expiresAt = new Date(keepLonger ? Math.max(current, until) : until).toISOString();
    s.expiresAt = expiresAt;
    delete s.revoked;
  });
  await updateWorkshop(user, workshopId, (w) => { const r = w.servers.find((x) => x.token === token); if (r) r.expiresAt = expiresAt; }).catch((error) => { if (!(error instanceof NotFound)) throw error; });
  return expiresAt;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'server';

/** Takes a server this module made down again: its address stops answering and the workshop forgets it. */
async function dropServer(user: User, workshopId: string, ref: ServerRef): Promise<void> {
  if (ref.token) await revokeDemoServer(ref.token);
  await updateWorkshop(user, workshopId, (w) => { w.servers = w.servers.filter((s) => s.id !== ref.id); });
}

class StudioMcpAdapter implements StudioAdapter {
  // ---------------- status, processes, workshops, evidence ----------------
  async prepareWorkspace(p: Principal): Promise<void> {
    await refreshSample(p.user);
  }

  async status(p: Principal): Promise<StudioStatus> {
    const [conn, settings] = await Promise.all([connection(p.user), readSettings(p.user)]);
    // The link leads back to Cowork once GitHub is connected (the setup card, set_up_studio, is the better way in).
    const connect_url = connectUrl();
    const t = tFor(settings.language ?? DEFAULT_LOCALE);
    return {
      github: conn ? { status: 'connected', login: conn.login, connect_url } : { status: 'not_connected', connect_url },
      setup: setupAdvice(Boolean(conn), settings),
      web_url: webUrl(),
      roles: ['user', ...(isCurator(p.user) ? ['curator'] : []), ...(isAdmin(p.user) ? ['admin'] : [])],
      features: {
        forge: true, build_mcp: true, presentation: true, plugin_export: true, onedrive_delivery: mcpConfig().onedrive_delivery,
        scenario_library: true, personalise: true, demo_hosting: true, outcomes: true, case_review: true, service_insights: isAdmin(p.user),
        any_workspace: isAdmin(p.user), cowork_scenarios: true,
        demo_production: productionFeatures(),
      },
      // contract 2.17.0: what is new for this person, in their language; the Studio's What's new marks it seen, not this.
      whats_new: unseenReleases(settings.whatsNewSeen).map((r) => ({ id: r.id, version: r.version, title: t(r.title), points: r.points.map((k) => t(k)) })),
    };
  }

  async findProcesses(p: Principal, q: ProcessQuery): Promise<ProcessSummary[]> {
    const tree = await readTree(p.user);
    const customers = new Map(tree.customers.filter((c) => !c.sample).map((c) => [c.id, c]));
    const wantCustomer = q.customer_name?.trim().toLowerCase();
    const wantProcess = q.process_name?.trim().toLowerCase();
    const found = tree.processes.filter((pr) => {
      const c = customers.get(pr.customerId);
      return Boolean(c)
        && (!wantCustomer || c!.name.toLowerCase().includes(wantCustomer))
        && (!wantProcess || pr.name.toLowerCase().includes(wantProcess))
        && (!q.tpid || pr.account?.tpid === q.tpid || c!.tpid === q.tpid)
        && (!q.msx_opportunity_number || (pr.account?.msx_opportunity_numbers ?? []).includes(q.msx_opportunity_number));
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);
    // A workshop made before the tree said how far it got is read once to find out (at most twenty).
    let reads = 0;
    const analysed = async (ref: (typeof tree.workshops)[number]) => {
      if (ref.analysed !== undefined) return ref.analysed;
      if (reads++ >= 20) return false;
      return getWorkshop(p.user, ref.id).then((w) => Boolean(w.analysedAt), () => false);
    };
    const out: ProcessSummary[] = [];
    for (const pr of found) {
      const refs = tree.workshops.filter((w) => w.processId === pr.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const workshops = await Promise.all(refs.map(async (ref) => ({ id: ref.id, name: ref.name, analysed: await analysed(ref), stage: ref.stage })));
      out.push(processSummary(pr, customers.get(pr.customerId)!.name, workshops));
    }
    return out;
  }

  async createProcess(p: Principal, input: { customer_name: string; process_name: string; business_unit?: string; industry?: string; region?: string; summary?: string; account?: AccountLinks }) {
    const { process, newCustomer } = await createCustomerProcess(p.user, input.customer_name, input.process_name, {
      industry: input.industry, region: input.region, businessUnit: input.business_unit, summary: input.summary, account: input.account,
    });
    if (newCustomer) track(p.user, 'customer.create', { d: input.customer_name });
    track(p.user, 'process.create', { d: input.process_name });
    return { process_id: process.id, web_url: webUrl() };
  }

  async createWorkshop(p: Principal, input: { process_id: string; title: string; objective?: string; buyer?: string; persona?: string; date?: string; stage?: string; task_canvases?: TaskCanvas[]; kit_version?: string }) {
    const canvases = (input.task_canvases ?? []).slice(0, MAX_CANVASES);
    const engagement = {
      ...(input.objective ? { objective: input.objective } : {}), ...(input.buyer ? { buyer: input.buyer } : {}), ...(input.persona ? { persona: input.persona } : {}),
      ...(input.date ? { planned_date: input.date } : {}), stage: (input.stage ?? 'pre_workshop') as 'pre_workshop' | 'post_workshop' | 'self_serve',
      ...(input.kit_version ? { kit_version: input.kit_version } : {}),
    };
    const w = await createStudioWorkshop(p.user, input.process_id, input.title, { engagement, ...(canvases.length ? { canvases } : {}) });
    track(p.user, 'workshop.create', { d: input.title });
    return { workshop_id: w.id, web_url: workshopUrl(w.id), canvases_accepted: canvases.length };
  }

  async addEvidence(p: Principal, workshopId: string, items: EvidenceUpload[]): Promise<EvidenceResult[]> {
    await getWorkshop(p.user, workshopId);
    const results: EvidenceResult[] = [];
    for (const it of items) {
      try {
        const added = await addStudioEvidence(p.user, workshopId, it.file_name, it.file, it.description ?? '', { kind: it.kind, classification: it.classification, purpose: it.purpose, ...(it.moment ? { moment: it.moment } : {}) });
        // A task canvas sent as JSON (one canvas or a list) also joins the workshop's canvases, which the analysis reads as primary evidence.
        if (it.kind === 'task_canvas' && /\.json$/i.test(it.file_name)) {
          const parsed = JSON.parse(it.file.toString('utf8')) as unknown;
          const valid = (Array.isArray(parsed) ? parsed : [parsed]).map((c) => CanvasSchema.safeParse(c)).flatMap((r) => (r.success ? [r.data as TaskCanvas] : []));
          if (valid.length) await updateWorkshop(p.user, workshopId, (w) => { w.canvases = [...(w.canvases ?? []), ...valid].slice(0, MAX_CANVASES); });
        }
        results.push({ evidence_id: added.id, file_name: it.file_name, bytes: it.file.length, status: 'accepted' });
      } catch (error) {
        results.push({ file_name: it.file_name, bytes: it.file.length, status: 'rejected', reason: messageOf(error) });
      }
    }
    track(p.user, 'evidence.upload', { w: workshopId, k: items.length, d: [...new Set(items.map((i) => i.file_name.split('.').pop()?.toLowerCase() ?? ''))].join(',') });
    return results;
  }

  async getWorkshop(p: Principal, workshopId: string, include?: string[]): Promise<WorkshopView> {
    const w = await getWorkshop(p.user, workshopId);
    const c = await contextOf(p.user, w);
    const artifacts = !include || include.includes('artifacts') ? await listForWorkshop(p.user, workshopId) : [];
    return workshopView(w, c.process, c.customerName, include, artifacts, await localeOf(p.user));
  }

  // ---------------- long work: each method runs inside a job ----------------
  async prepareAnalysis(p: Principal, workshopId: string, o: { scope: AnalysisScope; confirmToday?: boolean }): Promise<void> {
    if (o.scope !== 'design') return;
    const w = await getWorkshop(p.user, workshopId);
    if (!hasToday(w)) {
      throw new ToolError(CODES.NOT_READY, 'Today\'s process has not been drawn yet, so the new way cannot be made from it.',
        'Run analyse_workshop with scope today first. Show today\'s process to the user, then run scope design with confirm_today once they confirm it.');
    }
    if (o.confirmToday) await confirmToday(p.user, workshopId);
  }

  async analyse(p: Principal, workshopId: string, focus: string | undefined, depth: 'quick' | 'full', ctx: JobContext, options: { web?: boolean; scope?: AnalysisScope } = {}): Promise<Record<string, unknown>> {
    const before = await getWorkshop(p.user, workshopId);
    if (!before.evidence.length && !before.notes.trim() && !before.canvases?.length) {
      throw new ToolError(CODES.NOT_READY, 'The workshop has no evidence, notes or task canvases to analyse.', 'Upload the solution brief with add_evidence, or pass task canvases to create_workshop, then run analyse_workshop again.');
    }
    const scope = options.scope ?? 'all';
    if (depth === 'quick') await analyseQuick(p.user, workshopId, ctx.say, { focus });
    else await analyseWorkshop(p.user, workshopId, ctx.say, { web: options.web === true, focus, scope });
    const w = await getWorkshop(p.user, workshopId);
    // contract 2.17.0: a today run draws today's process only; the user checks it before the new way is made from it.
    if (depth === 'full' && scope === 'today') {
      return {
        workshop_id: workshopId, depth: 'full', scope, today_at: todayTime(w), as_is_steps: asIsSteps(w),
        problems: (w.diagnosis?.problems ?? []).map((x) => x.title), verdicts: w.verdicts ?? [], gaps: gapsOf(w), web_url: workshopUrl(workshopId, 'today'),
        ...todayReview(w),
      };
    }
    return {
      workshop_id: workshopId, depth: w.analysisDepth ?? depth, ...(depth === 'full' && scope !== 'all' ? { scope } : {}), suggested_skills: w.suggestions.length, suggested_mcp_servers: w.toolNeeds.length,
      storyline: storylineFor(w), task_fit: taskFit(w), gaps: gapsOf(w), ...fullAnalysisParts(w),
    };
  }

  async forgeSkills(p: Principal, workshopId: string, suggestionIds: string[] | undefined, target: string | undefined, ctx: JobContext, approvedAssetIds?: string[]): Promise<Record<string, unknown>> {
    if (target !== undefined && !FORGE_TARGETS.includes(target as ForgeTarget)) {
      throw new ToolError(CODES.VALIDATION_FAILED, 'The Studio shapes skills for Cowork, Autopilot and Copilot Studio.', 'Use the target cowork, autopilot or copilot-studio.');
    }
    const w = await getWorkshop(p.user, workshopId);
    if (!w.analysedAt) throw new ToolError(CODES.NOT_READY, 'The workshop has not been analysed yet.', 'Run analyse_workshop and wait for it to finish.');
    const listed = w.suggestions.filter((s) => !suggestionIds || suggestionIds.includes(s.id));
    if (!listed.length) throw new ToolError(CODES.NOT_FOUND, suggestionIds ? 'None of those skill suggestions was found.' : 'The analysis suggested no skills.', 'Check the suggestion IDs with get_workshop.');
    // contract 2.17.0: a plan that runs as an app is not a skill. It is forged only when the caller names it and a target; otherwise its
    // package is made with export_app_package.
    const isApp = (s: Workshop['suggestions'][number]) => routingNow(s.routing) === 'cmr' && !(target && suggestionIds);
    const apps = listed.filter(isApp).map((s) => ({
      suggestion_id: s.id, name: s.name, next_step: `This plan runs as an app, not a skill: call export_app_package with plan_id ${s.id} to make its package.`,
    }));
    const withApps = apps.length ? { apps } : {};
    // Forging every skill (building or updating the demo) keeps the skills imported from Cowork as the team built them; naming one forges it again.
    const made = forgedBySuggestion(w.suggestions, w.skills);
    const kept = suggestionIds ? [] : listed.flatMap((s) => {
      const k = made.get(s.id);
      return k?.imported ? [{ suggestion_id: s.id, skill_id: k.id, name: k.name, reason: `Imported from Cowork on ${k.imported.slice(0, 10)}: kept as it is. Name it in suggestion_ids to forge it again.` }] : [];
    });
    const todo = listed.filter((s) => !isApp(s) && !kept.some((k) => k.suggestion_id === s.id));
    if (!todo.length) return { forged: [], failed: [], kept, ...withApps };
    const forged: Record<string, unknown>[] = [];
    const failed: { suggestion_id: string; name: string; error: string }[] = [];
    let first: unknown;
    let finished = 0;
    const queue = [...todo];
    // Two at a time: the skills of one workshop are independent, and a run takes minutes.
    const worker = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        ctx.report((finished / todo.length) * 100, `Forging ${s.name}`);
        try {
          // Without a target named, each plan is built where it runs: Cowork, an Autopilot, or Word, Excel or PowerPoint for an app skill.
          const ref = await forgeSkill(p.user, workshopId, { suggestionId: s.id, approvedAssetIds, ...(target ? { target: target as ForgeTarget } : {}) }, ctx.say);
          const version = await getWorkshop(p.user, workshopId).then((x) => x.skills.find((k) => k.id === ref.id)?.check);
          forged.push({
            suggestion_id: s.id, skill_id: ref.id, name: ref.name, security_scan: (version?.errors ?? ref.check?.errors ?? 0) === 0 ? 'passed' : 'failed',
            package_check: { errors: ref.check?.errors ?? 0, warnings: ref.check?.warnings ?? 0, files: ref.check?.files ?? 0 }, version: ref.version,
            independent_review: ref.review,
            ...(approvedAssetIds?.length ? { approved_asset_ids: approvedAssetIds } : {}),
            ...(ref.target === 'autopilot' ? { target: ref.target } : {}),
          });
        } catch (error) {
          first ??= error;
          failed.push({ suggestion_id: s.id, name: s.name, error: messageOf(error) });
        }
        finished++;
      }
    };
    await Promise.all([worker(), worker()]);
    if (!forged.length) throw first;
    return { forged, failed, kept, ...withApps };
  }

  async buildMcpServers(p: Principal, workshopId: string, suggestionIds: string[] | undefined, hosting: string, hostingDays: number, ctx: JobContext): Promise<Record<string, unknown>> {
    const user = p.user;
    const start = await getWorkshop(user, workshopId);
    if (!start.analysedAt) throw new ToolError(CODES.NOT_READY, 'The workshop has not been analysed yet.', 'Run analyse_workshop first.');
    const needs = start.toolNeeds.filter((n) => !suggestionIds || suggestionIds.includes(n.id));
    if (!needs.length) return { built: [], failed: [], note: 'The analysis suggested no MCP servers: the demonstration runs on files.' };
    const built: Record<string, unknown>[] = [];
    const failed: { suggestion_id: string; name: string; error: string }[] = [];
    let first: unknown;
    for (const [i, need] of needs.entries()) {
      ctx.report((i / needs.length) * 100, `Building ${need.system}`);
      // The server this step made, as opposed to one that was already there: only that one may be taken down again.
      let made: ServerRef | undefined;
      try {
        const current = await getWorkshop(user, workshopId);
        const existing = serverByNeed(current.toolNeeds, current.servers).get(need.id);
        // A server already built for the need is kept, and brought back to life when it has expired. A hosted one is never taken down by
        // asking for a package, and never shortened by asking again: a plugin that points to it, an organisation's included, would break.
        const kept = existing?.kind === 'demo' && existing.token ? existing : undefined;
        const ref = kept ?? (made = await buildDemoServer(user, workshopId, { needId: need.id }, ctx.say));
        const expiresAt = hosting === 'demo' ? await setExpiry(user, workshopId, ref.token!, hostingDays, Boolean(kept)) : ref.expiresAt;
        const demo = await readDemoServer(ref.token!);
        if (!demo) throw new Error('The demo server could not be read back.');
        const pack = new JSZip();
        pack.file('README.md', `# ${demo.name}\n\nA synthetic demonstration MCP server made by Reimagination Studio for ${need.system}. It holds invented data only.\n\n- server.json: the tools, the synthetic data, the branding and the MCP App views.\n- Import it into a Studio workshop, or read it as the specification of the server to build for real.\n`);
        pack.file('server.json', JSON.stringify({
          name: demo.name, system: demo.system, description: demo.description, tools: demo.tools, seed: demo.seed,
          ...(demo.brand ? { brand: { ...demo.brand, logo: undefined } } : {}), ...(demo.views?.length ? { views: demo.views } : {}), ...(demo.locale ? { locale: demo.locale } : {}),
        }, null, 2));
        const pkg = await addArtifact(user, {
          workshopId, kind: 'mcp_package', fileName: `${slug(demo.name)}-mcp-server.zip`, mime: ZIP, bytes: await pack.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }), audience: 'internal',
        });
        const tools = demo.tools.map((t) => t.name);
        if (hosting === 'demo') {
          built.push({ server_id: hostedId(ref.token!), name: demo.name, endpoint_url: demoUrl(ref.token!), expires_at: expiresAt, tools, data: 'synthetic', package_artifact_id: pkg.artifact_id });
        } else {
          // A package asked for is only a package: a server made for it does not stay hosted.
          if (made) await dropServer(user, workshopId, made);
          built.push({ name: demo.name, tools, data: 'synthetic', package_artifact_id: pkg.artifact_id });
        }
      } catch (error) {
        if (made && hosting !== 'demo') await dropServer(user, workshopId, made).catch(() => undefined);
        first ??= error;
        failed.push({ suggestion_id: need.id, name: need.system, error: messageOf(error) });
      }
    }
    if (!built.length) throw first;
    return { built, failed };
  }

  async createPresentation(p: Principal, workshopId: string, style: string, audience: string | undefined, variant: Audience, ctx: JobContext): Promise<{ artifact: ArtifactInfo; image_slots: ImageSlot[]; build_tag: string; film?: FilmResult; contacts_removed?: ContactsRemovedResult } & Partial<AnalysisParts>> {
    const user = p.user;
    const locale = await localeOf(user);
    const deckStyle = style as DeckStyle;
    // The workshop pack's styles draw from its data; the account plan is an internal page, never in a deck to share.
    const packStyle = PACK_STYLES.includes(deckStyle);
    const shown: Audience = INTERNAL_STYLES.includes(deckStyle) ? 'internal' : variant;
    // As the Export menu does: the slide copy and the demo design (the demo slide's prompts come from it) are brought up to date and kept
    // until the workshop changes, and the film is drawn (once) when the deck shows it. The pilot plan, the readout and the account plan
    // need neither.
    const showsFilm = filmShownIn(style, shown);
    const prepared = MODEL_FREE_STYLES.includes(deckStyle) ? { designed: false } as Awaited<ReturnType<typeof prepareDeck>> : await prepareDeck(user, workshopId, { film: showsFilm }, ctx);
    let w = await getWorkshop(user, workshopId);
    // The account briefing is drawn from the organisation's newest position, which may be kept on its account workshop rather than this one.
    // The one deck (executive) and the pack decks start from the account's own figures when its position is known.
    const withPack = packStyle || deckStyle === 'executive';
    const known = deckStyle === 'account_briefing' || withPack ? await customerPosition(user, workshopId) : {};
    const journey = deckStyle === 'account_briefing' ? known.journey : undefined;
    if (deckStyle === 'account_briefing') {
      if (!w.position && known.workshopId) w = await getWorkshop(user, known.workshopId);
      if (!w.position) throw new ToolError(CODES.NOT_READY, 'There is no account position for this organisation yet.', 'Build it with the account-position skill and send it with set_account_position, then ask for the account briefing again.');
    }
    ctx.report(92, 'Drawing the slides');
    const c = await contextOf(user, w);
    const pack = withPack ? await deckPack(user, w, locale, known.position ?? null) : undefined;
    const made = await makeDeck(user, w, {
      displayCustomer: c.customerName, customerName: c.customerName, links: c.links, style: deckStyle, variant: shown, audience, locale,
      ...(prepared.media ? { media: prepared.media } : {}), ...(pack ? { pack } : {}), ...(journey ? { journey } : {}),
      ...(deckStyle === 'account_briefing' && w.position ? { personas: briefingPersonas(w.position, known.workshops) } : {}),
    });
    track(user, 'export.deck', { w: workshopId, d: `${style} · ${shown}${prepared.media ? ' · with the movie' : ''}` });
    // The account team's two decks never draw the analysis (the process maps and the case): saying they lack it only misleads.
    const accountDeck = deckStyle === 'account_briefing' || deckStyle === 'account_plan';
    const removed = made.contactsRemoved;
    return {
      artifact: toInfo(made.artifact), image_slots: made.slots ?? [], build_tag: made.artifact.build_tag!, ...(accountDeck ? {} : fullAnalysisParts(w, 'deck')),
      ...(showsFilm ? { film: filmResult(prepared.film) } : {}),
      ...(removed ? { contacts_removed: contactsRemovedResult(removed) } : {}),
    };
  }

  async setPresentationImage(p: Principal, artifactId: string, slotId: string, image: Buffer, mime: string, altText?: string): Promise<{ artifact: ArtifactInfo; slots_remaining: string[] }> {
    const first = await findStored(p.user, artifactId);
    if (!first || first.kind !== 'presentation') throw new ToolError(CODES.NOT_FOUND, `Deck ${artifactId} was not found.`, 'Use the artifact ID from the create_presentation job result.');
    // One picture at a time for a deck (every version of it shares the build tag), so that two calls never both build on the same version.
    return serialise(`deck:${p.user.partition}:${first.build_tag ?? first.artifact_id}`, async () => {
      // A picture goes onto the deck as it is now. The ID the job returned still works after a picture was placed: the pictures placed
      // since are kept, and the answer is the newest version.
      const index = new Map((await readIndex(p.user)).map((a) => [a.artifact_id, a]));
      let meta = index.get(artifactId) ?? first;
      for (let hops = 0; meta.superseded_by && hops < 100; hops++) {
        const next = index.get(meta.superseded_by);
        if (!next) break;
        meta = next;
      }
      const slot = meta.slots?.find((s) => s.slot_id === slotId);
      if (!slot) throw new ToolError(CODES.VALIDATION_FAILED, `Slot ${slotId} is not in this deck.`, `The deck has these slots: ${(meta.slots ?? []).map((s) => s.slot_id).join(', ') || 'none'}.`);
      // The description of a picture in a deck to share is read by its readers: it carries no internal identifiers or contact details either.
      const found = altText && meta.audience === 'customer' ? scanInternalIdentifiers(altText, identifiersOf(meta.links)) : [];
      if (found.length) {
        throw new ToolError(CODES.VALIDATION_FAILED, `The picture's alternative text contains ${found.join(' and ')}.`, 'Describe the picture without account identifiers, opportunity numbers or contact details.');
      }
      const bytes = await artifactBytes(p.user, meta);
      if (!bytes) throw new ToolError(CODES.NOT_FOUND, `Deck ${artifactId} was not found.`);
      let placed: Buffer;
      try {
        placed = await placeDeckImage(bytes, slot, { bytes: image, mime: mime === 'image/jpeg' ? 'image/jpeg' : 'image/png' }, altText);
      } catch (error) {
        throw new ToolError(CODES.FILE_REJECTED, messageOf(error), 'Send a PNG or JPEG picture that opens normally.');
      }
      const applied = [...new Set([...(meta.applied_slots ?? []), slotId])];
      // The new version keeps the name and the build tag; the older version stays readable by its ID but is no longer listed.
      const next = await addArtifact(p.user, {
        workshopId: meta.workshop_id, kind: 'presentation', fileName: meta.file_name, mime: meta.mime_type, bytes: placed, version: meta.version + 1,
        buildTag: meta.build_tag, audience: meta.audience, customerName: meta.customer_name, tpid: meta.tpid, links: meta.links, workshopTitle: meta.workshop_title, scenarioId: meta.scenario_id,
        slots: meta.slots, appliedSlots: applied, deck: meta.deck, supersedes: meta.artifact_id,
      });
      return { artifact: toInfo(next), slots_remaining: (meta.slots ?? []).filter((s) => !applied.includes(s.slot_id)).map((s) => s.slot_id) };
    });
  }

  async exportPlugin(p: Principal, workshopId: string, opts: { skillIds?: string[]; includeConnectors: boolean; version?: string; audience: Audience; includeTaskFinder: boolean; taskFinder?: string }, ctx: JobContext) {
    const user = p.user;
    const w = await getWorkshop(user, workshopId);
    if (!w.skills.length) throw new ToolError(CODES.NOT_READY, 'There are no forged skills to export.', 'Run forge_skills first.');
    ctx.report(30, 'Packaging skills and connectors');
    const c = await contextOf(user, w);
    // Without a version asked for, the next one after the plugin last made for the workshop, so that it replaces the one installed.
    const version = opts.version ?? nextVersion(w.plugin?.version);
    try {
      const made = await makePlugin(user, w, {
        displayCustomer: c.customerName, customerName: c.customerName, links: c.links, locale: await localeOf(user), version, audience: opts.audience,
        includeConnectors: opts.includeConnectors, includeTaskFinder: opts.includeTaskFinder, taskFinder: opts.taskFinder, skillIds: opts.skillIds,
      });
      track(user, 'export.plugin', { w: workshopId, d: opts.audience });
      return { artifact: toInfo(made.artifact), validation: made.validation, connectors: made.connectors, build_tag: made.tag, plugin_version: version };
    } catch (error) {
      // Only the caller's own mistakes (a version that is not x.y.z, a task finder that cannot ship) are validation failures; anything else
      // (storage, a workshop deleted mid-run) goes on as it is, so that the job reports it as a fault and without internal detail.
      if (error instanceof PluginInputError) throw new ToolError(CODES.VALIDATION_FAILED, error.message, 'Check the skills, the version (x.y.z) and the task finder file, then try again.');
      throw error;
    }
  }

  // ---------------- artifacts ----------------
  async listArtifacts(p: Principal, workshopId: string): Promise<ArtifactInfo[]> {
    await getWorkshop(p.user, workshopId);
    return (await listForWorkshop(p.user, workshopId)).map(toInfo);
  }

  async readArtifact(p: Principal, artifactId: string) {
    // A skill's file in the Copilot Cowork scenario library (lib_), and the packaged Cowork skills of the industry scenarios (pk_), are the
    // library's own files, the same for everyone.
    const fromLibrary = await libraryArtifact(artifactId);
    if (fromLibrary) return { info: fromLibrary.info, bytes: fromLibrary.bytes, library: true };
    const packaged = packagedArtifact(artifactId);
    if (packaged) return { info: packaged.info, bytes: packaged.bytes, library: true };
    let meta = await findStored(p.user, artifactId);
    let library = false;
    if (!meta) { meta = await findStored(LIBRARY_USER, artifactId); library = true; }
    if (!meta) throw new ToolError(CODES.NOT_FOUND, `Artifact ${artifactId} was not found.`, 'Check the ID with list_artifacts or find_artifacts.');
    const bytes = await artifactBytes(library ? LIBRARY_USER : p.user, meta);
    if (!bytes) throw new ToolError(CODES.NOT_FOUND, `Artifact ${artifactId} was not found.`);
    return { info: toInfo(meta), bytes, library };
  }

  async findArtifacts(p: Principal, q: ArtifactQuery) {
    const [own, library] = await Promise.all([readIndex(p.user), readIndex(LIBRARY_USER)]);
    const inLibrary = new Set(library.map((a) => a.artifact_id));
    return searchArtifacts([...own, ...library], q).map((a: StoredArtifact) => ({
      ...toInfo(a), ...(!inLibrary.has(a.artifact_id) && a.links ? { links: a.links } : {}), ...(a.workshop_title ? { workshop_title: a.workshop_title } : {}),
      ...(a.scenario_id ? { scenario_id: a.scenario_id } : {}), library: inLibrary.has(a.artifact_id),
    }));
  }

  // ---------------- the scenario library ----------------
  async findScenarios(_p: Principal, q: ScenarioQuery): Promise<Scenario[]> {
    await libraryReady();
    return (await findScenarios(q)).map((h) => ({
      scenario_id: h.record.scenario_id, title: h.record.title, industry: h.record.industry, ...(h.record.persona_role ? { persona_role: h.record.persona_role } : {}),
      segment: h.record.segment, summary: h.record.summary, tests: h.record.tests, library_version: h.record.library_version, updated_at: h.record.updated_at,
      artifacts: h.artifacts.map(toInfo), demo_servers: h.servers, ...(h.stats ? { stats: h.stats } : {}),
    }));
  }

  async personaliseScenario(p: Principal, scenarioId: string, accounts: PersonaliseAccount[], outputs: string[], pluginVersion: string, ctx: JobContext) {
    return personaliseScenario(p, scenarioId, accounts, outputs, pluginVersion, ctx);
  }

  async publishScenario(p: Principal, input: { workshop_id: string; title: string; industry: string; persona_role?: string; segment?: Segment; summary?: string }) {
    if (!isCurator(p.user)) throw new ToolError(CODES.FORBIDDEN, 'Only scenario library curators can publish.', 'Ask a library curator to review and publish the pack.');
    // The same bounded wait as every other library tool: publishing itself takes seconds, and Cowork allows a call 30 in all.
    await libraryReady();
    const made = await publishScenario(p, input);
    return { ...made, web_url: webUrl() };
  }

  // ---------------- demonstration hosting ----------------
  private async hostedViews(user: User): Promise<(HostedServer & { token: string })[]> {
    const [entries, tree, artifacts] = await Promise.all([readHosting(user), readTree(user), readIndex(user)]);
    const out: (HostedServer & { token: string })[] = [];
    for (const e of entries) {
      const ref = tree.workshops.find((w) => w.id === e.workshopId);
      const process = tree.processes.find((x) => x.id === ref?.processId);
      const customer = tree.customers.find((c) => c.id === process?.customerId);
      if (customer?.sample) continue;
      out.push({
        server_id: e.id, name: e.name, workshop_id: e.workshopId, ...(customer ? { customer_name: customer.name } : {}), ...(process?.account?.tpid ? { tpid: process.account.tpid } : {}),
        endpoint_url: demoUrl(e.token), status: hostedStatus(e), expires_at: e.expiresAt, ...(e.lastCalledAt ? { last_called_at: e.lastCalledAt } : {}), calls_7d: callsInLast(e, 7),
        build_tags: [...new Set(artifacts.filter((a) => a.kind === 'cowork_plugin' && a.build_tag && a.server_ids?.includes(e.id)).map((a) => a.build_tag!))], token: e.token,
      });
    }
    return out.sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  }

  async listHosting(p: Principal, q: { workshop_id?: string; tpid?: number; expiring_within_days?: number }): Promise<HostedServer[]> {
    const soon = q.expiring_within_days ? Date.now() + q.expiring_within_days * DAY : undefined;
    return (await this.hostedViews(p.user))
      .filter((s) => (!q.workshop_id || s.workshop_id === q.workshop_id) && (!q.tpid || s.tpid === q.tpid) && (soon === undefined || Date.parse(s.expires_at) <= soon))
      .map(({ token: _token, ...view }) => view);
  }

  async setHosting(p: Principal, serverId: string, action: 'extend' | 'stop', days: number): Promise<HostedServer> {
    const user = p.user;
    const server = (await this.hostedViews(user)).find((s) => s.server_id === serverId);
    if (!server) throw new ToolError(CODES.NOT_FOUND, `Demo server ${serverId} was not found.`, 'List your servers with get_demo_hosting.');
    if (action === 'stop') {
      // Stopped and expired at once, so Connections (on the Build tab) shows it as expired and offers to extend it again.
      const at = now();
      await updateDemoServer(server.token, (s) => { s.revoked = true; s.expiresAt = at; });
      await updateWorkshop(user, server.workshop_id, (w) => { const r = w.servers.find((x) => x.token === server.token); if (r) r.expiresAt = at; }).catch(() => undefined);
      track(user, 'server.stop', { w: server.workshop_id, d: server.name });
    } else {
      await setExpiry(user, server.workshop_id, server.token, days, true);
      track(user, 'server.extend', { w: server.workshop_id, d: server.name });
    }
    const after = (await this.hostedViews(user)).find((s) => s.server_id === serverId)!;
    const { token: _token, ...view } = after;
    return view;
  }

  async recordOutcome(p: Principal, input: OutcomeInput) {
    return recordOutcome(p.user, input);
  }

  // ---------------- contract 2.1.0: the case check and the demo pack ----------------
  async reviewCase(p: Principal, workshopId: string, web: boolean, ctx: JobContext) {
    const w = await getWorkshop(p.user, workshopId);
    if (!w.case) throw new ToolError(CODES.NOT_READY, 'The workshop has no outcome case yet.', 'Run analyse_workshop with depth full (it builds the case), then review_case.');
    const locale = await localeOf(p.user);
    // Finding the money takes a model, so demo mode returns the case as analysed and says that nothing was checked.
    if (isDemo()) return { case: caseView(w, locale)!, note: 'Not checked: finding the money needs a model, and this Studio runs in demo mode. The case is as the analysis left it.', changed: [] };
    ctx.report(5, 'Checking the case');
    const found = await findCash(p.user, workshopId, ctx.say, { web });
    const after = await getWorkshop(p.user, workshopId);
    return { case: caseView(after, locale)!, note: found.note, changed: found.changed };
  }

  async adjustCase(p: Principal, workshopId: string, instruction: string, ctx: JobContext) {
    const w = await getWorkshop(p.user, workshopId);
    if (!w.case) throw new ToolError(CODES.NOT_READY, 'The workshop has no outcome case yet.', 'Run analyse_workshop with depth full (it builds the case), then adjust_case.');
    const locale = await localeOf(p.user);
    // Applying the words takes a model, so demo mode returns the case as it is and says that nothing changed.
    if (isDemo()) return { case: caseView(w, locale)!, note: 'Not changed: adjusting the case needs a model, and this Studio runs in demo mode. The case is as it was.', changed: [] };
    ctx.report(5, 'Adjusting the case');
    const done = await adjustStudioCase(p.user, workshopId, instruction, ctx.say);
    const after = await getWorkshop(p.user, workshopId);
    return { case: caseView(after, locale)!, note: done.note, changed: done.changed };
  }

  async checkProduction(p: Principal, workshopId: string, scope: ProductionScope = 'full'): Promise<void> {
    const w = await getWorkshop(p.user, workshopId);
    if (w.qualification && !w.suggestions.length) throw new ToolError(CODES.NOT_READY, w.qualification.reason, w.qualification.next);
    if (!w.analysedAt) throw new ToolError(CODES.NOT_READY, 'The workshop has not been analysed yet.', 'Run analyse_workshop with depth full first.');
    const missing = productionNeeds(w, scope);
    if (missing) throw new ToolError(CODES.NOT_READY, missing, 'For a Cowork or Autopilot plan, run forge_skills before produce_demo. For work without a plugin, ask for scope video_deck or interactive.');
    await this.checkAllowance(p);
  }

  private async checkAllowance(p: Principal) {
    if ((await runsLeft(p.user)) <= 0) {
      throw new ToolError(CODES.RATE_LIMITED, `You have made ${productionConfig().dailyRuns} demo packs today, the most this Studio allows in a day.`, 'Try again tomorrow, or use the packs already made (list_artifacts).');
    }
  }

  async buildCustomerDemo(p: Principal, customer: string, ctx: JobContext) {
    await this.checkAllowance(p);
    return buildCustomerDemo(this, p, customer, ctx);
  }

  async produceDemo(p: Principal, workshopId: string, options: { redesign?: boolean; scope?: ProductionScope; pluginAudience?: Audience; theme?: FilmTheme; languages?: Locale[]; requireComplete?: boolean }, ctx: JobContext): Promise<ProductionResult> {
    const languages = [...new Set(options.languages ?? [])];
    // With versions in other languages, the pack takes the first 60% of the job's progress and the versions share the rest.
    const share = languages.length ? 60 : 100;
    const packCtx: JobContext = { ...ctx, report: (percent, step) => ctx.report((percent * share) / 100, step) };
    try {
      await claimRun(p.user);
      const made = await produceDemo(p.user, workshopId, {
        redesign: options.redesign, scope: options.scope, pluginAudience: options.pluginAudience, requireComplete: options.requireComplete, ...(options.theme ? { theme: options.theme } : {}),
      }, packCtx);
      const versions = languages.length ? await filmVersions(p.user, workshopId, languages, share, ctx) : undefined;
      const w = await getWorkshop(p.user, workshopId);
      return {
        workshop_id: workshopId, scope: made.scope, deck: toInfo(made.deck), ...(made.video ? { video: toInfo(made.video) } : {}),
        ...(made.plugin ? { plugin: { ...toInfo(made.plugin.artifact), plugin_version: made.plugin.version, plugin_name: made.plugin.name, validation: made.plugin.validation } } : {}),
        ...(made.documents ? { demo_documents: toInfo(made.documents) } : {}), film: filmResult(made.film),
        ...(options.theme ? { film_style: themeOf(w.demoKit) } : {}), ...(versions ? { film_languages: versions } : {}),
        design: designView(w, await localeOf(p.user)),
      };
    } catch (error) {
      if (error instanceof ProductionLimit) throw new ToolError(CODES.RATE_LIMITED, error.message, 'Try again tomorrow, or use the packs already made (list_artifacts).');
      if (error instanceof ProductionNotReady && options.requireComplete) {
        throw new ToolError(CODES.NOT_READY, error.message, 'Keep this workshop and its checked skills. Resolve the design or movie issue and retry produce_demo with scope interactive. Verify all three files and the embedded movie.');
      }
      if (error instanceof ProductionNotReady) throw new ToolError(CODES.NOT_READY, error.message, 'Run analyse_workshop (full), forge_skills and build_mcp_servers, then produce_demo; or ask for scope video_deck, which needs no skills.');
      throw error;
    }
  }

  // ---------------- contract 2.2.0: the service owners' view ----------------
  async usageReport(p: Principal, q: { days: number; include: string[]; limit: number }): Promise<Record<string, unknown>> {
    requireServiceOwner(p);
    const { report } = await readInsights(q.days);
    return usageView(report, q.include, q.limit, await localeOf(p.user));
  }

  async patterns(p: Principal): Promise<Record<string, unknown>> {
    requireServiceOwner(p);
    const { report } = await readInsights(30);
    return patternsView(report, await localeOf(p.user));
  }

  async inspectWorkshops(p: Principal, workshopIds: string[], include: string[]): Promise<{ workshops: Record<string, unknown>[] }> {
    requireServiceOwner(p);
    const ids = [...new Set(workshopIds.map((id) => id.trim()).filter(Boolean))].slice(0, MAX_INSPECT);
    const parts = (include.length ? include : DEFAULT_PARTS).filter((x): x is InspectPart => (INSPECT_PARTS as readonly string[]).includes(x));
    const { events, facts, registry } = await readInsights(30);
    const rows = new Map(patternInputs({ events, facts, registry }).map((r) => [r.id, r]));
    const owners = new Map<string, string[]>();
    for (const f of facts) owners.set(f.id, [...(owners.get(f.id) ?? []), f.owner]);
    const names = namesOf(events);
    const locale = await localeOf(p.user);
    // Every read is recorded, with the workshops it reached, before anything is returned.
    track(p.user, 'admin.inspect', { d: ids.join(' '), k: ids.length });
    const workshops = await Promise.all(ids.map(async (id): Promise<Record<string, unknown>> => {
      const found = owners.get(id) ?? [];
      if (found.length !== 1) {
        return { workshop_id: id, error: found.length ? 'Two workspaces hold a workshop with this ID; it cannot be told apart.' : 'Workshop not found. Take IDs from get_patterns or get_usage_report.' };
      }
      const owner = spaceOf(found[0]);
      let w: Workshop;
      try { w = await getWorkshop(owner, id); } catch (error) {
        if (error instanceof NotFound) return { workshop_id: id, error: 'Workshop not found. It may have been deleted since the report was read.' };
        throw error;
      }
      const files = new Map<string, { path: string; body: string }[]>();
      if (parts.includes('skills') || parts.includes('skill_text')) {
        await Promise.all(w.skills.map(async (k) => {
          const version = await getJson<{ files: { path: string; body: string }[] }>(keys.skillVersion(owner, id, k.id, k.version)).catch(() => null);
          if (version?.files) files.set(k.id, version.files);
        }));
      }
      // The evidence text: each workshop has an even share of the call's budget, spent file by file in the order they were added.
      const texts = new Map<string, EvidenceRead>();
      if (parts.includes('evidence_text')) {
        let left = Math.floor(EVIDENCE_TEXT_BUDGET / ids.length);
        for (const e of w.evidence) {
          if (!e.chars) continue;
          if (left <= 0) { texts.set(e.id, 'over_budget'); continue; }
          const raw = (await store().getBytes(keys.evidence(owner, id, e.id, 'text.txt')).catch(() => null))?.toString('utf8') ?? '';
          const limit = Math.min(EVIDENCE_TEXT_CHARS, left);
          texts.set(e.id, { text: raw.slice(0, limit), truncated: raw.length > limit });
          left -= Math.min(raw.length, limit);
        }
      }
      const who = names.get(found[0]);
      return inspectView(w, rows.get(id), who ? { name: who.name, email: who.email } : undefined, files, parts, locale, texts);
    }));
    return { workshops };
  }

  // ---- contract 2.4.0 ----
  async moveWorkshop(p: Principal, workshopId: string, processId: string) {
    const moved = await moveWorkshop(p.user, workshopId, processId);
    track(p.user, 'workshop.move', { w: workshopId });
    return { workshop_id: workshopId, process_id: moved.processId, customer_name: moved.customer, process_name: moved.process, moved: moved.moved, web_url: workshopUrl(workshopId) };
  }

  async demoDesign(p: Principal, workshopId: string, documents: boolean) {
    return demoDesignView(p.user, await getWorkshop(p.user, workshopId), await localeOf(p.user), documents);
  }

  // ---------------- contract 2.6.0: setting up from Cowork ----------------
  async setup(p: Principal, options: { shown?: boolean } = {}) {
    return setupState(p.user, options);
  }

  async saveSetup(p: Principal, input: SetupInput) {
    const result = await saveSetup(p.user, input);
    if (result.saved.length) track(p.user, 'plugin.setup', { d: result.saved.join(', ') });
    return result;
  }

  // ---------------- contract 2.8.0: the workshop pack (nothing here runs a model) ----------------
  async setEngagement(p: Principal, workshopId: string, input: EngagementInput) {
    // A scenario is a Cowork industry scenario, or the scenario_id of a skill in the Copilot Cowork scenario library (find_scenarios gives
    // both); the library is read only for an ID the industry scenarios do not have.
    const libraryIds = async () => new Set((await libraryCatalog()).catalog.skills.map((s) => s.scenario_id));
    const asked = [input.scenario_id, ...(input.targets ?? []).map((t) => t.scenario_id)].filter((id): id is string => Boolean(id));
    const known = asked.some((id) => !scenarioById(id)) ? await libraryIds() : new Set<string>();
    const isScenario = (id: string) => Boolean(scenarioById(id)) || known.has(id);
    if (input.scenario_id && !isScenario(input.scenario_id)) {
      throw new ToolError(CODES.NOT_FOUND, `There is no Cowork scenario ${input.scenario_id}.`, 'Take the scenario ID from browse_cowork_scenarios or find_scenarios.');
    }
    const tidy = (s?: string) => (s === undefined ? undefined : s.replace(/\s+/g, ' ').trim());
    await updateWorkshop(p.user, workshopId, (w) => {
      const e: NonNullable<Workshop['engagement']> = { ...(w.engagement ?? {}) };
      for (const k of ['objective', 'persona', 'buyer', 'sponsor_role', 'budget_owner_role'] as const) if (input[k] !== undefined) e[k] = tidy(input[k]) || undefined;
      if (input.play !== undefined) e.play = input.play;
      if (input.path !== undefined) e.path = input.path;
      if (input.scenario_id !== undefined) e.scenario_id = input.scenario_id;
      if (input.attendees) e.attendees = input.attendees.map((a) => tidy(a)!).filter(Boolean).slice(0, 20);
      if (input.path_answers) e.path_answers = { ...e.path_answers, ...input.path_answers };
      if (input.leads) e.leads = { ...e.leads, ...input.leads };
      if (input.dates) e.dates = { ...e.dates, ...input.dates };
      if (input.cohort) e.cohort = { ...e.cohort, ...input.cohort };
      if (input.account) e.account = { ...e.account, ...input.account };
      // The latest list of suggested teams' work replaces the one before: tidied, one for each work, at most six, an unknown scenario left out.
      if (input.targets) {
        const seen = new Set<string>();
        e.targets = input.targets.map((t) => ({
          persona: tidy(t.persona) ?? '', work: tidy(t.work) ?? '',
          ...(tidy(t.why) ? { why: tidy(t.why) } : {}), ...(tidy(t.source) ? { source: tidy(t.source) } : {}),
          ...(t.scenario_id && isScenario(t.scenario_id) ? { scenario_id: t.scenario_id } : {}),
        })).filter((t) => t.persona && t.work && !seen.has(t.work.toLowerCase()) && Boolean(seen.add(t.work.toLowerCase()))).slice(0, 6);
        if (!e.targets.length) delete e.targets;
      }
      w.engagement = e;
    });
    const w = await getWorkshop(p.user, workshopId);
    track(p.user, 'pack.engagement', { w: workshopId, d: Object.keys(input).join(', ') });
    const suggested = suggestedPath(w.engagement?.path_answers);
    return { workshop_id: workshopId, engagement: (w.engagement ?? {}) as Record<string, unknown>, ...(suggested ? { suggested_path: suggested } : {}) };
  }

  async questionBank(p: Principal, workshopId: string, sets: string[]) {
    const w = await getWorkshop(p.user, workshopId);
    const locale = await localeOf(p.user);
    const data = packData(w, tFor(locale), locale);
    const all = ['sponsor', 'workshop1', 'open', 'settle', 'pilot'] as const;
    const want = all.filter((k) => !sets.length || sets.includes(k));
    const lib = data.library;
    return {
      workshop_id: workshopId, persona: data.kit.persona, work: data.kit.work, decider: data.kit.decider,
      library: lib.scenario ? { scenario_id: lib.scenario.id, work: lib.scenario.work, found_by: lib.via, ...(lib.packaged ? { packaged_skill: lib.packaged.skill, packaged_title: lib.packaged.title } : {}) } : null,
      kit: { kpis: data.kit.kpis, steps: data.kit.steps, steps_from: data.kit.stepsFrom, documents: data.kit.documents, options: data.kit.options, tests: data.kit.tests },
      charters: data.charters,
      questions: Object.fromEntries(want.map((k) => [k, data.bank[k]])),
    };
  }

  async nextQuestions(p: Principal, workshopId: string, notes: string, limit: number) {
    const w = await getWorkshop(p.user, workshopId);
    const locale = await localeOf(p.user);
    const data = packData(w, tFor(locale), locale);
    return { workshop_id: workshopId, ...nextFrom(notes, data.kit, limit) };
  }

  async planPilot(p: Principal, workshopId: string, input: PilotInput) {
    const user = p.user;
    const locale = await localeOf(user);
    const t = tFor(locale);
    await updateWorkshop(user, workshopId, (w) => {
      const lib = libraryView(w);
      const cv = packCase(w, t, locale);
      w.pilot = makePilot(w, discoveryKit(w, lib, cv, t, locale), cv, t, input);
    });
    const w = await getWorkshop(user, workshopId);
    const data = packData(w, t, locale);
    track(user, 'pack.pilot', { w: workshopId, d: Object.keys(input).join(', ') });
    return {
      workshop_id: workshopId, pilot: w.pilot as unknown as Record<string, unknown>,
      hypothesis: hypothesis(w.pilot, data.kit, t, (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })),
      finops: finopsChecklist(t),
      next_step: 'create_presentation with style pilot (the plan and the FinOps checklist, for the sponsor and IT) or, at the end, readout. Log record_outcome pilot_agreed when the sponsor agrees, and usage_reported at each check-in.',
    };
  }

  // ---------------- contract 2.9.0: the account position and the journey (nothing here runs a model) ----------------
  async setAccountPosition(p: Principal, input: { position: unknown; workshop_id?: string; customer_name?: string; new_customer?: boolean }) {
    let pos: AccountPosition;
    try {
      pos = parsePosition(input.position);
    } catch (error) {
      if (error instanceof PositionError) throw new ToolError(CODES.VALIDATION_FAILED, error.message, error.remedy);
      throw error;
    }
    const user = p.user;
    const place = await positionPlace(user, pos, input);
    if (place.kind === 'ask') {
      // Nothing is made on a guess: the person says which organisation the account is (2.9.1).
      const names = place.candidates.map((c) => `"${c.customer_name}"`).join(', ');
      return {
        status: 'needs_input', missing: ['customer_name'], changed: false,
        account: { name: pos.account.name, ...(pos.account.tpid ? { tpid: pos.account.tpid } : {}) }, candidates: place.candidates,
        message: `Nothing was kept yet: the figures name the account "${pos.account.name}" and Reimagination Studio has ${place.candidates.length === 1 ? 'an organisation' : 'customers'} `
          + `with a name like it (${names}). Ask the user with one AskUserQuestion which one this position is for, one option per organisation listed and `
          + `"A new organisation: ${pos.account.name}". Then call set_account_position again with the same position and workshop_id (the workshop they `
          + 'are working in), customer_name exactly as listed, or new_customer true.',
      };
    }
    const workshopId = place.workshopId;
    await updateWorkshop(user, workshopId, (w) => {
      const prev = w.position;
      // An earlier day's position is kept as its headline figures, for the briefing's trend; a second run on the same day replaces the first.
      if (prev && prev.as_at !== pos.as_at) w.positionHistory = [...(w.positionHistory ?? []).filter((h) => h.as_at !== prev.as_at), snapshotOf(prev)].slice(-6);
      w.position = pos;
      if (!w.notes.trim()) w.notes = headline(pos);
    });
    track(user, 'pack.position', { w: workshopId, d: `${pos.account.name} · ${pos.as_at}` });
    const { customers } = await this.journey(p, { workshop_id: workshopId });
    // The account plan's own process is not a piece of work: the Studio opens it read-only, as "<organisation>: account plan".
    const where = isAccountProcess(place.process) ? `${place.customer}'s account plan (read-only in the Studio, not a piece of work)` : `${place.customer} › ${place.process} › ${place.title}`;
    return {
      workshop_id: workshopId, web_url: workshopUrl(workshopId),
      customer_name: place.customer, process: place.process, workshop_title: place.title, found_by: place.by, created: place.created,
      ...positionSummary(pos), journey: customers[0] ?? null,
      next_step: `Tell the user where the position is kept in Reimagination Studio: ${where}${place.created.length ? ` (new: ${place.created.join(' and ')})` : ''}, with web_url. `
        + 'Then go on with the account plan (reimagination-studio-plan-account, its step A2): the play from these figures; the teams\' work to target, found in the '
        + 'account\'s own material, recorded with set_engagement targets on this workshop; then create_presentation with style account_briefing and this workshop_id '
        + '(no model runs; under a minute), brought back as the get-files skill does. People already enabled: Launchpad for Cowork.',
    };
  }

  async journey(p: Principal, q: JourneyQuery): Promise<{ customers: CustomerJourney[] }> {
    return journeys(p.user, q);
  }

  // ---------------- contract 2.13.0: the programme in view (no model runs) ----------------
  async recordReview(p: Principal, workshopId: string, input: ReviewInput) {
    const date = new Date().toISOString().slice(0, 10);
    const given: Partial<WorkshopReview> = {};
    if (input.status) given.status = input.status;
    for (const k of ['blockers', 'help_needed', 'learnings', 'next_steps'] as const) {
      const v = input[k]?.replace(/\s+/g, ' ').trim();
      if (v) given[k] = v;
    }
    const { review, previous, count } = await updateWorkshop(p.user, workshopId, (w) => {
      const all = w.reviews ?? [];
      // A second review on the same day updates that day's: only the fields given change.
      const today = all.find((r) => r.date === date);
      const earlier = all.filter((r) => r.date !== date);
      const kept: WorkshopReview = { ...today, ...given, date };
      w.reviews = [...earlier, kept].slice(-12);
      return { review: kept, previous: earlier.at(-1), count: w.reviews.length };
    });
    track(p.user, 'pack.review', { w: workshopId, d: review.status ?? 'noted' });
    return { workshop_id: workshopId, review, ...(previous ? { previous } : {}), reviews: count };
  }

  // ---------------- contract 2.15.0: skills built with the team in Cowork (no model runs) ----------------
  async importSkills(p: Principal, workshopId: string, file: { name: string; bytes: Buffer }, moment?: EvidenceMoment) {
    try {
      const result = await importStudioSkills(p.user, workshopId, file, moment ? { moment } : {});
      track(p.user, 'skill.import', { w: workshopId, k: result.imported.length });
      return { workshop_id: workshopId, ...result, web_url: workshopUrl(workshopId, 'build') };
    } catch (error) {
      if (error instanceof SkillImportError) {
        throw new ToolError(CODES.FILE_REJECTED, error.message, 'Send a .zip of the plugin or of the skill folders, or one SKILL.md, whose front matter names each skill.');
      }
      throw error;
    }
  }

  // ---------------- contract 2.17.0: the goal, an app's package, the pipeline and Autopilot ----------------
  async setGoal(p: Principal, workshopId: string, input: GoalInput): Promise<GoalResult> {
    const change: Record<string, unknown> = {};
    for (const k of ['outcome', 'measures', 'objective', 'agenda', 'minutes', 'attendees', 'expect'] as const) if (input[k] !== undefined) change[k] = input[k];
    if (input.confirm !== undefined) change.signOff = input.confirm;
    let goal: GoalResult['goal'];
    if (!Object.keys(change).length) goal = goalView((await getWorkshop(p.user, workshopId)).brief);
    else {
      try {
        goal = goalView(await updateBrief(p.user, workshopId, change));
      } catch (error) {
        if (error instanceof BadRequest) throw new ToolError(CODES.VALIDATION_FAILED, error.message, 'Give the outcome in a sentence or two (what is true when this works), then confirm the goal.');
        throw error;
      }
    }
    return goalResult(workshopId, goal);
  }

  async draftGoal(p: Principal, workshopId: string, ctx: JobContext): Promise<GoalResult> {
    await draftBrief(p.user, workshopId, ctx.say);
    return goalResult(workshopId, goalView((await getWorkshop(p.user, workshopId)).brief));
  }

  async exportAppPackage(p: Principal, workshopId: string, planId: string) {
    const w = await getWorkshop(p.user, workshopId);
    const plan = w.suggestions.find((s) => s.id === planId);
    if (!plan) {
      throw new ToolError(CODES.NOT_FOUND, `There is no plan ${planId} in this workshop.`, 'Take the plan_id from get_workshop (suggestions, skills with routing cmr) or from apps in the forge_skills result.');
    }
    const where = routingNow(plan.routing);
    if (where !== 'cmr') {
      throw new ToolError(CODES.VALIDATION_FAILED, `"${plan.title}" runs as a skill (${where}), not as an app.`,
        'Forge it with forge_skills. To make it an app, change where it runs to App in the Studio (Build), then call export_app_package again.');
    }
    const { zip } = await cmrAppPackage(w, planId, await localeOf(p.user));
    const c = await contextOf(p.user, w);
    const tag = await freshTag(p.user);
    const made = await addArtifact(p.user, {
      workshopId, kind: 'app_package', fileName: taggedName(`${c.customerName} - ${plan.title} - App package`, tag, '.zip'), mime: ZIP, bytes: zip, buildTag: tag,
      audience: 'internal', customerName: c.customerName, tpid: c.links.tpid, links: c.links, workshopTitle: w.name,
    });
    track(p.user, 'export.cmr-app', { w: workshopId });
    return { workshop_id: workshopId, plan: { plan_id: plan.id, title: plan.title }, artifact: toInfo(made) };
  }

  async pipelineProposal(p: Principal, workshopId: string, existing?: ExistingRecord[]): Promise<PipelineProposal> {
    if (existing) await keepExisting(p.user, workshopId, existing);
    return pipelineCall(() => getPipelineProposal(p.user, workshopId, existing));
  }

  async approvePipeline(p: Principal, workshopId: string, proposalId: string, existing?: ExistingRecord[], include: string[] = []) {
    if (existing) await keepExisting(p.user, workshopId, existing);
    return pipelineCall(() => approvePipelineProposal(p.user, workshopId, proposalId, existing, include), 'approve');
  }

  async recordPipeline(p: Principal, workshopId: string, results: OperationResult[], proposalId?: string) {
    const recorded = results.length ? await pipelineCall(() => recordPipelineResult(p.user, workshopId, results, proposalId)) : undefined;
    const needed = !recorded || recorded.excel_needed;
    const excel = needed ? await pipelineSheet(p.user, workshopId, proposalId) : undefined;
    return { workshop_id: workshopId, ...recorded, excel_needed: needed, ...(excel ? { excel } : {}) };
  }

  async pairAutopilot(p: Principal, code: string) {
    return redeemPairing(p, code);
  }
}

/** A pipeline call, its refusals said as the tools say them: a proposal changed since it was shown is a conflict, the rest not ready. */
async function pipelineCall<T>(run: () => Promise<T>, step?: 'approve'): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof PipelineError)) throw error;
    const changed = step === 'approve' && /changed since/i.test(error.message);
    throw new ToolError(changed ? CODES.CONFLICT : CODES.NOT_READY, error.message, error.remedy);
  }
}

/** What the CRM tool last read for a workshop's account, kept beside the workshop for the Excel sheet (record_pipeline_result has none). */
const existingKey = (user: User, workshopId: string) => `${keys.workshopDir(user, workshopId)}mcp/pipeline-existing.json`;
async function keepExisting(user: User, workshopId: string, existing: ExistingRecord[]): Promise<void> {
  await getWorkshop(user, workshopId);
  await putJson(existingKey(user, workshopId), { at: now(), existing }).catch((error) => console.error('[mcp] pipeline read not kept:', (error as Error).message));
}
async function keptExisting(user: User, workshopId: string): Promise<ExistingRecord[] | undefined> {
  const kept = await getJson<{ at: string; existing: ExistingRecord[] }>(existingKey(user, workshopId)).catch(() => null);
  return kept && Date.now() - Date.parse(kept.at) < DAY ? kept.existing : undefined;
}

/**
 * The pipeline as an Excel sheet for the user to enter by hand: reconciled with what the CRM tool last read (within a day), each line
 * with how its approved operation went when the proposal was approved. Kept as one sheet a workshop: a new version replaces the one
 * before in the lists, with the same build tag.
 */
async function pipelineSheet(user: User, workshopId: string, proposalId?: string): Promise<ArtifactInfo> {
  const proposal = await pipelineCall(async () => getPipelineProposal(user, workshopId, await keptExisting(user, workshopId)));
  const w = await getWorkshop(user, workshopId);
  const entries = w.pipeline?.proposals ?? [];
  const entry = proposalId ? entries.find((x) => x.id === proposalId) : entries.at(-1);
  // The operations recorded against an approval show in the sheet even when what the CRM holds has moved on since.
  const shown: PipelineProposal = entry && !proposal.approved?.current
    ? { ...proposal, approved: { proposal_id: entry.id, approved_at: entry.approvedAt, current: true, counts: journalCounts(entry), operations: entry.operations } }
    : proposal;
  const bytes = await pipelineWorkbook(shown);
  const c = await contextOf(user, w);
  const before = (await listForWorkshop(user, workshopId)).filter((a) => a.kind === 'report' && a.mime_type === XLSX && a.file_name.includes(PIPELINE_SHEET)).at(-1);
  const tag = before?.build_tag ?? await freshTag(user);
  const made = await addArtifact(user, {
    workshopId, kind: 'report', fileName: taggedName(`${c.customerName} - ${w.name} - ${PIPELINE_SHEET}`, tag, '.xlsx'), mime: XLSX, bytes, buildTag: tag,
    version: (before?.version ?? 0) + 1, ...(before ? { supersedes: before.artifact_id } : {}), audience: 'internal',
    customerName: c.customerName, tpid: c.links.tpid, links: c.links, workshopTitle: w.name,
  });
  return toInfo(made);
}
const PIPELINE_SHEET = `Pipeline for ${TERMS.crm}`;

type PositionPlace =
  | { kind: 'here'; workshopId: string; customer: string; process: string; title: string; by: 'workshop_id' | 'customer_name' | 'tpid' | 'account_name' | 'new'; created: ('customer' | 'workshop')[] }
  | { kind: 'ask'; candidates: { customer_name: string; workshops: { workshop_id: string; title: string; process: string }[] }[] };

/**
 * Where an organisation's position is kept. The workshop named; otherwise the organisation the Studio knows (by the name given, the account's number
 * or its name, never a guess between similar names): the workshop that already keeps its position, its account workshop, or its only
 * workshop; otherwise an account workshop under the process "Account plan", made under that organisation (or a new one when
 * the Studio has none like it). The number is noted on the process, so the account is found by it next time.
 */
async function positionPlace(user: User, pos: AccountPosition, input: { workshop_id?: string; customer_name?: string; new_customer?: boolean }): Promise<PositionPlace> {
  const tree = await readTree(user);
  const tpid = pos.account.tpid;
  // The account's number is noted on the process and, when no other organisation has it, on the organisation: the account is found by it next time.
  const noteTpid = async (proc: Process) => {
    if (!tpid) return;
    const owner = tree.customers.find((x) => x.id === proc.customerId);
    if (proc.account?.tpid && (!owner || owner.tpid || tree.customers.some((x) => x.tpid === tpid))) return;
    await updateTree(user, (t) => {
      const pr = t.processes.find((x) => x.id === proc.id);
      if (pr && !pr.account?.tpid) pr.account = { ...pr.account, tpid };
      const c = pr && t.customers.find((x) => x.id === pr.customerId);
      if (c && !c.tpid && !t.customers.some((x) => x.tpid === tpid)) c.tpid = tpid;
    });
  };
  const procOf = (processId: string) => tree.processes.find((pr) => pr.id === processId);
  if (input.workshop_id) {
    const ref = tree.workshops.find((w) => w.id === input.workshop_id);
    const proc = ref && procOf(ref.processId);
    const customer = proc && tree.customers.find((c) => c.id === proc.customerId);
    if (!ref || !proc || !customer) throw new ToolError(CODES.NOT_FOUND, `Workshop ${input.workshop_id} was not found.`, 'Find the organisation\'s workshops with get_journey.');
    await noteTpid(proc);
    return { kind: 'here', workshopId: ref.id, customer: customer.name, process: proc.name, title: ref.name, by: 'workshop_id', created: [] };
  }
  const match = matchCustomer(tree, { customerName: input.customer_name, accountName: pos.account.name, tpid, newCustomer: input.new_customer });
  const workshopsOf = (customerId: string) => tree.workshops.filter((w) => procOf(w.processId)?.customerId === customerId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (match.kind === 'ask') {
    return {
      kind: 'ask',
      candidates: match.candidates.map((c) => ({ customer_name: c.name, workshops: workshopsOf(c.id).slice(0, 4).map((w) => ({ workshop_id: w.id, title: w.name, process: procOf(w.processId)!.name })) })),
    };
  }
  if (match.kind === 'found') {
    const refs = workshopsOf(match.customer.id);
    const kept = refs.length ? (await customerPosition(user, refs[0].id).catch(() => undefined))?.workshopId : undefined;
    const target = refs.find((w) => w.id === kept) ?? refs.find((w) => isAccountProcess(procOf(w.processId)?.name)) ?? (refs.length === 1 ? refs[0] : undefined);
    if (target) {
      const proc = procOf(target.processId)!;
      await noteTpid(proc);
      return { kind: 'here', workshopId: target.id, customer: match.customer.name, process: proc.name, title: target.name, by: match.by, created: [] };
    }
    // An account process left without its workshop gets one again, rather than a second process.
    const accountProc = tree.processes.find((pr) => pr.customerId === match.customer.id && isAccountProcess(pr.name));
    if (accountProc) {
      await noteTpid(accountProc);
      const w = await createStudioWorkshop(user, accountProc.id, ACCOUNT_WORKSHOP, { engagement: { stage: 'pre_workshop' } });
      return { kind: 'here', workshopId: w.id, customer: match.customer.name, process: accountProc.name, title: w.name, by: match.by, created: ['workshop'] };
    }
  }
  const name = match.kind === 'found' ? match.customer.name : input.customer_name?.trim() || pos.account.name;
  const { process, newCustomer } = await createCustomerProcess(user, name, ACCOUNT_PROCESS, {
    account: tpid ? { tpid } : undefined, industry: pos.account.industry, summary: 'The account\'s position and briefing. Internal only.',
  });
  const w = await createStudioWorkshop(user, process.id, ACCOUNT_WORKSHOP, { engagement: { stage: 'pre_workshop' } });
  return {
    kind: 'here', workshopId: w.id, customer: name, process: process.name, title: w.name, by: match.kind === 'found' ? match.by : 'new',
    created: newCustomer ? ['customer', 'workshop'] : ['workshop'],
  };
}

/** The decks that show the concept film: the internal executive, workshop, discovery (the hook) and build decks. */
const filmShownIn = (style: string, variant: Audience) => variant === 'internal' && FILM_STYLES.includes(style as DeckStyle);

function filmResult(f?: { status: FilmResult['status']; reason?: string; seconds?: number }): FilmResult {
  const film = f ?? { status: 'skipped' as const };
  return { status: film.status, ...(film.reason ? { reason: film.reason } : {}), ...(film.seconds ? { seconds: film.seconds } : {}), embedded_in_deck: film.status === 'made' };
}

/**
 * contract 2.17.0: the film's versions in other languages, after the pack, one at a time (the Studio draws one film at a time): each
 * written by a model, voiced and drawn, and kept as a video for the organisation. The film's own language, and every language when this Studio
 * cannot draw films, is skipped with the reason. Progress runs from `from` to 100.
 */
async function filmVersions(user: User, workshopId: string, languages: Locale[], from: number, ctx: JobContext): Promise<FilmLanguageResult[]> {
  const out: FilmLanguageResult[] = [];
  const can = filmAvailable();
  const step = (100 - from) / languages.length;
  for (const [i, language] of languages.entries()) {
    const name = localeInfo(language).english;
    const at = from + i * step;
    const kit = (await getWorkshop(user, workshopId)).demoKit;
    if (!kit) { out.push({ language, status: 'skipped', reason: 'The demo has not been designed yet.' }); continue; }
    if (!canAddLanguage(kit, language)) { out.push({ language, status: 'skipped', reason: `The movie is in ${name} already.` }); continue; }
    if (!can.ok) { out.push({ language, status: 'skipped', reason: can.reason }); continue; }
    try {
      ctx.report(at, `Writing the movie in ${name}`);
      await writeFilmLanguage(user, workshopId, language, ctx.say);
      const bytes = await renderVariantVideo(user, workshopId, language, (f) => ctx.report(at + f * step, `Drawing the movie in ${name} (${Math.round(f * 100)}%)`), ctx.say);
      out.push({ language, status: 'made', video: toInfo(await languageVideo(user, workshopId, language, bytes)) });
    } catch (error) {
      ctx.say(`The movie in ${name} could not be made: ${messageOf(error).slice(0, 160)}`);
      out.push({ language, status: 'failed', reason: messageOf(error).slice(0, 400) });
    }
  }
  return out;
}

/** A version of the film in another language as a video of its own, named in that language. */
async function languageVideo(user: User, workshopId: string, language: Locale, bytes: Buffer): Promise<StoredArtifact> {
  const w = await getWorkshop(user, workshopId);
  const c = await contextOf(user, w);
  const tag = await freshTag(user);
  return addArtifact(user, {
    workshopId, kind: 'video', fileName: taggedName(`${c.customerName} - ${w.name} - ${tFor(language)('demo.filmTitle')} (${language})`, tag, '.mp4'), mime: 'video/mp4',
    bytes, buildTag: tag, audience: 'customer', customerName: c.customerName, tpid: c.links.tpid, links: c.links, workshopTitle: w.name,
  });
}

/** What a deck for the organisation left out, with the sentence for the user (in English: the agent says it in the user's language). */
function contactsRemovedResult(r: ContactsRemoved): ContactsRemovedResult {
  const n = r.emails + r.phones;
  const slides = [...new Set(r.slides.filter((s) => s > 0))].sort((a, b) => a - b);
  const list = (xs: number[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : String(xs[0]));
  const where = slides.length ? ` on ${slides.length > 1 ? 'slides' : 'slide'} ${list(slides)}` : ' in the file\'s properties';
  return {
    email_addresses: r.emails, telephone_numbers: r.phones, slides,
    say: `The copy to share leaves out ${n === 1 ? 'a contact detail' : `${n} contact details`}${where}: email addresses and telephone numbers are never shared.`,
  };
}

/** The service owners' tools answer service owners only (platform_admins in the access policy, matched on the verified email or sign-in name). */
function requireServiceOwner(p: Principal): void {
  if (!isAdmin(p.user)) {
    throw new ToolError(CODES.FORBIDDEN, 'Only the Studio\'s service owners can read the usage, the patterns and colleagues\' workshops.',
      'Ask a service owner of Reimagination Studio for what you need.');
  }
}

let adapter: StudioAdapter | undefined;
/** The adapter over the Studio's own services: one for the process, since it holds no state. */
export const studioAdapter = (): StudioAdapter => (adapter ??= new StudioMcpAdapter());
