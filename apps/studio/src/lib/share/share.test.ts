import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { beforeEach, describe, expect, it } from 'vitest';
import { compute, needsTerms, normaliseCase } from '../case';
import { createCustomer, getWorkshop, keys, readTree, updateWorkshop, createProcess, createWorkshop } from '../data';
import { deckBasis, deckFresh } from '../deck/basis';
import { addEvidence, evidenceBundle } from '../evidence';
import { factoryPack } from '../export/factory';
import { pluginId } from '../export/plugin';
import { readVersion } from '../forge';
import { partitionOf, type User } from '../identity/session';
import type { AppView } from '../mcp/apps';
import { demoUrl, newToken, readDemoServer, saveDemoServer, toolSummary, viewSummaries } from '../mcp/servers';
import type { DemoTool } from '../mcp/types';
import { putJson } from '../store';
import { PACK_LIMITS } from './format';
import { DAMAGED, fillWorkshop, NEWER, NOT_PACK, placeWorkshop, readPack, zipEntryCount, type Pack } from './import';
import { PACK_CHUNK } from './limits';
import { BUSY, clearUploads, INCOMPLETE, MAX_PARTS, stageChunk } from './staging';

// Real storage in a folder of its own; the store is created on first use.
process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-share-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.test';
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
const alex = person('tenant:alex'), blake = person('tenant:blake'), casey = person('tenant:casey');

const tools: DemoTool[] = [{
  name: 'search_claims', description: 'Search claims.', readOnly: true,
  inputSchema: { type: 'object', properties: { text: { type: 'string', description: 'Words to find' } } },
  op: { kind: 'search', collection: 'claims', text: ['summary'] }, example: { text: 'water' },
}];
const views: AppView[] = [{ id: 'claims-board', title: 'Claims to triage', purpose: 'present', tools: ['search_claims'], blocks: [{ kind: 'table', path: 'items', columns: [{ field: 'summary', label: 'Summary' }] }] }];
const skillFiles = [
  { path: 'SKILL.md', body: '---\nname: triage-claims\ndescription: "Triages claims. Use when someone asks to \\"triage today’s claims\\"."\n---\n\n# Triage claims\n\nRead [references/rules.md](references/rules.md).\n' },
  { path: 'references/rules.md', body: '# Rules\nOver £5,000 goes to a senior handler.' },
  { path: 'assets/logo.png', body: 'data:image/png;base64,iVBORw0KGgo=' },
];

