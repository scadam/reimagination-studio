// Minimal MCP client over Streamable HTTP (protocol 2025-06-18) for the conformance run. It sends JSON-RPC over POST,
// accepts either an application/json or a text/event-stream answer, keeps an Mcp-Session-Id when the server issues
// one, and times every tool call. Node 24 or later; no dependencies.

/** A tool call's answer as the scenarios read it: its structured content (or its text read as JSON), any error code, and its time in ms. */
export type CallResult = { isError: boolean; structured: any; content: any[]; ms: number; code?: string };
/** One tool call as the report counts it: the tool, its time in milliseconds and any error code. */
export type CallRecord = { tool: string; ms: number; isError: boolean; code?: string };

/** A client with one person's token: it opens a session, lists every tool across pages and calls tools, recording each call. */
export class McpClient {
  url: string;
  token: string;
  userAgent: string;
  timeoutMs: number;
  sessionId?: string;
  protocolVersion = '2025-06-18';
  calls: CallRecord[] = [];
  private n = 0;

  constructor(url: string, token: string, opts: { userAgent?: string; timeoutMs?: number } = {}) {
    this.url = url;
    this.token = token;
    this.userAgent = opts.userAgent ?? 'copilot-cowork-conformance/2.0';
    this.timeoutMs = opts.timeoutMs ?? 30_000;
  }

  private headers(): Record<string, string> {
    return { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'User-Agent': this.userAgent,
      Authorization: 'Bearer ' + this.token, 'MCP-Protocol-Version': this.protocolVersion, ...(this.sessionId ? { 'Mcp-Session-Id': this.sessionId } : {}) };
  }

  async rpc(method: string, params?: unknown): Promise<{ status: number; body: any; headers: Headers }> {
    const id = ++this.n;
    const r = await fetch(this.url, { method: 'POST', headers: this.headers(), body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal: AbortSignal.timeout(this.timeoutMs) });
    const sid = r.headers.get('mcp-session-id');
    if (sid) this.sessionId = sid;
    const type = r.headers.get('content-type') ?? '';
    if (r.status === 202) return { status: r.status, body: null, headers: r.headers };
    const text = await r.text();
    if (type.includes('text/event-stream')) {
      for (const block of text.split(/\r?\n\r?\n/)) {
        const data = block.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
        if (!data) continue;
        try { const msg = JSON.parse(data); if (msg.id === id) return { status: r.status, body: msg, headers: r.headers }; } catch { /* not JSON */ }
      }
      return { status: r.status, body: null, headers: r.headers };
    }
    let body: any = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 500) }; }
    return { status: r.status, body, headers: r.headers };
  }

  async notify(method: string) {
    await fetch(this.url, { method: 'POST', headers: this.headers(), body: JSON.stringify({ jsonrpc: '2.0', method }), signal: AbortSignal.timeout(this.timeoutMs) });
  }

  async initialize() {
    const r = await this.rpc('initialize', { protocolVersion: this.protocolVersion, capabilities: {}, clientInfo: { name: 'studio-conformance', version: '2.0.0' } });
    if (r.status !== 200 || !r.body?.result) throw new Error(`initialize failed with HTTP ${r.status}: ${JSON.stringify(r.body ?? {}).slice(0, 300)}`);
    await this.notify('notifications/initialized');
    return r.body.result;
  }

  async listTools(): Promise<any[]> {
    const tools: any[] = [];
    let cursor: string | undefined;
    do {
      const r = await this.rpc('tools/list', cursor ? { cursor } : {});
      if (r.status !== 200 || !r.body?.result) throw new Error(`tools/list failed with HTTP ${r.status}`);
      tools.push(...r.body.result.tools);
      cursor = r.body.result.nextCursor;
    } while (cursor);
    return tools;
  }

  async call(tool: string, args: Record<string, unknown> = {}): Promise<CallResult> {
    const t0 = Date.now();
    const r = await this.rpc('tools/call', { name: tool, arguments: args });
    const ms = Date.now() - t0;
    if (r.status !== 200) {
      this.calls.push({ tool, ms, isError: true, code: `HTTP_${r.status}` });
      return { isError: true, structured: { error: { code: `HTTP_${r.status}`, message: JSON.stringify(r.body ?? {}).slice(0, 300) } }, content: [], ms, code: `HTTP_${r.status}` };
    }
    if (r.body?.error) {
      this.calls.push({ tool, ms, isError: true, code: `RPC_${r.body.error.code}` });
      return { isError: true, structured: { error: { code: `RPC_${r.body.error.code}`, message: r.body.error.message } }, content: [], ms, code: `RPC_${r.body.error.code}` };
    }
    const res = r.body.result ?? {};
    let structured = res.structuredContent;
    if (structured === undefined) {
      const text = (res.content ?? []).find((c: any) => c.type === 'text')?.text;
      try { structured = text ? JSON.parse(text) : {}; } catch { structured = { text }; }
    }
    const code = res.isError ? structured?.error?.code : undefined;
    this.calls.push({ tool, ms, isError: !!res.isError, code });
    return { isError: !!res.isError, structured, content: res.content ?? [], ms, code };
  }
}
