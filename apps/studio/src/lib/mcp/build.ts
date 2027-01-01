import { z } from 'zod';
import { defaultModel, listModels } from '../copilot/client';
import { runAgent, structuredTool, type Progress } from '../copilot/run';
import { getWorkshop, newId, now, readSettings, updateWorkshop } from '../data';
import { demoServer } from '../demo/server';
import { publicOrigin } from '../env';
import { evidenceBudget, evidenceBundle, evidenceText, fitEvidence } from '../evidence';
import { githubToken } from '../github';
import { guide } from '../guide';
import { DEFAULT_LOCALE, languageInstruction, localeInfo } from '../i18n/locales';
import type { User } from '../identity/session';
import type { ServerRef, SkillSuggestion, ToolNeed } from '../model';
import { execute, validateServer } from './executor';
import { askProblems } from './ask';
import { BLOCK_KINDS, shape, viewProblems, type AppView, type Brand } from './apps';
import { DEMO_DAYS, demoUrl, newToken, readDemoServer, saveDemoServer, toolSummary, updateDemoServer, viewSummaries } from './servers';
import type { Dataset, DemoServer, DemoTool } from './types';
import { designViewApps } from './view-author';

const name = z.string().transform((s) => s.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64));
const FilterArgs = z.object({ arg: z.string(), field: z.string(), match: z.enum(['eq', 'contains', 'gte', 'lte', 'in', 'before', 'after']).catch('eq') });
const SortArgs = z.object({ field: z.string(), dir: z.enum(['asc', 'desc']).catch('asc') });
const OpArgs = z.object({
  kind: z.enum(['search', 'get', 'aggregate', 'create', 'update', 'action', 'stage', 'bundle']),
  collection: z.string().optional(),
  text: z.array(z.string()).optional(),
  filters: z.array(FilterArgs).optional(),
  sort: SortArgs.optional(),
  limit: z.number().optional(),
  key: z.string().optional(),
  arg: z.string().optional(),
  include: z.array(z.union([z.object({ collection: z.string(), field: z.string(), as: z.string() }), z.string()])).optional(),
  metric: z.enum(['count', 'sum', 'avg', 'min', 'max']).optional(),
  field: z.string().optional(),
  groupBy: z.string().optional(),
  prefix: z.string().optional(),
  fields: z.array(z.object({ arg: z.string(), field: z.string() })).optional(),
  defaults: z.record(z.string(), z.unknown()).optional(),
  set: z.record(z.string(), z.unknown()).optional(),
  message: z.string().optional(),
  also: z.array(z.object({
    collection: z.string(), key: z.string(), arg: z.string(),
    set: z.record(z.string(), z.unknown()).optional(), increment: z.record(z.string(), z.number()).optional(),
  })).optional(),
  items: z.string().optional(),
  match: z.string().optional(),
  parts: z.array(z.object({ as: z.string(), collection: z.string(), text: z.array(z.string()).optional(), filters: z.array(FilterArgs).optional(), sort: SortArgs.optional(), limit: z.number().optional() })).optional(),
});

