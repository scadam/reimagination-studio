import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tool } from '@github/copilot-sdk';
import { partitionOf, type User } from '../identity/session';
import { factsOf } from './portfolio';
import { checkCustomers } from './classify';
import { readRegistry } from './registry';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-classify-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

// The model is a stand-in: it calls the tool the studio gave it with the verdicts the test wants (or never calls it).
let verdicts: unknown = { customers: [] };
let silent = false;
let asked = 0;
let prompt = '';
vi.mock('../copilot/run', async (original) => ({
  ...(await original<typeof import('../copilot/run')>()),
  runAgent: async (run: { tools?: Tool[]; prompt: string }) => {
    asked++;
    prompt = run.prompt;
    if (!silent) await run.tools![0].handler!(verdicts, {} as never);
    return { text: '', turns: 1, model: 'm', searches: [], searchUnavailable: false };
  },
}));
vi.mock('../case/adjust', () => ({ caseModel: async () => 'test-model' }));

const user: User = { ownerKey: 'admin', partition: partitionOf('admin'), name: 'Admin', email: 'admin@contoso.com', local: false };
const f = (id: string, customer: string, process: string, updatedAt: string) => factsOf('p', {
  id, customerId: `c_${id}`, processId: 'p', name: id, createdAt: '2026-10-01T00:00:00.000Z', updatedAt, context: { customer, process },
} as never, undefined, undefined);

describe('asking a model about organisations', () => {
  beforeEach(() => { asked = 0; });

  it('records what it says, keeps a rename only when it is the same organisation, and does not ask again', async () => {
    const facts = [
      f('1', 'Larkfield', 'Board papers', '2026-10-24T10:00:00.000Z'),
      f('2', 'Northern Lights Brewery', 'Order promising', '2026-10-23T10:00:00.000Z'),
      f('3', 'Mystery Co', 'Reports', '2026-10-22T10:00:00.000Z'),
      f('4', 'Contoso', 'Claims', '2026-10-21T10:00:00.000Z'),
    ];
    verdicts = { customers: [
      { id: 'c1', kind: 'real', confidence: 'high', name: 'Larkfield Group', sector: 'Financial services', reason: ' Listed  UK bank ', processes: [{ id: 'c1p1', theme: 'Executive, board & governance' }] },
      { id: 'c2', kind: 'real', confidence: 'medium', name: 'No-Li Brewhouse', sector: 'Retail & consumer', reason: 'Found on the web', processes: [] },
      { id: 'c3', kind: 'unsure', confidence: 'low', reason: 'Not a name I know', processes: [] },
      { id: 'c99', kind: 'real', confidence: 'high', reason: 'Not one that was asked', processes: [] },
    ] };
    const result = await checkCustomers(user, facts);
    expect(result).toEqual({ checked: 3, real: 2, demo: 0, unsure: 1, remaining: 0 });
    expect(asked).toBe(1);
    expect(prompt).toContain('"Larkfield"');
    expect(prompt).not.toContain('Contoso');
    expect(prompt).toContain('c1p1: "Board papers"');

    const r = await readRegistry(true);
    expect(r.verdicts.larkfield).toMatchObject({ kind: 'real', confidence: 'high', name: 'Larkfield Group', sector: 'Financial services', reason: 'Listed UK bank', model: 'test-model' });
    expect(r.verdicts['northern lights brewery']).toMatchObject({ kind: 'real', confidence: 'medium' });
    expect(r.verdicts['northern lights brewery'].name).toBeUndefined();
    expect(r.verdicts.mystery).toMatchObject({ kind: 'unsure' });
    expect(r.themes['larkfield|board papers']?.theme).toBe('Executive, board & governance');
    expect(Object.keys(r.asked).sort()).toEqual(['larkfield', 'mystery', 'northern lights brewery']);

    // Settled organisations stand and the one it could not settle waits for a person.
    expect(await checkCustomers(user, facts)).toEqual({ checked: 0, real: 0, demo: 0, unsure: 0, remaining: 0 });
    expect(asked).toBe(1);
  });

  it('looks again at the unsure ones when asked to', async () => {
    const facts = [f('3', 'Mystery Co', 'Reports', '2026-10-22T10:00:00.000Z')];
    verdicts = { customers: [{ id: 'c1', kind: 'demo', confidence: 'medium', reason: 'Looks invented', processes: [] }] };
    // Asked a moment ago, so the owner's request has to wait for the hold to pass; the clock is the registry's own.
    const r = await readRegistry(true);
    expect(r.asked.mystery).toBeDefined();
    expect(await checkCustomers(user, facts, { again: true })).toEqual({ checked: 0, real: 0, demo: 0, unsure: 0, remaining: 0 });
  });

  it('refuses a second check while one is running', async () => {
    const facts = [f('7', 'Orbit Foods', 'Orders', '2026-10-20T10:00:00.000Z')];
    verdicts = { customers: [{ id: 'c1', kind: 'real', confidence: 'high', reason: 'A food company', processes: [] }] };
    const first = checkCustomers(user, facts);
    await expect(checkCustomers(user, facts)).rejects.toThrow(/already running/);
    await first;
  });

  it('reports a run that saved nothing, and does not hold the organisations back from the next try', async () => {
    const facts = [f('8', 'Tern Logistics', 'Dispatch', '2026-10-19T10:00:00.000Z')];
    const before = asked;
    for (const mode of ['an empty list', 'a model that never calls the tool', 'ids nobody asked about']) {
      silent = mode === 'a model that never calls the tool';
      verdicts = mode === 'ids nobody asked about' ? { customers: [{ id: 'c9', kind: 'real', confidence: 'high', reason: 'x', processes: [] }] } : { customers: [] };
      await expect(checkCustomers(user, facts), mode).rejects.toThrow(/did not give a verdict on any organisation/);
      expect((await readRegistry(true)).asked['tern logistics'], mode).toBeUndefined();
    }
    silent = false;
    expect(asked - before).toBe(3);

    verdicts = { customers: [{ id: 'c1', kind: 'real', confidence: 'high', reason: 'A freight firm', processes: [] }] };
    expect(await checkCustomers(user, facts)).toEqual({ checked: 1, real: 1, demo: 0, unsure: 0, remaining: 0 });
    expect(asked - before).toBe(4);
  });

  it('asks about twelve organisations at a time, the most recent first, and says how many are left', async () => {
    const facts = Array.from({ length: 15 }, (_, i) => f(`b${i}`, `Harbour Freight ${String(i + 1).padStart(2, '0')}`, 'Dispatch', `2026-10-${String(10 + i).padStart(2, '0')}T10:00:00.000Z`));
    verdicts = { customers: Array.from({ length: 12 }, (_, i) => ({ id: `c${i + 1}`, kind: 'real', confidence: 'high', reason: 'A freight firm', processes: [] })) };
    expect(await checkCustomers(user, facts)).toEqual({ checked: 12, real: 12, demo: 0, unsure: 0, remaining: 3 });
    expect(prompt).toContain('"Harbour Freight 15"');
    expect(prompt).toContain('"Harbour Freight 04"');
    expect(prompt).not.toContain('"Harbour Freight 03"');
  });
});
