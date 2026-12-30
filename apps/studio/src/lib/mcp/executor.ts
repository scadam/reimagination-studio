import type { Dataset, DemoTool, Effect, Filter, Row } from './types';

/** A demo tool call that cannot be answered (an argument missing, no such record); its message is the error the caller sees. */
export class ToolError extends Error {}

const lower = (v: unknown) => String(v ?? '').toLowerCase();
const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

function compareValues(a: unknown, b: unknown): number {
  const na = typeof a === 'number' ? a : Number(a), nb = typeof b === 'number' ? b : Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb) && String(a).trim() !== '' && String(b).trim() !== '') return na - nb;
  const da = Date.parse(String(a)), db = Date.parse(String(b));
  if (!Number.isNaN(da) && !Number.isNaN(db) && /\d{4}-\d{2}/.test(String(a)) && /\d{4}-\d{2}/.test(String(b))) return da - db;
  return lower(a).localeCompare(lower(b));
}

function matches(row: Row, filter: Filter, value: unknown): boolean {
  const field = row[filter.field];
  switch (filter.match) {
    case 'eq': return lower(field) === lower(value);
    case 'contains': return lower(field).includes(lower(value));
    case 'gte': case 'after': return compareValues(field, value) >= 0;
    case 'lte': case 'before': return compareValues(field, value) <= 0;
    case 'in': {
      const options = Array.isArray(value) ? value : String(value).split(',');
      return options.map(lower).map((s) => s.trim()).includes(lower(field));
    }
    default: return true;
  }
}

function applyFilters(rows: Row[], filters: Filter[] | undefined, args: Record<string, unknown>): Row[] {
  let out = rows;
  for (const f of filters ?? []) {
    const value = args[f.arg];
    if (isEmpty(value)) continue;
    out = out.filter((row) => matches(row, f, value));
  }
  return out;
}

function collection(data: Dataset, name: string): Row[] {
  const rows = data[name];
  if (!rows) throw new ToolError(`Unknown collection ${name}.`);
  return rows;
}

/** Filter, free-text match on a "query" argument, and sort — shared by search and bundle. */
function select(rows: Row[], spec: { text?: string[]; filters?: Filter[]; sort?: { field: string; dir: 'asc' | 'desc' } }, args: Record<string, unknown>, queryAllFields = true): Row[] {
  let out = applyFilters(rows, spec.filters, args);
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  if (query && (spec.text?.length || queryAllFields)) {
    const words = lower(query).split(/\s+/).filter(Boolean);
    const fields = spec.text?.length ? spec.text : Object.keys(out[0] ?? {});
    out = out.filter((row) => {
      const hay = fields.map((f) => lower(row[f])).join(' ');
      return words.every((w) => hay.includes(w));
    });
  }
  if (spec.sort) {
    const dir = spec.sort.dir === 'desc' ? -1 : 1;
    out = [...out].sort((a, b) => dir * compareValues(a[spec.sort!.field], b[spec.sort!.field]));
  }
  return out;
}

/** A list argument, also accepted as a JSON string (some clients send it that way). */
function listArg(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') { try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : null; } catch { return null; } }
  return null;
}

/** Side effects on related records (e.g. a reservation increments the stock position's committed units). */
function applyEffects(effects: Effect[] | undefined, data: Dataset, args: Record<string, unknown>, created?: Row): void {
  for (const e of effects ?? []) {
    const id = args[e.arg] ?? created?.[e.arg];
    if (isEmpty(id)) continue;
    const row = (data[e.collection] ?? []).find((r) => lower(r[e.key]) === lower(id));
    if (!row) throw new ToolError(`No ${e.collection} record found with ${e.key} = ${String(id)}.`);
    for (const [field, by] of Object.entries(e.increment ?? {})) {
      const next = (Number(row[field]) || 0) + by;
      if (next < 0) throw new ToolError(`${e.collection} ${String(id)} has no ${field} left.`);
      row[field] = next;
    }
    if (e.set) Object.assign(row, e.set);
    row.updated_at = new Date().toISOString();
  }
}

