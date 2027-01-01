/** Studio v2 records. Small, flat and owned by one user. */
import type { Locale } from './i18n/locales';
import type { EngagementPlan, PilotPlan } from './pack/types';
import type { AccountPosition, PositionSnapshot } from './position';
import type { PipelineJournal } from './pipeline/types';

/** An organisation is one account: its account number when known (tpid), so that the Studio and Cowork keep one organisation for each account. */
export type Customer = { id: string; name: string; createdAt: string; sample?: boolean; tpid?: number };

/**
 * Links from an organisation process to the CRM and other systems an organisation tracks its accounts in, so the work can be traced to them.
 * Identifiers only, never people. Written as the Cowork connector's contract names them (snake_case).
 */
export type AccountLinks = {
  tpid?: number;
  msx_account_id?: string;
  msx_opportunity_numbers?: string[];
  engagement_hub_id?: string;
  segment?: 'enterprise' | 'smec';
};
/** A team, process or function at an organisation, its workshops under it; the Cowork connector may describe it and link it to the account. */
export type Process = {
  id: string; customerId: string; name: string; createdAt: string;
  account?: AccountLinks;
  /** From the Cowork connector, which describes the process when it creates it. */
  industry?: string;
  region?: string;
  businessUnit?: string;
  summary?: string;
  /** The person has put this process's workshops in their own order; they are shown in that order rather than by last change. */
  workshopsOrdered?: boolean;
};
/** A workshop as the tree lists it under its process, kept in step with the workshop so that the home page need not read it. */
export type WorkshopRef = {
  id: string; processId: string; name: string; createdAt: string; updatedAt: string;
  /** Kept in step with the workshop, so the tree can say how far each got without reading it. */
  analysed?: boolean;
  stage?: 'pre_workshop' | 'post_workshop' | 'self_serve';
};
/** A workspace's index (tree.json): its organisations, processes and workshop references, and the version of the built-in sample it holds. */
export type Tree = {
  version: 1;
  customers: Customer[];
  processes: Process[];
  workshops: WorkshopRef[];
  sampleVersion?: string;
};

/** Where a piece of evidence comes from on a team's journey (contract 2.14.0): Workshop 1, Workshop 2's real examples, or the pilot. */
export const EVIDENCE_MOMENTS = ['workshop_1', 'workshop_2', 'pilot'] as const;
export type EvidenceMoment = (typeof EVIDENCE_MOMENTS)[number];
export const EVIDENCE_PURPOSES = ['input', 'output', 'source', 'automation', 'logo', 'template'] as const;
export type EvidencePurpose = (typeof EVIDENCE_PURPOSES)[number];

/**
 * A file added to a workshop as evidence: its name, size and type, the person's note, and how fully the Studio could read it and why not.
 * The text read from it is kept apart, in the workshop's evidence folder.
 */
export type Evidence = {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  note: string;
  /** How the file informs the job. A role is never permission to put the original into a skill. */
  purpose?: EvidencePurpose;
  status: 'read' | 'partial' | 'unreadable';
  chars: number;
  images: number;
  message?: string;
  /** Added through the Cowork connector: what the file is and how its sender classified it. */
  kind?: string;
  classification?: string;
  /** The moment of the journey it comes from, when its sender said; the journey counts that moment done. */
  moment?: EvidenceMoment;
  /** The version of the workbook reading the text came from; a workbook read by an older one is read again (lib/extract/workbook.ts). */
  reader?: number;
  /** An audio or video recording: how long it runs, in seconds. Only its transcript is kept, as its text and size; never the recording. */
  seconds?: number;
};

/** How a task fares on one of the workshop kit's four tests: met, likely, unknown or not met. */
export type TestStatus = 'met' | 'likely' | 'unknown' | 'not_met';
/** One task canvas from the workshop kit: roles, never names; rounded or public figures only. Written as the connector's contract names it. */
export type TaskCanvas = {
  title: string;
  persona_role: string;
  steps?: string[];
  sources?: string[];
  output?: string;
  frequency?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'ad_hoc';
  runners?: number;
  designers?: number;
  measure?: { name: string; unit?: string; baseline?: number; target?: number; basis?: string };
  budget_owner_role?: string;
  tests?: { suits_cowork?: TestStatus; has_number?: TestStatus; has_budget_owner?: TestStatus; designed_by_few_run_by_many?: TestStatus };
};
/** The story of a task for a talk track or a video: today's steps, the steps with Cowork, and the number it moves. */
export type Storyline = {
  title: string;
  persona_role: string;
  today_steps: string[];
  cowork_steps: string[];
  benefit: { measure: string; unit?: string; baseline?: number; target?: number; basis?: string } | null;
};
/** How one task canvas fares against the four tests of the workshop kit, and the skills that would do it. */
export type TaskFit = { canvas_index: number; title: string; tests: NonNullable<TaskCanvas['tests']>; suggestion_ids: string[] };
/** A deliberate decision not to plan a skill, with the evidence for it and one practical next step. */
export type Qualification = { route: 'chat' | 'clarify' | 'person' | 'copilot-studio'; reason: string; next: string };

/** The analysis in brief: its headline, findings, open questions as text, and the built-ins (SearchM365, Word…) the to-be process uses. */
export type Summary = { headline: string; bullets: string[]; questions: string[]; builtins: string[] };

/** An open question from the analysis. Answered questions persist across re-analysis and are never asked again. */
export type QuestionAffects = 'case' | 'skills' | 'tools';
export type OpenQuestion = { id: string; text: string; affects: QuestionAffects[]; answer?: string; answeredAt?: string };

/** What a lane of a diagram holds: the user, a role, a skill, Work IQ, a system, files or a connector. */
export type LaneKind = 'user' | 'role' | 'skill' | 'workiq' | 'system' | 'file' | 'connector';
/** connector: a ready-made Cowork plugin someone turns on (Fabric IQ, Dynamics 365, HubSpot…), as opposed to an MCP server to build. */
export type NodeKind = 'step' | 'decision' | 'skill' | 'workiq' | 'connector' | 'mcp' | 'file' | 'user' | 'system';
/** A swimlane of a diagram: its label and what it holds. */
export type Lane = { id: string; label: string; kind: LaneKind };
/**
 * What the analysis saw in a step of today's process, in plain words: where the work waits, queues at a bottleneck, comes back
 * for rework, changes hands, is checked, varies from person to person, or need not exist at all.
 */
