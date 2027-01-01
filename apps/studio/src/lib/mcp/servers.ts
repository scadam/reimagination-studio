import { randomBytes } from 'node:crypto';
import { track } from '../analytics';
import { serialise } from '../data';
import { publicOrigin, isDemo } from '../env';
import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE } from '../i18n/locales';
import { callPublic } from '../net';
import { shared } from '../shared';
import { getJson, putJson, rewriteJson, store } from '../store';
import { execute, ToolError } from './executor';
import { forgetHosted, recordCall, registerHosted, syncHosted } from './hosting';
import { APP_MIME, normalizeView, OPENAI_MIME, renderView, viewForTool, viewUri, type AppView } from './apps';
import { applyAnswer, askParams, ASK_KEY, chooseResult, formsSupported, needsForm, notConfirmed, pickedArgs, readAnswer, requestCapabilities, TITLED_ENUMS, type Elicit, type ElicitResult } from './ask';
import type { ServerApp, ServerRef, ServerTool, ServerView } from '../model';
import { fitText } from '../text-fit';
import type { DemoServer, DemoTool } from './types';

/** How long a demo MCP server answers once it is built, copied or imported, in days. */
export const DEMO_DAYS = 30;
const key = (token: string) => `demo/${token}.json`;
/** A random secret for a demo server's address: 32 random bytes, base64url. Whoever has the address can call the server. */
export const newToken = () => randomBytes(32).toString('base64url');
/** A demo server's public MCP address: /mcp/<token> on the Studio's origin. */
export const demoUrl = (token: string, origin = publicOrigin()) => `${origin}/mcp/${token}`;

const hostingFailed = (error: unknown) => console.warn('[hosting] not recorded:', (error as Error).message);

/** Saves a demo server under its token and records it on the person's hosting record (a failure there is only logged). */
export async function saveDemoServer(server: DemoServer): Promise<void> {
  await putJson(key(server.token), server);
  await registerHosted(server.partition, {
    token: server.token, workshopId: server.workshopId, name: server.name, createdAt: server.createdAt, expiresAt: server.expiresAt, revoked: server.revoked,
  }).catch(hostingFailed);
}

/** The demo server with this token, or null; a token of the wrong shape is never looked up. */
export async function readDemoServer(token: string): Promise<DemoServer | null> {
  if (!/^[A-Za-z0-9_-]{43,86}$/.test(token)) return null;
  return getJson<DemoServer>(key(token));
}

/** Deletes a demo server, so its address stops answering at once, and takes it off the person's hosting record. */
export async function revokeDemoServer(token: string): Promise<void> {
  const server = await readDemoServer(token);
  await store().delete(key(token));
  if (server) await forgetHosted(server.partition, token).catch(hostingFailed);
}

/** Changes a demo server and saves it, one change at a time; a change of expiry, stop or name is passed on to the hosting record. */
export async function updateDemoServer(token: string, change: (s: DemoServer) => void): Promise<DemoServer> {
  if (!/^[A-Za-z0-9_-]{43,86}$/.test(token)) throw new Error('Demo server not found.');
  const moved: { value?: { expiresAt: string; stopped: boolean; name: string } } = {};
  const server = await serialise(key(token), () => rewriteJson<DemoServer, DemoServer>(key(token), () => { throw new Error('Demo server not found.'); }, (s) => {
    const before = `${s.expiresAt}|${Boolean(s.revoked)}|${s.name}`;
    change(s);
    // The hosting book-keeping only needs to hear of a change of life or name, not of every call.
    moved.value = before === `${s.expiresAt}|${Boolean(s.revoked)}|${s.name}` ? undefined : { expiresAt: s.expiresAt, stopped: Boolean(s.revoked), name: s.name };
    return s;
  }));
  if (moved.value) await syncHosted(server.partition, token, moved.value).catch(hostingFailed);
  return server;
}

