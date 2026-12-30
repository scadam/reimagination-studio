import type { SkillSuggestion, TaskCanvas, ToolNeed } from '../model';
import { briefSkills, type Facts, itemOf, reviewerOf } from './facts';
import { clean, fit, kebab, listText, lowerFirst, sentence, sentencesOf, singular, theList, third, titleOf, upperFirst } from './text';

/** A planned skill as a scripted run proposes it: a skill suggestion without its id. */
export type Plan = Omit<SkillSuggestion, 'id'>;
/** One tool proposed for a system of record: its name, what it does, whether it only reads, and any MCP App it opens. */
export type ToolPlan = ToolNeed['tools'][number];
/** A system of record as a scripted run proposes it: why the skills need it, the no-build alternative and its tools. */
export type SystemPlan = Omit<ToolNeed, 'id'>;
type Step = Plan['steps'][number];

const CREATE_VERBS = new Set(['create', 'add', 'register', 'raise', 'submit', 'book', 'reserve', 'schedule', 'notify']);
const UPDATE_VERBS = new Set(['update', 'set', 'change', 'amend', 'edit', 'assign', 'mark', 'move', 'reschedule']);
const ACTION_VERBS = new Set(['send', 'cancel', 'approve', 'reject', 'release', 'confirm', 'resolve', 'close', 'complete', 'escalate', 'delete', 'remove', 'publish', 'archive', 'restore']);
const GET_VERBS = new Set(['get', 'read', 'fetch', 'show', 'open', 'view', 'describe', 'retrieve', 'load', 'inspect']);
const AGGREGATE_VERBS = new Set(['summarise', 'summarize', 'count', 'total', 'report', 'stats', 'metrics', 'aggregate', 'overview', 'dashboard', 'tally', 'rank']);

/** The operation a demo server's tool performs: a search, one record by reference, a count, or a create, an update or another action. */
export type ToolKind = 'search' | 'get' | 'aggregate' | 'create' | 'update' | 'action';
/** The verb a tool name starts with: "search_at_risk_orders" is "search". */
export const verbOf = (name: string) => name.split('_')[0] ?? '';
/** What a tool name is about: "search_at_risk_orders" is "at risk orders". */
export const nounOf = (name: string) => name.split('_').slice(1).join(' ');
/** A tool that changes something in a system of record, by the verb its name starts with. */
export const isWrite = (name: string) => [CREATE_VERBS, UPDATE_VERBS, ACTION_VERBS].some((verbs) => verbs.has(verbOf(name)));

/** How the demo server runs a tool: the operation its name and read-only flag imply. */
export function kindOf(name: string, readOnly: boolean): ToolKind {
  const verb = verbOf(name);
  if (!readOnly) return CREATE_VERBS.has(verb) ? 'create' : UPDATE_VERBS.has(verb) ? 'update' : 'action';
  return AGGREGATE_VERBS.has(verb) ? 'aggregate' : GET_VERBS.has(verb) ? 'get' : 'search';
}

/** "a" or "an" for a word, by how it sounds: "an order", but "a user" and "a one-off". */
export const article = (word: string) => (/^(?:uni|use|usu|uti|eu|one)/i.test(word) ? 'a' : /^[aeiou]/i.test(word) ? 'an' : 'a');
/** What a skill produces, as a phrase: "Due diligence pack (Word), saved for review" is "due diligence pack". */
export const outName = (p: Pick<Plan, 'outputs' | 'title'>) => lowerFirst(clean(p.outputs[0] ?? p.title).split(' (')[0]!.split(', ')[0]!);
/** "at risk orders" as "at risk order". */
export const oneOf = (noun: string) => (noun ? noun.split(' ').map((w, i, all) => (i === all.length - 1 ? singular(w) : w)).join(' ') : 'record');

