/** Tests for lib/mcp/ask: confirmation and setup forms built, checked and answered through a demo server, and results cut to fit a view. */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { applyAnswer, askParams, askProblems, ASK_KEY, choiceOptions, formsSupported, needsForm, pickedArgs, readAnswer } from './ask';
import type { DemoServer, DemoTool } from './types';

vi.mock('../analytics', () => ({ track: () => undefined }));

const submit: DemoTool = {
  name: 'submit_paper', description: 'Submit a paper to a committee.', readOnly: false, example: { paper_id: 'P-1', committee: 'Board' },
  inputSchema: { type: 'object', properties: { paper_id: { type: 'string' }, committee: { type: 'string' }, meeting_date: { type: 'string' }, pages: { type: 'integer' } }, required: ['paper_id'] },
  op: { kind: 'update', collection: 'papers', key: 'paper_id', arg: 'paper_id', fields: [{ arg: 'committee', field: 'committee' }, { arg: 'meeting_date', field: 'meeting_date' }] },
  ask: {
    message: 'Submit {paper_id} to the {committee}?',
    fields: [
      { arg: 'committee', title: 'Committee', type: 'string', options: ['Board', 'Audit Committee'], required: true },
      { arg: 'meeting_date', title: 'Meeting date', type: 'date' },
      { arg: 'pages', title: 'Pages', type: 'integer' },
    ],
  },
};

describe('confirmation forms', () => {
  it('builds a flat form with the message filled in and current values as defaults', () => {
    const p = askParams(submit.ask!, { paper_id: 'P-1', committee: 'Board', pages: '12' });
    expect(p).not.toHaveProperty('mode');
    expect(p.message).toBe('Submit P-1 to the Board?');
    expect(p.requestedSchema.properties.committee).toMatchObject({ type: 'string', enum: ['Board', 'Audit Committee'], default: 'Board' });
    expect(p.requestedSchema.properties.meeting_date).toMatchObject({ type: 'string', format: 'date' });
    expect(p.requestedSchema.properties.meeting_date.default).toBeUndefined();
    expect(p.requestedSchema.properties.pages).toMatchObject({ type: 'integer', default: 12 });
    expect(p.requestedSchema.required).toEqual(['committee']);
  });

  it('applies only the form fields, coerced to their types', () => {
    const out = applyAnswer(submit.ask!, { paper_id: 'P-1' }, { committee: 'Audit Committee', pages: '9', paper_id: 'HACK', extra: 1 });
    expect(out).toEqual({ paper_id: 'P-1', committee: 'Audit Committee', pages: 9 });
  });

  it('validates asks against the tool', () => {
    expect(askProblems(submit)).toEqual([]);
    expect(askProblems({ ...submit, readOnly: true, ask: { message: 'Which?', fields: [{ arg: 'pages', title: 'Pages', type: 'integer' }] } }).join(' ')).toMatch(/pick what to work on/);
    expect(askProblems({ ...submit, ask: { message: 'Go {nope}?', fields: [{ arg: 'missing', title: 'X', type: 'string' }] } })).toHaveLength(2);
  });

  it('reads answers and form-mode capabilities defensively', () => {
    expect(readAnswer({ action: 'accept', content: { a: 1 } })).toEqual({ action: 'accept', content: { a: 1 } });
    expect(readAnswer({ action: 'decline', content: { a: 1 } })).toEqual({ action: 'decline' });
    expect(readAnswer({ action: 'maybe' })).toEqual({ action: 'cancel' });
    expect(readAnswer(undefined)).toEqual({ action: 'cancel' });
    expect(formsSupported({})).toBe(true);
    expect(formsSupported({ form: {}, url: {} })).toBe(true);
    expect(formsSupported({ url: {} })).toBe(false);
    expect(formsSupported(undefined)).toBe(false);
  });
});

