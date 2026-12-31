import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createCustomer, createProcess, createWorkshop, getWorkshop, keys, updateWorkshop } from '../data';
import { tFor } from '../i18n/catalogs';
import { partitionOf, type User } from '../identity/session';
import { demoUrl, newToken, readDemoServer, revokeDemoServer, saveDemoServer, toolSummary } from '../mcp/servers';
import type { DemoTool } from '../mcp/types';
import type { ServerRef, SkillFile } from '../model';
import { putJson } from '../store';
import { coworkPlugin, loadSkills, pluginId, type PackSkill } from './plugin';
import {
  FOUND, buildScenarioPlugin, checkWebSelection, contactDetails, defaultTaskFinder, scanInternalIdentifiers, type Identifiers, type ScenarioPluginInput } from './scenario';
import { withoutContacts } from './contacts';

// Real storage in a folder of its own; the store is created on first use.
process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-scenario-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.test';
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const DAY = 86_400_000;
const at = new Date().toISOString();
const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });

const tool: DemoTool = {
  name: 'search_claims', description: 'Search claims.', readOnly: true,
  inputSchema: { type: 'object', properties: { text: { type: 'string', description: 'Words to find' } } },
  op: { kind: 'search', collection: 'claims', text: ['summary'] }, example: { text: 'water' },
};

/** A forged skill held in memory: the exporter takes skills as data, so the rule tests need no storage. */
const pack = (name: string, body = 'Call search_claims, then answer the handler.', extra: SkillFile[] = [], description = 'Use when a handler asks about a claim.'): PackSkill => ({
  ref: { id: `k_${name}`, name, title: name, target: 'cowork', version: 1, updatedAt: at },
  files: [{ path: 'SKILL.md', body: `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n\n${body}\n` }, ...extra],
});
const triage = () => pack('triage-claims', 'Call search_claims, then read [the rules](references/rules.md).', [
  { path: 'references/rules.md', body: '# Rules\nRoute claims over £5,000 to a senior handler.' },
  { path: 'dev/eval-cases.md', body: '# Cases' },
]);
/** A skill whose SKILL.md names itself `declared` while its record is called `recorded`. */
const named = (recorded: string, declared: string): PackSkill => ({ ...pack(recorded), files: [{ path: 'SKILL.md', body: `---\nname: ${declared}\ndescription: Use when asked.\n---\n\n# Skill\n` }] });

/** A demo server in storage, and the workshop's record of it. */
async function host(user: User, workshopId: string, options: { name?: string; toolName?: string; days?: number; id?: string } = {}) {
  const { name = 'ClaimsHub (demo)', toolName = 'search_claims', days = 30, id = 'm_1' } = options;
  const token = newToken();
  const expiresAt = new Date(Date.now() + days * DAY).toISOString();
  const demoTool: DemoTool = { ...tool, name: toolName };
  const system = name.split(' ')[0];
  await saveDemoServer({ token, partition: user.partition, workshopId, name, system, description: `${system} data.`, createdAt: at, expiresAt, tools: [demoTool], seed: {}, data: {}, calls: 0 });
  const ref: ServerRef = { id, kind: 'demo', name, system, url: demoUrl(token), token, toolNames: [toolName], tools: [toolSummary(demoTool)], createdAt: at, expiresAt };
  return { token, ref, expiresAt };
}

/** A server someone connected themselves: no demo token. */
const connected = (n: number, url = `https://partner.example.org/mcp/${n}`): ServerRef => ({ id: `x_${n}`, kind: 'connected', name: `Partner service ${n}`, url, toolNames: [`partner_tool_${n}`], createdAt: at });

