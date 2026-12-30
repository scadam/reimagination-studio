import type { T } from '@/lib/i18n/translate';
import type { OpenQuestion, Workshop } from '@/lib/model';
import type { DiscoveryKit, EngagementPlan, PilotPlan, Question, QuestionBank, QuestionSection } from './types';

/*
 * The workshop questions, in five sets: the sponsor call, Workshop 1 section by section (with six probes for each step of today's work),
 * the open questions from the analysis, the list to settle in Workshop 2 (each with an owner), and the pilot's check-ins and readout. They
 * are the facilitator's, in English, as the facilitator guide is. `nextQuestions` reads the running notes of a session and suggests what
 * to ask next, in milliseconds and without a model: the steps, measures and roles the notes have not covered yet.
 */

const the = (role: string, fallback: string) => (role ? `the ${role}` : fallback);

/** The agenda for Workshop 1: 175 minutes. The ids are the deck's agenda and the question sets'. */
export const DISCOVERY_AGENDA = [
  { id: 'open', minutes: 15 },
  { id: 'metrics', minutes: 30 },
  { id: 'workflow', minutes: 45 },
  { id: 'redesign', minutes: 30 },
  { id: 'measure', minutes: 20 },
  { id: 'readiness', minutes: 15 },
  { id: 'hypothesis', minutes: 20 },
] as const;
/** Workshop 2, under four hours. */
export const BUILD_AGENDA = [
  { id: 'brief', minutes: 15 },
  { id: 'correct', minutes: 40 },
  { id: 'build', minutes: 75 },
  { id: 'break', minutes: 30 },
  { id: 'controls', minutes: 30 },
  { id: 'pilot', minutes: 30 },
] as const;

const SECTION_TITLE: Record<(typeof DISCOVERY_AGENDA)[number]['id'], string> = {
  open: 'The sponsor opens, and the hook', metrics: 'Metrics that matter', workflow: 'The workflow behind the metric', redesign: 'Where Cowork changes the work',
  measure: 'How we will measure it', readiness: 'Pilot readiness', hypothesis: 'Pilot hypothesis and hand-off',
};

/** The questions for the sponsor call before Workshop 1, each with what to listen for. */
export function sponsorQuestions(kit: DiscoveryKit): Question[] {
  const kpis = kit.kpis.slice(0, 4).map((k) => k.name).join('; ');
  const work = kit.work || 'this work';
  return [
    { text: `Which number do you report upwards about ${work}, and how is it trending this year?`, listen: 'The number in their words, and who they report it to' },
    ...(kpis ? [{ text: `Of these measures (${kpis}), which one would you put your name to for a pilot?`, listen: 'One headline outcome and its owner' }] : []),
    { text: `Where does ${work} start and end today? Which entities, regions or teams are in scope?`, listen: 'Scope we can pilot in 30 to 90 days' },
    { text: `Who does the work today${kit.persona ? ` (${kit.persona})` : ''}, how many of them, and who reviews it?`, listen: 'The cohort, by user type' },
    { text: 'Who must be in the room for Workshop 1: the people who do the work, the owner of the number, IT and security?', listen: 'Attendees by role; the budget owner' },
    { text: 'Which files and systems does the work use? Could we see examples of their layouts (redacted is fine)?', listen: 'File formats, not contents' },
    { text: 'What has been tried before, and why did it stall?', listen: 'Objections to plan for' },
    { text: 'What would stop a pilot: the data, security, a works council, the budget?', listen: 'Blockers to clear before Workshop 2' },
    { text: 'Who owns the budget for the outcome, and how is Copilot paid for today?', listen: 'PayGo, P3 or credit packs; the budget owner' },
    { text: 'When could a pilot start, and by when must you see the result?', listen: 'Dates for Workshops 1 to 3, the pilot and the readout' },
  ];
}

