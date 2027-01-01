import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { partitionOf, type User } from './identity/session';
import { launchpadPlugin } from './launchpad/plugin';
import { pluginAsset } from './plugin';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-plugin-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

// The routes offer the zip the studio is packaged with, from its folder; these tests give them a folder of their own.
const packaged = vi.hoisted(() => ({ folder: '' }));
vi.mock('./plugin', async (original) => {
  const real = await original<typeof import('./plugin')>();
  return { ...real, pluginAsset: (folder?: string) => real.pluginAsset(folder ?? packaged.folder) };
});

let signedIn = true;
const tracked: Array<[string, unknown]> = [];
const person: User = { ownerKey: 'ann', partition: partitionOf('ann'), name: 'Ann', email: 'ann@contoso.com', local: false };
vi.mock('./identity/session', async (original) => {
  const real = await original<typeof import('./identity/session')>();
  return { ...real, requireUser: async () => { if (!signedIn) throw new real.AccessError(401, 'no-session'); return person; } };
});
vi.mock('./analytics', async (original) => ({
  ...(await original<typeof import('./analytics')>()),
  track: (_user: unknown, action: string, extra: unknown) => { tracked.push([action, extra]); },
}));

const folderWith = (...names: string[]) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-plugin-folder-'));
  for (const name of names) writeFileSync(path.join(dir, name), 'zip');
  return dir;
};

/** A small but real Cowork plugin: a manifest at the top and a skill folder with its SKILL.md. */
async function pluginZip(version: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify({ version, agentSkills: [{ folder: 'skills/brief' }] }));
  zip.file('skills/brief/SKILL.md', '# Brief');
  zip.file('README.md', `Version ${version}`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('the plugin the studio offers', () => {
  it('is the newest version in the folder, by number and not by text', () => {
    const dir = folderWith('reimagination-studio-1.9.0.zip', 'reimagination-studio-1.10.0.zip', 'reimagination-studio-1.2.0.zip', 'notes.txt', 'reimagination-studio-2.0.0-beta.zip', 'other-3.0.0.zip');
    expect(pluginAsset(dir)).toMatchObject({ file: 'reimagination-studio-1.10.0.zip', version: '1.10.0', bytes: 3, path: path.join(dir, 'reimagination-studio-1.10.0.zip') });
  });

  it('is nothing when the folder is missing, empty or holds only other files', () => {
    expect(pluginAsset(path.join(tmpdir(), 'studio-plugin-nowhere'))).toBeUndefined();
    expect(pluginAsset(folderWith())).toBeUndefined();
    expect(pluginAsset(folderWith('readme.md', 'reimagination-studio.zip', 'reimagination-studio-1.2.zip'))).toBeUndefined();
    const nested = folderWith('reimagination-studio-1.0.0.zip');
    mkdirSync(path.join(nested, 'reimagination-studio-9.9.9.zip'));
    // A folder with a zip's name is not a plugin: the newest real file is offered instead.
    expect(pluginAsset(nested)).toMatchObject({ version: '1.0.0' });
    const emptyFile = folderWith();
    writeFileSync(path.join(emptyFile, 'reimagination-studio-1.2.0.zip'), '');
    expect(pluginAsset(emptyFile)).toBeUndefined();
  });
});

describe('downloading the plugin', () => {
  let zip: Buffer;
  beforeAll(async () => {
    packaged.folder = mkdtempSync(path.join(tmpdir(), 'studio-plugin-packaged-'));
    zip = await pluginZip('3.4.5');
    writeFileSync(path.join(packaged.folder, 'reimagination-studio-3.4.5.zip'), zip);
    writeFileSync(path.join(packaged.folder, 'reimagination-studio-3.4.1.zip'), 'an older one');
    writeFileSync(path.join(packaged.folder, 'README.md'), 'not a plugin');
    // The routes' first import loads much of the app; once here, so that no test's own time is spent on it.
    await Promise.all([import('@/app/api/plugin/route'), import('@/app/api/plugin/info/route')]);
  }, 120_000);
  beforeEach(() => { signedIn = true; tracked.length = 0; });

  it('gives a signed-in person the newest zip, byte for byte, as a download, and counts it', async () => {
    const { GET } = await import('@/app/api/plugin/route');
    const res = await GET(new Request('http://localhost/api/plugin'), undefined);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="reimagination-studio-3\.4\.5\.zip"/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(Buffer.from(await res.arrayBuffer()).equals(zip)).toBe(true);
    expect(tracked).toContainEqual(['plugin.download', { d: '3.4.5' }]);
  });

  it('refuses anyone who is not signed in, and sends nothing', async () => {
    signedIn = false;
    const { GET } = await import('@/app/api/plugin/route');
    const res = await GET(new Request('http://localhost/api/plugin'), undefined);
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('content-disposition')).toBeNull();
    expect(tracked.some(([action]) => action === 'plugin.download')).toBe(false);
  });

  it('says which version it offers, to a signed-in person only', async () => {
    const { GET } = await import('@/app/api/plugin/info/route');
    const ok = await GET(new Request('http://localhost/api/plugin/info'), undefined);
    const lp = launchpadPlugin()!;
    expect(await ok.json()).toEqual({
      plugin: { version: '3.4.5', file: 'reimagination-studio-3.4.5.zip', bytes: zip.length },
      launchpad: { version: lp.version, file: `launchpad-for-cowork-${lp.version}.zip`, bytes: lp.bytes },
    });
    signedIn = false;
    expect((await GET(new Request('http://localhost/api/plugin/info'), undefined)).status).toBe(401);
  });

  it('packs its own plugin once it knows its registration, for its own address, when this build carries no zip', async () => {
    const before = packaged.folder;
    packaged.folder = folderWith('README.md');
    vi.stubEnv('STUDIO_PUBLIC_URL', 'https://studio.contoso.com');
    vi.stubEnv('STUDIO_PLUGIN_REFERENCE_ID', 'NzJmOTg4YmYjI2U2OTg1MGE2');
    vi.stubEnv('STUDIO_ORGANISATION', 'Contoso');
    try {
      const info = await (await (await import('@/app/api/plugin/info/route')).GET(new Request('http://localhost/api/plugin/info'), undefined)).json() as { plugin: { version: string; file: string; bytes: number } };
      const download = await (await import('@/app/api/plugin/route')).GET(new Request('http://localhost/api/plugin'), undefined);
      const bytes = Buffer.from(await download.arrayBuffer());
      expect(info.plugin).toEqual({ version: info.plugin.version, file: `reimagination-studio-${info.plugin.version}.zip`, bytes: bytes.length });
      const made = await JSZip.loadAsync(bytes);
      const manifest = JSON.parse(await made.file('manifest.json')!.async('string'));
      expect(manifest).toMatchObject({ version: info.plugin.version, developer: { name: 'Contoso' }, validDomains: ['studio.contoso.com'] });
      expect(manifest.agentConnectors[0].toolSource.remoteMcpServer.mcpServerUrl).toBe('https://studio.contoso.com/api/mcp');
      for (const skill of manifest.agentSkills as { folder: string }[]) expect(made.file(`${skill.folder}/SKILL.md`), skill.folder).not.toBeNull();
    } finally { packaged.folder = before; vi.unstubAllEnvs(); }
  });

  it('offers nothing, rather than failing, when this build carries no plugin', async () => {
    const before = packaged.folder;
    packaged.folder = folderWith('README.md');
    try {
      const info = await (await import('@/app/api/plugin/info/route')).GET(new Request('http://localhost/api/plugin/info'), undefined);
      expect(info.status).toBe(200);
      expect(await info.json()).toMatchObject({ plugin: null });
      const download = await (await import('@/app/api/plugin/route')).GET(new Request('http://localhost/api/plugin'), undefined);
      expect(download.status).toBe(404);
      expect(download.headers.get('content-disposition')).toBeNull();
      expect(tracked.some(([action]) => action === 'plugin.download')).toBe(false);
    } finally { packaged.folder = before; }
  });
});

