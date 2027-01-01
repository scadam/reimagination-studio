import type { Case, ComplexityLevel, Constraint, Customer, Diagnosis, Process, ProblemKind, Redesign, Tree, Workshop } from '../model';
import { compute, figurePaths, getFigure, normaliseCase } from '../case';
import { FIRM } from '../diagnosis';
import { LIBRARY_PARTITION } from '../identity/library';
import { isReferenceEvidence } from '../scenarios/views';
import { shared } from '../shared';
import { getJson, store } from '../store';

/**
 * What the Usage view knows about each workshop in the studio: its stage, what was built for it and the headline of its case.
 * Read from every person's workspace and boiled down to a few numbers; evidence, prompts and generated text are never kept, except
 * each skill's title and the first lines of its summary, by which the scenario library's harvest compares it with the library
 * (lib/scenario-library/harvest.ts). The digests are held in memory only.
 */
export type Facts = {
  id: string;
  /** The person's storage partition. */
  owner: string;
  customerId: string;
  customer: string;
  process: string;
  name: string;
  sample: boolean;
  createdAt: string;
  /** The organisation and the process, as the person created them. */
  customerCreatedAt: string;
  updatedAt: string;
  analysedAt?: string;
  /** Evidence files the studio could read. */
  files: number;
  /** Of those, reference scenarios from the library (lib/scenarios/views.ts referenceFileName): not the organisation's own evidence. */
  reference?: number;
  /** The library scenario the workshop was personalised from, by its ID: work that started from the library, not from the organisation. */
  scenario?: string;
  notes: boolean;
  /** A person changed the case, answered a question or described a skill, as opposed to the analysis alone. */
  refined: boolean;
  /**
   * The skills made for it: name, title, where it runs, version, last change and errors at its last check, the first lines of its
   * summary, whether it came back from Cowork as the team built it with the team, the language it was written in, and whether a
   * person described it on the Skills tab (their own plan, as opposed to one the analysis proposed).
   */
  skills: {
    name: string; title: string; target: Workshop['skills'][number]['target']; version: number; updatedAt: string; errors: number | null;
    summary?: string; imported?: boolean; locale?: string; described?: boolean;
  }[];
  servers: { system: string; kind: 'demo' | 'connected'; tools: number; views: number }[];
  plugin: boolean;
  deck: boolean;
  /** The skills the analysis planned, and how many of them use WorkIQ and tools of their own. */
  planned: { total: number; workiq: number; mcp: number };
  industry?: string;
  currency?: string;
  /** Money a year after the risk adjustment, a year's cost at the high end, and the return and payback there. */
  benefit?: number;
  cost?: number;
  roi?: number;
  payback?: number | null;
  hero?: string;
  complexity?: ComplexityLevel;
  constraint?: Constraint;
  goals: { revenue: boolean; cost: boolean; risk: boolean };
  /** The share of the case figures that come from evidence, research or the organisation. */
  grounded?: number;
  /** The case's outcomes by kind, how many are sized from their mechanism (share × effect) and say why the KPI moves, and whether it prices an app. */
  outcomes?: OutcomeCounts;
  app?: boolean;
  /** The diagnosis of today's process in counts: problems by kind and by what the redesign does, how firm the evidence is. Never its words. */
  diagnosis?: DiagnosisCounts;
  /**
   * The CRM pipeline of the latest proposal the user approved (lib/pipeline): its records (the opportunity and its milestones), how many
   * the user's CRM tool wrote, and the opportunity's consumption in its first 12 months in USD, proposed and written.
   */
  pipeline?: PipelineCounts;
  pilotAgreed?: string;
  pilotMeasured?: boolean;
};

/** A workshop's CRM pipeline in counts: records approved, records written, and first-year consumption in USD approved and written. */
export type PipelineCounts = { records: number; written: number; revenue: number; writtenRevenue: number };

/** The pipeline counts of a workshop's latest approved proposal, or undefined when none was approved. */
export function pipelineCounts(journal: Workshop['pipeline']): PipelineCounts | undefined {
  const latest = journal?.proposals?.at(-1);
  if (!latest || !Array.isArray(latest.operations) || !latest.operations.length) return undefined;
  const ops = latest.operations;
  const opportunity = ops.find((o) => o.kind === 'opportunity');
  const revenue = Math.max(0, Number(opportunity?.line?.revenue) || 0);
  return {
    records: ops.length,
    written: ops.filter((o) => o.state === 'committed').length,
    revenue: Math.round(revenue),
    writtenRevenue: opportunity?.state === 'committed' ? Math.round(revenue) : 0,
  };
}

/** A case's outcomes by kind (cash, value, KPI only), how many are sized from their mechanism and how many say why the KPI moves. */
export type OutcomeCounts = { cash: number; value: number; kpi: number; sized: number; explained: number };
/** A diagnosis in counts, never its words: problems by kind and by redesign, how firm they are, and the controls and human judgements. */
export type DiagnosisCounts = {
  problems: number;
  kinds: Partial<Record<ProblemKind, number>>;
  redesign: Partial<Record<Redesign, number>>;
  /** Problems resting on what was observed, said by the team or worked out from figures. */
  firm: number;
  /** Problems with a question still to settle with the organisation. */
  open: number;
  controls: number;
  human: number;
};