describe('setup forms on reads', () => {
  const lookup: DemoTool = {
    name: 'get_request', description: 'Read one supplier request.', readOnly: true, example: { request_id: 'R-2' },
    inputSchema: { type: 'object', properties: { request_id: { type: 'string' }, history: { type: 'boolean' } }, required: ['request_id'] },
    op: { kind: 'get', collection: 'requests', key: 'request_id', arg: 'request_id' },
    ask: {
      message: 'Which request shall I prepare?',
      fields: [
        { arg: 'request_id', title: 'Request', type: 'string', choices: { collection: 'requests', value: 'request_id', label: '{request_id} · {supplier} · {owner}', where: [{ field: 'status', equals: 'open' }], sort: { field: 'received', dir: 'desc' } } },
        { arg: 'history', title: 'Include history', type: 'boolean' },
      ],
    },
  };
  const data = {
    requests: [
      { request_id: 'R-1', supplier: 'Acme Ltd', owner: 'Priya', status: 'Open', received: '2026-10-01' },
      { request_id: 'R-2', supplier: 'Bolt plc', owner: '', status: 'Open', received: '2026-10-03' },
      { request_id: 'R-3', supplier: 'Crane', owner: 'Sam', status: 'Closed', received: '2026-10-04' },
      { request_id: 'R-1', supplier: 'Acme Ltd (copy)', owner: 'Priya', status: 'Open', received: '2026-09-01' },
    ],
  };

  it('reads the choices from the data: filtered, sorted, one per value, labelled', () => {
    expect(choiceOptions(lookup.ask!.fields[0].choices!, data)).toEqual([
      { value: 'R-2', label: 'R-2 · Bolt plc' },
      { value: 'R-1', label: 'R-1 · Acme Ltd · Priya' },
    ]);
  });

  it('shows the form only when what to pick is missing', () => {
    expect(pickedArgs(lookup)).toEqual(['request_id']);
    expect(needsForm(lookup, {})).toBe(true);
    expect(needsForm(lookup, { request_id: 'R-1' })).toBe(false);
    expect(needsForm(submit, { paper_id: 'P-1', committee: 'Board' })).toBe(true);
  });

  it('writes titled options for MCP 2025-11-25 clients and enumNames for earlier ones', () => {
    const titled = askParams(lookup.ask!, {}, { data, titled: true });
    expect(titled.requestedSchema.properties.request_id).toEqual({ type: 'string', title: 'Request', oneOf: [{ const: 'R-2', title: 'R-2 · Bolt plc' }, { const: 'R-1', title: 'R-1 · Acme Ltd · Priya' }] });
    expect(titled.requestedSchema.required).toEqual(['request_id']);
    const legacy = askParams(lookup.ask!, { request_id: 'R-1' }, { data });
    expect(legacy.requestedSchema.properties.request_id).toMatchObject({ enum: ['R-2', 'R-1'], enumNames: ['R-2 · Bolt plc', 'R-1 · Acme Ltd · Priya'], default: 'R-1' });
    expect(legacy.requestedSchema.properties.history).toMatchObject({ type: 'boolean' });
  });

  it('validates choices against the data', () => {
    expect(askProblems(lookup, data)).toEqual([]);
    const bad = { ...lookup, ask: { ...lookup.ask!, fields: [{ ...lookup.ask!.fields[0], choices: { collection: 'request', value: 'id' } }] } };
    expect(askProblems(bad, data).join(' ')).toMatch(/not a collection/);
    const empty = { ...lookup, ask: { ...lookup.ask!, fields: [{ ...lookup.ask!.fields[0], choices: { ...lookup.ask!.fields[0].choices!, where: [{ field: 'status', equals: 'Lost' }] } }] } };
    expect(askProblems(empty, data).join(' ')).toMatch(/offers no choices/);
    const one = { ...lookup, ask: { ...lookup.ask!, fields: [{ ...lookup.ask!.fields[0], choices: { ...lookup.ask!.fields[0].choices!, limit: 1 } }] } };
    expect(askProblems(one, data).join(' ')).toMatch(/offers one choice, so there is nothing to pick/);
    expect(askProblems({ ...one, readOnly: false }, data).join(' ')).not.toMatch(/offers one choice/);
  });

  describe('through the demo server', () => {
    const token = 'S'.repeat(43);
    let servers: typeof import('./servers');
    beforeAll(async () => {
      process.env.STUDIO_DATA_DIR ??= mkdtempSync(path.join(tmpdir(), 'studio-ask-'));
      delete process.env.STUDIO_STORAGE_ACCOUNT;
      servers = await import('./servers');
      await servers.saveDemoServer({
        token, partition: 'p', workshopId: 'w', name: 'Engage (demo)', system: 'ServiceNow', description: 'Demo',
        createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        tools: [lookup], seed: data, data: JSON.parse(JSON.stringify(data)), calls: 0,
      });
    });
    const call = (args: Record<string, unknown>) => ({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'get_request', arguments: args } });

    it('lists the picked argument as optional and says the person can pick', async () => {
      const r = await servers.handleRpc(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' }) as { result: { tools: { description: string; inputSchema: { required: string[] } }[] } };
      expect(r.result.tools[0].inputSchema.required).toEqual([]);
      expect(r.result.tools[0].description).toContain('request_id');
    });

    it('asks the person to pick, then reads what they picked', async () => {
      const asked: Record<string, unknown>[] = [];
      const r = await servers.handleRpc(token, call({}), true, async (p) => { asked.push(p.requestedSchema.properties.request_id); return { action: 'accept', content: { request_id: 'R-1' } }; }, '2025-11-25') as { result: { structuredContent: { item: { supplier: string } } } };
      expect(asked[0]).toHaveProperty('oneOf');
      expect(r.result.structuredContent.item.supplier).toBe('Acme Ltd');
    });

    it('runs without a form when the request is named', async () => {
      let asked = false;
      const r = await servers.handleRpc(token, call({ request_id: 'R-2' }), true, async () => { asked = true; return { action: 'cancel' }; }) as { result: { structuredContent: { item: { supplier: string } } } };
      expect(asked).toBe(false);
      expect(r.result.structuredContent.item.supplier).toBe('Bolt plc');
    });

    it('gives a client without forms the choices to offer in chat', async () => {
      const r = await servers.handleRpc(token, call({})) as { result: { isError: boolean; structuredContent: { status: string; choose: { arg: string; options: { value: string }[] }[] } } };
      expect(r.result.isError).toBe(false);
      expect(r.result.structuredContent.status).toBe('choose');
      expect(r.result.structuredContent.choose[0]).toMatchObject({ arg: 'request_id', options: [{ value: 'R-2' }, { value: 'R-1' }] });
    });

    it('reports a closed form without reading anything', async () => {
      const r = await servers.handleRpc(token, call({}), true, async () => ({ action: 'cancel' })) as { result: { structuredContent: { status: string; changed: boolean } } };
      expect(r.result.structuredContent).toMatchObject({ status: 'cancelled', changed: false });
    });
  });
});

