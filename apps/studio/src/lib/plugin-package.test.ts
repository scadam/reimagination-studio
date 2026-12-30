import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  checkPlugin, forStudio, packPlugin, pluginIdFor, readPluginSource, releaseDate, STUDIO_CONNECTOR, unpackPlugin, type PackageFile, type PluginManifest,
} from './plugin-package';

// The Reimagination Studio plugin for Cowork is kept as source in plugins/reimagination-studio, and each Studio packs it for itself.

const STUDIO = { host: 'Studio.Contoso.com', referenceId: 'NzJmOTg4YmYjI2U2OTg1MGE2', organisation: 'Contoso "Studio" team' };
const textOf = (files: PackageFile[], p: string) => files.find((f) => f.path === p)!.bytes.toString('utf8');

describe('the plugin source in the repository', () => {
  const files = forStudio(readPluginSource(), STUDIO);
  const { errors, warnings, manifest } = checkPlugin(files);

  it('passes every check Cowork and the app package apply, with its release notes in step', () => {
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('connects to the endpoint of the Studio it is packed for, over https, signs in through its Developer Portal registration, and finds the tools when Cowork connects', () => {
    const studio = manifest!.agentConnectors!.find((c) => c.id === STUDIO_CONNECTOR)!;
    expect(studio).toBeDefined();
    const remote = studio.toolSource!.remoteMcpServer!;
    const address = new URL(remote.mcpServerUrl!);
    expect(address.protocol).toBe('https:');
    expect(address.host).toBe('studio.contoso.com');
    expect(address.pathname).toBe('/api/mcp');
    expect(remote.authorization).toEqual({ type: 'OAuthPluginVault', referenceId: STUDIO.referenceId });
    expect(manifest!.validDomains).toEqual(['studio.contoso.com']);
    expect(manifest!.developer).toEqual({
      name: 'Contoso "Studio" team', websiteUrl: 'https://github.com/scadam/reimagination-studio', privacyUrl: 'https://github.com/scadam/reimagination-studio/blob/main/docs/security.md', termsOfUseUrl: 'https://github.com/scadam/reimagination-studio/blob/main/LICENSE',
    });
    // No tool description file: Cowork reads the tools with tools/list, so they stay in step with the endpoint.
    expect(remote.mcpToolDescription).toBeUndefined();
  });

  it('builds the same bytes every time, holding every source file as it is, dated the day of the release', async () => {
    const date = releaseDate(textOf(files, 'CHANGELOG.md'), manifest!.version!)!;
    const first = await packPlugin(files, date);
    expect((await packPlugin([...files].reverse(), date)).equals(first)).toBe(true);
    const back = await unpackPlugin(first);
    expect(back.map((f) => f.path)).toEqual(files.map((f) => f.path));
    back.forEach((f, n) => expect(f.bytes.equals(files[n].bytes), f.path).toBe(true));
    const zip = await JSZip.loadAsync(first);
    for (const entry of Object.values(zip.files)) {
      expect(entry.dir, entry.name).toBe(false);
      expect(entry.date.getTime(), entry.name).toBe(date.getTime());
    }
  });

  it('is an app of its own for each Studio, the same one every time, and cannot be packed without its address and registration', () => {
    expect(manifest!.id).toBe(pluginIdFor('studio.contoso.com'));
    expect(pluginIdFor('studio.contoso.com')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(pluginIdFor('studio.fabrikam.com')).not.toBe(manifest!.id);
    for (const wrong of ['', 'https://studio.contoso.com', '*.contoso.com', 'studio']) expect(() => forStudio(files, { ...STUDIO, host: wrong }), wrong).toThrow(/not a host name/);
    for (const wrong of ['', '{{REFERENCE_ID}}', 'x'.repeat(129)]) expect(() => forStudio(files, { ...STUDIO, referenceId: wrong }), wrong).toThrow(/OAuth client registration/);
    expect(checkPlugin(readPluginSource()).errors.join(' ')).toMatch(/still has blanks to fill for a Studio: .*\{\{STUDIO_HOST\}\}/);
  });
});

describe('reading the source', () => {
  it('ships text with LF line ends whatever the editor saved, other files as they are, and nothing the editor or the system left behind', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-plugin-'));
    try {
      mkdirSync(path.join(dir, 'skills', 'a'), { recursive: true });
      writeFileSync(path.join(dir, 'README.md'), 'one\r\ntwo\r\n');
      writeFileSync(path.join(dir, 'skills', 'a', 'run.py'), '#!/usr/bin/env python3\r\nprint(1)\r\n');
      const picture = Buffer.from([0x89, 0x50, 0x0d, 0x0a, 0x00, 0x0d]);
      writeFileSync(path.join(dir, 'icon.png'), picture);
      for (const junk of ['.DS_Store', 'Thumbs.db', 'skills/a/~$draft.docx', 'skills/a/run.py.swp']) writeFileSync(path.join(dir, junk), 'x');
      const files = readPluginSource(dir);
      expect(files.map((f) => f.path)).toEqual(['README.md', 'icon.png', 'skills/a/run.py']);
      expect(textOf(files, 'README.md')).toBe('one\ntwo\n');
      expect(textOf(files, 'skills/a/run.py')).toBe('#!/usr/bin/env python3\nprint(1)\n');
      expect(files[1].bytes.equals(picture)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('takes the release date from the change log\'s newest entry, only when it is this version', () => {
    const log = '# Change log\n\n## 1.3.0, 1 November 2026\n\n- New.\n\n## 1.2.0, 24 October 2026\n';
    expect(releaseDate(log, '1.3.0')?.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(releaseDate(log, '1.2.0')).toBeUndefined();
    expect(releaseDate('## 1.3.0, 31 Novembre 2026\n', '1.3.0')).toBeUndefined();
    expect(releaseDate('# Change log\n', '1.3.0')).toBeUndefined();
  });
});

/** The header of a PNG of the given size: what the icon check reads. */
const png = (size: number) => {
  const b = Buffer.alloc(33);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(b);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(size, 16);
  b.writeUInt32BE(size, 20);
  return b;
};

/** A small package that passes, changed by `manifest` and with files replaced, added or (null) removed. */
function sample(o: { manifest?: (m: PluginManifest) => void; files?: Record<string, string | Buffer | null> } = {}): PackageFile[] {
  const manifest: PluginManifest = {
    $schema: 'https://developer.microsoft.com/json-schemas/teams/vDevPreview/MicrosoftTeams.schema.json', manifestVersion: 'devPreview', version: '2.0.0',
    id: '00000000-0000-4000-8000-000000000001', developer: { name: 'Test' }, name: { short: 'Test', full: 'Test plugin' },
    description: { short: 'A test plugin', full: 'A plugin for the tests.' }, icons: { color: 'color.png', outline: 'outline.png' }, accentColor: '#7B5CF5',
    agentSkills: [{ folder: 'skills/brief-writer' }],
    agentConnectors: [{
      id: STUDIO_CONNECTOR, displayName: 'Reimagination Studio', description: 'The studio.',
      toolSource: { remoteMcpServer: { mcpServerUrl: 'https://studio.example.com/api/mcp', authorization: { type: 'OAuthPluginVault', referenceId: 'NzJmOTg4YmYjI2U2OTg1MGE2' } } },
    }],
    validDomains: ['studio.example.com'],
  };
  o.manifest?.(manifest);
  const files: Record<string, string | Buffer | null> = {
    'manifest.json': JSON.stringify(manifest, null, 2), 'color.png': png(192), 'outline.png': png(32),
    'README.md': '# Test\n\nVersion 2.0.0, 1 November 2026.\n', 'CHANGELOG.md': '# Change log\n\n## 2.0.0, 1 November 2026\n\n- First.\n',
    'skills/brief-writer/SKILL.md': '---\nname: brief-writer\ndescription: Writes briefs.\n---\n\n# Brief writer\n',
    'skills/brief-writer/references/notes.md': 'Notes.\n',
    ...o.files,
  };
  return Object.entries(files).flatMap(([p, body]) => (body === null ? [] : [{ path: p, bytes: Buffer.isBuffer(body) ? body : Buffer.from(body) }]));
}

const companions = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, n) => [`skills/brief-writer/references/note-${n}.md`, 'x']));
const remote = (m: PluginManifest) => m.agentConnectors![0].toolSource!.remoteMcpServer!;

describe('the checks', () => {
  it('pass a package that follows the rules, a tool description file included', () => {
    expect(checkPlugin(sample())).toEqual({ errors: [], warnings: [], manifest: expect.any(Object) });
    const withTools = sample({
      manifest: (m) => { remote(m).mcpToolDescription = { file: 'tools/studio.json' }; },
      files: { 'tools/studio.json': JSON.stringify({ tools: [{ name: 'get_studio_status' }] }) },
    });
    expect(checkPlugin(withTools)).toMatchObject({ errors: [], warnings: [] });
  });

  it.each<[string, Parameters<typeof sample>[0], RegExp]>([
    ['a version that is not three numbers', { manifest: (m) => { m.version = '2.0'; } }, /version 2\.0 is not three numbers/],
    ['a name longer than the manifest allows', { manifest: (m) => { m.name!.short = 'x'.repeat(31); } }, /name\.short is 31 characters; the manifest allows 30/],
    ['a full description over 4,000 characters', { manifest: (m) => { m.description!.full = 'x'.repeat(4001); } }, /description\.full is 4001 characters/],
    ['an outline icon of the wrong size', { files: { 'outline.png': png(64) } }, /outline icon is 64x64 pixels; it must be 32x32/],
    ['a skill whose name is not its folder\'s', { files: { 'skills/brief-writer/SKILL.md': '---\nname: brief\ndescription: Writes briefs.\n---\n' } }, /named brief; Cowork needs the folder's name, brief-writer/],
    ['a skill without a description', { files: { 'skills/brief-writer/SKILL.md': '---\nname: brief-writer\n---\n' } }, /brief-writer has no description/],
    ['more companion files than Cowork allows', { files: companions(20) }, /brief-writer has 21 companion files; Cowork allows 20/],
    ['a companion file over 5 MB', { files: { 'skills/brief-writer/references/big.json': Buffer.alloc(6 * 1024 * 1024) } }, /big\.json is 6\.0 MB; Cowork allows 5 MB a file/],
    ['an audio file in a skill', { files: { 'skills/brief-writer/music.opus': 'x' } }, /refuses audio, video, archive and program files/],
    ['an http address', { manifest: (m) => { remote(m).mcpServerUrl = 'http://studio.example.com/api/mcp'; } }, /needs an https address/],
    ['the studio connector pointing elsewhere', { manifest: (m) => { remote(m).mcpServerUrl = 'https://studio.example.com/mcp'; } }, /must point to the studio's endpoint, \/api\/mcp, not \/mcp/],
    ['OAuth without a referenceId', { manifest: (m) => { delete remote(m).authorization!.referenceId; } }, /needs the referenceId of its registration in the Teams Developer Portal/],
    ['a placeholder referenceId', { manifest: (m) => { remote(m).authorization!.referenceId = '<OAuth client registration ID>'; } }, /placeholder referenceId/],
    ['an unknown authorization type', { manifest: (m) => { remote(m).authorization!.type = 'Entra'; } }, /needs an authorization type/],
    ['a setting the manifest does not allow', { manifest: (m) => { (remote(m) as Record<string, unknown>).timeout = 30; } }, /setting the manifest does not allow: timeout/],
    ['a studio connector whose host is not a valid domain', { manifest: (m) => { m.validDomains = ['other.example.com']; } }, /validDomains must list the studio's host, studio\.example\.com/],
    ['a valid domain with a scheme', { manifest: (m) => { m.validDomains = ['studio.example.com', 'https://cdn.example.com']; } }, /validDomains entry https:\/\/cdn\.example\.com is not a host name/],
    ['a tool description file that is not in the package', { manifest: (m) => { remote(m).mcpToolDescription = { file: 'tools/studio.json' }; } }, /tools\/studio\.json, which is not in the package/],
    ['a README that names another version', { files: { 'README.md': '# Test\n\nVersion 1.9.9, 1 November 2026.\n' } }, /README\.md says version 1\.9\.9; the manifest says 2\.0\.0/],
    ['a change log without this version at the top', { files: { 'CHANGELOG.md': '# Change log\n\n## 1.9.9, 1 October 2026\n' } }, /CHANGELOG\.md must start with an entry for this version: "## 2\.0\.0, /],
  ])('refuse %s', (_what, change, error) => {
    const { errors } = checkPlugin(sample(change));
    expect(errors.some((e) => error.test(e)), errors.join('\n')).toBe(true);
  });

  it('point out a file that ships although nothing uses it', () => {
    expect(checkPlugin(sample({ files: { 'notes.txt': 'x' } })).warnings).toEqual(['notes.txt ships in the package, but the manifest does not use it.']);
  });
});