/** What a tool does, in the words an analysis would use when the evidence gives none. */
export function describeTool(name: string, system: string, readOnly = !isWrite(name)): string {
  const noun = nounOf(name) || 'records';
  const one = oneOf(nounOf(name));
  // "update_supplier_status" changes the status of a supplier: the status is not the thing it works on.
  const subject = one.replace(/\s+(?:status|priority|owner|details?|info|notes?)$/i, '') || one;
  const verb = upperFirst(verbOf(name));
  const ask = 'Write: the skill asks the named person before calling it.';
  switch (kindOf(name, readOnly)) {
    case 'search': return `Search ${noun} in ${system}. Filter by status, priority, region or free text; each match comes back with its reference, status and due date.`;
    case 'get': return `Get one ${one} from ${system} by its reference, with the related records.`;
    case 'aggregate': return `Count the ${noun} in ${system} by status, for one region or for all.`;
    case 'create': return `${verb} ${article(one)} ${one} against a record in ${system}. ${ask}`;
    case 'update': return `${verb} the status, priority, owner or notes of ${article(subject)} ${subject} in ${system}. ${ask}`;
    default: return `${verb} ${article(subject)} ${subject} in ${system}. ${ask}`;
  }
}

/** The systems of record the evidence describes, as the analysis would propose them: tools, why, and the no-build alternative. */
export function systemsOf(f: Facts): SystemPlan[] {
  return f.specs.map((spec) => {
    const tools: ToolPlan[] = spec.tools.map((t) => ({ name: t.name, description: fit(t.description ?? describeTool(t.name, spec.name), 380), readOnly: !isWrite(t.name) }));
    const first = tools.find((t) => t.readOnly && ['search', 'aggregate'].includes(kindOf(t.name, true)));
    if (first) first.app = 'present';
    return {
      system: spec.name,
      why: fit(`${spec.description ? `${sentence(spec.description)} ` : ''}${spec.name} is a system of record outside Microsoft 365, so Work IQ cannot read it. The tools give the skills live access to its records for ${f.customer}.`, 480),
      alternative: 'No-build alternative: export the records to a CSV or Excel file in SharePoint, record the extraction date, and read it with SearchM365 and ReadFileContent.',
      tools,
    };
  });
}

/** Agent nouns in a skill name ("drafter") and the verb they stand for ("draft"). */
const AGENT_VERBS: Record<string, string> = {
  drafter: 'draft', checker: 'check', reconciler: 'reconcile', generator: 'generate', builder: 'build', analyser: 'analyse', analyzer: 'analyse',
  summariser: 'summarise', summarizer: 'summarise', planner: 'plan', writer: 'write', reviewer: 'review', validator: 'validate', classifier: 'classify',
  extractor: 'extract', tracker: 'track', finder: 'find', scorer: 'score', preparer: 'prepare', compiler: 'compile', qualifier: 'qualify',
  scheduler: 'schedule', triager: 'triage', reader: 'read', mapper: 'map', matcher: 'match', router: 'route', enricher: 'enrich', assembler: 'assemble',
  creator: 'create', coordinator: 'coordinate', responder: 'respond to', handler: 'handle', monitor: 'monitor', assistant: 'prepare', advisor: 'advise on',
  specialist: 'handle', analyst: 'analyse', comparer: 'compare', verifier: 'verify', optimiser: 'optimise', forecaster: 'forecast', estimator: 'estimate',
  explainer: 'explain', researcher: 'research', investigator: 'investigate', orchestrator: 'orchestrate', recommender: 'recommend', screener: 'screen',
};

/** "tender-response-drafter" as { verb: "draft", object: "tender response" }. */
function agentVerb(name: string): { verb?: string; object: string } {
  const words = name.split('-');
  const verb = AGENT_VERBS[words[words.length - 1]!];
  return verb && words.length > 1 ? { verb, object: words.slice(0, -1).join(' ') } : { object: words.join(' ') };
}