export type NodeFlag = 'bottleneck' | 'waiting' | 'rework' | 'handoff' | 'check' | 'variation' | 'removable';
/** A box on a diagram: its lane, its kind and label, the skill or tool it stands for, and its place once a person has arranged the grid. */
export type DiagramNode = {
  id: string;
  lane: string;
  kind: NodeKind;
  label: string;
  detail?: string;
  skill?: string;
  tool?: string;
  /** Today's process only: what the diagnosis found at this step. */
  flags?: NodeFlag[];
  /** Today's process only: the evidence document the step comes from, and a short exact quote from it. */
  source?: string;
  quote?: string;
  x?: number;
  y?: number;
};
/** An arrow between two boxes of a diagram, with an optional label ("yes: returned"). */
export type DiagramEdge = { id: string; from: string; to: string; label?: string };
/** grid: a person has arranged the boxes, so x and y are kept (snapped to cells) rather than laid out automatically. */
export type Diagram = { lanes: Lane[]; nodes: DiagramNode[]; edges: DiagramEdge[]; grid?: boolean };

/** The case as it was before outcomes (a list of named drivers and formulas); read only to convert it. */
export type LegacyDriver = {
  id: string;
  label: string;
  group: 'volume' | 'today' | 'agent' | 'value' | 'custom';
  unit: string;
  value: number | null;
  formula?: string;
  basis: 'evidence' | 'assumption' | 'input';
  source?: string;
  quote?: string;
};
/** A case in the earlier cost model (one outcome and named drivers), as older workshops may hold it: read only to convert it. */
export type LegacyCase = {
  outcome: { name: string; unit: string; definition: string };
  currency: string;
  drivers: LegacyDriver[];
  notes: string[];
  headline?: string;
};

/** Where a number comes from: the organisation's evidence, published research, a labelled assumption, or the person. */
export type Basis = 'evidence' | 'research' | 'assumption' | 'input';
/** A number in the case with its provenance: an exact quote, a named source, or the reasoning behind an assumption. */
export type Figure = { value: number | null; basis: Basis; source?: string; quote?: string };
/** A figure with its label: the words the case shows it under. */
export type Labelled = Figure & { label: string };
/** What an outcome's KPI is counted in: a percentage, a number, days, hours, minutes or money. */
export type OutcomeUnit = '%' | 'number' | 'days' | 'hours' | 'minutes' | 'money';
/** cash: external spend that stops. value: money the team controls directly, modelled. kpi: the measure, no money claimed. */
export type OutcomeKind = 'cash' | 'value' | 'kpi';
/** The goal a KPI serves, in the value-map vocabulary: Increase Revenue, Reduce Costs or Manage Risks. */
export type Goal = 'revenue' | 'cost' | 'risk';
/** lagging: the business result, slow to show. leading: an early signal that moves first. */
export type Indicator = 'lagging' | 'leading';
/** Delivery effort, never value: how hard the work is to put in place. */
export type ComplexityLevel = 'low' | 'medium' | 'high';
/** One outcome of the case: a KPI the team answers for, from today's figure to the target, how the work moves it and what it is worth. */
export type Outcome = {
  id: string;
  /** The outcome in the team's words, e.g. "DDQs submitted on time". */
  name: string;
  /** What the KPI counts, e.g. "of at-risk orders cancelled". */
  measure: string;
  unit: OutcomeUnit;
  better: 'up' | 'down';
  baseline: Figure;
  target: Figure;
  kind: OutcomeKind;
  /** How many times a year the change counts: the items a year for a %, 12 for a monthly figure. */
  scale?: Labelled;
  /** Money for each unit counted, e.g. margin kept per order (value) or agency fee per module (cash). */
  worth?: Labelled;
  /** What the outcome protects but the team does not control alone. Context only, never added up. */
  atStake?: Labelled;
  /** How the work moves the KPI, obviously and immediately: the tactic, by the enabler ("Recover more orders by …"). */
  link: string;
  /** The goal it serves; unset on cases from before goals. */
  goal?: Goal;
  /** The strategy in a few words, e.g. "Improve customer retention". */
  strategy?: string;
  /** Lagging or leading; unset on cases from before this was recorded. */
  indicator?: Indicator;
  /** The skill that moves it, by its name (see SkillSuggestion.name). */
  skill?: string;
  /** KPI only: why no money is claimed, when no believable route from the KPI to money was found. */
  noMoney?: string;
  /**
   * Why the KPI moves, as a chain a sceptic can follow: the process problem behind today's figure, what the redesigned work does
   * about it, and how that changes the KPI ("Six in ten send-backs are for missing appendices; the pack check makes every pack
   * complete before review, so they stop").
   */
  why?: string;
  /**
   * How big the change is, worked out from the mechanism (see `impliedTarget`): the share of today's shortfall (or of the KPI
   * itself, for a time or count that should fall) that the process problem accounts for, and how much of that the redesign
   * removes, both in percent. With both set, the target follows from them unless a person typed it.
   */
  share?: Figure;
  effect?: Figure;
  owner?: string;
  headline?: boolean;
  /** Added by a person: kept when the evidence is analysed again. */
  mine?: boolean;
};
/** What holds the team back: capacity (work waits, deadlines slip), budget (it buys in help it would rather not pay for), or neither. */
export type Constraint = 'capacity' | 'budget' | 'none';
/**
 * People who use the credits: builders and early adopters build and test; the team runs the finished skill. `months` is how long a
 * building or testing group runs at that rate in the first year; a case from before it was recorded counts all twelve.
 */
export type Profile = { people: Figure; runs: Figure; months?: Figure };
/**
 * An app the skill builds and people then use (Cowork's app builder, hosted on Copilot Managed Runtime): its runtime is billed in
 * Copilot Credits per API call, and Work IQ reached through the Work IQ APIs is billed per call as well. Running a skill in Cowork
 * itself carries no separate Work IQ charge, so this applies only when the output is an app deployed to people.
 */
export type AppCost = {
  /** What the app is, in a few words: "Recovery board app". */
  label: string;
  users: Figure;
  /** Runtime API calls a user makes in a month. */
  calls: Figure;
  /** Copilot Credits per runtime API call. */
  rate: Figure;
  /** Work IQ Tools API calls a user makes in a month (0 when the app does not use Work IQ). */
  workiqCalls: Figure;
  /** Copilot Credits per Work IQ Tools API call. */
  workiqRate: Figure;
};
/** One wave of a rollout: a stable ID, its name, how many more people start to use the skill, and the month they start (1 to 24). */
export type RolloutWave = { id: string; name: string; users: number; start: number };
/**
 * How the finished skill reaches more people than the case's team over 24 months (the Case tab): the first month (yyyy-mm), the months a
 * wave takes to reach full use, and the waves. Each person runs the skill, and brings value, as a person in the team does.
 */
export type Rollout = { start: string; ramp: number; waves: RolloutWave[] };
/**
 * The outcome case of a workshop: the challenge and the solution, the team and its work, the outcomes it moves, and what Cowork costs to
 * build and run in Copilot Credits, with the allowance for risk and the ramp-up for the payback.
 */
