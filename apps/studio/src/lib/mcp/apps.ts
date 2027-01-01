import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE, isRtl, type Locale } from '../i18n/locales';
import { enGB } from '../i18n/messages/en-GB';
import type { MessageKey } from '../i18n/translate';
import { execute } from './executor';
import type { Dataset, DemoServer, DemoTool, Row } from './types';
import { appProblems, wrapScript } from './view-check';
import { DEFAULT_VIEW_COLOURS, DESIGN_CSS, designVars } from './view-design';
import { VIEW_CSS, VIEW_RUNTIME } from './view-runtime';
import { SDK_KEYS, VIEW_SDK } from './view-sdk';

/**
 * MCP Apps (SEP-1865, io.modelcontextprotocol/ui): interactive views a host renders in a sandboxed iframe when a tool
 * with `_meta.ui.resourceUri` is called. Each view is designed by the model for one moment in a skill (collect input,
 * review before commit, present results, show a record) as a composition of blocks, validated against the tools' real
 * results, and rendered by one runtime, branded per organisation.
 */
export type Format = 'text' | 'number' | 'money' | 'percent' | 'date' | 'datetime' | 'due' | 'progress' | 'status' | 'bool';
/** A column or field of a view: the record's field, its label, and how its value is shown. */
export type Column = { field: string; label: string; format?: Format };
/** The colour a view gives a figure or a note: the brand's, good, a warning, bad or muted. */
export type Tone = 'brand' | 'good' | 'warn' | 'bad' | 'muted';
/** A button in a view that calls a tool, its arguments filled from the record; it can ask to confirm and post a message to the chat. */
export type ViewAction = { label: string; tool: string; args: Record<string, string>; confirm?: string; primary?: boolean; message?: string };
/** What a view is for in a skill: collecting a choice, reviewing changes before they are made, presenting results or showing a record. */
export type Purpose = 'collect' | 'review' | 'present' | 'record';
/** The kinds of block a view is composed of. */
export const BLOCK_KINDS = ['hero', 'kpis', 'chart', 'table', 'cards', 'board', 'timeline', 'checklist', 'fields', 'review', 'picker', 'form', 'actions', 'note'] as const;
/** One of the kinds of block, by name. */
export type BlockKind = (typeof BLOCK_KINDS)[number];

/** One part of a view (a hero, KPIs, a chart, a table, a review, a picker, a form…): each kind uses only the settings it needs. */
export type Block = {
  kind: BlockKind;
  title?: string;
  width?: 'full' | 'half' | 'third' | 'two-thirds';
  /** Where the block's data is: a path into the tool result ("items", "item.notes", a bundle part) or "input.<argument>". */
  path?: string;
  subtitle?: string;
  status?: string;
  stats?: { label: string; value: string; format?: Format }[];
  items?: { label: string; metric: 'count' | 'sum' | 'avg' | 'min' | 'max'; field?: string; where?: { field: string; equals: string }; format?: Format; tone?: Tone }[];
  type?: 'bar' | 'donut' | 'columns' | 'line';
  groupBy?: string;
  metric?: 'count' | 'sum' | 'avg';
  field?: string;
  format?: Format;
  columns?: Column[];
  statusField?: string;
  titleField?: string;
  subtitleField?: string;
  fields?: Column[];
  actions?: ViewAction[];
  laneField?: string;
  lanes?: string[];
  dateField?: string;
  labelField?: string;
  detailField?: string;
  key?: string;
  edit?: { field: string; label: string; options?: string[] }[];
  total?: { field: string; label: string; format?: Format };
  commit?: { tool: string; args: Record<string, string>; label: string; confirm?: string };
  line?: string;
  message?: string;
  facets?: string[];
  assign?: { label: string; path: string; match: string; on: string; titleField: string; fields?: Column[] };
  submit?: { label: string; message: string; tool?: string; args?: Record<string, string> };
  tool?: string;
  inputs?: string[];
  submitLabel?: string;
  intro?: string;
  text?: string;
  tone?: Tone;
};

/** Views saved before blocks existed (dashboard, record, form) are converted when rendered. */
type LegacyView = {
  kind?: 'dashboard' | 'record' | 'form';
  rows?: string;
  columns?: Column[];
  statusField?: string;
  kpis?: { label: string; metric: 'count' | 'sum' | 'avg'; field?: string; where?: { field: string; equals: string }; format?: Format }[];
  chart?: { title: string; groupBy: string; metric: 'count' | 'sum'; field?: string };
  record?: { path?: string; titleField: string; subtitleField?: string; statusField?: string; sections: { title: string; fields: Column[] }[]; related?: { path: string; title: string; columns: Column[] }[] };
  form?: { tool: string; submitLabel: string; intro?: string; fields?: string[]; message?: string };
  actions?: ViewAction[];
};