/** What a skill named for an activity produces: a check gives a check report, a draft gives the thing itself. */
const REPORT_WORDS: Record<string, string> = {
  check: 'check report', review: 'review notes', validate: 'validation report', verify: 'verification report', reconcile: 'reconciliation', compare: 'comparison',
  analyse: 'analysis', summarise: 'summary', classify: 'classification', score: 'scoring sheet', track: 'tracker', monitor: 'monitoring report',
  screen: 'screening report', plan: 'plan', forecast: 'forecast', estimate: 'estimate', explain: 'explanation', research: 'research note',
  investigate: 'investigation report', recommend: 'recommendation', qualify: 'qualification note', 'advise on': 'advice note',
};

const KEBAB_NAME = /\b[a-z]+(?:-[a-z]+){2,5}\b/;

/** What the brief says a skill does: the sentence that follows its name, when there is one that is not just a list of names. */
function jobFromBrief(text: string, name: string): string | undefined {
  const at = text.indexOf(name);
  if (at < 0) return undefined;
  const after = text.slice(at + name.length, at + name.length + 600).replace(/^[\s:—–*`,;)(\-]+/, '').replace(/^(?:is|does|which|that|to)\s+/i, '');
  const first = sentencesOf(after)[0] ?? '';
  if (first.length < 25 || KEBAB_NAME.test(first) || /^(?:and|or)\b/i.test(first)) return undefined;
  const said = sentence(first);
  return fit(said.length < 70 ? `${said} It works from the sources the request names and marks every gap and conflict for review.` : said, 480);
}

/** Words of a text, singular and lower case, to see which tool a step is about. */
const tokens = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(singular));
const overlap = (text: string, tool: ToolPlan) => {
  const words = tokens(text);
  return nounOf(tool.name).split(' ').filter((w) => words.has(singular(w))).length;
};

/** One step of a canvas, as the skill does it: who or what does it, and with which tool. */
function classify(raw: string, reads: ToolPlan[]): Step {
  const text = sentence(raw);
  const t = raw.toLowerCase();
  if (/\b(?:review|approve|approval|sign|decide|confirm|send|submit|share|escalate|authori[sz]e)\b/.test(t)) return { text, uses: 'human' };
  if (/\b(?:draft|write|prepare|produce|build|create|assemble|compile|summari[sz]e|format|generate|update)\b/.test(t)) {
    return { text, uses: 'cowork', tool: /\b(?:spreadsheet|workbook|excel|schedule|reconcil\w*)\b/.test(t) ? 'Excel' : /\b(?:deck|slides?|presentation)\b/.test(t) ? 'PowerPoint' : 'Word' };
  }
  const best = reads.map((tool) => ({ tool, n: overlap(raw, tool) })).sort((a, b) => b.n - a.n)[0];
  if (best && best.n > 0) return { text, uses: 'mcp', tool: best.tool.name };
  if (/\b(?:receive|read|collect|gather|find|search|open|download|pull|inbox|email|mail)\b/.test(t)) return { text, uses: 'workiq', tool: /\b(?:read|open)\b/.test(t) ? 'ReadFileContent' : 'SearchM365' };
  return { text, uses: 'judgement' };
}

/** What a planned skill is written from: its name and title, and the canvas it serves, the brief's words or the person's own plan. */
export type Seed = { name: string; title: string; canvas?: number; job?: string; person?: SkillSuggestion };

/** The skill plan the analysis would propose, in the order the brief, the canvases and the person gave them. */
export function planSkills(f: Facts, systems: SystemPlan[], planned: SkillSuggestion[] = [], max = 8): Plan[] {
  const seeds: Seed[] = planned.map((s) => ({ name: s.name, title: s.title, person: s }));
  const names = new Set(seeds.map((s) => s.name));
  const fresh: Seed[] = [];
  const add = (seed: Seed) => {
    if (fresh.length >= max || names.has(seed.name)) return;
    names.add(seed.name);
    fresh.push(seed);
  };
  const brief = f.brief?.text ?? '';
  for (const name of briefSkills(brief)) add({ name, title: titleOf(name), job: jobFromBrief(brief, name) });
  f.canvases.slice(0, 12).forEach((c, i) => add({ name: kebab(c.title), title: clean(c.title), canvas: i }));
  if (!seeds.length && !fresh.length) {
    const base = kebab(f.process, 4, 'process');
    add({ name: `${base}-assistant`, title: `${titleOf(base)} assistant` });
  }
  const all = [...seeds, ...fresh];
  const plans = all.map((seed) => detail(seed, f, systems));
  // Every tool the evidence names is called by some skill: any that no skill asks for goes to the first skill that has none of its own.
  const covered = new Set(plans.flatMap((p) => p.tools));
  const uncovered = systems.flatMap((s) => s.tools.map((t) => t.name)).filter((n) => !covered.has(n));
  const target = all.findIndex((s) => !s.person?.tools.length);
  if (uncovered.length && target >= 0) plans[target] = detail(all[target]!, f, systems, uncovered);
  return plans;
}

/** One skill with everything the analysis records for it, written from the canvas it serves, the brief or the person's own words. */
export function detail(seed: Seed, f: Facts, systems: SystemPlan[], include: string[] = []): Plan {
  const canvas: TaskCanvas | undefined = seed.canvas !== undefined ? f.canvases[seed.canvas] : undefined;
  const person = seed.person;
  const persona = clean(canvas?.persona_role ?? '') || f.persona;
  const sources = (canvas?.sources?.length ? canvas.sources.map(clean) : f.sources).filter(Boolean);
  const unit = canvas ? itemOf(canvas) : undefined;
  const agent = canvas || person ? undefined : agentVerb(seed.name);
  const object = unit?.output ?? (agent?.object || f.output);
  const output = agent?.verb && REPORT_WORDS[agent.verb] ? `${object} ${REPORT_WORDS[agent.verb]}` : object;
  const reviewer = canvas ? reviewerOf(canvas) : f.reviewer;
  const role = lowerFirst(persona);
  const who = lowerFirst(reviewer === 'reviewer' ? persona : reviewer);
  const tools = systems.flatMap((s) => s.tools);
  const subject = canvas ? lowerFirst(clean(canvas.title)) : person ? lowerFirst(seed.title) : object;
  // A skill calls the tools that are about what it works on; the ones it is told to take on are added.
  const text = canvas ? [canvas.title, ...(canvas.steps ?? []), ...(canvas.sources ?? []), canvas.output ?? ''].join(' ') : `${seed.name.replace(/-/g, ' ')} ${seed.title} ${seed.job ?? ''}`;
  const mine = tools.filter((t) => include.includes(t.name) || overlap(text, t) > 0);
  const reads = mine.filter((t) => t.readOnly);
  const lookup = (t: ToolPlan): Step => ({ text: `Look up the matching ${oneOf(nounOf(t.name))} records in ${systems.find((s) => s.tools.includes(t))?.system ?? 'the system'}.`, uses: 'mcp', tool: t.name });

  const find: Step = {
    text: sources.length ? `Find and read ${theList(sources.slice(0, 4))} in SharePoint, OneDrive, mail and Teams.` : 'Find the request and the documents it names in SharePoint, OneDrive, mail and Teams.',
    uses: 'workiq', tool: 'SearchM365',
  };
  const draft: Step = { text: `Draft the ${output} from the checked sources, with every figure and statement traced to its source.`, uses: 'cowork', tool: 'Word' };
  const review: Step = { text: `Show the draft and the flags to the ${who}, who reviews and decides.`, uses: 'human' };
  const own = (canvas?.steps ?? []).map(clean).filter(Boolean);
  const steps: Step[] = [];
  if (own.length) {
    steps.push(...own.map((s) => classify(s, tools.filter((t) => t.readOnly))));
    if (!steps.some((s) => s.uses === 'workiq' || s.uses === 'mcp')) steps.unshift(find);
    const used = new Set(steps.filter((s) => s.uses === 'mcp').map((s) => s.tool));
    const more = reads.filter((t) => !used.has(t.name)).slice(0, 2).map(lookup);
    if (more.length) steps.splice(Math.max(0, steps.findIndex((s) => s.uses === 'workiq')) + 1, 0, ...more);
    if (!steps.some((s) => s.uses === 'cowork')) steps.push(draft);
    if (!steps.some((s) => s.uses === 'human')) steps.push(review);
  } else {
    steps.push(find, { text: 'Read each source in full and note where it came from and its date.', uses: 'workiq', tool: 'ReadFileContent' });
    steps.push(...reads.slice(0, 2).map(lookup));
    steps.push({ text: 'Check the sources against each other and mark every gap and conflict instead of settling it.', uses: 'judgement' }, draft, review);
  }
  const write = mine.find((t) => !t.readOnly);
  if (write) steps.push({ text: `After the ${who} confirms, record the outcome.`, uses: 'mcp', tool: write.name });
  steps.push({ text: 'Write the run record: sources used, counts, flags raised and the outcome fields.', uses: 'cowork', tool: 'Excel' });
  const called = [...new Set([...reads.map((t) => t.name), ...steps.filter((s) => s.uses === 'mcp' && s.tool).map((s) => s.tool!), ...mine.filter((t) => !t.readOnly).map((t) => t.name)])];

  const measure = f.measure;
  const moved = measure && measure.baseline !== undefined && measure.target !== undefined ? ` (${measure.baseline} → ${measure.target}${measure.unit ? ` ${measure.unit}` : ''})` : '';
  const verb = agent?.verb;
  const base = person;
  return {
    name: seed.name,
    title: seed.title,
    job: base ? fit(base.job || base.brief || '', 480) || fit(`Prepares the ${object} for the ${role}.`, 480)
      : seed.job ?? (canvas
        ? `Prepares the ${object} for the ${role} from ${sources.length ? theList(sources) : 'the documents the request names'}, so that people review and decide instead of assembling it by hand. It marks every gap and conflict and never sends or submits anything.`
        : `${upperFirst(third(verb ?? 'prepare'))} the ${object} for the ${role} from the sources the request names, and marks every gap and conflict for review.`),
    routing: base?.routing ?? 'cowork',
    triggers: base?.triggers.length ? base.triggers : canvas
      ? [`Prepare the ${subject}`, `Start ${article(unit!.item)} ${unit!.item}`, `Draft the ${unit!.output}`, sources.length > 1 ? `Pull together ${theList([sources[0]!, sources[1]!])}` : `Get the ${unit!.item} ready for review`]
      : [`${upperFirst(verb ?? 'prepare')} the ${object}`, `Start the ${object}`, `Help me with the ${object}`, `Get the ${object} ready for review`],
    inputs: base?.inputs.length ? base.inputs : [
      'The request, from mail, Teams or the task description',
      ...sources.map((s) => `${upperFirst(s)} (SharePoint or OneDrive; ask the ${role} when it cannot be found)`),
      ...(sources.length ? [] : ['The documents the request names (SharePoint or OneDrive)']),
      ...(called.length ? [`Records in ${listText([...new Set(systems.filter((s) => s.tools.some((t) => called.includes(t.name))).map((s) => s.system))])}, through ${listText(called.slice(0, 4))}`] : []),
    ].slice(0, 12),
    outputs: base?.outputs.length ? base.outputs : [`${upperFirst(output)} (Word), saved for review by the ${who}`, 'Run record (Excel)'],
    steps: base?.steps.length ? base.steps : steps.slice(0, 12),
    conversion: base?.conversion ?? {
      owner: f.owner ? `${f.owner} (budget owner)` : 'The budget owner, to be named in the first meeting',
      measure: measure ? `${upperFirst(measure.name)}${moved}` : `Share of ${f.items} accepted at first review`,
      period: 'Four-week pilot with one team, reviewed with the owner at the end',
    },
    builtins: base?.builtins.length ? base.builtins : [...new Set(steps.filter((s) => s.uses === 'workiq' || s.uses === 'cowork').map((s) => s.tool).filter((t): t is string => Boolean(t)))],
    tools: base?.tools.length ? base.tools : called.slice(0, 8),
    ...(seed.canvas !== undefined ? { canvas: seed.canvas } : {}),
  };
}
