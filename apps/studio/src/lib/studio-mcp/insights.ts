import { insightText, summaryText } from '@/components/admin/text';
import { storylineFor } from '../analysis/storyline';
import { normaliseCase } from '../case';
import { problemKey, redesignKey } from '../diagnosis';
import { frontMatter } from '../forge/check';
import { tFor } from '../i18n/catalogs';
import type { Locale } from '../i18n/locales';
import type { PatternInput } from '../insights/patterns';
import type { Commentary, CustomerRow, PatternRow, PersonRow, Report, WorkshopRow } from '../insights/types';
import type { Evidence, Workshop } from '../model';
import { fitText } from '../text-fit';
import { caseView, diagnosisView } from './views';

/**
 * contract 2.2.0: what the Studio's service owners read through the connector. The usage report and the patterns are the service
 * owners' page in the contract's words; inspecting a workshop reads one of anyone's workshops for what it holds: the evidence
 * summary, the case, the diagnosis, the skills and the tools. Never the workshop notes or a demo server's address (its token is its
 * key). contract 2.4.0: on request, the text read from each evidence file, and a draft entry for the offline scenario library.
 */
export const INSPECT_PARTS = ['evidence', 'case', 'diagnosis', 'skills', 'tools', 'skill_text', 'evidence_text', 'library_entry'] as const;
/** One part of a workshop inspect_workshops can return. */
export type InspectPart = (typeof INSPECT_PARTS)[number];
/** Without include: everything but the SKILL.md text, the evidence text and the library entry, which are long. */
export const DEFAULT_PARTS: InspectPart[] = ['evidence', 'case', 'diagnosis', 'skills', 'tools'];
/** The most workshops one inspect_workshops call reads; any further IDs are left out. */
export const MAX_INSPECT = 10;
const SKILL_TEXT_CHARS = 12_000;
/** The evidence text of one file, at most; and of one call, shared between its workshops. */
export const EVIDENCE_TEXT_CHARS = 20_000;
export const EVIDENCE_TEXT_BUDGET = 150_000;
/** The text read from one evidence file for inspect_workshops: as much as the call allows, or none where its share is spent. */
export type EvidenceRead = { text: string; truncated: boolean } | 'over_budget';

const whole = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n));
const percent = (share: number | null | undefined) => (share === null || share === undefined || !Number.isFinite(share) ? null : Math.round(share * 100));
const KIND: Record<string, string> = { real: 'real', demo: 'demo', sample: 'sample', review: 'to_decide' };

const workshopRow = (w: WorkshopRow) => ({
  workshop_id: w.id, title: w.name, customer_name: w.customer, process_name: w.process, owner_name: w.ownerName || null, customer_kind: KIND[w.kind] ?? w.kind,
  stage: w.stage, reached: w.reached, created_at: w.createdAt, last_active: w.lastActive, ...(w.analysedAt ? { analysed_at: w.analysedAt } : {}),
  evidence_files: w.files, skills: w.skills, demo_servers: w.servers, tools: w.tools,
  ...(w.currency ? { currency: w.currency, value_per_year: whole(w.benefit), cost_per_year_at_high_end: whole(w.cost), roi_percent: percent(w.roi), payback_months: w.payback ?? null } : {}),
  ...(w.hero ? { hero_kpi: w.hero } : {}), ...(w.complexity ? { complexity: w.complexity } : {}),
  ...(w.theme ? { kind_of_work: w.theme } : {}), ...(w.sector ? { sector: w.sector } : {}),
});

const customerRow = (c: CustomerRow) => ({
  name: c.name, ...(c.aliases.length > 1 ? { also_typed_as: c.aliases.filter((a) => a !== c.name) } : {}), customer_kind: KIND[c.kind] ?? c.kind,
  decided_by: c.by, ...(c.reason ? { reason: c.reason } : {}), ...(c.confidence ? { confidence: c.confidence } : {}), ...(c.sector ? { sector: c.sector } : {}),
  colleagues: c.people, workshops: c.workshops, processes: c.processes, furthest_stage: c.stage, reached: c.reached, last_active: c.lastActive,
  skills: c.skills, demo_servers: c.servers, value_per_year: c.benefit.map((b) => ({ currency: b.currency, value: whole(b.value) })),
});

