import type { DemoRun } from '../copilot/demo';
import type { Diagnosis, Workshop } from '../model';
import { caseFor, figText, unitOf } from './case';
import { asIsDiagram, type DiagramOut, toBeDiagram } from './diagrams';
import { type Doc, type Facts, factsOf, FREQUENCY_WORDS } from './facts';
import { type Plan, planSkills, type SystemPlan, systemsOf } from './plan';
import { saved } from './script';
import { clean, fit, listText, lowerFirst, sentencesOf, theList, upperFirst } from './text';

type Input = { workshop: Workshop; documents: Doc[]; scope?: 'today' | 'design' | 'all' };

/** A plan as save_skills takes it: the canvas is the person's number for it, counted from one. */
const skillArgs = (p: Plan) => ({ ...p, ...(p.canvas !== undefined ? { canvas: p.canvas + 1 } : {}) });

/** Why the first skill takes this part of the work, and the smaller part it could take on instead. */
function choiceFor(f: Facts) {
  const moves = f.measure ? lowerFirst(f.measure.name) : `the time each ${f.item} takes`;
  const sources = f.sources.length ? theList(f.sources.slice(0, 3)) : 'the sources';
  const who = lowerFirst(f.reviewer === 'reviewer' ? f.persona : f.reviewer);
  return {
    why: fit(`It moves ${moves}, and it is simple to build: it reads ${sources} and drafts one ${f.output} to review.`, 290),
    alternatives: [{
      title: 'Check before review',
      job: fit(`Check each ${f.item} against its sources before the ${who} sees it.`, 290),
      why: 'It is quicker to build, but the gathering stays by hand.',
    }],
  };
}

/** Today's steps with where each comes from: the task canvas step it was drawn from, in the canvas's own words. */
function sourcedFor(d: DiagramOut, f: Facts) {
  return {
    ...d,
    nodes: d.nodes.map((n) => {
      const c = n.detail ? f.canvases.find((x) => (x.steps ?? []).some((s) => clean(s) === n.detail)) : undefined;
      return c ? { ...n, source: `Task canvas "${clean(c.title)}"`, quote: fit(n.detail!, 200) } : n;
    }),
  };
}

/**
 * What the evidence says about each idea the seller expected, from the words it shares with the evidence: most of them there is a yes,
 * some a partly, none a no. A first view for the seller to check, as the model's would be.
 */
export function verdictsFor(f: Facts, ideas: string[]) {
  const docs = [...f.docs.map((d) => ({ name: d.name, text: d.text.toLowerCase() })),
    { name: 'Notes from the room', text: f.notes.toLowerCase() },
    ...f.canvases.map((c) => ({ name: `Task canvas "${clean(c.title)}"`, text: [c.title, ...(c.steps ?? []), ...(c.sources ?? []), c.output ?? ''].join('\n').toLowerCase() }))];
  const all = docs.map((d) => d.text).join('\n');
  return {
    verdicts: ideas.map((idea) => {
      const words = [...new Set(idea.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])];
      const share = words.length ? words.filter((w) => all.includes(w)).length / words.length : 0;
      const verdict = share >= 0.6 ? 'yes' as const : share >= 0.3 ? 'partly' as const : 'no' as const;
      const where = verdict === 'no' ? undefined : docs.find((d) => words.filter((w) => d.text.includes(w)).length >= Math.ceil(words.length / 2));
      return {
        idea, verdict,
        why: verdict === 'yes' ? 'The evidence describes this in its own words.' : verdict === 'partly' ? 'The evidence shows part of this, not all of it.' : 'Nothing in the evidence shows this yet.',
        ...(where ? { evidence: where.name } : {}),
        effect: verdict === 'no' ? 'Do not build the new way on it until the customer confirms it.' : 'The new way can build on it.',
      };
    }),
  };
}

