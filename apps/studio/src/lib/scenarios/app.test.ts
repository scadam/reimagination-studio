// @vitest-environment jsdom
import { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { libraryArtifact } from '../scenario-library/files';
import { libraryResponse } from '../scenario-library/testing';
import { HANDLERS, type ToolDeps } from '../studio-mcp/tools';
import type { Principal } from '../studio-mcp/types';
import { scenariosApp, scenariosResource } from './app';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-scenarios-app-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
const ORIGIN = 'https://studio.test';

/**
 * The Cowork scenarios app against the official MCP Apps host bridge (@modelcontextprotocol/ext-apps), which checks every message the way
 * Cowork does, with the connector's own tool handlers behind it and GitHub faked. The frame reaches no network here, so every poster,
 * movie and page comes through the Studio's tools, as it does where a frame cannot load the signed links. One flow, because the app keeps
 * its listeners on the document.
 */
type Message = { jsonrpc: '2.0'; id?: number | string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { code: number; message: string } };
type CallResult = { content: unknown[]; structuredContent?: Record<string, unknown>; isError?: boolean };

const deps = {
  origin: ORIGIN, serverVersion: 'test', contractVersion: 'test', config: { limits: { inline_max_mb: 2 } },
  link: () => ({ url: `${ORIGIN}/api/artifacts/none`, expires_at: new Date().toISOString() }),
  adapter: { readArtifact: async (_p: Principal, id: string) => { const a = await libraryArtifact(id); if (!a) throw new Error('not found'); return { ...a, library: true }; } },
} as unknown as ToolDeps;
const principal = { user: { partition: '0'.repeat(32) } } as unknown as Principal;

async function run(name: string, args: Record<string, unknown>): Promise<CallResult> {
  try {
    const out = await HANDLERS[name]!(principal, args, deps, {});
    return { content: [{ type: 'text', text: out.text ?? JSON.stringify(out.structured) }, ...((out.extra as unknown[]) ?? [])], structuredContent: out.structured, isError: false };
  } catch (e) {
    return { content: [{ type: 'text', text: (e as Error).message }], isError: true };
  }
}

const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await settle()) if (check()) return;
  throw new Error('timed out');
}
const $ = (selector: string) => document.querySelector(selector) as HTMLElement | null;
const click = (selector: string) => { const el = $(selector); if (!el) throw new Error(`no ${selector}`); el.click(); };
const visibleCards = () => [...document.querySelectorAll('#grid .card')].filter((c) => !(c as HTMLElement).hidden);

afterAll(() => vi.unstubAllGlobals());