let people = 0;
/** A stored workshop with one forged skill (read back from storage) and one running demo server. */
async function setup(options: { days?: number; skills?: PackSkill[] } = {}) {
  const user = person(`tenant:scenario-${++people}`);
  const customer = await createCustomer(user, 'Contoso Bank');
  const proc = await createProcess(user, customer.id, 'Claims triage');
  const created = await createWorkshop(user, proc.id, 'Claims workshop');
  const stored = options.skills ?? [triage()];
  const hub = await host(user, created.id, { days: options.days });
  for (const s of stored) await putJson(keys.skillVersion(user, created.id, s.ref.id, 1), { files: s.files, createdAt: at, note: 'Test' });
  await updateWorkshop(user, created.id, (w) => { w.skills = stored.map((s) => s.ref); w.servers = [hub.ref]; });
  const workshop = await getWorkshop(user, created.id);
  return { user, workshop, token: hub.token, expiresAt: hub.expiresAt, skills: await loadSkills(user, workshop, []) };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const request = (s: Setup, extra: Partial<ScenarioPluginInput> = {}): ScenarioPluginInput => ({
  user: s.user, workshop: s.workshop, skills: s.skills, version: '1.0.0', audience: 'customer', includeConnectors: true, includeTaskFinder: true, buildTag: 'RS-ABC234', ...extra,
});

async function open(zip: Buffer) {
  const archive = await JSZip.loadAsync(zip);
  const names = Object.keys(archive.files).filter((n) => !archive.files[n].dir).sort();
  const text = (name: string) => archive.file(name)!.async('string');
  const bytes = (name: string) => archive.file(name)!.async('nodebuffer');
  return { names, text, bytes, json: async (name: string) => JSON.parse(await text(name)) };
}

const finderText = (name = 'my-finder', body = 'Ask three short questions.') => `---\nname: ${name}\ndescription: Use when the team wants to pick a first Cowork task.\n---\n\n# My finder\n\n${body}\n`;

it('checks a web selection against the current package and hosted connector without reserving a version', async () => {
  const { user, workshop, token, skills } = await setup();
  expect((await checkWebSelection(workshop, skills)).passed).toBe(true);
  expect((await checkWebSelection(workshop, [...skills, ...skills])).passed).toBe(false);
  await revokeDemoServer(token);
  const failed = await checkWebSelection(workshop, skills);
  expect(failed.passed).toBe(false);
  expect(failed.errors).toContain('Connector ClaimsHub (demo) points to a demo server that is not running.');
  expect((await getWorkshop(user, workshop.id)).plugin).toBeUndefined();
});

describe('a customer scenario plugin', () => {
  it('carries the task finder, the installation notes and a build record of four fields', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { version: '2.1.0', buildTag: 'RS-K3Q7MZ', displayName: 'A banking organisation: claims triage' }));
    expect(out.fileName).toBe('a-banking-organisation-claims-triage-2.1.0 (RS-K3Q7MZ).zip');
    expect(out.validation).toEqual({ passed: true, customer_safe: true, errors: [], warnings: [] });

    const zip = await open(out.zip);
    // No dev/ files: the evaluation cases are internal QA.
    expect(zip.names).toEqual([
      'README-INSTALL.md', 'color.png', 'manifest.json', 'outline.png', 'rs-build.json',
      'skills/cowork-task-finder/SKILL.md', 'skills/triage-claims/SKILL.md', 'skills/triage-claims/references/rules.md',
    ]);
    expect(await zip.text('skills/cowork-task-finder/SKILL.md')).toBe(defaultTaskFinder());

    const manifest = await zip.json('manifest.json');
    expect(manifest).toMatchObject({ manifestVersion: '1.29', version: '2.1.0', id: pluginId(s.user.partition, s.workshop.id), name: { full: 'A banking organisation: claims triage' } });
    expect(manifest.agentSkills).toEqual([{ folder: './skills/triage-claims' }, { folder: './skills/cowork-task-finder' }]);
    expect(manifest.agentConnectors).toHaveLength(1);
    // Every file the manifest references is in the package.
    for (const icon of [manifest.icons.color, manifest.icons.outline]) expect(zip.names).toContain(icon);
    for (const { folder } of manifest.agentSkills) expect(zip.names).toContain(`${folder.replace(/^\.\//, '')}/SKILL.md`);

    const build = await zip.json('rs-build.json');
    expect(Object.keys(build)).toEqual(['build_tag', 'version', 'synthetic_data', 'created_at']);
    expect(build).toMatchObject({ build_tag: 'RS-K3Q7MZ', version: '2.1.0', synthetic_data: true });
    expect(Math.abs(Date.parse(build.created_at) - Date.now())).toBeLessThan(60_000);

    const notes = await zip.text('README-INSTALL.md');
    expect(notes).toContain('RS-K3Q7MZ');
    expect(notes).toMatch(/Customize, then Plugins, then Upload/);
    expect(notes).toMatch(/Choose who can use the plugin/);
    expect(notes).toMatch(/Remove the plugin when the trial ends/);
    expect(notes).toMatch(/1 demonstration server on the Reimagination Studio that made this plugin/);
    expect(notes).toMatch(/synthetic data only and stops when the trial period ends/);

    // The workshop remembers the plugin: its own id, the version and the name.
    expect((await getWorkshop(s.user, s.workshop.id)).plugin).toEqual({ id: pluginId(s.user.partition, s.workshop.id), version: '2.1.0', name: 'A banking organisation: claims triage' });
  });

  it('lists the connectors with the hosted server each points at and when it expires', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s));
    expect(out.connectors).toEqual([{ id: 'claimshub-demo', url: `https://studio.test/mcp/${s.token}`, authorization: 'None', expires_at: s.expiresAt, server_ref_id: 'm_1' }]);
    expect((await open(out.zip)).names).toContain('README-INSTALL.md');
  });

  it('says how many demonstration servers it calls, and when it works from files only', async () => {
    const s = await setup({ skills: [pack('triage-claims', 'Call search_claims, then get_policy.')] });
    const policy = await host(s.user, s.workshop.id, { name: 'PolicyHub (demo)', toolName: 'get_policy', id: 'm_2' });
    const two = { ...s.workshop, servers: [...s.workshop.servers, policy.ref] };
    const both = await open((await buildScenarioPlugin(request(s, { workshop: two }))).zip);
    expect(await both.text('README-INSTALL.md')).toMatch(/It calls 2 demonstration servers on the Reimagination Studio that made this plugin\. The servers hold synthetic data only and stop when the trial period ends\./);
    expect((await both.json('manifest.json')).agentConnectors.map((c: { id: string }) => c.id)).toEqual(['claimshub-demo', 'policyhub-demo']);

    const files = await buildScenarioPlugin(request(s, { skills: [pack('write-paper', 'Write the paper from the notes.')] }));
    expect(files.connectors).toEqual([]);
    expect(files.validation).toEqual({ passed: true, customer_safe: true, errors: [], warnings: ['No connectors: the skills work from files.'] });
    expect(await (await open(files.zip)).text('README-INSTALL.md')).toMatch(/It works from files only and calls no external service\./);
  });

  it('leaves out the agent connectors when asked', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { includeConnectors: false }));
    const zip = await open(out.zip);
    expect((await zip.json('manifest.json')).agentConnectors).toBeUndefined();
    expect(out.connectors).toEqual([]);
    expect(out.validation.warnings).toEqual(['No connectors: the skills work from files.']);
    expect(await zip.text('README-INSTALL.md')).toMatch(/works from files only/);
  });

  it('keeps the internal identifiers out of the build record even when it is given them', async () => {
    const s = await setup();
    const identifiers: Identifiers = { tpid: 4242421, opportunityNumbers: ['7-ABCDEFGHIJ'], engagementHubId: 'EH-884213', msxAccountId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' };
    const out = await buildScenarioPlugin(request(s, { identifiers }));
    expect(out.validation).toMatchObject({ passed: true, customer_safe: true });
    const zip = await open(out.zip);
    expect(Object.keys(await zip.json('rs-build.json'))).toEqual(['build_tag', 'version', 'synthetic_data', 'created_at']);
    for (const name of zip.names.filter((n) => /\.(md|json)$/.test(n))) expect(await zip.text(name), name).not.toMatch(/4242421|7-ABCDEFGHIJ|EH-884213|0305e82c3301|"workshop_id"/);
  });

  it('writes the connector descriptions in the chosen language', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { locale: 'fr-FR' }));
    expect((await (await open(out.zip)).json('manifest.json')).agentConnectors[0].description).toBe(tFor('fr-FR')('export.demoConnector', { system: 'ClaimsHub' }));
  });

  it('names the plugin after the customer and the process unless told otherwise', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s));
    expect(out.fileName).toBe('contoso-bank-claims-triage-1.0.0 (RS-ABC234).zip');
    expect((await (await open(out.zip)).json('manifest.json')).name.full).toBe('Contoso Bank Claims triage');
    // The workshop's own plugin name is not changed when none is given.
    expect((await getWorkshop(s.user, s.workshop.id)).plugin?.name).toBeUndefined();
  });
});

