import { storylineFor, taskFit } from '../analysis/storyline';
import { measureText } from '../brief';
import { compute, normaliseCase } from '../case';
import { cashAudit, changeLine, costLines, kpi, lineText, outcomeLine, returnLines, riskTerm } from '../case/explain';
import { hostedId } from '../mcp/hosting';
import { publicOrigin } from '../env';
import { tFor } from '../i18n/catalogs';
import type { Locale } from '../i18n/locales';
import { forgedBySuggestion, routeChanged, serverByNeed } from '../links';
import { demoUrl } from '../mcp/servers';
import { isPreWorkshop, routingNow, SOURCE_AUTHORITIES, type Process, type SkillRef, type SkillSuggestion, type Workshop, type WorkshopBrief } from '../model';
import { designStale, nextStage, stagesDone, todayTime } from '../stages';
import type { AnalysisParts, CaseView, DiagnosisView, GoalResult, GoalView, GroundingView, ProcessSummary, StagesView, WorkshopView } from './adapter';
import { toInfo, type StoredArtifact } from './artifacts';
import type { AccountLinks } from './types';

/** How the Studio's records read through the connector's contract. */
export const webUrl = (path = '/') => `${publicOrigin()}${path}`;
/** A workshop's page in the Studio, opened at one of its tabs when `tab` names it. */
export const workshopUrl = (id: string, tab?: string) => webUrl(`/w/${id}${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`);

/** The account links kept on a process (account number, CRM account and opportunities, engagement ID, segment); empty when it has none. */
export const linksOf = (process?: Pick<Process, 'account'>): AccountLinks => process?.account ?? {};

const whole = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n));

/**
 * The outcome case as a caller checks it: each outcome with how far it moves and why (the share of the problem the redesign
 * reaches and how much of that it removes), the money a year it brings, the costs, the first-year return, and what is still open
 * (KPIs with no money, money missing figures, money resting on an assumption, movements with no mechanism behind them).
 */
export function caseView(w: Workshop, locale: Locale): CaseView | null {
  if (!w.case) return null;
  const t = tFor(locale);
  const c = normaliseCase(w.case, t);
  const r = compute(c);
  const f = { t, locale, currency: c.currency };
  const audit = cashAudit(c);
  const results = new Map(r.outcomes.map((x) => [x.id, x]));
  const names = (ids: { id: string }[]) => ids.map((x) => c.outcomes.find((o) => o.id === x.id)?.name ?? x.id);
  const ret = returnLines(c, r, f);
  return {
    currency: c.currency,
    risk_adjustment_percent: Math.round(r.risk * 100),
    outcomes: c.outcomes.map((o) => {
      const x = results.get(o.id);
      const change = changeLine(o, f);
      const money = x ? outcomeLine(o, x, f, riskTerm(c, r.risk)) : null;
      const source = o.target.source ?? o.baseline.source;
      return {
        outcome_id: o.id, name: o.name, kind: o.kind, unit: o.unit, headline: Boolean(o.headline),
        baseline: o.baseline.value, target: o.target.value, movement: `${kpi(o.baseline.value, o.unit, f)} → ${kpi(o.target.value, o.unit, f)}`,
        target_basis: o.target.basis,
        ...(o.why?.trim() ? { why: o.why.trim() } : {}),
        ...(o.share?.value != null ? { share_percent: o.share.value } : {}), ...(o.effect?.value != null ? { effect_percent: o.effect.value } : {}),
        ...(change ? { sizing: lineText(change) } : {}),
        money_per_year: whole(x?.money),
        ...(money ? { money_working: lineText(money) } : {}),
        ...(source ? { source } : {}),
      };
    }),
    benefit_per_year: whole(r.money),
    cost: {
      first_year: r.year ? { low: whole(r.year.low)!, high: whole(r.year.high)! } : null,
      per_month_when_running: r.month ? { low: whole(r.month.low)!, high: whole(r.month.high)! } : null,
      one_off: whole(r.oneOff) ?? 0,
      working: costLines(c, r, f).map(lineText),
    },
    return: r.ret && ret ? {
      net_first_year: whole(r.ret.net.low), roi_percent: whole(r.ret.roi.low * 100), payback_months: r.ret.payback.atHighCost,
      working: [ret.benefit, ret.net, ret.roi, ret.payback].filter((l): l is NonNullable<typeof l> => Boolean(l)).map(lineText),
    } : null,
    open: {
      no_money: names(audit.kpiOnly.filter((k) => !k.why)), missing_figures: names(audit.unfinished), assumed_figures: names(audit.assumed),
      no_mechanism: names(audit.unsized), freed_time_without_use: audit.noUse,
    },
  };
}

