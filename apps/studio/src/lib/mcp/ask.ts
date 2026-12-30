/**
 * Forms for demo tools (MCP elicitation, form mode). Cowork renders the form natively while the tool call waits.
 * On a write the form confirms the call: the answer fills or confirms its arguments before anything changes. On a
 * read it is a setup form: when the call leaves out what to work on, the person picks it from a list read live from
 * the synthetic data, so nobody types codes or ids.
 */
import type { T } from '../i18n/translate';
import { fitText } from '../text-fit';
import type { Ask, AskField, Choices, Dataset, DemoTool } from './types';

/** The person's answer to a form: accepted with the values given, declined, or closed without an answer. */
export type ElicitResult = { action: 'accept' | 'decline' | 'cancel'; content?: Record<string, unknown> };
/** Form mode is the default when `mode` is omitted, which every protocol version accepts. */
export type ElicitParams = { message: string; requestedSchema: { type: 'object'; properties: Record<string, Record<string, unknown>>; required?: string[] } };
/** Shows a form through the client (elicitation/create) and waits for the person's answer. */
export type Elicit = (params: ElicitParams) => Promise<ElicitResult>;

/** Key of the single input request in an MCP 2026-07-28 `input_required` result. */
export const ASK_KEY = 'confirm';
/** Most fields a form may have. */
export const MAX_ASK_FIELDS = 5;
/** Most options a pick list offers; a longer list belongs in a collect view. */
export const MAX_CHOICES = 50;
/** Titled single-select enums (`oneOf` of const and title) arrived in MCP 2025-11-25; earlier clients read `enumNames`. */
export const TITLED_ENUMS = '2025-11-25';

/** Arguments a read's setup form fills: those it requires or offers choices for. */
export const pickedArgs = (tool: Pick<DemoTool, 'readOnly' | 'ask'>): string[] =>
  tool.readOnly && tool.ask ? tool.ask.fields.filter((f) => f.required || f.choices).map((f) => f.arg) : [];

const scalar = (v: unknown) => v !== undefined && v !== null && v !== '' && typeof v !== 'object';
const fillRow = (template: string, row: Record<string, unknown>) =>
  template.replace(/\{([\w.]+)\}/g, (_, k: string) => { const v = k.split('.').reduce<unknown>((o, p) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[p] : undefined), row); return scalar(v) ? String(v) : ''; })
    // An empty field leaves no stray separator: "R-1 · · Priya" reads "R-1 · Priya".
    .replace(/\s*([·|])(?:\s*[·|])+\s*/gu, ' $1 ').replace(/^[\s·|,]+|[\s·|,]+$/gu, '').replace(/\s{2,}/g, ' ');

