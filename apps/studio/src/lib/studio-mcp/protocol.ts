// MCP over Streamable HTTP (protocol 2025-06-18), stateless: every request is a POST carrying one JSON-RPC message or a batch, answered with
// application/json; notifications get 202; GET and DELETE get 405. Works with the web Request and Response types, so the same handler serves
// the Next.js route (app/api/mcp/route.ts) and the tests.
//
// A tool may ask the user for something in a form (elicitation, form mode). A client that sends its capabilities with each request
// (MCP 2026-07-28) gets the form back as an input request and calls again with the answer. A client that declared forms at initialize is
// given a session ID that says so (it carries no other state); its tool call that asks is answered with an event stream: the
// elicitation/create request first, then, once the answer arrives in a POST of its own, the tool's result.
import { randomBytes } from 'node:crypto';
import { Busy } from '../jobs';
import { GithubRequired } from '../github';
import { NotFound } from '../data';
import { formsSupported, readAnswer, requestCapabilities, TITLED_ENUMS, type ElicitResult } from '../mcp/ask';
import { bodyText } from '../net';
import { shared } from '../shared';
import { authFailure, authenticate, wwwAuthenticate } from './auth';
import type { ToolDef } from './config';
import { CODES, ToolError } from './errors';
import { runTool, type ToolAsk, type ToolContext, type ToolDeps } from './tools';
import type { Principal } from './types';
import { validateArgs } from './validate';

/** What is recorded of a tool call: the tool, the caller, the outcome, its duration and whether Cowork made it; never the arguments. */
export type CallAudit = { tool: string; p: Principal; outcome: string; ms: number; cowork: boolean };
/** An MCP Apps view (io.modelcontextprotocol/ui) a tool opens, and the contents `resources/read` answers with. */
export type UiResource = { uri: string; name: string; description: string; mimeType: string };
export type ResourceContents = { uri: string; mimeType: string; text: string; _meta?: Record<string, unknown> };

/**
 * Everything handleMcpHttp needs for a request: what the tools need, the contract's tools, the views it serves, how it introduces itself,
 * the origins and body size it accepts, and where call audits and faults are logged.
 */
export type McpDeps = ToolDeps & {
  tools: ToolDef[];
  server: { name: string; version: string; instructions: string };
  allowedOrigins: string[];
  metadataUrl: string;
  maxBodyBytes: number;
  authenticateFn?: (header: string | null) => Promise<Principal>;
  /** Metadata only: never tokens, arguments or file content. */
  audit?: (e: CallAudit) => void;
  log?: (event: Record<string, unknown>) => void;
  resources?: UiResource[];
  readResource?: (uri: string) => ResourceContents | undefined;
};

const SUPPORTED = ['2025-06-18', '2025-03-26'];
type Msg = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any>; result?: unknown; error?: unknown };

/** Session IDs that say the client declared forms at initialize; nothing else is kept. */
const ASKING = 'e.';
/** How long a form may stay open: inside the ingress request limit (240 s). */
const ASK_TIMEOUT_MS = 200_000;
/** Forms waiting for the client's answer, by the asker's partition and the form's request ID (one replica). */
const waiting = shared('studio-mcp-asks', () => new Map<string, (answer: ElicitResult) => void>());
/** Tool calls holding a form open, by partition and call ID, so that the client can cancel them. */
const holding = shared('studio-mcp-ask-calls', () => new Map<string, () => void>());
const isAnswer = (m: Msg) => m.method === undefined && m.id !== undefined && m.id !== null && ('result' in m || 'error' in m);

const rpcError = (id: Msg['id'], code: number, message: string, data?: unknown) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

function toolResult(structured: Record<string, unknown>, extra: unknown[] = [], isError = false, text?: string) {
  return { content: [{ type: 'text', text: text ?? JSON.stringify(structured) }, ...extra], structuredContent: structured, isError };
}