const limits = shared('mcp-limits', () => new Map<string, { start: number; count: number }>());
let lastSweep = 0;
function allowed(token: string): boolean {
  const now = Date.now();
  // Any well-formed token reaches this point, so stale windows are swept now and then to keep the map small.
  if (limits.size > 5_000 && now - lastSweep > 10_000) {
    lastSweep = now;
    for (const [k, v] of limits) if (now - v.start > 60_000) limits.delete(k);
  }
  if (limits.size > 50_000) limits.clear();
  const entry = limits.get(token);
  if (!entry || now - entry.start > 60_000) { limits.set(token, { start: now, count: 1 }); return true; }
  entry.count++;
  return entry.count <= 120;
}

/**
 * A demo tool as tools/list gives it: its title, a description that says the data is synthetic (and what a form picks or confirms), its
 * schema, its annotations, and the view it opens when the server has one.
 */
export const toolDescriptor = (t: DemoTool, server?: Pick<DemoServer, 'name' | 'views' | 'locale'>) => {
  const view = server ? viewForTool(server.views, t) : undefined;
  const say = tFor(server?.locale ?? DEFAULT_LOCALE);
  // What a setup form picks is optional to the client: leaving it out is how the agent asks the person to choose.
  const picks = pickedArgs(t);
  const required = t.inputSchema.required?.filter((a) => !picks.includes(a));
  const inputSchema = picks.length ? { ...t.inputSchema, required: required ?? [] } : t.inputSchema;
  return {
    name: t.name,
    title: t.title ?? t.name.replace(/_/g, ' '),
    description: `${t.description}${picks.length ? ` ${say('mcp.picks', { args: picks.join(', ') })}` : t.ask && !t.readOnly ? ` ${say('mcp.asks')}` : ''} ${say('mcp.synthetic')}`,
    inputSchema,
    annotations: {
      title: t.title ?? t.name.replace(/_/g, ' '),
      readOnlyHint: t.readOnly,
      destructiveHint: !t.readOnly && Boolean(t.destructive),
      idempotentHint: t.readOnly,
      openWorldHint: false,
    },
    ...(view && server ? {
      _meta: {
        ui: { resourceUri: viewUri(server, view), visibility: ['model', 'app'] },
        'ui/resourceUri': viewUri(server, view),
        'openai/outputTemplate': viewUri(server, view, true),
        'openai/widgetAccessible': true,
      },
    } : {}),
  };
};

/** What the workshop keeps about a demo tool (for the forge and the Tools tab). */
export const toolSummary = (t: DemoTool): ServerTool => {
  const picks = pickedArgs(t);
  return {
    name: t.name, description: t.description, readOnly: t.readOnly, inputSchema: toolDescriptor(t).inputSchema,
    ...(t.ask ? { asks: t.ask.message } : {}), ...(picks.length ? { picks } : {}),
  };
};

/** What the workshop keeps about each view, so skills can be checked for views they do not open yet, and the Tools tab can say how it is drawn. */
export const viewSummaries = (views: AppView[] = []): ServerView[] => views.map((v) => {
  const n = normalizeView(v);
  return {
    title: n.title, purpose: n.purpose, tool: n.tools[0] ?? '', ...(n.skill ? { skill: n.skill } : {}), ...(n.moment ? { moment: n.moment } : {}),
    look: v.app ? 'app' : 'blocks', ...(!v.app && v.fallback ? { note: v.fallback } : {}),
  };
});

function uiResources(server: DemoServer) {
  return (server.views ?? []).flatMap((v) => [
    { uri: viewUri(server, v), name: v.title, description: v.subtitle ?? `${v.kind} view`, mimeType: APP_MIME },
    { uri: viewUri(server, v, true), name: `${v.title} (Apps SDK)`, description: v.subtitle ?? `${v.kind} view`, mimeType: OPENAI_MIME },
  ]);
}

type RpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const rpcError = (id: RpcRequest['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

/** Handle one JSON-RPC message for a demo server. Returns null for notifications. */
/** `external` marks calls from a real client (Cowork, Copilot Studio, an MCP inspector) rather than the studio itself. */
/** `elicit` shows a form on clients that declared elicitation at initialize (answers arrive over SSE). */
/** `protocol` is the client's MCP-Protocol-Version header: it decides how pick lists are written. */
export async function handleRpc(token: string, message: RpcRequest, external = false, elicit?: Elicit, protocol?: string): Promise<object | null> {
  const id = message.id;
  const notification = id === undefined;
  if (!allowed(token)) return notification ? null : rpcError(id, -32000, 'Rate limit exceeded; slow down.');
  const server = await readDemoServer(token);
  if (!server || server.revoked || Date.parse(server.expiresAt) < Date.now()) {
    return notification ? null : rpcError(id, -32001, 'This demo server has expired or was removed.');
  }
  // Only that a request arrived is kept (calls a day, for the person who owns the server), never what it asked or answered. The studio's own
  // Try panel and view preview are not counted: the count tells the owner that someone else, an organisation's Cowork, has started to call the server.
  if (external && !notification) recordCall(server.partition, token);
  switch (message.method) {
    case 'initialize':
      return {
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: typeof message.params?.protocolVersion === 'string' ? message.params.protocolVersion : '2025-06-18',
          capabilities: {
            tools: { listChanged: false },
            ...(server.views?.length ? { resources: { listChanged: false }, extensions: { 'io.modelcontextprotocol/ui': {} } } : {}),
          },
          serverInfo: { name: server.name, version: '1.0.0' },
          instructions: tFor(server.locale ?? DEFAULT_LOCALE)('mcp.instructions', { description: server.description, system: server.system }),
        },
      };
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null;
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: server.tools.map((t) => toolDescriptor(t, server)) } };
    case 'resources/list':
      return { jsonrpc: '2.0', id, result: { resources: uiResources(server) } };
    case 'resources/templates/list':
      return { jsonrpc: '2.0', id, result: { resourceTemplates: [] } };
    case 'resources/read': {
      const uri = String(message.params?.uri ?? '');
      const view = server.views?.find((v) => viewUri(server, v) === uri || viewUri(server, v, true) === uri);
      if (!view) return rpcError(id, -32002, `Resource not found: ${uri}`);
      const openai = uri === viewUri(server, view, true);
      return {
        jsonrpc: '2.0', id,
        result: { contents: [{
          uri, mimeType: openai ? OPENAI_MIME : APP_MIME, text: renderView(server, view),
          _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } }, 'openai/widgetPrefersBorder': true },
        }] },
      };
    }
    case 'tools/call': {
      const name = String(message.params?.name ?? '');
      let args = (message.params?.arguments ?? {}) as Record<string, unknown>;
      const tool = server.tools.find((t) => t.name === name);
      if (!tool) return rpcError(id, -32602, `Unknown tool: ${name}`);
      const caps = requestCapabilities(message.params);
      const complete = caps ? { resultType: 'complete' } : {};
      if (tool.ask && needsForm(tool, args)) {
        const say = tFor(server.locale ?? DEFAULT_LOCALE);
        let answer: ElicitResult | undefined;
        if (formsSupported(caps?.elicitation)) {
          // MCP 2026-07-28: return the form as an input request; the client retries the call with the answer.
          const given = (message.params?.inputResponses as Record<string, unknown> | undefined)?.[ASK_KEY];
          if (given === undefined) {
            return { jsonrpc: '2.0', id, result: { resultType: 'input_required', inputRequests: { [ASK_KEY]: { method: 'elicitation/create', params: { mode: 'form', ...askParams(tool.ask, args, { data: server.data, titled: true }) } } } } };
          }
          answer = readAnswer(given);
        } else if (!caps && elicit) {
          answer = readAnswer(await elicit(askParams(tool.ask, args, { data: server.data, titled: Boolean(protocol && protocol >= TITLED_ENUMS) })));
        } else if (tool.readOnly) {
          // No form on this client: the agent gets the choices to offer the person in chat.
          const choose = chooseResult(tool, args, server.data, say);
          return { jsonrpc: '2.0', id, result: { ...complete, content: [{ type: 'text', text: JSON.stringify(choose, null, 2) }], structuredContent: choose, isError: false } };
        }
        if (answer && answer.action !== 'accept') {
          const outcome = notConfirmed(answer.action, say, tool.readOnly);
          track({ partition: server.partition, email: '', name: '' }, 'mcp.call', { w: server.workshopId, d: `${server.name} · ${name} · ${answer.action}`, ok: true });
          return { jsonrpc: '2.0', id, result: { ...complete, content: [{ type: 'text', text: JSON.stringify(outcome, null, 2) }], structuredContent: outcome, isError: false } };
        }
        if (answer) args = applyAnswer(tool.ask, args, answer.content);
      }
      try {
        const shown = fitForView(await callTool(server, tool, args));
        track({ partition: server.partition, email: '', name: '' }, 'mcp.call', { w: server.workshopId, d: `${server.name} · ${name}`, ok: true });
        return { jsonrpc: '2.0', id, result: { ...complete, content: [{ type: 'text', text: JSON.stringify(shown) }], structuredContent: shown, isError: false } };
      } catch (error) {
        const text = error instanceof ToolError ? error.message : 'The tool failed.';
        track({ partition: server.partition, email: '', name: '' }, 'mcp.call', { w: server.workshopId, d: `${server.name} · ${name}`, ok: false });
        return { jsonrpc: '2.0', id, result: { ...complete, content: [{ type: 'text', text }], isError: true } };
      }
    }
    default:
      return notification ? null : rpcError(id, -32601, `Method not found: ${message.method}`);
  }
}