const FormatArg = z.enum(['text', 'number', 'money', 'percent', 'date', 'datetime', 'due', 'progress', 'status', 'bool']).catch('text');
const ColumnArgs = z.object({ field: z.string(), label: z.string(), format: FormatArg.optional() });
const Mapping = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]).transform(String)).default({});
const ActionArgs = z.object({ label: z.string(), tool: z.string(), args: Mapping, confirm: z.string().optional(), primary: z.boolean().optional(), message: z.string().optional() });
const BlockArgs = z.object({
  kind: z.enum(BLOCK_KINDS),
  title: z.string().optional(),
  width: z.enum(['full', 'half', 'third', 'two-thirds']).catch('full').optional(),
  path: z.string().optional(),
  subtitle: z.string().optional(),
  status: z.string().optional(),
  stats: z.array(z.object({ label: z.string(), value: z.string(), format: FormatArg.optional() })).max(5).optional(),
  items: z.array(z.object({
    label: z.string(), metric: z.enum(['count', 'sum', 'avg', 'min', 'max']).catch('count'), field: z.string().optional(),
    where: z.object({ field: z.string(), equals: z.union([z.string(), z.number(), z.boolean()]).transform(String) }).optional(),
    format: FormatArg.optional(), tone: z.enum(['brand', 'good', 'warn', 'bad', 'muted']).catch('brand').optional(),
  })).max(6).optional(),
  type: z.enum(['bar', 'donut', 'columns', 'line']).catch('bar').optional(),
  groupBy: z.string().optional(),
  metric: z.enum(['count', 'sum', 'avg']).catch('count').optional(),
  field: z.string().optional(),
  format: FormatArg.optional(),
  columns: z.array(ColumnArgs).max(9).optional(),
  statusField: z.string().optional(),
  titleField: z.string().optional(),
  subtitleField: z.string().optional(),
  fields: z.array(ColumnArgs).max(12).optional(),
  actions: z.array(ActionArgs).max(3).optional(),
  laneField: z.string().optional(),
  lanes: z.array(z.string()).max(8).optional(),
  dateField: z.string().optional(),
  labelField: z.string().optional(),
  detailField: z.string().optional(),
  key: z.string().optional(),
  edit: z.array(z.object({ field: z.string(), label: z.string(), options: z.array(z.union([z.string(), z.number()]).transform(String)).max(20).optional() })).max(4).optional(),
  total: z.object({ field: z.string(), label: z.string(), format: FormatArg.optional() }).optional(),
  commit: z.object({ tool: z.string(), args: Mapping, label: z.string(), confirm: z.string().optional() }).optional(),
  line: z.string().optional(),
  message: z.string().optional(),
  facets: z.array(z.string()).max(3).optional(),
  assign: z.object({ label: z.string(), path: z.string(), match: z.string(), on: z.string(), titleField: z.string(), fields: z.array(ColumnArgs).max(3).optional() }).optional(),
  submit: z.object({ label: z.string(), message: z.string(), tool: z.string().optional(), args: Mapping.optional() }).optional(),
  tool: z.string().optional(),
  inputs: z.array(z.string()).optional(),
  submitLabel: z.string().optional(),
  intro: z.string().optional(),
  text: z.string().optional(),
  tone: z.enum(['brand', 'good', 'warn', 'bad', 'muted']).catch('brand').optional(),
});
const ViewArgs = z.object({
  id: z.string().transform((s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)),
  title: z.string(),
  subtitle: z.string().optional(),
  purpose: z.enum(['collect', 'review', 'present', 'record']).catch('present'),
  skill: z.string().optional(),
  moment: z.string().optional(),
  brief: z.string().optional().describe('For the view\'s designer: what the person must see at a glance at this moment.'),
  tools: z.array(z.string()).min(1),
  blocks: z.array(BlockArgs).min(1).max(8),
});
const ViewsArgs = z.object({ views: z.array(ViewArgs).max(5).default([]), drop: z.array(z.string()).optional().describe('Ids of views saved earlier to remove.') });

const ServerArgs = z.object({
  name: z.string().min(1).describe('Display name, e.g. "Contoso CRM (demo)".'),
  system: z.string().min(1).describe('The real system this stands in for, e.g. "Salesforce Sales Cloud".'),
  description: z.string().default(''),
  brand: z.object({
    name: z.string(), primary: z.string(), accent: z.string(), logoText: z.string(), tagline: z.string().optional(), currency: z.string().optional(),
    header: z.enum(['gradient', 'solid', 'light']).catch('gradient').optional(), font: z.enum(['sans', 'serif']).catch('sans').optional(),
  }).optional(),
  collections: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))).describe('Synthetic records per collection.'),
  tools: z.array(z.object({
    name,
    title: z.string().optional(),
    description: z.string(),
    inputSchema: z.object({
      type: z.literal('object').catch('object'),
      properties: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
      required: z.array(z.string()).default([]),
    }),
    readOnly: z.boolean().default(true),
    destructive: z.boolean().optional(),
    op: OpArgs,
    example: z.record(z.string(), z.unknown()).default({}),
    ask: z.object({
      message: z.string(),
      fields: z.array(z.object({
        arg: z.string(),
        title: z.string(),
        type: z.enum(['string', 'number', 'integer', 'boolean', 'date']).catch('string'),
        description: z.string().optional(),
        options: z.array(z.string()).max(12).optional(),
        choices: z.object({
          collection: z.string(),
          value: z.string(),
          label: z.string().optional(),
          where: z.array(z.object({ field: z.string(), equals: z.union([z.string(), z.number(), z.boolean()]) })).max(3).optional(),
          sort: SortArgs.optional(),
          limit: z.number().optional(),
        }).optional(),
        required: z.boolean().optional(),
      })).default([]),
    }).optional(),
  })).min(1),
});

