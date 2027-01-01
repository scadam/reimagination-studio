import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createCustomer, createProcess, createWorkshop, getWorkshop, moveProcess, NotFound, readTree, reorder, updateTree } from './data';
import { duplicateWorkshop } from './duplicate';
import { BadRequest } from './http';
import { partitionOf, type User } from './identity/session';
import { categoryOf } from './insights/events';
import { inOrder, workshopsOf } from './order';

// Real storage in a folder of its own inside the git-ignored local data folder, removed afterwards; the store is created on first use.
const base = path.join(import.meta.dirname, '..', '..', '.data');
mkdirSync(base, { recursive: true });
const dir = mkdtempSync(path.join(base, 'test-reorder-'));
process.env.STUDIO_DATA_DIR = dir;
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);
const CHANGED = 'This list has changed since you opened it. Try again.';

describe('putting the home page lists in the person’s own order', () => {
  it('moves only the items named, into the places they already held', () => {
    const list = ['a', 'x', 'b', 'y', 'c'].map((id) => ({ id }));
    expect(ids(inOrder(list, ['c', 'a', 'b']))).toEqual(['c', 'x', 'a', 'y', 'b']);
    expect(ids(inOrder(list, ['b', 'gone', 'a', 'b']))).toEqual(['b', 'x', 'a', 'y', 'c']);
    expect(ids(list)).toEqual(['a', 'x', 'b', 'y', 'c']);
  });

  it('puts the organisations in the order given', async () => {
    const ann = person('tenant:ann');
    const a = await createCustomer(ann, 'Contoso'), b = await createCustomer(ann, 'Fabrikam'), c = await createCustomer(ann, 'Northwind');
    await reorder(ann, 'customer', undefined, [c.id, a.id, b.id]);
    expect(ids((await readTree(ann)).customers)).toEqual([c.id, a.id, b.id]);
  });

  it('puts one organisation’s processes in order and leaves every other organisation’s where they were', async () => {
    const bo = person('tenant:bo');
    const x = await createCustomer(bo, 'Contoso'), y = await createCustomer(bo, 'Fabrikam');
    const x1 = await createProcess(bo, x.id, 'Claims handling');
    const y1 = await createProcess(bo, y.id, 'Billing');
    const x2 = await createProcess(bo, x.id, 'Procurement');
    const y2 = await createProcess(bo, y.id, 'Payroll');
    const x3 = await createProcess(bo, x.id, 'Account manager');
    await reorder(bo, 'process', x.id, [x3.id, x1.id, x2.id]);
    const tree = await readTree(bo);
    expect(ids(tree.processes)).toEqual([x3.id, y1.id, x1.id, y2.id, x2.id]);
    expect(ids(tree.processes.filter((p) => p.customerId === y.id))).toEqual([y1.id, y2.id]);
    expect(ids(tree.customers)).toEqual([x.id, y.id]);
  });

  it('puts a process’s workshops in order and shows them in it from then on, rather than the latest change first', async () => {
    const cy = person('tenant:cy');
    const c = await createCustomer(cy, 'Contoso');
    const p = await createProcess(cy, c.id, 'Claims handling'), q = await createProcess(cy, c.id, 'Billing');
    const w1 = await createWorkshop(cy, p.id, 'First');
    const v1 = await createWorkshop(cy, q.id, 'Billing workshop');
    const w2 = await createWorkshop(cy, p.id, 'Second');
    const w3 = await createWorkshop(cy, p.id, 'Third');
    const when: Record<string, string> = { [w1.id]: '2026-11-03T09:00:00.000Z', [w2.id]: '2026-11-05T09:00:00.000Z', [w3.id]: '2026-11-04T09:00:00.000Z' };
    await updateTree(cy, (t) => { for (const w of t.workshops) w.updatedAt = when[w.id] ?? w.updatedAt; });
    let tree = await readTree(cy);
    expect(ids(workshopsOf(tree, p.id))).toEqual([w2.id, w3.id, w1.id]);
    expect(tree.processes.find((x) => x.id === p.id)?.workshopsOrdered).toBeUndefined();

    await reorder(cy, 'workshop', p.id, [w1.id, w3.id, w2.id]);
    tree = await readTree(cy);
    expect(tree.processes.find((x) => x.id === p.id)?.workshopsOrdered).toBe(true);
    expect(tree.processes.find((x) => x.id === q.id)?.workshopsOrdered).toBeUndefined();
    expect(ids(tree.workshops)).toEqual([w1.id, v1.id, w3.id, w2.id]);
    expect(ids(workshopsOf(tree, p.id))).toEqual([w1.id, w3.id, w2.id]);

    // A later change to a workshop no longer moves it up.
    await updateTree(cy, (t) => { t.workshops.find((w) => w.id === w2.id)!.updatedAt = '2026-11-09T09:00:00.000Z'; });
    expect(ids(workshopsOf(await readTree(cy), p.id))).toEqual([w1.id, w3.id, w2.id]);
  });

  it('refuses an order that leaves an item out, adds one or repeats one, and changes nothing', async () => {
    const di = person('tenant:di');
    const c = await createCustomer(di, 'Contoso'), d = await createCustomer(di, 'Fabrikam');
    const p = await createProcess(di, c.id, 'Claims handling'), p2 = await createProcess(di, c.id, 'Billing');
    const elsewhere = await createProcess(di, d.id, 'Payroll');
    const w1 = await createWorkshop(di, p.id, 'First'), w2 = await createWorkshop(di, p.id, 'Second');
    const other = await createWorkshop(di, p2.id, 'Billing workshop');
    const before = await readTree(di);
    const refused: [string, () => Promise<void>][] = [
      ['an organisation left out', () => reorder(di, 'customer', undefined, [d.id])],
      ['an unknown organisation', () => reorder(di, 'customer', undefined, [d.id, c.id, 'c_unknown123'])],
      ['an organisation twice', () => reorder(di, 'customer', undefined, [d.id, d.id])],
      ['a process left out', () => reorder(di, 'process', c.id, [p2.id])],
      ['another organisation’s process', () => reorder(di, 'process', c.id, [p2.id, p.id, elsewhere.id])],
      ['another organisation’s process in place of one', () => reorder(di, 'process', c.id, [p2.id, elsewhere.id])],
      ['a workshop left out', () => reorder(di, 'workshop', p.id, [w2.id])],
      ['another process’s workshop', () => reorder(di, 'workshop', p.id, [w2.id, w1.id, other.id])],
      ['a workshop twice', () => reorder(di, 'workshop', p.id, [w2.id, w1.id, w1.id])],
    ];
    for (const [why, attempt] of refused) {
      const error = await attempt().then(() => null, (e: Error) => e);
      expect(error, why).toBeInstanceOf(BadRequest);
      expect(error?.message, why).toBe(CHANGED);
    }
    await expect(reorder(di, 'customer', undefined, 'not a list' as unknown as string[])).rejects.toThrow(BadRequest);
    await expect(reorder(di, 'team' as never, undefined, [])).rejects.toThrow(BadRequest);
    await expect(reorder(di, 'process', 'c_gone12345', [])).rejects.toThrow(NotFound);
    await expect(reorder(di, 'workshop', 'p_gone12345', [])).rejects.toThrow(NotFound);
    expect(await readTree(di)).toEqual(before);
  });

  it('puts a new workshop at the top of a process the person has put in order, and changes nothing for the others', async () => {
    const ed = person('tenant:ed');
    const c = await createCustomer(ed, 'Contoso');
    const p = await createProcess(ed, c.id, 'Claims handling'), q = await createProcess(ed, c.id, 'Billing');
    const v1 = await createWorkshop(ed, q.id, 'Billing workshop');
    const w1 = await createWorkshop(ed, p.id, 'First');
    const w2 = await createWorkshop(ed, p.id, 'Second');
    await reorder(ed, 'workshop', p.id, [w2.id, w1.id]);
    const w3 = await createWorkshop(ed, p.id, 'Third');
    const v2 = await createWorkshop(ed, q.id, 'Another billing workshop');
    const tree = await readTree(ed);
    expect(ids(workshopsOf(tree, p.id))).toEqual([w3.id, w2.id, w1.id]);
    // A process never put in order gets its new workshop at the end of the list, as before.
    expect(ids(tree.workshops)).toEqual([v1.id, w3.id, w2.id, w1.id, v2.id]);
  });

  it('puts a copy of a workshop at the top of a process the person has put in order', async () => {
    const fay = person('tenant:fay');
    const c = await createCustomer(fay, 'Contoso');
    const p = await createProcess(fay, c.id, 'Claims handling');
    const w1 = await createWorkshop(fay, p.id, 'First');
    const w2 = await createWorkshop(fay, p.id, 'Second');
    await reorder(fay, 'workshop', p.id, [w1.id, w2.id]);
    const copy = await duplicateWorkshop(fay, w2.id, 'Second (copy)');
    // Queued after the copy's own last save to the tree.
    await updateTree(fay, () => undefined);
    expect(ids(workshopsOf(await readTree(fay), p.id))).toEqual([copy.id, w1.id, w2.id]);
  });

  it('counts a new order among the setup actions in the usage view', () => {
    expect(categoryOf('tree.reorder')).toBe('Setup');
  });
});