/** The diagnosis behind the redesign: what goes wrong today, how firmly the evidence shows it, and what the redesign does about it. */
export function diagnosisView(w: Workshop): DiagnosisView | null {
  const d = w.diagnosis;
  if (!d) return null;
  return {
    outcome: d.outcome,
    problems: d.problems.map((p) => ({
      problem_id: p.id, kind: p.kind, title: p.title, steps: p.steps, evidence: p.evidence.class, evidence_text: p.evidence.text,
      ...(p.evidence.source ? { source: p.evidence.source } : {}), ...(p.cause ? { cause: p.cause } : {}),
      redesign: p.redesign, change: p.change, outcomes: p.outcomes, ...(p.question ? { question: p.question } : {}),
    })),
    human: d.human,
    controls: d.controls,
    ...(d.practices?.length ? {
      practice_gaps: d.practices.map((g) => ({
        practice: g.practice, today: g.today, why: g.why, change: g.change, source: g.source, ...(g.url ? { url: g.url } : {}), evidence: g.evidence, steps: g.steps,
      })),
    } : {}),
  };
}

/**
 * The grounding the analysis used: how this kind of process works in general (its stages and who does each, its rules, the real documents
 * and data it uses with their fields) and the sources it rests on, most authoritative first, so a caller can say what the demo is grounded in.
 */
export function groundingView(w: Workshop): GroundingView | null {
  const g = w.grounding;
  if (!g) return null;
  const p = g.primer;
  const rank = (a: string) => (SOURCE_AUTHORITIES as readonly string[]).indexOf(a);
  return {
    process: p.process, region: p.region, summary: p.summary,
    stages: p.stages.map((s) => ({ name: s.name, who: s.who })),
    rules: p.rules.map((r) => r.rule).slice(0, 10),
    real_data: p.data.map((d) => ({ name: d.name, kind: d.kind, ...(d.system ? { system: d.system } : {}), fields: d.fields.slice(0, 16) })),
    sources: [...p.sources].sort((a, b) => rank(a.authority) - rank(b.authority)).map((s) => ({
      title: s.title, authority: s.authority, ...(s.publisher ? { publisher: s.publisher } : {}), ...(s.url ? { url: s.url } : {}), ...(s.year ? { year: s.year } : {}),
    })),
    reused: g.reused, approved: g.approved, at: g.at,
  };
}

/** A process as find_customer_processes lists it: its organisation's name, and its workshops, each analysed or new, with its page. */
export const processSummary = (
  process: Process, customerName: string, workshops: { id: string; name: string; analysed?: boolean; stage?: string }[],
): ProcessSummary => ({
  process_id: process.id, customer_name: customerName, process_name: process.name, ...(process.businessUnit ? { business_unit: process.businessUnit } : {}),
  created_at: process.createdAt, web_url: webUrl(), ...(process.account ? { account: process.account } : {}),
  workshops: workshops.map((w) => ({ workshop_id: w.id, title: w.name, status: w.analysed ? 'analysed' : 'new', ...(w.stage ? { stage: w.stage } : {}), web_url: workshopUrl(w.id) })),
});

const EVIDENCE_KINDS: Record<string, string> = { 'application/pdf': 'document', 'text/markdown': 'notes' };
const kindOf = (e: Workshop['evidence'][number]) => e.kind ?? EVIDENCE_KINDS[e.type] ?? 'document';

const labels = (nodes: { label: string; kind: string }[] | undefined, kinds: string[]) => (nodes ?? []).filter((n) => kinds.includes(n.kind)).map((n) => n.label);
/** The steps of today's process (the as-is map), as the tools list them. */
export const asIsSteps = (w: Pick<Workshop, 'asIs'>) => labels(w.asIs?.nodes, ['step', 'decision', 'system', 'file']);

const madeSkill = (k: SkillRef) => ({
  skill_id: k.id, target: k.target ?? 'cowork', imported: Boolean(k.imported),
  ...(k.check ? { package_check: k.check } : {}),
  ...(k.review ? { independent_review: k.review } : {}),
});

