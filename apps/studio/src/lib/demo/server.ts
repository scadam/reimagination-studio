import type { DemoRun } from '../copilot/demo';
import { normaliseCase } from '../case';
import type { SkillSuggestion, ToolNeed, Workshop } from '../model';
import { kindOf, nounOf, oneOf, verbOf } from './plan';
import { saved } from './script';
import { ascii, clean, lowerFirst, past, plural, snake, upperFirst } from './text';

/** What a scripted demo server is designed from: the proposed system with its tools, the workshop, and the skills that call those tools. */
export type ServerInput = { need: ToolNeed; workshop: Workshop; users: SkillSuggestion[] };

const COMPANIES = [
  'Harbourline Logistics', 'Aldwick Components', 'Brightwater Foods', 'Carrowmore Packaging', 'Dunmere Chemicals', 'Eastgate Textiles',
  'Fernhill Engineering', 'Glenavon Print', 'Hollowell Plastics', 'Ironbridge Fabrication', 'Juniper Cold Storage', 'Kestrel Office Supplies',
];
const CATEGORIES = ['Standard', 'Priority', 'Regulated', 'Strategic'];
const STATUSES = ['New', 'In review', 'Awaiting information', 'Approved', 'Escalated'];
const PRIORITIES = ['High', 'Medium', 'Low'];
const REGIONS = ['North', 'South', 'East', 'West'];
const CHECKS = ['Identity', 'Ownership', 'Compliance', 'Financial', 'Reference'];
const OUTCOMES = ['Clear', 'Needs review', 'Pending'];
const ORIGINS = ['Internal register', 'Public register', 'Provided by the account'];
const ACTIVITY_TYPES = ['Note', 'Status change', 'Call', 'Document received'];
const DETAILS = [
  'Reviewed the sources and recorded the outcome.', 'Requested the missing document from the account.', 'Compared the two sources and kept both values.',
  'Checked the record against the policy checklist.', 'Passed to the reviewer for a decision.', 'Updated the status after the review.',
];
const DUE = [-6, -2, 1, 3, 5, 8, 11, 14, 18];
const NOTES: Record<string, string[]> = {
  New: [''], 'In review': ['Second review requested.', 'Two sources disagree; both values are kept.'], 'Awaiting information': ['Missing one source document.'],
  Approved: ['Approved after review.'], Escalated: ['Escalated for a decision.'],
};
const PALETTES: [string, string][] = [['#1F4E79', '#F2A900'], ['#0F6CBD', '#8764B8'], ['#2B6E4F', '#E3A21A'], ['#7A2E4F', '#2E7D9A'], ['#4A3B8F', '#00A7A0'], ['#8A3B12', '#2F7F86']];
/** Heads of a noun phrase that describe the log of a record, not another kind of record. */
const LOG_HEADS = new Set(['note', 'comment', 'activity', 'log', 'history', 'event', 'message', 'entry', 'detail', 'summary', 'status', 'report', 'update']);
const PAST_STATUS: Record<string, string> = { approve: 'Approved', reject: 'Rejected', cancel: 'Cancelled', release: 'Released', confirm: 'Confirmed', send: 'Sent', resolve: 'Resolved', close: 'Closed', complete: 'Completed', escalate: 'Escalated' };

type Entity = { phrase: string; id: string; collection: string; prefix: string };
const head = (phrase: string) => phrase.split(' ').pop() ?? phrase;
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Three letters of the name and a hyphen ("SUP-"), changed where another kind of record already has it. */
function prefixOf(phrase: string, taken: string[]): string {
  const letters = ascii(phrase).replace(/[^A-Za-z]/g, '').toUpperCase().padEnd(3, 'X');
  let prefix = `${letters.slice(0, 3)}-`;
  for (let i = 3; taken.includes(prefix) && i < letters.length; i++) prefix = `${letters.slice(0, 2)}${letters[i]}-`;
  for (let n = 0; taken.includes(prefix); n++) prefix = `${letters.slice(0, 2)}${String.fromCharCode(65 + n)}-`;
  return prefix;
}

