import type { ComplexityLevel, ProblemKind, Redesign } from '../model';

/**
 * What the Usage view reports. These types are shared with the browser, so this file imports nothing but types.
 * Nothing here carries evidence, prompts or generated text: names, stages, counts and the headline figures of a case.
 */

/** How far a workshop has been taken, in order. A workshop can reach a later one without an earlier one. */
export const STAGES = ['started', 'evidence', 'analysed', 'refined', 'built', 'shared'] as const;
export type Stage = (typeof STAGES)[number];

/** Whose work it is. Only `real` is counted as real work; `review` is an organisation nobody has decided on yet. */
export type Kind = 'real' | 'demo' | 'sample' | 'review';
/** What the verdict rests on: the owner's decision, the built-in sample, a sign in the name, or a model's check. */
export type VerdictBy = 'manual' | 'sample' | 'name' | 'model' | 'none';
/** How sure a model was of its verdict on an organisation: high, medium, or low (a guess, which leaves the organisation for an owner to review). */
export type Confidence = 'high' | 'medium' | 'low';
/** Whose work an organisation is taken to be and what that rests on, with the reason and the model's confidence where there are any. */
export type Verdict = { kind: Kind; by: VerdictBy; reason?: string; confidence?: Confidence };

/** The sectors the Usage view sorts organisations into; Other where none fits. */
export const SECTORS = [
  'Financial services', 'Insurance', 'Retail & consumer', 'Healthcare & life sciences', 'Public sector & defence', 'Manufacturing & industrial',
  'Energy & utilities', 'Telecoms & media', 'Technology & software', 'Professional services', 'Transport & logistics', 'Education & research', 'Other',
] as const;
/** An organisation's sector, as a model or the words of the industry its case names give it. */
export type Sector = (typeof SECTORS)[number];

/** What kind of work the process is, so that the report can say where the studio is used rather than list every process. */
export const THEMES = [
  'Bids, tenders & proposals', 'Contracts & legal', 'Finance, accounting & reporting', 'Procurement & supply chain', 'Sales & account management',
  'Customer service & operations', 'Risk, compliance & audit', 'HR & people', 'IT & engineering', 'Marketing & communications',
  'Executive, board & governance', 'Research & analysis', 'Other',
] as const;
/** A process's kind of work, as a model or the words of the process's name give it. */
export type Theme = (typeof THEMES)[number];

/** A count in this period and in the one before it. */
export type Pair = { now: number; prev: number };
/** Work for real organisations, for demo and sample ones, and for work not yet decided on or no longer in the studio. */
export type Split = { real: number; demo: number; open: number };
/** A split count in this period and in the one before it. */
export type SplitPair = { now: Split; prev: Split };

/**
 * What the report counts as activity: analyses, case adjustments, uploads, skills forged, demo servers built, decks, hand-offs, calls to
 * demo servers, demonstrations (calls less than 45 minutes apart) and failed runs.
 */
export type ActivityId = 'analyses' | 'adjustments' | 'uploads' | 'skills' | 'servers' | 'decks' | 'handoffs' | 'calls' | 'sessions' | 'failures';

/** One workshop as the Usage view lists it: whose it is, its organisation and whose work that is, how far it got, what was built, its case. */
export type WorkshopRow = {
  id: string;
  owner: string;
  ownerName: string;
  customer: string;
  customerKey: string;
  process: string;
  name: string;
  kind: Kind;
  stage: Stage;
  reached: Stage[];
  createdAt: string;
  lastActive: string;
  analysedAt?: string;
  files: number;
  skills: number;
  servers: number;
  tools: number;
  /** The case, when there is one: money a year after the risk adjustment, the year's cost at the high end, and the return there. */
  currency?: string;
  benefit?: number;
  cost?: number;
  roi?: number;
  payback?: number | null;
  hero?: string;
  complexity?: ComplexityLevel;
  theme?: string;
  sector?: string;
};