/** Workshop 1's questions, section by section in the agenda's order with each section's minutes; today's steps bring their probes. */
export function workshopOneBank(kit: DiscoveryKit): QuestionSection[] {
  const persona = kit.persona || 'the team';
  const decider = the(kit.decider, 'the sponsor');
  const qs: Record<(typeof DISCOVERY_AGENDA)[number]['id'], Question[]> = {
    open: [
      { text: `${decider[0].toUpperCase()}${decider.slice(1)}: why this work, and why now?`, listen: 'The sponsor\'s words for the outcome' },
      { text: 'After the movie: what did you recognise? What would be different here?', listen: 'Their steps, their files, their exceptions' },
    ],
    metrics: [
      { text: `What keeps the ${persona} up at night about ${kit.work || 'this work'}?`, listen: 'The pain behind the number' },
      ...kit.kpis.slice(0, 6).map((k) => ({ text: `${k.name}: who asks about it, how is it measured today, and what is this year's target?`, listen: k.basis === 'library' ? 'Their own baseline, to replace the library estimate' : 'Where today\'s figure comes from' })),
      { text: 'Which one of these is the headline outcome, and who owns it?', listen: 'One outcome, one owner' },
    ],
    workflow: [
      { text: `What starts the work, and when? Walk us through the last time, from the start to ${decider} seeing the result.`, listen: 'The timeline, by day' },
      ...kit.steps.flatMap((s) => s.probes.map((p) => ({ text: p, step: s.step, listen: s.listen.join('; ') }))),
      { text: 'Which step would you remove first if you could?', listen: 'Work that need not exist' },
    ],
    redesign: [
      { text: 'Of these options, which would you trust first, and why?', listen: 'Where trust starts' },
      { text: 'Where must a person decide, and where must it stop for approval?', listen: 'Checkpoints for the charters' },
      { text: 'What should we park: questions for chat, automation scripts (RPA), system integration?', listen: 'The parking lot' },
    ],
    measure: [
      ...kit.kpis.slice(0, 3).map((k) => ({ text: `What is today's figure for ${k.name}, and where would we read it?`, listen: 'Baseline and source' })),
      { text: 'Who will track it during the pilot, and how often?', listen: 'An owner and a weekly measure' },
      { text: 'What result at the readout would make you fund the next phase?', listen: 'The success criterion' },
    ],
    readiness: [
      { text: 'Who owns the budget for the pilot?', listen: 'A role, and how Copilot is paid for' },
      { text: `Which user types join the pilot, and how many ${persona}?`, listen: 'The cohort' },
      { text: 'Which data can the pilot use? Who must approve it?', listen: 'The data path' },
      { text: 'Who are the IT, security and FinOps contacts for Workshop 3?', listen: 'Names to invite, by role' },
    ],
    hypothesis: [
      { text: 'Can we agree the pilot hypothesis in one sentence?', listen: 'Cohort, work, KPI, from and to' },
      { text: 'When is Workshop 2, and who builds with us?', listen: 'The date and the builders' },
      { text: 'Can you send examples of the files before then (redacted is fine)?', listen: 'File formats for the synthetic documents' },
      { text: 'Who owns each open question?', listen: 'An owner for each' },
    ],
  };
  return DISCOVERY_AGENDA.map(({ id, minutes }) => ({ id, title: SECTION_TITLE[id], minutes, questions: qs[id] }));
}

/** Open questions from the analysis that are not answered yet. */
export const openQuestions = (w: Workshop): OpenQuestion[] => (w.questions ?? []).filter((q) => !q.answer);

/** What Workshop 2 settles, on a slide in the room: the analysis's open questions and the tests not yet met, each with an owner by role. */
export function settleList(w: Workshop, kit: DiscoveryKit, plan: EngagementPlan, t: T): Question[] {
  const sponsor = plan.sponsor_role || kit.decider || t('pack.role.sponsor');
  const owner = (q: OpenQuestion) => (q.affects.includes('tools') ? t('pack.role.it') : q.affects.includes('case') ? sponsor : kit.persona || t('pack.role.owner'));
  const out: Question[] = openQuestions(w).slice(0, 5).map((q) => ({ text: q.text, owner: owner(q) }));
  if (kit.tests.has_budget_owner !== 'met') out.push({ text: t('pack.settle.budget'), owner: sponsor });
  if (kit.tests.has_number !== 'met' && kit.kpis[0]) out.push({ text: t('pack.settle.baseline', { kpi: kit.kpis[0].name }), owner: kit.kpis[0].who || sponsor });
  if (!plan.cohort?.size) out.push({ text: t('pack.settle.cohort'), owner: sponsor });
  if (!plan.dates?.pilot_start) out.push({ text: t('pack.settle.start'), owner: sponsor });
  return out;
}