/** What the new way changes for each of today's problems, by its id: the change the facts give for a problem of the same title, else the first's. */
function changesFor(d: ReturnType<typeof diagnosisFor>, today: Diagnosis) {
  return {
    problems: today.problems.map((p, i) => {
      const c = d.problems.find((x) => x.title === p.title) ?? d.problems[i % d.problems.length]!;
      return { id: p.id, redesign: c.redesign, change: c.change, outcomes: c.outcomes };
    }),
    practices: (today.practices ?? []).map((g) => ({ id: g.id, change: 'Cowork follows the practice in every draft. The person checks it at review.' })),
    human: d.human, controls: d.controls,
  };
}

/** The summary a first analysis would give: what the work is, what it measures, what the evidence is, and which systems it needs. */
export function summaryFor(f: Facts, plans: Plan[], systems: SystemPlan[]) {
  const role = lowerFirst(f.persona);
  const m = f.measure;
  const unit = m ? unitOf(m.unit, m.name) : 'number';
  const sources = theList(f.sources.slice(0, 4));
  const figure = (v: number | undefined) => (v === undefined ? undefined : figText(v, unit, f.currency));
  const measureLine = m && m.baseline !== undefined && m.target !== undefined
    ? ` The measure the team watches is ${lowerFirst(m.name)}: ${figure(m.baseline)} today, with a target of ${figure(m.target)}.` : '';
  const headline = fit(f.canvases.length
    ? `At ${f.customer}, the ${lowerFirst(f.process)} work depends on the ${role} assembling each ${f.item} by hand from ${sources || 'several places'}.${measureLine} An agent helps most by gathering the sources, drafting the ${f.output} and flagging gaps and conflicts, so people review and decide rather than assemble.`
    : `At ${f.customer}, the ${lowerFirst(f.process)} work is assembled by hand from several places before anyone can review it. An agent helps most by gathering the sources, drafting the ${f.output} and flagging gaps and conflicts, so people review and decide rather than assemble.`, 590);

  const bullets: string[] = [];
  for (const c of f.canvases.slice(0, 2)) {
    const steps = (c.steps ?? []).map(clean).filter(Boolean);
    const walk = steps.length > 2 ? `works through ${steps.length} steps, from "${lowerFirst(steps[0]!)}" to "${lowerFirst(steps[steps.length - 1]!)}"` : steps.length ? `works through ${listText(steps.map((s) => `"${lowerFirst(s)}"`))}` : 'does the work by hand';
    bullets.push(`The task, as the team described it (task canvas "${c.title}"): the ${lowerFirst(clean(c.persona_role))} ${walk}${c.output ? ` and produces ${c.output}` : ''}.`);
  }
  if (m) {
    const stated = [m.baseline !== undefined ? `${figure(m.baseline)} today` : '', m.target !== undefined ? `a target of ${figure(m.target)}` : ''].filter(Boolean);
    bullets.push(`Measure: ${lowerFirst(m.name)}${stated.length ? ` is ${stated.join(', with ')}` : ' has no figures yet'}${m.basis ? ` (${lowerFirst(clean(m.basis).replace(/[.]+$/, ''))})` : ''}.`);
  }
  const main = f.canvases[0];
  if (main?.runners || main?.frequency) {
    bullets.push(`Scale: ${main.runners ? `${main.runners} people run it` : 'it is run'}${main.frequency ? ` ${FREQUENCY_WORDS[main.frequency]}` : ''}${main.designers ? ` and ${main.designers} design it` : ''}, which suits a skill that a few people design and many people run.`);
  }
  if (f.sources.length) bullets.push(`The work draws on ${sources}. Where sources disagree, the skills show both values with their sources and do not choose.`);
  bullets.push(systems.length
    ? `${listText(systems.map((s) => s.system))} ${systems.length > 1 ? 'are systems' : 'is a system'} of record outside Microsoft 365, so ${systems.length} MCP ${systems.length > 1 ? 'servers' : 'server'} (${listText(systems.flatMap((s) => s.tools.map((t) => t.name)).slice(0, 4))}) ${systems.length > 1 ? 'are' : 'is'} proposed; everything else uses built-in Cowork and Work IQ capabilities.`
    : 'No MCP server is needed: files, mail, calendar and Teams are all reachable through Work IQ and Cowork.');
  if (f.docs.length) {
    bullets.push(`Evidence read: ${listText(f.docs.slice(0, 4).map((d) => d.name))}${f.docs.length > 4 ? ` and ${f.docs.length - 4} more` : ''}.${f.brief ? ' The solution brief was read for the skills.' : ''}`);
  }
  const note = sentencesOf(f.notes).find((s) => s.length > 30);
  if (note) bullets.push(`From the notes: ${fit(note, 300)}`);
  if (bullets.length < 3) bullets.push('The evidence gives few figures yet, so the case rests on labelled assumptions to be replaced by the pilot baseline.');
  return { headline, bullets: bullets.slice(0, 6), questions: [], builtins: [...new Set(plans.flatMap((p) => p.builtins))] };
}