const personRow = (p: PersonRow) => ({
  name: p.name, email: p.email, first_seen: p.first, last_seen: p.last, active_days: p.activeDays, actions: p.counts, failed_runs: p.failures,
  real_customers: p.real, real_customers_worked_on: p.touched, workshops: p.workshops, furthest_stage: p.stage,
  skill_creation_median_seconds: p.forgeMedianMs === null ? null : Math.round(p.forgeMedianMs / 1000),
});

/** A list of rows, at most `limit`, and how many there are when that is more. */
function list<R, V>(name: string, rows: R[], limit: number, view: (r: R) => V): Record<string, unknown> {
  return { [name]: rows.slice(0, limit).map(view), ...(rows.length > limit ? { [`${name}_total`]: rows.length } : {}) };
}

/** The Impact and usage report for one period, with the lists behind it when asked for. */
export function usageView(r: Report, include: readonly string[], limit: number, locale: Locale): Record<string, unknown> {
  const t = tFor(locale);
  const want = (k: string) => include.includes(k);
  const s = r.build.skills, tools = r.build.tools;
  return {
    period: { days: r.days, since: r.since, previous_period_since: r.prevSince, generated_at: r.generatedAt },
    summary_text: summaryText(t, locale, r),
    insights: r.insights.map((i) => ({ id: i.id, tone: i.tone, text: insightText(t, locale, i) })),
    people: { active: r.people.active, building_for_real_customers: r.people.building, newcomers: r.people.newcomers, total: r.people.total, quiet: r.people.quiet },
    customers: { real: r.customers.real, real_worked_on: r.customers.touched, new_real: r.customers.new, demo: r.customers.demo, sample: r.customers.sample, to_decide: r.customers.review },
    workshops: { real_worked_on: r.workshops.touched, new_real: r.workshops.new },
    windows: r.windows,
    activity: r.activity,
    journey: { real_workshops_worked_on: r.funnel.base, stages: r.funnel.stages },
    value: {
      cases: r.value.cases, with_money: r.value.withMoney,
      by_currency: r.value.currencies.map((c) => ({ currency: c.currency, value_per_year: whole(c.benefit), cost_per_year_at_high_end: whole(c.cost), cases: c.cases, roi_median_percent: percent(c.roiMedian) })),
      complexity: r.value.complexity, constraint: r.value.constraint, goals: r.value.goals, grounded_percent: percent(r.value.grounded),
    },
    build: {
      sectors: r.build.sectors, kinds_of_work: r.build.themes, not_sorted: r.build.unsorted,
      skills: {
        total: s.total, per_analysed_workshop: s.perWorkshop === null ? null : Math.round(s.perWorkshop * 10) / 10, cowork: s.cowork, copilot_studio: s.studio,
        passing_checks_percent: percent(s.clean), planned: s.planned, planned_using_workiq: s.workiq, planned_using_own_tools: s.mcp,
        recent: s.recent.map((x) => ({ name: x.name, title: x.title, customer_name: x.customer, at: x.at })),
      },
      tools: { demo_servers: tools.servers, tools: tools.tools, app_views: tools.views, connected_servers: tools.connected, systems: tools.systems, real_customers_demoed: tools.customersDemoed },
    },
    attention: { customers_to_decide: r.attention.review.total, quiet_workshops: r.attention.stalled.map(workshopRow) },
    furthest_along: r.spotlight.map(workshopRow),
    data: r.data,
    ...(want('customers') ? list('customers', r.customerRows, limit, customerRow) : {}),
    ...(want('workshops') ? list('workshops', r.workshopRows, limit, workshopRow) : {}),
    ...(want('people') ? list('people', r.peopleRows, limit, personRow) : {}),
    ...(want('activity') ? { daily: r.daily, runs: r.runs.map((x) => ({ kind: x.kind, runs: x.runs, succeeded: x.ok, median_seconds: x.medianMs === null ? null : Math.round(x.medianMs / 1000), p90_seconds: x.p90Ms === null ? null : Math.round(x.p90Ms / 1000) })), actions: r.actions } : {}),
  };
}

const value = (v: { currency?: string; median?: number; best?: number; total?: number; cases?: number; roi?: number }) => (v.currency && v.median !== undefined ? {
  currency: v.currency, typical_per_year: whole(v.median), best_per_year: whole(v.best), total_per_year: whole(v.total), cases: v.cases ?? 0,
  ...(v.roi !== undefined ? { roi_median_percent: percent(v.roi) } : {}),
} : null);

