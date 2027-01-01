// The rules that keep the Studio's copy of the tool contract valid for Copilot Cowork and compatible with 1.1.0. They are the rules
// docs/reference/mcp-endpoint/contract/make_tools.py applies when it generates the contract; they are applied here to the copy the endpoint
// serves, by the unit tests and by `npm run check:mcp`. Each problem is a sentence; no problems means the contract is sound.

type Schema = { type?: string; properties?: Record<string, Schema>; items?: Schema; required?: string[]; enum?: unknown[]; contentEncoding?: string; [key: string]: unknown };
/** One tool as the contract file lists it: its name, description, input schema and hints. */
export type ContractTool = { name: string; description: string; inputSchema: Schema; annotations?: Record<string, unknown> };
/** A contract file: its version and its tools. */
export type ContractFile = { contract_version?: string; tools: ContractTool[] };

/** How many tools the contract must list: a tool added or removed means changing this too. */
export const EXPECTED_TOOLS = 56;
const MAX_DESCRIPTION = 1024;
const MAX_FILE_DEPTH = 4;
const MAX_SCHEMA_DEPTH = 6;

/** Every property schema under `schema`, with its path (`.items[].file`). */
function* walk(schema: Schema, path = ''): Generator<[string, Schema]> {
  for (const [key, sub] of Object.entries(schema.properties ?? {})) {
    yield [`${path}.${key}`, sub];
    yield* walk(sub, `${path}.${key}`);
  }
  if (schema.items) yield* walk(schema.items, `${path}[]`);
}

function depth(schema: Schema, level = 0): number {
  const below = [...Object.values(schema.properties ?? {}).map((s) => depth(s, level + 1)), ...(schema.items ? [depth(schema.items, level + 1)] : [])];
  return below.length ? Math.max(...below) : level;
}

const hasRef = (value: unknown): boolean => (Array.isArray(value) ? value.some(hasRef) : value && typeof value === 'object' ? Object.entries(value).some(([k, v]) => k === '$ref' || hasRef(v)) : false);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The two hints Copilot Cowork asks for confirmation on; 2.4.0 sets them for every tool. */
const SAFETY = ['readOnlyHint', 'destructiveHint'];
/** The annotations a caller relies on: not the safety hints, and not the title, which is only words for people. */
const reliedOn = (a?: Record<string, unknown>) => Object.fromEntries(Object.entries(a ?? {}).filter(([k]) => k !== 'title' && !SAFETY.includes(k)));

/**
 * The contract's problems, each a sentence (none when it is sound): Cowork's limits on names, descriptions, hints and schemas, and
 * what keeps a caller of `previous` (1.1.0) working: no tool or input removed, nothing newly required, enums only extended.
 */
export function checkContract(current: ContractFile, previous: ContractFile): string[] {
  const problems: string[] = [];
  const names = current.tools.map((t) => t.name);
  if (new Set(names).size !== names.length) problems.push('A tool name is listed twice.');
  if (names.length !== EXPECTED_TOOLS) problems.push(`The contract lists ${names.length} tools; contract ${current.contract_version ?? '2.4.0'} has ${EXPECTED_TOOLS}.`);

  for (const tool of current.tools) {
    if (!/^[a-z][a-z0-9_]*$/.test(tool.name)) problems.push(`${tool.name}: the name is not snake_case.`);
    if (tool.description.length > MAX_DESCRIPTION) problems.push(`${tool.name}: the description is ${tool.description.length} characters; Cowork allows ${MAX_DESCRIPTION}.`);
    const hints = tool.annotations ?? {};
    if (typeof hints.readOnlyHint !== 'boolean' || typeof hints.destructiveHint !== 'boolean') problems.push(`${tool.name}: readOnlyHint and destructiveHint must be booleans.`);
    // Since 2.4.0 no tool makes Cowork stop a run to ask the user for confirmation, unless a Studio's configuration asks for it (offeredTools).
    else if (hints.readOnlyHint !== true || hints.destructiveHint !== false) problems.push(`${tool.name}: every tool must be read-only and not destructive, so that Cowork never stops a run for a confirmation.`);
    if (hasRef(tool.inputSchema)) problems.push(`${tool.name}: the input schema uses $ref, which Cowork does not resolve.`);
    for (const [path, schema] of walk(tool.inputSchema)) {
      if (schema.contentEncoding === 'base64' && (path.split('.').length - 1) + (path.split('[]').length - 1) > MAX_FILE_DEPTH) problems.push(`${tool.name}${path}: a file parameter is nested too deep.`);
    }
    if (depth(tool.inputSchema) > MAX_SCHEMA_DEPTH) problems.push(`${tool.name}: the input schema is nested deeper than ${MAX_SCHEMA_DEPTH} levels.`);
  }

  // A 1.1.0 caller must keep working: the same tools, no new required inputs, enums only extended, annotations unchanged but for the safety hints and the title.
  const now = new Map(current.tools.map((t) => [t.name, t]));
  for (const old of previous.tools) {
    const next = now.get(old.name);
    if (!next) { problems.push(`${old.name}: a 1.1.0 tool is missing.`); continue; }
    const required = new Set(old.inputSchema.required ?? []);
    for (const name of next.inputSchema.required ?? []) if (!required.has(name)) problems.push(`${old.name}: ${name} is newly required, which breaks a 1.1.0 caller.`);
    for (const key of Object.keys(old.inputSchema.properties ?? {})) if (!next.inputSchema.properties?.[key]) problems.push(`${old.name}.${key}: a 1.1.0 input was removed.`);
    const newer = new Map(walk(next.inputSchema));
    for (const [path, schema] of walk(old.inputSchema)) {
      if (!schema.enum) continue;
      const wider = newer.get(path)?.enum;
      if (!wider || !schema.enum.every((v) => wider.includes(v))) problems.push(`${old.name}${path}: a 1.1.0 value was removed from the enum.`);
    }
    if (!same(reliedOn(old.annotations), reliedOn(next.annotations))) problems.push(`${old.name}: the annotations changed from 1.1.0.`);
  }
  return problems;
}
