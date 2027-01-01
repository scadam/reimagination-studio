// The seam between the MCP endpoint and the Studio. studio-adapter.ts implements it over the services the web interface uses (workshop
// store, evidence pipeline, analysis, Skill Forge, demo MCP servers, the deck and plugin exporters) and over the scenario library, the
// demo host and the outcome store. Every method enforces the Studio's own isolation for the principal, and model calls run with the
// user's own GitHub Copilot connection, never a shared one.
import type {
  AccountLinks, ArtifactInfo, Audience, EvidenceResult, EvidenceUpload, HostedServer, ImageSlot, JobContext, OutcomeInput, PersonaliseAccount,
  Principal, Scenario, Segment, Storyline, TaskCanvas,
} from './types';
import type { SetupInput, SetupState } from './setup';
import type { EngagementPlan } from '../pack/types';
import type { PilotInput } from '../pack/pilot';
import type { CustomerJourney } from '../position/journey';
import type { EvidenceMoment, FilmTheme, GoalMeasure, HypothesisVerdict, PlanTarget, WorkshopReview } from '../model';
import type { ImportResult } from '../forge/import';
import type { AnalysisScope } from '../analysis';
import type { Locale } from '../i18n/locales';
import type { ExistingRecord, OperationResult, PipelineProposal } from '../pipeline';
import type { Stage } from '../stages';

/** The caller's standing in the Studio: their GitHub Copilot connection, whether to set up, their roles, and this Studio's features. */
export type StudioStatus = {
  github: { status: 'connected' | 'not_connected' | 'expired'; login?: string; connect_url: string };
  /**
   * contract 2.6.0: whether the person must set up before a model runs (GitHub Copilot not connected), or is offered the setup card once
   * because they never chose their models; set_up_studio opens the card.
   */
  setup: { needed: boolean; suggested: boolean; models_chosen: boolean; next_step?: string };
  web_url: string;
  roles: string[];                       // for example ['user'] or ['user', 'curator']
  features: { forge: boolean; build_mcp: boolean; presentation: boolean; plugin_export: boolean; onedrive_delivery: boolean;
    scenario_library: boolean; personalise: boolean; demo_hosting: boolean; outcomes: boolean;
    /** contract 2.1.0: what produce_demo can make on this Studio, and why not when it cannot. */
    case_review?: boolean;
    /** contract 2.2.0: the caller is a service owner and can read the usage, the patterns and any workshop. */
    service_insights?: boolean;
    /** The service owners work in anyone's workspace (as_user, or a colleague's workshop ID). */
    any_workspace?: boolean;
    /** The Copilot Cowork scenario library's app (browse_cowork_scenarios) and building a demo from one of its skills (prepare_cowork_demo). */
    cowork_scenarios?: boolean;
    /** contract 2.4.0: whether this Studio draws the concept film for the deck (and why not), whether a film is being drawn now, and the packs a person may make a day. */
    demo_production?: { film: boolean; film_reason?: string; busy: boolean; runs_per_day: number } };
  /**
   * contract 2.17.0: what changed in the releases the person has not seen yet, newest first, in their language. Each also says the
   * version it shipped as; the contract sets no output schema for get_studio_status, so this extra field leaves it unchanged.
   */
  whats_new?: { id: string; version: string; title: string; points: string[] }[];
};

/** An organisation's process (one team's work) as find_customer_processes lists it, with its account links and its workshops. */
export type ProcessSummary = {
  process_id: string; customer_name: string; process_name: string; business_unit?: string; created_at: string; web_url: string;
  account?: AccountLinks;
  workshops: { workshop_id: string; title: string; status: string; stage?: string; web_url: string }[];
};

/**
 * A skill or demo MCP server the analysis suggested, and what became of it: the forged skill, or the built server and its address. A
 * skill's routing (contract 2.17.0) says where it runs: cowork, autopilot, cmr (an app, made by export_app_package) or app (Office).
 */
export type Suggestion = { suggestion_id: string; name: string; purpose: string; status: string; routing?: PlanTarget; skill_id?: string; server_id?: string; endpoint_url?: string; expires_at?: string; tools?: string[]; canvas_index?: number };

/** Whether the workshop has the process maps and the outcome case that only the full analysis makes, and what to run next when not. */
export type AnalysisParts = { process_maps: boolean; outcome_case: boolean; next_step?: string };

