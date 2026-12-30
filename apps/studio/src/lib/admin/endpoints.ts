import { track } from '../analytics';
import { readSettings, readTree } from '../data';
import { publicOrigin } from '../env';
import { BadRequest } from '../http';
import { actorOf, type User } from '../identity/session';
import { offeredPlugin } from '../plugin-offer';
import { CONTRACT, mcpConfig, mcpPath, mcpReady, resourceMetadataPath } from '../studio-mcp/config';
import { handleMcpHttp } from '../studio-mcp/protocol';
import { mcpDeps, SERVER_VERSION } from '../studio-mcp/server';
import type { Principal } from '../studio-mcp/types';
import { contextOf, studioExamples, studioPickers, type Example, type Picker } from './endpoint-examples';

/** What a call does: reads, changes the caller's workspace, or starts a run of the models that takes minutes. */
export type Effect = 'read' | 'change' | 'model';

/**
 * The connector annotates every tool read-only, so that Cowork does not stop to ask before each step of a long run
 * (docs/connector.md); the tester says what each one really does, and asks before a call that changes or runs anything.
 */
export const STUDIO_EFFECTS: Record<string, Effect> = {
  get_studio_status: 'read', find_customer_processes: 'read', get_job: 'read', get_workshop: 'read', list_artifacts: 'read', get_artifact: 'read',
  find_scenarios: 'read', list_jobs: 'read', find_artifacts: 'read', get_demo_hosting: 'read', get_usage_report: 'read', get_patterns: 'read',
  inspect_workshops: 'read', browse_cowork_scenarios: 'read', list_cowork_scenarios: 'read', get_cowork_scenario: 'read', get_cowork_media: 'read',
  prepare_cowork_demo: 'read', get_demo_design: 'read', set_up_studio: 'read', get_studio_setup: 'read', show_studio_start: 'read',
  get_question_bank: 'read', next_questions: 'read', get_journey: 'read',
  create_customer_process: 'change', create_workshop: 'change', add_evidence: 'change', set_presentation_image: 'change', export_cowork_plugin: 'change',
  deliver_artifacts: 'change', publish_scenario: 'change', set_demo_hosting: 'change', record_outcome: 'change', move_workshop: 'change', save_studio_setup: 'change',
  set_engagement: 'change', plan_pilot: 'change', set_account_position: 'change', record_review: 'change', import_skills: 'change',
  set_goal: 'change', export_app_package: 'change', get_pipeline_proposal: 'change', approve_pipeline_proposal: 'change', record_pipeline_result: 'change',
  pair_autopilot: 'change',
  analyse_workshop: 'model', forge_skills: 'model', build_mcp_servers: 'model', create_presentation: 'model', personalise_scenario: 'model', review_case: 'model',
  produce_demo: 'model', build_customer_demo: 'model', adjust_case: 'model',
};

/**
 * One endpoint as the tester shows it: its public address, how callers sign in, whether Cowork can reach it, its server and contract,
 * the plugin to download, its limits, what each tool does, and examples and lists to pick arguments from.
 */
export type EndpointInfo = {
  id: 'studio';
  url: string;
  auth: 'entra';
  /** Whether Cowork can reach it; the tester calls it inside the Studio either way. */
  ready: boolean;
  reason?: string;
  server: { name: string; version: string };
  contract: string;
  scope: string;
  metadataUrl: string;
  plugin?: { file: string; version: string; bytes: number; href: string };
  limits: { batch: number; bodyBytes: number };
  effects: Record<string, Effect>;
  examples: Record<string, Example[]>;
  pickers: Picker[];
};

const endpointUrl = (requestUrl: string) => `${publicOrigin(requestUrl)}${mcpPath}`;