describe('an internal scenario plugin', () => {
  it('keeps the evaluation files and records the identifiers in the build record', async () => {
    const s = await setup();
    const identifiers: Identifiers = { tpid: 4242421, opportunityNumbers: ['7-ABCDEFGHIJ', '7-KLMNOPQRST'], engagementHubId: 'EH-884213' };
    const out = await buildScenarioPlugin(request(s, { audience: 'internal', includeTaskFinder: false, identifiers }));
    expect(out.validation).toEqual({ passed: true, errors: [], warnings: [] });
    expect('customer_safe' in out.validation).toBe(false);

    const zip = await open(out.zip);
    expect(zip.names).toEqual(['color.png', 'dev/triage-claims/eval-cases.md', 'manifest.json', 'outline.png', 'rs-build.json', 'skills/triage-claims/SKILL.md', 'skills/triage-claims/references/rules.md']);
    const build = await zip.json('rs-build.json');
    expect(Object.keys(build)).toEqual(['build_tag', 'version', 'synthetic_data', 'created_at', 'workshop_id', 'tpid', 'msx_opportunity_numbers']);
    expect(build).toMatchObject({ build_tag: 'RS-ABC234', workshop_id: s.workshop.id, tpid: 4242421, msx_opportunity_numbers: ['7-ABCDEFGHIJ', '7-KLMNOPQRST'] });
  });

  it('leaves out of the build record whatever it is not given', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { audience: 'internal' }));
    const build = await (await open(out.zip)).json('rs-build.json');
    expect(Object.keys(build)).toEqual(['build_tag', 'version', 'synthetic_data', 'created_at', 'workshop_id']);
  });

  it('is the same plugin as the web export builds, plus the build record', async () => {
    const s = await setup();
    const web = await open((await coworkPlugin(s.user, s.workshop, s.skills)).zip);
    const scenario = await open((await buildScenarioPlugin(request(s, { audience: 'internal', includeTaskFinder: false }))).zip);
    expect(scenario.names).toEqual([...web.names, 'rs-build.json'].sort());
    expect(await scenario.json('manifest.json')).toEqual(await web.json('manifest.json'));
    for (const name of web.names) expect((await scenario.bytes(name)).equals(await web.bytes(name)), name).toBe(true);
  });

  it('builds the same manifest every time for the same workshop', async () => {
    const s = await setup();
    const first = await open((await buildScenarioPlugin(request(s))).zip);
    const second = await open((await buildScenarioPlugin(request(s))).zip);
    expect(await second.json('manifest.json')).toEqual(await first.json('manifest.json'));
  });
});