/** Alex's workshop: evidence, a demo server that has been used, a connected server, a refined skill, answers and a deck story. */
async function alexWorkshop() {
  const c = await createCustomer(alex, 'Contoso Bank');
  const p = await createProcess(alex, c.id, 'Claims triage');
  const w = await createWorkshop(alex, p.id, 'Claims workshop', { notes: 'Said in the room: claims arrive by email.' });
  await addEvidence(alex, w.id, 'claims-rules.md', Buffer.from('# Rules\nRoute claims over £5,000 to a senior handler.'), 'From the ops lead');
  const volumes = await addEvidence(alex, w.id, 'volumes.csv', Buffer.from('month,claims\nJan,1200\nFeb,1310\n'), '', { purpose: 'input' });
  const token = newToken();
  const at = new Date().toISOString(), expiresAt = new Date(Date.now() + 86_400_000).toISOString();
  const seed = { claims: [{ id: 'CL-1', summary: 'Water damage', amount: 6200 }] };
  await saveDemoServer({
    token, partition: alex.partition, workshopId: w.id, name: 'ClaimsHub (demo)', system: 'ClaimsHub', description: 'Claims system.',
    createdAt: at, expiresAt, tools, seed, data: { claims: [...seed.claims, { id: 'CL-2', summary: 'Added in a demo', amount: 10 }] }, calls: 3,
    brand: { name: 'Contoso Bank', primary: '#004B87', accent: '#00A3E0', logoText: 'CB' }, views, locale: 'en-GB',
  });
  await putJson(keys.skillVersion(alex, w.id, 'k_source1', 3), { files: skillFiles, createdAt: at, note: 'Refined', model: 'test-model' });
  await updateWorkshop(alex, w.id, (x) => {
    Object.assign(x, {
      analysedAt: at, analysisModel: 'test-model', locale: 'en-GB',
      summary: { headline: 'Claims wait too long for triage.', bullets: ['Triage is manual.'], questions: [], builtins: ['SearchM365'] },
      questions: [{ id: 'q1', text: 'Baseline: how many claims a month?', affects: ['case'], answer: 'About 1,250.', answeredAt: at }],
      asIs: { lanes: [{ id: 'l1', label: 'Handler', kind: 'role' }], nodes: [{ id: 'n1', lane: 'l1', kind: 'step', label: 'Read the claim', x: 10, y: 20 }], edges: [], grid: true },
      case: { outcome: { name: 'Claim triaged right first time', unit: 'claim', definition: 'Routed to the right handler.' }, currency: 'GBP', drivers: [{ id: 'outcomes_per_month', label: 'Claims a month', group: 'volume', unit: 'per month', value: 1250, basis: 'input' }], notes: [] },
      suggestions: [{ id: 's1', name: 'triage-claims', title: 'Triage claims', job: 'Triage claims.', routing: 'cowork', triggers: ['triage today’s claims'], inputs: [], outputs: ['A triage list'], steps: [{ text: 'Search claims', uses: 'mcp', tool: 'search_claims' }], builtins: ['SearchM365'], tools: ['search_claims'] },
        { id: 's2', name: 'claims-control-centre', title: 'Claims control centre', job: 'An HTML control centre of open claims.', routing: 'cowork', triggers: [], inputs: [], outputs: [], steps: [], builtins: [], tools: [], origin: 'person', brief: 'An HTML control centre of open claims.', files: [volumes.id], fittedAt: at }],
      toolNeeds: [{ id: 'need1', system: 'ClaimsHub', why: 'Claims live there.', tools: [{ name: 'search_claims', description: 'Search claims.', readOnly: true }] }],
      servers: [
        { id: 'm_1', kind: 'demo', name: 'ClaimsHub (demo)', system: 'ClaimsHub', url: demoUrl(token), token, toolNames: ['search_claims'], tools: tools.map(toolSummary), views: viewSummaries(views), needId: 'need1', createdAt: at, expiresAt },
        { id: 'm_2', kind: 'connected', name: 'Partner MCP', url: 'https://mcp.partner.example/mcp', toolNames: ['lookup'], createdAt: at },
      ],
      skills: [{ id: 'k_source1', name: 'triage-claims', title: 'Triage claims', target: 'cowork', version: 3, contentVersion: 2, updatedAt: at, suggestionId: 's1' }],
      plugin: { id: 'source-plugin-id', version: '1.0.4', name: 'Contoso claims' },
    });
  });
  await updateWorkshop(alex, w.id, (x) => {
    x.deck = {
      title: 'Every claim to the right handler', subtitle: 'Handlers triage faster', problem: 'Triage waits', heard: [{ headline: 'Slow', detail: 'Manual triage' }],
      outcome: 'Right first time', todayTitle: 'Today', today: ['Manual'], agentTitle: 'With agent', withAgent: ['Search'], skills: [{ name: 'triage-claims', summary: 'Triage' }],
      demo: [{ title: 'Run it', shows: 'The list' }], next: [{ title: 'Pilot', detail: 'Four weeks' }], notes: { cover: 'Open with the promise.' },
      locale: 'en-GB', basis: deckBasis(x, 'en-GB'), createdAt: at,
    };
  });
  return { workshop: await getWorkshop(alex, w.id), token };
}

const rezip = async (bytes: Buffer, change: (zip: JSZip) => void | Promise<void>) => {
  const zip = await JSZip.loadAsync(bytes);
  await change(zip);
  return zip.generateAsync({ type: 'nodebuffer' });
};
const editJson = async (zip: JSZip, name: string, change: (v: Record<string, any>) => void) => { // eslint-disable-line @typescript-eslint/no-explicit-any
  const value = JSON.parse(await zip.file(name)!.async('string'));
  change(value);
  zip.file(name, JSON.stringify(value));
};