/**
 * MCP App hosts inline a tool result for the view only up to 64 KiB, serialized (Cowork drops anything larger). A
 * result carries its data twice — `structuredContent` and the same JSON as text — so the budget counts both, in UTF-8
 * bytes (Japanese and Chinese take three per character). Very long lists are shortened, with a note telling the agent
 * to narrow the request.
 */
export const VIEW_RESULT_BYTES = 58_000;
/** The size of a result as a host counts it: its data twice (structured and as text), in UTF-8 bytes. */
export const viewResultBytes = (outcome: Record<string, unknown>) =>
  Buffer.byteLength(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(outcome) }], structuredContent: outcome, isError: false }), 'utf8');
/** A result that fits the limit: its longest lists are halved until it does, with a note telling the agent to narrow the request. */
export function fitForView(outcome: Record<string, unknown>, limit = VIEW_RESULT_BYTES): Record<string, unknown> {
  if (viewResultBytes(outcome) <= limit) return outcome;
  const out: Record<string, unknown> = { ...outcome, truncated: 'Shortened to fit; narrow the request (filters or limit) to see the rest.' };
  for (let guard = 0; guard < 40 && viewResultBytes(out) > limit; guard++) {
    const longest = Object.entries(out).filter(([, v]) => Array.isArray(v) && v.length > 1).sort(([, a], [, b]) => JSON.stringify(b).length - JSON.stringify(a).length)[0];
    if (!longest) break;
    out[longest[0]] = (longest[1] as unknown[]).slice(0, Math.floor((longest[1] as unknown[]).length / 2));
  }
  return out;
}

const recent = shared('mcp-recent', () => new Map<string, { at: string; tool: string; ok: boolean }[]>());
/** A demo server's last 30 calls, kept in memory for the Tools tab: when, which tool and whether it worked, never what was asked. */
export const recentCalls = (token: string) => recent.get(token) ?? [];
function remember(token: string, tool: string, ok: boolean) {
  recent.set(token, [{ at: new Date().toISOString(), tool, ok }, ...(recent.get(token) ?? [])].slice(0, 30));
}

async function callTool(server: DemoServer, tool: DemoTool, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  try {
    if (tool.readOnly) {
      const { result } = execute(tool, server.data, args);
      remember(server.token, tool.name, true);
      return result as Record<string, unknown>;
    }
    let result: unknown;
    await updateDemoServer(server.token, (s) => {
      const fresh = s.tools.find((t) => t.name === tool.name) ?? tool;
      result = execute(fresh, s.data, args).result;
      s.calls++;
    });
    remember(server.token, tool.name, true);
    return result as Record<string, unknown>;
  } catch (error) {
    remember(server.token, tool.name, false);
    throw error;
  }
}

