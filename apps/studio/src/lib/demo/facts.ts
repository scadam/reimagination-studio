import type { EvidenceBundle } from '../evidence';
import type { TaskCanvas, Workshop } from '../model';
import { isReferenceEvidence } from '../scenarios/views';
import { clean, lowerFirst, plural, singular, snake } from './text';

/** An evidence document as a run reads it. */
export type Doc = EvidenceBundle['documents'][number];

/** A system of record the evidence describes: one MCP specification document. */
export type Spec = { name: string; description?: string; tools: { name: string; description?: string }[] };

/** What a scripted run reads from the workshop; every sentence it writes is built from these. */
export type Facts = {
  customer: string;
  process: string;
  workshop: string;
  notes: string;
  engagement: Workshop['engagement'];
  canvases: TaskCanvas[];
  docs: Doc[];
  brief?: Doc;
  specs: Spec[];
  /** The role of the people who do the work. */
  persona: string;
  /** Who holds the budget, when anyone said. */
  owner?: string;
  /** Who reviews what the work produces. */
  reviewer: string;
  /** One unit of the work, singular and plural: "due diligence pack". */
  item: string;
  items: string;
  /** What the work produces, as a noun phrase. */
  output: string;
  sources: string[];
  measure?: NonNullable<TaskCanvas['measure']>;
  frequency?: TaskCanvas['frequency'];
  /** How many people run the task, when the canvas says. */
  people?: number;
  currency: 'GBP' | 'USD' | 'EUR';
  sector?: string;
};

/** How often a task canvas says the task runs, as words for a sentence: "every week". */
export const FREQUENCY_WORDS: Record<NonNullable<TaskCanvas['frequency']>, string> = {
  daily: 'every day', weekly: 'every week', monthly: 'every month', quarterly: 'every quarter', ad_hoc: 'when it comes up',
};
/** Runs a month for one person, for the volume the canvas implies. */
const RUNS_A_MONTH: Record<NonNullable<TaskCanvas['frequency']>, number> = { daily: 20, weekly: 4, monthly: 1, quarterly: 1 / 3, ad_hoc: 2 };

const SECTORS: [RegExp, string][] = [
  [/\b(?:bank|banking|building society|credit union|lender|mortgage)\b/i, 'Banking'],
  [/\b(?:insur\w*|assurance|underwrit\w*|claims)\b/i, 'Insurance'],
  [/\b(?:asset management|wealth|fund|investment)\b/i, 'Asset management'],
  [/\b(?:pharma\w*|biotech|life sciences|clinical)\b/i, 'Life sciences'],
  [/\b(?:hospital|health\w*|nhs)\b/i, 'Healthcare'],
  [/\b(?:energy|utilit\w+|water|electric\w*)\b/i, 'Energy and utilities'],
  [/\b(?:retail\w*|stores?|shops?|e-?commerce)\b/i, 'Retail'],
  [/\b(?:manufactur\w*|factory|engineering|automotive)\b/i, 'Manufacturing'],
  [/\b(?:logistics|freight|shipping|transport\w*|airlines?|rail\w*)\b/i, 'Transport and logistics'],
  [/\b(?:telecom\w*|mobile|broadband)\b/i, 'Telecommunications'],
  [/\b(?:council|government|ministry|authority|public sector)\b/i, 'Public sector'],
  [/\b(?:universit\w+|college|school|education)\b/i, 'Education'],
  [/\b(?:legal|solicitors?|law firm|chambers)\b/i, 'Legal services'],
];

const sectorOf = (...names: string[]) => SECTORS.find(([re]) => names.some((n) => re.test(n)))?.[1];

/** The currency the evidence writes its money in (pounds unless it clearly uses another). */
export function currencyOf(texts: string[]): Facts['currency'] {
  const all = texts.join('\n');
  const count = (re: RegExp) => (all.match(re) ?? []).length;
  const gbp = count(/£|\bGBP\b/g), usd = count(/\$\s?\d|\bUSD\b/g), eur = count(/€|\bEUR\b/g);
  if (usd > gbp && usd >= eur) return 'USD';
  if (eur > gbp && eur > usd) return 'EUR';
  return 'GBP';
}