/** An MCP App view of a demo server, designed for one moment in a skill: its title, purpose, the tools that open it and its blocks. */
export type AppView = LegacyView & {
  id: string;
  title: string;
  subtitle?: string;
  purpose?: Purpose;
  /** The skill (name) and the moment in it the view serves, e.g. "Step 4 — before reserving units". */
  skill?: string;
  moment?: string;
  /** Tools whose results open in this view; the first is the one the skill calls. */
  tools: string[];
  blocks?: Block[];
  /** What the person must see at a glance at this moment, written with the plan for the model that designs the view's app. */
  brief?: string;
  /** The view written as an app for the chat, proven in a browser before it was saved; without it, the blocks are drawn. */
  app?: ViewApp;
  /** Why the view is drawn from its blocks although an app was wanted: the app did not pass its checks, or could not be made. */
  fallback?: string;
};

/**
 * A view written by a model as code on the view SDK and the design system (view-sdk.ts, view-design.ts), for the storyline of the
 * demo, and proven in headless Chromium (view-proof.ts) and by a second model's look at its screenshots before it was saved.
 */
export type ViewApp = {
  /** The script: it calls app.render() and uses only the SDK. */
  js: string;
  /** Styles of its own, on top of the design system. */
  css?: string;
  /** What the view must show inline at a glance (the headline figure, the exception's record), checked in the browser. */
  expects?: string[];
  /** The tools the script calls by name: a write it calls never opens it. */
  calls: string[];
  /** The model that wrote it, and when. */
  model?: string;
  at: string;
  /** The second model's look at its screenshots: the verdict and what it would still improve. */
  review?: { model: string; verdict: string; notes: string[] };
};

/** The organisation's look for a demo server's views: name, colours, header and font, logo letters or an uploaded logo, tagline, currency. */
export type Brand = {
  name: string; primary: string; accent: string; logoText: string; tagline?: string; currency?: string;
  header?: 'gradient' | 'solid' | 'light'; font?: 'sans' | 'serif';
  /** An uploaded logo as a data URL (PNG, JPEG, WebP or SVG). */
  logo?: string;
};

/** The MIME type of a view's page as an MCP App: the one Cowork expects. */
export const APP_MIME = 'text/html;profile=mcp-app';
/** The MIME type of the same page as an OpenAI Apps SDK widget (the openai/outputTemplate resource). */
export const OPENAI_MIME = 'text/html+skybridge';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'server';
/** A view's ui:// address, from the server's name and the view's ID; the Apps SDK copy's address ends in .skybridge.html. */
export const viewUri = (server: Pick<DemoServer, 'name'>, view: Pick<AppView, 'id'>, openai = false) =>
  `ui://${slug(server.name)}/${view.id}${openai ? '.skybridge' : ''}.html`;

/** When no organisation look was supplied, use the server's name and initials in the Studio's light header. */
export function defaultBrand(server: Pick<DemoServer, 'name' | 'system'>): Brand {
  const name = server.name.replace(/\s*\((demo|synthetic)[^)]*\)\s*/gi, '').trim() || server.system;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'D';
  return { name, ...DEFAULT_VIEW_COLOURS, logoText: initials, header: 'light' };
}

/** What an uploaded logo must be: a base64 data URL of a PNG, JPEG, WebP or SVG image (its size is capped where it is accepted). */
export const LOGO_PATTERN = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const safeColor = (c: string | undefined, fallback: string) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** JSON safe to embed inside a <script> element. */
const embed = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** An organisation's chosen look follows the view, including a fallback from authored code to standard blocks. */
function viewBrand(server: DemoServer) {
  const brand = { ...defaultBrand(server), ...server.brand };
  const primary = safeColor(brand.primary, DEFAULT_VIEW_COLOURS.primary);
  const accent = safeColor(brand.accent, primary);
  const header = brand.header === 'solid' || brand.header === 'gradient' ? brand.header : 'light';
  const logo = brand.logo && LOGO_PATTERN.test(brand.logo) && brand.logo.length < 400_000 ? brand.logo : '';
  return { ...brand, primary, accent, header, logo };
}