describe('moving a team, process or function to another organisation', () => {
  it('takes every workshop with it, and each workshop names its new organisation', async () => {
    const gil = person('tenant:gil');
    const from = await createCustomer(gil, 'Contosso'), to = await createCustomer(gil, 'Contoso');
    const p = await createProcess(gil, from.id, 'Claims handling');
    const w1 = await createWorkshop(gil, p.id, 'First'), w2 = await createWorkshop(gil, p.id, 'Second');
    const moved = await moveProcess(gil, p.id, to.id);
    expect(moved).toMatchObject({ customerId: to.id, customer: 'Contoso', processId: p.id, moved: true });
    expect((await readTree(gil)).processes.find((x) => x.id === p.id)?.customerId).toBe(to.id);
    for (const w of [w1, w2]) expect(await getWorkshop(gil, w.id)).toMatchObject({ customerId: to.id, context: { customer: 'Contoso', process: 'Claims handling' } });
  });

  it('never moves work into the sample organisation', async () => {
    const hal = person('tenant:hal');
    const real = await createCustomer(hal, 'Contoso');
    const p = await createProcess(hal, real.id, 'Billing');
    const sample = await createCustomer(hal, 'Adventure Works');
    await updateTree(hal, (t) => { t.customers.find((c) => c.id === sample.id)!.sample = true; });
    await expect(moveProcess(hal, p.id, sample.id)).rejects.toThrow('Work cannot be moved into the sample organisation.');
    await expect(moveProcess(hal, 'p_none', real.id)).rejects.toBeInstanceOf(NotFound);
  });
});
