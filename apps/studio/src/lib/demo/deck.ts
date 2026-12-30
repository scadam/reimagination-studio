import type { DemoRun } from '../copilot/demo';
import { normaliseCase } from '../case';
import { type Fmt, kpi, movement } from '../case/explain';
import { tFor } from '../i18n/catalogs';
import { readDemoServer } from '../mcp/servers';
import { DECK_NOTES, inPlugin, isPreWorkshop, type DeckNote, type Workshop } from '../model';
import { isReferenceEvidence } from '../scenarios/views';
import { type Doc, type Facts, factsOf, FREQUENCY_WORDS } from './facts';
import { outName } from './plan';
import { saved } from './script';
import { fit, listText, lowerFirst, sentencesOf, theList, upperFirst } from './text';

type Input = { workshop: Workshop; documents: Doc[] };

/** A line the team might say about the work, long enough to carry meaning and short enough for a slide, with no markup in it. */
const CUE = /\b(?:we|our|takes?|hours?|days?|manual(?:ly)?|by hand|chas\w+|wait\w*|late|spen[dt]|struggl\w+|rework|re-?key\w*)\b/i;
function quotesOf(w: Workshop, docs: Doc[]): { quote: string; source: string }[] {
  const from = [{ text: w.notes, source: 'Workshop notes' }, ...docs.filter((d) => !['solution_brief', 'mcp_specification', 'task_canvas'].includes(d.kind ?? '')).map((d) => ({ text: d.text, source: d.name }))];
  const found: { quote: string; source: string }[] = [];
  for (const { text, source } of from) {
    for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) {
      const s = raw.replace(/^[-•\d.)\s]+/, '').trim();
      if (s.length >= 30 && s.length <= 140 && CUE.test(s) && !/[*_`|#<>[\]]/.test(s) && !found.some((q) => q.quote === s)) found.push({ quote: s, source });
    }
  }
  return found.slice(0, 3);
}

/** A real reference to use in a demo prompt: one the evidence names, else the first record of a demo server already built. */
async function sampleOf(w: Workshop, docs: Doc[]): Promise<string | undefined> {
  const text = docs.filter((d) => d.kind !== 'mcp_specification').map((d) => d.text).join('\n');
  const named = /\b[A-Z]{2,6}-\d{3,8}\b/.exec(text)?.[0];
  if (named) return named;
  for (const s of w.servers) {
    const server = s.token ? await readDemoServer(s.token).catch(() => null) : null;
    const row = Object.values(server?.seed ?? {})[0]?.[0];
    const id = row ? Object.values(row).find((v) => typeof v === 'string' && /^[A-Z]{2,6}-\d{3,8}$/.test(v)) : undefined;
    if (typeof id === 'string') return id;
  }
  return undefined;
}

/** The first clause of a job — what it does and for whom — short enough for a slide. */
function gist(job: string, max: number): string {
  const first = sentencesOf(job)[0] ?? job;
  if (first.length <= max) return first;
  const stops = [', ', ' from ', ' so that ', ' using ', ' with ', ' and marks'].map((s) => first.indexOf(s, 25)).filter((i) => i > 0 && i <= max);
  return stops.length ? `${first.slice(0, Math.min(...stops))}.` : fit(first, max);
}

/** A line that fits in `max` characters whole: the first of the candidates that does, else the last one cut at a word. */
const whole = (max: number, ...candidates: string[]) => {
  const options = candidates.filter(Boolean);
  return options.find((c) => c.length <= max) ?? fit(options[options.length - 1] ?? '', max);
};

/**
 * The deck's story in demo mode, written in English from the workshop's facts and case without a model: the titles, what we heard (in the
 * team's own words where the evidence has them), today and with the agent, the demo steps, the way forward and the speaker notes.
 */
export function storyFor(w: Workshop, docs: Doc[], sample?: string) {
  const f: Facts = factsOf(w, docs);
  const c = w.case ? normaliseCase(w.case) : undefined;
  const fmt: Fmt = { t: tFor('en-GB'), locale: 'en-GB', currency: c?.currency ?? f.currency };
  const lead = c?.outcomes.find((o) => o.headline) ?? c?.outcomes[0];
  const role = lowerFirst(f.persona);
  const who = lowerFirst(f.reviewer === 'reviewer' ? f.persona : f.reviewer);
  const main = f.canvases[0];
  const routed = w.suggestions.filter((s) => inPlugin(s.routing));
  const plugin = routed.length ? routed : w.suggestions;
  const lane = plugin[0];
  const servers = w.servers.filter((s) => s.toolNames.length);
  const toolNames = servers.length ? servers.flatMap((s) => s.toolNames) : w.toolNeeds.flatMap((n) => n.tools.map((t) => t.name));
  const readTool = servers.flatMap((s) => s.tools ?? []).find((t) => t.readOnly !== false)?.name ?? toolNames[0];
  const writeTool = servers.flatMap((s) => s.tools ?? []).find((t) => t.readOnly === false)?.name ?? w.toolNeeds.flatMap((n) => n.tools).find((t) => !t.readOnly)?.name;
  const views = servers.flatMap((s) => s.views ?? []);
  const system = servers[0]?.system ?? w.toolNeeds[0]?.system;
  const example = isPreWorkshop(w);
  const quotes = quotesOf(w, docs.filter((d) => !isReferenceEvidence(d.name)));
  const known = (name: string | undefined) => (name && (toolNames.includes(name) || (w.summary?.builtins ?? []).includes(name) || plugin.some((s) => s.builtins.includes(name))) ? name : undefined);
  const given = f.measure;
  // A figure the team gave is worth showing as heard, even when it is to be confirmed; one the analysis assumed is not.
  const heardFigure = (fig: { value: number | null; basis: string } | undefined, said: number | undefined) =>
    fig !== undefined && fig.value !== null && (fig.basis !== 'assumption' || (said !== undefined && said === fig.value));
  const hasBaseline = Boolean(lead && heardFigure(lead.baseline, given?.baseline));
  const hasTarget = Boolean(lead && heardFigure(lead.target, given?.target));
  const stated = hasBaseline && hasTarget;
  const todayText = lead && hasBaseline ? `${lead.name}: ${kpi(lead.baseline.value!, lead.unit, fmt)} today` : undefined;
  const movementText = lead && stated ? `${lead.name}: ${movement(lead, fmt)}` : '';
  const topic = lowerFirst(lead?.name ?? f.process);
  const stepsCount = (main?.steps ?? []).length;

  const heard = [
    f.sources.length
      ? { headline: 'The work crosses several sources', detail: whole(140, `The ${role} pulls ${theList(f.sources.slice(0, 3))} together by hand for each ${f.item}.`, `The ${role} pulls ${theList(f.sources.slice(0, 2))} together by hand.`, `The ${role} pulls the sources together by hand.`) }
      : { headline: 'The work is assembled by hand', detail: whole(140, `The ${role} gathers the information for each ${f.item} from several places before anyone can review it.`, `The ${role} gathers the information from several places by hand.`) },
    lead && hasBaseline
      ? {
        headline: 'One number to move',
        detail: fit(`${upperFirst(lead.name)} is ${kpi(lead.baseline.value!, lead.unit, fmt)} today; ${hasTarget ? `the target is ${kpi(lead.target.value!, lead.unit, fmt)}` : 'the pilot sets the target'}.`, 140),
      }
      : { headline: 'No agreed number yet', detail: 'The pilot records a baseline before any claim is made.' },
    main?.runners
      ? { headline: 'Run by many, designed by few', detail: fit(`${main.runners} people run it${f.frequency ? ` ${FREQUENCY_WORDS[f.frequency]}` : ''}${main.designers ? `; ${main.designers} design it, so one skill can serve them all` : ''}.`, 140) }
      : { headline: 'Review is where the value is', detail: fit(`The ${who} should spend the time reviewing and deciding, not assembling.`, 140) },
  ].map((h, i) => ({ ...h, headline: fit(h.headline, 50), ...(quotes[i] ? { quote: quotes[i]!.quote, source: quotes[i]!.source } : {}) }));

  const tryIt = (text: string) => fit(`${text}${sample ? ` Use ${sample}.` : ''} Show me the plan first.`, 220);
  const demo = [
    {
      title: 'Ask for the first draft', say: tryIt(`Prepare the ${lane ? outName(lane) : f.output} for ${f.customer}.`),
      shows: 'The plan: sources found, sources missing and the checks to apply', skill: lane?.name, tool: known('SearchM365'),
    },
    ...(system && readTool ? [{
      title: fit(`Look up ${system}`, 36), say: fit(`Check the records in ${system}${sample ? ` for ${sample}` : ''} and tell me what you find.`, 220), shows: fit(`Records from ${system}, with their status and due date`, 110),
      skill: lane?.name, tool: known(readTool), view: views.find((v) => v.tool === readTool)?.title,
    }] : []),
    { title: 'Review the draft', say: 'Show me the draft and the flags.', shows: 'Every statement traced to its source; gaps and conflicts marked', skill: lane?.name, tool: known('Word') },
    ...(writeTool ? [{
      title: 'Decide, then record', say: fit(`I have reviewed it. Record the outcome${sample ? ` for ${sample}` : ''}.`, 220), shows: `The ${who} confirms before anything is written`, skill: lane?.name, tool: known(writeTool),
    }] : []),
    { title: 'Check the run record', say: 'Write the run record.', shows: 'Credits per item and the outcome fields for the pilot', skill: lane?.name, tool: known('Excel') },
  ].slice(0, 5).map((d) => ({ ...d, title: fit(d.title, 36), shows: fit(d.shows, 110) }));

  const notes: Record<DeckNote, string> = {
    cover: example ? `This is an illustrative ${lowerFirst(f.process)} demo using synthetic files. Ask whether ${topic} matters to this team.`
      : `Welcome the audience and say that the deck is built from what ${f.customer} told us about ${lowerFirst(f.process)}, not from a product tour. State the outcome the team answers for: ${topic}. Move on to what we heard.`,
    heard: example ? 'These are hypotheses. Ask which steps, documents and checks the customer would change.'
      : 'Read the three points in the order shown and, where a quote is given, read it word for word. Point out that each comes from the team\'s own material. The transition is the question of what changes if the effort goes into deciding rather than assembling.',
    outcome: `State why the headline outcome matters to the business${stated && c?.headline ? `: ${c.headline}` : '.'} Make clear that time saved is only the means; the outcome is what the budget owner answers for.`,
    outcomes: `Walk the value map from goal to measure. ${c ? `${c.outcomes.length} outcomes are shown, with ${lowerFirst(lead?.name ?? 'the headline')} as the headline.` : 'The outcomes are shown with their measures.'} Say which figures come from the team and which are labelled assumptions to be replaced in the pilot baseline.`,
    cost: `Point at the cost for each ${f.item} and at the return shown on the slide. State that every figure is a planning estimate to be measured in the pilot, that the money counted is after a risk adjustment, and that the time freed is capacity, not a saving.`,
    video: 'Play the short movie of the transformed process. It tells the same work as the next two slides as a story. Pause at the review step and say that the people decide.',
    today: `Describe today's process as the team described it${stepsCount ? `: ${stepsCount} steps, mostly done by hand` : ''}. Point at where the effort goes and at the wait before review. The transition is the same work with the agent.`,
    agent: 'Describe the same work with the agent. Point at the skill steps, the Work IQ calls and the points where a person reviews and decides. Say that nothing is sent or approved without a named person.',
    architecture: `Show how it works: ${plugin.length} ${plugin.length === 1 ? 'skill' : 'skills'} in the plugin and Work IQ for Microsoft 365 content${system ? `, with ${system} reached through MCP tools` : ''}. Say what is built in and what is a connector.`,
    skills: `List the skills in the plugin: ${listText(plugin.slice(0, 4).map((s) => s.name))}. For each, say who asks for it and what it produces. Keep to the skills on the slide.`,
    apps: views.length ? `Point at where people choose, review or see results. The views are ${listText(views.slice(0, 3).map((v) => v.title))}. Say which step opens each one.` : 'No interactive views are proposed for this plugin. Say that the skills work through chat and the documents they produce.',
    demo: 'Run the demo in the order shown, using the prompts on the slide. Let the audience see the skill ask for the plan first. At each step name what happens and who decides. If a step fails, move to the next and return to it.',
    next: 'Propose the three steps from the demo to a proof of concept. Name who does what and when, and agree the measure to be recorded. Ask for the decision on who will run the pilot.',
  };

  const short = `For the ${role}, the outcome is every ${f.item} ready for review sooner`;
  return {
    title: fit(movementText.length > 0 && movementText.length <= 60 ? movementText : given && lead ? lead.name : `${upperFirst(f.process)}, with an agent`, 60),
    subtitle: fit(example ? `For the ${role}: ${f.output} with sources and next steps` : `For the ${role}: ${f.items} ready for review, not assembled by hand`, 120),
    problem: 'The effort goes into assembling, not deciding',
    heard,
    outcome: whole(160, stated ? c?.headline ?? '' : '', `Decisions on ${f.items} come when the business needs them, not when the paperwork is finished.`),
    investTitle: short.length <= 70 ? short : fit(`The outcome: ${f.items} ready for review sooner`, 70),
    todayTitle: 'Today the work is assembled by hand',
    today: [
      stepsCount && f.sources.length ? `${stepsCount} steps across ${f.sources.length} sources, mostly by hand` : 'Information is gathered by hand from several places',
      `Review starts only when the whole ${f.item} is assembled`,
      todayText ?? 'Few figures exist yet to show how long the work takes',
    ].map((l) => fit(l, 90)),
    agentTitle: 'With the agent, people review and decide',
    withAgent: [
      f.sources.length ? whole(90, `Gathers ${theList(f.sources.slice(0, 3))}`, `Gathers ${theList(f.sources.slice(0, 2))}`, 'Gathers the sources from Microsoft 365') : 'Gathers the sources from Microsoft 365',
      `Drafts the ${f.output}, marking every gap and conflict`,
      `The ${who} reviews and decides; nothing is sent for them`,
    ].map((l) => fit(l, 90)),
    skills: plugin.map((s) => ({ name: s.name, summary: gist(s.job, 110) })),
    demo,
    next: [
      { title: 'Set the baseline', detail: whole(120, `The ${role} times ten recent ${f.items} to set the baseline${lead ? ` for ${lowerFirst(lead.name)}` : ''}, in weeks 1 and 2.`, `The ${role} times ten recent ${f.items} to set the baseline, in weeks 1 and 2.`) },
      { title: 'Run a four-week pilot', detail: fit(`One team runs the skill on live work and the ${who} reviews every ${f.item}, in weeks 3 to 6.`, 120) },
      { title: 'Decide with the budget owner', detail: fit(`${f.owner ?? 'The budget owner'} reviews the measured results and decides whether to scale, in week 7.`, 120) },
    ],
    notes: Object.fromEntries(DECK_NOTES.map((k) => [k, notes[k]])) as Record<DeckNote, string>,
  };
}

/** The deck's story in place of a model: what we heard, the outcome, today and with the agent, the demo and the way forward. */
export async function demoDeckStory(run: DemoRun, { workshop, documents }: Input): Promise<void> {
  await saved(run, 'save_story', storyFor(workshop, documents, await sampleOf(workshop, documents)));
}
