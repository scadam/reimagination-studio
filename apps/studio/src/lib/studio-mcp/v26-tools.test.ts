import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { call, newKeys, ok, ORIGIN, personToken, prepareEnvironment, rpc, serveJwks } from './testing';

prepareEnvironment();
const keys = newKeys();
const person = (oid: string) => personToken(keys, oid);
const code = async (token: string, name: string, args: Record<string, unknown> = {}) => (await call(token, name, args)).structuredContent.error?.code as string | undefined;
const APP = 'ui://reimagination-studio/studio-setup.html';

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterEach(() => vi.unstubAllEnvs());
afterAll(() => vi.unstubAllGlobals());

describe('contract 2.6.0: setting up from Cowork', () => {
  it('declares the card: a resource, the tool that opens it, and the two tools only the card calls', async () => {
    const tools = (await rpc('tools/list', {}, person('setup-lister'))).body.result.tools as { name: string; _meta?: { ui?: { resourceUri?: string; visibility?: string[] } } }[];
    const by = (n: string) => tools.find((x) => x.name === n)!;
    expect(by('set_up_studio')._meta?.ui?.resourceUri).toBe(APP);
    expect(by('set_up_studio')._meta?.ui?.visibility).toBeUndefined();
    expect(by('get_studio_setup')._meta?.ui?.visibility).toEqual(['app']);
    expect(by('save_studio_setup')._meta?.ui?.visibility).toEqual(['app']);
    const read = (await rpc('resources/read', { uri: APP }, person('setup-lister'))).body.result.contents[0];
    expect(read).toMatchObject({ uri: APP, mimeType: 'text/html;profile=mcp-app' });
    expect(read.text).toMatch(/^<!doctype html>/);
    expect(read.text).toContain('window.__SETUP_I18N__');
    expect(read._meta.ui).toEqual({ prefersBorder: false, permissions: { clipboardWrite: {} } });
  });

  it('suggests the card once to someone who never chose their models, and opens it with what is set', async () => {
    const t = person('setup-new');
    const before = await ok(t, 'get_studio_status');
    expect(before.capabilities).toContain('studio_setup');
    expect(before.github.connect_url).toBe(`${ORIGIN}/connect/github?from=cowork`);
    expect(before.setup).toMatchObject({ needed: false, suggested: true, models_chosen: false, next_step: expect.stringContaining('set_up_studio') });

    const opened = await call(t, 'set_up_studio');
    expect(opened.isError).toBe(false);
    const s = opened.structuredContent;
    expect(s).toMatchObject({
      app: 'studio-setup', ready: true, models_chosen: false, web_url: `${ORIGIN}/`,
      github: { status: 'connected', login: 'demo', wrong_account: false, connect_url: `${ORIGIN}/connect/github?from=cowork` },
      settings: { language: null, analysis_model: null, author_model: null, reviewer_model: 'auto', effort: 'balanced' },
      models: [{ id: 'demo-model', name: expect.any(String) }],
      defaults: { analysis: 'demo-model', author: 'demo-model' },
    });
    // The model reads one paragraph, not the setup.
    expect(opened.content[0].text).toMatch(/^The Reimagination Studio setup card is open in the conversation\. GitHub Copilot is connected as demo\./);
    expect(opened.content[0].text).toContain('nothing needs to wait for it');
    // Shown once, it is no longer suggested.
    expect((await ok(t, 'get_studio_status')).setup).toEqual({ needed: false, suggested: false, models_chosen: false });
    expect(await ok(t, 'get_studio_setup')).toEqual(s);
  });

  it('saves the choices as the Settings dialog does, and only models GitHub Copilot offers', async () => {
    const t = person('setup-saver');
    const saved = await ok(t, 'save_studio_setup', { language: 'fr-FR', analysis_model: 'demo-model', author_model: 'default', reviewer_model: 'none', effort: 'max' });
    expect(saved.saved).toEqual(['language', 'analysis_model', 'author_model', 'reviewer_model', 'effort']);
    expect(saved).toMatchObject({ models_chosen: true, settings: { language: 'fr-FR', analysis_model: 'demo-model', author_model: null, reviewer_model: 'none', effort: 'max' } });
    expect((await ok(t, 'get_studio_setup')).settings).toEqual(saved.settings);
    expect((await ok(t, 'get_studio_status')).setup).toMatchObject({ needed: false, suggested: false, models_chosen: true });
    // The Studio's own Settings read the same record.
    const { readSettings } = await import('../data');
    const { userOf } = await import('./testing');
    expect(await readSettings(await userOf('setup-saver'))).toMatchObject({ language: 'fr-FR', analysisModel: 'demo-model', reviewerModel: null, effort: 'max', modelsChosenAt: expect.any(String) });

    expect(await code(t, 'save_studio_setup', { analysis_model: 'gpt-nobody-offers' })).toBe('VALIDATION_FAILED');
    expect(await code(t, 'save_studio_setup', { reviewer_model: 'default' })).toBe('VALIDATION_FAILED');
    expect(await code(t, 'save_studio_setup', { language: 'pt-BR' })).toBe('VALIDATION_FAILED');
    expect(await code(t, 'save_studio_setup', { effort: 'turbo' })).toBe('VALIDATION_FAILED');
    // The setup is the signed-in person's own: no colleague's, whoever asks.
    expect(await code(t, 'set_up_studio', { as_user: 'someone@contoso.com' })).toBe('VALIDATION_FAILED');
    // Nothing was changed by the refusals.
    expect((await ok(t, 'get_studio_setup')).settings).toEqual(saved.settings);
    // Automatic review is a choice of its own, kept as such.
    expect((await ok(t, 'save_studio_setup', { reviewer_model: 'auto' })).settings).toMatchObject({ reviewer_model: 'auto' });
    expect(await readSettings(await userOf('setup-saver'))).toMatchObject({ reviewerModel: 'auto' });
  });

  it('asks a person with no GitHub Copilot connection to set up before any model runs', async () => {
    vi.stubEnv('STUDIO_DEMO', '0');
    vi.stubEnv('STUDIO_GITHUB_CLIENT_ID', 'Iv1.test');
    vi.stubEnv('STUDIO_GITHUB_CLIENT_SECRET', 'secret');
    vi.stubEnv('STUDIO_GITHUB_MANAGED_USERS', 'contoso.com=contoso');
    const t = person('setup-first-time');
    const status = await ok(t, 'get_studio_status');
    expect(status.github).toEqual({ status: 'not_connected', connect_url: `${ORIGIN}/connect/github?from=cowork` });
    expect(status.setup).toMatchObject({ needed: true, suggested: false, models_chosen: false, next_step: expect.stringMatching(/^Call set_up_studio: .+Wait for that message/) });

    const opened = await call(t, 'set_up_studio');
    expect(opened.structuredContent).toMatchObject({
      ready: false, models: [], github: { status: 'not_connected', expected_login: 'setup-first-time_contoso', wrong_account: false },
    });
    expect(opened.content[0].text).toContain('GitHub Copilot is not connected, so the Studio cannot run models for this person yet');
    expect(opened.content[0].text).toContain('stop: the card sends a message when they have finished');
    // The language needs no GitHub Copilot; a model does.
    expect((await ok(t, 'save_studio_setup', { language: 'ja-JP' })).saved).toEqual(['language']);
    expect(await code(t, 'save_studio_setup', { analysis_model: 'claude-opus-5.5' })).toBe('GITHUB_NOT_CONNECTED');
    expect((await ok(t, 'get_studio_setup')).models_chosen).toBe(false);
  });

  it('says so when this Studio has no GitHub app to connect to', async () => {
    vi.stubEnv('STUDIO_DEMO', '0');
    vi.stubEnv('STUDIO_GITHUB_CLIENT_ID', '');
    const opened = await call(person('setup-nowhere'), 'set_up_studio');
    expect(opened.structuredContent.github.status).toBe('unavailable');
    expect(opened.content[0].text).toContain('GitHub sign-in is not set up on this Studio');
  });
});