describe('internal identifiers in a customer package', () => {
  const cases: [string, string, Identifiers, string][] = [
    ['an opportunity number', 'Quote 7-ABCDEFGHIJ in the pack.', {}, FOUND.opportunity],
    ['the account number', 'Account 4242421 is the customer.', { tpid: 4242421 }, FOUND.tpid],
    ['the CRM account ID (in either case)', 'CRM account 3f2504e0-4f89-41d3-9a0c-0305e82c3301.', { msxAccountId: '3F2504E0-4F89-41D3-9A0C-0305E82C3301' }, FOUND.account],
    ['the engagement ID', 'Hub record EH-884213.', { engagementHubId: 'EH-884213' }, FOUND.hub],
    ['an email address', 'Ask jo.bloggs@contoso.com for the pack.', {}, FOUND.email],
    ['a telephone number', 'Call +44 20 7946 0000 to confirm.', {}, FOUND.phone],
  ];

  it.each(cases)('%s hidden in a skill fails a customer export, and not an internal one', async (_what, sentence, identifiers, finding) => {
    const s = await setup();
    const skills = [pack('triage-claims', `Call search_claims. ${sentence}`)];
    const customer = await buildScenarioPlugin(request(s, { skills, identifiers }));
    expect(customer.validation).toEqual({ passed: false, customer_safe: false, errors: [`The customer package contains ${finding}.`], warnings: [] });

    const internal = await buildScenarioPlugin(request(s, { skills, identifiers, audience: 'internal', includeTaskFinder: false }));
    expect(internal.validation).toEqual({ passed: true, errors: [], warnings: [] });
    expect(await (await open(internal.zip)).text('skills/triage-claims/SKILL.md')).toContain(sentence);
  });

  it('reports every kind once, however often it appears', async () => {
    const s = await setup();
    const skills = [pack('triage-claims', 'Call search_claims. Mail a@contoso.com, b@contoso.com or c@contoso.com about 7-ABCDEFGHIJ and 7-KLMNOPQRST, account 4242421.')];
    const out = await buildScenarioPlugin(request(s, { skills, identifiers: { tpid: 4242421 } }));
    expect(out.validation.errors).toEqual([
      `The customer package contains ${FOUND.opportunity}.`, `The customer package contains ${FOUND.tpid}.`, 'The customer package contains an email address.',
    ]);
  });

  it.each(['references/notes.md', 'references/data.json', 'references/people.csv', 'references/page.html', 'scripts/run.py'])('looks inside %s too', async (file) => {
    const s = await setup();
    const skills = [pack('triage-claims', `Call search_claims, then open [it](${file}).`, [{ path: file, body: 'owner,jo.bloggs@contoso.com' }])];
    const out = await buildScenarioPlugin(request(s, { skills }));
    expect(out.validation.errors).toEqual(['The customer package contains an email address.']);
  });

  it('looks at file names too, binary assets included', async () => {
    const s = await setup();
    const asset = `data:image/png;base64,${Buffer.from('logo').toString('base64')}`;
    const skills = [pack('triage-claims', 'Call search_claims, then use the logo.', [{ path: 'assets/logo 7-ABCDEFGHIJ.png', body: asset }, { path: 'references/notes for jo@contoso.com.md', body: '# Notes' }])];
    const out = await buildScenarioPlugin(request(s, { skills }));
    expect(out.validation.errors).toEqual([`The customer package contains ${FOUND.opportunity}.`, 'The customer package contains an email address.']);
  });

  it('does not read binary assets as text', async () => {
    const s = await setup();
    const asset = `data:image/png;base64,${Buffer.from('jo.bloggs@contoso.com +44 20 7946 0000 7-ABCDEFGHIJ').toString('base64')}`;
    const skills = [pack('triage-claims', 'Call search_claims, then use the logo in assets/logo.png.', [{ path: 'assets/logo.png', body: asset }])];
    const out = await buildScenarioPlugin(request(s, { skills }));
    expect(out.validation).toMatchObject({ passed: true, customer_safe: true });
    expect((await (await open(out.zip)).bytes('skills/triage-claims/assets/logo.png')).toString()).toContain('jo.bloggs@contoso.com');
  });

  it('ignores contact details inside a link but not an opportunity number inside one', async () => {
    const s = await setup();
    const link = pack('triage-claims', 'Call search_claims. Contact page: https://example.com/contact/jo@contoso.com and https://example.com/call/0207946000.');
    expect((await buildScenarioPlugin(request(s, { skills: [link] }))).validation).toMatchObject({ passed: true, customer_safe: true });
    const deep = pack('triage-claims', 'Call search_claims. Open https://crm.example.com/opportunity/7-ABCDEFGHIJ for the record.');
    expect((await buildScenarioPlugin(request(s, { skills: [deep] }))).validation.errors).toEqual([`The customer package contains ${FOUND.opportunity}.`]);
  });

  it('scans the task finder like any other skill', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { taskFinder: finderText('my-finder', 'Ask about 7-ABCDEFGHIJ.') }));
    expect(out.validation.errors).toEqual([`The customer package contains ${FOUND.opportunity}.`]);
  });
});

