import type { TestStatus } from '../model';

/**
 * The workshop pack: what the account team records about an engagement (the account plan), and what the Studio derives
 * from the workshop for each moment of it (the discovery kit, the question bank, the agent charters, the pilot plan and the library's
 * next personas). The decks draw from `PackData`; the connector reads and writes the engagement and the pilot.
 */

/** The five questions that set which path comes first, personal (people's own work) or process (a funded persona). */
export type PathAnswers = {
  budget_named?: boolean;
  price_appetite?: boolean;
  research_heavy?: boolean;
  early_adopters?: boolean;
  access_blocker?: boolean;
};
/** The engagement's dates (YYYY-MM-DD): the sponsor call, the three workshops, the start of the pilot and its readout. */
export type PackDates = { sponsor_call?: string; workshop_1?: string; workshop_2?: string; workshop_3?: string; pilot_start?: string; readout?: string };

/**
 * A team's work suggested for the account, by its business processes, as the account
 * plan found it in the account's own material: the team or persona by role, the work, why, where that came from, and the closest Cowork
 * scenario. Each one taken up becomes a workshop of its own.
 */
export type EngagementTarget = { persona: string; work: string; why?: string; source?: string; scenario_id?: string };

/** The account plan: the play and the path, the sponsor and who is in the room (by role), the dates, the cohort and the budget owner. */
export type EngagementPlan = {
  /** How the work could be funded: 1 the budget already approved, 2 the Azure commitment, 3 a new budget for one persona. */
  play?: 1 | 2 | 3;
  /** The Cowork industry scenario the persona was chosen from (config/scenarios), when one was. */
  scenario_id?: string;
  path?: 'personal' | 'process';
  path_answers?: PathAnswers;
  sponsor_role?: string;
  attendees?: string[];
  leads?: { workshop_1?: string; workshop_2?: string; workshop_3?: string };
  dates?: PackDates;
  cohort?: { size?: number; user_type?: string };
  budget_owner_role?: string;
  /** For the account team only: never on a deck for the organisation. macc_headroom and macc_state: what the organisation's Azure commitment could still pay for. */
  account?: { budget_used_pct?: number; macc_headroom?: number; currency?: string; note?: string; macc_state?: string };
  /** The teams' work the account plan suggests (set_engagement since 2.11.0), kept with the account's position: the briefing shows them first. */
  targets?: EngagementTarget[];
};

/** A pilot KPI: its baseline and where that comes from, the target, and once measured, the result. Figures as text, as people say them. */
export type PilotKpi = { name: string; baseline?: string; target?: string; source?: string; owner?: string; how?: string; actual?: string };
/** What the pilot used, as reported at a check-in or the readout: the cohort's active people, runs on the workshop's work and on their own, and credits. */
export type PilotUsage = { active_users?: number; focused_runs?: number; free_runs?: number; credits_used?: number; credits_budget?: number; at: string; note?: string };
/** A dated pilot: who uses it for which work, the KPIs with their baselines, the check-ins and the readout. */
export type PilotPlan = {
  start: string;
  weeks: number;
  readout: string;
  checkins: string[];
  cohort: { size: number; user_type: string };
  budget_owner_role: string;
  scope: string;
  kpis: PilotKpi[];
  usage?: PilotUsage;
  agreed_at?: string;
  updated_at: string;
};

/** A KPI card for "Metrics that matter": where its figures come from says how firm they are. */
export type KpiCard = { name: string; today?: string; goal?: string; basis: 'case' | 'library' | 'to_confirm'; who?: string; why?: string };
/** A step of today's work with the probes for it, phrased for the persona, and what to listen for. */
export type StepProbe = { step: string; role?: string; probes: string[]; listen: string[] };
/** One way Cowork could change the work: its name, the steps Cowork takes, what people do and where it stops for approval. */
export type RedesignOption = { name: string; cowork: string[]; people: string; approval: string };
/** The four tests for a task (suits Cowork, has a number, has a budget owner, designed by few and run by many), each with its status. */
export type FourTests = { suits_cowork: TestStatus; has_number: TestStatus; has_budget_owner: TestStatus; designed_by_few_run_by_many: TestStatus };
/** What Workshop 1 works from: the KPI cards, a draft of today's steps with their probes, the documents, redesign options and the tests. */
export type DiscoveryKit = {
  persona: string;
  work: string;
  decider: string;
  kpis: KpiCard[];
  steps: StepProbe[];
  documents: string[];
  options: RedesignOption[];
  tests: FourTests;
  /** Where the steps come from: the workshop's own map of today's work, the library's draft or how this work is usually done, until the room corrects it. */
  stepsFrom: 'workshop' | 'library' | 'primer' | 'none';
};

/** One of the facilitator's questions: what to listen for and, where it applies, who owns it or which step of today's work it probes. */
export type Question = { text: string; listen?: string; owner?: string; step?: string };
/** One section of Workshop 1's agenda, with its minutes and its questions. */
export type QuestionSection = { id: string; title: string; minutes: number; questions: Question[] };
/** The five sets of questions for the moments of an engagement. */
export type QuestionBank = {
  sponsor: Question[];
  workshop1: QuestionSection[];
  open: Question[];
  settle: Question[];
  pilot: Question[];
};

/** An agent charter: the unit of work of Workshop 2, one for each skill. */
export type Charter = {
  skill: string; title: string; trigger: string; inputs: string[]; actions: string[]; owner: string;
  guardrails: string[]; checkpoints: string[]; escalation: string; metric: string;
};

/** The library around the workshop: the scenario it rests on (when one does) and the next personas for the readout. */
export type LibraryView = {
  scenario?: {
    id: string; work: string; title?: string; persona: string; decider: string; trigger: string; industry: string;
    today: string[]; cowork: string[]; inputs: string[]; kpi: string; from?: string; to?: string; kpis: { name: string; move: string }[]; seen: number; team: number;
  };
  /** How the scenario was found: chosen for the engagement, the workshop's reference-scenario evidence, or the closest match to the work. */
  via?: 'engagement' | 'evidence' | 'match';
  packaged?: { skill: string; title: string; tasks: string[] };
  next: { id: string; work: string; title?: string; persona: string; industry: string }[];
};

/** Everything a workshop-pack deck draws from, made on the server (see lib/pack/index.ts). */
export type PackData = {
  engagement: EngagementPlan & { objective?: string; buyer?: string; persona?: string; planned_date?: string };
  kit: DiscoveryKit;
  bank: QuestionBank;
  charters: Charter[];
  pilot?: PilotPlan;
  /** The pilot shown is a draft from the engagement and the case: no plan has been agreed with plan_pilot yet. */
  pilotDraft?: boolean;
  library: LibraryView;
  /** The latest usage the connector recorded for the workshop (record_outcome usage_reported), for the readout. */
  reported?: { cowork_users?: number; tasks_per_month?: number; returning_users?: number; licensed_copilot_users?: number; date: string };
};
