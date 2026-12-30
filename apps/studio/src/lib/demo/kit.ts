import type { DemoRun } from '../copilot/demo';
import { normaliseCase } from '../case';
import { type Fmt, kpi } from '../case/explain';
import { tFor } from '../i18n/catalogs';
import type { Locale } from '../i18n/locales';
import { inPlugin, type Workshop } from '../model';
import { type Doc, factsOf } from './facts';
import { saved } from './script';
import { fit, lowerFirst, upperFirst } from './text';

type Input = { workshop: Workshop; documents: Doc[]; locale: Locale };

/** A short name for a chip or a card: the first words that fit. */
const short = (s: string, max: number) => fit(s.replace(/\.(docx|xlsx|csv|md|eml)$/i, ''), max);
/** A file name the zip, Windows and Cowork all accept (a process may be called "Order-to-cash / returns"). */
const safe = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

/**
 * The demo design in place of a model: three documents (a register, a policy note and an email from the business), three steps that
 * use them, one planted issue (a total in the register that the policy note contradicts), a film of the same task and its narration.
 * Built only from what the workshop holds, so a demo-mode run of the Studio, its tests and its conformance run see a real design.
 */
export function kitFor(w: Workshop, docs: Doc[]) {
  const f = factsOf(w, docs);
  const c = w.case ? normaliseCase(w.case) : undefined;
  const lead = c?.outcomes.find((o) => o.headline) ?? c?.outcomes[0];
  const fmt: Fmt = { t: tFor('en-GB'), locale: 'en-GB', currency: c?.currency ?? f.currency };
  const role = upperFirst(f.persona);
  const who = upperFirst(f.reviewer === 'reviewer' ? f.persona : f.reviewer);
  const item = f.item;
  const routed = w.suggestions.filter((s) => inPlugin(s.routing));
  const skill = (routed[0] ?? w.suggestions[0])?.name;
  const register = `${safe(upperFirst(f.process))} register.xlsx`;
  const policy = `${safe(upperFirst(item))} checklist.docx`;
  const email = 'Note from the business.eml';
  const known = lead && lead.baseline.value !== null && lead.target.value !== null;
  const gain = known ? kpi(Math.abs(lead.target.value! - lead.baseline.value!), lead.unit, fmt) : '30%';
  // Today's figure and the new one when the case has both and each fits the result scene; the gain otherwise.
  const from = known ? kpi(lead.baseline.value!, lead.unit, fmt) : '', to = known ? kpi(lead.target.value!, lead.unit, fmt) : '';
  const result = from && to && from.length <= 9 && to.length <= 9 ? { from, to } : { gain: fit(gain, 8), unit: 'better' };
  const rows = Array.from({ length: 8 }, (_, i) => [`${item.slice(0, 3).toUpperCase()}-${1041 + i}`, `${upperFirst(item)} ${i + 1}`, 1200 + i * 175, i === 5 ? 'Pending' : 'Approved', i === 5 ? 'Missing sign-off' : 'Complete']);
  const documents = [
    { file: register, kind: 'xlsx', title: `${upperFirst(f.process)} register`, purpose: `The ${item} records Cowork checks and summarises.`,
      sheets: [{ name: 'Register', columns: ['Reference', 'Item', 'Value', 'Status', 'Check'], rows }, { name: 'Totals', columns: ['Measure', 'Value'], rows: [['Items', 8], ['Total value', 12_950]] }] },
    { file: policy, kind: 'docx', title: `${upperFirst(item)} checklist`, purpose: 'The rules each record must meet.',
      blocks: [{ kind: 'heading', text: `${upperFirst(item)} checklist` }, { kind: 'paragraph', text: `Every ${item} needs an owner, a value that ties to the register and a recorded sign-off before it is used.` },
        { kind: 'bullets', items: ['The value matches the source record', 'The owner is named by role', 'Sign-off is recorded before use'] },
        { kind: 'table', columns: ['Check', 'Who', 'When'], rows: [['Value ties out', role, 'Before review'], ['Sign-off recorded', who, 'Before use']] }] },
    { file: email, kind: 'eml', title: 'Note from the business', purpose: 'Context the business sent this week.',
      mail: { from: `${who} <reviewer@example.com>`, to: `${role} <team@example.com>`, subject: `This month's ${f.items}` },
      blocks: [{ kind: 'paragraph', text: `Please have this month's ${f.items} ready for review by Thursday.` }, { kind: 'paragraph', text: `The total should be 13,125 after last week's change; flag anything that does not tie out.` }] },
  ];
  const steps = [
    { title: 'Prepare the finished work', prompt: `Using ${register}, ${policy} and ${email}, prepare this month's ${f.output} for the ${lowerFirst(who)}.`,
      documents: [register, policy, email], ...(skill ? { skill } : {}), shows: `The ${f.output} covers all eight records, with sources and a clear action for the reviewer.`, value: 'The reviewer starts with a complete draft, every figure traced to its file' },
    { title: 'Look into the flagged item', prompt: `Explain why the total in ${register} does not match the note in ${email}, and which record is missing its sign-off.`,
      documents: [register, email], ...(skill ? { skill } : {}), shows: 'The mismatch and the missing sign-off, with the rows that cause them', value: 'The issue a person would have found late is found first' },
    { title: 'Hand over for the decision', prompt: `Draft a short note to the ${lowerFirst(who)} with the output, the open item and what you need them to decide. Do not send it.`,
      documents: [register], ...(skill ? { skill } : {}), shows: 'A draft note the person reviews before anything is sent', value: 'The decision stays with the person, with everything in front of them' },
  ];
  const film = {
    accent: 'blue', music: 'calm', motif: 'sheet', bg: 1,
    persona: fit(role, 43), industry: fit(f.sector ?? 'Business services', 41),
    today: ['Gather the records', 'Check each by hand', 'Chase the sign-offs', 'Draft it late'],
    captions: ['Reads every record', 'Checks the rules', 'Finds the gaps', 'Drafts the output'],
    decider: fit(who, 32), decide_line: fit(`The ${lowerFirst(who)} decides`, 44),
    kpi: { label: fit(lead?.name ?? `${upperFirst(f.items)} ready on time`, 57), ...result },
    goal: lead?.goal === 'revenue' ? 'Increase revenue' : lead?.goal === 'risk' ? 'Manage risks' : 'Reduce costs',
    labels: { late: 'Late for review', cols: ['Item', 'Value', 'Check', 'Status'], err: 'No match', err2: 'Missing' },
    title: fit(upperFirst(f.process), 30), pain: { line: 'Issues surface at the last minute' }, role_short: fit(role, 22),
    pinned: ['This month\'s review', 'Open sign-offs', 'Register questions', 'Last month\'s notes'], projects: ['Month-end', 'Quarterly review'],
    prompt: fit(`Prepare this month's ${f.output} from the register, the checklist and the note, and list what needs me.`, 128),
    task_title: fit(`This month's ${f.output}`, 44), intro: 'I will read the three files, check each record against the rules and draft the output with sources.',
    sources: [[short(register, 22), 'excel'], [short(policy, 22), 'word'], [short(email, 22), 'mail'], ['Team calendar', 'chat']],
    steps: ['Read the register', 'Check each record', 'Tie out the totals', 'Find missing sign-offs', 'Draft the output', 'List items for review'],
    reply: [`This month's ${fit(f.output, 40)} is drafted, with **every figure tied to its source**.`, 'One item needs you: the total is 12,950, not the 13,125 in the note.'],
    outputs: [
      { type: 'word', name: fit(upperFirst(f.output), 16), cap: 'The draft, every figure sourced', title: fit(`This month's ${f.output}`, 60), sections: ['Summary of the month', 'Items that need a decision', 'Sources'],
        summary: 'All eight records were checked. Seven meet the checklist. One is waiting for sign-off, and the register total differs from the business note by 175.',
        cols: ['Item', 'Finding', 'Source'], hl: 1, rows: [['Records checked', 'Eight records against the checklist', 'Register'], ['Total value', 'Register 12,950; note says 13,125', 'Register, note'], ['Sign-offs', 'One record has no sign-off yet', 'Checklist'], ['Owners', 'Every record has an owner by role', 'Register']] },
      { type: 'excel', name: 'Review list', cap: 'What needs a person, first', title: 'Items for review this month', tabs: ['Review', 'Register', 'Sources'], hl: 0,
        cols: ['Item', 'Finding', 'Owner', 'Status'], rows: [['Total value', 'Differs from the note', fit(who, 26), '!Open'], ['Record 6', 'Sign-off missing', fit(role, 26), '!Open'], ['Records 1 to 5', 'Meet the checklist', fit(role, 26), '+Done'], ['Records 7 and 8', 'Meet the checklist', fit(role, 26), '+Done'], ['Owners', 'All named by role', fit(role, 26), '~Check']] },
      { type: 'word', name: 'Note to reviewer' },
    ],
    send: { subject: fit(`This month's ${f.output}, for review`, 62) }, result_line: 'Ready for review, nothing missed',
    pills: ['Every figure sourced', 'Gaps found first', 'Person decides'],
  };
  const narration = [
    { beat: 'today', text: `Every month the ${lowerFirst(role)} gathers the records and checks each one by hand.` },
    { beat: 'pain', text: 'Problems surface at the last minute, when the review is already waiting.' },
    { beat: 'ask', text: `Now they ask Cowork to prepare the ${f.output} from the files they already have.` },
    { beat: 'reading', text: 'Cowork reads the register, the checklist and the note from the business.' },
    { beat: 'working', text: 'It checks every record against the rules and ties out the totals.' },
    { beat: 'reply', text: 'All eight records are accounted for, with the actions ready for review.' },
    { beat: 'output', text: 'The draft and the review list are ready, every figure traced to its source.' },
    { beat: 'decide', text: `The ${lowerFirst(who)} reviews and decides; nothing is sent without them.` },
    { beat: 'result', text: !known ? 'Measure accepted work and credits used in the pilot.' : 'from' in result ? `${upperFirst(lead.name)}: the pilot will test moving from ${result.from} to ${result.to}.` : `${upperFirst(lead.name)}: test the ${gain} target in the pilot.` },
  ];
  return {
    title: fit(`${upperFirst(f.output)}, checked and ready`, 60),
    premise: `It is the last week of the month and the ${lowerFirst(role)} must have the ${f.output} ready for the ${lowerFirst(who)}. The files are in place; the question is whether anything has been missed.`,
    persona: role, documents, steps,
    meeting: {
      why: fit(`The ${lowerFirst(role)} needs the ${f.output} before this month's review so the ${lowerFirst(who)} can decide on time.`, 180),
      method: 'A chat can explain one item. The skill applies the checklist to every row, reconciles the totals and prepares the same hand-off each month.',
      result: fit(steps[0].shows, 200),
      decision: fit(`The ${lowerFirst(who)} reviews the draft and decides what to release. Nothing has been sent.`, 160),
    },
    flaw: { document: register, what: 'The register totals 12,950; the business note says 13,125, and record 6 has no sign-off.', step: 2, catch: 'Cowork flags the mismatch and the missing sign-off; point out that a person would have found them in the review.' },
    film, narration,
    ...flowFor(w, film.steps.length, film.today.length),
  };
}

