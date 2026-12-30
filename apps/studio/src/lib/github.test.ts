import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-github-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;
process.env.STUDIO_ANALYTICS = 'off';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

import { seal } from './crypto';
import { keys } from './data';
import { abandonAuthorisation, completeAuthorisation, GithubRequired, githubToken, requireGithub, safeReturn, startAuthorisation } from './github';
import { api } from './http';
import { tFor } from './i18n/catalogs';
import { partitionOf, type User } from './identity/session';
import { Busy, startJob } from './jobs';
import { putJson } from './store';

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@microsoft.com`, local: false });
const saved = { ...process.env };
afterEach(() => {
  for (const name of ['STUDIO_LOCAL', 'STUDIO_GITHUB_CLIENT_ID', 'STUDIO_GITHUB_CLIENT_SECRET']) {
    if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name];
  }
});

describe('connecting GitHub Copilot', () => {
  it('only ever goes back to the home page, a workshop, or the page that sends someone back to Cowork', () => {
    expect(safeReturn('/')).toBe('/');
    expect(safeReturn('/w/w_abcDEF12-_')).toBe('/w/w_abcDEF12-_');
    expect(safeReturn('/connected')).toBe('/connected');
    expect(safeReturn('/connected?lang=ja-JP')).toBe('/connected?lang=ja-JP');
    // A language the Studio does not speak is dropped; anything else after the page is refused.
    expect(safeReturn('/connected?lang=pt-BR')).toBe('/connected');
    for (const bad of ['//evil.example', 'https://evil.example/', '/w/../admin', '/admin', '/w/w_abcdef?x=1', '/w/w_abc', 'w/w_abcdef', '', undefined, 42, '/w/w_abcdef/', '/\\evil.example',
      '/connected?next=https://evil.example', '/connected?lang=fr-FR&x=1', '/connected/', '/connectedx']) {
      expect(safeReturn(bad), String(bad)).toBe('/');
    }
  });

  it('comes back to the page it started from, also when it fails', async () => {
    process.env.STUDIO_GITHUB_CLIENT_ID = 'test-client';
    process.env.STUDIO_GITHUB_CLIENT_SECRET = 'test-secret';
    const someone = person('tenant:returns');
    const url = new URL(await startAuthorisation(someone, 'https://studio.test', '/w/w_abcdef12'));
    expect(url.searchParams.get('redirect_uri')).toBe('https://studio.test/api/auth/github/callback');
    expect(url.searchParams.has('returnTo')).toBe(false);
    await expect(completeAuthorisation(someone, 'code', 'not-the-state')).rejects.toMatchObject({ returnTo: '/w/w_abcdef12' });
    // A page outside the studio is never kept.
    await startAuthorisation(someone, 'https://studio.test', 'https://evil.example/');
    expect(await abandonAuthorisation(someone)).toBe('/');
    expect(await abandonAuthorisation(someone)).toBe('/');
  });

  it('refuses a model run until GitHub Copilot is connected', async () => {
    const someone = person('tenant:unconnected');
    await expect(requireGithub(someone)).rejects.toBeInstanceOf(GithubRequired);
    await expect(githubToken(someone)).rejects.toBeInstanceOf(GithubRequired);
    await putJson(keys.github(someone), { sealed: seal('gho_test'), login: 'someone_microsoft', name: 'Someone', avatarUrl: '', connectedAt: new Date().toISOString() });
    await expect(requireGithub(someone)).resolves.toBeUndefined();
    expect(await githubToken(someone)).toBe('gho_test');
    await putJson(keys.github(someone), { disconnectedAt: new Date().toISOString() });
    await expect(requireGithub(someone)).rejects.toBeInstanceOf(GithubRequired);
    // Locally the signed-in Copilot CLI is used.
    await expect(requireGithub({ ...someone, local: true })).resolves.toBeUndefined();
  });
});

describe('requests to the person, not failures', () => {
  it('answer "connect first" with 428 and "busy" with 429, in the person’s language, without logging an error', async () => {
    process.env.STUDIO_LOCAL = '1';
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const call = (error: Error) => api(async () => { throw error; })(new Request('http://localhost/api/x', { headers: { 'x-studio-locale': 'de-DE' } }), {});
    const de = tFor('de-DE');

    const github = await call(new GithubRequired());
    expect(github.status).toBe(428);
    expect(await github.json()).toEqual({ error: de('error.connectGithub'), reason: 'github' });

    const busy = await call(new Busy('You already have three runs in progress. Wait for one to finish.'));
    expect(busy.status).toBe(429);
    expect(await busy.json()).toEqual({ error: de('error.tooManyRuns'), reason: 'busy' });

    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it('give back a run already going rather than refusing it as busy', () => {
    const someone = person('tenant:busy');
    const never = () => new Promise<never>(() => undefined);
    const first = startJob(someone, 'forge', 'w_busy01', never, 'a');
    startJob(someone, 'forge', 'w_busy01', never, 'b');
    startJob(someone, 'forge', 'w_busy01', never, 'c');
    expect(() => startJob(someone, 'forge', 'w_busy01', never, 'd')).toThrow(Busy);
    expect(startJob(someone, 'forge', 'w_busy01', never, 'a').id).toBe(first.id);
  });
});