/** What a thrown error means to the caller: the studio's own plain failures keep their meaning, anything else is a generic fault. */
export function toolError(e: unknown): { error: { code: string; message: string; remediation?: string; retry_after_seconds?: number }; known: boolean } {
  if (e instanceof ToolError) return { error: { code: e.code, message: e.message, remediation: e.remediation, ...(e.retryAfterSeconds ? { retry_after_seconds: e.retryAfterSeconds } : {}) }, known: true };
  if (e instanceof NotFound) return { error: { code: CODES.NOT_FOUND, message: e.message, remediation: 'Check the ID with find_customer_processes or get_workshop.' }, known: true };
  if (e instanceof GithubRequired) return { error: { code: CODES.GITHUB_NOT_CONNECTED, message: 'Your GitHub Copilot connection, which runs the Studio\'s models, is not connected.', remediation: 'Call set_up_studio so that the user can connect it in a card in the conversation (or in the Studio: Settings, Connect), then try again.' }, known: true };
  if (e instanceof Busy) return { error: { code: CODES.RATE_LIMITED, message: e.message, remediation: 'Wait for a run to finish, then try again.', retry_after_seconds: 30 }, known: true };
  return { error: { code: 'INTERNAL', message: 'The Studio hit an unexpected error.', remediation: 'Retry once; if it persists, report the time of the call.' }, known: false };
}

/** A tool call's outcome: its reply, or the form it asks first and how to finish it with the answer. */
type CallStep = { reply: unknown } | { ask: ToolAsk; again: (answers: Record<string, ElicitResult>) => Promise<unknown> };

async function callTool(m: Msg, p: Principal, deps: McpDeps, ua: string, ctx: ToolContext, complete: boolean): Promise<CallStep> {
  const name = String(m.params?.name ?? '');
  const def = deps.tools.find((t) => t.name === name);
  if (!def) return { reply: rpcError(m.id, -32602, `Unknown tool: ${name}`) };
  const args = (m.params?.arguments ?? {}) as Record<string, any>;
  const started = Date.now();
  const cowork = COWORK_UA.test(ua);
  let outcome = 'ok';
  const done = complete ? { resultType: 'complete' } : {};
  try {
    const errs = validateArgs(def.inputSchema as never, args);
    if (errs.length) throw new ToolError(CODES.VALIDATION_FAILED, `The arguments are not valid: ${errs.slice(0, 8).join('; ')}`);
    const out = await runTool(name, p, args, deps, { ...ctx, cowork });
    if (out.ask) {
      outcome = 'asked';
      const ask = out.ask;
      return {
        ask,
        again: async (answers) => {
          const next = await callTool(m, p, deps, ua, { ...ctx, canAsk: false, answers }, complete);
          return 'reply' in next ? next.reply : rpcError(m.id, -32603, 'The tool asked again after its form was answered.');
        },
      };
    }
    return { reply: { jsonrpc: '2.0', id: m.id, result: { ...toolResult(out.structured, out.extra, false, out.text), ...done } } };
  } catch (e) {
    const { error, known } = toolError(e);
    outcome = error.code;
    if (!known) deps.log?.({ event: 'tool_exception', tool: name, error: String((e as Error)?.stack ?? e) });
    return { reply: { jsonrpc: '2.0', id: m.id, result: { ...toolResult({ error }, [], true), ...done } } };
  } finally {
    deps.audit?.({ tool: name, p, outcome, ms: Date.now() - started, cowork });
  }
}

/** Copilot Cowork's MCP client, by its user agent. */
const COWORK_UA = /^copilot-cowork/i;

/** The answers a client sends back with a call it repeats (MCP 2026-07-28), read as form answers. */
function responses(value: unknown): Record<string, ElicitResult> | undefined {
  if (!value || typeof value !== 'object') return undefined;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, readAnswer(v)]));
}

