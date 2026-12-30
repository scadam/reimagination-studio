/** Tests for lib/scenario-library/catalog: the library read live from GitHub, with the store's and the bundled copies behind it. */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { repoPath } from '../env';
import { forgetLibrary, libraryCatalog, libraryFile, librarySkill, rawUrl } from './catalog';
import { librarySkillText } from './files';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-library-'));
delete process.env.STUDIO_STORAGE_ACCOUNT;

const bundled = readFileSync(repoPath('config', 'scenario-library', 'catalog.json'), 'utf8');
const catalog = JSON.parse(bundled) as { skills: { skill: string }[]; renamed: Record<string, string> };
const [oldName, newName] = Object.entries(catalog.renamed)[0]!;

function github(answer: (url: string) => Response | Promise<Response>) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { calls.push(String(url)); return answer(String(url)); }));
  return calls;
}

describe('the scenario library, read live', () => {
  beforeEach(() => forgetLibrary());
  afterEach(() => vi.unstubAllGlobals());

  it('reads the catalogue from the repository once, and finds a skill by the name it had before', async () => {
    const calls = github((url) => (url.endsWith('/catalog.json') ? new Response(bundled) : new Response('missing', { status: 404 })));
    const lib = await libraryCatalog();
    expect(lib.source).toBe('github');
    expect(lib.catalog.skills.length).toBe(catalog.skills.length);
    expect((await librarySkill(oldName))?.skill).toBe(newName);
    await libraryCatalog();
    expect(calls).toEqual([rawUrl('catalog.json')]);
  });

  it('answers from the last good copy, then the bundled one, when GitHub cannot be reached', async () => {
    github(() => new Response(bundled));
    await libraryCatalog();
    forgetLibrary();
    github(() => { throw new Error('offline'); });
    expect((await libraryCatalog()).source).toBe('store');
    forgetLibrary();
    github(() => new Response('not json'));
    expect(['store', 'bundled']).toContain((await libraryCatalog()).source);
  });

  it('reads the published skill as text, fetching only the catalogue and the selected archive', async () => {
    const name = catalog.skills.find((s) => s.skill !== newName)!.skill;
    const archive = await new JSZip().file('SKILL.md', '# Instructions').file('notes.txt', 'Other').generateAsync({ type: 'arraybuffer' });
    const calls = github((url) => url.endsWith('/catalog.json') ? new Response(bundled) : new Response(archive));
    expect(await librarySkillText(name)).toBe('# Instructions');
    expect(await librarySkillText('unknown-skill')).toBeUndefined();
    expect(calls).toEqual([rawUrl('catalog.json'), rawUrl(`skills/${name}/${name}.zip`)]);
  });

  it('fetches only the files a skill folder holds, once, and by an old name too', async () => {
    const calls = github((url) => (url.endsWith('/catalog.json') ? new Response(bundled) : new Response(Buffer.from('PNG bytes'))));
    expect(await libraryFile(newName, 'secrets.txt')).toBeNull();
    expect(await libraryFile('no-such-skill', 'poster.png')).toBeNull();
    const poster = await libraryFile(oldName, 'poster.png');
    expect(poster?.mime).toBe('image/png');
    expect(poster?.bytes.toString()).toBe('PNG bytes');
    await libraryFile(newName, 'poster.png');
    expect(calls.filter((u) => u.endsWith('/poster.png'))).toEqual([rawUrl(`skills/${newName}/poster.png`)]);
    expect((await libraryFile(oldName, `${oldName}.zip`))?.mime).toBe('application/zip');
  });
});