/** The diagnosis as counts, or undefined when there is none: what the usage view may keep of it. */
export function diagnosisCounts(d: Diagnosis | undefined): DiagnosisCounts | undefined {
  const problems = Array.isArray(d?.problems) ? d.problems : [];
  if (!d || !problems.length) return undefined;
  const kinds: DiagnosisCounts['kinds'] = {}, redesign: DiagnosisCounts['redesign'] = {};
  for (const p of problems) {
    if (p.kind) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
    if (p.redesign) redesign[p.redesign] = (redesign[p.redesign] ?? 0) + 1;
  }
  return {
    problems: problems.length, kinds, redesign,
    firm: problems.filter((p) => FIRM.includes(p.evidence?.class)).length,
    open: problems.filter((p) => p.question?.trim()).length,
    controls: Array.isArray(d.controls) ? d.controls.length : 0,
    human: Array.isArray(d.human) ? d.human.length : 0,
  };
}

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** The numbers of a case that the report needs; a case that cannot be read is left out rather than failing the report. */
export function caseFacts(raw: unknown): Pick<Facts, 'industry' | 'currency' | 'benefit' | 'cost' | 'roi' | 'payback' | 'hero' | 'complexity' | 'constraint' | 'goals' | 'grounded' | 'outcomes' | 'app'> & { inputs: number; mine: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  let c: Case;
  try { c = normaliseCase(raw); } catch { return null; }
  const r = compute(c);
  let grounded = 0, counted = 0, inputs = 0;
  for (const path of figurePaths(c)) {
    const f = getFigure(c, path);
    if (!f || !finite(f.value)) continue;
    counted++;
    if (f.basis !== 'assumption') grounded++;
    if (f.basis === 'input') inputs++;
  }
  const goals = { revenue: false, cost: false, risk: false };
  c.outcomes.forEach((o, i) => { if (o.goal && o.kind !== 'kpi' && (r.outcomes[i]?.money ?? 0) > 0) goals[o.goal] = true; });
  const net = r.ret;
  return {
    industry: c.team.industry || undefined,
    currency: c.currency || undefined,
    benefit: r.money > 0 ? r.money : undefined,
    cost: net ? net.cost.high : r.year ? r.year.high : undefined,
    roi: net && finite(net.roi.low) ? net.roi.low : undefined,
    payback: net ? net.payback.atHighCost : undefined,
    hero: (r.headline?.name ?? '').slice(0, 120) || undefined,
    complexity: c.complexity?.level,
    constraint: c.team.constraint,
    goals,
    grounded: counted ? grounded / counted : undefined,
    outcomes: {
      cash: c.outcomes.filter((o) => o.kind === 'cash').length, value: c.outcomes.filter((o) => o.kind === 'value').length,
      kpi: c.outcomes.filter((o) => o.kind === 'kpi').length,
      sized: c.outcomes.filter((o) => finite(o.share?.value) && finite(o.effect?.value)).length,
      explained: c.outcomes.filter((o) => Boolean(o.why?.trim())).length,
    },
    app: Boolean(c.cost.app),
    inputs,
    mine: c.outcomes.filter((o) => o.mine).length,
  };
}

/** How much of a skill's summary the digest keeps: enough to say what the skill does. */
const SUMMARY_CHARS = 300;
/** A text at most `n` characters long, cut at the end of a word and marked with an ellipsis when it was longer. */
const clip = (text: string, n: number) => (text.length <= n ? text : `${text.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[\s,;:]+$/, '')}…`);