describe('the Cowork scenarios app with the official host bridge', () => {
  it('serves one self-contained document with the CSP and permissions Cowork applies, and no film engine', () => {
    const r = scenariosResource('https://studio.example');
    expect(r.mimeType).toBe('text/html;profile=mcp-app');
    expect(r._meta.ui.csp).toEqual({ connectDomains: ['https://studio.example'], resourceDomains: ['https://studio.example'] });
    expect(r._meta.ui.permissions).toEqual({ clipboardWrite: {} });
    // Nothing is loaded from elsewhere: no external scripts, styles or fonts.
    expect(r.text).not.toMatch(/<script[^>]+src=|<link[^>]+href=|@import|url\(https?:/i);
    expect(r.text).not.toContain('createFilm');
    expect(r.text).toContain('<title>Copilot Cowork scenario library</title>');
  });

  it('pulls the library, filters it, opens a skill, plays its movie, saves its files, shows its page and sends Build this demo', { timeout: 60_000 }, async () => {
    // GitHub answers from the library's copy; the frame's own requests (the signed links) reach nothing here.
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      return libraryResponse(url) ?? Promise.reject(new Error('offline'));
    });
    document.body.innerHTML = '<div id="app"></div>';
    const html = scenariosApp();
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
    const events: string[] = [];
    const calls: { name: string; args: Record<string, unknown> }[] = [];
    const messages: string[] = [];
    const links: string[] = [];
    const downloads: { contents: { resource: { uri: string; mimeType: string; blob: string } }[] }[] = [];
    const toView = (m: Message) => window.dispatchEvent(new MessageEvent('message', { data: m }));
    const transport = {
      onmessage: undefined as ((m: Message) => void) | undefined,
      onclose: undefined as (() => void) | undefined,
      onerror: undefined as ((e: Error) => void) | undefined,
      async start() {},
      async close() {},
      async send(m: Message) { if (m.error) events.push(`refused ${m.error.message}`); queueMicrotask(() => toView(m)); },
    };
    window.postMessage = ((m: Message) => queueMicrotask(() => transport.onmessage?.(m))) as typeof window.postMessage;
    const bridge = new AppBridge(null, { name: 'Cowork-like host', version: '1.0.0' }, { serverTools: {}, openLinks: {}, downloadFile: {} }, {
      hostContext: { theme: 'dark', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'], locale: 'en-GB', containerDimensions: { maxHeight: 640, maxWidth: 720 } },
    });
    bridge.oninitialized = () => { events.push('initialized'); void bridge.sendToolInput({ arguments: { industry: 'insurance' } }); };
    bridge.oncalltool = async (params) => {
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      calls.push({ name: params.name, args });
      return run(params.name, args) as never;
    };
    bridge.onmessage = async (params) => { messages.push((params.content as { text: string }[]).map((c) => c.text).join('\n')); return {}; };
    bridge.onopenlink = async (params) => { links.push(params.url); return {}; };
    bridge.ondownloadfile = async (params) => { downloads.push(params as never); return {}; };
    bridge.onsizechange = (p) => { events.push(`size ${p.height}`); };
    bridge.onrequestdisplaymode = async ({ mode }) => {
      events.push(`mode ${mode}`);
      // The host answers, then tells the app its new context, as Cowork does.
      setTimeout(() => bridge.setHostContext({ displayMode: mode } as never), 0);
      return { mode };
    };
    await bridge.connect(transport as unknown as Parameters<AppBridge['connect']>[0]);
    for (const s of scripts) window.eval(s);

    await until(() => events.includes('initialized'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    // The host passed no result (as Cowork does for one over 64 KiB): the app pulls the library and opens where the call asked.
    await until(() => calls.some((c) => c.name === 'list_cowork_scenarios'));
    await until(() => visibleCards().length > 0);
    expect($('.chip[data-ind="insurance"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(visibleCards()).toHaveLength(5);
    expect(visibleCards().every((c) => c.querySelector('.tag')!.textContent!.includes('Insurance'))).toBe(true);
    // The search narrows by task, role, prompt or output, across the industry chosen.
    const q = $('#q') as HTMLInputElement;
    q.value = 'renewal';
    q.dispatchEvent(new Event('input'));
    expect(visibleCards().map((c) => c.getAttribute('data-k'))).toEqual(['policy-renewal-pack']);
    click('.chip[data-ind="all"]');
    q.value = '';
    q.dispatchEvent(new Event('input'));
    expect(visibleCards().length).toBeGreaterThan(50);
    const fn = $('#fn') as HTMLSelectElement;
    fn.value = 'finance';
    fn.dispatchEvent(new Event('change'));
    expect(visibleCards().length).toBeLessThan(20);
    fn.value = 'all';
    fn.dispatchEvent(new Event('change'));
    const industry = $('#ind') as HTMLSelectElement;
    industry.value = 'insurance';
    industry.dispatchEvent(new Event('change'));
    expect(visibleCards()).toHaveLength(5);
    expect($('.chip[data-ind="insurance"]')!.getAttribute('aria-pressed')).toBe('true');
    q.value = 'no-such-result';
    q.dispatchEvent(new Event('input'));
    expect($('#empty')!.hidden).toBe(false);
    click('[data-act="clear"]');
    expect(industry.value).toBe('all');
    expect(q.value).toBe('');
    expect(visibleCards().length).toBeGreaterThan(50);

    // A skill opens on its own page, with its details read once.
    click('.card[data-k="prepare-monthly-pnl-variance"] h3 button');
    await until(() => $('.skill-head h1') !== null);
    expect($('.skill-head h1')!.textContent).toBe('Help me write my monthly P&L variance commentary');
    await until(() => document.querySelectorAll('#sections .tasks li').length === 4);
    expect(calls.filter((c) => c.name === 'get_cowork_scenario')).toEqual([{ name: 'get_cowork_scenario', args: { skill: 'prepare-monthly-pnl-variance' } }]);
    // In the chat it is a card: no scroll bar, and Show more for the rest.
    await until(() => $('#more')?.hidden === false);
    expect(document.documentElement.classList.contains('peek')).toBe(true);
    expect($('#more')!.textContent).toContain('Show more');

    // Play: the movie comes through the Studio (no link can load here) and plays in a sandboxed frame of its own, from its text.
    click('.movie .poster');
    await until(() => $('.movie iframe') !== null);
    const movie = $('.movie iframe') as HTMLIFrameElement;
    expect(calls.some((c) => c.name === 'get_cowork_media' && c.args.kind === 'library' && c.args.name === 'prepare-monthly-pnl-variance/movie.html')).toBe(true);
    expect(movie.getAttribute('sandbox')).toBe('allow-scripts allow-popups');
    expect(movie.srcdoc).toContain('Cowork demo: prepare-monthly-pnl-variance');
    expect(movie.srcdoc).toMatch(/getElementById\("big"\)[\s\S]*<\/body>/);
    click('[data-act="stop"]');
    expect($('.movie iframe')).toBeNull();

    // The skill is saved by the host: the file comes whole through the Studio.
    click('.quick [data-act="get"][data-key="skill"]');
    await until(() => downloads.length === 1);
    expect(downloads[0]!.contents[0]!.resource).toMatchObject({ uri: 'file:///prepare-monthly-pnl-variance.zip', mimeType: 'application/zip', blob: expect.any(String) });
    expect(calls.some((c) => c.name === 'get_artifact' && c.args.artifact_id === 'lib_prepare-monthly-pnl-variance__skill' && c.args.inline === true)).toBe(true);
    // Details open on GitHub.
    click('[data-act="github"]');
    await until(() => links.length === 1);
    expect(links[0]).toBe('https://github.com/scadam/cowork-scenario-library/tree/main/skills/prepare-monthly-pnl-variance');

    // What Cowork did: in full screen, in a frame that may run nothing.
    click('.files [data-key="what_cowork_did"]');
    await until(() => events.includes('mode fullscreen'));
    await until(() => $('.viewer iframe') !== null);
    expect(($('.viewer iframe') as HTMLIFrameElement).getAttribute('sandbox')).toBe('');
    expect(($('.viewer iframe') as HTMLIFrameElement).srcdoc).toContain('What Cowork did');
    expect(document.documentElement.classList.contains('full')).toBe(true);
    click('.viewer [data-act="close"]');
    expect($('.viewer')).toBeNull();

    // Build this demo for my organisation: the form, then the request in the chat, naming the skill.
    click('.build-panel [data-act="build"]');
    await until(() => $('#buildgo') !== null);
    click('#buildgo');
    expect($('#builderr')!.textContent).toBe('Name the organisation it is for.');
    (document.querySelector('input[name="customer"]') as HTMLInputElement).value = 'Woodgrove Bank';
    (document.querySelector('textarea[name="notes"]') as HTMLTextAreaElement).value = 'Close takes nine days; the CFO sponsors it.';
    click('#buildgo');
    await until(() => messages.length === 1);
    expect(messages[0]).toMatch(/^Build a new Cowork demo from the Copilot Cowork scenario library skill “Help me write my monthly P&L variance commentary” \(skill: prepare-monthly-pnl-variance; scenario_id: monthly-p-and-l-variance-commentary;/);
    expect(messages[0]).toContain('Organisation: Woodgrove Bank');
    expect(messages[0]).toContain('Look in my mail, meetings and files for this organisation: no');
    expect(messages[0]).toContain('synthetic');
    expect(messages[0]).toContain('prepare_cowork_demo');
    expect(messages[0]).toContain('reimagination-studio-build-demo');
    await until(() => $('.sent') !== null);

    // Back to the chat: the card again, and no size the host could not use.
    click('.sent [data-act="mode"]');
    await until(() => events.includes('mode inline'));
    await until(() => document.documentElement.classList.contains('peek'));
    expect(document.documentElement.classList.contains('full')).toBe(false);
    click('.crumbs [data-act="home"]');
    await until(() => visibleCards().length > 0);
    const sizes = events.filter((e) => e.startsWith('size ')).map((e) => Number(e.slice(5)));
    expect(sizes.every((h) => Number.isFinite(h) && h >= 240 && h <= 620), sizes.join(',')).toBe(true);
    expect(events.filter((e) => e.startsWith('refused'))).toEqual([]);
  });
});