/** Run one tool against the dataset. Writes mutate `data` in place; the caller persists it. */
export function execute(tool: DemoTool, data: Dataset, args: Record<string, unknown>): { result: unknown; wrote: boolean } {
  const op = tool.op;
  for (const required of tool.inputSchema.required ?? []) {
    if (isEmpty(args[required])) throw new ToolError(`Missing required argument: ${required}.`);
  }
  switch (op.kind) {
    case 'search': {
      const rows = select(collection(data, op.collection), op, args);
      const limit = Math.max(1, Math.min(100, Number(args.limit) || op.limit || 25));
      return { result: { total: rows.length, returned: Math.min(limit, rows.length), items: rows.slice(0, limit) }, wrote: false };
    }
    case 'bundle': {
      const out: Record<string, unknown> = {};
      const totals: Record<string, number> = {};
      for (const part of op.parts) {
        // A query only narrows the parts that name text fields, so options and dependencies stay complete.
        const rows = select(collection(data, part.collection), part, args, false);
        totals[part.as] = rows.length;
        out[part.as] = rows.slice(0, Math.max(1, Math.min(200, part.limit ?? 60)));
      }
      return { result: { ...out, totals }, wrote: false };
    }
    case 'stage': {
      const list = listArg(args[op.items]);
      if (!list?.length) throw new ToolError(`Pass the proposed items in ${op.items} (a list).`);
      const rows = op.collection ? collection(data, op.collection) : [];
      const items = list.slice(0, 100).map((raw) => {
        const item: Row = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Row) } : { value: raw };
        if (op.collection && op.key) {
          const id = item[op.key!];
          const found = isEmpty(id) ? undefined : rows.find((r) => !isEmpty(r[op.match ?? op.key!]) && lower(r[op.match ?? op.key!]) === lower(id));
          item.found = Boolean(found);
          if (found) for (const f of op.include?.length ? op.include : Object.keys(found)) if (item[f] === undefined) item[f] = found[f];
        }
        return item;
      });
      return { result: { items, count: items.length, staged: true, note: 'Proposed only: nothing has been written. The person reviews and commits these.' }, wrote: false };
    }
    case 'get': {
      const id = args[op.arg];
      if (isEmpty(id)) throw new ToolError(`Missing required argument: ${op.arg}.`);
      const item = collection(data, op.collection).find((row) => lower(row[op.key]) === lower(id));
      if (!item) throw new ToolError(`No ${op.collection} record found with ${op.key} = ${String(id)}.`);
      const related: Record<string, Row[]> = {};
      for (const inc of op.include ?? []) {
        related[inc.as] = (data[inc.collection] ?? []).filter((row) => lower(row[inc.field]) === lower(item[op.key])).slice(0, 50);
      }
      return { result: { item, ...related }, wrote: false };
    }
    case 'aggregate': {
      const rows = applyFilters(collection(data, op.collection), op.filters, args);
      const measure = (group: Row[]) => {
        if (op.metric === 'count') return group.length;
        const values = group.map((r) => Number(r[op.field ?? ''])).filter(Number.isFinite);
        if (!values.length) return null;
        if (op.metric === 'sum') return Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
        if (op.metric === 'avg') return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;
        return op.metric === 'min' ? Math.min(...values) : Math.max(...values);
      };
      if (!op.groupBy) return { result: { metric: op.metric, field: op.field ?? null, value: measure(rows), rows: rows.length }, wrote: false };
      const groups = new Map<string, Row[]>();
      for (const row of rows) {
        const key = String(row[op.groupBy] ?? '(blank)');
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      return { result: { metric: op.metric, field: op.field ?? null, groups: [...groups].map(([group, g]) => ({ group, value: measure(g), rows: g.length })) }, wrote: false };
    }
    case 'create': {
      const rows = collection(data, op.collection);
      const next = rows.reduce((max, row) => Math.max(max, Number(String(row[op.key] ?? '').replace(/\D+/g, '')) || 0), 0) + 1;
      const record: Row = { [op.key]: `${op.prefix}${String(next).padStart(4, '0')}`, ...(op.defaults ?? {}) };
      for (const f of op.fields) if (!isEmpty(args[f.arg])) record[f.field] = args[f.arg];
      record.created_at ??= new Date().toISOString();
      record.synthetic = true;
      applyEffects(op.also, data, args, record);
      rows.push(record);
      return { result: { created: record, note: 'Synthetic demo record; nothing was written to a real system.' }, wrote: true };
    }
    case 'update': {
      const id = args[op.arg];
      const item = collection(data, op.collection).find((row) => lower(row[op.key]) === lower(id));
      if (!item) throw new ToolError(`No ${op.collection} record found with ${op.key} = ${String(id)}.`);
      const changed: string[] = [];
      for (const f of op.fields) if (!isEmpty(args[f.arg])) { item[f.field] = args[f.arg]; changed.push(f.field); }
      if (!changed.length) throw new ToolError('Nothing to update: supply at least one field.');
      applyEffects(op.also, data, args, item);
      item.updated_at = new Date().toISOString();
      return { result: { updated: item, changed, note: 'Synthetic demo record; nothing was written to a real system.' }, wrote: true };
    }
    case 'action': {
      let record: Row | undefined;
      if (op.collection && op.key && op.arg) {
        record = collection(data, op.collection).find((row) => lower(row[op.key!]) === lower(args[op.arg!]));
        if (!record) throw new ToolError(`No ${op.collection} record found with ${op.key} = ${String(args[op.arg])}.`);
        if (op.set) Object.assign(record, op.set, { updated_at: new Date().toISOString() });
      }
      applyEffects(op.also, data, args, record);
      const message = op.message.replace(/\{(\w+)\}/g, (_, name: string) => String(args[name] ?? record?.[name] ?? ''));
      return { result: { ok: true, message, ...(record ? { record } : {}), note: 'Simulated action on synthetic data.' }, wrote: Boolean((record && op.set) || op.also?.length) };
    }
  }
}