/** The story of the main task for a talk track: today's steps, the steps with Cowork, and the number it moves. */
export function storyFor(f: Facts, plans: Plan[], systems: SystemPlan[]) {
  const main = f.canvases[0];
  const m = f.measure;
  const role = lowerFirst(f.persona);
  const steps = (main?.steps ?? []).map(clean).filter(Boolean).slice(0, 8);
  const summary = summaryFor(f, plans, systems);
  const tools = listText(systems.flatMap((s) => s.tools.map((t) => t.name)).slice(0, 3));
  return {
    headline: summary.headline,
    bullets: summary.bullets.slice(0, 4),
    title: fit(clean(main?.title ?? f.process), 120),
    persona_role: f.persona,
    today_steps: steps.length ? steps : [`Receive the ${f.item} request`, 'Gather the information from several places', 'Check it against the sources', `Draft the ${f.output}`, 'Send it for review and make the changes'],
    cowork_steps: [
      `Cowork finds and reads ${f.sources.length ? theList(f.sources.slice(0, 4)) : 'the sources the request names'}`,
      ...(systems.length ? [`Cowork looks up the records in ${listText(systems.map((s) => s.system))} with ${tools}`] : []),
      'Cowork checks the sources against each other and marks every gap and conflict',
      `Cowork drafts the ${f.output} with each figure traced to its source`,
      `The ${role} reviews the draft and the flags, then decides`,
    ],
    benefit: m ? {
      measure: m.name, ...(m.unit ? { unit: m.unit } : {}), ...(m.baseline !== undefined ? { baseline: m.baseline } : {}),
      ...(m.target !== undefined ? { target: m.target } : {}), ...(m.basis ? { basis: m.basis } : {}),
    } : null,
  };
}

/**
 * An analysis in place of a model, for the scope the run asks for (the tools it offers): today (the summary, today's process with where each
 * step comes from, and its problems), design (what changes for each of today's problems, the process with Cowork, the case, the skills and
 * the tools) or all of it; and what the evidence says about the seller's ideas when there are any.
 */
export async function demoAnalysis(run: DemoRun, { workshop, documents, scope = 'all' }: Input): Promise<void> {
  const f = factsOf(workshop, documents);
  const systems = systemsOf(f);
  const plans = planSkills(f, systems, workshop.suggestions.filter((s) => s.origin === 'person'));
  const outcomeCase = caseFor(f, plans, systems);
  const asIs = sourcedFor(asIsDiagram(f), f);
  const diagnosis = diagnosisFor(f, asIs, outcomeCase);
  if (scope !== 'design') {
    await saved(run, 'save_summary', summaryFor(f, plans, systems));
    await saved(run, 'save_as_is', asIs);
  }
  await saved(run, 'save_diagnosis', scope === 'design' && workshop.diagnosis?.problems.length ? changesFor(diagnosis, workshop.diagnosis) : diagnosis);
  if (scope !== 'today') {
    await saved(run, 'save_to_be', toBeDiagram(plans, systems));
    await saved(run, 'save_case', outcomeCase);
    await saved(run, 'save_skills', { skills: plans.map((p, i) => ({ ...skillArgs(p), ...(i === 0 ? choiceFor(f) : {}) })) });
    await saved(run, 'save_tools', { systems });
  }
  if (run.tools.has('save_verdicts')) await saved(run, 'save_verdicts', verdictsFor(f, workshop.brief?.expect ?? []));
}