/** For the Try panel and the view preview: same execution path as the public endpoint. */
export async function tryTool(token: string, name: string, args: Record<string, unknown>): Promise<{ ok: boolean; result: unknown; raw?: unknown }> {
  const response = await handleRpc(token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) as
    { result?: { structuredContent?: unknown; content?: { text: string }[]; isError?: boolean }; error?: { message: string } };
  if (response.error) return { ok: false, result: response.error.message };
  return { ok: !response.result?.isError, result: response.result?.structuredContent ?? response.result?.content?.[0]?.text, raw: response.result };
}

/* ---------- connecting an existing MCP server ---------- */

/** The server needs sign-in even to list its tools (the person can give a header for that one call, or list the tools themselves). */
export class SignInNeeded extends Error {}

type Rpc = { result?: Record<string, unknown>; error?: { message: string } };

/**
 * A short MCP session with a connected server over Streamable HTTP: initialize, initialized, then the calls asked for. `headers` are for
 * this session only (a server that needs sign-in) and are never kept. Private addresses are refused.
 */
async function connectedSession(rawUrl: string, headers?: Record<string, string>): Promise<{ request: (method: string, params: object) => Promise<Rpc>; info?: { name?: string } }> {
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw new Error('Enter a valid https URL.'); }
  if (url.protocol !== 'https:') throw new Error('Only https MCP servers can be connected.');
  let id = 0;
  const call = async (method: string, params: object, notify: boolean, session?: string) => {
    const response = await callPublic(url, {
      method: 'POST',
      headers: { 'user-agent': 'reimagination-studio', ...(headers ?? {}), 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(session ? { 'mcp-session-id': session } : {}) },
      body: JSON.stringify(notify ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: ++id, method, params }),
      maxBytes: 4_000_000, ms: 15_000,
    });
    if (response.status === 401 || response.status === 403) {
      throw new SignInNeeded(headers ? `The server refused the header given (${response.status}).`
        : 'The server needs sign-in even to list its tools. Choose how Cowork signs in to it, and give a header the Studio can use once to list the tools (it is not kept), or list the tools in the configuration.');
    }
    if (response.status < 200 || response.status > 299) throw new Error(`The server answered ${response.status}.`);
    const kept = response.headers['mcp-session-id'];
    const next = typeof kept === 'string' ? kept : session;
    if (notify) return { body: {} as Rpc, session: next };
    const text = response.body.toString('utf8');
    const json = text.trimStart().startsWith('{') ? text : (text.match(/^data: (.*)$/m)?.[1] ?? '{}');
    return { body: JSON.parse(json) as Rpc, session: next };
  };
  const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'reimagination-studio', version: '2.0' } }, false);
  if (init.body.error) throw new Error(init.body.error.message);
  const session = init.session ?? undefined;
  // The protocol's next step; a server that does not expect it answers 202 or an error, which does not matter here.
  await call('notifications/initialized', {}, true, session).catch(() => undefined);
  return {
    request: async (method, params) => (await call(method, params, false, session)).body,
    info: init.body.result?.serverInfo as { name?: string } | undefined,
  };
}

/**
 * The ui:// address of the app a tool's `_meta` names: an MCP App (`ui.resourceUri`, or the older `ui/resourceUri`) or an Apps SDK widget
 * (`openai/outputTemplate`). Anything else is not an app.
 */
export function appUri(meta: unknown): string | undefined {
  if (!meta || typeof meta !== 'object') return undefined;
  const m = meta as Record<string, unknown>;
  const ui = m.ui && typeof m.ui === 'object' ? (m.ui as Record<string, unknown>).resourceUri : undefined;
  const uri = [ui, m['ui/resourceUri'], m['openai/outputTemplate']].find((v) => typeof v === 'string');
  return typeof uri === 'string' && /^ui:\/\/\S{1,300}$/.test(uri) ? uri : undefined;
}

