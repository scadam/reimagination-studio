import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readUsage, readUsageCounted } from '../analytics';
import { createCustomer, createProcess, createWorkshop, updateWorkshop } from '../data';
import { partitionOf, type User } from '../identity/session';
import { seedSample } from '../sample';
import { putJson, store } from '../store';
import { candidatesOf } from './classify';
import { caseFacts, factsOf, readPortfolio } from './portfolio';
import { decide, emptyRegistry, readRegistry, recordChecks, noteAsked } from './registry';
import type { Case } from '../model';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-insights-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.test';
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
const ann = person('ann'), bo = person('bo');

describe('the store', () => {
  it('lists the folders directly under a prefix', async () => {
    await store().putBytes('analytics/2026-10-01/a.jsonl', Buffer.from('{}\n'));
    await store().putBytes('analytics/2026-10-02/b.jsonl', Buffer.from('{}\n'));
    await store().putBytes('analytics/registry.json', Buffer.from('{}'));
    expect((await store().children('analytics/')).sort()).toEqual(['2026-10-01', '2026-10-02']);
    expect(await store().children('nothing/here/')).toEqual([]);
  });
});

describe('reading the usage log', () => {
  it('reads the days asked for, today and past days, oldest first', async () => {
    const now = Date.parse('2026-10-24T12:00:00.000Z');
    const line = (t: string, a: string) => `${JSON.stringify({ t, u: 'p', e: 'a@b.c', n: 'A', a })}\n`;
    await store().putBytes('analytics/2026-10-24/x.jsonl', Buffer.from(line('2026-10-24T09:00:00.000Z', 'visit')));
    await store().putBytes('analytics/2026-10-22/y.jsonl', Buffer.from(line('2026-10-22T09:00:00.000Z', 'run.analyse') + 'not json\n'));
    await store().putBytes('analytics/2026-10-22/z.jsonl', Buffer.from(line('2026-10-22T07:00:00.000Z', 'customer.create')));
    await store().putBytes('analytics/2026-09-01/old.jsonl', Buffer.from(line('2026-09-01T09:00:00.000Z', 'visit')));
    expect((await readUsage(3, now)).map((e) => e.a)).toEqual(['customer.create', 'run.analyse', 'visit']);
    expect((await readUsage(1, now)).map((e) => e.a)).toEqual(['visit']);
    expect(await readUsage(60, now)).toHaveLength(4);
    expect((await readUsage(60, now)).every((e) => e.a)).toBe(true);
  });

  it('does not remember a day it could not read as an empty one, and says that reads failed', async () => {
    const now = Date.parse('2026-10-24T12:00:00.000Z');
    await store().putBytes('analytics/2026-10-20/a.jsonl', Buffer.from(`${JSON.stringify({ t: '2026-10-20T09:00:00.000Z', u: 'p', e: 'a@b.c', n: 'A', a: 'visit' })}\n`));
    const original = store().getBytes.bind(store());
    const down = vi.spyOn(store(), 'getBytes').mockImplementation(async (key: string) => { if (key.startsWith('analytics/2026-10-20/')) throw new Error('storage is down'); return original(key); });
    let during;
    try { during = await readUsageCounted(6, now); } finally { down.mockRestore(); }
    expect(during.failed).toBe(1);
    expect(during.events.some((e) => e.t.startsWith('2026-10-20'))).toBe(false);

    const after = await readUsageCounted(6, now);
    expect(after.failed).toBe(0);
    expect(after.events.filter((e) => e.t.startsWith('2026-10-20'))).toHaveLength(1);
  });
});