/** The Patterns page: real work by kind of work, its value cases, its diagnoses and Copilot's last commentary. */
export function patternsView(r: Report, locale: Locale): Record<string, unknown> {
  const t = tFor(locale);
  const p = r.patterns, v = p.value, d = p.diagnosis;
  const moved = d.redesign.reduce((n, m) => n + m.count, 0);
  const first = d.redesign.filter((m) => m.move === 'remove' || m.move === 'prevent').reduce((n, m) => n + m.count, 0);
  const kind = (k: PatternRow) => ({
    kind_of_work: k.theme || 'Not sorted yet', readiness: k.readiness, customers: k.customers, sectors: k.sectors, colleagues: k.people,
    counts: { workshops: k.workshops, analysed: k.analysed, built: k.built, handed_on: k.shared, skills: k.skills },
    value: value(k),
    problems: k.problems.map((x) => ({ kind: x.kind, label: t(problemKey[x.kind]), workshops: x.workshops })),
    redesign: k.redesign.map((x) => ({ move: x.move, label: t(redesignKey[x.move]), count: x.count })),
    systems: k.systems, last_active: k.lastActive,
    workshops: k.items.map((i) => ({ workshop_id: i.id, customer_name: i.customer, process_name: i.process, stage: i.stage, ...(i.currency ? { currency: i.currency, value_per_year: whole(i.benefit) } : {}) })),
  });
  const commentary = (c: Commentary) => ({
    written_at: c.at, written_by: c.by, model: c.model, workshops_read: c.read, headline: c.headline,
    patterns: c.patterns.map((x) => ({
      name: x.name, readiness: x.readiness, why: x.why, to_package: x.reuse, workshops: x.workshops, customers: x.customers, sectors: x.sectors,
      built: x.built, handed_on: x.shared, value: value(x), workshop_ids: x.workshopIds,
    })),
    findings: c.findings, gaps: c.gaps, next_steps: c.actions,
  });
  return {
    generated_at: r.generatedAt,
    scope: {
      real_workshops: p.scope.workshops, analysed: p.scope.analysed, customers: p.scope.customers, colleagues: p.scope.people, kinds_of_work: p.scope.kinds,
      recurring_across_customers: p.scope.recurring, ready_to_package: p.scope.ready,
    },
    kinds_of_work: p.kinds.map(kind),
    value_cases: {
      cases: v.cases, with_money: v.withMoney, outcomes: v.outcomes, sized_from_mechanism: v.sized, say_why_the_kpi_moves: v.explained, apps_on_copilot_managed_runtime: v.apps,
      by_currency: v.currencies.map((c) => ({
        currency: c.currency, cases: c.cases, typical_per_year: whole(c.median), middle_half: { low: whole(c.low), high: whole(c.high) },
        roi_median_percent: percent(c.roi), payback_median_months: c.payback === null ? null : Math.round(c.payback * 10) / 10,
      })),
    },
    diagnosis: {
      workshops: d.workshops, problems: d.problems,
      kinds: d.kinds.map((x) => ({ kind: x.kind, label: t(problemKey[x.kind]), workshops: x.workshops, problems: x.problems })),
      redesign: d.redesign.map((x) => ({ move: x.move, label: t(redesignKey[x.move]), count: x.count })),
      redesign_before_automation_percent: moved ? Math.round((first / moved) * 100) : null,
      on_firm_evidence: d.firm, open_questions: d.open, workshops_with_controls: d.controls, judgements_kept_with_people: d.human,
    },
    commentary: r.commentary ? commentary(r.commentary) : null,
    note: 'Values are modelled a year after the risk adjustment, never realised, and never added across currencies. Only organisations marked real count.',
  };
}

/** A skill's description from its SKILL.md front matter, and the text itself (whole sentences up to a limit, flagged when shortened) when asked for. */
export type SkillFiles = { description?: string; text?: string; shortened?: boolean };
export function skillFiles(files: { path: string; body: string }[] | undefined, withText: boolean): SkillFiles {
  const md = files?.find((f) => f.path === 'SKILL.md')?.body;
  if (!md) return {};
  const data = frontMatter(md).data;
  const description = typeof data?.description === 'string' ? data.description.replace(/\s+/g, ' ').trim() : undefined;
  const text = withText ? fitText(md, SKILL_TEXT_CHARS, SKILL_TEXT_CHARS) : undefined;
  return { ...(description ? { description } : {}), ...(text !== undefined ? { text, ...(text.length < md.trim().length ? { shortened: true } : {}) } : {}) };
}