async function dispatch(m: Msg, p: Principal, deps: McpDeps, ua: string, protocol?: string): Promise<unknown | undefined> {
  const isRequest = m.id !== undefined && m.id !== null;
  if (m.jsonrpc !== '2.0' || typeof m.method !== 'string') return rpcError(m.id, -32600, 'Invalid request');
  if (!isRequest) return undefined; // notifications, including notifications/initialized, need no response
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion ?? '');
      return { jsonrpc: '2.0', id: m.id, result: { protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false }, ...(deps.resources?.length ? { resources: { listChanged: false }, extensions: { 'io.modelcontextprotocol/ui': {} } } : {}) },
        serverInfo: { name: deps.server.name, version: deps.server.version }, instructions: deps.server.instructions } };
    }
    case 'ping':
      return { jsonrpc: '2.0', id: m.id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id: m.id, result: { tools: deps.tools } };
    case 'resources/list':
      return { jsonrpc: '2.0', id: m.id, result: { resources: deps.resources ?? [] } };
    case 'resources/templates/list':
      return { jsonrpc: '2.0', id: m.id, result: { resourceTemplates: [] } };
    case 'resources/read': {
      const uri = String(m.params?.uri ?? '');
      const contents = deps.readResource?.(uri);
      if (!contents) return rpcError(m.id, -32002, `Resource not found: ${uri}`);
      return { jsonrpc: '2.0', id: m.id, result: { contents: [contents] } };
    }
    case 'tools/call': {
      // A client that sends its capabilities with each request is asked by input request, and answers when it calls again.
      const caps = requestCapabilities(m.params);
      const step = await callTool(m, p, deps, ua, {
        canAsk: Boolean(caps) && formsSupported(caps?.elicitation), answers: caps ? responses(m.params?.inputResponses) : undefined,
        titled: Boolean(caps) || Boolean(protocol && protocol >= TITLED_ENUMS),
      }, Boolean(caps));
      if ('reply' in step) return step.reply;
      return { jsonrpc: '2.0', id: m.id, result: { resultType: 'input_required', inputRequests: { [step.ask.key]: { method: 'elicitation/create', params: { mode: 'form', ...step.ask.params } } } } };
    }
    default:
      return rpcError(m.id, -32601, `Method not found: ${m.method}`);
  }
}

const SSE = { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' };

/**
 * A tool call from a client that declared forms at initialize: plain JSON when the tool does not ask; otherwise an event stream with the
 * elicitation/create request, then the result once the client has posted its answer (or the form was cancelled or timed out).
 */
async function withForms(m: Msg, p: Principal, deps: McpDeps, ua: string, protocol?: string): Promise<Response> {
  const step = await callTool(m, p, deps, ua, { canAsk: true, titled: Boolean(protocol && protocol >= TITLED_ENUMS) }, false);
  if ('reply' in step) return json(step.reply);
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let finished = false;
  const write = (chunk: string) => { if (finished) return; try { controller.enqueue(encoder.encode(chunk)); } catch { /* the client went away */ } };
  const send = (o: object) => write(`event: message\ndata: ${JSON.stringify(o)}\n\n`);
  const id = `ask-${randomBytes(9).toString('base64url')}`;
  const key = `${p.user.partition}:${id}`;
  const call = `${p.user.partition}:${String(m.id)}`;
  let settle!: (answer: ElicitResult) => void;
  const answered = new Promise<ElicitResult>((resolve) => { settle = resolve; });
  const finish = (answer: ElicitResult, reason?: string) => {
    if (!waiting.has(key)) return;
    waiting.delete(key);
    holding.delete(call);
    if (reason) send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason } });
    settle(answer);
  };
  waiting.set(key, (answer) => finish(answer));
  holding.set(call, () => finish({ action: 'cancel' }, 'The tool call was cancelled.'));
  const timer = setTimeout(() => finish({ action: 'cancel' }, 'The form was not answered in time.'), ASK_TIMEOUT_MS);
  timer.unref?.();
  const stream = new ReadableStream<Uint8Array>({
    start(c) { controller = c; },
    cancel() { finished = true; finish({ action: 'cancel' }); },
  });
  const ping = setInterval(() => write(': keep-alive\n\n'), 15_000);
  ping.unref?.();
  send({ jsonrpc: '2.0', id, method: 'elicitation/create', params: step.ask.params });
  void answered
    .then((answer) => step.again({ [step.ask.key]: answer }))
    .catch(() => rpcError(m.id, -32603, 'Internal error.'))
    .then((reply) => {
      clearTimeout(timer);
      clearInterval(ping);
      send(reply as object);
      finished = true;
      try { controller.close(); } catch { /* already closed */ }
    });
  return new Response(stream, { headers: SSE });
}