const VERB_LEAD = /^(?:prepare|draft|write|produce|create|build|review|check|update|compile|assemble|generate|process|handle|manage|run|send|submit|reconcile|summari[sz]e|analy[sz]e|triage|respond to|answer|complete|do)\s+(?:(?:the|a|an)\s+)?/i;
const TAIL = /\s+(?:reviewed|approved|signed|checked|ready|sent|submitted|shared|for|to|that|which|with|before|by|and|in|on|from|including)\b.*$/i;

/** A short noun phrase from the start of a sentence: "a due diligence pack reviewed by the lead" is "due diligence pack". */
function nounPhrase(text: string): string {
  const t = clean(text).replace(/^(?:an?|the|one)\s+/i, '').replace(VERB_LEAD, '').replace(TAIL, '').replace(/[.,;:]+$/, '');
  return t.split(' ').slice(0, 5).join(' ');
}

/** What one unit of the work is, from the canvas's output or title; a request when there is no canvas. */
export function itemOf(canvas: TaskCanvas | undefined): { item: string; items: string; output: string } {
  const output = nounPhrase(canvas?.output ?? '');
  const phrase = lowerFirst(output || nounPhrase(canvas?.title ?? ''));
  if (!phrase) return { item: 'request', items: 'requests', output: 'response' };
  const parts = phrase.split(' ');
  parts[parts.length - 1] = singular(parts[parts.length - 1]!);
  return { item: parts.join(' '), items: [...parts.slice(0, -1), plural(parts[parts.length - 1]!)].join(' '), output: output ? lowerFirst(output) : parts.join(' ') };
}

const REVIEWED_BY = /\b(?:reviewed|approved|checked|signed off|signed-off)\s+by\s+(?:the\s+)?([^.,;]+)/i;
const REVIEW_BY = /\b(?:review|approval|sign-off|sign off)\s+by\s+(?:the\s+)?([^.,;]+)/i;

/** Who reviews what a canvas's work produces: from "reviewed by …" in its output or "review by …" in its steps, else "reviewer". */
export function reviewerOf(canvas: TaskCanvas | undefined): string {
  const found = REVIEWED_BY.exec(canvas?.output ?? '') ?? REVIEW_BY.exec((canvas?.steps ?? []).join('. '));
  return found ? clean(found[1]!).replace(/\s+(?:before|after|and|then)\b.*$/i, '') : 'reviewer';
}

/** The system descriptions in the evidence: JSON documents of kind mcp_specification with a name and tools. */
export function specsOf(docs: Doc[]): Spec[] {
  const out: Spec[] = [];
  for (const d of docs) {
    if (d.kind !== 'mcp_specification') continue;
    try {
      const j = JSON.parse(d.text) as { name?: unknown; description?: unknown; tools?: unknown };
      const name = typeof j.name === 'string' ? clean(j.name) : '';
      const tools: Spec['tools'] = [];
      for (const t of Array.isArray(j.tools) ? j.tools : []) {
        const raw = typeof t === 'string' ? { name: t } : (t ?? {}) as { name?: unknown; description?: unknown };
        const toolName = typeof raw.name === 'string' ? snake(raw.name) : '';
        if (toolName && !tools.some((x) => x.name === toolName)) tools.push({ name: toolName, ...(typeof raw.description === 'string' && clean(raw.description) ? { description: clean(raw.description) } : {}) });
      }
      if (name && tools.length) out.push({ name, ...(typeof j.description === 'string' && clean(j.description) ? { description: clean(j.description) } : {}), tools });
    } catch { /* a specification that is not JSON proposes nothing */ }
  }
  return out;
}