/** Static checks plus a dry run of every example; returns problems for the model to fix. */
export function validateServer(tools: DemoTool[], data: Dataset): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  for (const tool of tools) {
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(tool.name)) problems.push(`${tool.name}: use a snake_case name.`);
    if (names.has(tool.name)) problems.push(`${tool.name}: duplicate name.`);
    names.add(tool.name);
    const coll = (tool.op as { collection?: string }).collection;
    if (coll && !data[coll]) problems.push(`${tool.name}: collection "${coll}" does not exist.`);
    for (const e of (tool.op as { also?: Effect[] }).also ?? []) {
      if (!data[e.collection]) problems.push(`${tool.name}: side-effect collection "${e.collection}" does not exist.`);
    }
    const props = tool.inputSchema.properties ?? {};
    const parts = tool.op.kind === 'bundle' ? tool.op.parts ?? [] : [];
    if (tool.op.kind === 'bundle') {
      if (!parts.length) problems.push(`${tool.name}: a bundle needs at least one part.`);
      for (const p of parts) if (!data[p.collection]) problems.push(`${tool.name}: bundle part "${p.as}" uses collection "${p.collection}", which does not exist.`);
      if (new Set(parts.map((p) => p.as)).size !== parts.length) problems.push(`${tool.name}: bundle parts need distinct "as" names.`);
    }
    if (tool.op.kind === 'stage') {
      if (!props[tool.op.items]) problems.push(`${tool.name}: the list argument "${tool.op.items}" must be in inputSchema.properties (type array).`);
      if (!tool.readOnly) problems.push(`${tool.name}: a stage tool only proposes; mark it readOnly.`);
      const items = listArg((tool.example ?? {})[tool.op.items]) ?? [];
      if (!items.length) problems.push(`${tool.name}: the example must hold realistic proposed items in "${tool.op.items}".`);
      const { collection: coll2, key, match } = tool.op;
      if (coll2 && key && data[coll2] && items.length) {
        const field = match ?? key;
        const rows = data[coll2]!;
        if (!items.some((it) => it && typeof it === 'object' && key in (it as Row))) problems.push(`${tool.name}: the example items have no "${key}" field to match records on.`);
        if (!rows.some((r) => field in r)) problems.push(`${tool.name}: "${field}" is not a field of ${coll2}.`);
        else if (!items.some((it) => rows.some((r) => !isEmpty((it as Row)?.[key]) && lower(r[field]) === lower((it as Row)[key])))) problems.push(`${tool.name}: no example item matches a ${coll2} record on ${key} = ${field}.`);
      }
    }
    const args = [
      ...((tool.op as { filters?: Filter[] }).filters ?? []).map((f) => f.arg),
      ...parts.flatMap((p) => (p.filters ?? []).map((f) => f.arg)),
      ...((tool.op as { fields?: { arg: string }[] }).fields ?? []).map((f) => f.arg),
      ...('arg' in tool.op && tool.op.arg ? [tool.op.arg] : []),
    ];
    for (const a of args) if (!props[a]) problems.push(`${tool.name}: argument "${a}" is used by the operation but missing from inputSchema.properties.`);
    try {
      const copy = JSON.parse(JSON.stringify(data)) as Dataset;
      const { result } = execute(tool, copy, tool.example ?? {});
      if (tool.op.kind === 'search' && (result as { total: number }).total === 0) problems.push(`${tool.name}: the example arguments return no records; make the data and example agree.`);
      if (tool.op.kind === 'bundle') {
        const empty = parts.filter((p) => !((result as Record<string, unknown[]>)[p.as]?.length)).map((p) => p.as);
        if (empty.length) problems.push(`${tool.name}: the example returns nothing for ${empty.join(', ')}; make the data and example agree.`);
      }
    } catch (error) {
      problems.push(`${tool.name}: example call failed — ${(error as Error).message}`);
    }
  }
  return problems;
}