export type Case = {
  version: 2;
  currency: string;
  /** One sentence: why the headline outcome matters to the business (never time saved). */
  headline?: string;
  /** The business challenge: the pain today and what it causes, in the team's words. */
  challenge?: string;
  /** What the solution does and how the workflow changes. No KPIs and no architecture. */
  solution?: string;
  /** How hard it is to put in place, with the reason. */
  complexity?: { level: ComplexityLevel; reason: string };
  /** An allowance for uncertainty taken off the money outcomes: 15 means 15%. Zero when none is applied. */
  riskAdjustment: Figure;
  /** Months for the benefit to build to its full rate, for the payback. */
  rampMonths: Figure;
  team: {
    role: string;
    /** Who leads the team and holds the budget: the person who would invest to move its KPIs. */
    owner: string;
    industry: string;
    constraint: Constraint;
    note: string;
    /** Capacity only: what the team does with the time freed, tied to the headline outcome. */
    use?: string;
  };
  work: { item: string; items: string; perMonth: Figure; hoursToday: Figure; hoursWithAgent: Figure; people: Figure };
  outcomes: Outcome[];
  cost: {
    pricePerCredit: Figure;
    /** Credits a run of the finished skill. */
    run: { low: Figure; high: Figure };
    /** Credits a run while building and testing: the heaviest version of the work. */
    buildRun: { low: Figure; high: Figure };
    runsPerItem: Figure;
    builders: Profile;
    earlyAdopters: Profile;
    /** An app deployed to people, billed on Copilot Managed Runtime (only when the output is an app). */
    app?: AppCost;
    /** Any other running cost a month that the outcome brings with it. */
    other?: Labelled;
    /** A cost paid once, such as enablement or building the workflows. */
    oneOff?: Labelled;
    /** What moves the credits, in this case's terms. */
    drivers: { model: string; context: string; reasoning: string; tools: string; iterations: string };
  };
  notes: string[];
  /** How the skill reaches more people; none until a person confirms or changes the one the Case tab fills in. */
  rollout?: Rollout;
  /** Converted from the earlier cost model. */
  legacy?: boolean;
};

/** Outcome research for the role and industry, from the web and the model's knowledge, gathered without the organisation's evidence. */
export type Research = {
  basis: string;
  createdAt: string;
  role: string;
  industry: string;
  outcomes: { name: string; kpi: string; why: string; link: string; goal?: Goal; cash?: string; benchmark?: string; source?: string; url?: string }[];
  /** Claims a sceptical finance director would not believe, each with its reason. */
  avoid: string[];
  /**
   * The organisation's own published figures that size the case: revenue and margin, the volumes this process handles, organisations,
   * people in the function, stated targets. Research v3 and later.
   */
  company?: { fact: string; source?: string; url?: string }[];
  /**
   * Process benchmarks: how this kind of process typically performs, how the best perform, and what comparable redesigns
   * achieved (cycle time, first-time-right, rework, backlog), each with its source. Research v3 and later.
   */
  benchmarks?: { kpi: string; typical?: string; best?: string; improvement?: string; source?: string; url?: string }[];
  pages: { title: string; url: string }[];
  /** What the web was searched for. */
  searches?: string[];
};

/**
 * The diagnosis of today's process through a Lean and Six Sigma lens, in plain business language: what outcome matters, where
 * the waste, delay, constraint, variation and defects are, the evidence for each and how strong it is, what the redesigned
 * process does about each one (remove, prevent, give to the agent, prepare evidence for a person, keep with a person, control),
 * which KPI that moves, and how the improvement is proven and kept. It strengthens the case and the skills; it is not a separate
 * method the person has to learn.
 */
export type ProblemKind =
  | 'waiting' | 'handoff' | 'searching' | 'rekeying' | 'duplication' | 'overprocessing' | 'unused' | 'backlog'
  | 'rework' | 'bottleneck' | 'timing' | 'variation' | 'late-defect' | 'incomplete' | 'unnecessary';
/** How firmly a finding stands: seen in the evidence, said by the team, worked out from figures, a reasoned hypothesis, or an assumption to confirm. */
export type EvidenceClass = 'observed' | 'statement' | 'calculated' | 'hypothesis' | 'assumption';
/** What should happen to the work: stop doing it, stop it being needed, give it to the agent, let the agent prepare evidence for a person's judgement, keep it with a person, or add a control. */
export type Redesign = 'remove' | 'prevent' | 'delegate' | 'prepare' | 'keep' | 'control';
/** One problem found in today's process: its kind, the steps, its evidence and cause, what the redesign does and the outcomes it moves. */
export type ProcessProblem = {
  id: string;
  kind: ProblemKind;
  /** The finding in plain words: "Most delay is between the stock check and the customer call". */
  title: string;
  /** The steps of today's process it concerns, by their labels. */
  steps: string[];
  evidence: { class: EvidenceClass; text: string; source?: string; quote?: string };
  /** What appears to cause it (a hypothesis unless the evidence shows it). */
  cause?: string;
  redesign: Redesign;
  /** How the redesigned work behaves differently, preventing the problem rather than processing it faster where it can. */
  change: string;
  /** The case outcomes it moves, by name. */
  outcomes: string[];
  /** When the evidence is too thin to rely on: the question to settle it in the workshop. */
  question?: string;
};
/** The diagnosis as saved: the outcome that matters, its problems, what stays with people, its controls and its practice gaps. */
export type Diagnosis = {
  /** The outcome that matters, in one sentence. */
  outcome: string;
  problems: ProcessProblem[];
  /** What stays with people: the judgements and approvals that must remain human. */
  human: string[];
  /** How the improvement is proven and kept: owner, measure and threshold, evaluation cases, monitoring, what happens on an exception. */
  controls: string[];
  /**
   * Where today's process differs from recommended practice (Microsoft's, a regulator's, a standards or professional body's), each with its
   * named source, and how the redesign takes the practice up. A lens on the same diagnosis, not a separate method; analyses since 2.7.
   */
  practices?: PracticeGap[];
};

/** One difference between today's process and a recommended practice, with its source and what the redesign does about it. */
export type PracticeGap = {
  id: string;
  /** The recommended practice, in plain words. */
  practice: string;
  /** What the organisation does today instead. */
  today: string;
  /** Why the difference matters, in business words. */
  why: string;
  /** How the redesigned process takes the practice up. */
  change: string;
  /** The named source of the practice (a Microsoft Learn article, a regulator's guidance, a standard). */
  source: string;
  url?: string;
  /** How firmly what is said about today's process stands. */
  evidence: EvidenceClass;
  /** The labels of today's steps it concerns. */
  steps: string[];
};