/** Any view as blocks with a purpose; views saved before blocks existed are converted. */
export function normalizeView(view: AppView): AppView & { blocks: Block[]; purpose: Purpose } {
  if (view.blocks?.length) return { ...view, blocks: view.blocks, purpose: view.purpose ?? 'present' };
  const rows = view.rows || 'items';
  if (view.kind === 'form' && view.form) {
    const f = view.form;
    return { ...view, purpose: view.purpose ?? 'collect', blocks: [{ kind: 'form', title: view.title, tool: f.tool, submitLabel: f.submitLabel, intro: f.intro, inputs: f.fields, message: f.message }] };
  }
  if (view.kind === 'record' && view.record) {
    const r = view.record;
    const path = r.path || 'item';
    return {
      ...view, purpose: view.purpose ?? 'record', blocks: [
        { kind: 'hero', path, title: `{${r.titleField}}`, ...(r.subtitleField ? { subtitle: `{${r.subtitleField}}` } : {}), ...(r.statusField ? { status: r.statusField } : {}) },
        ...r.sections.map((s): Block => ({ kind: 'fields', title: s.title, path, fields: s.fields })),
        ...(r.related ?? []).map((rel): Block => ({ kind: 'table', title: rel.title, path: rel.path, columns: rel.columns })),
        ...(view.actions?.length ? [{ kind: 'actions', path, actions: view.actions } as Block] : []),
      ],
    };
  }
  return {
    ...view, purpose: view.purpose ?? 'present', blocks: [
      ...(view.kpis?.length ? [{ kind: 'kpis', path: rows, items: view.kpis } as Block] : []),
      ...(view.chart ? [{ kind: 'chart', type: 'bar', title: view.chart.title, path: rows, groupBy: view.chart.groupBy, metric: view.chart.metric, field: view.chart.field } as Block] : []),
      { kind: 'table', title: view.title, path: rows, columns: view.columns, statusField: view.statusField, actions: view.actions },
    ],
  };
}

/** Render one view as a complete, self-contained HTML document, in the server's language. */
export function renderView(server: DemoServer, view: AppView, tools: DemoTool[] = server.tools): string {
  // A view written as an app is served as one while its code still passes the static checks; otherwise its blocks are drawn.
  if (view.app && !appProblems(view.app, tools).length) return renderApp(server, view, view.app, tools);
  const v = normalizeView(view);
  const locale = server.locale ?? DEFAULT_LOCALE;
  const t = tFor(locale);
  const brand = viewBrand(server);
  const { primary, accent, header, logo } = brand;
  const cjk = SCRIPT_FONTS[locale] ?? { sans: '', serif: '' };
  const head = brand.font === 'serif' ? `Georgia,"Times New Roman"${cjk.serif},serif` : `"Segoe UI Variable Display","Segoe UI"${cjk.sans},system-ui,sans-serif`;
  const formTools = new Set(v.blocks.filter((b) => b.kind === 'form' && b.tool).map((b) => b.tool!));
  const used = new Set([...v.tools, ...calledBy(v)]);
  // The runtime needs each tool's read-only flag (it only ever re-runs a read-only tool) and the schema of form tools.
  const toolInfo = Object.fromEntries(tools.filter((x) => used.has(x.name)).map((x) => [x.name, { readOnly: x.readOnly, ...(formTools.has(x.name) ? { inputSchema: x.inputSchema } : {}) }]));
  const pill = v.purpose === 'collect' || v.purpose === 'review' ? `<span id="decision" class="pill ${v.purpose}" role="status">${esc(t(v.purpose === 'collect' ? 'view.yourInput' : 'view.needsApproval'))}</span>` : `<span class="pill">${esc(t('view.demo'))}</span>`;
  const runtimeBrand = { name: brand.name, primary, accent, currency: brand.currency };
  const messages = Object.fromEntries(VIEW_KEYS.map((k) => [k.slice('view.'.length), t(k)]));
  return `<!doctype html>
<html lang="${esc(locale)}"${isRtl(locale) ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(v.title)} — ${esc(brand.name)}</title>
<style>${VIEW_CSS}${designVars(brand)}:root{--head:${head}}</style></head>
<body><div class="app">
<header class="bar hdr-${header}"><div class="logo${logo ? ' img' : ''}">${logo ? `<img alt="" src="${esc(logo)}">` : esc(brand.logoText.slice(0, 3))}</div><div class="grow"><h1>${esc(v.title)}</h1><p>${esc(v.subtitle ?? brand.tagline ?? brand.name)}</p></div>${pill}<button id="fs" class="fs" hidden title="${esc(t('view.fullScreen'))}" aria-label="${esc(t('view.fullScreen'))}">&#x2922;</button></header>
<main id="main"><div class="loading"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div></main>
<footer>${esc(t('view.footer', { system: server.system }))}</footer>
</div>
<script>window.__VIEW__=${embed({ id: v.id, title: v.title, purpose: v.purpose, tools: v.tools, blocks: v.blocks })};window.__TOOLS__=${embed(toolInfo)};window.__BRAND__=${embed(runtimeBrand)};window.__I18N__=${embed({ locale, m: messages })};</script>
<script>${VIEW_RUNTIME}</script>
</body></html>`;
}

