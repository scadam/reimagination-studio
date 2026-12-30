import { afterEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../identity/session';
import type { Workshop } from '../model';
import { chromiumPath } from '../production/binaries';
import type { AppView } from './apps';
import type { Dataset, DemoServer, DemoTool } from './types';

/**
 * The loop that has a model write a view's app, with the model scripted: what fails the checks goes back to it a bounded number of
 * times, a view that never passes falls back to its blocks and says why (or keeps the app it had while that still passes), and a
 * view that passes is saved with the tools it calls. Runs where a Chromium is found.
 */
vi.mock('../copilot/run', async (actual) => ({ ...(await actual<typeof import('../copilot/run')>()), runAgent: vi.fn() }));
vi.mock('../copilot/reviewer', async (actual) => ({ ...(await actual<typeof import('../copilot/reviewer')>()), chooseReviewer: vi.fn(async () => undefined) }));
const { runAgent } = await import('../copilot/run');
const { APP_ATTEMPTS, designViewApps, plantedNote } = await import('./view-author');

const user = { partition: 'p', ownerKey: 'k', name: 'Test', email: '' } as User;
const seed: Dataset = { orders: Array.from({ length: 6 }, (_, i) => ({ order_id: `AW-${i + 1}`, store: i % 2 ? 'Bath' : 'Bristol', status: i % 3 ? 'Recovered' : 'At risk' })) };
const list: DemoTool = { name: 'search_orders', description: 'Orders.', readOnly: true, example: {}, inputSchema: { type: 'object', properties: {} }, op: { kind: 'search', collection: 'orders' } };
const server = { token: 't', name: 'Orbit (demo)', system: 'Orbit OMS', tools: [list], seed, data: seed, locale: 'en-GB', brand: { name: 'Adventure Works', primary: '#1F4E79', accent: '#F2A900', logoText: 'AW' } } as unknown as DemoServer;
const view: AppView = { id: 'orders', title: 'Orders at risk', purpose: 'present', tools: ['search_orders'], blocks: [{ kind: 'table', path: 'items', columns: [{ field: 'order_id', label: 'Order' }] }] };
const workshop = { context: { customer: 'Adventure Works', process: 'Order recovery' }, suggestions: [] } as unknown as Pick<Workshop, 'context' | 'demoKit' | 'case' | 'suggestions'>;

const GOOD = "app.render((data) => { const items = data.items || []; const risk = items.filter((o) => o.status === 'At risk'); return app.html`<div class=\"answer\">${risk.length} of ${items.length} orders at risk</div>${app.ui.table(risk, [{ label: 'Order', value: 'order_id' }, { label: 'Store', value: 'store' }], { limit: 3 })}`; });";
const NETWORK = `fetch('/orders'); ${GOOD}`;

/** A scripted model: it saves each script in turn until one is saved, and keeps the replies. */
function script(...saves: string[]) {
  const replies: string[] = [];
  vi.mocked(runAgent).mockImplementation(async (run) => {
    const save = run.tools![0]!;
    for (const js of saves) {
      const reply = String(await save.handler!({ js, expects: [] }, { sessionId: 's', toolCallId: 'c', toolName: save.name, arguments: {} }));
      replies.push(reply);
      if (reply.startsWith('Saved') || reply.startsWith('Stop')) break;
    }
    return { text: '', turns: 1, model: run.model, searches: [], searchUnavailable: false, learned: [] };
  });
  return replies;
}
const design = (views: AppView[]) => designViewApps({ user, model: 'author-model', server, views, workshop, say: () => undefined });

afterEach(() => vi.mocked(runAgent).mockReset());

describe('the planted issue in a view\'s brief', () => {
  const kit = { flaw: { document: 'handover.eml', what: 'SIM-AW-20103 is handed over at £20, but CQ-20103 quotes £40.', step: 1, catch: 'SIM-AW-20103 costs £48.' } } as Workshop['demoKit'];
  it('points at the record when the view\'s data has it, without letting the story\'s figures pass as the system\'s', () => {
    const note = plantedNote(kit, { items: [{ order_id: 'SIM-AW-20103', total_cost: 20 }] });
    expect(note).toMatch(/about SIM-AW-20103, which is in this view's data/);
    expect(note).toMatch(/never as if the system held it/);
  });
  it('keeps it out of a view whose data does not have it', () => {
    expect(plantedNote(kit, { items: [{ order_id: 'AW-11496' }] })).toMatch(/not in this view's data \(SIM-AW-20103, CQ-20103 are not in it\): do not mention it/);
    expect(plantedNote(undefined, {})).toBe('');
  });
});

describe.runIf(Boolean(chromiumPath()))('designing a view\'s app with a model', () => {
  it('gives the problems back a bounded number of times, then falls back to the blocks and says why', { timeout: 120_000 }, async () => {
    const replies = script(...Array.from({ length: APP_ATTEMPTS + 2 }, () => NETWORK));
    const [out] = await design([view]);
    expect(replies).toHaveLength(APP_ATTEMPTS + 1);
    expect(replies[0]).toMatch(/^Not saved \(attempt 1 of 5\)[\s\S]*no network/);
    expect(replies.at(-1)).toBe('Stop: no more attempts.');
    expect(out!.app).toBeUndefined();
    expect(out!.fallback).toMatch(/did not pass its checks: .*no network/);
    expect(out!.blocks).toEqual(view.blocks);
  });

  it('saves the first script that passes, with the tools it calls', { timeout: 120_000 }, async () => {
    const replies = script(NETWORK, GOOD);
    const [out] = await design([view]);
    expect(replies.map((r) => r.split('\n')[0])).toEqual([expect.stringMatching(/^Not saved/), 'Saved.']);
    expect(out!.app).toMatchObject({ js: GOOD, calls: [], model: 'author-model' });
    expect(out!.fallback).toBeUndefined();
  });

  it('keeps the app a view had while it still passes, when the new design does not', { timeout: 120_000 }, async () => {
    script(...Array.from({ length: APP_ATTEMPTS }, () => NETWORK));
    const [out] = await design([{ ...view, app: { js: GOOD, calls: [], at: '2026-12-01T00:00:00Z' } }]);
    expect(out!.app?.js).toBe(GOOD);
    expect(out!.fallback).toBeUndefined();
  });
});
