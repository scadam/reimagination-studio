import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { DemoServer } from './types';

vi.mock('../analytics', () => ({ track: () => undefined }));

/** The public endpoint end to end: initialize, a tool call that shows a form over SSE, and the posted answer. */
describe('demo MCP endpoint with confirmation forms', () => {
  const token = 'E'.repeat(43);
  let POST: typeof import('@/app/mcp/[token]/route').POST;
  let readDemoServer: typeof import('./servers').readDemoServer;

  beforeAll(async () => {
    process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-endpoint-'));
    delete process.env.STUDIO_STORAGE_ACCOUNT;
    const servers = await import('./servers');
    readDemoServer = servers.readDemoServer;
    POST = (await import('@/app/mcp/[token]/route')).POST;
    const data = { papers: [{ paper_id: 'P-1', committee: 'Board' }] };
    const server: DemoServer = {
      token, partition: 'p', workshopId: 'w', name: 'Board portal (demo)', system: 'Diligent', description: 'Demo',
      createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(), seed: data, data: JSON.parse(JSON.stringify(data)), calls: 0,
      tools: [{
        name: 'submit_paper', description: 'Submit a paper.', readOnly: false, example: { paper_id: 'P-1', committee: 'Board' },
        inputSchema: { type: 'object', properties: { paper_id: { type: 'string' }, committee: { type: 'string' } }, required: ['paper_id'] },
        op: { kind: 'update', collection: 'papers', key: 'paper_id', arg: 'paper_id', fields: [{ arg: 'committee', field: 'committee' }] },
        ask: { message: 'Submit {paper_id} to the {committee}?', fields: [{ arg: 'committee', title: 'Committee', type: 'string', options: ['Board', 'Audit Committee'] }] },
      }],
    };
    await servers.saveDemoServer(server);
  });

  const post = (body: object, headers: Record<string, string> = {}) => POST(new Request('http://localhost/mcp/x', {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body),
  }), { params: Promise.resolve({ token }) });
  const initialize = (capabilities: object) => post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities, clientInfo: { name: 'test', version: '1' } } });
  const call = { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'submit_paper', arguments: { paper_id: 'P-1', committee: 'Board' } } };

  async function* events(response: Response) {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = block.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n');
        if (data) yield JSON.parse(data);
      }
    }
  }

  it('gives a session only to clients that can show forms', async () => {
    expect((await initialize({})).headers.get('mcp-session-id')).toBeNull();
    expect((await initialize({ elicitation: { url: {} } })).headers.get('mcp-session-id')).toBeNull();
    expect((await initialize({ elicitation: {} })).headers.get('mcp-session-id')).toMatch(/^e\./);
  });

  it('streams the form, takes the posted answer, then streams the result', async () => {
    const session = (await initialize({ elicitation: { form: {} } })).headers.get('mcp-session-id')!;
    const response = await post(call, { 'mcp-session-id': session });
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const stream = events(response);
    const ask = (await stream.next()).value;
    expect(ask).toMatchObject({ jsonrpc: '2.0', method: 'elicitation/create', params: { message: 'Submit P-1 to the Board?' } });
    const ack = await post({ jsonrpc: '2.0', id: ask.id, result: { action: 'accept', content: { committee: 'Audit Committee' } } }, { 'mcp-session-id': session });
    expect(ack.status).toBe(202);
    const done = (await stream.next()).value;
    expect(done).toMatchObject({ jsonrpc: '2.0', id: 7, result: { isError: false } });
    expect((await stream.next()).done).toBe(true);
    expect((await readDemoServer(token))!.data.papers[0].committee).toBe('Audit Committee');
  });

  it('closes the form without writing when the client cancels the call, even if an answer arrives later', async () => {
    const session = (await initialize({ elicitation: {} })).headers.get('mcp-session-id')!;
    const before = (await readDemoServer(token))!.data.papers[0].committee;
    const response = await post({ ...call, id: 8, params: { ...call.params, arguments: { paper_id: 'P-1', committee: 'Board' } } }, { 'mcp-session-id': session });
    const stream = events(response);
    const ask = (await stream.next()).value;
    expect(ask.method).toBe('elicitation/create');
    const cancel = await post({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 8, reason: 'Request timed out' } }, { 'mcp-session-id': session });
    expect(cancel.status).toBe(202);
    expect((await stream.next()).value).toMatchObject({ method: 'notifications/cancelled', params: { requestId: ask.id } });
    const done = (await stream.next()).value;
    expect(done).toMatchObject({ id: 8, result: { structuredContent: { status: 'cancelled', changed: false } } });
    expect((await stream.next()).done).toBe(true);
    await post({ jsonrpc: '2.0', id: ask.id, result: { action: 'accept', content: { committee: 'Board' } } }, { 'mcp-session-id': session });
    expect((await readDemoServer(token))!.data.papers[0].committee).toBe(before);
  });

  it('answers in plain JSON when the client cannot show forms', async () => {
    const response = await post(call);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toMatchObject({ id: 7, result: { isError: false } });
    expect((await readDemoServer(token))!.data.papers[0].committee).toBe('Board');
  });
});
