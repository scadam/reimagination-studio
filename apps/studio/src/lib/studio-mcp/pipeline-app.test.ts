// @vitest-environment jsdom
import { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { describe, expect, it } from 'vitest';
import { tFor } from '../i18n/catalogs';
import { normaliseCase } from '../case';
import type { Workshop } from '../model';
import { pipelineProposal } from '../pipeline/proposal';
import { pipelineApp, pipelineMessages, pipelineState } from './pipeline-app';

/** The pipeline proposal against the official MCP Apps host bridge (@modelcontextprotocol/ext-apps), as Cowork runs it. */
type Message = { jsonrpc: '2.0'; id?: number | string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { code: number; message: string } };

const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await settle()) if (check()) return;
  throw new Error('timed out');
}
const fig = (value: number) => ({ value, basis: 'assumption' as const });

const say = tFor('en-GB');

describe('the pipeline proposal app', () => {
  it('shows what would be added beside what the CRM holds, and sends the approval with the proposal’s ID', { timeout: 30_000 }, async () => {
    const w = {
      id: 'w_test123456', customerId: 'c_1', processId: 'p_1', name: 'Workshop', createdAt: '', updatedAt: '', notes: '', evidence: [], suggestions: [], toolNeeds: [], servers: [], skills: [],
      context: { customer: 'Contoso', process: 'Order recovery' },
      case: normaliseCase({ currency: 'USD', work: { perMonth: fig(600), people: fig(6) }, cost: { pricePerCredit: fig(0.01), run: { low: fig(100), high: fig(200) }, runsPerItem: fig(1) }, rollout: { start: '2027-01', ramp: 0, waves: [{ id: 'pilot', name: 'Pilot', users: 6, start: 1 }] } }),
    } as Workshop;
    const proposal = pipelineProposal(w, [{ kind: 'milestone', number: '7-0000000001', name: 'Board papers', due: '2027-03-31', monthly: 4000, status: 'On Track' }]);
    const state = pipelineState(proposal);

    document.body.innerHTML = '<div id="app"></div>';
    const scripts = [...pipelineApp().matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
    const messages: string[] = [];
    const toView = (m: Message) => window.dispatchEvent(new MessageEvent('message', { data: m }));
    const transport = {
      onmessage: undefined as ((m: Message) => void) | undefined,
      onclose: undefined as (() => void) | undefined,
      onerror: undefined as ((e: Error) => void) | undefined,
      async start() {},
      async close() {},
      async send(m: Message) { queueMicrotask(() => toView(m)); },
    };
    window.postMessage = ((m: Message) => queueMicrotask(() => transport.onmessage?.(m))) as typeof window.postMessage;
    const bridge = new AppBridge(null, { name: 'Cowork-like host', version: '1.0.0' }, { serverTools: {}, openLinks: {} }, {
      hostContext: { theme: 'light', displayMode: 'inline', availableDisplayModes: ['inline'], locale: 'en-GB' },
    });
    bridge.oninitialized = () => { void bridge.sendToolResult({ content: [{ type: 'text', text: JSON.stringify(state) }], structuredContent: state } as never); };
    bridge.onmessage = async (params) => { messages.push((params.content as { text: string }[]).map((c) => c.text).join('\n')); return {}; };
    await bridge.connect(transport as unknown as Parameters<AppBridge['connect']>[0]);
    for (const s of scripts) window.eval(s);

    await until(() => document.querySelector('[data-act="approve"]') !== null);
    const text = document.body.textContent ?? '';
    expect(text).toContain('Copilot Cowork: Order recovery');
    expect(text).toContain('Order recovery: Pilot');
    expect(text).toContain('Board papers');
    expect([...document.querySelectorAll('.chip')].map((c) => c.textContent)).toEqual(['New', 'New']);
    (document.querySelector('[data-panel="existing"]') as HTMLElement).click();
    expect(document.querySelector('[data-panel="existing"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(messages).toHaveLength(0);
    (document.querySelector('[data-act="approve"]') as HTMLElement).click();
    await until(() => messages.length > 0);
    expect(messages).toEqual([`${say('pipeline.approvePrompt', { id: proposal.proposal_id })} [w_test123456]`]);
    expect(document.querySelector('[data-act="approve"]')!.hasAttribute('disabled')).toBe(true);
    const approved = {
      ...state,
      approved: { current: true, counts: { committed: 1, unresolved: 1, outstanding: 0 } },
      lines: state.lines.map((l, i) => i ? { ...l, done: 'unresolved', error: 'Check the record' } : { ...l, done: 'committed' }),
    };
    await bridge.sendToolResult({ content: [], structuredContent: approved } as never);
    await until(() => document.querySelector('[data-act="approve"]') === null);
    expect(document.querySelector('.note.warn')?.textContent).toBe(say('pipeline.approved', { done: 1, total: 2 }));
    expect(document.querySelector('.attention')?.textContent).toContain('Check the record');
    expect(document.body.textContent).not.toContain('until you approve');
    (document.querySelector('[data-act="excel"]') as HTMLElement).click();
    await until(() => messages.length === 2);
    expect(messages[1]).toBe(`Send me pipeline proposal ${proposal.proposal_id} as an Excel sheet. [w_test123456]`);
  });

  it('sends every plural form a language has, so Arabic and Hebrew can pick theirs, and English only one and other', () => {
    const words = pipelineMessages();
    const forms = (locale: string) => Object.keys(words[locale]).filter((k) => k.startsWith('case.rollout.people.')).map((k) => k.slice('case.rollout.people.'.length)).sort();
    expect(forms('ar-AE')).toEqual(['few', 'many', 'one', 'other', 'two', 'zero']);
    expect(forms('he-IL')).toEqual(['one', 'other', 'two']);
    for (const locale of ['en-GB', 'fr-FR', 'nl-NL', 'ja-JP']) expect(forms(locale), locale).toEqual(['one', 'other']);
  });
});