const OP_GUIDE = `Each tool's "op" is executed by the studio against your collections (no code):
- search: {kind:"search", collection, text:[fields matched by a "query" argument], filters:[{arg, field, match: eq|contains|gte|lte|in|before|after}], sort:{field, dir}, limit}
  Add a "query" string property and a "limit" integer property to its inputSchema when useful.
- get: {kind:"get", collection, key:"<id field>", arg:"<argument holding the id>", include:[{collection, field:"<foreign key in that collection>", as:"<result name>"}]}
- aggregate: {kind:"aggregate", collection, metric: count|sum|avg|min|max, field, groupBy, filters:[...]}
- bundle (read-only): {kind:"bundle", parts:[{as, collection, filters?, sort?, limit?, text?}]} — several lists in one call,
  e.g. the records to choose from plus the options each depends on, or a dashboard's records plus its schedule.
- stage (read-only): {kind:"stage", items:"<list argument>", collection?, key?:"<field in each item>", match?:"<id field in
  the collection>", include?:[fields to copy]} — returns the proposed items, enriched from their records, for review.
  Nothing is written. Its inputSchema property is {type:"array", items:{type:"object", properties:{…}}}, and its example
  holds 3-6 realistic proposed items.
- create: {kind:"create", collection, key:"<id field>", prefix:"<id prefix e.g. TASK->", fields:[{arg, field}], defaults:{...}}
- update: {kind:"update", collection, key, arg, fields:[{arg, field}]}
- action: {kind:"action", collection?, key?, arg?, set?:{field:value}, message:"Text with {argument} placeholders"}
- create, update and action may add side effects on related records:
  also:[{collection, key:"<id field>", arg:"<argument or created field holding the id>", increment:{field: n}, set:{field: value}}]
  e.g. a reservation increments committed by 1 and free by -1 on the stock position it reserves from, so a repeat
  search shows the unit has gone; a negative result is refused as "no stock left".
Every argument an op uses must be a property in inputSchema. "example" holds arguments that return real records.`;

const ASK_GUIDE = `Forms (MCP elicitation): Cowork pauses the call and shows a short native form, so nobody types codes in chat.
- Setup form (on a read): the tool the main skill calls first, to choose what to work on, gets an "ask" that lets the
  person PICK from a list read live from your data:
  {message:"Which Engage request shall I prepare?", fields:[{arg:"request_id", title:"Engage request", type:"string",
  choices:{collection:"requests", value:"request_id", label:"{request_id} · {supplier_name} · {request_type} · {received_at}",
  where:[{field:"status", equals:"Open"}], sort:{field:"received_at", dir:"desc"}, limit:20}}]}
  The label shows what a person recognises (names, dates, amounts, status), never only an id. The form appears only when
  the call leaves the picked argument out, so the skill passes it straight through when the person already named it.
  Up to 3 more fields may shape the run (a period, a scope, a yes/no), each an argument of the tool with options or a
  boolean. Give the main skill's first tool a setup form whenever it takes an id, code or reference.
- Confirmation form (on a write the agent calls for ONE item at a time: submit, approve, send, book, cancel):
  {message:"Submit {paper_title} to the {committee} on {meeting_date}?", fields:[{arg, title, type: string|number|
  integer|boolean|date, options?:[…], choices?:{…}, description?, required?}]} — 1-4 fields, each an argument of that
  tool, letting the person confirm or adjust the key choices.
Flat values only; never ask for passwords, keys or tokens. A write that a review view commits has no "ask" (the review is
the confirmation). Choosing many records, or linked choices, belongs in a collect view rather than a form.`;

const BRAND_GUIDE = `Brand the server for the organisation (from the instruction or the evidence): brand.name; brand.primary and
brand.accent as #RRGGBB — the organisation's recognisable colours when it is real and well known (keep them faithful),
otherwise a tasteful palette that suits it; brand.header: gradient (modern), solid (corporate) or light (conservative:
banks, law, public sector); brand.font: sans, or serif for editorial, legal or financial brands; brand.logoText (2-3
letters); brand.tagline; brand.currency (ISO code). Never imitate a logo; the person can upload the real one.`;