/**
 * Where a source of the grounding comes from, most authoritative first: a regulator, a government body, a standards body, a professional
 * body, the maker of the product (Microsoft Learn for Microsoft's), academic research, an industry body, anything else.
 */
export const SOURCE_AUTHORITIES = ['regulator', 'government', 'standards', 'professional', 'vendor', 'academic', 'industry', 'other'] as const;
export type SourceAuthority = (typeof SOURCE_AUTHORITIES)[number];
/** One source the grounding rests on: its title, address, publisher, the kind of authority it is and its year. */
export type GroundingSource = { title: string; url?: string; publisher?: string; authority: SourceAuthority; year?: string };
/** The kinds of document or data set a primer can record: an export, a report, a form, a record, a message, a document or a data set. */
export const PRIMER_DATA_KINDS = ['export', 'report', 'form', 'record', 'message', 'document', 'dataset'] as const;
/** A document or data set the work uses, with its real fields (a report's columns, a form's boxes), from the source that documents it. */
export type PrimerData = { name: string; kind: (typeof PRIMER_DATA_KINDS)[number]; system?: string; fields: string[]; format?: string; source?: number };
/**
 * How this kind of process works, from authoritative public sources (regulators, standards and professional bodies, Microsoft Learn) and
 * written about the process in general, never about one organisation: its stages, roles and terms, the rules that govern it, the documents and
 * data it uses with their real fields, recommended practice and typical measures. The analysis, the demo, its film and the skills use it, so
 * that what the Studio makes reads right to the people who do the work. Each claim names its source by number (1 = the first source).
 */
export type Primer = {
  /** The process in general words, with its setting: "Cancer multidisciplinary team (MDT) meetings in the NHS". */
  process: string;
  /** Other names for the same process, to find the primer again for another organisation. */
  aliases: string[];
  industry: string;
  /** Where it applies: a country or regulator ("England (NHS)"), or "General". */
  region: string;
  summary: string;
  stages: { name: string; what: string; who: string; outputs: string[]; source?: number }[];
  roles: { role: string; does: string }[];
  terms: { term: string; means: string }[];
  rules: { rule: string; source?: number }[];
  data: PrimerData[];
  practices: { practice: string; why: string; source?: number }[];
  measures: { kpi: string; typical?: string; source?: number }[];
  sources: GroundingSource[];
};
/** A primer as the Studio's grounding library keeps it, for every workshop of the same kind of process; service owners approve it. */
export type PrimerRecord = Primer & {
  id: string;
  /** The words of the process it was made for and the language: a later analysis of the same kind of process finds it by these. */
  key: string;
  /** What it was made for: the process and industry as given, without the name of the organisation whose workshop asked for it. */
  asked: { process: string; industry?: string; region?: string };
  locale: Locale;
  version: number;
  createdAt: string;
  model?: string;
  approved?: { at: string; by: string };
  searches?: string[];
  learned?: string[];
  pages?: { title: string; url: string }[];
};
/** The grounding a workshop's analysis used: the primer itself (kept here, so it stays when the library changes) and where it came from. */
export type Grounding = { primer: Primer; primerId: string; locale: Locale; at: string; reused: boolean; approved: boolean };

/**
 * Where a planned skill runs: Cowork, or an app skill a person runs inside Word, Excel or PowerPoint on the one document open in front
 * of them. Analyses before Cowork-first planning also wrote copilot-studio, licence and person: those plans are Cowork skills now.
 * cmr: a web app many people use, built with Cowork's app builder or Copilot Code and hosted on Copilot Managed Runtime (the Studio
 * gives an app package, not a skill). autopilot: recurring work an Autopilot runs on its own, as the same plugin skill written for
 * unattended runs. Neither is the Office app skill (app).
 */
export type Routing = 'cowork' | 'app' | 'copilot-studio' | 'licence' | 'person' | 'cmr' | 'autopilot';
/** Where a plan is delivered now: a Cowork skill, an Autopilot's skill, an app on Copilot Managed Runtime, or an Office app skill. */
export type PlanTarget = 'cowork' | 'autopilot' | 'cmr' | 'app';
/** Every place a plan can run, in the order the Skills tab offers them. */
export const PLAN_TARGETS: readonly PlanTarget[] = ['cowork', 'autopilot', 'cmr', 'app'];
/** The routing a plan is built for now: an Autopilot, an app or an app skill stays one; everything else (older routings too) is a Cowork skill. */
export const routingNow = (r: Routing | undefined): PlanTarget => (r === 'app' || r === 'cmr' || r === 'autopilot' ? r : 'cowork');
/** Whether a plan ships as a skill in the Cowork plugin: a Cowork skill, or an Autopilot's (the same plugin skill, written for unattended runs). */
export const inPlugin = (r: Routing | undefined): boolean => { const n = routingNow(r); return n === 'cowork' || n === 'autopilot'; };
/** Who or what does a step of a planned skill: Work IQ, Cowork itself, an MCP tool, a person, or their judgement. */
export type StepUse = 'workiq' | 'cowork' | 'mcp' | 'human' | 'judgement';
/**
 * A skill planned for the to-be process, by the analysis or described by the person: its job, where it runs, its triggers, inputs, outputs
 * and steps, the conversion test (owner, measure and period), and the built-ins and MCP tools it uses.
 */
export type SkillSuggestion = {
  id: string;
  name: string;
  title: string;
  job: string;
  routing: Routing;
  triggers: string[];
  inputs: string[];
  outputs: string[];
  steps: { text: string; uses: StepUse; tool?: string }[];
  conversion?: { owner: string; measure: string; period: string };
  /** A proposed routine, not an active schedule or permission to send anything. */
  routine?: { trigger: string; delivery?: string; followUp?: string; stop?: string };
  builtins: string[];
  tools: string[];
  /**
   * person: a skill the person described on the Skills tab. It is their plan, never evidence: analysis keeps it (same
   * id, name and title) and fits it into the to-be process, tools and case, and its forged files are never read back.
   */
  origin?: 'person';
  /** The person's own words for the job. */
  brief?: string;
  /** Evidence files (by id) the person attached when describing it: the files their words refer to, which the skill works with. */
  files?: string[];
  /** When an analysis last fitted it into the plan; unset until then. */
  fittedAt?: string;
  /** The task canvas (by position) the skill serves, when the workshop has canvases. */
  canvas?: number;
  /** Why the analysis chose this part of the work for the skill, in one plain sentence: the value it moves and how easy it is to build. */
  why?: string;
  /** Other parts of the work the skill could take on instead, best first: a person can choose one before the skill is made. */
  alternatives?: SkillAlternative[];
  /** The analysis's choice of where it runs, kept while the user's own choice (routing) differs from it (Skills → Where it runs). */
  recommended?: Routing;
};
/** Another part of the work a skill could take on: its title, the job in a sentence and why it is a good choice. */
export type SkillAlternative = { title: string; job: string; why: string };