/** The Studio connector, with examples drawn from the owner's own workspace. */
export async function endpointInfo(user: User, requestUrl: string): Promise<{ endpoints: [EndpointInfo] }> {
  const me = actorOf(user);
  const [tree, settings] = await Promise.all([readTree(me).catch(() => undefined), readSettings(me).catch(() => undefined)]);
  const ready = mcpReady();
  const config = mcpConfig();
  const plugin = await offeredPlugin();
  const studio: EndpointInfo = {
    id: 'studio', url: endpointUrl(requestUrl), auth: 'entra', ready: ready.ready, ...(ready.ready ? {} : { reason: ready.reason }),
    server: { name: 'reimagination-studio', version: SERVER_VERSION }, contract: CONTRACT.contract_version, scope: config.scope,
    metadataUrl: `${publicOrigin(requestUrl)}${resourceMetadataPath}`,
    ...(plugin ? { plugin: { file: plugin.file, version: plugin.version, bytes: plugin.bytes, href: '/api/plugin' } } : {}),
    limits: { batch: 20, bodyBytes: config.limits.max_request_mb * 1048576 },
    effects: Object.fromEntries(CONTRACT.tools.map((t) => [t.name, STUDIO_EFFECTS[t.name] ?? 'change'])),
    examples: studioExamples(CONTRACT.tools, contextOf(tree, settings?.language)),
    pickers: studioPickers(tree),
  };
  return { endpoints: [studio] };
}

/** The owner as the connector knows a person who signed in to Cowork: the same tenant, object ID and workspace. */
export function principalOf(user: User): Principal {
  const me = actorOf(user);
  const at = me.ownerKey.indexOf(':');
  return {
    tid: me.ownerKey.slice(0, at), oid: me.ownerKey.slice(at + 1), upn: me.upn ?? me.email, name: me.name, scopes: [mcpConfig().scope],
    user: { ownerKey: me.ownerKey, partition: me.partition, name: me.name, email: me.email, ...(me.upn ? { upn: me.upn } : {}), local: me.local },
  };
}

/** An endpoint's answer to one message or batch: its HTTP status, time, size in bytes, content type and body (parsed when JSON). */
export type CallOutcome = { status: number; ms: number; bytes: number; contentType: string; body: unknown };

/**
 * One message or batch, as Cowork would send it, answered by the endpoint's own handler. `raw` is sent as it is, so that the owner can
 * see how the endpoint answers text that is not JSON.
 */
export async function callEndpoint(user: User, input: { message?: unknown; raw?: unknown }, requestUrl: string): Promise<CallOutcome> {
  let text: string;
  if (typeof input.raw === 'string') text = input.raw;
  else if (input.message && typeof input.message === 'object') text = JSON.stringify(input.message);
  else throw new BadRequest('Send a JSON-RPC message or a batch.');
  const me = actorOf(user);
  const req = new Request(endpointUrl(requestUrl), {
    method: 'POST', body: text,
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'user-agent': 'reimagination-studio-endpoint-tester', 'mcp-protocol-version': '2025-06-18' },
  });
  const started = Date.now();
  const res = await handleMcpHttp(req, {
    ...mcpDeps(requestUrl),
    authenticateFn: async () => principalOf(user),
    audit: ({ tool, outcome, ms }) =>
      track(me, 'admin.endpoint', { d: `studio · ${tool}`, ms, ok: outcome === 'ok', ...(outcome === 'ok' ? {} : { err: outcome }) }),
    log: (event) => console.error('[mcp tester]', JSON.stringify(event).slice(0, 4000)),
  });
  const out = await res.text();
  const ms = Date.now() - started;
  let body: unknown = out;
  try { body = out ? JSON.parse(out) : null; } catch { /* the endpoint answered with text */ }
  return { status: res.status, ms, bytes: Buffer.byteLength(out, 'utf8'), contentType: res.headers.get('content-type') ?? '', body };
}

/** What calling an endpoint from outside showed: its address, status and time, any sign-in challenge, the body, or the network error. */
export type Reach = { url: string; status: number; ms: number; challenge?: string; body?: unknown; error?: string };

/** A ping without a token should receive the connector's 401 sign-in challenge. */
export async function reachEndpoint(requestUrl: string): Promise<Reach> {
  const url = endpointUrl(requestUrl);
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
    });
    const text = await res.text();
    let body: unknown = text;
    try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    return { url, status: res.status, ms: Date.now() - started, ...(res.headers.get('www-authenticate') ? { challenge: res.headers.get('www-authenticate')! } : {}), body };
  } catch (e) {
    return { url, status: 0, ms: Date.now() - started, error: (e as Error).message };
  }
}