/** One workshop's digest from a person's workspace: its organisation and process, how far it got, what was built, and its case in numbers. */
export function factsOf(owner: string, w: Workshop, customer: Customer | undefined, process: Process | undefined): Facts {
  const k = caseFacts(w.case);
  const answered = (w.questions ?? []).filter((q) => q.answer).length;
  const described = (w.suggestions ?? []).filter((s) => s.origin === 'person').length;
  const steps = (w.suggestions ?? []).map((s) => s.steps ?? []);
  const personMade = new Set((w.suggestions ?? []).filter((s) => s.origin === 'person').map((s) => s.id));
  const readable = (w.evidence ?? []).filter((e) => e.status !== 'unreadable');
  const reference = readable.filter((e) => isReferenceEvidence(e.name ?? '')).length;
  const pipeline = pipelineCounts(w.pipeline);
  return {
    id: w.id,
    owner,
    customerId: customer?.id ?? w.customerId,
    customer: customer?.name ?? w.context?.customer ?? '',
    process: process?.name ?? w.context?.process ?? '',
    name: w.name,
    sample: Boolean(w.sample || customer?.sample),
    createdAt: w.createdAt,
    customerCreatedAt: customer?.createdAt ?? w.createdAt,
    updatedAt: w.updatedAt,
    ...(w.analysedAt ? { analysedAt: w.analysedAt } : {}),
    files: readable.length,
    ...(reference ? { reference } : {}),
    ...(w.scenario?.id ? { scenario: w.scenario.id } : {}),
    notes: (w.notes ?? '').trim().length >= 40,
    refined: answered + described + (k?.inputs ?? 0) + (k?.mine ?? 0) > 0,
    skills: (w.skills ?? []).slice(0, 40).map((s) => ({
      name: s.name, title: s.title, target: s.target, version: s.version, updatedAt: s.updatedAt, errors: s.check ? s.check.errors : null,
      ...(s.summary?.trim() ? { summary: clip(s.summary.trim(), SUMMARY_CHARS) } : {}), ...(s.imported ? { imported: true } : {}), ...(s.locale ? { locale: s.locale } : {}),
      ...(s.suggestionId && personMade.has(s.suggestionId) ? { described: true } : {}),
    })),
    servers: (w.servers ?? []).slice(0, 20).map((s) => ({ system: (s.system ?? s.name ?? '').slice(0, 60), kind: s.kind, tools: s.tools?.length ?? s.toolNames?.length ?? 0, views: s.views?.length ?? 0 })),
    plugin: Boolean(w.plugin),
    deck: Boolean(w.deck),
    planned: { total: steps.length, workiq: steps.filter((s) => s.some((x) => x.uses === 'workiq')).length, mcp: steps.filter((s) => s.some((x) => x.uses === 'mcp')).length },
    goals: k?.goals ?? { revenue: false, cost: false, risk: false },
    ...(k ? {
      industry: k.industry, currency: k.currency, benefit: k.benefit, cost: k.cost, roi: k.roi, payback: k.payback, hero: k.hero,
      complexity: k.complexity, constraint: k.constraint, grounded: k.grounded, outcomes: k.outcomes, app: k.app,
    } : {}),
    ...(diagnosisCounts(w.diagnosis) ? { diagnosis: diagnosisCounts(w.diagnosis) } : {}),
    ...(pipeline ? { pipeline } : {}),
    ...(w.pilot?.agreed_at && w.pilot.budget_owner_role && w.pilot.start ? { pilotAgreed: w.pilot.agreed_at } : {}),
    ...(w.pilot?.kpis.some((kpi) => kpi.actual?.trim()) ? { pilotMeasured: true } : {}),
  };
}

/** Run `work` over `items`, a few at a time. */
export async function pool<T>(items: readonly T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}

const cache = shared('insights-facts', () => new Map<string, { updatedAt: string; facts: Facts }>());

/** Every workshop's digest, with how many workspaces there are, how many workshops were read afresh and how many reads failed. */
export type Portfolio = { facts: Facts[]; partitions: number; read: number; failed: number };

/**
 * Every workshop in every workspace. A workshop is read again only when its record in the person's tree says it changed, so
 * opening the view a second time costs a listing and one small blob for each person. A record that cannot be read just now
 * keeps what was read of it before, and is counted in `failed` so the page can say the numbers may be low.
 */
export async function readPortfolio(): Promise<Portfolio> {
  const partitions = (await store().children('u/')).filter((partition) => partition !== LIBRARY_PARTITION);
  const facts: Facts[] = [];
  const live = new Set<string>();
  let read = 0, failed = 0;
  await pool(partitions, 6, async (partition) => {
    let tree: Tree | null;
    try { tree = await getJson<Tree>(`u/${partition}/tree.json`); }
    catch (error) {
      failed++;
      console.warn(`[insights] a workspace could not be read:`, (error as Error).message);
      for (const [key, hit] of cache) if (key.startsWith(`${partition}/`)) { live.add(key); facts.push(hit.facts); }
      return;
    }
    if (!tree) return;
    const customers = new Map((tree.customers ?? []).map((c) => [c.id, c]));
    const processes = new Map((tree.processes ?? []).map((p) => [p.id, p]));
    await pool(tree.workshops ?? [], 6, async (ref) => {
      const key = `${partition}/${ref.id}`;
      live.add(key);
      const hit = cache.get(key);
      if (hit && hit.updatedAt === ref.updatedAt) { facts.push(hit.facts); return; }
      let w: Workshop | null;
      try { w = await getJson<Workshop>(`u/${partition}/w/${ref.id}/workshop.json`); }
      catch (error) {
        failed++;
        console.warn(`[insights] a workshop could not be read:`, (error as Error).message);
        if (hit) facts.push(hit.facts);
        return;
      }
      if (!w) return;
      read++;
      const process = processes.get(ref.processId);
      const f = factsOf(partition, w, process ? customers.get(process.customerId) : undefined, process);
      cache.set(key, { updatedAt: ref.updatedAt, facts: f });
      facts.push(f);
    });
  });
  for (const key of cache.keys()) if (!live.has(key)) cache.delete(key);
  return { facts, partitions: partitions.length, read, failed };
}
