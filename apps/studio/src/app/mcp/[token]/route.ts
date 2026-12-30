import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { formsSupported, readAnswer, type Elicit, type ElicitResult } from '@/lib/mcp/ask';
import { counted } from '@/lib/inflight';
import { handleRpc } from '@/lib/mcp/servers';
import { bodyText } from '@/lib/net';
import { shared } from '@/lib/shared';

export const dynamic = 'force-dynamic';

const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
// no-transform keeps response compression from buffering the event stream.
const sse = { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' };
/** How long a confirmation form may stay open; inside the ingress request limit (240 s). */
const ASK_TIMEOUT_MS = 200_000;
/** Session ids carry the client's elicitation capability, so they survive restarts without server state. */
const ASKING = 'e.';

type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown>; result?: unknown; error?: unknown };

/** Forms waiting for the client's answer, keyed by token and form request id (single replica). */
const waiting = shared('mcp-asks', () => new Map<string, (answer: ElicitResult) => void>());
/** Tool calls holding a form open, keyed by token, session and call id, so the client can cancel them. */
const calls = shared('mcp-ask-calls', () => new Map<string, () => void>());

const isAnswer = (m: Message) => m.method === undefined && m.id !== undefined && m.id !== null && ('result' in m || 'error' in m);

function answer(token: string, m: Message) {
  waiting.get(`${token}:${String(m.id)}`)?.(readAnswer(m.result));
}

/** A cancelled call closes its form unanswered, so a late answer can never trigger the write. */
function cancelled(token: string, session: string, m: Message) {
  if (m.method === 'notifications/cancelled') calls.get(`${token}:${session}:${String(m.params?.requestId)}`)?.();
}

/**
 * Runs a call that may show a confirmation form. Without a form the reply is plain JSON. With one, the reply becomes
 * an event stream: the elicitation/create request first, then (after the client posts the answer) the tool result.
 */
function withForms(token: string, session: string, m: Message, protocol?: string): Promise<Response> {
  return new Promise((resolve) => {
    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    /** Open forms of this call: waiting key → form request id. */
    const pending = new Map<string, string>();
    const call = `${token}:${session}:${String(m.id)}`;
    const progressToken = (m.params?._meta as { progressToken?: string | number } | undefined)?.progressToken;
    let progress = 0;
    const write = (chunk: string) => { try { controller?.enqueue(encoder.encode(chunk)); } catch { /* client went away */ } };
    const send = (o: object) => write(`event: message\ndata: ${JSON.stringify(o)}\n\n`);
    const close = () => { clearInterval(ping); calls.delete(call); try { controller?.close(); } catch { /* already closed */ } };
    /** Tells the client to close the form, then finishes it unanswered. */
    const withdraw = (key: string, reason: string) => {
      send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: pending.get(key), reason } });
      waiting.get(key)?.({ action: 'cancel' });
    };
    let aborted = false;
    const cancelAll = () => { aborted = true; for (const key of [...pending.keys()]) withdraw(key, 'The tool call was cancelled.'); };
    calls.set(call, cancelAll);
    const open = () => {
      if (controller) return;
      const stream = new ReadableStream<Uint8Array>({
        start(c) { controller = c; },
        cancel() { clearInterval(ping); cancelAll(); },
      });
      // Progress (when the client asked for it) can reset its request timeout; otherwise a comment keeps proxies open.
      ping = setInterval(() => (progressToken !== undefined
        ? send({ jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken, progress: ++progress, message: 'Waiting for the form' } })
        : write(': keep-alive\n\n')), 15_000);
      resolve(new Response(stream, { headers: sse }));
    };
    const elicit: Elicit = (params) => new Promise((done) => {
      if (aborted) { done({ action: 'cancel' }); return; }
      const id = `ask-${randomBytes(9).toString('base64url')}`;
      const key = `${token}:${id}`;
      const finish = (result: ElicitResult) => { clearTimeout(timer); waiting.delete(key); pending.delete(key); done(result); };
      const timer = setTimeout(() => withdraw(key, 'The form was not answered in time.'), ASK_TIMEOUT_MS);
      waiting.set(key, finish);
      pending.set(key, id);
      open();
      send({ jsonrpc: '2.0', id, method: 'elicitation/create', params });
    });
    handleRpc(token, m as Parameters<typeof handleRpc>[1], true, elicit, protocol).then((reply) => {
      if (controller) { if (reply) send(reply); close(); return; }
      calls.delete(call);
      resolve(reply ? NextResponse.json(reply, { headers }) : new NextResponse(null, { status: 202 }));
    }, () => {
      const reply = { jsonrpc: '2.0', id: m.id ?? null, error: { code: -32603, message: 'Internal error.' } };
      if (controller) { send(reply); close(); return; }
      calls.delete(call);
      resolve(NextResponse.json(reply, { status: 500, headers }));
    });
  });
}

