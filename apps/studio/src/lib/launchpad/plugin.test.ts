import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GET as pluginGET } from '@/app/launchpad/plugin/route';
import { middleware } from '@/middleware';
import { NextRequest } from 'next/server';
import { frontMatter } from '../forge/check';
import { unpackPlugin } from '../plugin-package';
import { launchpadPlugin } from './plugin';

describe('Launchpad for Cowork, as released', () => {
  const lp = launchpadPlugin();
  const files = async () => unpackPlugin(readFileSync(lp!.path));
  const text = (all: Awaited<ReturnType<typeof files>>) => all.filter((f) => /\.(md|json|py|html|txt)$/.test(f.path)).map((f) => f.bytes.toString('utf8'));

  it('is the newest launchpad-for-cowork-<version>.zip, a plugin whose manifest and skill say that version', async () => {
    expect(lp).toBeDefined();
    expect(lp!.file).toBe(`launchpad-for-cowork-${lp!.version}.zip`);
    const all = await files();
    const manifest = JSON.parse(all.find((f) => f.path === 'manifest.json')!.bytes.toString('utf8'));
    expect(manifest.name.short).toBe('Launchpad for Cowork');
    expect(manifest.version).toBe(lp!.version);
    expect(manifest.agentSkills.map((s: { folder: string }) => s.folder)).toContain('./skills/launchpad-for-cowork');
    const skill = all.find((f) => f.path === 'skills/launchpad-for-cowork/SKILL.md')!.bytes.toString('utf8');
    expect(frontMatter(skill).data!.name).toBe('launchpad-for-cowork');
    expect(skill).toContain(`version: "${lp!.version}"`);
  });

  it('has no connector and names no MCP server, so nothing a person reads leaves their tenant', async () => {
    const all = await files();
    const manifest = JSON.parse(all.find((f) => f.path === 'manifest.json')!.bytes.toString('utf8'));
    expect(manifest.agentConnectors ?? []).toEqual([]);
    for (const t of text(all)) expect(t).not.toMatch(/\/launchpad\/mcp|azurecontainerapps\.io|mcpServerUrl|remoteMcpServer/);
  });

  it('is the general release, fit for anyone: no organisation\'s settings and no email address', async () => {
    const all = await files();
    const settings = JSON.parse(all.find((f) => f.path.endsWith('/references/settings.json'))!.bytes.toString('utf8'));
    expect([settings.organisation, settings.register?.site_url, settings.register?.fallback_contact]).toEqual(['', '', '']);
    for (const t of text(all)) expect(t).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  });
});

describe('the public download', () => {
  it('lets organisations download the standalone plugin and returns 404 for retired clients without redirecting them to sign in', () => {
    const go = (path: string, method = 'GET') => middleware(new NextRequest(`https://studio.test${path}`, { method }));
    const deployed = process.env.STUDIO_DEPLOYMENT;
    process.env.STUDIO_DEPLOYMENT = '1';
    try {
      expect(go('/launchpad/plugin').headers.get('x-middleware-next')).toBe('1');
      for (const [path, method] of [['/launchpad/mcp', 'POST'], ['/launchpad/mcp', 'GET'], ['/launchpad/media/music/calm.opus', 'GET']]) {
        const res = go(path, method);
        expect(res.status, path).toBe(404);
        expect(res.headers.has('location')).toBe(false);
      }
      expect(go('/api/launchpad').status).toBe(401);
      expect(go('/api/tree').status).toBe(401);
    } finally {
      if (deployed === undefined) delete process.env.STUDIO_DEPLOYMENT; else process.env.STUDIO_DEPLOYMENT = deployed;
    }
  });

  it('serves the released zip unchanged', async () => {
    const lp = launchpadPlugin()!;
    const zip = await pluginGET();
    expect(zip.status).toBe(200);
    expect(zip.headers.get('content-type')).toBe('application/zip');
    expect(zip.headers.get('content-disposition')).toBe(`attachment; filename="${lp.file}"`);
    expect(zip.headers.get('x-launchpad-version')).toBe(lp.version);
    expect(Buffer.from(await zip.arrayBuffer()).equals(readFileSync(lp.path))).toBe(true);
  });
});