const VIEW_GUIDE = `# MCP App views (you design them after save_demo_server, with save_views)
A view is an interactive, branded panel Cowork shows when a tool runs. Views are not a fixed set: design each one for a
moment in the skills above where a person needs more than chat, and give it the tools that moment needs.
- collect (start of a skill): the person must choose from many records, several linked choices, or items with
  dependencies (which orders to recover and which stock unit fulfils each; which papers go to which meeting). Use a
  picker block over a read-only launcher tool (a bundle returning the options and their dependencies in one call). A
  few simple fields or a yes/no belong in the tool's "ask" form instead, not a view.
- review (human in the loop, before a write): the skill proposes several changes to the system of record that a named
  person approves (reservations, transfers, submissions, payments, updates). Add a stage tool that takes the proposed
  items; its review block lets the person tick, edit and commit them: the view calls the write tool once per approved
  item and posts a summary to the chat.
- present (end of a skill, or a status question): what the work changed in the system or the state of the portfolio.
  Compose the blocks that tell that story — a hero or KPIs first, then a board (work by stage), timeline (deadlines,
  runs, meetings), chart (mix or trend), checklist (rule checks) or table (records, with row actions where a person
  acts next).
- record: one record in depth (hero, fields, related lists, actions) when a skill discusses one item.
The main skill (the one most of these tools serve) always gets a designed start and finish:
- start: nobody types ids or codes. A setup form on its first tool covers one pick plus a few options; a collect view
  covers choosing many records or linked choices.
- finish: a present view the skill opens as its last step, after writing its documents: the results dashboard of the
  run. Lead with a hero (the outcome in one line, with 2-4 stats) or KPIs, then the blocks that show what changed
  (checklist of checks, timeline of what happened, board by stage, table of records). Its tool returns the records the
  run touched (a bundle filtered by the chosen item, or a search). Design it to look outstanding in front of an audience.
Then choose any other moments that matter (1-5 views in all) and skip the rest. Views differ because their jobs differ: never
repeat a layout. Title each by what the person does, in the team's words ("Approve today's recovery batch"), and
set skill (its name) and moment (e.g. "Step 4 — before reserving units"). tools lists the tool that opens the view
(the one the skill calls at that moment; add another only if its result has the same shape). Tools the view calls
itself — commit, actions, submit — are not listed there, and a tool opens one view at most.
Each view is then written as an app for the chat by a designer who reads your blocks (what it shows and does) and its
brief: 2-4 sentences on the question the person has at this moment, the answer and the 3-5 figures to show first, the
exception that must stand out (name the record when the data has it, e.g. the planted issue) and the next step. Inline,
Cowork shows a view in about 640 × 440 pixels; the rest goes to full screen.

Blocks (1-7 per view, in reading order). width: full (default), half, third or two-thirds — views are about 720 px wide
inline, so pair only small blocks (a donut beside KPIs). path points into the tool result ("items", "item", "item.notes",
a bundle part such as "orders") or into the tool's arguments ("input.items"). Templates use {field} from the item and
{input.argument} from the arguments.
- hero {path?, title:"{field} …", subtitle?, status?:field, stats?:[{label, value:"{field}", format}]}
- kpis {path, items:[{label, metric: count|sum|avg|min|max, field?, where?:{field, equals}, format, tone?: good|warn|bad}]} 2-4
- chart {title, path, type: bar|donut|columns|line, groupBy, metric: count|sum|avg, field?, format?} line and columns
  over a date field show a trend
- table {title, path, columns:[{field, label, format}], statusField?, groupBy?, actions?}
- cards {title, path, titleField, subtitleField?, statusField?, fields?, actions?} for a handful of options or items
- board {title, path, laneField, lanes?:[lane order], titleField, subtitleField?, fields?} work by stage
- timeline {title, path, dateField, titleField, subtitleField?, statusField?} shows "now" and overdue items
- checklist {title, path, labelField, statusField, detailField?} rule or quality checks
- fields {title, path?, fields:[{field, label, format}]}
- review {title, path, key, titleField, columns, edit?:[{field, label, options?}], total?:{field, label, format},
  commit:{tool, args:{argument:"{field}"}, label, confirm?}, line, message}
  line: one line per committed item, may use {result.<path>} from the write's result (e.g. "{order_id}: {result.created.reservation_ref}");
  message: sent to the chat after committing, using {done}, {failed}, {skipped} and {list}.
- picker {title, path, key, titleField, subtitleField?, columns?, groupBy?, facets?:[≤3 fields], assign?:{label, path,
  match, on, titleField, fields?}, line, submit:{label, message, tool?, args?}}
  assign: for each chosen item the person picks a dependent option from assign.path where option[match] equals
  item[on]; line may use {option.<field>}; message uses {count} and {list}; args may use {keys} (the chosen keys).
- form {tool, title?, inputs?:[argument names], submitLabel, intro?, message?} a short form that runs a tool
- actions {path?, actions} buttons for one record · note {text, tone: brand|good|warn} one line of guidance
actions: [{label, tool, args:{argument:"{field}"}, confirm? (required for writes), primary?, message? (sent to the chat)}]
Formats: text, number, money, percent, date, datetime, due (relative; overdue shows red), progress (0-100 bar), status
(coloured chip), bool. save_views checks every path and field against the real example results and dry-runs every
commit, action and submit against the data, then tells you exactly what to fix.`;

