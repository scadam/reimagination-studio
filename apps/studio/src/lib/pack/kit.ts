import { compute, normaliseCase, type CaseResult } from '@/lib/case';
import { kpi, movement, type Fmt } from '@/lib/case/explain';
import type { Locale } from '@/lib/i18n/locales';
import type { T } from '@/lib/i18n/translate';
import { inPlugin, type Case, type Diagram, type DiagramNode, type NodeFlag, type TestStatus, type Workshop } from '@/lib/model';
import type { Charter, DiscoveryKit, FourTests, KpiCard, LibraryView, PathAnswers, RedesignOption, StepProbe } from './types';

/*
 * The discovery kit: what Workshop 1 works from, made from the workshop and the library scenario it rests on. KPI cards say where their
 * figures come from (the organisation's evidence, a library estimate, or still to confirm), the draft of today's steps says it is a draft, and
 * each step carries the probes a facilitator asks, phrased for the persona. Room-facing words are translated; the facilitator's probes and
 * "listen for" notes are English, as the facilitator guide is.
 */

/** A workshop's outcome case read for the pack: the case, what it computes to, and how its numbers are written. */
export type CaseView = { c: Case; r: CaseResult; f: Fmt };
/** The workshop's case read for the pack, in the deck's language; undefined when there is no case. */
export function caseView(w: Workshop, t: T, locale: Locale): CaseView | undefined {
  if (!w.case) return undefined;
  const c = normaliseCase(w.case, t);
  return { c, r: compute(c), f: { t, locale, currency: c.currency } };
}