describe('the portfolio', () => {
  it('reads every workshop of every person, boiled down, and flags the sample', async () => {
    await seedSample(ann);
    const c = await createCustomer(ann, 'Larkfield Group');
    const p = await createProcess(ann, c.id, 'Board papers');
    const w = await createWorkshop(ann, p.id, 'Argus board papers', { notes: 'x'.repeat(60) });
    await updateWorkshop(ann, w.id, (x) => {
      x.skills = [{ id: 'k1', name: 'draft-paper', title: 'Draft a paper', target: 'cowork', version: 2, updatedAt: new Date().toISOString(), check: { errors: 0, warnings: 1, chars: 10, files: 2 } }];
      x.suggestions = [{ id: 's1', name: 'draft-paper', title: 'Draft', job: 'j', routing: 'cowork', triggers: [], inputs: [], outputs: [], steps: [{ text: 'a', uses: 'workiq' }, { text: 'b', uses: 'mcp' }], builtins: [], tools: [], origin: 'person' }];
    });
    const bc = await createCustomer(bo, 'Contoso');
    const bp = await createProcess(bo, bc.id, 'Claims');
    await createWorkshop(bo, bp.id, 'Claims');

    const first = await readPortfolio();
    expect(first.partitions).toBe(2);
    const sample = first.facts.filter((f) => f.sample);
    expect(sample).toHaveLength(3);
    expect(sample.every((f) => f.owner === ann.partition && f.customer === 'Adventure Works')).toBe(true);
    const recovery = sample.find((f) => f.process.toLowerCase().includes('click'))!;
    expect(recovery).toMatchObject({ currency: 'GBP', complexity: expect.any(String) });
    expect(recovery.benefit).toBeGreaterThan(100_000);
    expect(recovery.skills.length).toBeGreaterThan(0);
    expect(recovery.servers.length).toBeGreaterThan(0);
    // A workshop connected to a live system shows it as connected, with the tools it listed.
    const invoices = sample.find((f) => f.servers.some((s) => s.kind === 'connected'))!;
    expect(invoices.servers).toEqual([expect.objectContaining({ system: 'Coupa', kind: 'connected', tools: expect.any(Number) })]);
    expect(invoices.servers[0].tools).toBeGreaterThan(10);

    const mine = first.facts.find((f) => f.id === w.id)!;
    expect(mine).toMatchObject({ customer: 'Larkfield Group', process: 'Board papers', name: 'Argus board papers', sample: false, notes: true, refined: true, files: 0 });
    expect(mine.skills).toEqual([expect.objectContaining({ name: 'draft-paper', errors: 0, target: 'cowork' })]);
    expect(mine.planned).toEqual({ total: 1, workiq: 1, mcp: 1 });
    expect(mine.benefit).toBeUndefined();

    // A second look reads only what changed.
    expect((await readPortfolio()).read).toBe(0);
    await updateWorkshop(bo, (await readPortfolio()).facts.find((f) => f.owner === bo.partition)!.id, (x) => { x.notes = 'changed'; });
    await new Promise((r) => setTimeout(r, 50));
    expect((await readPortfolio()).read).toBe(1);
  });

  it('keeps what it knew when a workspace or a workshop cannot be read just now, and counts the failure', async () => {
    const warm = await readPortfolio();
    expect(warm.failed).toBe(0);
    const original = store().getBytes.bind(store());

    // A workspace that cannot be read: its workshops are kept as they were last read, not dropped.
    const down = vi.spyOn(store(), 'getBytes').mockImplementation(async () => { throw new Error('storage is down'); });
    try {
      const during = await readPortfolio();
      expect(during.failed).toBe(warm.partitions);
      expect(during.facts.map((f) => f.id).sort()).toEqual(warm.facts.map((f) => f.id).sort());
    } finally { down.mockRestore(); }

    // A workshop that changed and cannot be read: the earlier reading stands, and one failure is counted.
    const target = warm.facts.find((f) => !f.sample)!;
    const owner = target.owner === ann.partition ? ann : bo;
    await updateWorkshop(owner, target.id, (x) => { x.notes = 'changed again, and longer than forty characters so that it counts as notes'; });
    await new Promise((r) => setTimeout(r, 50));
    const flaky = vi.spyOn(store(), 'getBytes').mockImplementation(async (key: string) => { if (key.endsWith(`/${target.id}/workshop.json`)) throw new Error('storage is down'); return original(key); });
    try {
      const during = await readPortfolio();
      expect(during.failed).toBe(1);
      expect(during.facts).toHaveLength(warm.facts.length);
      expect(during.facts.find((f) => f.id === target.id)).toEqual(warm.facts.find((f) => f.id === target.id));
    } finally { flaky.mockRestore(); }

    const after = await readPortfolio();
    expect(after.failed).toBe(0);
    expect(after.read).toBe(1);
  });

  it('survives a case it cannot read and an older workshop without the newer fields', () => {
    expect(caseFacts(undefined)).toBeNull();
    expect(caseFacts('nonsense')).toBeNull();
    const f = factsOf('p', { id: 'w_old', customerId: 'c', processId: 'p', name: 'Old', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z', context: { customer: 'Old Co', process: 'Old process' } } as never, undefined, undefined);
    expect(f).toMatchObject({ customer: 'Old Co', process: 'Old process', files: 0, skills: [], servers: [], sample: false });
  });

  it('works out the money, the cost and the grounding of a case', () => {
    const fig = (value: number | null, basis: 'evidence' | 'assumption' | 'input' = 'assumption') => ({ value, basis });
    const c = {
      version: 2, currency: 'EUR', riskAdjustment: fig(15), rampMonths: fig(3), team: { role: 'r', owner: 'o', industry: 'Retail banking', constraint: 'capacity', note: '' },
      work: { item: 'i', items: 'is', perMonth: fig(1000, 'evidence'), hoursToday: fig(1), hoursWithAgent: fig(0.5), people: fig(10) },
      outcomes: [{ id: 'o1', name: 'Fewer late papers', measure: 'm', unit: '%', better: 'down', baseline: fig(20, 'evidence'), target: fig(10), kind: 'value', scale: { ...fig(1000), label: 'a year' }, worth: { ...fig(500, 'input'), label: 'per paper' }, link: '', goal: 'revenue', headline: true }],
      cost: {
        pricePerCredit: fig(0.01), run: { low: fig(100), high: fig(200) }, buildRun: { low: fig(300), high: fig(500) }, runsPerItem: fig(1), builders: { people: fig(1), runs: fig(10) },
        earlyAdopters: { people: fig(2), runs: fig(10) }, drivers: { model: '', context: '', reasoning: '', tools: '', iterations: '' },
      },
      notes: [],
    } as unknown as Case;
    const k = caseFacts(c)!;
    expect(k).toMatchObject({ currency: 'EUR', industry: 'Retail banking', hero: 'Fewer late papers', constraint: 'capacity', inputs: 1 });
    // 10 points of 1,000 items at 500 each, less 15%.
    expect(k.benefit).toBeCloseTo(0.1 * 1000 * 500 * 0.85);
    expect(k.cost).toBeGreaterThan(0);
    expect(k.goals).toEqual({ revenue: true, cost: false, risk: false });
    expect(k.grounded).toBeGreaterThan(0);
    expect(k.grounded).toBeLessThan(1);
  });
});

describe('what the owners have decided', () => {
  it('keeps decisions and checks, and takes a decision back', async () => {
    expect(await readRegistry(true)).toMatchObject({ decisions: {}, verdicts: {}, themes: {}, asked: {} });
    await decide('acme dental', 'real', 'owner@contoso.com');
    await recordChecks([{ key: 'larkfield', verdict: { kind: 'real', confidence: 'high', reason: 'Listed bank', name: 'Larkfield Group', sector: 'Financial services', at: '2026-10-24T10:00:00.000Z', model: 'm' } }], [{ key: 'larkfield|board papers', theme: 'Executive, board & governance' }], '2026-10-24T10:00:00.000Z');
    await noteAsked(['kestrel'], '2026-10-24T10:05:00.000Z');
    const r = await readRegistry(true);
    expect(r.decisions['acme dental']).toMatchObject({ kind: 'real', by: 'owner@contoso.com' });
    expect(r.verdicts.larkfield.name).toBe('Larkfield Group');
    expect(r.themes['larkfield|board papers'].theme).toBe('Executive, board & governance');
    expect(r.asked).toMatchObject({ larkfield: '2026-10-24T10:00:00.000Z', kestrel: '2026-10-24T10:05:00.000Z' });
    expect(r.lastRunAt).toBe('2026-10-24T10:05:00.000Z');
    await decide('acme dental', null, 'owner@contoso.com');
    expect((await readRegistry(true)).decisions).toEqual({});
  });
});

describe('the organisations a model is asked about', () => {
  const f = (id: string, customer: string, over: Record<string, unknown> = {}) => ({ ...factsOf('p', { id, customerId: `c_${id}`, processId: 'p', name: id, createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-20T00:00:00.000Z', context: { customer, process: 'Board papers' } } as never, undefined, undefined), ...over });
  const now = Date.parse('2026-10-24T12:00:00.000Z');

  it('leaves out the sample, the decided, the obvious and the already checked', () => {
    const registry = { ...emptyRegistry(), decisions: { decided: { kind: 'real' as const, at: '', by: '' } }, verdicts: { checked: { kind: 'real' as const, confidence: 'high' as const, reason: '', at: '', model: '' } } };
    const list = candidatesOf([
      f('1', 'Brightwave Logistics'), f('2', 'Adventure Works', { sample: true }), f('3', 'Contoso'), f('4', 'Decided'), f('5', 'Checked'), f('6', 'Kestrel Foods', { industry: 'Food manufacturing', updatedAt: '2026-10-23T00:00:00.000Z' }),
      f('7', 'Kestrel Foods', { process: 'Quality checks' }),
    ], registry, { now });
    expect(list.map((c) => c.name)).toEqual(['Kestrel Foods', 'Brightwave Logistics']);
    expect(list[0]).toMatchObject({ key: 'kestrel foods', industry: 'Food manufacturing', workshops: 2 });
    expect(list[0].processes.map((p) => p.name).sort()).toEqual(['Board papers', 'Quality checks']);
    expect(list[0].processes[0].id).toMatch(/^c1p\d$/);
  });

  it('does not ask again at once about an organisation it could not settle, unless told to', () => {
    const asked = { ...emptyRegistry(), asked: { brightwave: new Date(now - 3_600_000).toISOString() } };
    expect(candidatesOf([f('1', 'Brightwave')], asked, { now })).toEqual([]);
    expect(candidatesOf([f('1', 'Brightwave')], { ...asked, asked: { brightwave: new Date(now - 13 * 3_600_000).toISOString() } }, { now })).toHaveLength(1);
    const unsure = { ...emptyRegistry(), verdicts: { brightwave: { kind: 'unsure' as const, confidence: 'low' as const, reason: '', at: '', model: '' } } };
    expect(candidatesOf([f('1', 'Brightwave')], unsure, { now })).toEqual([]);
    expect(candidatesOf([f('1', 'Brightwave')], unsure, { now, again: true })).toHaveLength(1);
  });

  it('gives a batch at a time, the most recent first', () => {
    const many = Array.from({ length: 40 }, (_, i) => f(String(i), `Organisation ${String.fromCharCode(97 + (i % 26))}${i} Holdings Ltd`, { updatedAt: new Date(now - i * 3_600_000).toISOString() }));
    const batch = candidatesOf(many, emptyRegistry(), { now });
    expect(batch).toHaveLength(12);
    expect(batch[0].name).toContain('a0');
  });
});

describe('keys', () => {
  it('only ever reads inside the studio store', async () => {
    await putJson(`u/${ann.partition}/profile-note.json`, { ok: true });
    expect((await store().children('u/')).sort()).toEqual([ann.partition, bo.partition].sort());
  });
});