describe('the demo servers a plugin calls', () => {
  const states: [string, (s: Setup) => Promise<void>][] = [
    ['stopped', async (s) => saveDemoServer({ ...(await readDemoServer(s.token))!, revoked: true })],
    ['expired', async (s) => saveDemoServer({ ...(await readDemoServer(s.token))!, expiresAt: new Date(Date.now() - 1000).toISOString() })],
    ['gone', async (s) => revokeDemoServer(s.token)],
  ];

  it.each(states)('fail an export when the server is %s', async (_state, stop) => {
    for (const audience of ['customer', 'internal'] as const) {
      const s = await setup();
      await stop(s);
      const out = await buildScenarioPlugin(request(s, { audience, includeTaskFinder: false }));
      expect(out.validation.passed).toBe(false);
      expect(out.validation.errors).toEqual(['Connector ClaimsHub (demo) points to a demo server that is not running.']);
      expect(out.validation.customer_safe).toBe(audience === 'customer' ? true : undefined);
      // The package is still returned, with its report.
      expect(out.zip.length).toBeGreaterThan(0);
      expect(out.connectors.map((c) => c.server_ref_id)).toEqual(['m_1']);
    }
  });

  it('warn when the server expires within 14 days', async () => {
    const soon = await setup({ days: 10 });
    const out = await buildScenarioPlugin(request(soon));
    expect(out.validation).toEqual({ passed: true, customer_safe: true, errors: [], warnings: ['Demo server ClaimsHub (demo) expires within 14 days.'] });
    expect(out.connectors[0].expires_at).toBe(soon.expiresAt);

    expect((await buildScenarioPlugin(request(await setup({ days: 13 })))).validation.warnings).toHaveLength(1);
    expect((await buildScenarioPlugin(request(await setup({ days: 15 })))).validation.warnings).toEqual([]);
  });

  it('use the expiry of the hosted server, which hosting can extend', async () => {
    const s = await setup({ days: 5 });
    const extended = new Date(Date.now() + 60 * DAY).toISOString();
    await saveDemoServer({ ...(await readDemoServer(s.token))!, expiresAt: extended });
    const out = await buildScenarioPlugin(request(s));
    expect(out.validation.warnings).toEqual([]);
    expect(out.connectors[0].expires_at).toBe(extended);
  });

  it('may include a server someone connected, which is not ours to check', async () => {
    const s = await setup({ skills: [pack('triage-claims', 'Call partner_tool_1, and search_claims for the claim.')] });
    const only = await buildScenarioPlugin(request(s, { workshop: { ...s.workshop, servers: [connected(1)] } }));
    expect(only.validation).toEqual({ passed: true, customer_safe: true, errors: [], warnings: [] });
    expect(only.connectors).toEqual([{ id: 'partner-service-1', url: 'https://partner.example.org/mcp/1', authorization: 'None', server_ref_id: 'x_1' }]);
    expect(only.connectors[0]).not.toHaveProperty('expires_at');
    expect(await (await open(only.zip)).text('README-INSTALL.md')).toMatch(/It calls 1 MCP server that is not a demonstration server\./);

    const both = await buildScenarioPlugin(request(s, { workshop: { ...s.workshop, servers: [...s.workshop.servers, connected(1)] } }));
    expect(both.validation).toEqual({ passed: true, customer_safe: true, errors: [], warnings: [] });
    expect(both.connectors.map((c) => c.server_ref_id)).toEqual(['m_1', 'x_1']);
    const notes = await (await open(both.zip)).text('README-INSTALL.md');
    expect(notes).toMatch(/It calls 1 demonstration server on the Reimagination Studio that made this plugin\./);
    expect(notes).toMatch(/It also calls 1 other MCP server that is not a demonstration server\./);
  });

  it('carry a connected server\'s sign-in into the manifest, the install notes and the connector list, never a secret', async () => {
    const s = await setup({ skills: [pack('triage-claims', 'Call partner_tool_1 for the claim.')] });
    const signed = { ...connected(1), auth: { type: 'OAuthPluginVault' as const, referenceId: 'partner-oauth-7' } };
    const out = await buildScenarioPlugin(request(s, { workshop: { ...s.workshop, servers: [signed] } }));
    expect(out.validation.passed).toBe(true);
    expect(out.validation.warnings).toEqual(['Connector partner-service-1 signs in with OAuthPluginVault (reference ID partner-oauth-7): that registration must exist in the tenant where the plugin is installed.']);
    expect(out.connectors).toEqual([{ id: 'partner-service-1', url: 'https://partner.example.org/mcp/1', authorization: 'OAuthPluginVault', reference_id: 'partner-oauth-7', server_ref_id: 'x_1' }]);
    const zip = await open(out.zip);
    expect((await zip.json('manifest.json')).agentConnectors[0].toolSource.remoteMcpServer.authorization).toEqual({ type: 'OAuthPluginVault', referenceId: 'partner-oauth-7' });
    expect(await zip.text('README-INSTALL.md')).toMatch(/## Sign-in for its connectors[\s\S]*Partner service 1: OAuthPluginVault, reference ID `partner-oauth-7`/);
  });
});

describe('the Cowork upload rules', () => {
  const run = (s: Setup, skills: PackSkill[], extra: Partial<ScenarioPluginInput> = {}) => buildScenarioPlugin(request(s, { skills, audience: 'internal', includeTaskFinder: false, ...extra }));
  const NO_CONNECTORS = 'No connectors: the skills work from files.';

  it.each(['customer', 'internal'] as const)('allow at most 20 skills, and the package is not trimmed to fit (%s)', async (audience) => {
    const s = await setup();
    const skills = Array.from({ length: 21 }, (_, n) => pack(`skill-${String(n + 1).padStart(2, '0')}`, 'Write the paper from the notes.'));
    const out = await run(s, skills, { audience });
    expect(out.validation.passed).toBe(false);
    expect(out.validation.errors).toEqual(['More than 20 skills (21): Cowork allows 20.']);
    expect(out.validation.warnings).toEqual([NO_CONNECTORS]);
    const zip = await open(out.zip);
    expect((await zip.json('manifest.json')).agentSkills).toHaveLength(21);
    expect(zip.names.filter((n) => n.endsWith('/SKILL.md'))).toHaveLength(21);
    expect((await run(s, skills.slice(0, 20), { audience })).validation.passed).toBe(true);
  });

  it('counts the task finder among the 20', async () => {
    const s = await setup();
    const skills = Array.from({ length: 20 }, (_, n) => pack(`skill-${String(n + 1).padStart(2, '0')}`, 'Write the paper.'));
    const out = await run(s, skills, { includeTaskFinder: true });
    expect(out.validation.errors).toEqual(['More than 20 skills (21): Cowork allows 20.']);
  });

  it.each([['draft_paper', 'draft', 'draft'], ['Draft Paper', 'draft-paper', 'draft-paper']])('want a skill name in kebab-case that is also its folder: %s', async (declared, recorded, folder) => {
    const s = await setup();
    const out = await run(s, [named(recorded, declared)]);
    expect(out.validation.passed).toBe(false);
    expect(out.validation.errors).toEqual([`Skill name ${declared} is not kebab-case.`, `Skill folder ${folder} does not match the name ${declared} in its SKILL.md.`]);
  });

  it('want a SKILL.md with front matter that names the skill', async () => {
    const s = await setup();
    const bare: PackSkill = { ...pack('bare'), files: [{ path: 'SKILL.md', body: '# Bare\n\nNo front matter.\n' }] };
    const nameless: PackSkill = { ...pack('nameless'), files: [{ path: 'SKILL.md', body: '---\ndescription: Use when asked.\n---\n\n# Nameless\n' }] };
    const orphan: PackSkill = { ...pack('orphan'), files: [{ path: 'references/notes.md', body: '# Notes' }] };
    expect((await run(s, [bare])).validation.errors).toEqual(['The SKILL.md of bare has no readable front matter.']);
    expect((await run(s, [nameless])).validation.errors).toEqual(['The SKILL.md of nameless has no name in its front matter.']);
    expect((await run(s, [orphan])).validation.errors).toEqual(['Skill orphan has no SKILL.md.']);
  });

  it('want a description of at most 1,024 characters', async () => {
    const s = await setup();
    const long = await run(s, [pack('long-description', undefined, [], `Use when ${'x'.repeat(1091)}`)]);
    expect(long.validation.passed).toBe(false);
    expect(long.validation.errors).toEqual(['The description of skill long-description is longer than 1,024 characters (1100).']);
    const exact = await run(s, [pack('exact-description', undefined, [], `Use when ${'x'.repeat(1015)}`)]);
    expect(exact.validation.errors).toEqual([]);
    const missing = await run(s, [pack('no-description', undefined, [], '')]);
    expect(missing.validation.errors).toEqual(['Skill no-description has no description.']);
  });

  it('allow no more companion files than a skill can have', async () => {
    const s = await setup();
    const files = (n: number): SkillFile[] => Array.from({ length: n }, (_, k) => ({ path: `references/file-${String(k + 1).padStart(2, '0')}.md`, body: '# File' }));
    expect((await run(s, [pack('many-files', undefined, files(19))])).validation.errors).toEqual([]);
    const over = await run(s, [pack('many-files', undefined, files(20))]);
    expect(over.validation.errors).toEqual(['Skill many-files has 20 companion files; Cowork allows 19.']);
    // The evaluation cases sit outside the skill and do not count.
    expect((await run(s, [pack('many-files', undefined, [...files(19), { path: 'dev/eval-cases.md', body: '# Cases' }])])).validation.errors).toEqual([]);
  });

  it('allow at most 5 MB a file and 10 MB a skill', async () => {
    const s = await setup();
    const big = (path: string, bytes: number): SkillFile => ({ path, body: 'x'.repeat(bytes) });
    expect((await run(s, [pack('big-file', undefined, [big('references/big.md', 5 * 1024 * 1024)])])).validation.errors).toEqual([]);
    const file = await run(s, [pack('big-file', undefined, [big('references/big.md', 5 * 1024 * 1024 + 1)])]);
    expect(file.validation.errors).toEqual(['skills/big-file/references/big.md is larger than 5 MB.']);
    const skill = await run(s, [pack('big-skill', undefined, [big('references/a.md', 4 * 1024 * 1024), big('references/b.md', 4 * 1024 * 1024), big('references/c.md', 4 * 1024 * 1024)])]);
    expect(skill.validation.errors).toEqual(['Skill big-skill is larger than 10 MB.']);
  });

  it('allow a SKILL.md of at most 20,000 characters', async () => {
    const s = await setup();
    const out = await run(s, [pack('long-skill', 'x'.repeat(20_001))]);
    expect(out.validation.errors).toEqual([expect.stringMatching(/^The SKILL\.md of long-skill is 20,\d{3} characters; Cowork allows 20,000\.$/)]);
  });

  it('allow at most ten connectors, which are the servers the skills call', async () => {
    const s = await setup();
    const servers = Array.from({ length: 11 }, (_, n) => connected(n + 1));
    const calls = (n: number) => servers.slice(0, n).map((x) => x.toolNames[0]).join(', ');
    const eleven = await run(s, [pack('many-servers', `Call ${calls(11)}.`)], { workshop: { ...s.workshop, servers } });
    expect(eleven.validation.errors).toEqual(['More than 10 connectors (11): Cowork allows 10.']);
    expect(eleven.connectors).toHaveLength(11);
    const ten = await run(s, [pack('many-servers', `Call ${calls(10)}.`)], { workshop: { ...s.workshop, servers } });
    expect(ten.validation).toEqual({ passed: true, errors: [], warnings: [] });
  });

  it('want connectors on https', async () => {
    const s = await setup();
    const out = await run(s, [pack('plain-http', 'Call partner_tool_1.')], { workshop: { ...s.workshop, servers: [connected(1, 'http://partner.example.org/mcp/1')] } });
    expect(out.validation.passed).toBe(false);
    expect(out.validation.errors).toEqual(['Connector partner-service-1 does not use an https address.']);
  });

  it('accept plain http to this machine in a development Studio, with a warning, and never in a deployed one', async () => {
    const s = await setup();
    const local = { workshop: { ...s.workshop, servers: [connected(1, 'http://localhost:3000/mcp/1'), connected(2, 'http://127.0.0.1:3100/mcp/2'), connected(3, 'http://[::1]:3000/mcp/3')] } };
    const calls = 'Call partner_tool_1, partner_tool_2 and partner_tool_3.';
    const dev = await run(s, [pack('local-http', calls)], local);
    expect(dev.validation.passed, dev.validation.errors.join(' ')).toBe(true);
    expect(dev.validation.warnings).toEqual([1, 2, 3].map((n) => `Connector partner-service-${n} uses a local http address. Cowork needs https, so this package is for local testing only.`));

    // A look-alike host is not this machine, and a deployed Studio never serves one.
    const lookalike = await run(s, [pack('lookalike', 'Call partner_tool_1.')], { workshop: { ...s.workshop, servers: [connected(1, 'http://localhost.example.org/mcp/1')] } });
    expect(lookalike.validation.errors).toEqual(['Connector partner-service-1 does not use an https address.']);
    process.env.STUDIO_DEPLOYMENT = 'pilot';
    try {
      const deployed = await run(s, [pack('local-http', calls)], local);
      expect(deployed.validation.passed).toBe(false);
      expect(deployed.validation.errors).toHaveLength(3);
    } finally {
      delete process.env.STUDIO_DEPLOYMENT;
    }
  });
});

describe('the task finder', () => {
  it('is the Studio\'s own, read from its configuration', () => {
    const text = defaultTaskFinder();
    expect(text).toMatch(/^---\nname: cowork-task-finder\n/);
    expect(contactDetails(text)).toBeUndefined();
  });

  it('can come from the caller, and then replaces the default', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { taskFinder: finderText() }));
    const zip = await open(out.zip);
    expect(zip.names).toContain('skills/my-finder/SKILL.md');
    expect(zip.names).not.toContain('skills/cowork-task-finder/SKILL.md');
    expect(await zip.text('skills/my-finder/SKILL.md')).toBe(finderText());
    const manifest = await zip.json('manifest.json');
    expect(manifest.agentSkills).toEqual([{ folder: './skills/triage-claims' }, { folder: './skills/my-finder' }]);
    expect(manifest.description.short).toContain('My finder');
    expect(out.validation).toMatchObject({ passed: true, customer_safe: true });
  });

  it('is added when the caller supplies one, even without asking for the default', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { includeTaskFinder: false, taskFinder: finderText() }));
    expect((await open(out.zip)).names).toContain('skills/my-finder/SKILL.md');
    expect((await open((await buildScenarioPlugin(request(s, { includeTaskFinder: false }))).zip)).names.filter((n) => n.startsWith('skills/'))).toEqual(['skills/triage-claims/SKILL.md', 'skills/triage-claims/references/rules.md']);
  });

  it('is read without a byte order mark', async () => {
    const s = await setup();
    const out = await buildScenarioPlugin(request(s, { taskFinder: `\uFEFF${finderText()}` }));
    expect(await (await open(out.zip)).text('skills/my-finder/SKILL.md')).toBe(finderText());
  });

  it('is not added twice: a skill of the same name stays, with a warning', async () => {
    const s = await setup();
    const own = pack('cowork-task-finder', 'My own finder.');
    const out = await buildScenarioPlugin(request(s, { skills: [...s.skills, own] }));
    expect(out.validation).toEqual({ passed: true, customer_safe: true, errors: [], warnings: ['The task finder was not added because the plugin already has a skill named cowork-task-finder.'] });
    const zip = await open(out.zip);
    expect(zip.names.filter((n) => n.endsWith('cowork-task-finder/SKILL.md'))).toHaveLength(1);
    expect(await zip.text('skills/cowork-task-finder/SKILL.md')).toContain('My own finder.');
  });

  const header = '---\nname: finder\ndescription: Use when asked.\n---\n\n';
  const refused: [string, string, string][] = [
    ['has no front matter', '# Finder\n\nAsk questions.\n', 'needs front matter that names the skill'],
    ['has front matter without a name', '---\ndescription: Use when asked.\n---\n\n# Finder\n', 'needs front matter that names the skill'],
    ['has front matter that cannot be read', '---\nname: [unclosed\n---\n\n# Finder\n', 'needs front matter that names the skill'],
    ['has a name that is not kebab-case', '---\nname: Task Finder\ndescription: Use when asked.\n---\n', 'must use lower-case letters, digits and single hyphens'],
    ['is over 64 KB', `${header}${'x'.repeat(64 * 1024)}`, 'larger than 64 KB'],
    ['holds an email address', `${header}Write to jo.bloggs@contoso.com.`, 'It contains an email address'],
    ['holds a telephone number', `${header}Ring 020 7946 0958.`, 'It contains what looks like a telephone number'],
  ];

  it.each(refused)('is refused when it %s, and the workshop is left as it was', async (_why, text, message) => {
    const s = await setup();
    await expect(buildScenarioPlugin(request(s, { taskFinder: text }))).rejects.toThrow(message);
    expect((await getWorkshop(s.user, s.workshop.id)).plugin).toBeUndefined();
  });

  it('is refused for an internal export too', async () => {
    const s = await setup();
    await expect(buildScenarioPlugin(request(s, { audience: 'internal', taskFinder: `${header}Mail jo@contoso.com.` }))).rejects.toThrow('It contains an email address');
  });

  it('may hold links with numbers in them, and is accepted at exactly 64 KB', async () => {
    const s = await setup();
    expect((await buildScenarioPlugin(request(s, { taskFinder: `${header}See https://example.com/a/0207946000?by=jo@contoso.com.` }))).validation.errors).toEqual([]);
    const exact = `${header}${'x'.repeat(64 * 1024 - header.length)}`;
    expect(Buffer.byteLength(exact)).toBe(64 * 1024);
    // It ships, but Cowork's own limit on a SKILL.md still applies to it.
    const out = await buildScenarioPlugin(request(s, { taskFinder: exact }));
    expect(out.validation.errors).toEqual(['The SKILL.md of finder is 65,536 characters; Cowork allows 20,000.']);
  });
});