/** The questions for the pilot's weekly check-ins and its readout, each with what to listen for. */
export function pilotQuestions(kit: DiscoveryKit, pilot?: PilotPlan): Question[] {
  const cohort = pilot ? `${pilot.cohort.size} ${pilot.cohort.user_type}` : `the ${kit.persona || 'cohort'}`;
  const lead = pilot?.kpis[0];
  return [
    { text: `How many of ${cohort} used it this week, and for which runs?`, listen: 'Focused use: the workshop\'s work' },
    { text: lead ? `Where is ${lead.name} against the baseline${lead.baseline ? ` of ${lead.baseline}` : ''}?` : 'Where is the headline KPI against the baseline?', listen: 'KPI movement, with its source' },
    { text: 'Where did it stop or need help? What did people do instead?', listen: 'Friction to fix this week' },
    { text: 'What else did people try it on, on their own work?', listen: 'Free use: the next persona' },
    { text: 'Credits used against the budget: on track?', listen: 'Use against the budget' },
    { text: 'What should we scale next, and who funds it?', listen: 'Phase two, and the budget owner' },
  ];
}

/** The five sets of questions for a workshop: the sponsor call, Workshop 1, the open questions, what Workshop 2 settles, and the pilot. */
export function questionBank(w: Workshop, kit: DiscoveryKit, plan: EngagementPlan, t: T, pilot?: PilotPlan): QuestionBank {
  return {
    sponsor: sponsorQuestions(kit),
    workshop1: workshopOneBank(kit),
    open: openQuestions(w).map((q) => ({ text: q.text, listen: `Changes the ${q.affects.join(', ')}` })),
    settle: settleList(w, kit, plan, t),
    pilot: pilotQuestions(kit, pilot),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Live: what to ask next, from the running notes

/** A question to ask next in a session: why, the agenda section it belongs to and, for a step of today's work, which step. */
export type NextQuestion = { question: string; why: string; section: string; step?: string };
/** What a session's notes cover so far (today's steps, the KPIs and their baselines, the pilot's roles) and the questions to ask next. */
export type Coverage = {
  steps: { step: string; mentioned: boolean; answered: string[]; open: string[] }[];
  kpis: { name: string; mentioned: boolean; baseline: boolean }[];
  roles: { role: string; named: boolean }[];
  next: NextQuestion[];
};

const words = (s: string) => new Set((s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) ?? []).filter((x) => x.length >= 4).map((x) => x.replace(/(ing|ed|es|s)$/, '')));
/** Whether the notes speak about a step or a measure: most of its meaningful words appear in one sentence. */
function mentionIn(sentences: Set<string>[], label: string): Set<string> | undefined {
  const want = [...words(label)];
  if (!want.length) return undefined;
  const need = Math.max(1, Math.ceil(want.length * 0.6));
  return sentences.find((s) => want.filter((x) => s.has(x)).length >= need);
}

/** What a probe's answer sounds like in notes: a duration, a reason, a role, a file or system, a failure, someone else's view. */
const SIGNALS: { probe: number; name: string; test: RegExp }[] = [
  { probe: 0, name: 'how long', test: /\b\d+(?:[.,]\d+)?\s*(?:min|mins|minutes?|h|hrs?|hours?|days?|weeks?|months?)\b|\bhalf a day\b|\ball day\b/i },
  { probe: 1, name: 'why so long', test: /\b(because|due to|since|so that|manual(?:ly)?|by hand|rebuild|re-key|copy|chase|reconcile)\b/i },
  { probe: 2, name: 'who else', test: /\b(manager|head of|lead|director|team|reviewer|approver|signs? off|controller|analyst|partner|officer|owner)\b/i },
  { probe: 3, name: 'files and systems', test: /\b(excel|spreadsheets?|workbooks?|e-?mails?|mail|mailbox|inbox|outlook|sharepoint|teams|erp|sap|oracle|crm|dynamics|salesforce|systems?|portals?|pdfs?|files?|reports?|extracts?|database|ledgers?|records?|registers?|trackers?|forms?|templates?|documents?|queues?|tickets?|servicenow|jira)\b/i },
  { probe: 4, name: 'what goes wrong', test: /\b(error|mistake|wrong|late|missing|rework|sent back|redo|exception|issue|problem|escalat\w*|surprise)\b/i },
  { probe: 5, name: 'what others would say', test: /\b(would say|they say|complain|frustrat\w*|according to|their view|feedback)\b/i },
];
const ROLES = [
  { role: 'Budget owner', test: /\bbudget\b/i },
  { role: 'Pilot cohort', test: /\b(cohort|pilot users?|\d+\s+(?:analysts?|managers?|users?|people|advisers?|officers?))\b/i },
  { role: 'Data for the pilot', test: /\b(data|files?|extract|redact\w*)\b/i },
  { role: 'IT contact', test: /\bIT\b|\binfrastructure\b|\btenant\b/ },
  { role: 'Security contact', test: /\bsecurity\b|\bCISO\b|\bcompliance\b/i },
  { role: 'FinOps contact', test: /\bfinops\b|\bspend(?:ing)? caps?\b|\bcredits?\b|\bMACC\b/i },
];

/**
 * From the running notes of a session, what is covered and what to ask next: steps of today's work nobody has spoken about, probes not
 * yet answered for the steps people did speak about (the sentence about a step carries the answer's signals), KPIs with no baseline
 * figure, and pilot roles not yet named. At most `limit` suggestions, in the order of the agenda.
 */
export function nextQuestions(notes: string, kit: DiscoveryKit, limit = 3): Coverage {
  const sentences = notes.split(/(?<=[.!?\n])\s+/).map((s) => s.trim()).filter(Boolean);
  const bags = sentences.map(words);
  const nearby = (i: number) => sentences.slice(Math.max(0, i - 1), i + 2).join(' ');
  const steps = kit.steps.map((s) => {
    const hit = mentionIn(bags, s.step);
    if (!hit) return { step: s.step, mentioned: false, answered: [] as string[], open: SIGNALS.map((g) => g.name) };
    const around = nearby(bags.indexOf(hit));
    const answered = SIGNALS.filter((g) => g.test.test(around)).map((g) => g.name);
    return { step: s.step, mentioned: true, answered, open: SIGNALS.filter((g) => !answered.includes(g.name)).map((g) => g.name) };
  });
  const kpis = kit.kpis.map((k) => {
    const hit = mentionIn(bags, k.name);
    const around = hit ? nearby(bags.indexOf(hit)) : '';
    return { name: k.name, mentioned: Boolean(hit), baseline: Boolean(hit && /\d/.test(around)) || (k.basis === 'case' && Boolean(k.today)) };
  });
  const roles = ROLES.map((r) => ({ role: r.role, named: r.test.test(notes) }));

  const next: NextQuestion[] = [];
  const kpiOpen = kpis.find((k) => !k.baseline);
  if (kpiOpen && !kpis.some((k) => k.mentioned)) next.push({ question: `${kpiOpen.name}: who asks about it, how is it measured today, and what is this year's target?`, why: 'No measure discussed yet', section: 'metrics' });
  for (const s of steps) {
    if (next.length >= limit) break;
    const probe = kit.steps.find((k) => k.step === s.step)!;
    if (!s.mentioned) { next.push({ question: probe.probes[0], why: 'This step has not come up yet', section: 'workflow', step: s.step }); continue; }
    const first = SIGNALS.find((g) => s.open.includes(g.name));
    if (first) next.push({ question: probe.probes[first.probe], why: `Not yet heard: ${first.name}`, section: 'workflow', step: s.step });
  }
  for (const k of kpis) {
    if (next.length >= limit) break;
    if (!k.baseline && !next.some((n) => n.question.startsWith(k.name))) next.push({ question: `What is today's figure for ${k.name}, and where would we read it?`, why: 'No baseline figure yet', section: 'measure' });
  }
  for (const r of roles) {
    if (next.length >= limit) break;
    if (!r.named) next.push({ question: `Who is the ${r.role.toLowerCase()} for the pilot?`, why: 'Not named yet', section: 'readiness' });
  }
  return { steps, kpis, roles, next: next.slice(0, limit) };
}