/**
 * What the MCP App a tool opens is for, when a person needs more than chat: collect (pick from many records), review (approve proposed
 * changes), present (a dashboard of the results) or record (one record in depth).
 */
export type AppPurpose = 'collect' | 'review' | 'present' | 'record';
/** A system of record the skills need MCP tools for: why Work IQ or a connector cannot reach it, a no-build alternative and the tools. */
export type ToolNeed = {
  id: string;
  system: string;
  why: string;
  alternative?: string;
  /** app: the MCP App the analysis suggests the tool opens, before any view is designed. */
  tools: { name: string; description: string; readOnly: boolean; app?: AppPurpose }[];
};

/**
 * asks: the message of the tool's form; picks: the arguments a read's setup form lets the person pick from a list; app: the ui:// address
 * of the MCP App a connected server's tool opens in Cowork (an MCP App or an Apps SDK widget).
 */
export type ServerTool = { name: string; description: string; readOnly?: boolean; inputSchema?: Record<string, unknown>; asks?: string; picks?: string[]; app?: string };
/** An MCP App a connected server serves, as its resources list names it. */
export type ServerApp = { uri: string; name: string; description?: string };
/**
 * A demo server's MCP App view, as the workshop sees it: its title, purpose, the tool that opens it, the skill and moment it serves,
 * whether it is drawn as an app designed for the chat or from its blocks, and why it fell back to its blocks when an app was wanted.
 */
export type ServerView = { title: string; purpose: string; tool: string; skill?: string; moment?: string; look?: 'app' | 'blocks'; note?: string };
/**
 * How Cowork signs in to a connected MCP server, as a plugin's manifest (v1.29 agentConnectors) writes it: no sign-in, or a
 * registration whose secret stays in Microsoft's vault, named by its reference ID. Absent means None.
 */
export type ConnectorAuthType = 'None' | 'OAuthPluginVault' | 'ApiKeyPluginVault' | 'DynamicClientRegistration' | 'AzureKeyVault';
export type ConnectorAuth = { type: ConnectorAuthType; referenceId?: string };
/**
 * An MCP server a workshop's skills use: a demo server the Studio built and hosts, which answers anyone who has its address (/mcp/<token>)
 * until it expires, or a connected server someone added by its address, with how Cowork signs in to it.
 */
export type ServerRef = {
  id: string;
  kind: 'demo' | 'connected';
  name: string;
  system?: string;
  url: string;
  token?: string;
  toolNames: string[];
  tools?: ServerTool[];
  views?: ServerView[];
  /** A connected server's own MCP Apps; its tools say which one each opens. */
  apps?: ServerApp[];
  needId?: string;
  createdAt: string;
  expiresAt?: string;
  /** A connected server's sign-in for Cowork; demo servers never need one. */
  auth?: ConnectorAuth;
};

/** The last check of a skill package: its errors and warnings, the length of SKILL.md in characters and how many files it has. */
export type SkillCheck = { errors: number; warnings: number; chars: number; files: number };
/**
 * A skill made for the workshop (forged, refined or imported from Cowork), its package kept by version beside it: its name and title,
 * where it runs, the planned skill it was made for, the model that wrote it and its last check.
 */
export type SkillRef = {
  id: string;
  name: string;
  title: string;
  /**
   * cowork: a skill in the Cowork plugin. autopilot: a skill in the same plugin, written for an Autopilot's unattended runs, with its
   * profile (autopilot.md). app: a skill for Word, Excel or PowerPoint, shipped apart. copilot-studio: written for a Copilot Studio agent
   * (older skills).
   */
  target: 'cowork' | 'app' | 'copilot-studio' | 'autopilot';
  version: number;
  /** Last version that changed the work, when a later version only added visual assets. */
  contentVersion?: number;
  /** Independent review of this draft, not proof of a successful run. */
  review?: 'skipped' | 'unavailable' | 'findings' | 'reviewed';
  updatedAt: string;
  suggestionId?: string;
  model?: string;
  check?: SkillCheck;
  summary?: string;
  /** The language it was forged in; refining keeps it (forge again to rewrite it in another). */
  locale?: Locale;
  /** The published Cowork scenario library skill for similar work it was written to meet or beat. */
  benchmark?: { skill: string; title: string; scenario_id: string };
  /** When it was last imported from Cowork, as the team built it with the team: updating the demo keeps it; forging it again replaces it. */
  imported?: string;
};
/** Whether a made skill goes in the Cowork plugin: a Cowork skill (older ones may carry no target) or an Autopilot's. */
export const pluginSkill = (k: Pick<SkillRef, 'target'>): boolean => (k.target ?? 'cowork') === 'cowork' || k.target === 'autopilot';

