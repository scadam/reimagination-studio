/** A hosted demo MCP server: a synthetic dataset plus declarative tools that really query it. */
import type { Locale } from '../i18n/locales';
import type { AppView, Brand } from './apps';

/** How a filter compares a field with an argument: equals or contains (in any case), at least, at most, before, after, or one of a list. */
export type Match = 'eq' | 'contains' | 'gte' | 'lte' | 'in' | 'before' | 'after';
/** Narrows a list to the records whose field matches an argument; an argument left out does not narrow it. */
export type Filter = { arg: string; field: string; match: Match };

/** A write's side effect on a related record, found by an argument or the record made: fields to set, numbers to add to (never below 0). */
export type Effect = { collection: string; key: string; arg: string; set?: Record<string, unknown>; increment?: Record<string, number> };

/** What a demo tool does with its dataset: search, get one record, aggregate, create, update, act, stage proposals or bundle lists. */
export type Op =
  | { kind: 'search'; collection: string; text?: string[]; filters?: Filter[]; sort?: { field: string; dir: 'asc' | 'desc' }; limit?: number }
  | { kind: 'get'; collection: string; key: string; arg: string; include?: { collection: string; field: string; as: string }[] }
  | { kind: 'aggregate'; collection: string; metric: 'count' | 'sum' | 'avg' | 'min' | 'max'; field?: string; groupBy?: string; filters?: Filter[] }
  | { kind: 'create'; collection: string; key: string; prefix: string; fields: { arg: string; field: string }[]; defaults?: Record<string, unknown>; also?: Effect[] }
  | { kind: 'update'; collection: string; key: string; arg: string; fields: { arg: string; field: string }[]; also?: Effect[] }
  | { kind: 'action'; collection?: string; key?: string; arg?: string; set?: Record<string, unknown>; message: string; also?: Effect[] }
  /** Read-only: echoes proposed items (a list argument), enriched from matching records, for a review view. */
  | { kind: 'stage'; items: string; collection?: string; key?: string; match?: string; include?: string[] }
  /** Read-only: several filtered lists in one call, e.g. options and their dependencies for a picker. */
  | { kind: 'bundle'; parts: BundlePart[] };

/** One list of a bundle: a collection filtered, searched and sorted, returned under its own name. */
export type BundlePart = { as: string; collection: string; text?: string[]; filters?: Filter[]; sort?: { field: string; dir: 'asc' | 'desc' }; limit?: number };

/**
 * A tool of a demo MCP server, declared rather than coded: what clients see (name, title, description, schema, whether it only reads),
 * the operation it runs on the dataset, an example call that must work, and an optional form.
 */
export type DemoTool = {
  name: string;
  title?: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, { type?: string; description?: string; enum?: unknown[]; items?: unknown }>; required?: string[] };
  readOnly: boolean;
  destructive?: boolean;
  op: Op;
  example: Record<string, unknown>;
  /**
   * A short native form (MCP elicitation, form mode). On a write it confirms the call; on a read it is a setup form
   * shown only when the call leaves out an argument the person should pick.
   */
  ask?: Ask;
};

/** Options read live from a collection, so the person picks a record by what they recognise instead of typing its id. */
export type Choices = {
  collection: string;
  /** The field whose value fills the argument. */
  value: string;
  /** What the person sees, e.g. "{request_id} · {supplier_name} · {received_at}". */
  label?: string;
  where?: { field: string; equals: string | number | boolean }[];
  sort?: { field: string; dir: 'asc' | 'desc' };
  limit?: number;
};
/** Each field fills or confirms one tool argument; the message may use {argument} placeholders. */
export type AskField = { arg: string; title: string; type: 'string' | 'number' | 'integer' | 'boolean' | 'date'; description?: string; options?: string[]; choices?: Choices; required?: boolean };
/** A tool's short form: its message, and the fields that fill or confirm the tool's arguments. */
export type Ask = { message: string; fields: AskField[] };

/** One record of a demo dataset. */
export type Row = Record<string, unknown>;
/** A demo server's synthetic data: its records, by collection name. */
export type Dataset = Record<string, Row[]>;

/**
 * A demo MCP server as the Studio hosts it under its secret token: whose it is (partition and workshop), its tools, its synthetic data
 * (the seed it was designed with, and the data as calls have changed it), its call count, expiry, views, branding and language.
 */
export type DemoServer = {
  token: string;
  partition: string;
  workshopId: string;
  name: string;
  system: string;
  description: string;
  createdAt: string;
  expiresAt: string;
  revoked?: boolean;
  tools: DemoTool[];
  seed: Dataset;
  data: Dataset;
  calls: number;
  /** Organisation branding for the MCP App views. */
  brand?: Brand;
  /** MCP App views (ui:// resources) bound to tools. */
  views?: AppView[];
  /** The language it was designed in: its views, forms and notes speak it. Older servers are English (UK). */
  locale?: Locale;
};