/**
 * The public demo MCP endpoint (Streamable HTTP). The unguessable token in the path is the only authority; it reaches
 * one synthetic dataset and nothing else. Replies are JSON, except a tool call that shows a confirmation form.
 */
export function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  return counted(() => reply(request, context));
}

async function reply(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const text = await bodyText(request, 1_000_000);
  if (text === null) return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request too large.' } }, { status: 413, headers });
  let message: unknown;
  try { message = JSON.parse(text); } catch {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error.' } }, { status: 400, headers });
  }
  const session = request.headers.get('mcp-session-id') ?? '';
  if (Array.isArray(message)) {
    const batch = (message as Message[]).slice(0, 20).filter((m) => m && typeof m === 'object');
    for (const m of batch) { if (isAnswer(m)) answer(token, m); else cancelled(token, session, m); }
    const replies = (await Promise.all(batch.filter((m) => !isAnswer(m)).map((m) => handleRpc(token, m as Parameters<typeof handleRpc>[1], true)))).filter(Boolean);
    return replies.length ? NextResponse.json(replies, { headers }) : new NextResponse(null, { status: 202 });
  }
  const m = (message && typeof message === 'object' ? message : {}) as Message;
  if (isAnswer(m)) { answer(token, m); return new NextResponse(null, { status: 202 }); }
  cancelled(token, session, m);
  if (m.method === 'initialize') {
    const reply = await handleRpc(token, m as Parameters<typeof handleRpc>[1], true);
    if (!reply) return new NextResponse(null, { status: 202 });
    if (isGone(reply)) return NextResponse.json(reply, { headers, status: 410 });
    const capabilities = m.params?.capabilities as { elicitation?: unknown } | undefined;
    const asks = formsSupported(capabilities?.elicitation) && !('error' in reply);
    return NextResponse.json(reply, { headers: { ...headers, ...(asks ? { 'mcp-session-id': `${ASKING}${randomBytes(16).toString('base64url')}` } : {}) } });
  }
  const streams = (request.headers.get('accept') ?? '').includes('text/event-stream');
  const protocol = request.headers.get('mcp-protocol-version') ?? undefined;
  if (m.method === 'tools/call' && session.startsWith(ASKING) && streams) return withForms(token, session, m, protocol);
  const reply = await handleRpc(token, m as Parameters<typeof handleRpc>[1], true, undefined, protocol);
  return reply ? NextResponse.json(reply, { headers, ...(isGone(reply) ? { status: 410 } : {}) }) : new NextResponse(null, { status: 202 });
}

/** A server that expired, was stopped or was removed answers 410 (Gone), so a plugin that still calls it sees it as an error. */
const isGone = (reply: object) => (reply as { error?: { code?: number } }).error?.code === -32001;

/** GET /mcp/<token>: answered 405, as the demo endpoint opens no standing event stream; a form travels in the reply to a POST. */
export function GET() {
  return new NextResponse(null, { status: 405, headers: { allow: 'POST' } });
}

/** DELETE /mcp/<token>, a client ending its session: the session id carries all its state, so nothing is ended; any caller gets 200. */
export function DELETE() {
  return new NextResponse(null, { status: 200 });
}
