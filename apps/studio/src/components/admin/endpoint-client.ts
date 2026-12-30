'use client';

import type { CallOutcome, EndpointInfo, Reach } from '@/lib/admin/endpoints';
import { api } from '../api';
import type { AppDoc, ToolResult } from './app-host';

export type { CallOutcome, EndpointInfo, Reach };
/** As much of a JSON Schema as the tester reads from a tool's input schema to show its arguments. */
export type Schema = { type?: string | string[]; enum?: unknown[]; description?: string; items?: Schema; properties?: Record<string, Schema>; required?: string[]; default?: unknown; maxLength?: number; pattern?: string; format?: string; minimum?: number; maximum?: number };
/** A tool as an endpoint lists it (tools/list). */
export type Tool = { name: string; title?: string; description?: string; inputSchema?: Schema; outputSchema?: Record<string, unknown>; annotations?: Record<string, unknown>; _meta?: Record<string, unknown> };
/** A resource as an endpoint lists it (resources/list), such as an app's page. */
export type Resource = { uri: string; name?: string; title?: string; description?: string; mimeType?: string; _meta?: Record<string, unknown> };
/** An endpoint's answer to initialize: its protocol version, name and version, instructions and capabilities. */
export type Init = { protocolVersion?: string; serverInfo?: { name?: string; version?: string }; instructions?: string; capabilities?: Record<string, unknown> };
/** What the tester reads first from an endpoint: status, time, handshake, tools, resources, the tool list's size in bytes, any error. */
export type Listing = { status: number; ms: number; init?: Init; tools: Tool[]; resources: Resource[]; toolBytes: number; error?: string };
type Rpc = { id?: number | string | null; result?: any; error?: { code?: number; message?: string; data?: unknown } };

const PATH = '/api/admin/endpoints';
let seq = 0;
/** The next JSON-RPC request id, one for each message the tester sends. */
export const nextId = () => ++seq;

/** Sends a JSON-RPC message or batch to the Studio connector through the service owners' route. */
export const send = (message: unknown) => api<CallOutcome>(PATH, { method: 'POST', json: { endpoint: 'studio', message } });
/** Sends text exactly as typed, JSON or not, to see how an endpoint answers it. */
export const sendRaw = (raw: string) => api<CallOutcome>(PATH, { method: 'POST', json: { endpoint: 'studio', raw } });
/** Calls an endpoint from outside, over the internet as Cowork does, to show that it can be reached. */
export const reach = () => api<Reach>(PATH, { method: 'POST', json: { endpoint: 'studio', action: 'reach' } });
export const loadInfo = async () => (await api<{ endpoints: [EndpointInfo] }>(PATH)).endpoints[0];

/** What Cowork reads first from an endpoint: its handshake, its tools and its apps, in one batch. */
export async function loadListing(): Promise<Listing> {
  const out = await send([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'reimagination-studio-endpoint-tester', version: '1.0.0' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    { jsonrpc: '2.0', id: 3, method: 'resources/list', params: {} },
  ]);
  const replies = (Array.isArray(out.body) ? out.body : [out.body]) as Rpc[];
  const by = (id: number) => replies.find((r) => r && r.id === id);
  const failed = replies.find((r) => r?.error)?.error?.message ?? (out.status >= 400 ? `HTTP ${out.status}` : undefined);
  const toolsResult = by(2)?.result;
  return {
    status: out.status, ms: out.ms, init: by(1)?.result as Init | undefined,
    tools: (toolsResult?.tools ?? []) as Tool[], resources: (by(3)?.result?.resources ?? []) as Resource[],
    toolBytes: toolsResult ? new TextEncoder().encode(JSON.stringify(toolsResult)).length : 0,
    ...(failed ? { error: failed } : {}),
  };
}

/** A tool call: the endpoint's whole answer, and its result or JSON-RPC error. */
export async function callTool(name: string, args: Record<string, unknown>): Promise<{ outcome: CallOutcome; result?: ToolResult; error?: Rpc['error'] }> {
  const outcome = await send({ jsonrpc: '2.0', id: nextId(), method: 'tools/call', params: { name, arguments: args } });
  const body = (outcome.body && typeof outcome.body === 'object' ? outcome.body : {}) as Rpc;
  if (body.error) return { outcome, error: body.error };
  if (body.result) return { outcome, result: body.result as ToolResult };
  return { outcome, error: { message: typeof outcome.body === 'string' && outcome.body ? outcome.body : `HTTP ${outcome.status}` } };
}

/** The same, for an app's own calls: its result, or the error the app hears. */
export async function callForApp(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  const r = await callTool(name, args);
  if (r.result) return r.result;
  throw new Error(r.error?.message || 'The call failed.');
}

/** Reads a resource from an endpoint (resources/read): its result, or the JSON-RPC error thrown. */
export async function readResource(uri: string): Promise<Record<string, unknown>> {
  const out = await send({ jsonrpc: '2.0', id: nextId(), method: 'resources/read', params: { uri } });
  const body = (out.body && typeof out.body === 'object' ? out.body : {}) as Rpc;
  if (body.error || !body.result) throw new Error(body.error?.message || `HTTP ${out.status}`);
  return body.result as Record<string, unknown>;
}

/** An app's page, as Cowork reads it: the first contents' text, with the resource's _meta.ui. */
export async function readApp(uri: string): Promise<AppDoc> {
  const result = await readResource(uri);
  const c = ((result.contents as Record<string, unknown>[] | undefined) ?? [])[0] ?? {};
  const meta = (c._meta && typeof c._meta === 'object' ? c._meta : {}) as Record<string, unknown>;
  return {
    uri: String(c.uri ?? uri), html: typeof c.text === 'string' ? c.text : '', mimeType: typeof c.mimeType === 'string' ? c.mimeType : undefined,
    ...(c.blob !== undefined ? { blob: c.blob } : {}), ui: (meta.ui && typeof meta.ui === 'object' ? meta.ui : undefined) as AppDoc['ui'],
  };
}

/** A size in bytes for display: in KB, or in MB from one MB up. */
export const kb = (bytes: number) => (bytes >= 1048576
  ? `${(bytes / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`
  : `${(bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: bytes < 10240 ? 1 : 0 })} KB`);
/** The size of a value in UTF-8 bytes: a string as it is, anything else as JSON. */
export const byteLength = (value: unknown) => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value ?? null)).length;