describe('demo server tool calls with a form', () => {
  const token = 'T'.repeat(43);
  let handleRpc: typeof import('./servers').handleRpc;
  let readDemoServer: typeof import('./servers').readDemoServer;

  beforeAll(async () => {
    process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-ask-'));
    delete process.env.STUDIO_STORAGE_ACCOUNT;
    const servers = await import('./servers');
    handleRpc = servers.handleRpc;
    readDemoServer = servers.readDemoServer;
    const data = { papers: [{ paper_id: 'P-1', title: 'Capital plan', committee: '', meeting_date: '' }] };
    const server: DemoServer = {
      token, partition: 'p', workshopId: 'w', name: 'Board portal (demo)', system: 'Diligent', description: 'Demo',
      createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      tools: [submit], seed: data, data: JSON.parse(JSON.stringify(data)), calls: 0,
    };
    await servers.saveDemoServer(server);
  });

  const call = (args: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'submit_paper', arguments: args, ...extra } });
  const committee = async () => (await readDemoServer(token))!.data.papers[0].committee;

  it('runs straight through for clients without elicitation', async () => {
    const r = await handleRpc(token, call({ paper_id: 'P-1', committee: 'Board' })) as { result: { isError: boolean } };
    expect(r.result.isError).toBe(false);
    expect(await committee()).toBe('Board');
  });

  it('asks through the elicit callback and uses the answer', async () => {
    const seen: string[] = [];
    const r = await handleRpc(token, call({ paper_id: 'P-1', committee: 'Board' }), true, async (p) => { seen.push(p.message); return { action: 'accept', content: { committee: 'Audit Committee' } }; }) as { result: { isError: boolean } };
    expect(seen).toEqual(['Submit P-1 to the Board?']);
    expect(r.result.isError).toBe(false);
    expect(await committee()).toBe('Audit Committee');
  });

  it('changes nothing when the user declines', async () => {
    const r = await handleRpc(token, call({ paper_id: 'P-1', committee: 'Board' }), true, async () => ({ action: 'decline' })) as { result: { structuredContent: { status: string; changed: boolean } } };
    expect(r.result.structuredContent).toMatchObject({ status: 'declined', changed: false });
    expect(await committee()).toBe('Audit Committee');
  });

  it('uses input_required and the retried answer on MCP 2026-07-28 clients', async () => {
    const meta = { _meta: { 'io.modelcontextprotocol/clientCapabilities': { elicitation: { form: {} } } } };
    const first = await handleRpc(token, call({ paper_id: 'P-1', committee: 'Board' }, meta)) as { result: { resultType: string; inputRequests: Record<string, { method: string; params: { mode: string; message: string } }> } };
    expect(first.result.resultType).toBe('input_required');
    expect(first.result.inputRequests[ASK_KEY].method).toBe('elicitation/create');
    expect(first.result.inputRequests[ASK_KEY].params.mode).toBe('form');
    expect(first.result.inputRequests[ASK_KEY].params.message).toBe('Submit P-1 to the Board?');
    const retry = await handleRpc(token, call({ paper_id: 'P-1', committee: 'Board' }, { ...meta, inputResponses: { [ASK_KEY]: { action: 'accept', content: { committee: 'Board' } } } })) as { result: { resultType: string; isError: boolean } };
    expect(retry.result).toMatchObject({ resultType: 'complete', isError: false });
    expect(await committee()).toBe('Board');
  });

  it('shortens long lists so MCP App views still receive the result inline (under 64 KiB, both copies, UTF-8)', async () => {
    const { fitForView, viewResultBytes } = await import('./servers');
    const big = { total: 500, items: Array.from({ length: 500 }, (_, i) => ({ id: i, text: 'x'.repeat(200) })) };
    const out = fitForView(big);
    expect(viewResultBytes(out)).toBeLessThanOrEqual(64 * 1024);
    expect(out.total).toBe(500);
    expect(typeof out.truncated).toBe('string');
    expect(fitForView({ a: 1 })).toEqual({ a: 1 });
    const japanese = { items: Array.from({ length: 400 }, (_, i) => ({ id: `R-${i}`, note: '請求書の照合と承認を自動化します'.repeat(3) })) };
    expect(viewResultBytes(fitForView(japanese))).toBeLessThanOrEqual(64 * 1024);
  });
});

describe('the sample’s forms', () => {
  const dir = path.resolve(import.meta.dirname, '../../../../../fixtures/adventure-works');
  const servers = ['recovery.json', 'seasonal.json'].flatMap((file) =>
    (JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as { servers: { name: string; tools: DemoTool[]; data: DemoServer['data'] }[] }).servers);

  it('are valid against the sample data, and the main run starts with a pick list', () => {
    const forms = servers.flatMap((s) => s.tools.filter((t) => t.ask).map((t) => ({ s, t })));
    for (const { s, t } of forms) expect(askProblems(t, s.data), `${s.name} ${t.name}`).toEqual([]);
    const setup = forms.filter(({ t }) => t.readOnly);
    expect(setup.map(({ t }) => t.name)).toEqual(expect.arrayContaining(['open_morning_exception_report', 'get_order']));
    for (const { s, t } of setup) {
      for (const f of t.ask!.fields.filter((x) => x.choices)) expect(choiceOptions(f.choices!, s.data).length, `${t.name}.${f.arg}`).toBeGreaterThan(1);
    }
  });
});
