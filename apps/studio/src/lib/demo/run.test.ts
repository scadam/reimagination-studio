import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copilotClient, defaultModel, listModels } from '../copilot/client';
import { AgentError, runAgent, structuredTool, type AgentRun } from '../copilot/run';
import { isDemo } from '../env';
import { connection, githubToken, GithubRequired, requireGithub } from '../github';
import { partitionOf, type User } from '../identity/session';

// Starting the Copilot runtime would be a bug in demo mode: the stand-in refuses to.
vi.mock('@github/copilot-sdk', () => ({
  CopilotClient: class { constructor() { throw new Error('The Copilot runtime must not start in demo mode.'); } },
}));

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-demo-run-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const MARKERS = ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST'];
const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
const dana = person('tenant:dana');

const note = () => {
  const saved: string[] = [];
  const tool = structuredTool('save_note', 'Save a note.', z.object({ text: z.string() }), (v) => { saved.push(v.text); return `Saved ${v.text}.`; });
  return { saved, tool };
};
const run = (extra: Partial<AgentRun> = {}): AgentRun => ({ user: dana, model: 'demo-model', system: 'You write notes.', prompt: 'Write a note.', ...extra });

describe('a scripted run', () => {
  beforeEach(() => { process.env.STUDIO_DEMO = '1'; for (const m of MARKERS) delete process.env[m]; });
  afterEach(() => { delete process.env.STUDIO_DEMO; for (const m of MARKERS) delete process.env[m]; });

  it('calls the run\'s own tools exactly as a model would, and finishes without one', async () => {
    const { saved, tool } = note();
    const notes: string[] = [];
    const replies: string[] = [];
    const result = await runAgent(run({
      tools: [tool], onProgress: (n) => notes.push(n),
      demo: async (d) => {
        // Arguments are validated by the same schema: a bad call is answered, not thrown.
        replies.push(await d.call('save_note', {}), await d.call('save_note', { text: 'first' }), await d.call('save_note', JSON.stringify({ text: 'second' })));
      },
      until: () => (saved.length >= 2 ? undefined : 'Call save_note.'),
    }));
    expect(replies[0]).toMatch(/^Not saved\. Fix these and call save_note again/);
    expect(replies.slice(1)).toEqual(['Saved first.', 'Saved second.']);
    expect(saved).toEqual(['first', 'second']);
    expect(result).toEqual({ text: 'Demo run.', turns: 1, folder: undefined, model: 'demo-model', searches: [], searchUnavailable: false, learned: [] });
    expect(notes).toEqual(['Starting demo-model', 'save note', 'save note', 'save note', 'Turn 1 done']);
  });

  it('fails loudly, naming what is missing, when the script leaves the run unfinished', async () => {
    const { tool } = note();
    await expect(runAgent(run({
      tools: [tool], demo: async () => undefined, until: () => 'You have not yet called: save_note. Call them now.',
    }))).rejects.toThrow('The scripted run did not finish. You have not yet called: save_note. Call them now.');
  });

  it('takes as long as STUDIO_DEMO_DELAY_MS says, so that jobs can be watched, and stops when it is stopped', async () => {
    const quick = async () => { const t0 = Date.now(); await runAgent(run({ demo: async () => undefined })); return Date.now() - t0; };
    expect(await quick()).toBeLessThan(100);
    process.env.STUDIO_DEMO_DELAY_MS = '250';
    try {
      expect(await quick()).toBeGreaterThanOrEqual(240);
      process.env.STUDIO_DEMO_DELAY_MS = 'soon';
      expect(await quick()).toBeLessThan(100);
      process.env.STUDIO_DEMO_DELAY_MS = '10000';
      const stop = new AbortController();
      const t0 = Date.now();
      const stopped = runAgent(run({ signal: stop.signal, demo: async () => undefined }));
      setTimeout(() => stop.abort(), 50);
      await expect(stopped).rejects.toThrow('Stopped.');
      expect(Date.now() - t0).toBeLessThan(2000);
    } finally {
      delete process.env.STUDIO_DEMO_DELAY_MS;
    }
  });

  it('fails when a script calls a tool the run does not offer', async () => {
    await expect(runAgent(run({ tools: [note().tool], demo: async (d) => { await d.call('save_other', {}); } }))).rejects.toThrow('The run offers no tool called save_other.');
  });

  it('is not available to a run that has no script, and a stopped run never starts', async () => {
    await expect(runAgent(run({ tools: [note().tool] }))).rejects.toThrow(new AgentError('This step is not available in demo mode.'));
    const stop = new AbortController();
    stop.abort();
    let started = false;
    await expect(runAgent(run({ signal: stop.signal, demo: async () => { started = true; } }))).rejects.toThrow('Stopped.');
    expect(started).toBe(false);
  });

  it('gives a package run its own folder in memory, prepared before any tool call, and hands it back', async () => {
    let packagePath = '';
    let order = '';
    const result = await runAgent(run({
      folder: { name: 'skill', files: [['SKILL.md', 'Existing']], folders: ['references', 'dev'] },
      prepare: (folder) => { packagePath = folder.packagePath; order += 'prepared;'; return 'The package folder.'; },
      tools: [note().tool],
      demo: async (d) => {
        order += 'script;';
        const folder = d.folder!;
        await folder.provider.writeFile(`${folder.packagePath}/references/rules.md`, '# Rules\r\n');
        // The folder's own rules apply: no hidden files and no leaving the package.
        await expect(folder.provider.writeFile(`${folder.packagePath}/.hidden`, 'x')).rejects.toThrow(/not allowed/);
        await expect(folder.provider.writeFile(path.join(tmpdir(), 'elsewhere.md'), 'x')).rejects.toThrow(/writable/);
      },
    }));
    expect(order).toBe('prepared;script;');
    expect([...result.folder!.files]).toEqual([['SKILL.md', 'Existing'], ['references/rules.md', '# Rules\n']]);
    expect(result.folder!.writes).toBe(1);
    expect(existsSync(packagePath)).toBe(false);
  });
});