/** Japanese, Korean, Chinese, Hebrew and Arabic glyphs for the view's headings (the body font follows the page language in VIEW_CSS). */
const SCRIPT_FONTS: Partial<Record<Locale, { sans: string; serif: string }>> = {
  'ja-JP': { sans: ',"Yu Gothic UI",Meiryo,"Hiragino Sans"', serif: ',"Yu Mincho","Hiragino Mincho ProN"' },
  'ko-KR': { sans: ',"Malgun Gothic","Apple SD Gothic Neo"', serif: ',Batang,AppleMyungjo' },
  'zh-CN': { sans: ',"Microsoft YaHei UI","Microsoft YaHei","PingFang SC"', serif: ',SimSun,"Songti SC"' },
  'he-IL': { sans: ',"Noto Sans Hebrew",Arial', serif: ',"Noto Serif Hebrew",David' },
  'ar-AE': { sans: ',Tahoma,"Noto Sans Arabic","Geeza Pro"', serif: ',"Noto Naskh Arabic","Traditional Arabic"' },
};
/** The runtime's own messages (buttons, empty states, relative times), sent with every view. */
const VIEW_KEYS = (Object.keys(enGB) as MessageKey[]).filter((k) => k.startsWith('view.'));

/**
 * A view written as an app, as one self-contained page: the design system with the brand's colours, the SDK's chrome (a slim strip
 * with the logo, title and full-screen button; a footer in full screen), the data the SDK needs (the view, every tool of the server
 * with whether it only reads, the brand and the SDK's words in the server's language), the SDK, then the view's own code.
 */
export function renderApp(server: DemoServer, view: AppView, app: Pick<ViewApp, 'js' | 'css'>, tools: DemoTool[] = server.tools): string {
  const v = normalizeView(view);
  const locale = server.locale ?? DEFAULT_LOCALE;
  const t = tFor(locale);
  const brand = viewBrand(server);
  const { primary, accent, header, logo } = brand;
  const serif = brand.font === 'serif' ? `:root{--display:Georgia,"Times New Roman"${SCRIPT_FONTS[locale]?.serif ?? ''},serif}` : '';
  const toolInfo = Object.fromEntries(tools.map((x) => [x.name, { readOnly: x.readOnly, title: x.title ?? x.name.replace(/_/g, ' ') }]));
  const messages = Object.fromEntries(SDK_KEYS.map((k) => [k.slice('view.'.length), t(k)]));
  const pill = v.purpose === 'collect' ? t('view.yourInput') : v.purpose === 'review' ? t('view.needsApproval') : '';
  const footer = t('view.footer', { system: server.system });
  return `<!doctype html>
<html lang="${esc(locale)}"${isRtl(locale) ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(v.title)} — ${esc(brand.name)}</title>
<style>${DESIGN_CSS}${designVars(brand)}${serif}</style>${app.css ? `\n<style>${app.css}</style>` : ''}</head>
<body><div class="app" id="app"><header class="strip hdr-${header}"><span class="logo${logo ? ' img' : ''}" aria-hidden="true">${logo ? `<img alt="" src="${esc(logo)}">` : esc(brand.logoText.slice(0, 3))}</span><div class="st"><span class="ttl" id="sdk-title">${esc(v.title)}</span><span class="sub" id="sdk-sub">${esc(v.subtitle ?? brand.tagline ?? brand.name)}</span></div><span id="sdk-pill" role="status">${pill ? `<span class="pill ${v.purpose === 'review' ? 'warn' : 'brand'}">${esc(pill)}</span>` : ''}</span><span class="demo" title="${esc(footer)}">${esc(t('view.demo'))}</span><button type="button" class="fsb" data-sdk="fullscreen" hidden title="${esc(t('view.fullScreen'))}" aria-label="${esc(t('view.fullScreen'))}"></button></header>
<main class="view" id="view"><div class="skel" aria-hidden="true"><i></i><i></i><i></i></div></main><footer class="foot only-full">${esc(footer)}</footer></div>
<script>window.__VIEW__=${embed({ id: v.id, title: v.title, purpose: v.purpose, tools: v.tools })};window.__TOOLS__=${embed(toolInfo)};window.__BRAND__=${embed({ name: brand.name, primary, accent, currency: brand.currency })};window.__I18N__=${embed({ locale, m: messages })};</script>
<script>${VIEW_SDK}</script>
<script>${wrapScript(app.js)}</script>
</body></html>`;
}