/** Where a piece of work stands at its monthly review, as its leaders judged it. */
export const REVIEW_STATUSES = ['on_track', 'at_risk', 'blocked', 'done'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
/** How the organisation will know the work succeeded: a measure, its value today and the target, and by when, in the organisation's own words. */
export type GoalMeasure = { name: string; today?: string; target?: string; by?: string };
/**
 * What the team wants to achieve, which the user agrees with them first (the Goal tab) and everything after builds on: the outcome
 * (the end state when the work is done the new way), up to three measures of success, and what the user expects to find. Optionally the
 * plan of a working session about it: its objective, agenda with minutes, length and who attends (roles).
 */
export type WorkshopBrief = {
  /** The end state the organisation wants, in a sentence or two: what is true when this works. */
  outcome?: string;
  /** How success is measured, at most three; a row still being written may have no name yet, and readers skip it. */
  measures?: GoalMeasure[];
  /** The working session's objective, in one sentence (the session plan, optional since the outcome leads). */
  objective: string;
  agenda: { minutes: number; item: string }[];
  minutes?: number;
  attendees?: string;
  /** What the user expects to find going in (their hypotheses): the analysis says for each whether the evidence agrees, and why. */
  expect?: string[];
  signedOffAt?: string;
  updatedAt: string;
  /** The model that drafted it, when "Draft it for me" was used. */
  model?: string;
};
/** What the evidence says about one idea the user expected to find: yes, partly or no, why, the evidence, and what it changes. */
export type HypothesisVerdict = { idea: string; verdict: 'yes' | 'partly' | 'no'; why: string; evidence?: string; effect?: string };

/** One monthly review of a piece of an organisation's work (record_review, contract 2.13.0), as its leaders said it: roles, never names. */
export type WorkshopReview = {
  /** The day of the review, yyyy-mm-dd. */
  date: string;
  status?: ReviewStatus;
  blockers?: string;
  help_needed?: string;
  learnings?: string;
  next_steps?: string;
};

/**
 * One piece of an organisation's work, under its process: the evidence and notes, the analysis (summary, questions, diagrams, case, diagnosis,
 * grounding), the planned skills and tools, the skills and servers made, the demo and deck, and the journey (engagement, pilot, reviews).
 */
export type Workshop = {
  id: string;
  customerId: string;
  processId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  context: { customer: string; process: string };
  notes: string;
  evidence: Evidence[];
  /** The goal of the session, signed off by the user (the Goal tab). */
  brief?: WorkshopBrief;
  /** What the evidence says about each idea the user expected to find (the brief's expect), from the last analysis of today. */
  verdicts?: HypothesisVerdict[];
  /**
   * When an analysis last drew today's process (its summary, map and problems). Analysing today alone sets this and not analysedAt, which
   * stays the time of the last full analysis (the new way, the case, the skills): today newer than analysedAt means the new way is out of
   * date. Workshops analysed before the stages have no todayAt: analysedAt stands for both.
   */
  todayAt?: string;
  /** When the user confirmed today's process as right, before the new way is made from it. Cleared when today is analysed again. */
  todayConfirmedAt?: string;
  analysedAt?: string;
  analysisModel?: string;
  /** The language of the last analysis; adjusting the case keeps it. */
  locale?: Locale;
  summary?: Summary;
  questions?: OpenQuestion[];
  asIs?: Diagram;
  toBe?: Diagram;
  /** Stored as written: older workshops may hold the earlier model, so read it through normaliseCase. */
  case?: Case | LegacyCase;
  caseHistory?: (Case | LegacyCase)[];
  research?: Research;
  /** How this kind of process works, from authoritative public sources: what the last analysis with web research was grounded in. */
  grounding?: Grounding;
  /** Today's process through a Lean and Six Sigma lens, and what the redesign does about each problem. */
  diagnosis?: Diagnosis;
  /** Only when the analysis found no work to propose and the workshop has no planned skills. */
  qualification?: Qualification;
  suggestions: SkillSuggestion[];
  toolNeeds: ToolNeed[];
  servers: ServerRef[];
  skills: SkillRef[];
  plugin?: { id: string; version: string; name?: string };
  /** Slide-ready words for the PowerPoint deck (figures are read live from the case when the deck is made). */
  deck?: DeckStory;
  /** The demo designed on the Studio: flow, prompts, documents, and the concept film with its narration (the Demo tab). */
  demoKit?: DemoKit;
  /** Only opt into inferred colours and logos for new outputs after reviewing their use. */
  customerBrand?: boolean;
  /** The user’s confirmation, tied to the precise design and package versions checked in a rehearsal. */
  rehearsal?: { basis: string; at: string; shownAt?: string };
  /** The click-through of the demo a person presents full screen, scene by scene, with what to say (the Demo tab's "Present the walkthrough"). */
  walkthrough?: Walkthrough;
  sample?: boolean;
  /**
   * What the Cowork connector recorded when it created the workshop (the workshop kit's context), and the account plan
   * set with set_engagement: the play and the path, the sponsor and attendees by role, the dates, the cohort and the budget owner.
   */
  engagement?: {
    objective?: string;
    buyer?: string;
    persona?: string;
    planned_date?: string;
    stage?: 'pre_workshop' | 'post_workshop' | 'self_serve';
    kit_version?: string;
  } & EngagementPlan;
  /** The dated pilot (plan_pilot): cohort, KPIs with baselines, check-ins and readout, and at the readout the results and use. */
  pilot?: PilotPlan;
  /** The account position (set_account_position): the account's figures on a date, for the account briefing. Internal only. */
  position?: AccountPosition;
  /** The headline figures of the positions set before, oldest first, for the briefing's trend. */
  positionHistory?: PositionSnapshot[];
  /** The pipeline proposals the user approved for the CRM (lib/pipeline), each operation with its state: the last ten. */
  pipeline?: PipelineJournal;
  /** The monthly reviews of this piece of work (record_review), oldest first: the last twelve. */
  reviews?: WorkshopReview[];
  /** Task canvases from the workshop kit: the primary evidence of the tasks, roles only. */
  canvases?: TaskCanvas[];
  storyline?: Storyline | null;
  taskFit?: TaskFit[];
  /** quick (only through the connector): the storyline and the top suggestions only, no diagrams and no case. full: the complete analysis. */
  analysisDepth?: 'quick' | 'full';
  /** Set on a workshop personalised from a library scenario; counts the scenario's use. */
  scenario?: { id: string; title: string; version: number };
  /** A library curator reached this workshop to publish its pack; the owner is told through this record. */
  curatorAccess?: { at: string; by: string; scenario_id: string }[];
};

export type EngagementContext = Pick<Workshop, 'engagement' | 'evidence' | 'pilot'>;

/** The original stage is retained even after the user logs a meeting or plans a pilot. */
export const isPreWorkshop = (w: EngagementContext) =>
  w.engagement?.stage === 'pre_workshop' && !w.pilot && !w.evidence.some((e) => e.moment);

/** A file Cowork made for a workshop through the connector (a deck, a plugin, a server package), as the workshop page lists it for download. */
export type WorkshopFile = {
  id: string;
  name: string;
  kind: 'presentation' | 'cowork_plugin' | 'mcp_package' | 'studio_package' | 'report' | 'video' | 'demo_documents' | 'cowork_skill' | 'app_package';
  bytes: number;
  version: number;
  audience?: 'customer' | 'internal';
  validation?: { passed: boolean; customer_safe?: boolean; errors: string[]; warnings: string[] };
  createdAt: string;
};

/** A demonstration document the Studio writes for the demo: synthetic, shaped by the demo's prompts, rendered on the server. */
export type DemoDocumentKind = 'docx' | 'xlsx' | 'csv' | 'md' | 'eml';
/** One block of a Word, Markdown or email demo document: a heading, a paragraph, a bulleted list or a table. */
export type DemoBlock =
  | { kind: 'heading'; text: string; level?: 1 | 2 | 3 }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'table'; columns: string[]; rows: string[][] };
