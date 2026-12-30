import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mcpConfig } from './config';
import { b64, call, evidenceBatch, job, newKeys, ok, personToken, prepareEnvironment, serveJwks, userOf } from './testing';

prepareEnvironment();
const keys = newKeys();
const t = personToken(keys, 'cowork-importer');

beforeAll(async () => {
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterAll(() => vi.unstubAllGlobals());

const skillMd = (name: string, title: string) =>
  `---\nname: ${name}\ndescription: Prepares the supplier pack as the team agreed with the customer. Use when asked "prepare the supplier pack".\n---\n\n# ${title}\n\nRead [the rules](references/rules.md) first.\n`;
async function zipOf(files: Record<string, string>): Promise<string> {
  const zip = new JSZip();
  for (const [path, body] of Object.entries(files)) zip.file(path, body);
  return b64(await zip.generateAsync({ type: 'nodebuffer' }));
}
const skillsOf = async (workshopId: string) => {
  const { getWorkshop } = await import('../data');
  return (await getWorkshop(await userOf('cowork-importer'), workshopId)).skills;
};

describe('contract 2.15.0: skills built with the customer in Cowork', () => {
  let workshopId = '';
  let forged = { skill_id: '', name: '', version: 0, suggestion_id: '' };

  beforeAll(async () => {
    const proc = await ok(t, 'create_customer_process', { customer_name: 'Kestrel Bank (import test)', process_name: 'Supplier onboarding' });
    workshopId = (await ok(t, 'create_workshop', { process_id: proc.process_id, title: 'Working session' })).workshop_id;
    await ok(t, 'add_evidence', { workshop_id: workshopId, items: await evidenceBatch() });
    expect((await job(t, 'analyse_workshop', { workshop_id: workshopId, depth: 'full' })).status).toBe('succeeded');
    const done = await job(t, 'forge_skills', { workshop_id: workshopId });
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    forged = done.result.forged[0];
  }, 300_000);

  it('imports a plugin: a new version of the skill with the same name, a new skill, and what a skill cannot carry left out', async () => {
    const r = await ok(t, 'import_skills', {
      workshop_id: workshopId, file_name: 'kestrel-plugin.zip', moment: 'workshop_2',
      file: await zipOf({
        'manifest.json': JSON.stringify({ manifestVersion: '1.29', agentSkills: [] }),
        '.mcp.json': JSON.stringify({ mcpServers: { crm: { url: 'https://crm.example.com/mcp' } } }),
        [`skills/${forged.name}/SKILL.md`]: skillMd(forged.name, 'Supplier pack, as built with the customer'),
        [`skills/${forged.name}/references/rules.md`]: '# Rules\r\n\r\nEvery supplier has an owner.\r\n',
        [`skills/${forged.name}/scripts/app.js`]: 'console.log("not allowed");',
        'skills/supplier-call-notes/SKILL.md': skillMd('supplier-call-notes', 'Supplier call notes'),
        'skills/supplier-call-notes/references/rules.md': '# Rules\n',
      }),
    });
    const again = r.imported.find((i: { name: string }) => i.name === forged.name);
    expect(again).toMatchObject({ skill_id: forged.skill_id, title: 'Supplier pack, as built with the customer', version: forged.version + 1, created: false, files: expect.any(Number) });
    expect(r.imported.find((i: { name: string }) => i.name === 'supplier-call-notes')).toMatchObject({ created: true, version: 1, title: 'Supplier call notes', check: { errors: expect.any(Number), warnings: expect.any(Number) } });
    expect(r.skipped).toEqual(expect.arrayContaining([
      { path: '.mcp.json', reason: expect.stringContaining('connectors are not imported') },
      { path: `skills/${forged.name}/scripts/app.js`, reason: expect.stringContaining('.css or .js') },
    ]));
    expect(r.skipped).toHaveLength(2);
    expect(r.web_url).toContain(`/w/${workshopId}`);
    const skill = (await skillsOf(workshopId)).find((k) => k.id === forged.skill_id);
    expect(skill?.imported).toEqual(expect.any(String));

    // The evidence the analysis reads: one document with each skill's SKILL.md, at the moment it comes from.
    const view = await ok(t, 'get_workshop', { workshop_id: workshopId, include: ['evidence'] });
    expect(view.evidence.find((e: { evidence_id: string }) => e.evidence_id === r.evidence_id)).toMatchObject({ file_name: 'kestrel-plugin - skills built in Cowork.md', moment: 'workshop_2' });
  });

  it('keeps an imported skill when the demo is updated, and forges the others again', { timeout: 300_000 }, async () => {
    const before = (await skillsOf(workshopId)).find((k) => k.id === forged.skill_id)!;
    const done = await job(t, 'forge_skills', { workshop_id: workshopId });
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    expect(done.result.kept).toEqual([{ suggestion_id: forged.suggestion_id, skill_id: forged.skill_id, name: forged.name, reason: expect.stringMatching(/^Imported from Cowork on \d{4}-\d{2}-\d{2}: kept as it is\./) }]);
    expect(done.result.forged.map((f: { skill_id: string }) => f.skill_id)).not.toContain(forged.skill_id);
    expect((await skillsOf(workshopId)).find((k) => k.id === forged.skill_id)?.version).toBe(before.version);
  });

  it('refuses a file without a skill, saying what a skill is', async () => {
    const r = await call(t, 'import_skills', { workshop_id: workshopId, file: await zipOf({ 'README.md': '# Notes\n' }), file_name: 'notes.zip' });
    expect(r.isError).toBe(true);
    expect(r.structuredContent.error).toMatchObject({ code: 'FILE_REJECTED', message: 'No skills found: a skill is a folder with a SKILL.md.' });
  });
});