/**
 * The film's place in the workshop's process maps, as a model gives it: the to-be steps in three to five stages of neighbouring steps, the
 * film's steps spread over all but the last stage (where the person decides), and act one's four steps spread over the as-is steps.
 */
function flowFor(w: Workshop, steps: number, today: number) {
  const toBe = w.toBe?.nodes ?? [];
  const asIs = w.asIs?.nodes ?? [];
  if (toBe.length < 3) return {};
  const k = Math.min(5, Math.max(3, Math.ceil(toBe.length / 3)));
  const chunks = Array.from({ length: k }, (_, i) => toBe.slice(Math.floor((i * toBe.length) / k), Math.floor(((i + 1) * toBe.length) / k))).filter((c) => c.length);
  const who = (c: typeof toBe) => (c.some((n) => n.kind === 'skill' || n.kind === 'workiq') ? 'agent'
    : c.some((n) => n.kind === 'user' || n.kind === 'decision') ? 'person' : c.some((n) => n.kind === 'mcp' || n.kind === 'connector') ? 'system' : 'agent');
  const flow = chunks.map((c) => ({ label: fit(c[0].label, 28), who: who(c), nodes: c.map((n) => n.id) }));
  const m = flow.length;
  return {
    flow,
    step_stages: Array.from({ length: steps }, (_, i) => 1 + Math.floor((i * Math.max(1, m - 1)) / steps)),
    decide_stage: m,
    ...(asIs.length >= 2 ? { today_nodes: Array.from({ length: today }, (_, j) => asIs[Math.round((j * (asIs.length - 1)) / Math.max(1, today - 1))].id) } : {}),
  };
}

/** The demo design in place of a model's run. */
export async function demoKitRun(run: DemoRun, { workshop, documents }: Input): Promise<void> {
  await saved(run, 'save_demo', kitFor(workshop, documents));
}