/** One workshop as a service owner reads it. `files` gives each forged skill's current files, by skill id; `texts` each evidence file's text, by evidence id. */
export function inspectView(w: Workshop, row: PatternInput | undefined, owner: { name: string; email: string } | undefined, files: Map<string, { path: string; body: string }[]>,
  parts: readonly InspectPart[], locale: Locale, texts: Map<string, EvidenceRead> = new Map()): Record<string, unknown> {
  const want = (k: InspectPart) => parts.includes(k);
  const forged = new Map(w.skills.map((k) => [k.suggestionId ?? '', k]));
  const stepsOf = (s: Workshop['suggestions'][number]) => s.steps.map((x) => ({ text: x.text, uses: x.uses, ...(x.tool ? { tool: x.tool } : {}) }));
  const skills = () => {
    const out: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const s of w.suggestions) {
      const k = forged.get(s.id);
      if (k) seen.add(k.id);
      const f = k ? skillFiles(files.get(k.id), want('skill_text')) : {};
      out.push({
        name: k?.name ?? s.name, title: k?.title ?? s.title, status: k ? 'forged' : 'planned', routing: s.routing,
        what_it_does: s.job, ...(k?.summary ? { summary: k.summary } : {}), ...(f.description ? { description: f.description } : {}),
        when_it_runs: s.triggers, inputs: s.inputs, outputs: s.outputs, steps: stepsOf(s), tools: s.tools, builtins: s.builtins,
        ...(s.conversion ? { measured_by: s.conversion } : {}), ...(s.origin === 'person' ? { described_by_a_person: true } : {}),
        ...(k ? { skill_id: k.id, target: k.target, version: k.version, updated_at: k.updatedAt, ...(k.check ? { check: { errors: k.check.errors, warnings: k.check.warnings } } : {}) } : {}),
        ...(f.text ? { skill_md: f.text, ...(f.shortened ? { skill_md_shortened: true } : {}) } : {}),
      });
    }
    // Skills forged without a suggestion behind them (or whose suggestion was replaced) are listed from what they say themselves.
    for (const k of w.skills.filter((x) => !seen.has(x.id))) {
      const f = skillFiles(files.get(k.id), want('skill_text'));
      out.push({
        name: k.name, title: k.title, status: 'forged', ...(k.summary ? { summary: k.summary } : {}), ...(f.description ? { description: f.description } : {}),
        skill_id: k.id, target: k.target, version: k.version, updated_at: k.updatedAt, ...(k.check ? { check: { errors: k.check.errors, warnings: k.check.warnings } } : {}),
        ...(f.text ? { skill_md: f.text, ...(f.shortened ? { skill_md_shortened: true } : {}) } : {}),
      });
    }
    return out;
  };
  const tools = () => {
    const builtFor = new Map(w.servers.filter((s) => s.needId).map((s) => [s.needId!, s]));
    return {
      servers: w.servers.map((s) => {
        const need = s.needId ? w.toolNeeds.find((n) => n.id === s.needId) : undefined;
        const described = new Map((need?.tools ?? []).map((x) => [x.name, x.description]));
        const list = s.tools?.length ? s.tools.map((x) => ({ name: x.name, description: x.description, read_only: x.readOnly ?? null }))
          : s.toolNames.map((name) => ({ name, description: described.get(name) ?? '', read_only: null }));
        return {
          name: s.name, system: s.system ?? need?.system ?? '', kind: s.kind, tools: list,
          views: (s.views ?? []).map((x) => ({ title: x.title, purpose: x.purpose, ...(x.skill ? { skill: x.skill } : {}) })),
          created_at: s.createdAt, ...(s.expiresAt ? { expires_at: s.expiresAt } : {}),
        };
      }),
      needed: w.toolNeeds.map((n) => ({
        system: n.system, why: n.why, ...(n.alternative ? { alternative: n.alternative } : {}), status: builtFor.has(n.id) ? 'built' : 'suggested',
        tools: n.tools.map((x) => ({ name: x.name, description: x.description, read_only: x.readOnly, ...(x.app ? { app_view: x.app } : {}) })),
      })),
    };
  };
  const evidence = () => ({
    files: w.evidence.map((e) => ({ file_name: e.name, kind: e.kind ?? null, bytes: e.size, added_at: e.uploadedAt, read: e.status, ...(e.note?.trim() ? { description: fitText(e.note.trim(), 400, 400) } : {}) })),
    summary: w.summary ? { headline: w.summary.headline, points: w.summary.bullets, questions: w.summary.questions, built_in_capabilities: w.summary.builtins } : null,
    questions: (w.questions ?? []).map((q) => ({ question: q.text, ...(q.answer?.trim() ? { answer: q.answer.trim() } : {}) })),
    ...(w.canvases?.length ? { task_canvases: w.canvases } : {}),
    ...(storylineFor(w) ? { storyline: storylineFor(w) } : {}),
  });
  return {
    workshop_id: w.id, title: w.name, customer_name: row?.customer ?? w.context.customer, process_name: row?.process ?? w.context.process,
    ...(owner?.name || owner?.email ? { owner: { name: owner.name || null, email: owner.email || null } } : {}),
    ...(row ? { customer_kind: KIND[row.kind] ?? row.kind, stage: row.stage, reached: row.reached, ...(row.theme ? { kind_of_work: row.theme } : {}), ...(row.sector ? { sector: row.sector } : {}) } : {}),
    created_at: w.createdAt, updated_at: w.updatedAt, ...(w.analysedAt ? { analysed_at: w.analysedAt, analysis_depth: w.analysisDepth ?? 'full' } : {}),
    ...(w.engagement?.stage ? { engagement_stage: w.engagement.stage } : {}),
    ...(want('evidence') ? { evidence: evidence() } : {}),
    ...(want('case') ? { case: caseView(w, locale) } : {}),
    ...(want('diagnosis') ? { diagnosis: diagnosisView(w) } : {}),
    ...(want('skills') || want('skill_text') ? { skills: skills() } : {}),
    ...(want('tools') ? { tools: tools() } : {}),
    ...(want('evidence_text') ? { evidence_text: w.evidence.map((e) => evidenceTextView(e, texts.get(e.id))) } : {}),
    ...(want('library_entry') ? { library_entry: libraryEntry(w, row, locale) } : {}),
  };
}