/** One sheet of an Excel workbook or CSV demo document: its name, columns and rows. */
export type DemoSheet = { name: string; columns: string[]; rows: (string | number | null)[][] };
/** One demonstration document of the demo: its file name, kind, title and purpose, and its content as blocks, sheets or an email. */
export type DemoDocument = {
  /** The file name with its extension, as the prompts name it. */
  file: string;
  kind: DemoDocumentKind;
  title: string;
  /** Why the demo needs it, in a sentence (for the presenter). */
  purpose: string;
  /** Word, Markdown and email bodies. */
  blocks?: DemoBlock[];
  /** Excel workbooks and CSV files (one sheet). */
  sheets?: DemoSheet[];
  /** An email's header; addresses are on example.com. */
  mail?: { from: string; to: string; subject: string; date?: string };
  /**
   * When the document stands for a real system's output or a real form (a usage report export, an MDT outcome form): which of the
   * grounding's data it follows, so its columns are the real ones, and where that is documented.
   */
  basis?: { data: string; source?: string; url?: string };
};
/** One step of the live demo: what the presenter types in Cowork, with what, and what it proves. */
export type DemoStep = {
  title: string;
  /** What the presenter types: a sentence or two that starts the skill by one of its triggers (the skill holds the method), with the files. */
  prompt: string;
  /** The prompt as the slide shows it: its request in one short, complete sentence (the full prompt is in the speaker notes). */
  ask?: string;
  /** The demonstration documents it uses, by file name. */
  documents: string[];
  skill?: string;
  tool?: string;
  view?: string;
  /** What the audience sees happen. */
  shows: string;
  /** The moment that proves the value. */
  value: string;
};
/** Where a narration line belongs in the film: its scenes in order, from today's work to the result. */
export const NARRATION_BEATS = ['today', 'pain', 'ask', 'reading', 'working', 'reply', 'output', 'review', 'decide', 'result'] as const;
export type NarrationBeat = (typeof NARRATION_BEATS)[number];
/**
 * How long each stage of making a film took, in seconds: writing its words (the demo's design, or a language version), opening the page,
 * speaking the narration, mixing the sound, capturing the MP4's frames and finishing its encoding.
 */
export type FilmTimings = { design?: number; page?: number; voice?: number; sound?: number; frames?: number; encode?: number };
/** The film as the Studio last made it from the design: where its media are kept, how long it runs and when each scene starts. */
export type FilmMedia = {
  /** Studio visual revision. A new look can reuse an existing recording. */
  visual?: number;
  /** The design version and language the media were made from (stale when the design changes). */
  key: string;
  seconds: number;
  beats: Partial<Record<NarrationBeat, number>>;
  sound: boolean;
  poster: boolean;
  /**
   * The organisation's brand the poster and the MP4 were drawn in (the key of lib/film/brand.ts's FilmBrand; '' for none). Absent on media
   * made before films carried a brand: their MP4 is checked once against the organisation's brand before it goes in a deck.
   */
  brand?: string;
  /** The MP4 for the deck, once rendered. */
  video?: { bytes: number; at: string };
  /** Text the engine found too long for its box, if any. */
  warnings?: string[];
  /**
   * The narration spoken over the music: the neural voice, how many lines it speaks and the pronunciations it was told (PRONUNCIATION in
   * lib/voice/pronounce.ts; none on films voiced before there was one). Films made since 2.7, where the Studio has a voice.
   */
  voice?: { name: string; lines: number; pronounced?: number };
  /**
   * The narration could not be spoken when the media were made (Speech failed or no line could be placed): the film has its music only.
   * Kept so that the film is not made again by itself each time it is needed; a person's "Add the voice" tries again.
   */
  voiceFailed?: { at: string; reason: string };
  /** How long making these media took, stage by stage (films made since the field release). */
  timings?: FilmTimings;
  at: string;
};
/** Who does the work at a stage of the process the film shows: a person, the agent (Cowork with its skills) or a system. */
export type FlowWho = 'person' | 'agent' | 'system';
/** The to-be process as the film draws it: stages and who does each, the stage of each film step, the decision stage, and today's steps. */
export type DemoFlow = {
  stages: { label: string; who: FlowWho; nodes: string[] }[];
  /** For each of the film's steps (in order), the number of its stage (0 = the first). */
  steps: number[];
  /** The stage at which the person decides (the film's hand-off). */
  decide: number;
  /** The as-is diagram's steps that act one shows, one for each of its four steps of today's work. */
  today: string[];
};
/** One issue the expert review found in the demo design: where it is, the problem, the fix, and whether it must or should be fixed. */
export type DemoReviewIssue = { where: string; problem: string; fix: string; severity: 'must' | 'should' };
/** The expert review of the demo design: the model that reviewed it, the issues found, whether the design was fixed, and when. */
export type DemoReview = { model: string; issues: DemoReviewIssue[]; fixed: boolean; at: string };
/** A change a person asked of the film in their own words after the demo was designed (the Demo tab's "Change the film"). */
export type FilmEdit = {
  /** Names the media made after the change (see filmKey), so that they are never mistaken for the media of the film before it. */
  id: string;
  /** What the person asked, as they typed it. */
  instruction: string;
  /** What changed, in a sentence, in the film's language. */
  note: string;
  at: string;
  model?: string;
  /** A change of style (the Demo tab's Style): the style chosen. Its instruction and note are then empty. */
  theme?: FilmTheme;
};
/** The film as it was before a change: what Undo brings back, with the media made for it (still kept under its own key). */
export type FilmSnapshot = {
  film: Record<string, unknown>;
  narration: { beat: NarrationBeat; text: string }[];
  flow?: DemoFlow;
  edits?: FilmEdit[];
  media?: FilmMedia;
  theme?: FilmTheme;
};
/**
 * The demo, designed once from the analysis so that everything agrees: the flow and its prompts, the documents the prompts use (with one
 * optional exception), and a concept film of the same task with its narration, all in one language. The Demo tab
 * plays the film; the deck embeds it as an MP4 and carries the prompts; the documents download as a zip.
 */
export type DemoKit = {
  /** Goes up each time the demo is designed again; the film's media follow it. */
  version: number;
  title: string;
  /** The situation the demo plays out, in two or three sentences. */
  premise: string;
  persona: string;
  /** The short story for this task. Older designs use the facts already in the kit and case. */
  meeting?: { why: string; method: string; result: string; decision: string };
  steps: DemoStep[];
  documents: DemoDocument[];
  /** The issue planted in a document, the step that catches it and what the presenter points out. */
  flaw?: { document: string; what: string; step: number; catch: string };
  /** The film engine's spec (config/scenarios/app/film-engine.js), written for this workshop. */
  film: Record<string, unknown>;
  narration: { beat: NarrationBeat; text: string }[];
  /**
   * The to-be process as the film shows it: four to seven stages in order, each covering steps of the to-be diagram, with the stage each
   * of the film's steps belongs to, the stage where the person decides, and the steps of today's process act one shows. The film draws
   * the stages as a strip and lights the one under way, so that it follows the designed process. Designs since 2.7.
   */
  flow?: DemoFlow;
  /** The expert review of the design against the grounding: what it found and whether the design was fixed. Designs since 2.7. */
  review?: DemoReview;
  /**
   * The changes people asked of the film after the demo was designed, oldest first: the film and its narration carry them. Designing
   * the demo again starts afresh, without them.
   */
  edits?: FilmEdit[];
  /** The film before each of the last changes, newest first, for Undo. */
  undo?: FilmSnapshot[];
  media?: FilmMedia;
  /** How the film feels, as the person chose it (absent: executive). */
  theme?: FilmTheme;
  /** The film made again in other languages, beside the main one (the deck and everything else stay in the main language). */
  variants?: FilmVariant[];
  locale: Locale;
  basis: string;
  createdAt: string;
  model?: string;
  /** How long the design took, in seconds (the model's run with its expert review). */
  designSeconds?: number;
};