function planNext(s: SkillSuggestion, k?: SkillRef): string | undefined {
  if (s.routing === 'cmr') return `Use export_app_package with plan_id ${s.id}. This is an app, not a plugin skill.`;
  if (!k) return;
  if (routeChanged(s, k)) {
    const action = k.imported ? 'Keep the imported work and confirm the intended target before replacing it.'
      : 'Check for a deliberate demo override before rebuilding for the planned route.';
    return `The plan is for ${routingNow(s.routing)}, but the skill is for ${k.target ?? 'cowork'}. ${action}`;
  }
  if (k.check?.errors) return 'Resolve the package errors before using this skill.';
  if (k.target === 'app' || k.target === 'copilot-studio') return 'Use its separate package in Downloads, not the Cowork plugin.';
}

/** Routing is the plan; target belongs to the actual package, which can differ after a demo override or a change of plan. */
export function suggestionsOf(w: Workshop) {
  const forged = forgedBySuggestion(w.suggestions, w.skills);
  const linked = new Set(forged.values());
  const unplanned = w.skills.filter((k) => !linked.has(k)).map((k) => ({ name: k.name, ...madeSkill(k) }));
  const built = serverByNeed(w.toolNeeds, w.servers);
  return {
    skills: w.suggestions.map((s) => {
      const k = forged.get(s.id);
      const next = planNext(s, k);
      return {
        suggestion_id: s.id, name: s.name, purpose: s.job, status: k ? 'forged' : 'suggested', routing: routingNow(s.routing),
        inputs: s.inputs, outputs: s.outputs, ...(s.routine ? { routine: s.routine } : {}),
        ...(s.why ? { why: s.why } : {}), ...(k ? madeSkill(k) : {}), ...(next ? { next_step: next } : {}),
        ...(s.canvas !== undefined ? { canvas_index: s.canvas } : {}),
      };
    }),
    ...(unplanned.length ? { unplanned_skills: unplanned } : {}),
    mcp_servers: w.toolNeeds.map((n) => {
      const server = built.get(n.id);
      const live = server?.kind === 'demo' && server.token;
      return {
        suggestion_id: n.id, name: n.system, purpose: n.why, status: server ? 'built' : 'suggested', tools: n.tools.map((t) => t.name),
        ...(server ? { server_id: live ? hostedId(server.token!) : server.id } : {}),
        ...(live ? { endpoint_url: demoUrl(server.token!), ...(server.expiresAt ? { expires_at: server.expiresAt } : {}) } : {}),
      };
    }),
  };
}

const currentQualification = (w: Workshop) => w.qualification && !w.suggestions?.length && !designStale(w) ? w.qualification : undefined;

/** What is still missing for the workshop to make its case: questions nobody has answered, and canvases without a number or a budget owner. */
export function gapsOf(w: Workshop): string[] {
  const open = (w.questions ?? []).filter((q) => !q.answer?.trim()).map((q) => q.text);
  const canvases = w.canvases ?? [];
  return [
    ...open,
    ...canvases.filter((c) => !c.measure).map((c) => `No number yet for "${c.title}".`),
    ...canvases.filter((c) => !c.budget_owner_role).map((c) => `No budget owner yet for "${c.title}".`),
  ];
}

/**
 * Whether the workshop has what only the full analysis makes, which the deck and the Studio's Today and With agent tabs are made from: the
 * as-is and to-be process maps and the outcome case. A quick analysis makes neither, so when they are missing the answer says so and
 * what to run next; a client that chose quick for speed otherwise goes on to make the deck without them.
 */