/** The kinds of record the tools are about: the one most of them name, a second one if they name another, and a log of activity on them. */
function entities(need: ToolNeed): { a: Entity; b: Entity; c: Entity } {
  const phrases = need.tools.map((t) => ({ phrase: oneOf(nounOf(t.name)), readOnly: t.readOnly })).filter((p) => p.phrase && p.phrase !== 'record');
  const rank = (heads: string[]) => {
    const tally = new Map<string, number>();
    for (const h of heads) tally.set(h, (tally.get(h) ?? 0) + 1);
    return [...tally].sort((x, y) => y[1] - x[1]).map(([h]) => h);
  };
  // What the read tools name counts twice: they show which record the system is about.
  const reads = phrases.filter((p) => p.readOnly);
  const ranked = rank([...reads, ...phrases].map((p) => head(p.phrase)).filter((h) => !LOG_HEADS.has(h)));
  const first = ranked[0] ?? head(oneOf(snake(need.system).split('_').pop() ?? ''));
  const shortest = (h: string) => phrases.map((p) => p.phrase).filter((p) => head(p) === h).sort((x, y) => x.length - y.length)[0] ?? h;
  // A second kind of record only when a read tool asks for one; writes act on the first or are logged against it.
  const second = rank(reads.map((p) => head(p.phrase)).filter((h) => !LOG_HEADS.has(h))).find((h) => h !== first);
  const aPhrase = shortest(first);
  const bPhrase = second ? shortest(second) : `${head(aPhrase)} check`;
  const aKey = snake(aPhrase) || 'record', bKey = snake(bPhrase) || 'check';
  const a: Entity = { phrase: aPhrase, id: `${aKey}_id`, collection: plural(aKey), prefix: prefixOf(aPhrase, ['ACT-']) };
  const b: Entity = {
    phrase: bPhrase, id: `${bKey}_id` === a.id ? `${bKey}_ref` : `${bKey}_id`, collection: plural(bKey) === a.collection ? `${plural(bKey)}_items` : plural(bKey), prefix: prefixOf(bPhrase, ['ACT-', a.prefix]),
  };
  const log = `${aKey}_activity`;
  const c: Entity = {
    phrase: 'activity', id: [a.id, b.id].includes('activity_id') ? 'entry_id' : 'activity_id', collection: [a.collection, b.collection].includes(log) ? `${log}_log` : log, prefix: 'ACT-',
  };
  return { a, b, c };
}

const toolKind = (t: ToolNeed['tools'][number]) => kindOf(t.name, t.readOnly);