/** contract 2.1.0: the outcome case in figures, with each formula written out. */
export type CaseView = {
  currency: string;
  risk_adjustment_percent: number;
  outcomes: {
    outcome_id: string; name: string; kind: string; unit: string; headline: boolean; baseline: number | null; target: number | null; movement: string; target_basis: string;
    why?: string; share_percent?: number; effect_percent?: number; sizing?: string; money_per_year: number | null; money_working?: string; source?: string;
  }[];
  benefit_per_year: number | null;
  cost: { first_year: { low: number; high: number } | null; per_month_when_running: { low: number; high: number } | null; one_off: number; working: string[] };
  return: { net_first_year: number | null; roi_percent: number | null; payback_months: number | null; working: string[] } | null;
  open: { no_money: string[]; missing_figures: string[]; assumed_figures: string[]; no_mechanism: string[]; freed_time_without_use: boolean };
};

/** contract 2.1.0: what goes wrong in the process today, how firmly the evidence shows it, and what the redesign does about it. */
export type DiagnosisView = {
  outcome: string;
  problems: {
    problem_id: string; kind: string; title: string; steps: string[]; evidence: string; evidence_text: string; source?: string; cause?: string;
    redesign: string; change: string; outcomes: string[]; question?: string;
  }[];
  human: string[];
  controls: string[];
  /** contract 2.7.0: where today's process differs from recommended practice, with the source of the practice. */
  practice_gaps?: { practice: string; today: string; why: string; change: string; source: string; url?: string; evidence: string; steps: string[] }[];
};

/** contract 2.7.0: how this kind of process works in general, as the analysis was grounded in it, and the sources, most authoritative first. */
export type GroundingView = {
  process: string; region: string; summary: string;
  stages: { name: string; who: string }[];
  rules: string[];
  real_data: { name: string; kind: string; system?: string; fields: string[] }[];
  sources: { title: string; authority: string; publisher?: string; url?: string; year?: string }[];
  /** The primer was the library's, made for an earlier workshop of the same kind of process (never naming its organisation). */
  reused: boolean;
  /** A service owner has approved the primer. */
  approved: boolean;
  at: string;
};

/**
 * contract 2.17.0: the goal as set_goal and get_workshop return it, the agreed time when the user confirmed it. Since 2.18.0 it leads with
 * the outcome and the measures, when set; the objective, the agenda, the minutes and who attends are the plan of a working session.
 */
export type GoalView = {
  outcome?: string; measures?: GoalMeasure[];
  objective: string; agenda: { minutes: number; item: string }[]; minutes?: number; attendees?: string; expect?: string[]; confirmed_at?: string;
};
/** contract 2.17.0: which stages of the work are done (Downloads is never done), and the next one to work on. */
export type StagesView = { done: Record<Exclude<Stage, 'downloads'>, boolean>; next: Stage };

/** A workshop as get_workshop returns it: what and where it is, and the parts `include` names (evidence, case…), all without it. */
export type WorkshopView = {
  workshop_id: string; process_id: string; title: string; status: string; web_url: string;
  customer_name?: string; stage?: string; kit_version?: string;
  /** contract 2.17.0, always: the goal and the verdicts on the user's ideas when there are any, when today was drawn and confirmed, the stages. */
  goal?: GoalView; verdicts?: HypothesisVerdict[]; today_at?: string; today_confirmed_at?: string; stages?: StagesView;
  links?: AccountLinks;
  canvases?: TaskCanvas[];
  storyline?: Storyline | null;
  evidence?: { evidence_id: string; file_name: string; kind: string; bytes: number; added_at: string }[];
  analysis?: { status: string; depth?: string; summary?: string; as_is_steps?: string[]; to_be_steps?: string[]; gaps?: string[]; review_text?: string } & Partial<AnalysisParts>;
  suggestions?: { skills: Suggestion[]; mcp_servers: Suggestion[] };
  case?: CaseView | null;
  diagnosis?: DiagnosisView | null;
  grounding?: GroundingView | null;
  artifacts?: ArtifactInfo[];
};