/** The options a field offers, read from the data now: filtered, sorted, one per value, at most MAX_CHOICES. */
export function choiceOptions(choices: Choices, data: Dataset = {}): { value: string; label: string }[] {
  const rows = data[choices.collection] ?? [];
  const matches = rows.filter((r) => (choices.where ?? []).every((w) => String(r[w.field] ?? '').toLowerCase() === String(w.equals).toLowerCase()));
  if (choices.sort) {
    const { field, dir } = choices.sort;
    const sign = dir === 'desc' ? -1 : 1;
    matches.sort((a, b) => {
      const x = a[field], y = b[field];
      const nx = Number(x), ny = Number(y);
      const c = scalar(x) && scalar(y) && Number.isFinite(nx) && Number.isFinite(ny) ? nx - ny : String(x ?? '').localeCompare(String(y ?? ''));
      return c * sign;
    });
  }
  const seen = new Set<string>();
  const out: { value: string; label: string }[] = [];
  const limit = Math.max(1, Math.min(MAX_CHOICES, choices.limit ?? 25));
  for (const r of matches) {
    const v = r[choices.value];
    if (!scalar(v) || seen.has(String(v))) continue;
    seen.add(String(v));
    const label = choices.label ? fillRow(choices.label, r) : '';
    out.push({ value: String(v), label: (label || String(v)).slice(0, 160) });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * What is wrong with a tool's form, in words the model can act on: fields that are not arguments, a read with nothing to pick, and
 * choices that do not fit the data or leave nothing to pick.
 */
export function askProblems(tool: DemoTool, data?: Dataset): string[] {
  const ask = tool.ask;
  if (!ask) return [];
  const problems: string[] = [];
  if (!ask.message.trim()) problems.push(`${tool.name}: ask.message is empty.`);
  if (!ask.fields.length || ask.fields.length > MAX_ASK_FIELDS) problems.push(`${tool.name}: ask needs 1-${MAX_ASK_FIELDS} fields.`);
  const props = tool.inputSchema.properties ?? {};
  for (const f of ask.fields) if (!props[f.arg]) problems.push(`${tool.name}: ask field "${f.arg}" must be an argument in inputSchema.properties.`);
  for (const m of ask.message.matchAll(/\{(\w+)\}/g)) if (!props[m[1]]) problems.push(`${tool.name}: ask.message uses {${m[1]}}, which is not an argument.`);
  if (tool.readOnly && !pickedArgs(tool).length) {
    problems.push(`${tool.name}: a read asks only to let the person pick what to work on. Give the picked field "choices" (or required: true); the form then shows only when the call leaves it out.`);
  }
  for (const f of ask.fields) {
    const c = f.choices;
    if (!c) continue;
    if (f.type !== 'string') problems.push(`${tool.name}: ask field "${f.arg}" has choices, so its type must be "string".`);
    if (!data) continue;
    const rows = data[c.collection];
    if (!rows) { problems.push(`${tool.name}: ask field "${f.arg}" choices.collection "${c.collection}" is not a collection. Collections: ${Object.keys(data).join(', ')}.`); continue; }
    const fields = new Set(rows.slice(0, 40).flatMap((r) => Object.keys(r)));
    for (const [name, what] of [[c.value, 'choices.value'], ...(c.where ?? []).map((w) => [w.field, 'choices.where.field']), ...(c.sort ? [[c.sort.field, 'choices.sort.field']] : [])] as const) {
      if (!fields.has(name)) problems.push(`${tool.name}: ask field "${f.arg}" ${what} "${name}" is not a field of ${c.collection}. Fields: ${[...fields].slice(0, 30).join(', ')}.`);
    }
    for (const m of (c.label ?? '').matchAll(/\{([\w.]+)\}/g)) if (!fields.has(m[1].split('.')[0]!)) problems.push(`${tool.name}: ask field "${f.arg}" choices.label uses {${m[1]}}, which is not a field of ${c.collection}.`);
    if (!problems.length && !choiceOptions(c, data).length) problems.push(`${tool.name}: ask field "${f.arg}" offers no choices: no record of ${c.collection} matches choices.where. Loosen it or fix the data.`);
    // A read asks only so the person can pick; a list of one leaves nothing to pick.
    else if (!problems.length && tool.readOnly && choiceOptions(c, data).length === 1) problems.push(`${tool.name}: ask field "${f.arg}" offers one choice, so there is nothing to pick. Let its choices offer every record the person could work on, or drop the form and say in the description which value to pass.`);
  }
  return problems;
}

/** Whether a call shows its form: a write always confirms; a read asks only when an argument to pick is missing. */
export function needsForm(tool: DemoTool, args: Record<string, unknown>): boolean {
  if (!tool.ask?.fields.length) return false;
  if (!tool.readOnly) return true;
  return pickedArgs(tool).some((a) => !scalar(args[a]));
}

/** The JSON Schema of one form field; choices become a single-select list in the form the client understands. */
function fieldSchema(f: AskField, current: unknown, data: Dataset | undefined, titled: boolean): Record<string, unknown> {
  const base: Record<string, unknown> = { title: f.title, ...(f.description ? { description: f.description } : {}) };
  if (f.type === 'boolean') return { type: 'boolean', ...base, ...(typeof current === 'boolean' ? { default: current } : {}) };
  if (f.type === 'number' || f.type === 'integer') return { type: f.type, ...base, ...(scalar(current) && Number.isFinite(Number(current)) ? { default: Number(current) } : {}) };
  const options = f.choices ? choiceOptions(f.choices, data) : (f.options ?? []).map((o) => ({ value: o, label: o }));
  if (options.length) {
    const values = options.map((o) => o.value);
    const chosen = scalar(current) && values.includes(String(current)) ? { default: String(current) } : {};
    if (!f.choices) return { type: 'string', ...base, enum: values, ...chosen };
    return titled
      ? { type: 'string', ...base, oneOf: options.map((o) => ({ const: o.value, title: o.label })), ...chosen }
      : { type: 'string', ...base, enum: values, enumNames: options.map((o) => o.label), ...chosen };
  }
  return { type: 'string', ...base, ...(f.type === 'date' ? { format: 'date' } : {}), ...(scalar(current) ? { default: String(current) } : {}) };
}

/**
 * The elicitation/create params: the message with {argument} values filled in, current values as defaults, and
 * choices read from the data now. `titled` uses the 2025-11-25 titled enum; otherwise `enum` with `enumNames`.
 */
export function askParams(ask: Ask, args: Record<string, unknown>, opts: { data?: Dataset; titled?: boolean } = {}): ElicitParams {
  const message = fitText(ask.message.replace(/\{(\w+)\}/g, (_, k: string) => (scalar(args[k]) ? String(args[k]) : '…')), 500, 500);
  const properties: Record<string, Record<string, unknown>> = {};
  for (const f of ask.fields.slice(0, MAX_ASK_FIELDS)) properties[f.arg] = fieldSchema(f, args[f.arg], opts.data, opts.titled ?? false);
  const required = ask.fields.filter((f) => (f.required || f.choices) && properties[f.arg]).map((f) => f.arg);
  return { message, requestedSchema: { type: 'object', properties, ...(required.length ? { required } : {}) } };
}

/** A client without forms that leaves out what to work on gets the choices instead, to offer the person in chat. */
export function chooseResult(tool: DemoTool, args: Record<string, unknown>, data: Dataset, t?: T): Record<string, unknown> {
  const ask = tool.ask!;
  const missing = new Set(pickedArgs(tool).filter((a) => !scalar(args[a])));
  return {
    status: 'choose',
    message: ask.message.replace(/\{(\w+)\}/g, (_, k: string) => (scalar(args[k]) ? String(args[k]) : '…')),
    hint: t ? t('mcp.chooseHint') : 'Show the person these options, then call this tool again with their choice.',
    choose: ask.fields.filter((f) => missing.has(f.arg)).map((f) => ({
      arg: f.arg, title: f.title,
      options: f.choices ? choiceOptions(f.choices, data) : (f.options ?? []).map((o) => ({ value: o, label: o })),
    })),
  };
}

/** A well-formed answer, or cancel. */
export function readAnswer(value: unknown): ElicitResult {
  const r = value as ElicitResult | undefined;
  if (!r || !['accept', 'decline', 'cancel'].includes(r.action)) return { action: 'cancel' };
  return r.action === 'accept' && r.content && typeof r.content === 'object' ? { action: 'accept', content: r.content } : { action: r.action };
}

/** Accepted values replace the form's own arguments, coerced to their declared types; nothing else changes. */
export function applyAnswer(ask: Ask, args: Record<string, unknown>, content: Record<string, unknown> = {}): Record<string, unknown> {
  const out = { ...args };
  for (const f of ask.fields) {
    const v = content[f.arg];
    if (!scalar(v)) continue;
    out[f.arg] = f.type === 'number' || f.type === 'integer' ? Number(v) : f.type === 'boolean' ? v === true || v === 'true' : String(v);
  }
  return out;
}

/** What a tool returns when the person declines or closes its form: its status, that nothing changed, and a message for the agent. */
export function notConfirmed(action: 'decline' | 'cancel', t?: T, read = false): Record<string, unknown> {
  if (read) return { status: action === 'decline' ? 'declined' : 'cancelled', changed: false, message: t ? t('mcp.notChosen') : 'The person did not pick anything in the form. Ask them what to work on.' };
  return action === 'decline'
    ? { status: 'declined', changed: false, message: t ? t('mcp.declined') : 'The user declined in the confirmation form, so nothing was changed.' }
    : { status: 'cancelled', changed: false, message: t ? t('mcp.cancelled') : 'The confirmation form was closed without an answer, so nothing was changed. Ask the user how to proceed.' };
}

/** Per-request client capabilities (MCP 2026-07-28 and later); undefined for earlier clients. */
export function requestCapabilities(params?: Record<string, unknown>): Record<string, unknown> | undefined {
  const meta = params?._meta as Record<string, unknown> | undefined;
  const caps = meta?.['io.modelcontextprotocol/clientCapabilities'];
  return caps && typeof caps === 'object' ? caps as Record<string, unknown> : undefined;
}

/** An elicitation capability that includes form mode (an empty object means form only). */
export function formsSupported(elicitation: unknown): boolean {
  if (!elicitation || typeof elicitation !== 'object') return false;
  const modes = Object.keys(elicitation);
  return !modes.length || modes.includes('form');
}