/**
 * Answers one HTTP request to the MCP endpoint. POST only; an Origin header must be one allowed; a body over maxBodyBytes is refused; the
 * bearer token must name an admitted person (401 or 403 with a WWW-Authenticate challenge, 503 when the signing keys are out of reach).
 * Then up to 20 JSON-RPC messages are answered, each as that person.
 */
export async function handleMcpHttp(req: Request, deps: McpDeps): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const origin = req.headers.get('origin');
  if (origin && !deps.allowedOrigins.includes(origin)) return json({ error: 'origin_not_allowed' }, 403);
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > deps.maxBodyBytes) return json(rpcError(null, -32600, `The request is larger than ${Math.round(deps.maxBodyBytes / 1048576)} MB. Send fewer files in each call.`), 413);

  let principal: Principal;
  try {
    // An Autopilot that is not paired yet is let in (contract 2.17.0): runTool refuses it every tool but pair_autopilot, in words its
    // model reads, rather than an HTTP 403 it cannot.
    principal = await (deps.authenticateFn ?? ((h) => authenticate(h, undefined, { pairing: true })))(req.headers.get('authorization'));
  } catch (e) {
    const err = authFailure(e);
    deps.log?.({ event: 'auth_denied', status: err.status, reason: err.message });
    // The Studio could not decide (the signing keys were out of reach): say so, with no sign-in challenge, and when to try again.
    if (err.status >= 500) return json({ error: 'temporarily_unavailable', error_description: err.message }, 503, { 'Retry-After': '15' });
    return json({ error: err.oauthError || 'unauthorized', error_description: err.message }, err.status, { 'WWW-Authenticate': wwwAuthenticate(deps.metadataUrl, deps.config.scope, err) });
  }

  let text: string | null;
  try { text = await bodyText(req, deps.maxBodyBytes); } catch { return json(rpcError(null, -32700, 'Parse error'), 400); }
  if (text === null) return json(rpcError(null, -32600, `The request is larger than ${Math.round(deps.maxBodyBytes / 1048576)} MB. Send fewer files in each call.`), 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json(rpcError(null, -32700, 'Parse error'), 400); }
  const ua = req.headers.get('user-agent') ?? '';
  const session = req.headers.get('mcp-session-id') ?? '';
  const protocol = req.headers.get('mcp-protocol-version') ?? undefined;
  const batch = Array.isArray(body);
  const all = (batch ? body : [body]) as Msg[];
  if (all.length === 0 || all.length > 20 || all.some((m) => !m || typeof m !== 'object')) return json(rpcError(null, -32600, 'Invalid request'), 400);
  // Answers to forms, and cancelled calls that hold one, are delivered here; they need no reply.
  for (const m of all) {
    if (isAnswer(m)) waiting.get(`${principal.user.partition}:${String(m.id)}`)?.(readAnswer(m.result));
    else if (m.method === 'notifications/cancelled') holding.get(`${principal.user.partition}:${String(m.params?.requestId)}`)?.();
  }
  const msgs = all.filter((m) => !isAnswer(m));
  if (!msgs.length) return new Response(null, { status: 202 });
  const one = !batch ? msgs[0] : undefined;
  if (one?.method === 'tools/call' && session.startsWith(ASKING) && !requestCapabilities(one.params) && (req.headers.get('accept') ?? '').includes('text/event-stream')) {
    return withForms(one, principal, deps, ua, protocol);
  }
  const out = (await Promise.all(msgs.map((m) => dispatch(m, principal, deps, ua, protocol)))).filter((r) => r !== undefined);
  // A client that can show forms is told so in its session ID, the only thing the endpoint remembers about it.
  const asks = one?.method === 'initialize' && formsSupported((one.params?.capabilities as { elicitation?: unknown } | undefined)?.elicitation)
    && out.length === 1 && !(out[0] as { error?: unknown }).error;
  if (out.length === 0) return new Response(null, { status: 202 });
  return json(batch ? out : out[0], 200, asks ? { 'Mcp-Session-Id': `${ASKING}${randomBytes(16).toString('base64url')}` } : {});
}