/** What export_cowork_plugin makes: the plugin's file, how it fared in validation, its connectors, its build tag and its version. */
export type PluginExport = {
  artifact: ArtifactInfo;
  validation: { passed: boolean; customer_safe?: boolean; errors: string[]; warnings: string[] };
  connectors: unknown[];
  build_tag: string;
  /** contract 2.12.0: the version made; without one asked for, the workshop's next, so that it replaces the plugin installed before. */
  plugin_version: string;
};

/** What find_customer_processes looks for: an organisation's name, account number or CRM opportunity number, and optionally a process name. */
export type ProcessQuery = { customer_name?: string; process_name?: string; tpid?: number; msx_opportunity_number?: string };
/** What find_scenarios looks for in the scenario library: words, an industry, a persona or a segment, with or without usage figures. */
export type ScenarioQuery = { query?: string; industry?: string; persona_role?: string; segment?: Segment; include_stats?: boolean; limit?: number };
/** What find_artifacts looks for among the files the connector made: a build tag, a file name, an account number or an organisation, of one kind or any. */
export type ArtifactQuery = { build_tag?: string; file_name?: string; tpid?: number; customer_name?: string; kind?: string; limit?: number };

/** What the MCP tools ask of the Studio, one principal at a time; studio-adapter.ts implements it within the Studio's own isolation. */
export interface StudioAdapter {
  status(p: Principal): Promise<StudioStatus>;
  /** Readies the workspace a tool is about to work in (the Studio gives a person who has the Adventure Works sample its current version). */
  prepareWorkspace?(p: Principal): Promise<void>;
  findProcesses(p: Principal, q: ProcessQuery): Promise<ProcessSummary[]>;
  createProcess(p: Principal, input: { customer_name: string; process_name: string; business_unit?: string; industry?: string; region?: string; summary?: string; account?: AccountLinks }): Promise<{ process_id: string; web_url: string }>;
  createWorkshop(p: Principal, input: { process_id: string; title: string; objective?: string; buyer?: string; persona?: string; date?: string; stage?: string; task_canvases?: TaskCanvas[]; kit_version?: string }): Promise<{ workshop_id: string; web_url: string; canvases_accepted?: number }>;
  addEvidence(p: Principal, workshopId: string, items: EvidenceUpload[]): Promise<EvidenceResult[]>;
  getWorkshop(p: Principal, workshopId: string, include?: string[]): Promise<WorkshopView>;
  // Long-running work runs in a job: report progress through ctx as it advances, and resolve with the job result.
  /** contract 2.17.0: scope today, design or all (the default) for the full analysis; a quick one has no scope. */
  analyse(p: Principal, workshopId: string, focus: string | undefined, depth: 'quick' | 'full', ctx: JobContext, options?: { web?: boolean; scope?: AnalysisScope }): Promise<Record<string, unknown>>;
  /**
   * contract 2.17.0: refuses at once an analysis that cannot run (scope design without today's process), and records first that the user
   * confirmed today's process when `confirmToday` asks (scope design only).
   */
  prepareAnalysis(p: Principal, workshopId: string, o: { scope: AnalysisScope; confirmToday?: boolean }): Promise<void>;
  forgeSkills(p: Principal, workshopId: string, suggestionIds: string[] | undefined, target: string | undefined, ctx: JobContext, approvedAssetIds?: string[]): Promise<Record<string, unknown>>;
  buildMcpServers(p: Principal, workshopId: string, suggestionIds: string[] | undefined, hosting: string, hostingDays: number, ctx: JobContext): Promise<Record<string, unknown>>;
  /** The deck, made from the current demo design; the internal executive and workshop decks embed the concept film (`film` says whether it is there). */
  createPresentation(p: Principal, workshopId: string, style: string, audience: string | undefined, variant: Audience, ctx: JobContext): Promise<{ artifact: ArtifactInfo; image_slots: ImageSlot[]; build_tag: string; film?: FilmResult; contacts_removed?: ContactsRemovedResult } & Partial<AnalysisParts>>;
  setPresentationImage(p: Principal, artifactId: string, slotId: string, image: Buffer, mime: string, altText?: string): Promise<{ artifact: ArtifactInfo; slots_remaining: string[] }>;
  exportPlugin(p: Principal, workshopId: string, opts: { skillIds?: string[]; includeConnectors: boolean; version?: string; audience: Audience; includeTaskFinder: boolean; taskFinder?: string }, ctx: JobContext): Promise<PluginExport>;
  listArtifacts(p: Principal, workshopId: string): Promise<ArtifactInfo[]>;
  readArtifact(p: Principal, artifactId: string): Promise<{ info: ArtifactInfo; bytes: Buffer; library?: boolean }>;
  deliverToOneDrive?(p: Principal, artifactIds: string[]): Promise<{ artifact_id: string; web_url: string; path: string }[]>;
  // contract 2.0.0
  findScenarios(p: Principal, q: ScenarioQuery): Promise<Scenario[]>;
  personaliseScenario(p: Principal, scenarioId: string, accounts: PersonaliseAccount[], outputs: string[], pluginVersion: string, ctx: JobContext): Promise<Record<string, unknown>>;
  publishScenario(p: Principal, input: { workshop_id: string; title: string; industry: string; persona_role?: string; segment?: Segment; summary?: string }): Promise<{ scenario_id: string; library_version: number; web_url: string }>;
  findArtifacts(p: Principal, q: ArtifactQuery): Promise<(ArtifactInfo & { links?: AccountLinks; workshop_title?: string; scenario_id?: string; library?: boolean })[]>;
  listHosting(p: Principal, q: { workshop_id?: string; tpid?: number; expiring_within_days?: number }): Promise<HostedServer[]>;
  setHosting(p: Principal, serverId: string, action: 'extend' | 'stop', days: number): Promise<HostedServer>;
  recordOutcome(p: Principal, input: OutcomeInput): Promise<{ outcome_id: string; recorded_at: string; scenario_stats?: Record<string, number> }>;
  // contract 2.1.0
  /** Checks the case: finds the money behind its KPIs (with web research unless web is false) and returns the case with what is still open. */
  reviewCase(p: Principal, workshopId: string, web: boolean, ctx: JobContext): Promise<{ case: CaseView; note: string; changed: string[] }>;
  /** contract 2.12.0: changes the case in plain words, as the Case tab's Adjust does; the earlier case is kept for Undo. */
  adjustCase(p: Principal, workshopId: string, instruction: string, ctx: JobContext): Promise<{ case: CaseView; note: string; changed: string[] }>;
  /** Refuses at once when the person has used today's allowance or the workshop is not ready for this scope; the work itself then runs in a job. */
  checkProduction(p: Principal, workshopId: string, scope?: ProductionScope): Promise<void>;
  /** contract 2.17.0: the film in the style `theme` names, and its versions in `languages` beside the main one. */
  produceDemo(p: Principal, workshopId: string, options: { redesign?: boolean; scope?: ProductionScope; pluginAudience?: Audience; theme?: FilmTheme; languages?: Locale[]; requireComplete?: boolean }, ctx: JobContext): Promise<ProductionResult>;
  /** A person explicitly requested an illustrative build from the organisation name alone. */
  buildCustomerDemo(p: Principal, customer: string, ctx: JobContext): Promise<{
    workshop_id: string; web_url: string; downloads_url: string; meeting: unknown;
    reference: { skill: string; persona: string; process: string; illustrative: boolean };
  } & Required<Pick<ProductionResult, 'deck' | 'plugin' | 'demo_documents' | 'film'>>>;
  // contract 2.2.0: for the Studio's service owners only (platform_admins); anyone else is refused with FORBIDDEN.
  /** The Impact and usage report for 7, 30 or 90 days, with the lists behind it that `include` names (at most `limit` rows each). */
  usageReport(p: Principal, q: { days: number; include: string[]; limit: number }): Promise<Record<string, unknown>>;
  /** The Patterns page: real work by kind of work, its value cases and diagnoses, and Copilot's last commentary. */
  patterns(p: Principal): Promise<Record<string, unknown>>;
  /** Up to ten workshops, whoever owns them, with the parts `include` names; a workshop that cannot be found says so in its place. */
  inspectWorkshops(p: Principal, workshopIds: string[], include: string[]): Promise<{ workshops: Record<string, unknown>[] }>;
  // contract 2.4.0
  /** Moves a workshop, with everything in it, under another process of the same workspace. */
  moveWorkshop(p: Principal, workshopId: string, processId: string): Promise<{ workshop_id: string; process_id: string; customer_name: string; process_name: string; moved: boolean; web_url: string }>;
  /** The workshop's demo design (flow, prompts, documents, film and narration); with `documents`, the documents' zip as an artifact. */
  demoDesign(p: Principal, workshopId: string, documents: boolean): Promise<Record<string, unknown> & { documents_zip?: ArtifactInfo }>;
  // contract 2.6.0: setting up from Cowork, for the signed-in person (their own GitHub Copilot connection and choices, never a colleague's)
  /** Their GitHub Copilot connection, the models it offers them and their choices; `shown` records that the setup card was shown. */
  setup(p: Principal, options?: { shown?: boolean }): Promise<SetupState>;
  /** Saves the choices given, as the Studio's Settings do; each model must be one GitHub Copilot offers them. */
  saveSetup(p: Principal, input: SetupInput): Promise<{ state: SetupState; saved: string[] }>;
  // contract 2.8.0: the workshop pack (no model runs)
  /** Records the account plan on a workshop: only the fields given change. Returns the engagement and the path the five answers point to. */
  setEngagement(p: Principal, workshopId: string, input: EngagementInput): Promise<{ workshop_id: string; engagement: Record<string, unknown>; suggested_path?: 'personal' | 'process' }>;
  /** The discovery kit, the agent charters and the question sets asked for (all when none). */
  questionBank(p: Principal, workshopId: string, sets: string[]): Promise<Record<string, unknown>>;
  /** What the running notes have covered and what to ask next. */
  nextQuestions(p: Principal, workshopId: string, notes: string, limit: number): Promise<Record<string, unknown>>;
  /** Makes or updates the dated pilot plan; returns it with the hypothesis and the FinOps checklist. */
  planPilot(p: Principal, workshopId: string, input: PilotInput): Promise<Record<string, unknown>>;
  // contract 2.9.0: the account position and the journey (no model runs)
  /**
   * Keeps an account's position (checked: its digest must match) on the workshop named, or with the organisation the Studio knows (by the
   * name given, the account's number or its name): the workshop that keeps its position, its account workshop or its only workshop, or an
   * account workshop made under it. A name only like one or more organisations' is not guessed (2.9.1): the answer is `status: "needs_input"`
   * with the candidates, and nothing changes. Returns where it is kept, the summary (headline, plays, who to target and why) and the
   * organisation's journey.
   */
  setAccountPosition(p: Principal, input: { position: unknown; workshop_id?: string; customer_name?: string; new_customer?: boolean }): Promise<Record<string, unknown>>;
  /** Where each of the person's organisations is on the journey, newest first, with each workshop's next step. */
  journey(p: Principal, q: { customer_name?: string; tpid?: number; workshop_id?: string; limit?: number }): Promise<{ customers: CustomerJourney[] }>;
  // contract 2.13.0: the programme in view (no model runs)
  /**
   * Keeps a piece of work's monthly review, dated today: a second call on the same day updates that day's review (only the fields given
   * change), and the last twelve are kept. Returns the review kept and the one before it.
   */
  recordReview(p: Principal, workshopId: string, input: ReviewInput): Promise<{ workshop_id: string; review: WorkshopReview; previous?: WorkshopReview; reviews: number }>;
  // contract 2.15.0: skills built with the team in Cowork (no model runs)
  /**
   * Brings skills or a plugin built in Cowork (a .zip, or one SKILL.md) into the workshop: each becomes its skill's current version, kept
   * as it is when the demo is updated, and their SKILL.md files become one evidence document (with `moment` when given).
   */
  importSkills(p: Principal, workshopId: string, file: { name: string; bytes: Buffer }, moment?: EvidenceMoment): Promise<SkillImport>;
  // contract 2.17.0: the goal, an app's package, the pipeline and Autopilot (no model runs, but for a drafted goal)
  /** Changes the goal (only the fields given; `confirm` signs it off or takes the sign-off back). Returns it as saved. */
  setGoal(p: Principal, workshopId: string, input: GoalInput): Promise<GoalResult>;
  /** Drafts the outcome, the measures and the session plan with the person's model, as the Goal tab's "Draft it for me" does; runs in a job. */
  draftGoal(p: Principal, workshopId: string, ctx: JobContext): Promise<GoalResult>;
  /** The package of a plan that runs as an app (routing cmr), kept as an artifact; any other plan is refused. */
  exportAppPackage(p: Principal, workshopId: string, planId: string): Promise<{ workshop_id: string; plan: { plan_id: string; title: string }; artifact: ArtifactInfo }>;
  /** The workshop's pipeline proposal, reconciled with what the CRM tool read (`existing`), else with the account position's milestones. */
  pipelineProposal(p: Principal, workshopId: string, existing?: ExistingRecord[]): Promise<PipelineProposal>;
  /** The user approved the proposal they were shown: its journal of operations. A proposal changed since then is refused with CONFLICT. */
  approvePipeline(p: Principal, workshopId: string, proposalId: string, existing?: ExistingRecord[], include?: string[]): Promise<Record<string, unknown>>;
  /** What the CRM tool wrote, recorded; with anything not committed (or no results at all), the Excel sheet as an artifact. */
  recordPipeline(p: Principal, workshopId: string, results: OperationResult[], proposalId?: string): Promise<Record<string, unknown> & { excel_needed: boolean; excel?: ArtifactInfo }>;
  /** An Autopilot, signed in with its own token, redeems its owner's pairing code. */
  pairAutopilot(p: Principal, code: string): Promise<{ paired: true; owner: string }>;
}