function evidenceTextView(e: Evidence, read: EvidenceRead | undefined): Record<string, unknown> {
  const base = { file_name: e.name, kind: e.kind ?? null, read: e.status, chars: e.chars, ...(e.message ? { note: e.message } : {}) };
  if (read === 'over_budget') return { ...base, text: null, omitted: 'This call\'s share of evidence text is spent: inspect this workshop on its own for its text.' };
  if (!read) return { ...base, text: e.chars ? null : '' };
  return { ...base, text: read.text, ...(read.truncated ? { truncated: true } : {}) };
}

const unique = (items: (string | undefined | null)[], max: number) => [...new Set(items.map((s) => (s ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, max);
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'scenario';
/** The scenario catalogue's output types, guessed from an output's words. */
function outputType(label: string): 'doc' | 'sheet' | 'slides' | 'mail' {
  if (/\b(e-?mails?|mail|messages?|replies|reply|letters?)\b/i.test(label)) return 'mail';
  if (/\b(decks?|slides?|presentations?|powerpoint)\b/i.test(label)) return 'slides';
  if (/\b(spreadsheets?|workbooks?|excel|sheets?|trackers?|registers?|logs?|tables?|reconciliations?)\b/i.test(label)) return 'sheet';
  return 'doc';
}
/** Where the value sits, guessed from the outcomes' words: revenue, risk, or (otherwise) cost. */
function goalOf(text: string): 'revenue' | 'cost' | 'risk' {
  if (/\b(revenue|sales|win rate|wins?|conversion|upsell|cross-sell|growth|pipeline|retention|churn|bookings?)\b/i.test(text)) return 'revenue';
  if (/\b(risks?|complian\w*|errors?|defects?|breach\w*|audits?|fraud|penalt\w*|incidents?|safety|regulat\w*|fines?)\b/i.test(text)) return 'risk';
  return 'cost';
}
const FREQUENCY: Record<string, string> = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month', quarterly: 'Every quarter', ad_hoc: 'When it is needed' };
/** The dotted paths of every text in a value that names one of `names`, for the person anonymising it. */
function mentions(value: unknown, names: string[], at = ''): string[] {
  if (typeof value === 'string') return names.some((n) => value.toLowerCase().includes(n.toLowerCase())) ? [at || '(entry)'] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => mentions(v, names, `${at}[${i}]`));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => mentions(v, names, at ? `${at}.${k}` : k));
  return [];
}

/**
 * A draft entry for the offline scenario library, in the shape of the Cowork industry scenarios (config/scenarios/catalog.json), built
 * from what the workshop holds: the storyline, the case, the diagnosis and the skills. It is a draft for a service owner: the organisation's
 * name may still appear (listed under to_check), the figures are this organisation's, and the goal and output types are guesses from words.
 */
export function libraryEntry(w: Workshop, row: PatternInput | undefined, locale: Locale): Record<string, unknown> {
  const story = storylineFor(w);
  const cv = caseView(w, locale);
  const c = w.case ? normaliseCase(w.case, tFor(locale)) : undefined;
  const lead = cv?.outcomes.find((o) => o.headline) ?? cv?.outcomes[0];
  const canvas = w.canvases?.[0];
  const problems = w.diagnosis?.problems ?? [];
  const work = story?.title ?? canvas?.title ?? w.context.process;
  const perMonth = c?.work.perMonth.value;
  const [from, to] = lead ? lead.movement.split(' → ') : [];
  const entry = {
    id: slug(work),
    industry: row?.sector ?? c?.team.industry ?? null,
    kind_of_work: row?.theme ?? null,
    persona: story?.persona_role ?? canvas?.persona_role ?? c?.team.role ?? null,
    decider: canvas?.budget_owner_role ?? c?.team.owner ?? w.engagement?.buyer ?? null,
    work,
    trigger: canvas?.frequency ? FREQUENCY[canvas.frequency] ?? null : perMonth ? `${perMonth} ${c?.work.items || 'items'} a month` : null,
    pain: c?.challenge?.trim() || problems[0]?.title || w.summary?.headline || null,
    inputs: canvas?.sources?.length ? unique(canvas.sources, 8) : unique(w.suggestions.flatMap((s) => s.inputs), 8),
    outputs: unique(w.suggestions.flatMap((s) => s.outputs), 6).map((label) => ({ label, type: outputType(label) })),
    today: story?.today_steps ?? [],
    cowork: story?.cowork_steps ?? [],
    kpi: lead?.name ?? story?.benefit?.measure ?? null,
    from: from ?? null, to: to ?? null,
    goal: goalOf([lead?.name, ...(cv?.outcomes.map((o) => o.name) ?? []), w.diagnosis?.outcome, c?.headline].filter(Boolean).join(' ')),
    value: cv ? {
      currency: cv.currency, benefit_per_year: cv.benefit_per_year, cost_first_year: cv.cost.first_year, payback_months: cv.return?.payback_months ?? null,
      people_in_scope: c?.work.people.value ?? null,
    } : null,
    basis: (cv?.outcomes ?? []).filter((o) => o.money_per_year).map((o) => ({ name: o.name, working: o.money_working ?? o.sizing ?? '', value: o.money_per_year })),
    kpis: (cv?.outcomes ?? []).map((o) => ({ name: o.name, move: o.movement })),
    skills: w.suggestions.filter((s) => s.routing === 'cowork').map((s) => ({
      name: s.name, title: s.title, summary: s.job, when: s.triggers, inputs: s.inputs, outputs: s.outputs,
      steps: s.steps.map((x) => ({ text: x.text, by: x.uses === 'human' ? 'person' : 'cowork' })),
    })),
    process_findings: problems.map((p) => ({ finding: p.title, kind: p.kind, evidence: p.evidence.class, redesign: p.redesign, change: p.change, moves: p.outcomes })),
    stays_with_people: w.diagnosis?.human ?? [],
    controls: w.diagnosis?.controls ?? [],
  };
  const names = unique([w.context.customer, row?.customer].filter((n): n is string => Boolean(n && n.trim().length >= 3)), 4);
  const named = mentions(entry, names);
  return {
    draft: true,
    source: { workshop_id: w.id, customer_kind: row ? KIND[row.kind] ?? row.kind : null, stage: row?.stage ?? null, analysed_at: w.analysedAt ?? null },
    to_check: [
      ...(named.length ? [`The organisation is named in ${named.slice(0, 12).join(', ')}${named.length > 12 ? ` and ${named.length - 12} more` : ''}: anonymise before it joins the library.`] : []),
      'The figures are this organisation\'s: round them, and check they hold for the industry before publishing.',
      'The goal (revenue, cost or risk) and each output\'s type are guessed from their words.',
      ...(!w.analysedAt ? ['The workshop has not been analysed: most of the entry is empty.'] : []),
      ...(cv && cv.benefit_per_year === null ? ['The case has no benefit in money yet.'] : []),
    ],
    entry,
  };
}