/** One organisation as the Usage view lists it, however many ways it was typed: whose work it is and why, its people, workshops and value. */
export type CustomerRow = {
  /** Groups the spellings of one organisation. */
  key: string;
  /** The key a decision is made on, for every way the organisation was typed: the names as typed, normalised. */
  nameKeys: string[];
  name: string;
  aliases: string[];
  kind: Kind;
  by: VerdictBy;
  reason?: string;
  confidence?: Confidence;
  sector?: string;
  people: string[];
  workshops: number;
  processes: number;
  stage: Stage;
  /** Every stage any of its workshops has reached. */
  reached: Stage[];
  lastActive: string;
  skills: number;
  servers: number;
  benefit: { currency: string; value: number }[];
  /** A model has been asked about it. */
  asked: boolean;
};

/** One person as the Usage view lists them: when they were active, what they did by category, their failed runs and their real work. */
export type PersonRow = {
  name: string;
  email: string;
  first: string;
  last: string;
  activeDays: number;
  counts: Record<string, number>;
  failures: number;
  /** Real organisations, the workshops in the studio, and the furthest a real workshop has been taken. */
  real: number;
  /** Real organisations worked on in the period. */
  touched: number;
  workshops: number;
  stage: Stage | null;
  forgeMedianMs: number | null;
};

/** The headline numbers for one length of period, so that 7, 30 and 90 days can be read side by side. */
export type WindowStats = { days: number; builders: number; customers: number; workshops: number; analyses: number; skills: number; servers: number; handoffs: number };

/** The things the report can point out about a period; the page words each one in the person's language. */
export type InsightId =
  | 'customers' | 'deepest' | 'value' | 'handoffs' | 'demoShare' | 'momentum' | 'review' | 'stalled' | 'theme' | 'sector' | 'system'
  | 'demos' | 'newcomers' | 'reliability' | 'grounded';
/** One thing worth saying about the period: which, whether good news, one to watch or for information, and the values its words need. */
export type Insight = { id: InsightId; tone: 'good' | 'watch' | 'info'; vars: Record<string, string | number> };

/** One day of the period: people's actions on real, demo and undecided work, and every action by category. */
export type DayRow = { day: string; real: number; demo: number; open: number; cats: Record<string, number> };
/** One kind of run in the period (analyse, forge…): how many, how many worked, and the median and 90th percentile times in milliseconds. */
export type RunRow = { kind: string; runs: number; ok: number; medianMs: number | null; p90Ms: number | null };
/** How many times an action was recorded in the period, and the category it is counted under. */
export type ActionRow = { action: string; count: number; category: string };
/** One of the latest actions: when, who, what, whether it worked and how long it took, and the organisation and whose work it is. */
export type RecentRow = { t: string; who: string; email: string; action: string; detail?: string; ok?: boolean; ms?: number; customer?: string; kind?: Kind };

/** What one currency's cases claim: money a year after the risk adjustment, a year's cost at the high end, how many, the median return. */
export type CurrencyValue = { currency: string; benefit: number; cost: number; cases: number; roiMedian: number | null };

/**
 * How ready a kind of work is to be packaged for reuse: built for two or more real organisations (package), seen with two or more but
 * not yet built twice (emerging), or seen with one organisation so far (single).
 */
export type Readiness = 'package' | 'emerging' | 'single';

/** One kind of work across real organisations: how often it recurs, how far it got, what it is worth, what is wrong today and what is built. */
export type PatternRow = {
  /** A kind of work (THEMES), or '' for processes not sorted yet. */
  theme: string;
  customers: number;
  sectors: string[];
  people: number;
  workshops: number;
  analysed: number;
  built: number;
  shared: number;
  /** The typical year's value, in the currency most of its cases use: the median of the cases with money, the highest case and their sum. */
  currency?: string;
  median?: number;
  best?: number;
  total?: number;
  cases: number;
  roi?: number;
  problems: { kind: ProblemKind; workshops: number }[];
  redesign: { move: Redesign; count: number }[];
  systems: { name: string; workshops: number }[];
  skills: number;
  readiness: Readiness;
  lastActive: string;
  items: { id: string; customer: string; process: string; stage: Stage; currency?: string; benefit?: number }[];
};