describe('asking for an export', () => {
  it('needs a skill, a version of three numbers and a build tag', async () => {
    const s = await setup();
    await expect(buildScenarioPlugin(request(s, { skills: [] }))).rejects.toThrow('Create at least one skill first.');
    for (const version of ['1.0', 'v1.0.0', '1.0.0-beta', '']) await expect(buildScenarioPlugin(request(s, { version }))).rejects.toThrow('The version must be three numbers');
    for (const buildTag of ['', 'RS-ABC23', 'RS-ABC2345', 'rs-ABC234', 'RS-ABC 34', 'XX-ABC234']) await expect(buildScenarioPlugin(request(s, { buildTag }))).rejects.toThrow('The build tag must look like RS-ABC234');
    expect((await getWorkshop(s.user, s.workshop.id)).plugin).toBeUndefined();
  });

  it('may come from a workshop that is not stored when it is for a customer, such as a library entry', async () => {
    const s = await setup();
    const library = { ...s.workshop, id: 'w_libraryentry1' };
    const out = await buildScenarioPlugin(request(s, { workshop: library, displayName: 'A banking organisation' }));
    expect(out.validation.passed).toBe(true);
    expect((await (await open(out.zip)).json('manifest.json')).id).toBe(pluginId(s.user.partition, 'w_libraryentry1'));
    await expect(buildScenarioPlugin(request(s, { workshop: library, audience: 'internal' }))).rejects.toThrow('Workshop not found.');
  });

  it('records each version the workshop is exported at, and keeps the plugin\'s id', async () => {
    const s = await setup();
    await buildScenarioPlugin(request(s, { version: '1.0.0', displayName: 'Claims plugin' }));
    await buildScenarioPlugin(request(s, { version: '1.2.0' }));
    expect((await getWorkshop(s.user, s.workshop.id)).plugin).toEqual({ id: pluginId(s.user.partition, s.workshop.id), version: '1.2.0', name: 'Claims plugin' });
  });

  it('is followed by the web export, which carries on from the recorded version', async () => {
    const s = await setup();
    await buildScenarioPlugin(request(s, { version: '3.4.5' }));
    expect((await coworkPlugin(s.user, s.workshop, s.skills)).fileName).toMatch(/-3\.4\.6\.zip$/);
  });
});