function skillLines(skills: SkillSuggestion[]): string {
  return skills.map((s) => `## ${s.title} (skill: ${s.name})\nJob: ${s.job}\nInputs: ${s.inputs.join('; ')}\nOutputs: ${s.outputs.join('; ')}\nSteps:\n${s.steps.map((x, i) => `${i + 1}. [${x.uses}${x.tool ? `: ${x.tool}` : ''}] ${x.text}`).join('\n')}`).join('\n\n');
}

function brief(context: string, need: string, skills: string, evidence: string, contract: string[], current?: DemoServer, instruction?: string): string {
  return `${context}

# The system to stand in for
${need}
${skills ? `\n# The skills that will use it (design the tools and views for these moments)\n${skills}\n` : ''}${current ? `\n# Current demo server (tune it as instructed; keep tool names and argument names stable unless asked)\n${JSON.stringify({ name: current.name, system: current.system, description: current.description, brand: current.brand && { ...current.brand, logo: undefined }, tools: current.tools, views: current.views ?? [], collections: Object.fromEntries(Object.entries(current.seed).map(([k, rows]) => [k, rows.slice(0, 60)])) }).slice(0, 220_000)}\n\n# Instruction\n${instruction}\nApply it throughout: data values, names, places, products, statuses, branding and view titles. In save_demo_server send only what changes: collections you leave out are kept exactly as they are (send a changed collection in full), and leaving out tools keeps the current tools. Then save the views.\n` : ''}
# How to build it
1. Call save_demo_server with a convincing, internally consistent synthetic dataset and the MCP tools the skills call.
   Use the organisation's vocabulary, field names, statuses, products and realistic values from the evidence, but never copy
   real people's personal data: invent names. 3-6 collections, 15-50 records each, with ids that link collections (e.g.
   account_id on cases). Include the awkward cases the skills must handle (overdue, missing data, conflicts,
   exceptions). Dates around ${new Date().toISOString().slice(0, 10)}. Mark nothing as real.
   Tools: 3-10, snake_case, one action each, rich descriptions on every parameter, readOnly true except writes.${contract.length ? `\n   The skills already call these planned tools, so implement every one with exactly this name: ${contract.join(', ')}.` : ''}
   Plan the views first and include the tools they need (a bundle launcher for a picker, a stage tool for a review).
2. Then call save_views with the views, using the real results it shows you. Fix anything either tool reports and call
   it again.

${OP_GUIDE}

${ASK_GUIDE}

${BRAND_GUIDE}

${VIEW_GUIDE}

# MCP design rules
${guide('m365-capabilities.md').split('## Designing a justified MCP tool')[1] ?? ''}