export function fullAnalysisParts(w: Workshop, after: 'analysis' | 'deck' = 'analysis'): AnalysisParts & Pick<Workshop, 'qualification'> {
  const processMaps = Boolean(w.asIs?.nodes?.length && w.toBe?.nodes?.length);
  const outcomeCase = Boolean(w.case);
  const qualification = currentQualification(w);
  if (qualification) return { process_maps: processMaps, outcome_case: outcomeCase, qualification, next_step: qualification.next };
  const missing = [processMaps ? '' : 'process maps', outcomeCase ? '' : 'outcome case'].filter(Boolean);
  if (!missing.length) return { process_maps: true, outcome_case: true };
  const has = `no ${missing.join(' and no ')}`;
  const why = !w.analysedAt ? `This workshop has not been analysed, so it has ${has}.`
    : w.analysisDepth === 'quick' ? `This workshop has only a quick analysis, so it has ${has}.`
      : `This workshop has ${has}.`;
  const next = after === 'deck'
    ? 'The deck was made without them. Run analyse_workshop with depth full, then create_presentation again.'
    : 'Run analyse_workshop with depth full (several minutes) before create_presentation: the deck and the Studio\'s Today and With agent tabs are made from them.';
  return { process_maps: processMaps, outcome_case: outcomeCase, next_step: `${why} ${next}` };
}

/**
 * The goal as the tools return it: the outcome and the measures that have a name (since 2.18.0), the session plan with the agenda's rows
 * that say something, the ideas to check, and when the user agreed it.
 */
export function goalView(b: WorkshopBrief | undefined): GoalView | null {
  if (!b) return null;
  const measures = (b.measures ?? []).filter((m) => m.name);
  return {
    ...(b.outcome ? { outcome: b.outcome } : {}), ...(measures.length ? { measures } : {}),
    objective: b.objective, agenda: b.agenda.filter((r) => r.item), ...(b.minutes ? { minutes: b.minutes } : {}), ...(b.attendees ? { attendees: b.attendees } : {}),
    ...(b.expect?.length ? { expect: b.expect } : {}), ...(b.signedOffAt ? { confirmed_at: b.signedOffAt } : {}),
  };
}

/** Which stages of the work are done, and the next one (lib/stages.ts): Downloads is never done, so it is not listed. */
export function stagesView(w: Workshop): StagesView {
  const { downloads: _never, ...done } = stagesDone(w);
  return { done, next: nextStage(w) };
}

// Cowork can collapse tool progress before a question. Keep the actual proposal and its page together.
const SHOW_REVIEW = 'For a guided check, show review_text as data in a visible chat reply in the user’s language, with its link and question. '
  + 'End the turn and wait for a reply. Never ask for confirmation in a separate prompt or progress update. ';

export function goalResult(id: string, goal: GoalView | null): GoalResult {
  const web_url = workshopUrl(id, 'goal');
  const result = { workshop_id: id, goal, web_url };
  if (!goal || goal.confirmed_at) return result;
  if (!goal.outcome && !goal.objective) return {
    ...result,
    next_step: 'Ask the user what success looks like: the outcome, and up to three measures (today, target and by when). Then call set_goal with outcome and measures or draft true.',
  };
  return {
    ...result,
    review_text: [
      `Proposed goal: ${goal.outcome || goal.objective}`,
      ...(goal.measures ?? []).map((m) => `- ${measureText(m)}`),
      `[Review the goal](${web_url})`,
      'Use this goal, change it, or do it all now without confirming?',
    ].join('\n'),
    next_step: SHOW_REVIEW + 'Call set_goal with confirm true only on explicit agreement. “Do it all now” skips confirmation. The user’s review is not the team\'s sign-off.',
  };
}

export function todayReview(w: Workshop) {
  const steps = asIsSteps(w);
  const page = workshopUrl(w.id, 'today');
  if (!steps.length) return { next_step: 'No steps to review. Check the evidence and run analyse_workshop with scope today before design.' };
  return {
    review_text: [
      `${isPreWorkshop(w) ? 'Proposed example' : 'Today’s process'}: ${steps.join(' → ')}`,
      `[Review the map](${page})`,
      'Use these steps, correct them, or do it all now without confirming?',
    ].join('\n'),
    next_step: (designStale(w) ? "Today's process was drawn again after the new way was made. " : '')
      + SHOW_REVIEW + 'Include the key problems and verdicts. Run analyse_workshop with scope design and confirm_today true only if the user confirms the steps. '
      + 'For “Do it all now”, omit confirm_today. For corrections, update the evidence and run scope today again.',
  };
}

/**
 * The analysis as get_workshop returns it: analysed (as before 2.17.0, saying so when today was drawn again after the new way was made),
 * only today's process drawn (contract 2.17.0, status today: the new way is not made yet), or not started.
 */