/** Tools a view calls itself (commits, actions, submits, forms, or by name from its app, other than the tools that open it): they never open it. */
export function calledBy(view: AppView): Set<string> {
  const v = normalizeView(view);
  return new Set([
    ...v.blocks.flatMap((b) => [b.commit?.tool, b.submit?.tool, b.kind === 'form' ? b.tool : undefined, ...(b.actions ?? []).map((a) => a.tool)]),
    // An app may call the tool that opened it again (another record, other arguments): that tool still opens it.
    ...(view.app?.calls ?? []).filter((t) => !v.tools.includes(t)),
  ].filter((t): t is string => Boolean(t)));
}

/**
 * The view a tool opens, if any: the view it is listed first for, otherwise one that lists it as another read-only tool
 * whose result it shows. A write the view calls itself never opens it.
 */
export function viewForTool(views: AppView[] | undefined, tool: Pick<DemoTool, 'name' | 'readOnly'>): AppView | undefined {
  const list = views ?? [];
  return list.find((v) => v.tools[0] === tool.name)
    ?? (tool.readOnly ? list.find((v) => v.tools.includes(tool.name) && !calledBy(v).has(tool.name)) : undefined);
}

/* ---------- validation ---------- */

const LIST_KINDS = new Set<BlockKind>(['kpis', 'chart', 'table', 'cards', 'board', 'timeline', 'checklist', 'review', 'picker']);
const OBJECT_KINDS = new Set<BlockKind>(['hero', 'fields', 'actions']);
const RESERVED = new Set(['count', 'list', 'done', 'failed', 'skipped', 'keys', 'total']);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function at(o: unknown, path: string | undefined): unknown {
  if (!path) return o;
  return path.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined), o);
}
function listAt(ctx: Record<string, unknown>, path?: string): unknown {
  const v = at(ctx, path || 'items');
  if (Array.isArray(v)) return v;
  if ((!path || path === 'items') && Array.isArray(ctx.groups)) return ctx.groups;
  return v;
}
function objectAt(ctx: Record<string, unknown>, path?: string): unknown {
  return path ? at(ctx, path) : (ctx.item && typeof ctx.item === 'object' ? ctx.item : ctx);
}
/** Lists and objects a block may point at, for helpful messages. */
function paths(ctx: Record<string, unknown>, lists: boolean): string[] {
  const out: string[] = [];
  const walk = (o: unknown, prefix: string, depth: number) => {
    if (!o || typeof o !== 'object' || Array.isArray(o) || depth > 2) return;
    for (const [k, v] of Object.entries(o)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (Array.isArray(v)) { if (lists && v.length && typeof v[0] === 'object') out.push(p); }
      else if (v && typeof v === 'object') { if (!lists) out.push(p); walk(v, p, depth + 1); }
    }
  };
  walk(ctx, '', 0);
  return out.slice(0, 12);
}
const keysOf = (rows: unknown[]) => {
  const keys = new Set<string>();
  for (const r of rows.slice(0, 40)) if (r && typeof r === 'object') for (const [k, v] of Object.entries(r)) { keys.add(k); if (v && typeof v === 'object' && !Array.isArray(v)) for (const k2 of Object.keys(v)) keys.add(`${k}.${k2}`); }
  return keys;
};
const placeholders = (s: string | undefined) => [...String(s ?? '').matchAll(/\{([\w.]+)\}/g)].map((m) => m[1]);

/**
 * Validate a model-designed view against the server's tools. With the dataset, every block's path and fields are
 * checked against the real result of the view's tool (called with its example), and every commit, action and submit
 * is dry-run on a copy of the data, so a saved view works in front of an audience.
 */