/** Real work so far, by kind of work, with what its cases claim and what its diagnoses found. Counts and categories only. */
export type Patterns = {
  scope: { workshops: number; analysed: number; customers: number; people: number; kinds: number; recurring: number; ready: number };
  kinds: PatternRow[];
  value: {
    cases: number;
    withMoney: number;
    outcomes: { cash: number; value: number; kpi: number };
    /** Outcomes whose movement is worked out from the mechanism (share of the shortfall × effect of the redesign), and those that say why the KPI moves. */
    sized: number;
    explained: number;
    /** Cases that price an app on Copilot Managed Runtime. */
    apps: number;
    currencies: { currency: string; cases: number; median: number; low: number; high: number; roi: number | null; payback: number | null }[];
  };
  diagnosis: {
    workshops: number;
    problems: number;
    kinds: { kind: ProblemKind; workshops: number; problems: number }[];
    redesign: { move: Redesign; count: number }[];
    /** Problems on firm evidence (observed, said by the team, or worked out from figures), and those with a question still open. */
    firm: number;
    open: number;
    /** Workshops whose redesign says how the improvement is proven and kept, and the judgements kept with people. */
    controls: number;
    human: number;
  };
};

/** A pattern Copilot found across the workshops, with the Studio's own numbers for the workshops it grouped. */
export type CommentaryPattern = {
  name: string;
  why: string;
  reuse: string;
  readiness: 'package' | 'emerging' | 'watch';
  workshops: number;
  customers: number;
  sectors: string[];
  built: number;
  shared: number;
  currency?: string;
  median?: number;
  best?: number;
  total?: number;
  cases?: number;
  /** The workshops it groups, as they are now (real ones only). */
  workshopIds: string[];
};

/** One step of the Impact page's trend, a day or a week: its first and last day, the people active, those who used the Studio through Cowork, and the real organisations someone worked on. */
export type TrendStep = { from: string; to: string; active: number; cowork: number; customers: number };

/** One colleague's part in the scenarios, in all: their workspace (storage partition), name and email, their real organisations and the Cowork skills made for them. */
export type Contributor = { owner: string; name: string; email: string; customers: number; skills: number };

/**
 * The Impact page's three questions; only real organisations' work counts. What the Studio brings Microsoft: the people using it and those
 * using it through Cowork, the CRM pipeline (in all) and the trend. What colleagues add to the scenarios, in all: the Cowork skills made for real organisations,
 * the workshops started from the library and each colleague's part. What organisations discover and see in the real workshops worked on in the
 * period: the analyses and the problems they found, the demonstrations, the products shown and how far each real organisation got.
 */
export type Impact = {
  /**
   * The field's own use: people who did something in the Studio or through its Cowork plugin, in this period and the one before, and those
   * who did it for a real organisation in this period. Never a visit, a demo server answering, Cowork's polling or the service owners' own work.
   */
  people: { active: Pair; building: number };
  /** People who used the Studio through its Cowork plugin (a connector call that is the field's own use), in this period and the one before. */
  cowork: Pair;
  /**
   * The latest pipeline proposal a person approved for each real workshop, in all: the workshops with one, the records approved and
   * written to the CRM, and the opportunity's first 12 months of consumption in USD, approved and written.
   */
  pipeline: { workshops: number; records: number; written: number; revenue: number; writtenRevenue: number };
  /** By day for a period of two weeks or less, else by week, ending today. */
  trend: { step: 'day' | 'week'; steps: TrendStep[] };
  /** Cowork skills made for real organisations, and the people who made them. */
  skills: { total: number; people: number };
  /** Real workshops personalised from a library scenario or given a library reference scenario as evidence, of all real workshops. */
  library: { started: number; workshops: number };
  /** Everyone with a real organisation, most Cowork skills first. */
  contributors: Contributor[];
  /** Of the real workshops worked on in the period: those analysed, those with the organisation's own evidence, their problems and the firm ones. */
  discovery: { analysed: number; own: number; problems: number; firm: number };
  /** Demonstrations with real organisations in the period, and the films and decks handed over for them. */
  demos: { sessions: number; films: number; decks: number };
  /** Of the real organisations worked on in the period, those shown each product. */
  products: { cowork: number; studio: number; autopilot: number; code: number };
  /** Distinct real workshops with a demo a person confirmed in the period, and their subsequent pilot evidence. */
  proof: { rehearsed: number; shown: number; agreed: number; measured: number };
  /** The real organisations worked on in the period, and how many reached each stage in at least one of those workshops. */
  journey: { base: number; stages: { stage: Stage; count: number }[] };
};