describe('scanInternalIdentifiers', () => {
  it('names each kind once, in a fixed order', () => {
    const text = 'Call +44 20 7946 0000 or jo@contoso.com about 7-ABCDEFGHIJ and 7-KLMNOPQRST for account 4242421, hub EH-1, CRM 3F2504E0-4F89-41D3-9A0C-0305E82C3301.';
    expect(scanInternalIdentifiers(text, { tpid: 4242421, engagementHubId: 'EH-1', msxAccountId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' })).toEqual([
      FOUND.opportunity, FOUND.tpid, FOUND.account, FOUND.hub, FOUND.email, FOUND.phone,
    ]);
  });

  it('finds nothing in ordinary text', () => {
    expect(scanInternalIdentifiers('Version 1.0.0 shipped on 2026-10-29 with 1,200,000 rows, 7-day trials and 7-elevenstores.', { tpid: 4242421 })).toEqual([]);
  });

  it('takes the account number as a whole word only', () => {
    expect(scanInternalIdentifiers('Reference 14242421 and Q4242421.', { tpid: 4242421 })).toEqual([]);
    expect(scanInternalIdentifiers('Account 4242421.', { tpid: 4242421 })).toEqual([FOUND.tpid]);
    expect(scanInternalIdentifiers('Account 4242421.', { tpid: 0 })).toEqual([]);
  });

  it('knows the opportunity numbers it is given, whatever they look like', () => {
    expect(scanInternalIdentifiers('See opp-12345 for it.', { opportunityNumbers: ['OPP-12345'] })).toEqual([FOUND.opportunity]);
    expect(scanInternalIdentifiers('See opp-12345 for it.', { opportunityNumbers: ['', '  '] })).toEqual([]);
  });

  it('ignores blank identifiers', () => {
    expect(scanInternalIdentifiers('Anything at all.', { msxAccountId: ' ', engagementHubId: '' })).toEqual([]);
  });

  it('looks past a link for contact details, but not for identifiers', () => {
    expect(scanInternalIdentifiers('https://example.com/c?e=jo@contoso.com&p=0207946000')).toEqual([]);
    expect(scanInternalIdentifiers('https://example.com/c?e=jo@contoso.com and jo@contoso.com')).toEqual(['an email address']);
    expect(scanInternalIdentifiers('https://example.com/accounts/4242421', { tpid: 4242421 })).toEqual([FOUND.tpid]);
  });

  it('does not take a GUID for a telephone number', () => {
    // This id, from the same recipe as a plugin's, reads as a telephone number to the plain check.
    const json = '{\n  "id": "b5bc741f-10be-52e8-a4e2-d0428092107b"\n}';
    expect(contactDetails(json)).toBeDefined();
    expect(scanInternalIdentifiers(json)).toEqual([]);
  });

  it('does not take the build record\'s date for a telephone number', () => {
    for (let n = 0; n < 400; n++) {
      const created_at = new Date(Date.UTC(2026, 0, 1 + n, n % 24, (n * 7) % 60, (n * 13) % 60, (n * 31) % 1000)).toISOString();
      expect(scanInternalIdentifiers(JSON.stringify({ created_at })), created_at).toEqual([]);
    }
  });
});

describe('contactDetails', () => {
  it.each(['Mail jo@contoso.com now', 'jo.bloggs+tag@sub.contoso.co.uk', 'mailto:someone@example.org'])('refuses the email address in "%s"', (text) => {
    expect(contactDetails(text)).toBe('It contains an email address. Name roles, never people.');
  });

  it.each(['Call +44 20 7946 0000', 'Call 020 7946 0958', 'Call 07700 900123', 'Call (425) 555-0100', 'Call 425-555-0100', 'Call 425.555.0100'])('refuses the telephone number in "%s"', (text) => {
    expect(contactDetails(text)).toBe('It contains what looks like a telephone number. Name roles, never people.');
  });

  it('names the email address first when there is both', () => {
    expect(contactDetails('jo@contoso.com or +44 20 7946 0000')).toBe('It contains an email address. Name roles, never people.');
  });

  it.each(['', 'Version 1.0.0', 'Invoice 2026-10-29', 'about 1,200,000 items', 'Order 0042', 'user at host dot com', 'a@b', 'a@b.c'])('lets "%s" through', (text) => {
    expect(contactDetails(text)).toBeUndefined();
  });

  it('answers at once on a long unbroken run of letters or digits', () => {
    for (const run of ['x', '1', '0', 'a.']) expect(contactDetails(run.repeat(2_000_000))).toBeUndefined();
  });
});

describe('withoutContacts', () => {
  const say = { email: '[email address]', phone: '[telephone number]' };

  it('replaces exactly what the customer check finds, so that what is left passes it', () => {
    const text = 'Mail jo.bloggs+ap@sub.contoso.co.uk, then ring +44 20 7946 0000 or (425) 555-0100; jo@contoso.com is copied. Account 4242421.';
    const r = withoutContacts(text, say);
    expect(r.text).toBe('Mail [email address], then ring [telephone number] or [telephone number]; [email address] is copied. Account 4242421.');
    expect(r.removed).toEqual({ email: 2, phone: 2 });
    // The account's identifiers are not contact details: they are still refused.
    expect(scanInternalIdentifiers(r.text, { tpid: 4242421 })).toEqual([FOUND.tpid]);
  });

  it('keeps links and GUIDs as the check passes them, and ordinary text as it is', () => {
    const text = 'See https://example.com/c?e=jo@contoso.com&p=0207946000 and plugin b5bc741f-10be-52e8-a4e2-d0428092107b, version 1.0.0 of 2026-10-29.';
    expect(withoutContacts(text, say)).toEqual({ text, removed: { email: 0, phone: 0 } });
    for (const plain of ['', 'a@b', 'a@b.c', '@contoso.com', 'Order 0042', 'about 1,200,000 items']) expect(withoutContacts(plain, say).text).toBe(plain);
  });

  it('answers at once on a long unbroken run of letters, digits or "@"', () => {
    for (const run of ['x', '1', '@', 'a@']) expect(withoutContacts(run.repeat(1_000_000), say).removed).toEqual({ email: 0, phone: 0 });
  });
});