/** contract 2.17.0: a change to the goal as set_goal takes it (the outcome and the measures since 2.18.0). */
export type GoalInput = {
  outcome?: string; measures?: GoalMeasure[];
  objective?: string; agenda?: { minutes?: number; item: string }[]; minutes?: number; attendees?: string; expect?: string[]; confirm?: boolean;
};
/** contract 2.17.0: what set_goal answers (and a drafted goal's job result): the goal as saved, the Goal step's page and what to do next. */
export type GoalResult = { workshop_id: string; goal: GoalView | null; web_url: string; review_text?: string; next_step?: string };
/** contract 2.17.0: the film's version in another language, as produce_demo made it: made (with its video), skipped or failed, with the reason. */
export type FilmLanguageResult = { language: Locale; status: 'made' | 'skipped' | 'failed'; reason?: string; video?: ArtifactInfo };

/** contract 2.15.0: what import_skills answers. */
export type SkillImport = ImportResult & { workshop_id: string; web_url: string };

/** contract 2.13.0: a monthly review as record_review takes it. */
export type ReviewInput = Omit<WorkshopReview, 'date'>;

/** contract 2.8.0: the account plan as set_engagement takes it. */
export type EngagementInput = EngagementPlan & { objective?: string; persona?: string; buyer?: string };