describe('demo mode in place of the model service', () => {
  beforeEach(() => { process.env.STUDIO_DEMO = '1'; for (const m of MARKERS) delete process.env[m]; });
  afterEach(() => { delete process.env.STUDIO_DEMO; for (const m of MARKERS) delete process.env[m]; });

  it('offers one model, shaped like the real ones, and picks it, without starting the runtime', async () => {
    const models = await listModels(null);
    expect(models).toEqual([{ id: 'demo-model', name: expect.any(String), efforts: [], promptTokens: expect.any(Number), outputTokens: expect.any(Number), vision: false }]);
    expect(await listModels('gho_anything')).toEqual(models);
    expect(defaultModel(models)).toBe('demo-model');
    expect(defaultModel(models, 'reviewer')).toBe('demo-model');
    // Nothing can start the runtime in demo mode, with or without the session filesystem.
    await expect(copilotClient()).rejects.toThrow('does not start in demo mode');
    await expect(copilotClient(true)).rejects.toThrow('does not start in demo mode');
  });

  it('needs no GitHub connection, whoever asks', async () => {
    expect(await githubToken(dana)).toBeNull();
    await expect(requireGithub(dana)).resolves.toBeUndefined();
    expect(await connection(dana)).toEqual({ login: 'demo', name: 'Demo mode', avatarUrl: '', connectedAt: '' });
  });

  it('is never on in Azure, whatever the setting', async () => {
    expect(isDemo()).toBe(true);
    for (const marker of MARKERS) {
      process.env[marker] = '1';
      expect(isDemo(), marker).toBe(false);
      await expect(requireGithub(dana), marker).rejects.toBeInstanceOf(GithubRequired);
      await expect(githubToken(dana), marker).rejects.toBeInstanceOf(GithubRequired);
      delete process.env[marker];
    }
  });
});

describe('without demo mode', () => {
  beforeEach(() => { delete process.env.STUDIO_DEMO; for (const m of MARKERS) delete process.env[m]; });

  it('never takes the scripted path: the run asks for the person\'s GitHub first, as it always did', async () => {
    let called = false;
    expect(isDemo()).toBe(false);
    await expect(runAgent(run({ demo: async () => { called = true; }, tools: [note().tool] }))).rejects.toBeInstanceOf(GithubRequired);
    expect(called).toBe(false);
    expect(await connection(dana)).toBeNull();
  });

  it('keeps the signed-in Copilot CLI user working as before', async () => {
    const local = { ...dana, local: true };
    expect(await githubToken(local)).toBeNull();
    expect(await connection(local)).toMatchObject({ login: 'local' });
  });

  it('is off unless the setting is exactly 1', () => {
    for (const value of ['', '0', 'true', 'yes']) {
      process.env.STUDIO_DEMO = value;
      expect(isDemo(), value).toBe(false);
    }
    process.env.STUDIO_DEMO = '1';
    expect(isDemo()).toBe(true);
    process.env.CONTAINER_APP_NAME = 'studio';
    expect(isDemo()).toBe(false);
  });
});