/** Copilot's commentary for scaling, as a service owner last wrote it before the Patterns tab was retired; one that is stored is still read. */
export type Commentary = {
  at: string;
  by: string;
  model: string;
  /** Real analysed workshops it read. */
  read: number;
  headline: string;
  patterns: CommentaryPattern[];
  findings: string[];
  gaps: string[];
  actions: string[];
};

/**
 * The Usage view for service owners: a period beside the one before it, with the people, organisations, activity, value and what was built,
 * what needs attention, the insights, the Impact page's three questions, the patterns of real work and Copilot's commentary.
 */
export type Report = {
  generatedAt: string;
  days: number;
  since: string;
  prevSince: string;
  people: { active: Pair; building: Pair; newcomers: Pair; total: number; quiet: { people: number; workshops: number } };
  /** `real` organisations ever, `touched` in the period, the new ones, and the rest by kind. */
  customers: { real: number; touched: number; new: Pair; demo: number; sample: number; review: number };
  workshops: { touched: number; new: Pair };
  /** The same few numbers for the last 7, 30 and 90 days, whatever period the page is showing. */
  windows: WindowStats[];
  activity: Record<ActivityId, SplitPair>;
  /** Real workshops worked on in the period, and how many of them reached each stage. */
  funnel: { base: number; stages: { stage: Stage; count: number }[] };
  value: {
    cases: number;
    withMoney: number;
    currencies: CurrencyValue[];
    complexity: Record<ComplexityLevel, number>;
    constraint: { capacity: number; budget: number; none: number };
    goals: { revenue: number; cost: number; risk: number };
    /** The share of the case figures that come from evidence, research or the organisation, rather than assumption. */
    grounded: number | null;
  };
  build: {
    sectors: { name: string; customers: number }[];
    themes: { name: string; processes: number }[];
    unsorted: { customers: number; processes: number };
    skills: { total: number; perWorkshop: number | null; cowork: number; studio: number; clean: number | null; planned: number; workiq: number; mcp: number; recent: { name: string; title: string; customer: string; at: string }[] };
    tools: { servers: number; tools: number; views: number; connected: number; systems: { name: string; count: number }[]; customersDemoed: number };
  };
  attention: {
    review: { total: number; pending: number; items: CustomerRow[] };
    stalled: WorkshopRow[];
  };
  spotlight: WorkshopRow[];
  insights: Insight[];
  workshopRows: WorkshopRow[];
  customerRows: CustomerRow[];
  peopleRows: PersonRow[];
  daily: DayRow[];
  runs: RunRow[];
  actions: ActionRow[];
  recent: RecentRow[];
  classifier: { pending: number; unsure: number; lastRunAt?: string };
  /** What the Studio brings Microsoft, what colleagues add to the scenarios, and what organisations discover and see. */
  impact: Impact;
  /** Real work by kind of work, its value cases and its diagnoses: what can be packaged for reuse (the connector's get_patterns). */
  patterns: Patterns;
  /** Copilot's last commentary for scaling, when one is stored, with its patterns' numbers worked out again from the work as it is now. */
  commentary: Commentary | null;
  data: { events: number; workshops: number; partitions: number; /** Reads that failed just now, so the numbers may be low. */ unreadable?: number };
};