describe('downloading Launchpad for Cowork, for the organisation\'s people', () => {
  beforeAll(async () => { await import('@/app/api/launchpad/route'); }, 120_000);
  beforeEach(() => { signedIn = true; tracked.length = 0; });

  it('gives a signed-in person the released plugin zip, under its own name, with the version its manifest declares, and counts it', async () => {
    const lp = launchpadPlugin()!;
    const manifest = JSON.parse(await (await JSZip.loadAsync(readFileSync(lp.path))).file('manifest.json')!.async('string'));
    expect(manifest.version).toBe(lp.version);
    const { GET } = await import('@/app/api/launchpad/route');
    const res = await GET(new Request('http://localhost/api/launchpad'), undefined);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toMatch(new RegExp(`^attachment; filename="launchpad-for-cowork-${lp.version.replace(/\./g, '\\.')}\\.zip"`));
    expect(Buffer.from(await res.arrayBuffer()).equals(readFileSync(lp.path))).toBe(true);
    expect(tracked).toContainEqual(['launchpad.download', { d: lp.version }]);
  });

  it('refuses anyone who is not signed in', async () => {
    signedIn = false;
    const { GET } = await import('@/app/api/launchpad/route');
    expect((await GET(new Request('http://localhost/api/launchpad'), undefined)).status).toBe(401);
    expect(tracked).toEqual([]);
  });

  it('is nothing when the build carries no Launchpad zip', () => {
    expect(launchpadPlugin(path.join(tmpdir(), 'studio-no-launchpad'))).toBeUndefined();
    expect(launchpadPlugin(folderWith('README.md', 'launchpad-for-cowork.zip'))).toBeUndefined();
  });
});