const clean = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim();
/** The items without repeats of their key, compared ignoring case and spacing; an item with an empty key is dropped. */
export function uniqueBy<X>(xs: X[], key: (x: X) => string): X[] {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = clean(key(x)).toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Who does the work, who decides, and the work itself, from the most specific source there is. */
export function people(w: Workshop, lib: LibraryView, cv?: CaseView): { persona: string; decider: string; work: string } {
  const canvas = w.canvases?.[0];
  const persona = clean(w.engagement?.persona) || clean(canvas?.persona_role) || clean(w.storyline?.persona_role) || clean(cv?.c.team.role) || clean(lib.scenario?.persona);
  const decider = clean(w.engagement?.sponsor_role) || clean(lib.scenario?.decider) || clean(cv?.c.team.owner) || clean(canvas?.budget_owner_role) || clean(w.engagement?.buyer);
  return { persona, decider, work: clean(w.context.process) || clean(lib.scenario?.work) };
}

const FIRM = new Set(['evidence', 'input']);
function number(v: number | undefined, unit: string | undefined, locale: Locale): string | undefined {
  if (v === undefined || !Number.isFinite(v)) return undefined;
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(v);
  return unit ? (unit === '%' ? `${n}%` : `${n} ${unit}`) : n;
}

/** Four to six KPIs for "Metrics that matter": the case's outcomes (headline first), the canvases' measures, then the library's. */
export function kpiCards(w: Workshop, lib: LibraryView, cv: CaseView | undefined, locale: Locale): KpiCard[] {
  const cards: KpiCard[] = [];
  if (cv) {
    const ordered = [...cv.c.outcomes].sort((a, b) => Number(Boolean(b.headline)) - Number(Boolean(a.headline)));
    for (const o of ordered) {
      cards.push({
        name: o.name,
        ...(o.baseline.value !== null ? { today: kpi(o.baseline.value, o.unit, cv.f) } : {}),
        ...(o.target.value !== null ? { goal: kpi(o.target.value, o.unit, cv.f) } : {}),
        basis: FIRM.has(o.baseline.basis) && o.baseline.value !== null ? 'case' : 'to_confirm',
        ...(clean(o.owner) || clean(cv.c.team.owner) ? { who: clean(o.owner) || clean(cv.c.team.owner) } : {}),
        ...(clean(o.why) || clean(o.link) ? { why: clean(o.why) || clean(o.link) } : {}),
      });
    }
  }
  for (const canvas of w.canvases ?? []) {
    const m = canvas.measure;
    if (!m?.name) continue;
    const today = number(m.baseline, m.unit, locale), goal = number(m.target, m.unit, locale);
    cards.push({ name: m.name, ...(today ? { today } : {}), ...(goal ? { goal } : {}), basis: today ? 'case' : 'to_confirm', ...(canvas.budget_owner_role ? { who: canvas.budget_owner_role } : {}) });
  }
  const story = w.storyline?.benefit;
  if (story?.measure) {
    const today = number(story.baseline, story.unit, locale), goal = number(story.target, story.unit, locale);
    cards.push({ name: story.measure, ...(today ? { today } : {}), ...(goal ? { goal } : {}), basis: today ? 'case' : 'to_confirm' });
  }
  const s = lib.scenario;
  if (s) {
    cards.push({ name: s.kpi, ...(s.from ? { today: s.from } : {}), ...(s.to ? { goal: s.to } : {}), basis: 'library', ...(s.decider ? { who: s.decider } : {}) });
    for (const k of s.kpis) cards.push({ name: k.name, ...(k.move ? { goal: k.move } : {}), basis: 'library' });
  }
  return uniqueBy(cards, (c) => c.name).slice(0, 6);
}

/** Every node of a diagram in the order the work flows: from what nobody hands work to, along the arrows (the drawing's order breaks ties). */
export function flowOrder(d: Diagram): DiagramNode[] {
  const next = new Map<string, string[]>();
  const incoming = new Map<string, number>(d.nodes.map((n) => [n.id, 0]));
  const ids = new Set(d.nodes.map((n) => n.id));
  for (const e of d.edges) {
    if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
    next.set(e.from, [...(next.get(e.from) ?? []), e.to]);
    incoming.set(e.to, (incoming.get(e.to) ?? 0) + 1);
  }
  const position = new Map(d.nodes.map((n, i) => [n.id, i]));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const out: DiagramNode[] = [];
  const done = new Set<string>();
  const queue = d.nodes.filter((n) => !incoming.get(n.id)).map((n) => n.id);
  while (out.length < d.nodes.length) {
    // A loop with no way in (rework that returns to the start) still has a first node: the earliest drawn.
    if (!queue.length) queue.push(d.nodes.find((n) => !done.has(n.id))!.id);
    queue.sort((a, b) => position.get(a)! - position.get(b)!);
    const id = queue.shift()!;
    if (done.has(id)) continue;
    done.add(id);
    out.push(byId.get(id)!);
    for (const to of next.get(id) ?? []) if (!done.has(to)) queue.push(to);
  }
  return out;
}
/** Today's steps (and decisions) in the order the work flows. */
export const stepOrder = (d: Diagram): DiagramNode[] => flowOrder(d).filter((n) => n.kind === 'step' || n.kind === 'decision');
/** What Cowork does in the redesigned work, in order: the skills, Work IQ, the MCP servers and connectors of the to-be diagram, by their labels. */
export function coworkStepsOf(d: Diagram | undefined): string[] {
  if (!d) return [];
  const lanes = new Map(d.lanes.map((l) => [l.id, l.kind]));
  const cowork = new Set(['skill', 'workiq', 'mcp', 'connector']);
  return flowOrder(d).filter((n) => cowork.has(n.kind) || lanes.get(n.lane) === 'skill' || lanes.get(n.lane) === 'workiq').map((n) => clean(n.label)).filter(Boolean);
}

const LISTEN: Record<NodeFlag, string> = {
  bottleneck: 'Where the queue forms, and who everyone waits for',
  waiting: 'Waiting on others: for files, answers or sign-off',
  rework: 'Work that comes back: what is sent back, how often and why',
  handoff: 'Hand-offs: what is passed on, and what gets lost on the way',
  check: 'Checks done by hand, and what they actually catch',
  variation: 'Each person doing it their own way',
  removable: 'Work that need not exist at all',
};
const LISTEN_ALWAYS = ['Manual rebuilding: copying, re-keying, reformatting', 'Waiting on others', 'Late surprises found at review'];

/** The six probes for a step of today's work, phrased for the persona and the people the work goes to. */
export function probesFor(step: string, persona: string, decider: string): string[] {
  const who = persona ? `a ${persona}` : 'someone';
  return [
    `How long does "${step}" take ${who}, start to finish, and how much of that is waiting?`,
    'Why does it take that long? What has to be found, rebuilt or checked by hand?',
    'Who else touches it before it moves on, and who signs it off?',
    'Which files, systems and mailboxes does it use, and where does each come from?',
    'What goes wrong here, and when do you find out?',
    `What would ${decider ? `the ${decider}` : 'the people you hand it to'} say about this step?`,
  ];
}

function todaySteps(w: Workshop, lib: LibraryView, persona: string): { steps: { step: string; role?: string; flags?: NodeFlag[] }[]; from: DiscoveryKit['stepsFrom'] } {
  const d = w.asIs;
  if (d?.nodes.some((n) => n.kind === 'step' || n.kind === 'decision')) {
    const lanes = new Map(d.lanes.map((l) => [l.id, l.label]));
    return { from: 'workshop', steps: stepOrder(d).map((n) => ({ step: clean(n.label), role: lanes.get(n.lane), ...(n.flags?.length ? { flags: n.flags } : {}) })) };
  }
  const canvas = (w.canvases ?? []).find((c) => c.steps?.length);
  if (canvas) return { from: 'workshop', steps: canvas.steps!.map((s) => ({ step: clean(s), role: canvas.persona_role })) };
  if (w.storyline?.today_steps.length) return { from: 'workshop', steps: w.storyline.today_steps.map((s) => ({ step: clean(s), role: w.storyline!.persona_role })) };
  if (lib.scenario?.today.length) return { from: 'library', steps: lib.scenario.today.map((s) => ({ step: clean(s), role: lib.scenario!.persona })) };
  const stages = w.grounding?.primer.stages ?? [];
  if (stages.length) return { from: 'primer', steps: stages.map((s) => ({ step: clean(s.name), role: clean(s.who) || persona })) };
  return { from: 'none', steps: [] };
}

/** The steps of today's work, at most eight, each with its probes and what to listen for. */
export function stepProbes(w: Workshop, lib: LibraryView, persona: string, decider: string): { steps: StepProbe[]; from: DiscoveryKit['stepsFrom'] } {
  const { steps, from } = todaySteps(w, lib, persona);
  return {
    from,
    steps: steps.filter((s) => s.step).slice(0, 8).map((s) => ({
      step: s.step, ...(s.role ? { role: s.role } : {}),
      probes: probesFor(s.step, s.role || persona, decider),
      listen: s.flags?.length ? [...new Set(s.flags.map((f) => LISTEN[f]))] : LISTEN_ALWAYS,
    })),
  };
}

/** The files and systems the work draws on, by type: the canvases', the library's and the grounding's. */
export function documentsOf(w: Workshop, lib: LibraryView): string[] {
  return uniqueBy([
    ...(w.canvases ?? []).flatMap((c) => c.sources ?? []),
    ...(lib.scenario?.inputs ?? []),
    ...(w.grounding?.primer.data ?? []).map((d) => d.name),
  ].map(clean), (s) => s).slice(0, 8);
}

/**
 * Two or three ways Cowork could change the work, from the steps with Cowork (the storyline's, the library scenario's, or the first skill's
 * own steps that are not a person's): it prepares (the first half of the steps), it prepares and drafts (all of them), and it runs the work
 * with the further skills while people decide. Each says where people decide and where it stops.
 */
export function redesignOptions(w: Workshop, lib: LibraryView, persona: string, decider: string, t: T): RedesignOption[] {
  const skills = w.suggestions.filter((s) => inPlugin(s.routing));
  // Short phrases for the room: the storyline's, the library's, the redesign's own labels; a skill's instructions only as a last resort.
  const own = skills[0]?.steps.filter((st) => st.uses !== 'human' && st.uses !== 'judgement').map((st) => brief(st.text)) ?? [];
  const drawn = coworkStepsOf(w.toBe);
  const source = w.storyline?.cowork_steps?.length ? w.storyline.cowork_steps : lib.scenario?.cowork?.length ? lib.scenario.cowork : drawn.length ? drawn : own;
  // The redesign's own steps already cover every skill; the first skill's steps cover only it, so option C adds the others.
  const fromSkill = source === own, fromDiagram = source === drawn;
  const steps = source.map(clean).filter(Boolean).slice(0, 6);
  const role = persona || t('pack.theTeam'), approver = decider || role;
  if (!steps.length && !skills.length) return [];
  const all = steps.length ? steps : skills.slice(0, 1).map((s) => clean(s.job));
  const half = all.slice(0, Math.max(1, Math.ceil(all.length / 2)));
  const out: RedesignOption[] = [{ name: t('pack.optionA'), cowork: half, people: t('pack.optionPeopleA', { role }), approval: t('pack.optionApprovalA', { role }) }];
  if (all.length > half.length) out.push({ name: t('pack.optionB'), cowork: all, people: t('pack.optionPeopleB', { role }), approval: t('pack.optionApprovalB', { role: approver }) });
  // Option C adds the further skills (the first one's steps are already the option's when they came from it).
  const further = (fromSkill || !steps.length ? skills.slice(1) : skills).map((s) => clean(s.title)).filter((x) => x && !all.some((a) => a.toLowerCase() === x.toLowerCase()));
  if (further.length && !fromDiagram) out.push({ name: t('pack.optionC'), cowork: [...all, ...further.slice(0, 2)], people: t('pack.optionPeopleC', { role }), approval: t('pack.optionApprovalC') });
  return out;
}

const RANK: TestStatus[] = ['met', 'likely', 'unknown', 'not_met'];
/** The four tests for the headline task: as the canvas recorded them, and where it said nothing, as the workshop shows them. */
export function fourTests(w: Workshop, lib: LibraryView, cv: CaseView | undefined): FourTests {
  const recorded = w.taskFit?.[0]?.tests ?? w.canvases?.[0]?.tests ?? {};
  const lead = cv?.r.headline;
  const firm = lead && lead.baseline.value !== null && lead.target.value !== null && FIRM.has(lead.baseline.basis);
  const runners = w.canvases?.[0]?.runners ?? cv?.c.work.people.value ?? lib.scenario?.team ?? 0;
  const derived: FourTests = {
    suits_cowork: w.suggestions.some((s) => inPlugin(s.routing)) ? 'likely' : lib.scenario ? 'likely' : 'unknown',
    has_number: firm ? 'met' : lead || w.canvases?.some((c) => c.measure?.name) || lib.scenario ? 'likely' : 'unknown',
    has_budget_owner: w.engagement?.budget_owner_role || w.canvases?.some((c) => c.budget_owner_role) ? 'met' : clean(cv?.c.team.owner) ? 'likely' : 'unknown',
    designed_by_few_run_by_many: (runners ?? 0) >= 3 ? 'likely' : 'unknown',
  };
  const pick = (k: keyof FourTests): TestStatus => {
    const r = recorded[k];
    return r && RANK.includes(r) ? r : derived[k];
  };
  return { suits_cowork: pick('suits_cowork'), has_number: pick('has_number'), has_budget_owner: pick('has_budget_owner'), designed_by_few_run_by_many: pick('designed_by_few_run_by_many') };
}

/** What Workshop 1 works from: the people and the work, KPI cards, today's steps and probes, documents, redesign options, four tests. */
export function discoveryKit(w: Workshop, lib: LibraryView, cv: CaseView | undefined, t: T, locale: Locale): DiscoveryKit {
  const { persona, decider, work } = people(w, lib, cv);
  const probes = stepProbes(w, lib, persona, decider);
  return {
    persona, decider, work,
    kpis: kpiCards(w, lib, cv, locale),
    steps: probes.steps,
    stepsFrom: probes.from,
    documents: documentsOf(w, lib),
    options: redesignOptions(w, lib, persona, decider, t),
    tests: fourTests(w, lib, cv),
  };
}

/** A sentence for a slide: the first one, and no longer than `max` characters (cut at a word, marked). */
export function brief(s: string, max = 110): string {
  const first = clean(s.split(/(?<=[.!?。！？])\s+/)[0]);
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[,;:·\s]+$/, '')}…`;
}

/** One charter for each Cowork skill: what starts it, what it reads and does, who owns it, where a person checks, and the number it serves. */
export function agentCharters(w: Workshop, cv: CaseView | undefined, kit: DiscoveryKit, t: T): Charter[] {
  return w.suggestions.filter((s) => inPlugin(s.routing)).slice(0, 6).map((s) => {
    const human = s.steps.filter((st) => st.uses === 'human' || st.uses === 'judgement').map((st) => brief(st.text)).filter(Boolean);
    const actions = s.steps.filter((st) => st.uses !== 'human' && st.uses !== 'judgement').map((st) => brief(st.text)).filter(Boolean);
    const owner = brief(s.conversion?.owner ?? '', 80) || kit.persona || t('pack.theTeam');
    const outcome = cv?.c.outcomes.find((o) => o.skill === s.name) ?? cv?.r.headline;
    const metric = outcome && cv ? `${outcome.name}: ${movement(outcome, cv.f)}` : clean(s.conversion?.measure) || kit.kpis[0]?.name || '';
    return {
      skill: s.name, title: clean(s.title), trigger: brief(s.triggers[0] ?? '', 120), inputs: s.inputs.map((i) => brief(i, 70)).filter(Boolean).slice(0, 4), actions: actions.slice(0, 4), owner,
      guardrails: [t('pack.guardSources'), t('pack.guardApproval'), t('pack.guardEvidence')],
      checkpoints: human.length ? human.slice(0, 3) : [t('pack.checkpointDefault', { role: owner })],
      escalation: t('pack.escalation', { role: owner }),
      metric,
    };
  });
}

/** Workshop 3's checklist for IT, FinOps and adoption: billing, set-up and tracking, each with when it is due. */
export type FinopsItem = { text: string; when: 'before' | 'day1' | 'weekly' };

/** The five questions, and the path each "yes" points to. */
export const PATH_QUESTIONS: { key: keyof PathAnswers; text: string; points: 'personal' | 'process' }[] = [
  { key: 'budget_named', text: 'Is a budget named for the work?', points: 'process' },
  { key: 'price_appetite', text: 'Is there appetite for $50 to $100 a person a month?', points: 'personal' },
  { key: 'research_heavy', text: 'Is the work research-heavy (reading, comparing, writing up)?', points: 'personal' },
  { key: 'early_adopters', text: 'Are there early adopters keen to start?', points: 'personal' },
  { key: 'access_blocker', text: 'Is access the blocker?', points: 'process' },
];
/** The path the five answers point to: the one more "yes" answers point at, or none when they balance or are unknown. */
export function suggestedPath(a: PathAnswers = {}): 'personal' | 'process' | undefined {
  let personal = 0, process = 0;
  for (const q of PATH_QUESTIONS) if (a[q.key] === true) { if (q.points === 'personal') personal++; else process++; }
  return personal > process ? 'personal' : process > personal ? 'process' : undefined;
}
/** The checklist for IT, FinOps and adoption in the deck's language: billing, set-up and tracking, each item with when it is due. */
export function finopsChecklist(t: T): { group: string; items: FinopsItem[] }[] {
  return [
    { group: t('pack.finops.billing'), items: [{ text: t('pack.finops.b1'), when: 'before' }, { text: t('pack.finops.b2'), when: 'before' }] },
    { group: t('pack.finops.setup'), items: [{ text: t('pack.finops.s1'), when: 'before' }, { text: t('pack.finops.s2'), when: 'before' }, { text: t('pack.finops.s3'), when: 'day1' }, { text: t('pack.finops.s4'), when: 'before' }] },
    { group: t('pack.finops.tracking'), items: [{ text: t('pack.finops.t1'), when: 'weekly' }, { text: t('pack.finops.t2'), when: 'before' }, { text: t('pack.finops.t3'), when: 'weekly' }] },
  ];
}
