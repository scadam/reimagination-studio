import { describe, expect, it } from 'vitest';
import { renderApp, type AppView } from './apps';
import { chromiumPath } from '../production/binaries';
import type { Dataset, DemoServer, DemoTool } from './types';
import { proveView, withProofBrowser } from './view-proof';

/**
 * The browser proof of a designed view, in headless Chromium: a view that answers at a glance, fits the chat and behaves passes with
 * its screenshots; one that is too tall, speaks to the conversation on its own, shows "undefined" and breaks on an empty result does
 * not. Runs where a Chromium is found (STUDIO_CHROMIUM_PATH, or the one playwright-core installed).
 */
const stores = ['Bristol Harbour', 'Bath Greenway', 'Cardiff Bay', 'Exeter Quay', 'Swindon Junction'];
const data = (): Dataset => ({
  orders: Array.from({ length: 10 }, (_, i) => ({ order_id: `AW-${11490 + i}`, store: stores[i % 5], status: i % 2 ? 'Recovered' : 'At risk', value: 499 + i * 100, promise_at: `2026-10-0${2 + (i % 3)}T1${i % 6}:00` })),
  notes: [],
});
const list: DemoTool = { name: 'search_orders', description: '', readOnly: true, example: {}, inputSchema: { type: 'object', properties: {} }, op: { kind: 'search', collection: 'orders' } };
const note: DemoTool = { name: 'add_note', description: '', readOnly: false, example: { order_id: 'AW-11490' }, inputSchema: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] }, op: { kind: 'create', collection: 'notes', key: 'note_id', prefix: 'N-', fields: [{ arg: 'order_id', field: 'order_id' }] } };
const tools = [list, note];
const server = { name: 'Orbit (demo)', system: 'Orbit OMS', tools, brand: { name: 'Adventure Works', primary: '#1F4E79', accent: '#F2A900', logoText: 'AW', currency: 'GBP' }, locale: 'en-GB' } as unknown as DemoServer;
const view = (purpose: AppView['purpose']): AppView => ({ id: 'orders', title: 'Orders at risk', purpose, tools: ['search_orders'], blocks: [{ kind: 'table', path: 'items', columns: [{ field: 'order_id', label: 'Order' }] }] });

const GOOD = `const { html, ui, fmt } = app;
app.render((data) => {
  const items = data.items || [];
  if (!items.length) return html\`<div class="answer">No orders to recover</div>\${ui.empty('Nothing is at risk.')}\`;
  const risk = items.filter((o) => o.status === 'At risk');
  return html\`<div class="answer">\${risk.length} of \${items.length} orders at risk</div>
    <div class="kpis">\${ui.kpi({ label: 'At risk', value: risk.length, tone: 'bad' })}\${ui.kpi({ label: 'Value at risk', value: fmt.money(app.sum(risk, 'value')) })}</div>
    \${ui.table(risk, [{ label: 'Order', value: 'order_id' }, { label: 'Store', value: 'store' }, { label: 'Value', value: 'value', num: true, format: (v) => fmt.money(v) }], { limit: 3 })}
    <div class="actions"><button class="btn primary" data-main data-act="note">Note the first</button></div>\`;
});
app.on('click', '[data-act=note]', async () => {
  const first = (app.data.items || []).find((o) => o.status === 'At risk');
  if (!first) return;
  const r = await app.call('add_note', { order_id: first.order_id }, { confirm: 'Write a note on ' + first.order_id + '?' });
  if (r) app.say('Noted ' + first.order_id);
});`;

const BAD = `app.say('Hello from the view');
app.render((data) => app.html\`<div class="answer">\${data.items[0].missing} orders</div>\${data.items.concat(data.items).map((o) => app.html\`<div class="card">\${o.order_id} · \${o.store}</div>\`)}\`);`;

describe.runIf(Boolean(chromiumPath()))('the browser proof of a designed view', () => {
  it('passes a view that answers at a glance, fits the chat and behaves, with its screenshots, and fails one that does not', { timeout: 180_000 }, async () => {
    await withProofBrowser(async (browser) => {
      const good = await proveView(browser, { html: renderApp(server, view('present'), { js: GOOD }), opener: list, args: {}, tools, data: data(), purpose: 'present', expects: ['5 of 10 orders at risk'] });
      expect(good.problems).toEqual([]);
      expect(good.heights['640']).toBeLessThanOrEqual(440);
      expect(good.shots.map((s) => s.name)).toEqual(['inline-light', 'inline-dark', 'full-light', 'full-dark']);
      expect(good.shots[0]!.png.subarray(1, 4).toString()).toBe('PNG');

      const bad = (await proveView(browser, { html: renderApp(server, view('review'), { js: BAD }), opener: list, args: {}, tools, data: data(), purpose: 'review', expects: ['£1,234'] })).problems.join('\n');
      expect(bad).toMatch(/without a click/);
      expect(bad).toMatch(/shows "undefined"/);
      expect(bad).toMatch(/At 640 px wide the view is \d+ px tall/);
      expect(bad).toMatch(/"£1,234" is not visible/);
      expect(bad).toMatch(/Mark the button that commits the approved items with data-main/);
      expect(bad).toMatch(/With an empty result the view fails/);
    });
  });
});