/** Records, tools and a view for one system: small, linked and consistent, with the awkward cases the skills must handle. */
export function designServer(input: ServerInput, today = new Date()): { server: Record<string, unknown>; views: Record<string, unknown>[] } {
  const { need, workshop, users } = input;
  const persona = clean(workshop.canvases?.[0]?.persona_role ?? '') || 'Process owner';
  const customer = workshop.context.customer;
  const currency = workshop.case ? normaliseCase(workshop.case).currency : 'GBP';
  const { a, b, c } = entities(need);
  const noun = a.phrase;
  const anchor = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const day = (offset: number) => new Date(anchor + offset * 86_400_000).toISOString().slice(0, 10);
  const time = (offset: number, hour: number) => `${day(offset)}T${String(hour).padStart(2, '0')}:00:00.000Z`;
  const id = (e: Entity, base: number, i: number) => `${e.prefix}${base + i}`;

  const main = Array.from({ length: 18 }, (_, i) => {
    const status = STATUSES[i % 5]!;
    const company = COMPANIES[i % COMPANIES.length]!;
    const due = status === 'Approved' ? -(3 + i) : DUE[i % DUE.length]!;
    const category = CATEGORIES[(i * 3) % 4]!;
    const notes = NOTES[status]!;
    return {
      [a.id]: id(a, 1001, i), title: `${company} — ${category}`, account_id: `ACC-${101 + (i % COMPANIES.length)}`, account_name: company, category, status,
      priority: PRIORITIES[(i * 2 + (i % 3)) % 3]!, region: REGIONS[(i * 5) % 4]!, amount: 4000 + ((i * 7919) % 37) * 350, due_date: day(due), received_at: time(due - 10, 9),
      owner_role: persona, notes: notes[i % notes.length]!, synthetic: true,
    };
  });
  const second = Array.from({ length: 20 }, (_, i) => {
    const outcome = OUTCOMES[(i + (i >> 2)) % 3]!;
    return {
      [b.id]: id(b, 2001, i), [a.id]: main[(i * 7) % 18]![a.id], check_type: CHECKS[i % 5]!, outcome, source: ORIGINS[i % 3]!, checked_at: time(-(i % 9) - 1, 10 + (i % 6)),
      notes: outcome === 'Needs review' ? 'Discrepancy to explain.' : '', synthetic: true,
    };
  });
  const log = Array.from({ length: 16 }, (_, i) => ({
    [c.id]: id(c, 3001, i), [a.id]: main[(i * 5) % 18]![a.id], type: ACTIVITY_TYPES[i % 4]!, details: DETAILS[i % 6]!, author_role: persona, created_at: time(-(i % 12) - 1, 9 + (i % 8)), synthetic: true,
  }));
  const firstId = main[0]![a.id] as string, firstSecond = second[0]![b.id] as string;

  const tools = need.tools.map((t) => {
    const kind = toolKind(t);
    const verb = verbOf(t.name);
    const target = head(oneOf(nounOf(t.name))) === head(b.phrase) && head(b.phrase) !== head(a.phrase) ? b : a;
    const idArg = (e: Entity, sample: string) => ({ [e.id]: { type: 'string', description: `The reference of the ${e.phrase}, for example ${sample}.` } });
    const base = { name: t.name, description: t.description, readOnly: t.readOnly };
    const filterProps = {
      query: { type: 'string', description: `Words to look for in the ${noun}, its account, its category or its notes.` },
      status: { type: 'string', description: 'Only records with this status.', enum: [...STATUSES, 'Rejected', 'Cancelled'] },
      priority: { type: 'string', description: 'Only records with this priority.', enum: PRIORITIES },
      region: { type: 'string', description: 'Only records in this region.', enum: REGIONS },
      category: { type: 'string', description: 'Only records in this category.', enum: CATEGORIES },
      account_id: { type: 'string', description: 'Only records for this account, for example ACC-101.' },
      due_before: { type: 'string', description: 'Only records due on or before this date (YYYY-MM-DD).' },
      limit: { type: 'integer', description: 'How many records to return, from 1 to 100.' },
    };
    switch (kind) {
      case 'search': {
        if (target === b) {
          return {
            ...base, inputSchema: { type: 'object', required: [], properties: {
              query: { type: 'string', description: `Words to look for in the ${b.phrase}.` },
              [a.id]: { type: 'string', description: `Only results for this ${a.phrase}, for example ${firstId}.` },
              check_type: { type: 'string', description: 'Only this type of check.', enum: CHECKS },
              outcome: { type: 'string', description: 'Only this outcome.', enum: OUTCOMES },
              limit: filterProps.limit,
            } },
            op: { kind: 'search', collection: b.collection, text: ['check_type', 'outcome', 'source', 'notes'], filters: [{ arg: a.id, field: a.id, match: 'eq' }, { arg: 'check_type', field: 'check_type', match: 'eq' }, { arg: 'outcome', field: 'outcome', match: 'eq' }], sort: { field: 'checked_at', dir: 'desc' }, limit: 25 },
            example: { limit: 10 },
          };
        }
        return {
          ...base, inputSchema: { type: 'object', required: [], properties: filterProps },
          op: { kind: 'search', collection: a.collection, text: ['title', 'account_name', 'category', 'notes'], filters: [
            { arg: 'status', field: 'status', match: 'eq' }, { arg: 'priority', field: 'priority', match: 'eq' }, { arg: 'region', field: 'region', match: 'eq' },
            { arg: 'category', field: 'category', match: 'eq' }, { arg: 'account_id', field: 'account_id', match: 'eq' }, { arg: 'due_before', field: 'due_date', match: 'before' },
          ], sort: { field: 'due_date', dir: 'asc' }, limit: 25 },
          example: { limit: 10 },
        };
      }
      case 'get':
        return {
          ...base, inputSchema: { type: 'object', required: [target.id], properties: idArg(target, target === b ? firstSecond : firstId) },
          op: target === b
            ? { kind: 'get', collection: b.collection, key: b.id, arg: b.id }
            : { kind: 'get', collection: a.collection, key: a.id, arg: a.id, include: [{ collection: b.collection, field: a.id, as: plural(snake(b.phrase)) }, { collection: c.collection, field: a.id, as: 'activity' }] },
          example: { [target.id]: target === b ? firstSecond : firstId },
        };
      case 'aggregate':
        return {
          ...base, inputSchema: { type: 'object', required: [], properties: { region: filterProps.region } },
          op: { kind: 'aggregate', collection: a.collection, metric: 'count', groupBy: 'status', filters: [{ arg: 'region', field: 'region', match: 'eq' }] },
          example: {},
        };
      case 'create':
        return {
          ...base, inputSchema: { type: 'object', required: [a.id, 'details'], properties: {
            ...idArg(a, firstId), details: { type: 'string', description: 'What was done or decided, in a sentence.' },
            type: { type: 'string', description: 'The kind of entry.', enum: ACTIVITY_TYPES },
          } },
          op: {
            kind: 'create', collection: c.collection, key: c.id, prefix: c.prefix, fields: [{ arg: a.id, field: a.id }, { arg: 'details', field: 'details' }, { arg: 'type', field: 'type' }],
            defaults: { type: upperFirst(verb), author_role: persona }, also: [{ collection: a.collection, key: a.id, arg: a.id }],
          },
          example: { [a.id]: firstId, details: 'Reviewed the sources and recorded the outcome.' },
        };
      case 'update':
        return {
          ...base, inputSchema: { type: 'object', required: [a.id], properties: {
            ...idArg(a, firstId), status: filterProps.status, priority: filterProps.priority,
            owner_role: { type: 'string', description: 'The role that now owns the record.' }, notes: { type: 'string', description: 'A note to keep on the record.' },
          } },
          op: { kind: 'update', collection: a.collection, key: a.id, arg: a.id, fields: [{ arg: 'status', field: 'status' }, { arg: 'priority', field: 'priority' }, { arg: 'owner_role', field: 'owner_role' }, { arg: 'notes', field: 'notes' }] },
          example: { [a.id]: firstId, status: 'In review' },
        };
      default:
        return {
          ...base, ...(['cancel', 'delete', 'remove', 'reject', 'close'].includes(verb) ? { destructive: true } : {}),
          inputSchema: { type: 'object', required: [a.id], properties: idArg(a, firstId) },
          op: { kind: 'action', collection: a.collection, key: a.id, arg: a.id, set: { status: PAST_STATUS[verb] ?? past(verb) }, message: `${PAST_STATUS[verb] ?? past(verb)} {${a.id}}.` },
          example: { [a.id]: firstId },
        };
    }
  });

  const colours = PALETTES[hash(customer) % PALETTES.length]!;
  const initials = customer.replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]!.toUpperCase()).join('') || 'CO';
  const why = `${need.system}, for the ${lowerFirst(workshop.context.process)} work at ${customer}`;
  const search = need.tools.find((t) => t.app === 'present' && toolKind(t) === 'search' && head(oneOf(nounOf(t.name))) !== head(b.phrase))
    ?? need.tools.find((t) => toolKind(t) === 'search' && head(oneOf(nounOf(t.name))) !== head(b.phrase) && t.readOnly);
  const open = need.tools.find((t) => toolKind(t) === 'get' && t.readOnly && head(oneOf(nounOf(t.name))) !== head(b.phrase));
  const views = search ? [{
    id: 'overview', title: `${upperFirst(plural(noun))} at a glance`, subtitle: `The position in ${need.system}`, purpose: 'present',
    ...(users[0] ? { skill: users[0].name } : {}), moment: 'End of the run — the position at a glance', tools: [search.name],
    blocks: [
      { kind: 'kpis', path: 'items', items: [
        { label: upperFirst(plural(noun)), metric: 'count', tone: 'brand' },
        { label: 'In review', metric: 'count', where: { field: 'status', equals: 'In review' }, tone: 'warn' },
        { label: 'Escalated', metric: 'count', where: { field: 'status', equals: 'Escalated' }, tone: 'bad' },
        { label: 'Approved', metric: 'count', where: { field: 'status', equals: 'Approved' }, tone: 'good' },
      ] },
      { kind: 'chart', title: 'By status', path: 'items', type: 'donut', groupBy: 'status', metric: 'count', width: 'half' },
      { kind: 'chart', title: 'By priority', path: 'items', type: 'bar', groupBy: 'priority', metric: 'count', width: 'half' },
      {
        kind: 'table', title: upperFirst(plural(noun)), path: 'items', statusField: 'status',
        columns: [
          { field: a.id, label: 'Reference', format: 'text' }, { field: 'account_name', label: 'Account', format: 'text' }, { field: 'priority', label: 'Priority', format: 'status' },
          { field: 'due_date', label: 'Due', format: 'due' }, { field: 'amount', label: 'Value', format: 'money' }, { field: 'status', label: 'Status', format: 'status' },
        ],
        ...(open ? { actions: [{ label: 'Open', tool: open.name, args: { [a.id]: `{${a.id}}` } }] } : {}),
      },
    ],
  }] : [];

  return {
    server: {
      name: `${customer} ${need.system} (demo)`, system: need.system,
      description: `Synthetic stand-in for ${why}. Every record is invented; none describes a real person or organisation.`,
      brand: { name: customer, primary: colours[0], accent: colours[1], logoText: initials, tagline: `${workshop.context.process} · ${need.system}`, currency, header: 'gradient', font: 'sans' },
      collections: { [a.collection]: main, [b.collection]: second, [c.collection]: log },
      tools,
    },
    views,
  };
}

/** A demo server in place of a model: the data, the tools the plan named, and a view, saved through the build's own tools. */
export async function demoServer(run: DemoRun, input: ServerInput): Promise<void> {
  if (!input.need.tools.length) throw new Error('The system has no tools to build.');
  run.say(`Designing a demo ${input.need.system}`);
  const { server, views } = designServer(input);
  await saved(run, 'save_demo_server', server);
  await saved(run, 'save_views', { views });
}