/** How the film feels: executive (calm and measured), presales (lively, for a first meeting) or story (dramatic). */
export const FILM_THEMES = ['executive', 'presales', 'story'] as const;
export type FilmTheme = (typeof FILM_THEMES)[number];
/** The demo's film in another language, made beside the main one: its on-screen words and narration, and its media. */
export type FilmVariant = {
  locale: Locale;
  film: Record<string, unknown>;
  narration: { beat: NarrationBeat; text: string }[];
  media?: FilmMedia;
  at: string;
  model?: string;
  /** The demo's title in this language (the player shows it above the film). */
  title?: string;
  /** The key of the main film it was written from (filmKey): when the film changes after it, this version is out of date. */
  from?: string;
  /** How long writing it in the language took, in seconds. */
  designSeconds?: number;
};

/**
 * The scenes of a walkthrough, in the order it plays: the person and their work today, what success looks like, then for each main step
 * of the demo the ask, what Cowork reads, what it does and what you get, then why it matters to this organisation and what to say next.
 */
export const WALKTHROUGH_KINDS = ['person', 'goal', 'ask', 'reads', 'does', 'gets', 'matters', 'next'] as const;
export type WalkthroughKind = (typeof WALKTHROUGH_KINDS)[number];
/** What an item of a scene is, so the screen gives it the right icon: a problem, a measure, a file, a step, an output and so on. */
export const WALKTHROUGH_ITEMS = ['problem', 'measure', 'skill', 'file', 'step', 'answer', 'message', 'document', 'deck', 'workbook', 'page', 'card', 'value', 'people', 'question', 'next'] as const;
export type WalkthroughItemKind = (typeof WALKTHROUGH_ITEMS)[number];
/** One thing a scene shows: its name, a sentence or two about it, a short tag, the file it is, and a note to point out. */
export type WalkthroughItem = {
  title: string;
  text?: string;
  /** A few words beside it: how firm a problem's evidence is, a measure's target, what a file stands for, what a step read. */
  tag?: string;
  /** A demo document's file name, for a file Cowork reads or that the ask attaches. */
  file?: string;
  /** What to point out: the issue planted in a file, or what a step leaves to the person. */
  note?: string;
  kind?: WalkthroughItemKind;
};
/** One scene of the walkthrough: what the screen shows and what the user says over it. */
export type WalkthroughScene = {
  kind: WalkthroughKind;
  /** The demo step it explains (1 for the first), for the ask, what Cowork reads, what it does and what you get. */
  step?: number;
  title: string;
  /** One or two sentences under the title. */
  lead?: string;
  /** The ask: the prompt exactly as the presenter types it (from the demo's design). */
  prompt?: string;
  items: WalkthroughItem[];
  /** What the user says: one to three sentences. */
  say: string;
};
/**
 * The walkthrough of the demo: at most twelve scenes that explain the real example run (the ask, the files, what Cowork does and why, what it
 * makes) and how it meets the organisation's goal, written by a model from the goal, today's diagnosis, the case, the demo design, the skills
 * and their example runs, or put together from the same without a model. `basis` says what it was made from (lib/walkthrough/basis.ts).
 */
export type Walkthrough = {
  scenes: WalkthroughScene[];
  locale: Locale;
  basis: string;
  createdAt: string;
  /** The model that wrote it; none when the Studio put it together without one (demo mode, or no model). */
  model?: string;
};

/** Speaker notes are written for these slides. */
export const DECK_NOTES = ['cover', 'heard', 'outcome', 'outcomes', 'cost', 'video', 'today', 'agent', 'architecture', 'skills', 'apps', 'demo', 'next'] as const;
export type DeckNote = (typeof DECK_NOTES)[number];
/**
 * The deck's storyline as the model saved it: the titles, what we heard, the outcome, today and with the agent, the skills, the demo
 * steps, the next steps and the speaker notes, all in one language.
 */
export type DeckStory = {
  title: string;
  subtitle: string;
  /** The core problem today: the title of "What we heard". */
  problem: string;
  heard: { headline: string; detail: string; quote?: string; source?: string }[];
  /** Why the headline outcome matters to the business. */
  outcome: string;
  /** The title of the slide that says why to invest and what it costs, e.g. "For the DDQ team, the outcome is every questionnaire on time". */
  investTitle?: string;
  todayTitle: string;
  today: string[];
  agentTitle: string;
  withAgent: string[];
  skills: { name: string; summary: string }[];
  demo: { title: string; say?: string; shows: string; skill?: string; tool?: string; view?: string }[];
  next: { title: string; detail: string }[];
  notes: Partial<Record<DeckNote, string>>;
  /** The language it is written in and what it was written from (see lib/deck/basis.ts). */
  locale: Locale;
  basis: string;
  createdAt: string;
  model?: string;
};

/** The person's own settings: the models for analysis, authoring and review, how hard they reason, the language, and when they chose. */
export type Settings = {
  analysisModel?: string;
  authorModel?: string;
  /** undefined = the default reviewer; null = no review. */
  reviewerModel?: string | null;
  /** balanced: deep analysis and review, fast authoring. max: maximum reasoning everywhere (slower). */
  effort?: 'balanced' | 'max' | 'xhigh' | 'high' | 'medium';
  /** The interface and everything the models write from now on. */
  language?: Locale;
  /** When the person last chose their models or reasoning (Settings, or the setup card in Cowork), even when they kept the defaults. */
  modelsChosenAt?: string;
  /** When the setup card was first shown to them in Cowork, so that it is suggested once only. */
  setupCardAt?: string;
  /** The newest release (lib/whats-new.ts) the person has seen in What's new. */
  whatsNewSeen?: string;
};

/**
 * The reasoning effort for a kind of run: high for quick runs; with balanced, xhigh for analysis, high for authoring and max for review;
 * otherwise the effort the person chose.
 */
export function effortFor(settings: Settings, role: 'analysis' | 'author' | 'review' | 'quick'): string {
  const e = settings.effort ?? 'balanced';
  if (role === 'quick') return 'high';
  if (e === 'max') return 'max';
  if (e === 'balanced') return role === 'author' ? 'high' : role === 'review' ? 'max' : 'xhigh';
  return e;
}

/** One file of a skill package: its path in the package and its body (text, or a base64 data URL for a binary asset). */
export type SkillFile = { path: string; body: string };