/**
 * contract 2.4.0: what produce_demo made. The film is made (and embedded in the deck), skipped or failed, with the reason: without it the
 * deck has the film's placeholder and everything else is complete.
 */
export type FilmResult = { status: 'made' | 'skipped' | 'failed'; reason?: string; seconds?: number; embedded_in_deck: boolean };
/**
 * contract 2.11.2: what a deck to share left out. Email addresses and telephone numbers are never shared: a deck for the
 * organisation replaces each with what it is ("[email address]"), on the slides given, and `say` is the sentence for the user.
 */
export type ContactsRemovedResult = { email_addresses: number; telephone_numbers: number; slides: number[]; say: string };
/**
 * contract 2.7.0: what a pack makes. video_deck: the film as an MP4 and the deck (no skills needed); interactive: those and the demonstration
 * documents, with the plugin when skills are forged; full (the default): everything, the plugin included.
 */
export type ProductionScope = 'video_deck' | 'interactive' | 'full';
/** What produce_demo made, by scope: the deck, the film as an MP4, the plugin and the demonstration documents, and their design. */
export type ProductionResult = {
  workshop_id: string;
  /** contract 2.7.0 */
  scope: ProductionScope;
  deck: ArtifactInfo;
  /** contract 2.7.0: the concept film as an MP4 of its own, when it was drawn. */
  video?: ArtifactInfo;
  /** Always for scope full; for interactive when the workshop has forged skills. */
  plugin?: ArtifactInfo & { plugin_version: string; plugin_name: string; validation: PluginExport['validation'] };
  /** For scopes interactive and full. */
  demo_documents?: ArtifactInfo;
  film: FilmResult;
  /** contract 2.17.0: the film's style, when produce_demo was given one. */
  film_style?: FilmTheme;
  /** contract 2.17.0: the film's versions in other languages, when asked for. */
  film_languages?: FilmLanguageResult[];
  /** The design the pack was made from, as get_demo_design returns it (without the zip). */
  design: Record<string, unknown>;
};