function analysisView(w: Workshop) {
  if (w.analysedAt) {
    const parts = fullAnalysisParts(w);
    return {
      status: 'analysed', depth: w.analysisDepth ?? 'full', summary: w.summary?.headline,
      as_is_steps: asIsSteps(w), to_be_steps: parts.qualification ? [] : labels(w.toBe?.nodes, ['skill', 'workiq', 'mcp', 'connector', 'user']), gaps: gapsOf(w),
      ...parts, ...(designStale(w) ? todayReview(w) : {}),
    };
  }
  if (todayTime(w)) return { status: 'today', depth: 'full', summary: w.summary?.headline, as_is_steps: asIsSteps(w), gaps: gapsOf(w), ...todayReview(w) };
  return { status: 'not_started' };
}

/**
 * A workshop as get_workshop returns it: its IDs, title, status and page, with its stage, engagement and pilot when set; links, canvases,
 * storyline, evidence, analysis, suggestions, case, diagnosis, grounding and artifacts only when `include` names them (all without it).
 * Since 2.17.0 always the stages, and the goal, the verdicts on the user's ideas and when today was drawn and confirmed when there are any.
 */
export function workshopView(w: Workshop, process: Process | undefined, customerName: string | undefined, include: string[] | undefined, artifacts: StoredArtifact[], locale: Locale = 'en-GB'): WorkshopView & {
  qualification?: Workshop['qualification']; analysis?: NonNullable<WorkshopView['analysis']> & Pick<Workshop, 'qualification'>;
  suggestions?: ReturnType<typeof suggestionsOf>; task_fit?: ReturnType<typeof taskFit>;
  curator_access?: Workshop['curatorAccess']; engagement?: Workshop['engagement']; pilot?: Workshop['pilot'];
} {
  const inc = (k: string) => !include || include.includes(k);
  const analysed = Boolean(w.analysedAt);
  const qualification = currentQualification(w);
  // contract 2.8.0: the account plan and the pilot, when set (the owner's own records; never in a deck to share).
  const { stage: _s, kit_version: _k, objective: _o, buyer: _b, persona: _p, planned_date: _d, ...plan } = w.engagement ?? {};
  const today = todayTime(w);
  return {
    workshop_id: w.id, process_id: w.processId, title: w.name, status: analysed ? 'analysed' : 'new', web_url: workshopUrl(w.id),
    ...(customerName ? { customer_name: customerName } : {}),
    ...(w.engagement?.stage ? { stage: w.engagement.stage } : {}), ...(w.engagement?.kit_version ? { kit_version: w.engagement.kit_version } : {}),
    ...(Object.keys(plan).length ? { engagement: w.engagement } : {}), ...(w.pilot ? { pilot: w.pilot } : {}),
    ...(w.brief ? { goal: goalView(w.brief)! } : {}), ...(w.verdicts?.length ? { verdicts: w.verdicts } : {}),
    ...(today ? { today_at: today } : {}), ...(w.todayConfirmedAt ? { today_confirmed_at: w.todayConfirmedAt } : {}),
    stages: stagesView(w),
    ...(inc('links') ? { links: linksOf(process) } : {}),
    ...(inc('canvases') ? { canvases: w.canvases ?? [] } : {}),
    ...(inc('storyline') ? { storyline: storylineFor(w) } : {}),
    ...(inc('evidence') ? { evidence: w.evidence.map((e) => ({ evidence_id: e.id, file_name: e.name, kind: kindOf(e), bytes: e.size, added_at: e.uploadedAt, ...(e.purpose ? { purpose: e.purpose } : {}), ...(e.moment ? { moment: e.moment } : {}) })) } : {}),
    ...(inc('analysis') ? { analysis: analysisView(w) } : {}),
    ...((inc('analysis') || inc('suggestions')) && qualification ? { qualification } : {}),
    ...(inc('analysis') || inc('canvases') ? { task_fit: taskFit(w) } : {}),
    ...(inc('suggestions') ? { suggestions: suggestionsOf(w) } : {}),
    ...(inc('case') ? { case: caseView(w, locale) } : {}),
    ...(inc('diagnosis') ? { diagnosis: diagnosisView(w) } : {}),
    ...(inc('grounding') ? { grounding: groundingView(w) } : {}),
    ...(inc('artifacts') ? { artifacts: artifacts.map(toInfo) } : {}),
    ...(w.curatorAccess?.length ? { curator_access: w.curatorAccess } : {}),
  };
}