/**
 * The diagnosis a first analysis would give from the facts alone: the assembling by hand, the send-backs and the waiting, each
 * marked for how firmly it stands (the person's own words where the canvases or notes give them, otherwise a hypothesis to
 * confirm), with what the redesign does about it and the case outcomes it moves.
 */
export function diagnosisFor(f: Facts, asIs: { nodes: { label: string; kind?: string }[] }, outcomeCase: Record<string, unknown>) {
  const names = ((outcomeCase.outcomes as { name: string }[] | undefined) ?? []).map((o) => o.name);
  const steps = asIs.nodes.filter((n) => n.kind !== 'file').map((n) => n.label);
  const first = steps.slice(0, 2), middle = steps.slice(1, 4), last = steps.slice(-2);
  const stated = f.canvases.length > 0;
  const who = lowerFirst(f.reviewer === 'reviewer' ? f.persona : f.reviewer);
  const sources = f.sources.length ? theList(f.sources.slice(0, 4)) : 'several places';
  return {
    outcome: fit(`Every ${f.item} reaches review complete and on time, so ${f.customer} decides when the business needs it.`, 290),
    problems: [
      {
        kind: 'searching', title: fit(`Each ${f.item} starts with looking for the same information again`, 150), steps: first,
        evidence: stated
          ? { class: 'statement', text: fit(`The task canvas describes gathering ${sources} by hand for every ${f.item}.`, 390), source: `Task canvas "${f.canvases[0]!.title}"` }
          : { class: 'hypothesis', text: fit(`The evidence describes assembling each ${f.item} from ${sources}.`, 390) },
        cause: 'The sources live in different places and nothing brings them together.',
        redesign: 'delegate', change: fit(`The agent gathers ${sources} the moment the request arrives and traces every figure to its source.`, 390),
        outcomes: names.slice(0, 2),
      },
      {
        kind: 'rework', title: fit(`${upperFirst(f.items)} come back from review for missing or untraceable figures`, 150), steps: last,
        evidence: { class: 'hypothesis', text: fit(`The review step sends work back when a source is missing; how often is not in the evidence.`, 390) },
        cause: 'Nobody checks the pack against its sources before the review.',
        redesign: 'prevent', change: fit(`The agent checks every figure and statement against its source before the ${who} sees it, so the send-back is prevented rather than handled faster.`, 390),
        outcomes: names.slice(2, 3).length ? names.slice(2, 3) : names.slice(0, 1),
        question: fit(`How many ${f.items} a month are sent back, and for what reasons?`, 290),
      },
      {
        kind: 'waiting', title: fit(`Review cannot start until the whole ${f.item} is assembled`, 150), steps: middle,
        evidence: { class: 'hypothesis', text: 'The steps run one after another, so the slowest source sets the pace.' },
        redesign: 'remove', change: 'The wait for assembly goes: the agent drafts from what it found and marks the gaps, so review starts the same day.',
        outcomes: names.slice(0, 1),
      },
    ],
    human: [fit(`The ${who} decides; the agent never sends, approves or publishes.`, 230)],
    controls: [
      fit(`The ${who} owns the first-review acceptance rate; below the target for two weeks running, the skill's checks are reviewed.`, 290),
      'Evaluation cases with a planted missing source and an untraceable figure are run before every new version of the skill.',
      'The run record of every run lists the sources read and the flags raised, so the pilot measures the change instead of estimating it.',
    ],
  };
}

/** A quick analysis in place of a model: the storyline, at most three skills (one for each task canvas), and the systems named. */
export async function demoQuick(run: DemoRun, { workshop, documents }: Input): Promise<void> {
  const f = factsOf(workshop, documents);
  const systems = systemsOf(f);
  // A quick look names its skills from the task canvases alone.
  const plans = planSkills({ ...f, brief: undefined }, systems, [], 3);
  await saved(run, 'save_storyline', storyFor(f, plans, systems));
  await saved(run, 'save_skills', { skills: plans.map(skillArgs) });
  await saved(run, 'save_tools', { systems });
}