describe('workshop packs', () => {
  let pack: Buffer;
  let source: Awaited<ReturnType<typeof alexWorkshop>>;

  it('carry the whole workshop, the evidence as uploaded, and never a demo token', async () => {
    source = await alexWorkshop();
    pack = (await factoryPack(alex, source.workshop, 'en-GB')).zip;
    const zip = await JSZip.loadAsync(pack);
    for (const name of ['studio/manifest.json', 'studio/workshop.json', 'studio/skills/1.json', 'studio/servers/1.json', 'evidence/01-claims-rules.md', 'evidence/02-volumes.csv', 'case/case.json', 'README.md']) {
      expect(zip.file(name), name).not.toBeNull();
    }
    expect(await zip.file('evidence/01-claims-rules.md')!.async('string')).toContain('senior handler');
    for (const name of Object.keys(zip.files).filter((n) => n.startsWith('studio/'))) {
      const body = await zip.file(name)?.async('string') ?? '';
      expect(body, name).not.toContain(source.token);
      expect(body, name).not.toContain('"token"');
    }
    // The readable skill folder holds real bytes for binary assets.
    expect([...(await zip.file('skills/triage-claims/assets/logo.png')!.async('nodebuffer')).subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(await zip.file('evidence/index.md')!.async('string')).toContain('(01-claims-rules.md)');
    // A described skill names its attached files by where they are in the pack.
    const saved = JSON.parse(await zip.file('studio/workshop.json')!.async('string'));
    expect(saved.suggestions[1].files).toEqual(['evidence/02-volumes.csv']);
  });

  it('import as a separate workshop in the other person’s own space, with new ids and new demo servers', async () => {
    const wid = await placeWorkshop(blake, await readPack(pack));
    await fillWorkshop(blake, wid, await readPack(pack));
    const w = await getWorkshop(blake, wid);
    const tree = await readTree(blake);
    const customer = tree.customers.find((c) => c.name === 'Contoso Bank')!;
    expect(customer.sample).toBeUndefined();
    const process = tree.processes.find((p) => p.customerId === customer.id)!;
    expect(process.name).toBe('Claims triage');
    expect(tree.workshops.find((x) => x.id === wid)?.processId).toBe(process.id);
    expect(w.name).toBe('Claims workshop');
    expect(w.notes).toBe('Said in the room: claims arrive by email.');
    expect(w.sample).toBeUndefined();

    // Evidence is read again, just as an upload is.
    expect(w.evidence.map((e) => [e.name, e.note, e.status])).toEqual([['claims-rules.md', 'From the ops lead', 'read'], ['volumes.csv', '', 'read']]);
    expect(w.evidence[1].purpose).toBe('input');
    expect((await evidenceBundle(blake, w)).documents[0].text).toContain('senior handler');

    // A new demo server with its own token, the same tools, data as it was, branding and views.
    const demo = w.servers.find((s) => s.kind === 'demo')!;
    expect(demo.token).not.toBe(source.token);
    expect(demo.url).toBe(`https://studio.test/mcp/${demo.token}`);
    expect(demo.needId).toBe('need1');
    const server = (await readDemoServer(demo.token!))!;
    expect(server.partition).toBe(blake.partition);
    expect(server.workshopId).toBe(wid);
    expect(server.data.claims).toHaveLength(2);
    expect(server.seed.claims).toHaveLength(1);
    expect(server.calls).toBe(0);
    expect(server.brand?.primary).toBe('#004B87');
    expect(server.views?.[0].title).toBe('Claims to triage');
    expect(w.servers.find((s) => s.kind === 'connected')?.url).toBe('https://mcp.partner.example/mcp');
    // The original is untouched.
    expect((await readDemoServer(source.token))?.partition).toBe(alex.partition);

    // The skill's current version, under a new id.
    expect(w.skills).toHaveLength(1);
    expect(w.skills[0].id).not.toBe('k_source1');
    expect(w.skills[0]).toMatchObject({ name: 'triage-claims', version: 3, contentVersion: 2, suggestionId: 's1' });
    expect((await readVersion(blake, wid, w.skills[0].id, 3)).files).toEqual(skillFiles);

    // Everything else, as entered.
    expect(w.suggestions[1]).toMatchObject({ id: 's2', origin: 'person', brief: 'An HTML control centre of open claims.' });
    expect(w.suggestions[1].fittedAt).toBeTruthy();
    // Its attached file is the copy in this workshop's evidence.
    expect(w.suggestions[1].files).toEqual([w.evidence.find((e) => e.name === 'volumes.csv')!.id]);
    expect(w.suggestions[1].files).not.toEqual(source.workshop.suggestions[1].files);
    expect(w.questions?.[0].answer).toBe('About 1,250.');
    expect(w.asIs?.nodes[0]).toMatchObject({ x: 10, y: 20 });
    // A case in the earlier shape comes across as it was; it is read as an outcome case when shown.
    expect(w.case && 'drivers' in w.case ? w.case.drivers[0].value : undefined).toBe(1250);
    expect(w.plugin).toEqual({ id: pluginId(blake.partition, wid), version: '1.0.0', name: 'Contoso claims' });
    expect(deckFresh(w, 'en-GB')).toBe(true);
    expect(w.deck?.notes.cover).toBe('Open with the promise.');

    // Nothing points back at Alex.
    const all = JSON.stringify(w);
    for (const leak of [alex.partition, source.token, source.workshop.id, 'k_source1', 'source-plugin-id']) expect(all).not.toContain(leak);
  });

  it('import again next to the first, and never into the shipped sample', async () => {
    const again = await placeWorkshop(blake, await readPack(pack));
    expect((await getWorkshop(blake, again)).name).toBe('Claims workshop (2)');
    const sample = await createCustomer(casey, 'Contoso Bank', true);
    const wid = await placeWorkshop(casey, await readPack(pack));
    const tree = await readTree(casey);
    const process = tree.processes.find((p) => p.id === tree.workshops.find((x) => x.id === wid)!.processId)!;
    expect(process.customerId).not.toBe(sample.id);
    expect(tree.customers.find((c) => c.id === process.customerId)?.sample).toBeUndefined();
  });

  it('remove what they made when a step fails', async () => {
    const good = await readPack(pack);
    const broken: Pack = { ...good, evidence: new Map() };
    const wid = await placeWorkshop(casey, broken);
    await expect(fillWorkshop(casey, wid, broken)).rejects.toThrow();
    expect((await readTree(casey)).workshops.some((w) => w.id === wid)).toBe(false);
  });

  it('refuse files that are not packs, newer packs and damaged packs', async () => {
    await expect(readPack(Buffer.from('not a zip at all'))).rejects.toThrow(NOT_PACK);
    await expect(readPack(await rezip(pack, (z) => { z.remove('studio/manifest.json'); }))).rejects.toThrow(NOT_PACK);
    await expect(readPack(await rezip(pack, (z) => editJson(z, 'studio/manifest.json', (m) => { m.format = 'something-else'; })))).rejects.toThrow(NOT_PACK);
    await expect(readPack(await rezip(pack, (z) => editJson(z, 'studio/manifest.json', (m) => { m.version = 99; })))).rejects.toThrow(NEWER);
    await expect(readPack(await rezip(pack, (z) => { z.remove('evidence/02-volumes.csv'); }))).rejects.toThrow(DAMAGED);
    await expect(readPack(await rezip(pack, (z) => editJson(z, 'studio/workshop.json', (w) => { w.evidence[0].file = '../../u/someone/tree.json'; })))).rejects.toThrow(DAMAGED);
    await expect(readPack(await rezip(pack, (z) => editJson(z, 'studio/workshop.json', (w) => { w.suggestions = 'oops'; })))).rejects.toThrow(DAMAGED);
    for (const bad of ['../escape.md', '/etc/passwd', 'references/../../x.md', 'a//b.md', 'refs\\x.md', '.hidden/x.md', 'references/', ' references/x.md', 'x'.repeat(201)]) {
      await expect(readPack(await rezip(pack, (z) => editJson(z, 'studio/skills/1.json', (s) => { s.files[1].path = bad; }))), bad).rejects.toThrow(DAMAGED);
    }
  });

  it('carry the latest case terms across an import, and bring a pack from before them in with its figures unchanged', async () => {
    const latest = normaliseCase({
      currency: 'GBP', challenge: 'Claims wait for triage', solution: 'An agent triages them', complexity: { level: 'low', reason: 'One system' },
      riskAdjustment: { value: 15, basis: 'assumption' }, rampMonths: { value: 4, basis: 'input' },
      work: { item: 'claim', items: 'claims', perMonth: { value: 1250, basis: 'evidence' } },
      outcomes: [{
        id: 'o1', name: 'Claims triaged first time', unit: '%', better: 'up', kind: 'value', baseline: { value: 60, basis: 'evidence' }, target: { value: 85, basis: 'assumption' },
        scale: { value: 15000, basis: 'evidence', label: 'claims a year' }, worth: { value: 40, basis: 'assumption', label: 'rework avoided per claim' },
        goal: 'risk', strategy: 'Route claims right', indicator: 'leading', skill: 'triage-claims', link: 'Route claims by rule, by an agent that reads the handbook.',
      }],
      cost: { oneOff: { value: 5000, basis: 'input', label: 'enablement' } },
    });
    const before = compute(latest);
    const same = async (change: (c: Record<string, any>) => void) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const bytes = await rezip(pack, (z) => editJson(z, 'studio/workshop.json', (w) => { w.case = JSON.parse(JSON.stringify(latest)); change(w.case); }));
      const p = await readPack(bytes);
      const wid = await placeWorkshop(blake, p);
      await fillWorkshop(blake, wid, p);
      return normaliseCase((await getWorkshop(blake, wid)).case);
    };

    const kept = await same(() => undefined);
    expect(kept).toMatchObject({ challenge: 'Claims wait for triage', solution: 'An agent triages them', complexity: { level: 'low', reason: 'One system' }, riskAdjustment: { value: 15 }, rampMonths: { value: 4, basis: 'input' } });
    expect(kept.outcomes[0]).toMatchObject({ goal: 'risk', strategy: 'Route claims right', indicator: 'leading', skill: 'triage-claims' });
    expect(kept.cost.oneOff).toMatchObject({ value: 5000, label: 'enablement' });
    expect(compute(kept)).toEqual(before);

    // Without the new fields, as a pack made before them: no risk adjustment, so the money is what it always was.
    const older = await same((c) => {
      for (const k of ['challenge', 'solution', 'complexity', 'riskAdjustment', 'rampMonths']) delete c[k];
      delete c.cost.oneOff;
      c.outcomes = c.outcomes.map(({ goal: _g, strategy: _s, indicator: _i, skill: _k, ...o }: Record<string, unknown>) => o);
    });
    expect(older.riskAdjustment.value).toBe(0);
    expect(older.outcomes[0].goal).toBeUndefined();
    expect(needsTerms(older)).toBe(true);
    expect(compute(older).money).toBe(before.gross);
  });

  it('never take a token, a storage key or an unsafe link from the pack', async () => {
    const tampered = await rezip(pack, (z) => editJson(z, 'studio/workshop.json', (w) => {
      w.servers[0].token = source.token;
      w.servers[0].url = `https://studio.test/mcp/${source.token}`;
      w.servers[1].url = 'http://intranet.example/mcp';
      w.skills[0].id = '../../../u/someone';
      w.id = 'w_alexs';
      w.sample = true;
    }));
    const p = await readPack(tampered);
    const wid = await placeWorkshop(blake, p);
    await fillWorkshop(blake, wid, p);
    const w = await getWorkshop(blake, wid);
    expect(w.id).toBe(wid);
    expect(w.sample).toBeUndefined();
    expect(w.servers.find((s) => s.kind === 'demo')?.token).not.toBe(source.token);
    expect(w.servers.some((s) => s.kind === 'connected')).toBe(false);
    expect(w.skills[0].id).toMatch(/^k_[A-Za-z0-9_-]+$/);
  });

  it('check sizes before and while decompressing', async () => {
    await expect(readPack(pack, { ...PACK_LIMITS, workshop: 200 })).rejects.toThrow(DAMAGED);
    await expect(readPack(pack, { ...PACK_LIMITS, entries: 3 })).rejects.toThrow(DAMAGED);
    await expect(readPack(pack, { ...PACK_LIMITS, read: 1000 })).rejects.toThrow(DAMAGED);
    expect(zipEntryCount(pack)).toBe(Object.keys((await JSZip.loadAsync(pack)).files).length);
    expect(zipEntryCount(Buffer.from('no end record here'))).toBeNull();
    // A zip that says its workshop.json is 10 bytes, and is not: refused while it decompresses.
    const zip = new JSZip();
    const original = await JSZip.loadAsync(pack);
    zip.file('studio/manifest.json', await original.file('studio/manifest.json')!.async('string'));
    zip.file('studio/workshop.json', await original.file('studio/workshop.json')!.async('string'), { compression: 'STORE' });
    const bytes = await zip.generateAsync({ type: 'nodebuffer' });
    const name = Buffer.from('studio/workshop.json');
    for (let i = 0; i < bytes.length - 50; i++) {
      if (bytes.readUInt32LE(i) === 0x04034b50 && bytes.subarray(i + 30, i + 30 + name.length).equals(name)) bytes.writeUInt32LE(10, i + 22);
      if (bytes.readUInt32LE(i) === 0x02014b50 && bytes.subarray(i + 46, i + 46 + name.length).equals(name)) bytes.writeUInt32LE(10, i + 24);
    }
    await expect(readPack(bytes, { ...PACK_LIMITS, workshop: 1000 })).rejects.toThrow(DAMAGED);
  });
});

describe('pack uploads', () => {
  beforeEach(() => clearUploads());
  const part = (n: number, size = 4) => Buffer.alloc(size, n);

  it('assemble the parts in any order, once all have arrived', () => {
    expect(stageChunk('p1', 'upload-aaaaaaaaaaaa', 2, 3, part(3))).toBeNull();
    expect(stageChunk('p1', 'upload-aaaaaaaaaaaa', 0, 3, part(1))).toBeNull();
    expect([...stageChunk('p1', 'upload-aaaaaaaaaaaa', 1, 3, part(2))!]).toEqual([...part(1), ...part(2), ...part(3)]);
    // Forgotten once complete.
    expect(stageChunk('p1', 'upload-aaaaaaaaaaaa', 0, 3, part(1))).toBeNull();
  });

  it('keep each person’s uploads apart', () => {
    expect(stageChunk('p1', 'upload-shared-name', 0, 2, part(1))).toBeNull();
    expect(stageChunk('p2', 'upload-shared-name', 1, 2, part(2))).toBeNull();
  });

  it('refuse malformed and oversized parts', () => {
    for (const [id, n, parts] of [['short', 0, 1], ['upload-aaaaaaaaaaaa', 1, 1], ['upload-aaaaaaaaaaaa', -1, 2], ['upload-aaaaaaaaaaaa', 0, MAX_PARTS + 1], ['upload-aaaaaaaaaaaa', 0.5, 2]] as const) {
      expect(() => stageChunk('p1', id, n, parts, part(1))).toThrow(INCOMPLETE);
    }
    expect(() => stageChunk('p1', 'upload-bbbbbbbbbbbb', 0, 2, Buffer.alloc(PACK_CHUNK + 1))).toThrow(/200 MB/);
    stageChunk('p1', 'upload-cccccccccccc', 0, 3, part(1));
    expect(() => stageChunk('p1', 'upload-cccccccccccc', 1, 2, part(2))).toThrow(INCOMPLETE);
  });

  it('drop a person’s oldest upload when they start a third, and forget idle ones', () => {
    stageChunk('p1', 'upload-one-aaaaaaa', 0, 2, part(1), 1000);
    stageChunk('p1', 'upload-two-aaaaaaa', 0, 2, part(1), 2000);
    stageChunk('p1', 'upload-three-aaaaa', 0, 2, part(1), 3000);
    expect(stageChunk('p1', 'upload-one-aaaaaaa', 1, 2, part(2), 4000)).toBeNull();
    expect(stageChunk('p1', 'upload-three-aaaaa', 1, 2, part(2), 4000)).not.toBeNull();
    stageChunk('p1', 'upload-idle-aaaaaa', 0, 2, part(1), 0);
    expect(stageChunk('p1', 'upload-idle-aaaaaa', 1, 2, part(2), 16 * 60_000)).toBeNull();
  });

  it('bound what everyone stages together', () => {
    const big = Buffer.alloc(PACK_CHUNK);
    let refused = false;
    try {
      for (let person = 0; person < 40 && !refused; person++) {
        for (let n = 0; n < MAX_PARTS - 1; n++) stageChunk(`person-${person}`, `upload-${person}-aaaaaaaaaa`, n, MAX_PARTS, big);
      }
    } catch (error) {
      refused = (error as Error).message === BUSY;
    }
    expect(refused).toBe(true);
  });
});