const NOT_A_SKILL = /^(?:out-of-|up-to-|end-to-|day-to-|one-to-|face-to-|first-of-|state-of-|of-the-|on-the-|in-the-|to-the-)/;

/** The longest stretch from a start phrase to the end phrase, or '' when there is none. */
function stretch(text: string, start: RegExp, end: RegExp): string {
  let scope = '';
  for (const m of text.matchAll(start)) {
    const rest = text.slice(m.index);
    const at = rest.search(end);
    const segment = at > 0 ? rest.slice(0, at) : '';
    if (segment.length > scope.length) scope = segment;
  }
  return scope;
}

/** The kebab-case skill names a solution brief lists, in order: from "The skills" to "Why this is a Cowork task", else the whole text. */
export function briefSkills(text: string): string[] {
  const scope = stretch(text, /\bThe skills\b/g, /\bWhy this is a Cowork task\b/) || stretch(text, /\bthe skills\b/gi, /\bwhy this is a cowork task\b/i) || text;
  const names: string[] = [];
  for (const m of scope.matchAll(/\b([a-z]+(?:-[a-z]+){2,5})\b/g)) {
    const name = m[1]!;
    if (name.length <= 64 && !NOT_A_SKILL.test(name) && !name.startsWith('copilot-') && names.length < 6 && !names.includes(name)) names.push(name);
  }
  return names;
}

/** Everything a scripted run reads from the workshop and its evidence documents. */
export function factsOf(w: Pick<Workshop, 'context' | 'name' | 'notes' | 'engagement' | 'canvases'>, docs: Doc[]): Facts {
  const canvases = w.canvases ?? [];
  const main = canvases[0];
  const withMeasure = canvases.find((c) => c.measure?.name);
  const example = !main && docs.some((d) => isReferenceEvidence(d.name));
  const { item, items, output } = itemOf(example ? { title: w.context.process, persona_role: w.engagement?.persona ?? '' } : main);
  const sources = [...new Set(canvases.flatMap((c) => c.sources ?? []).map(clean).filter(Boolean))].slice(0, 6);
  const text = [...docs.map((d) => d.text), w.notes, ...canvases.map((c) => `${c.measure?.basis ?? ''} ${c.measure?.unit ?? ''}`)];
  return {
    customer: w.context.customer, process: w.context.process, workshop: w.name, notes: w.notes, engagement: w.engagement,
    canvases, docs, brief: docs.find((d) => d.kind === 'solution_brief'), specs: specsOf(docs),
    persona: clean(main?.persona_role || w.engagement?.persona || '') || 'process owner',
    owner: clean(main?.budget_owner_role || w.engagement?.buyer || '') || undefined,
    reviewer: reviewerOf(main), item, items, output, sources,
    ...(withMeasure?.measure ? { measure: withMeasure.measure } : {}),
    ...(main?.frequency ? { frequency: main.frequency } : {}),
    ...(main?.runners ? { people: main.runners } : {}),
    currency: currencyOf(text), sector: sectorOf(w.context.customer, w.context.process),
  };
}

/** Items a month the canvas implies (people × runs each), with how it was worked out; a placeholder when there is no canvas. */
export function volumeOf(f: Facts): { perMonth: number; people: number; source: string } {
  const main = f.canvases[0];
  if (!main) return { perMonth: 100, people: 5, source: 'Assumption: a placeholder of 100 a month, because no task canvas or figure gives the volume. Replace it with the real count.' };
  const people = main.runners && main.runners > 0 ? main.runners : 5;
  const rate = RUNS_A_MONTH[main.frequency ?? 'ad_hoc'];
  const perMonth = Math.max(1, Math.round(people * rate));
  const how = main.frequency ? `${FREQUENCY_WORDS[main.frequency]}` : 'now and then';
  const who = main.runners ? `${main.runners} people` : 'five people (assumed)';
  return { perMonth, people, source: `Assumption worked out from the task canvas: ${who} running it ${how}, about ${perMonth} a month. Replace it with the real count.` };
}