export function viewProblems(view: AppView, tools: DemoTool[], data?: Dataset): string[] {
  const problems: string[] = [];
  const v = normalizeView(view);
  const id = `view ${v.id}`;
  const byName = new Map(tools.map((t) => [t.name, t]));
  if (!/^[a-z0-9-]{2,40}$/.test(v.id)) problems.push(`${id}: id must be kebab-case.`);
  if (!v.tools.length) problems.push(`${id}: bind it to at least one tool.`);
  for (const t of v.tools) if (!byName.has(t)) problems.push(`${id}: unknown tool ${t}.`);
  if (!v.blocks.length || v.blocks.length > 8) problems.push(`${id}: use 1-8 blocks.`);
  for (const [i, b] of v.blocks.entries()) if (!BLOCK_KINDS.includes(b.kind)) problems.push(`${id} block ${i + 1}: unknown kind "${b.kind}".`);
  const calls = calledBy(v);
  for (const t of v.tools) if (calls.has(t)) problems.push(`${id}: ${t} is called by the view, so remove it from tools; tools lists only the tools whose results this view shows.`);
  if (problems.length || !data) return problems;

  const primary = byName.get(v.tools[0])!;
  const example = primary.example ?? {};
  let ctx: Record<string, unknown>;
  try {
    const { result } = execute(primary, clone(data), example);
    ctx = { ...(result && typeof result === 'object' && !Array.isArray(result) ? result as Record<string, unknown> : { items: result }), input: example };
  } catch (error) {
    return [`${id}: the example call of ${primary.name} failed — ${(error as Error).message}`];
  }

  /** Dry-run a tool with arguments mapped from a row; returns its result or reports the failure. */
  const dryRun = (label: string, toolName: string, map: Record<string, string> | undefined, row: Record<string, unknown>, extra: Record<string, unknown> = {}): unknown => {
    const tool = byName.get(toolName);
    if (!tool) { problems.push(`${label}: unknown tool ${toolName}.`); return undefined; }
    const args: Record<string, unknown> = {};
    for (const [k, t] of Object.entries(map ?? {})) {
      const whole = /^\{([\w.]+)\}$/.exec(String(t));
      const get = (key: string) => (key.startsWith('input.') ? at(example, key.slice(6)) : key.split('.')[0]! in extra ? at(extra, key) : at(row, key) ?? at(example, key));
      const value = whole ? get(whole[1]!) : String(t).replace(/\{([\w.]+)\}/g, (_, key: string) => String(get(key) ?? ''));
      if (value !== undefined && value !== '') args[k] = value;
      if (!(k in (tool.inputSchema.properties ?? {}))) problems.push(`${label}: ${toolName} has no argument "${k}".`);
    }
    try { return execute(tool, clone(data), args).result; }
    catch (error) { problems.push(`${label}: calling ${toolName} with the first item fails — ${(error as Error).message}. Map its arguments from the item's fields.`); return undefined; }
  };

  for (const [i, b] of v.blocks.entries()) {
    const label = `${id} block ${i + 1} (${b.kind}${b.title ? ` "${b.title}"` : ''})`;
    const need = (cond: unknown, message: string) => { if (!cond) problems.push(`${label}: ${message}`); };
    let rows: Record<string, unknown>[] = [];
    let keys = new Set<string>();
    if (LIST_KINDS.has(b.kind)) {
      const value = listAt(ctx, b.path);
      if (!Array.isArray(value)) { problems.push(`${label}: path "${b.path ?? 'items'}" is not a list in the result of ${primary.name}. Lists there: ${paths(ctx, true).join(', ') || 'none'}.`); continue; }
      if (!value.length) { problems.push(`${label}: "${b.path ?? 'items'}" is empty for ${primary.name}'s example; make the example return records.`); continue; }
      rows = value as Record<string, unknown>[];
      keys = keysOf(rows);
    } else if (OBJECT_KINDS.has(b.kind)) {
      const value = objectAt(ctx, b.path);
      if (!value || typeof value !== 'object' || Array.isArray(value)) { problems.push(`${label}: path "${b.path ?? 'item'}" is not a record in the result of ${primary.name}. Records there: ${paths(ctx, false).join(', ') || 'the result itself'}.`); continue; }
      rows = [value as Record<string, unknown>];
      keys = keysOf(rows);
    }
    const where = b.path ?? (LIST_KINDS.has(b.kind) ? 'items' : 'the record');
    const field = (f: string | undefined, what: string) => {
      if (!f) return;
      if (!keys.has(f) && at(rows[0], f) === undefined) problems.push(`${label}: ${what} "${f}" is not a field of ${where}. Fields: ${[...keys].slice(0, 40).join(', ')}.`);
    };
    const template = (t: string | undefined, what: string, extra: string[] = []) => {
      for (const p of placeholders(t)) {
        const head = p.split('.')[0]!;
        if (p.startsWith('input.') || RESERVED.has(head) || extra.includes(head)) continue;
        if (!keys.has(p) && at(rows[0], p) === undefined && at(example, p) === undefined) problems.push(`${label}: ${what} uses {${p}}, which is not a field of ${where} or an argument.`);
      }
    };
    switch (b.kind) {
      case 'hero':
        need(b.title, 'a hero needs a title template, e.g. "{name}".');
        template(b.title, 'title'); template(b.subtitle, 'subtitle'); field(b.status, 'status');
        for (const s of b.stats ?? []) template(s.value, `stat "${s.label}"`);
        break;
      case 'kpis':
        need(b.items?.length, 'add 2-4 KPIs in items.');
        for (const k of b.items ?? []) { if (k.metric !== 'count') field(k.field, `KPI "${k.label}" field`); field(k.where?.field, `KPI "${k.label}" where.field`); }
        break;
      case 'chart':
        need(b.groupBy, 'a chart needs groupBy.');
        field(b.groupBy, 'groupBy'); if (b.metric && b.metric !== 'count') field(b.field, 'field');
        break;
      case 'table':
        need(b.columns?.length, 'list the columns.');
        for (const c of b.columns ?? []) field(c.field, 'column');
        field(b.statusField, 'statusField'); field(b.groupBy, 'groupBy');
        break;
      case 'cards':
        need(b.titleField, 'cards need titleField.');
        field(b.titleField, 'titleField'); field(b.subtitleField, 'subtitleField'); field(b.statusField, 'statusField');
        for (const f of b.fields ?? []) field(f.field, 'field');
        break;
      case 'board':
        need(b.laneField && b.titleField, 'a board needs laneField and titleField.');
        field(b.laneField, 'laneField'); field(b.titleField, 'titleField'); field(b.subtitleField, 'subtitleField');
        for (const f of b.fields ?? []) field(f.field, 'field');
        break;
      case 'timeline':
        need(b.dateField && b.titleField, 'a timeline needs dateField and titleField.');
        field(b.dateField, 'dateField'); field(b.titleField, 'titleField'); field(b.subtitleField, 'subtitleField'); field(b.statusField, 'statusField');
        if (b.dateField && !rows.some((r) => !Number.isNaN(Date.parse(String(at(r, b.dateField!)))))) problems.push(`${label}: dateField "${b.dateField}" holds no dates.`);
        break;
      case 'checklist':
        need(b.labelField && b.statusField, 'a checklist needs labelField and statusField.');
        field(b.labelField, 'labelField'); field(b.statusField, 'statusField'); field(b.detailField, 'detailField');
        break;
      case 'fields':
        need(b.fields?.length, 'list the fields.');
        for (const f of b.fields ?? []) field(f.field, 'field');
        break;
      case 'review': {
        need(b.titleField && b.key, 'a review needs key and titleField.');
        field(b.key, 'key'); field(b.titleField, 'titleField');
        for (const c of b.columns ?? []) field(c.field, 'column');
        for (const e of b.edit ?? []) field(e.field, 'edit field');
        field(b.total?.field, 'total field');
        if (!b.commit?.tool) { problems.push(`${label}: a review needs commit {tool, args, label}.`); break; }
        const tool = byName.get(b.commit.tool);
        if (tool && tool.readOnly) problems.push(`${label}: commit tool ${tool.name} is read-only; commit with the write tool.`);
        if (tool?.ask) problems.push(`${label}: ${tool.name} also asks in a form; the review already confirms it, so remove its "ask".`);
        const out = dryRun(`${label} commit`, b.commit.tool, b.commit.args, rows[0]!);
        template(b.line, 'line', ['result']);
        for (const p of placeholders(b.line).filter((x) => x.startsWith('result.'))) {
          if (out !== undefined && at({ result: out }, p) === undefined) problems.push(`${label}: line uses {${p}}, which is not in ${b.commit.tool}'s result: ${JSON.stringify(out).slice(0, 300)}.`);
        }
        need(b.message, 'add message: the summary sent to the chat after committing (use {done}, {failed}, {skipped}, {list}).');
        break;
      }
      case 'picker': {
        need(b.titleField && b.key, 'a picker needs key and titleField.');
        field(b.key, 'key'); field(b.titleField, 'titleField'); field(b.subtitleField, 'subtitleField'); field(b.groupBy, 'groupBy'); field(b.statusField, 'statusField');
        for (const c of b.columns ?? []) field(c.field, 'column');
        for (const f of b.facets ?? []) field(f, 'facet');
        need(b.submit?.label && b.submit?.message, 'add submit {label, message}; the message goes to the chat with {count} and {list}.');
        let options: Record<string, unknown>[] = [];
        if (b.assign) {
          const deps = listAt(ctx, b.assign.path);
          if (!Array.isArray(deps) || !deps.length) problems.push(`${label}: assign.path "${b.assign.path}" is not a non-empty list in the result. Lists there: ${paths(ctx, true).join(', ')}.`);
          else {
            options = deps as Record<string, unknown>[];
            const depKeys = keysOf(options);
            for (const [f, what] of [[b.assign.match, 'assign.match'], [b.assign.titleField, 'assign.titleField'], ...(b.assign.fields ?? []).map((x) => [x.field, 'assign field'] as const)] as const) {
              if (f && !depKeys.has(f)) problems.push(`${label}: ${what} "${f}" is not a field of ${b.assign.path}. Fields: ${[...depKeys].slice(0, 30).join(', ')}.`);
            }
            field(b.assign.on, 'assign.on');
            const linked = rows.some((r) => options.some((o) => String(at(o, b.assign!.match)).toLowerCase() === String(at(r, b.assign!.on)).toLowerCase()));
            if (!linked) problems.push(`${label}: no item's ${b.assign.on} matches any ${b.assign.path}.${b.assign.match}; fix the data so options exist.`);
          }
        }
        template(b.line, 'line', ['option']);
        if (b.submit?.tool) dryRun(`${label} submit`, b.submit.tool, b.submit.args, {}, { keys: [at(rows[0], b.key ?? '')], count: 1 });
        break;
      }
      case 'form': {
        const tool = b.tool ? byName.get(b.tool) : undefined;
        if (!tool) { problems.push(`${label}: a form needs tool naming a real tool.`); break; }
        for (const n of b.inputs ?? []) if (!(n in (tool.inputSchema.properties ?? {}))) problems.push(`${label}: ${tool.name} has no argument "${n}".`);
        break;
      }
      case 'note':
        need(b.text, 'a note needs text.');
        break;
    }
    for (const [k, a] of (b.actions ?? []).entries()) {
      const tool = byName.get(a.tool);
      if (tool && !tool.readOnly && !a.confirm) problems.push(`${label}: action "${a.label}" writes with ${a.tool}; add confirm text.`);
      if (rows[0]) dryRun(`${label} action ${k + 1} "${a.label}"`, a.tool, a.args, rows[0]);
    }
  }

  // Every other tool listed must return a result this view can show too.
  for (const name of v.tools.slice(1)) {
    const tool = byName.get(name)!;
    let other: Record<string, unknown>;
    try {
      const { result } = execute(tool, clone(data), tool.example ?? {});
      other = { ...(result && typeof result === 'object' && !Array.isArray(result) ? result as Record<string, unknown> : { items: result }), input: tool.example ?? {} };
    } catch (error) { problems.push(`${id}: the example call of ${name} failed — ${(error as Error).message}`); continue; }
    const misfit = v.blocks.find((b) => (LIST_KINDS.has(b.kind) && !Array.isArray(listAt(other, b.path))) || (OBJECT_KINDS.has(b.kind) && typeof objectAt(other, b.path) !== 'object'));
    if (misfit) problems.push(`${id}: ${name}'s result does not fit this view (no "${misfit.path ?? 'items'}"); list only tools whose results it shows — usually just one.`);
  }
  return problems;
}

/** A compact picture of a tool result for the model: lists cut to two items, long text shortened. */
export function shape(value: unknown, depth = 0): unknown {
  if (Array.isArray(value)) return value.length > 2 ? [...value.slice(0, 2).map((v) => shape(v, depth + 1)), `… ${value.length - 2} more`] : value.map((v) => shape(v, depth + 1));
  if (value && typeof value === 'object') {
    if (depth > 4) return '{…}';
    return Object.fromEntries(Object.entries(value as Row).map(([k, v]) => [k, shape(v, depth + 1)]));
  }
  if (typeof value === 'string' && value.length > 90) return `${value.slice(0, 87)}…`;
  return value;
}
