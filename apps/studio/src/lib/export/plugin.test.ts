import JSZip from 'jszip';
import { describe, expect, it, vi } from 'vitest';
import type { ServerRef, Workshop } from '../model';
import type { User } from '../identity/session';

let stored: Workshop;
vi.mock('../data', () => ({
  updateWorkshop: async (_user: unknown, _id: string, fn: (w: Workshop) => unknown) => fn(stored),
}));

import { tFor } from '../i18n/catalogs';
import { assemblePlugin, coworkPlugin, distinctSkills, serversUsed, type PackSkill } from './plugin';

const user = { partition: 'p_test', email: 'someone@contoso.com', name: 'Someone' } as unknown as User;

const server: ServerRef = {
  id: 'srv1', kind: 'demo', name: 'Larkfield Diligent Board Portal (Argus demo)', system: 'Diligent Boards', url: '', token: 'tok_abc',
  toolNames: ['get_board_pack', 'submit_paper'],
  tools: [
    { name: 'get_board_pack', description: 'Get a board pack.', inputSchema: { type: 'object', properties: { id: { type: 'string' } } }, readOnly: true },
    { name: 'submit_paper', description: 'Submit a paper.', inputSchema: { type: 'object', properties: {} }, readOnly: false },
  ] as ServerRef['tools'],
  createdAt: new Date().toISOString(),
};

const skill = (name: string, body: string): PackSkill => ({
  ref: { id: `k_${name}`, name, title: name, target: 'cowork', version: 1, updatedAt: new Date().toISOString() },
  files: [
    { path: 'SKILL.md', body: `---\nname: ${name}\ndescription: Test skill.\n---\n\n${body}\n` },
    { path: 'references/guide.md', body: '# Guide' },
    { path: 'dev/eval-cases.md', body: '# Cases' },
  ],
});

async function build(skills: PackSkill[], servers: ServerRef[]) {
  stored = { id: 'w1', context: { customer: 'Larkfield', process: 'Board papers' }, servers, skills: skills.map((s) => s.ref) } as unknown as Workshop;
  process.env.STUDIO_PUBLIC_URL = 'https://studio.example.com';
  const { zip } = await coworkPlugin(user, stored, skills);
  const archive = await JSZip.loadAsync(zip);
  const manifest = JSON.parse(await archive.file('manifest.json')!.async('string'));
  return { archive, manifest };
}