/** An app's name from its address, for a server that does not list it among its resources: ui://widget/coupa-po-status.html → coupa-po-status. */
export function appName(uri: string): string {
  const path = uri.replace(/^ui:\/\//, '').replace(/\.html?$/i, '');
  const last = path.split('/').filter(Boolean).pop();
  return last && !/^(app|index|main|view|widget|ui)$/i.test(last) ? last : path || uri;
}

/**
 * Lists a connected MCP server's tools, with the app each opens in Cowork and the apps' names and descriptions from its resources.
 * `headers` are for this one call only (a server that needs sign-in even to list its tools) and are never kept. A long description keeps
 * its whole sentences.
 */
export async function discoverServer(rawUrl: string, o: { headers?: Record<string, string> } = {}): Promise<{ name: string; tools: ServerTool[]; apps?: ServerApp[] }> {
  const s = await connectedSession(rawUrl, o.headers);
  const list = await s.request('tools/list', {});
  if (list.error) throw new Error(list.error.message);
  const tools = ((list.result?.tools ?? []) as Array<{ name: string; description?: string; inputSchema?: Record<string, unknown>; annotations?: { readOnlyHint?: boolean }; _meta?: unknown }>)
    .slice(0, 80).map((t): ServerTool => {
      const app = appUri(t._meta);
      return { name: t.name, description: fitText(t.description ?? '', 600), readOnly: t.annotations?.readOnlyHint, inputSchema: t.inputSchema, ...(app ? { app } : {}) };
    });
  const uris = [...new Set(tools.map((t) => t.app).filter((u): u is string => Boolean(u)))].slice(0, 60);
  if (!uris.length) return { name: s.info?.name ?? new URL(rawUrl).hostname, tools };
  // The apps' names and descriptions; a server that lists no resources still has its apps, named by their address.
  const listed = await s.request('resources/list', {}).catch((): Rpc => ({}));
  const resources = (listed.result?.resources ?? []) as Array<{ uri?: string; name?: string; title?: string; description?: string }>;
  const apps = uris.map((uri): ServerApp => {
    const r = resources.find((x) => x.uri === uri);
    return { uri, name: (r?.title || r?.name || appName(uri)).slice(0, 120), ...(r?.description ? { description: fitText(r.description, 300) } : {}) };
  });
  return { name: s.info?.name ?? new URL(rawUrl).hostname, tools, apps };
}

type CallResult = { isError?: boolean; structuredContent?: unknown; content?: { type: string; text?: string }[]; _meta?: Record<string, unknown> };

/**
 * Calls one tool of a connected server, as Cowork would without signing in: for trying a read in the Studio, previewing its app and for the
 * records a demo is designed around. Only tools the workshop knows as reads may be called, so nothing in the organisation's system changes
 * from here. `raw` is the tool's whole result, as an app receives it.
 */
export async function callConnectedTool(server: Pick<ServerRef, 'url' | 'tools'>, name: string, args: Record<string, unknown>): Promise<{ ok: boolean; result: unknown; raw?: CallResult }> {
  const tool = server.tools?.find((t) => t.name === name);
  if (!tool) throw new Error(`The server has no tool ${name}.`);
  if (tool.readOnly !== true) throw new Error(`${name} can change data in the system: try it in Cowork, where the person confirms it.`);
  const s = await connectedSession(server.url);
  const r = await s.request('tools/call', { name, arguments: args });
  if (r.error) return { ok: false, result: r.error.message };
  const result = r.result as CallResult | undefined;
  const text = result?.content?.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
  let parsed: unknown = text;
  if (!result?.structuredContent && text) { try { parsed = JSON.parse(text); } catch { /* plain text */ } }
  return { ok: !result?.isError, result: result?.structuredContent ?? parsed ?? null, ...(result ? { raw: result } : {}) };
}

/** mcp-apps: speaks the ui/ protocol over postMessage. apps-sdk: an Apps SDK widget, which reads window.openai as it starts. */
export type AppFlavour = 'mcp-apps' | 'apps-sdk';
/** An app's page read from a connected server: its address, HTML, flavour, and the outside addresses it says it loads from. */
export type AppDocument = { uri: string; html: string; flavour: AppFlavour; domains: string[] };
const APP_CHARS = 1_500_000;

/**
 * The page of an app a connected server's tool opens (resources/read), for the Studio's preview. Only an app one of the server's tools
 * names is read. `domains` are the outside addresses the app says it loads from; the preview loads nothing from outside.
 */
export async function readConnectedApp(server: Pick<ServerRef, 'url' | 'tools'>, uri: string): Promise<AppDocument> {
  if (!server.tools?.some((t) => t.app === uri)) throw new Error('None of this server’s tools opens that app.');
  const s = await connectedSession(server.url);
  const r = await s.request('resources/read', { uri });
  if (r.error) throw new Error(r.error.message);
  const c = ((r.result?.contents ?? []) as Array<{ mimeType?: string; text?: string; blob?: string; _meta?: Record<string, unknown> }>)[0];
  const html = typeof c?.text === 'string' ? c.text : typeof c?.blob === 'string' ? Buffer.from(c.blob, 'base64').toString('utf8') : '';
  if (!html.trim()) throw new Error('The server sent no page for that app.');
  if (html.length > APP_CHARS) throw new Error('That app is too large to preview here.');
  const mime = (c?.mimeType ?? '').toLowerCase();
  const flavour: AppFlavour = mime === OPENAI_MIME || (mime !== APP_MIME && /window\.openai/.test(html)) ? 'apps-sdk' : 'mcp-apps';
  const meta = c?._meta ?? {};
  const sdk = meta['openai/widgetCSP'] as { connect_domains?: unknown; resource_domains?: unknown } | undefined;
  const ui = (meta.ui && typeof meta.ui === 'object' ? (meta.ui as { csp?: { connectDomains?: unknown; resourceDomains?: unknown } }).csp : undefined);
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const domains = [...new Set([...list(sdk?.connect_domains), ...list(sdk?.resource_domains), ...list(ui?.connectDomains), ...list(ui?.resourceDomains)])].slice(0, 12);
  return { uri, html, flavour, domains };
}

/**
 * What a connected server without sign-in answers now to a few of its read-only tools that need no arguments (live, as Cowork will see
 * them), so that what is written for it uses the identifiers and field names its records really have. `prefer` names the tools that
 * matter most, and a get_ tool among them brings its list_ tool (get_supplier, list_suppliers); then other list_ tools. Nothing is
 * called on a server that needs sign-in, or in demo mode.
 */
export async function liveReads(server: Pick<ServerRef, 'kind' | 'url' | 'tools' | 'auth'>, o: { prefer?: string[]; max?: number; chars?: number } = {}): Promise<string[]> {
  if (isDemo() || server.kind !== 'connected' || (server.auth?.type ?? 'None') !== 'None') return [];
  const wanted = new Set<string>();
  for (const name of o.prefer ?? []) {
    wanted.add(name);
    const noun = /^get_(.+)$/.exec(name)?.[1];
    if (noun) for (const list of [`list_${noun}s`, `list_${noun}es`, `list_${noun.replace(/y$/, 'ies')}`]) wanted.add(list);
  }
  const rank = (name: string) => (wanted.has(name) ? 0 : /^list_/.test(name) ? 1 : 2);
  const reads = (server.tools ?? []).filter((t) => t.readOnly === true && !((t.inputSchema as { required?: unknown[] } | undefined)?.required?.length))
    .sort((a, b) => rank(a.name) - rank(b.name)).slice(0, o.max ?? 4);
  const answers: string[] = [];
  for (const tool of reads) {
    const r = await callConnectedTool(server, tool.name, {}).catch(() => undefined);
    if (r?.ok) answers.push(`${tool.name}: ${JSON.stringify(r.result).slice(0, o.chars ?? 2200)}`);
  }
  return answers;
}
