// @vitest-environment jsdom
import { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { describe, expect, it } from 'vitest';
import { startApp } from './start-app';

/** The start card against the official MCP Apps host bridge (@modelcontextprotocol/ext-apps), as Cowork runs it. */
type Message = { jsonrpc: '2.0'; id?: number | string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { code: number; message: string } };

const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await settle()) if (check()) return;
  throw new Error('timed out');
}

describe('the start card', () => {
  it('continues the right workshop and opens discovery without starting a new account or workshop', { timeout: 30_000 }, async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const scripts = [...startApp().matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
    const messages: string[] = [];
    const links: string[] = [];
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
    const state = {
      app: 'studio-start', user: { name: 'Ann Example' }, github: { status: 'connected', login: 'ann_microsoft' }, setup_needed: false, web_url: 'https://studio.test/',
      resume: [{ customer: 'Woodgrove Insurance and Money Services', work: 'Motor and home claims file quality review', workshop_id: 'w_AbCdEfGh1234', stage: 'workshop_1', next: 'Add the evidence from Workshop 1 for Woodgrove Insurance and Money Services' }],
      choices: [{ id: 'account' }, { id: 'workshop' }],
    };
    bridge.oninitialized = () => { void bridge.sendToolResult({ content: [{ type: 'text', text: JSON.stringify(state) }], structuredContent: state } as never); };
    let refuse = false;
    bridge.onopenlink = async ({ url }) => { links.push(url); return {}; };
    bridge.onmessage = async (params) => {
      if (refuse) return { isError: true };
      messages.push((params.content as { text: string }[]).map((c) => c.text).join('\n'));
      return {};
    };
    await bridge.connect(transport as unknown as Parameters<AppBridge['connect']>[0]);
    for (const s of scripts) window.eval(s);

    await until(() => document.querySelector('[data-act="resume"]') !== null);
    const click = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!.click();
    click('[data-act="choose"][data-id="meeting"]');
    click('[data-act="target"][data-i="0"]');
    await until(() => links.length === 1);
    expect(links).toEqual(['https://studio.test/w/w_AbCdEfGh1234?tab=demo']);
    expect(messages).toEqual([]);
    click('[data-act="back"]');
    click('[data-act="resume"]');
    await until(() => messages.length > 0);
    click('[data-act="choose"][data-id="workshop"]');
    expect(document.querySelector<HTMLInputElement>('#work-iq')!.checked).toBe(false);
    click('[data-act="demo"][data-id="known"]');
    await until(() => messages.length > 1);
    click('[data-act="choose"][data-id="evidence"]');
    click('[data-act="target"][data-i="0"]');
    await until(() => messages.length > 2);
    const find = () => document.querySelector<HTMLButtonElement>('[data-act="scenario"]')!;
    expect(find().textContent).toBe('Find a scenario');
    refuse = true;
    find().click();
    await until(() => document.querySelector('[role="alert"]') !== null);
    expect(find().disabled).toBe(false);
    refuse = false;
    find().click();
    await until(() => messages.length > 3);
    expect(find().disabled).toBe(true);
    expect(messages).toEqual([
      'Continue the work for Woodgrove Insurance and Money Services (Motor and home claims file quality review): Workshop 1: add the evidence. [w_AbCdEfGh1234]',
      'Reimagine a process with me: turn how we work today into a working plugin. Use what I provide and the scenario library. Do not search Work IQ or the web.',
      'Add evidence to an existing workshop. Help me identify inputs and examples of finished work. [w_AbCdEfGh1234]',
      'Show me the Copilot Cowork scenario library.',
    ]);
    toView({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: state } });
    click('[data-act="choose"][data-id="workshop"]');
    const input = document.querySelector<HTMLInputElement>('#task-context')!;
    input.value = 'Contoso, CFO';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    click('#work-iq');
    click('[data-act="demo"][data-id="choose"]');
    await until(() => messages.length > 4);
    expect(messages[4]).toMatch(/suggest a role and a task before building anything\.\nContoso, CFO\nUse Work IQ only for this work/);
  });
});