const inZip = (archive: JSZip, path: string) => Boolean(archive.file(path.replace(/^\.\//, '')));

describe('cowork plugin package', () => {
  it('contains every file the manifest references', async () => {
    const { archive, manifest } = await build([skill('draft-paper', 'Call get_board_pack, then submit_paper.')], [server]);
    expect(inZip(archive, manifest.icons.color)).toBe(true);
    expect(inZip(archive, manifest.icons.outline)).toBe(true);
    for (const s of manifest.agentSkills) expect(inZip(archive, `${s.folder}/SKILL.md`)).toBe(true);
    expect(manifest.agentConnectors).toHaveLength(1);
    for (const c of manifest.agentConnectors) {
      const file = c.toolSource.remoteMcpServer.mcpToolDescription?.file;
      if (file) expect(inZip(archive, file)).toBe(true);
    }
  });

  it('declares connectors as URL-only on manifest 1.29 with the demo endpoint', async () => {
    const { manifest } = await build([skill('draft-paper', 'Call get_board_pack.')], [server]);
    expect(manifest.manifestVersion).toBe('1.29');
    expect(manifest.$schema).toContain('/v1.29/');
    const remote = manifest.agentConnectors[0].toolSource.remoteMcpServer;
    expect(remote.mcpServerUrl).toMatch(/^https:\/\/studio\.example\.com\//);
    expect(remote.mcpToolDescription).toBeUndefined();
    expect(remote.authorization).toEqual({ type: 'None' });
  });

  it('ships no tool description files and keeps connector ids unique', async () => {
    const twin = { ...server, id: 'srv2', token: 'tok_def' };
    const { archive, manifest } = await build([skill('draft-paper', 'Call get_board_pack.')], [server, twin]);
    expect(archive.file(/^tools\//)).toHaveLength(0);
    const ids = manifest.agentConnectors.map((c: { id: string }) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('leaves out connectors the skills never call', async () => {
    const { manifest } = await build([skill('draft-paper', 'Write the paper from the notes.')], [server]);
    expect(manifest.agentConnectors).toBeUndefined();
  });

  it('keeps connector ids ASCII for names in any script and writes descriptions in the chosen language', async () => {
    const named = { ...server, name: '取締役会ポータル（デモ）' };
    stored = { id: 'w1', context: { customer: '野村', process: '取締役会資料' }, servers: [named], skills: [] } as unknown as Workshop;
    const skills = [skill('draft-paper', 'Call get_board_pack.')];
    const { zip, fileName } = await coworkPlugin(user, stored, skills, { locale: 'fr-FR' });
    const manifest = JSON.parse(await (await JSZip.loadAsync(zip)).file('manifest.json')!.async('string'));
    expect(manifest.agentConnectors[0].id).toBe('diligent-boards');
    expect(manifest.agentConnectors[0].displayName).toBe('取締役会ポータル（デモ）');
    expect(manifest.agentConnectors[0].description).toBe(tFor('fr-FR')('export.demoConnector', { system: 'Diligent Boards' }));
    expect(fileName).toMatch(/^野村-取締役会資料-\d+\.\d+\.\d+\.zip$/);
  });

  it('ships the eval cases under dev/ and raises the patch version on every download', async () => {
    const skills = [skill('draft-paper', 'Call get_board_pack.')];
    stored = { id: 'w1', context: { customer: 'Larkfield', process: 'Board papers' }, servers: [server], skills: skills.map((s) => s.ref) } as unknown as Workshop;
    const first = await coworkPlugin(user, stored, skills);
    const second = await coworkPlugin(user, stored, skills);
    const archive = await JSZip.loadAsync(first.zip);
    expect(inZip(archive, 'dev/draft-paper/eval-cases.md')).toBe(true);
    expect(inZip(archive, 'skills/draft-paper/references/guide.md')).toBe(true);
    expect(inZip(archive, 'skills/draft-paper/dev/eval-cases.md')).toBe(false);
    expect(first.fileName).toBe('larkfield-board-papers-1.0.0.zip');
    expect(second.fileName).toBe('larkfield-board-papers-1.0.1.zip');
    expect(JSON.parse(await (await JSZip.loadAsync(second.zip)).file('manifest.json')!.async('string')).version).toBe('1.0.1');
    expect(stored.plugin).toMatchObject({ version: '1.0.1' });
  });

  it('does not silently cut skills or connectors from a plugin that exceeds the limits', async () => {
    const skills = Array.from({ length: 21 }, (_, n) => skill(`skill-${String(n + 1).padStart(2, '0')}`, `Call tool_${n + 1}.`));
    const servers = Array.from({ length: 11 }, (_, n) => ({ ...server, id: `srv${n}`, name: `Service ${n + 1}`, token: `tok_${n}`, toolNames: [`tool_${n + 1}`] }));
    await expect(build(skills, servers)).rejects.toThrow('More than 20 skills');
    await expect(build(skills.slice(0, 20), servers)).rejects.toThrow('More than 10 connectors');
    expect(stored.plugin).toBeUndefined();
  });

  it('carries an Autopilot’s skill with its profile, beside the Cowork skills, and leaves an Office app skill out', async () => {
    const autopilot = skill('clear-queue', 'Runs every weekday morning.');
    autopilot.ref.target = 'autopilot';
    autopilot.files.push({ path: 'autopilot.md', body: '# Autopilot profile' });
    const office = skill('review-paper', 'Reviews the open paper.');
    office.ref.target = 'app';
    const { archive, manifest } = await build([skill('draft-paper', 'Drafts the paper.'), autopilot, office], []);
    expect(manifest.agentSkills.map((s: { folder: string }) => s.folder).sort()).toEqual(['./skills/clear-queue', './skills/draft-paper']);
    expect(inZip(archive, 'skills/clear-queue/autopilot.md')).toBe(true);
    expect(archive.file(/^skills\/review-paper\//)).toHaveLength(0);
  });

  it('keeps the latest of two skills forged under one name', () => {
    const old = skill('draft-paper', 'Old.');
    old.ref.updatedAt = '2000-01-01T00:00:00.000Z';
    const latest: PackSkill = { ...skill('draft-paper', 'New.'), ref: { ...old.ref, id: 'k_latest', updatedAt: '2999-01-01T00:00:00.000Z' } };
    const other = skill('triage-claims', 'Other.');
    expect(distinctSkills([latest, old, other]).map((s) => s.ref.id)).toEqual(['k_latest', 'k_triage-claims']);
  });

  it('can leave the eval cases out of a package, and out of what decides the connectors', () => {
    const w = { context: { customer: 'Larkfield', process: 'Board papers' }, servers: [server] } as unknown as Workshop;
    const evalOnly: PackSkill = { ...skill('draft-paper', 'Write the paper.'), files: [{ path: 'SKILL.md', body: '---\nname: draft-paper\ndescription: Test skill.\n---\n\nWrite the paper.\n' }, { path: 'dev/eval-cases.md', body: 'Expect submit_paper to be called.' }] };
    const parts = { workshop: w, skills: [evalOnly], servers: [], id: 'plugin-id', version: '1.0.0', name: 'Board papers' };
    expect(assemblePlugin(parts).files.map((f) => f.path)).toContain('dev/draft-paper/eval-cases.md');
    expect(assemblePlugin({ ...parts, dev: false }).files.map((f) => f.path).filter((p) => p.startsWith('dev/'))).toEqual([]);
    expect(serversUsed(w, [evalOnly])).toEqual([server]);
    expect(serversUsed(w, [evalOnly], false)).toEqual([]);
  });
});
