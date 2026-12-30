// @vitest-environment jsdom
import { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { describe, expect, it } from 'vitest';
import type { SetupState } from './setup';
import { CARD_KEYS, cardMessages, setupApp, setupResource, SETUP_URI } from './setup-app';

/**
 * The setup card against the official MCP Apps host bridge (@modelcontextprotocol/ext-apps), which checks every message the way Cowork
 * does. One flow, because the card keeps its listeners on the document: a person new to the Studio connects GitHub Copilot in the
 * browser, comes back, chooses the models and saves, and the card tells Cowork to carry on; later they change a choice.
 */
type Message = { jsonrpc: '2.0'; id?: number | string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { code: number; message: string } };

const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await settle()) if (check()) return;
  throw new Error('timed out');
}
const click = (selector: string) => { const el = document.querySelector(selector) as HTMLElement | null; if (!el) throw new Error(`no ${selector}`); el.click(); };
const choose = (id: string, value: string) => {
  const select = document.getElementById(id) as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
};

const CONNECT = 'https://studio.test/connect/github?from=cowork';
const newcomer = (): SetupState => ({
  app: 'studio-setup', user: { name: 'Ann Example', email: 'ann@contoso.com' },
  github: { status: 'not_connected', expected_login: 'ann_contoso', wrong_account: false, connect_url: CONNECT },
  settings: { language: null, analysis_model: null, author_model: null, reviewer_model: 'auto', effort: 'balanced' },
  models: [], defaults: {}, models_chosen: false, ready: false, web_url: 'https://studio.test/',
});
const connectedTo = (s: SetupState): SetupState => ({
  ...s, ready: true,
  github: { ...s.github, status: 'connected', login: 'ann_contoso', name: 'Ann Example' },
  models: [{ id: 'claude-opus-5.5', name: 'Claude Opus 5.5' }, { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol' }],
  defaults: { analysis: 'claude-opus-5.5', author: 'claude-opus-5.5' },
});

describe('the setup card', () => {
  it('is one self-contained document with its messages in every language, asking the browser only to write to the clipboard', () => {
    const r = setupResource();
    expect(r).toMatchObject({ uri: SETUP_URI, mimeType: 'text/html;profile=mcp-app' });
    expect(r._meta.ui).toEqual({ prefersBorder: false, permissions: { clipboardWrite: {} } });
    expect(r.text).not.toMatch(/<script[^>]+src=|<link[^>]+href=|@import|url\(https?:/i);
    const messages = cardMessages();
    expect(Object.keys(messages)).toHaveLength(14);
    for (const [code, m] of Object.entries(messages)) for (const k of CARD_KEYS) expect(m[k], `${code} ${k}`).toBeTruthy();
    expect(messages['en-US']['setup.title']).toBe('Set up Reimagination Studio');
    expect(messages['ja-JP']['setup.message']).toContain('{login}');
  });

  it('connects GitHub Copilot in the browser, notices it, saves the models and tells Cowork to carry on', { timeout: 30_000 }, async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const scripts = [...setupApp().matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} disconnect() {} };
    // jsdom lays nothing out: the card measures as a card would.
    Object.defineProperty(window.HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value(this: HTMLElement) { const h = this.classList.contains('card') ? 430 : 0; return { x: 0, y: 0, top: 0, left: 0, width: 600, height: h, right: 600, bottom: h, toJSON() {} }; },
    });
    const events: string[] = [];
    const messages: string[] = [];
    const links: string[] = [];
    const saves: Record<string, string>[] = [];
    let current = newcomer();
    let declineLink = true;
    const result = (s: Record<string, unknown>) => ({ content: [{ type: 'text' as const, text: JSON.stringify(s) }], structuredContent: s });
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
    const bridge = new AppBridge(null, { name: 'Cowork-like host', version: '1.0.0' }, { serverTools: {}, openLinks: {} }, {
      hostContext: { theme: 'light', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'], locale: 'fr-FR', containerDimensions: { maxHeight: 640, maxWidth: 720 } },
    });
    bridge.oninitialized = () => { events.push('initialized'); void bridge.sendToolResult(result(current) as never); };
    bridge.oncalltool = async (params) => {
      events.push(`tools/call ${params.name}`);
      if (params.name === 'get_studio_setup') return result(current) as never;
      if (params.name === 'save_studio_setup') {
        const a = (params.arguments ?? {}) as Record<string, string>;
        saves.push(a);
        current = {
          ...current, models_chosen: true,
          settings: {
            language: (a.language ?? current.settings.language) as SetupState['settings']['language'],
            analysis_model: a.analysis_model && a.analysis_model !== 'default' ? a.analysis_model : null,
            author_model: a.author_model && a.author_model !== 'default' ? a.author_model : null,
            reviewer_model: a.reviewer_model ?? current.settings.reviewer_model,
            effort: a.effort ?? current.settings.effort,
          },
        };
        return result({ ...current, saved: Object.keys(a) }) as never;
      }
      return { content: [{ type: 'text', text: 'not here' }], isError: true } as never;
    };
    bridge.onopenlink = async ({ url }) => {
      links.push(url);
      if (declineLink) { declineLink = false; throw new Error('The user declined the link.'); }
      return {};
    };
    bridge.onmessage = async (params) => { messages.push((params.content as { text: string }[]).map((c) => c.text).join('\n')); return {}; };
    bridge.onsizechange = (p) => { events.push(`size ${p.height}`); };
    await bridge.connect(transport as unknown as Parameters<AppBridge['connect']>[0]);
    for (const s of scripts) window.eval(s);

    // In Cowork's language before the person has chosen one, with the account to pick.
    await until(() => document.querySelector('.bar b')?.textContent === 'Configurer Reimagination Studio');
    expect(document.documentElement.lang).toBe('fr-FR');
    expect(document.querySelector('.help')!.textContent).toContain('ann_contoso');
    expect((document.getElementById('f-language') as HTMLSelectElement).value).toBe('fr-FR');
    // No models (and nothing to save) until GitHub Copilot is connected.
    expect(document.getElementById('f-analysis_model')).toBeNull();
    expect(document.querySelector('[data-act="save"]')).toBeNull();

    // Connect: Cowork's link is declined, so the link shows to copy, and the card watches for the connection all the same.
    click('[data-act="connect"]');
    await until(() => links.length === 1);
    expect(links[0]).toBe(`${CONNECT}&lang=fr-FR`);
    await until(() => document.getElementById('link') !== null);
    expect((document.getElementById('link') as HTMLInputElement).value).toBe(links[0]);
    expect(document.querySelector('.wait')!.textContent).toContain('Terminez dans l’onglet du navigateur');
    click('[data-act="connect"]');
    await until(() => links.length === 2);

    // Connected in the browser: the card notices as soon as the person is back.
    current = connectedTo(current);
    document.dispatchEvent(new Event('visibilitychange'));
    await until(() => document.getElementById('f-analysis_model') !== null);
    expect(document.querySelector('.step.ok .sub')!.textContent).toContain('ann_contoso');
    expect(document.getElementById('link')).toBeNull();
    expect(document.querySelector('.wait')).toBeNull();
    const analysis = document.getElementById('f-analysis_model') as HTMLSelectElement;
    expect([...analysis.options].map((o) => o.textContent)).toEqual(['Par défaut (Claude Opus 5.5)', 'Claude Opus 5.5', 'GPT-6.1 Sol']);
    // The reviewer starts at automatic: another model family reviews a skill that Claude Opus did not write. The option stays short, so
    // the box never cuts it, and the sentence that explains it sits beneath while it is chosen.
    const reviewer = document.getElementById('f-reviewer_model') as HTMLSelectElement;
    expect([...reviewer.options].map((o) => o.textContent).slice(0, 2)).toEqual(['Automatique', 'Pas de révision séparée (le plus rapide)']);
    expect(reviewer.title).toBe('Automatique');
    expect(reviewer.nextElementSibling?.textContent).toBe('Automatique : une autre famille de modèles révise les compétences que Claude Opus n’a pas écrites');

    // The first save tells Cowork to carry on with what was waiting.
    choose('f-analysis_model', 'gpt-6.1-sol');
    expect(document.querySelector('[data-act="save"]')!.textContent).toBe('Enregistrer et continuer');
    click('[data-act="save"]');
    await until(() => saves.length === 1);
    expect(saves[0]).toEqual({ language: 'fr-FR', analysis_model: 'gpt-6.1-sol', author_model: 'default', reviewer_model: 'auto', effort: 'balanced' });
    await until(() => messages.length === 1);
    expect(messages[0]).toBe('J’ai configuré Reimagination Studio : GitHub Copilot est connecté en tant que ann_contoso et mes modèles sont choisis. Vous pouvez continuer.');
    await until(() => document.querySelector('.done') !== null);
    expect(document.querySelector('.done dl')!.textContent).toContain('GPT-6.1 Sol');

    // A later change is saved and tells no one; the language changes the card at once.
    click('[data-act="edit"]');
    expect(document.querySelector('[data-act="save"]')!.textContent).toBe('Enregistrer');
    expect((document.querySelector('[data-act="save"]') as HTMLButtonElement).disabled).toBe(true);
    choose('f-effort', 'max');
    click('[data-act="save"]');
    await until(() => saves.length === 2);
    expect(saves[1]).toMatchObject({ effort: 'max', analysis_model: 'gpt-6.1-sol' });
    await until(() => document.querySelector('.note.ok') !== null);
    expect(messages).toHaveLength(1);
    choose('f-language', 'de-DE');
    expect(document.querySelector('.bar b')!.textContent).toBe('Reimagination Studio einrichten');
    expect(document.documentElement.lang).toBe('de-DE');

    const sizes = events.filter((e) => e.startsWith('size ')).map((e) => Number(e.slice(5)));
    expect(sizes).toContain(430);
    expect(sizes.every((h) => h > 0 && h <= 640)).toBe(true);
    expect(events.filter((e) => e.startsWith('refused') && !e.includes('declined'))).toEqual([]);
    expect(events.filter((e) => e.startsWith('tools/call')).every((e) => /get_studio_setup|save_studio_setup/.test(e))).toBe(true);
  });
});