# Evidence (for realism)
${evidence.slice(0, 250_000)}`;
}

type Built = { tools: DemoTool[]; data: Dataset; name: string; system: string; description: string; brand?: Brand };

/** The example result of every tool, compactly, so the views can be designed against real shapes. */
function examples(built: Built): string {
  return built.tools.map((t) => {
    try {
      const { result } = execute(t, JSON.parse(JSON.stringify(built.data)) as Dataset, t.example ?? {});
      return `- ${t.name}(${JSON.stringify(t.example ?? {}).slice(0, 400)}) →\n  ${JSON.stringify(shape(result)).slice(0, 2500)}`;
    } catch (error) {
      return `- ${t.name}: example failed — ${(error as Error).message}`;
    }
  }).join('\n');
}

/**
 * Builds a demo MCP server for a system the workshop needs, or tunes one built before, by having a model (with the person's own GitHub
 * Copilot) design its synthetic data, tools and MCP App views from the evidence and the skills that will call it. Every save is checked
 * and dry-run before it is kept. The server answers at its secret link for DEMO_DAYS days from the build, and is recorded on the workshop.
 */
export async function buildDemoServer(user: User, workshopId: string, input: { needId?: string; serverId?: string; instruction?: string }, say: Progress): Promise<ServerRef> {
  const workshop = await getWorkshop(user, workshopId);
  const existingRef = input.serverId ? workshop.servers.find((s) => s.id === input.serverId && s.kind === 'demo') : undefined;
  const current = existingRef?.token ? await readDemoServer(existingRef.token) : null;
  const need: ToolNeed | undefined = workshop.toolNeeds.find((n) => n.id === (input.needId ?? existingRef?.needId));
  if (!need && !current) throw new Error('Choose a system first.');
  const settings = await readSettings(user);
  const locale = settings.language ?? DEFAULT_LOCALE;
  const models = await listModels(await githubToken(user));
  const model = settings.analysisModel && models.some((m) => m.id === settings.analysisModel) ? settings.analysisModel : defaultModel(models);
  if (!model) throw new Error('No model is available to this account.');

  const toolNames = new Set([...(need?.tools.map((t) => t.name) ?? []), ...(current?.tools.map((t) => t.name) ?? [])]);
  const users = workshop.suggestions.filter((s) => s.tools.some((t) => toolNames.has(t)) || s.steps.some((x) => x.tool && toolNames.has(x.tool)));
  const needText = need
    ? `${need.system}\nWhy: ${need.why}\nPlanned tools:\n${need.tools.map((t) => `- ${t.name} (${t.readOnly ? 'read' : 'write'}${t.app ? `; the analysis suggests it opens a ${t.app} view` : ''}): ${t.description}`).join('\n')}`
    : `${current!.system}`;
  // A new server implements the planned tool names exactly, so skills forged before it exists already call it.
  const contract = !current && need ? need.tools.map((t) => t.name) : [];
  const context = `# Workshop\nOrganisation: ${workshop.context.customer} (brand the views for this organisation unless the instruction names another)\nProcess: ${workshop.context.process}\n${workshop.summary?.headline ?? ''}`;
  const { bundle } = fitEvidence(await evidenceBundle(user, workshop, 0), evidenceBudget(models.find((m) => m.id === model)?.promptTokens));

  let built: Built | undefined;
  let views: AppView[] | undefined;
  // Every call merges into a draft, so fixing a problem means sending only what changes (and tuning keeps the rest).
  const draft: { data: Dataset; tools: Map<string, DemoTool>; name?: string; system?: string; description?: string; brand?: Brand } = current
    ? { data: JSON.parse(JSON.stringify(current.seed)) as Dataset, tools: new Map(current.tools.map((t) => [t.name, t])), name: current.name, system: current.system, description: current.description, ...(current.brand ? { brand: current.brand } : {}) }
    : { data: {}, tools: new Map() };
  // Tuning starts from the current views, so a tune that changes one view keeps the others.
  const draftViews = new Map<string, AppView>((current?.views ?? []).map((v) => [v.id, v]));
  const schema = ServerArgs.partial({ name: true, system: true, collections: true, tools: true })
    .extend({ drop_tools: z.array(z.string()).optional().describe('Names of tools to remove.') });
  const saveServer = structuredTool('save_demo_server', current
    ? 'Save the tuned demo MCP server. Send only what changes: collections you send replace those collections (send each in full), tools you send are added or replace the tool of the same name, drop_tools removes tools; everything else is kept. Views come next with save_views.'
    : 'Save the demo MCP server: dataset, tools and brand. The first call sends everything; to fix problems send only what changes (collections and tools replace those with the same name; everything else you sent is kept). Views come next with save_views.', schema, (v) => {
    for (const [k, rows] of Object.entries(v.collections ?? {})) draft.data[k.replace(/[^A-Za-z0-9_]/g, '_')] = rows.slice(0, 200);
    for (const { ask, ...t } of v.tools ?? []) draft.tools.set(t.name, {
      ...t, op: t.op as DemoTool['op'],
      inputSchema: { type: 'object' as const, properties: t.inputSchema.properties as DemoTool['inputSchema']['properties'], required: t.inputSchema.required },
      ...(ask && ask.fields.length ? { ask } : {}),
    });
    for (const name of v.drop_tools ?? []) draft.tools.delete(name);
    if (v.name) draft.name = v.name;
    if (v.system) draft.system = v.system;
    if (v.description) draft.description = v.description;
    if (v.brand) draft.brand = { ...v.brand, ...(draft.brand?.logo ? { logo: draft.brand.logo } : {}) };
    const data = draft.data;
    const tools = [...draft.tools.values()];
    if (!Object.keys(data).length || !tools.length || !draft.name || !draft.system) return 'Not saved: send name, system, collections and tools.';
    if (JSON.stringify(data).length > 600_000) return 'Not saved: the dataset is too large; keep it under 600 KB.';
    const missing = contract.filter((n) => !tools.some((t) => t.name === n));
    const problems = [
      ...validateServer(tools, data), ...tools.flatMap((t) => askProblems(t, data)),
      ...missing.map((n) => `Implement the planned tool ${n} with exactly this name (the skills call it).`),
    ];
    if (problems.length) {
      console.log(`[build] save_demo_server: ${problems.length} problems\n${problems.slice(0, 20).join('\n')}`);
      say(`Fixing ${problems.length} problem${problems.length === 1 ? '' : 's'} in the tools`);
      return `Not saved. Fix these and call save_demo_server again, sending only the tools or collections that change:\n${problems.slice(0, 20).map((p) => `- ${p}`).join('\n')}`;
    }
    // A snapshot: later calls that fail must not change what was saved.
    built = { tools: JSON.parse(JSON.stringify(tools)) as DemoTool[], data: JSON.parse(JSON.stringify(data)) as Dataset, name: draft.name, system: draft.system, description: draft.description ?? '', ...(draft.brand ? { brand: draft.brand } : {}) };
    views = undefined;
    return `Saved: ${tools.length} tools over ${Object.keys(data).length} collections.\nNow design the views and call save_views${draftViews.size ? ` (the current views ${[...draftViews.keys()].join(', ')} are kept unless you change or drop them)` : ''}. The real result of each tool's example call (lists shortened):\n${examples(built)}`;
  });
  const saveViews = structuredTool('save_views', 'Save the MCP App views, each designed for a moment in the skills. Views are kept by id: to fix one, send just that view.', ViewsArgs, (v) => {
    if (!built) return 'Call save_demo_server first.';
    for (const view of v.views as AppView[]) draftViews.set(view.id, view);
    for (const id of v.drop ?? []) draftViews.delete(id);
    const list = [...draftViews.values()];
    const openers = new Map<string, string[]>();
    for (const view of list) for (const t of view.tools) openers.set(t, [...(openers.get(t) ?? []), view.id]);
    const problems = [
      ...(list.length > 5 ? [`Keep at most 5 views; remove extras with drop: [ids]. Saved so far: ${list.map((x) => x.id).join(', ')}.`] : []),
      ...[...openers].filter(([, ids]) => ids.length > 1).map(([t, ids]) => `${t} is listed in views ${ids.join(' and ')}; a tool opens one view, so keep it in one.`),
      ...list.flatMap((view) => viewProblems(view, built!.tools, built!.data)),
    ];
    if (problems.length) {
      console.log(`[build] save_views: ${problems.length} problems\n${problems.slice(0, 24).join('\n')}`);
      say(`Fixing ${problems.length} problem${problems.length === 1 ? '' : 's'} in the views`);
      return `Not saved. Fix these and call save_views again with just the views that change:\n${problems.slice(0, 24).map((p) => `- ${p}`).join('\n')}`;
    }
    views = list;
    return `Saved ${list.length} views: ${list.map((x) => `${x.title} (${x.purpose})`).join('; ')}.`;
  });

  say(current ? 'Tuning the demo server' : `Designing a demo ${need!.system}`);
  // A tune after the language changed rewrites the whole server in the new language.
  const relanguage = current && (current.locale ?? DEFAULT_LOCALE) !== locale
    ? `\n\nThe current server is written in ${localeInfo(current.locale ?? DEFAULT_LOCALE).english}. Rewrite it in ${localeInfo(locale).english} as part of this tune: send every collection in full with its person-readable values translated (keep keys, ids and enum values), every tool with its title, description and form text translated, and every view.`
    : '';
  await runAgent({
    user, model, effort: 'medium',
    system: `You design realistic synthetic demo systems, with purpose-built, branded MCP App views, for Microsoft Copilot demonstrations. Respond only by calling save_demo_server and then save_views.\n\n${languageInstruction(locale)}`,
    prompt: brief(context, needText, skillLines(users), evidenceText(bundle), contract, current ?? undefined, input.instruction) + relanguage,
    tools: [saveServer, saveViews],
    // Tuning a server needs a model: only a new server from the plan is scripted.
    demo: current || !need ? undefined : (run) => demoServer(run, { need, workshop, users }),
    onProgress: say,
    until: () => (!built ? 'Call save_demo_server now (fix any problems it reported).' : !views ? 'Call save_views now with the views, fixing any problems it reported.' : undefined),
    maxTurns: 4,
  });
  if (!built) throw new Error('The demo server could not be created. Try again.');
  const result = built;
  // If no views were saved, keep the current ones that still work with the new tools and data.
  const kept = views ?? (current?.views ?? []).filter((v) => viewProblems(v, result.tools, result.data).length === 0);
  if (!views) say(kept.length ? 'Kept the current views' : 'Saved without views — tune the server to design them');
  // A view saved again keeps the app it had, as the starting point of its new design (and a fallback while that still works).
  const designed = kept.map((v) => {
    const before = current?.views?.find((c) => c.id === v.id);
    return !v.app && before?.app ? { ...v, app: before.app } : v;
  });

  const token = current?.token ?? newToken();
  const server: DemoServer = {
    token, partition: user.partition, workshopId, name: result.name, system: result.system, description: result.description,
    createdAt: current?.createdAt ?? now(), expiresAt: new Date(Date.now() + DEMO_DAYS * 86_400_000).toISOString(),
    tools: result.tools, seed: result.data, data: JSON.parse(JSON.stringify(result.data)), calls: current?.calls ?? 0,
    // An uploaded logo survives tuning.
    ...(result.brand || current?.brand?.logo ? { brand: { ...(result.brand ?? current!.brand!), ...(current?.brand?.logo ? { logo: current.brand.logo } : {}) } } : {}),
    // The views answer with their blocks until their apps are designed and proven again below.
    views: designed.map(({ app: _app, ...v }) => v),
    locale,
  };
  await saveDemoServer(server);
  const ref: ServerRef = {
    id: existingRef?.id ?? newId('m_'), kind: 'demo', name: server.name, system: server.system, url: demoUrl(token, publicOrigin()), token,
    toolNames: server.tools.map((t) => t.name), tools: server.tools.map(toolSummary), views: viewSummaries(server.views),
    ...(need ? { needId: need.id } : existingRef?.needId ? { needId: existingRef.needId } : {}),
    createdAt: server.createdAt, expiresAt: server.expiresAt,
  };
  await updateWorkshop(user, workshopId, (w) => {
    w.servers = [...w.servers.filter((s) => s.id !== ref.id), ref];
  });
  // Until its views are written as apps for the chat and proven in a browser, the server answers with their blocks.
  if (designed.length) {
    const author = settings.authorModel && models.some((m) => m.id === settings.authorModel) ? settings.authorModel : model;
    const apps = await designViewApps({ user, model: author, server, views: designed, workshop, instruction: input.instruction, say }).catch((error) => {
      console.warn(`[build] the views were not designed: ${(error as Error).message}`);
      return designed.map((v) => (v.app ? v : { ...v, fallback: `The designed views could not be made: ${(error as Error).message}`.slice(0, 600) }));
    });
    if (apps !== designed) {
      await updateDemoServer(token, (s) => { s.views = apps; });
      ref.views = viewSummaries(apps);
      await updateWorkshop(user, workshopId, (w) => {
        const saved = w.servers.find((s) => s.id === ref.id);
        if (saved) saved.views = ref.views;
      });
    }
  }
  return ref;
}
