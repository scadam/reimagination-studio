import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCustomer, createProcess, createWorkshop, getWorkshop, keys, readTree, remove, updateWorkshop } from './data';
import { deckBasis, deckFresh } from './deck/basis';
import { duplicateWorkshop } from './duplicate';
import { addEvidence } from './evidence';
import { pluginId } from './export/plugin';
import { partitionOf, type User } from './identity/session';
import { demoUrl, newToken, readDemoServer, saveDemoServer, toolSummary } from './mcp/servers';
import type { DemoTool } from './mcp/types';
import { getJson, putJson, store } from './store';

// Real storage in a folder of its own; the store is created on first use.
process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-duplicate-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.test';
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
const tools: DemoTool[] = [{
  name: 'search_claims', description: 'Search claims.', readOnly: true,
  inputSchema: { type: 'object', properties: { text: { type: 'string', description: 'Words to find' } } },
  op: { kind: 'search', collection: 'claims', text: ['summary'] }, example: { text: 'water' },
}];

/** A workshop with evidence, a used demo server, a skill version, a run record, a plugin and a deck story. */
async function original(user: User, sample = false) {
  const c = await createCustomer(user, 'Contoso Bank', sample);
  const p = await createProcess(user, c.id, 'Claims triage');
  const w = await createWorkshop(user, p.id, 'Claims workshop', { notes: 'Said in the room: claims arrive by email.', ...(sample ? { sample } : {}) });
  await addEvidence(user, w.id, 'claims-rules.md', Buffer.from('# Rules\nRoute claims over £5,000 to a senior handler.'), 'From the ops lead');
  const token = newToken();
  const at = new Date().toISOString(), expiresAt = new Date(Date.now() + 86_400_000).toISOString();
  const seed = { claims: [{ id: 'CL-1', summary: 'Water damage' }] };
  await saveDemoServer({
    token, partition: user.partition, workshopId: w.id, name: 'ClaimsHub (demo)', system: 'ClaimsHub', description: 'Claims system.',
    createdAt: at, expiresAt, tools, seed, data: { claims: [...seed.claims, { id: 'CL-2', summary: 'Added in a demo' }] }, calls: 4,
  });
  await putJson(keys.skillVersion(user, w.id, 'k_1', 2), { files: [{ path: 'SKILL.md', body: '---\nname: triage-claims\n---\n# Triage\n' }], createdAt: at, note: 'Refined' });
  await putJson(`u/${user.partition}/w/${w.id}/jobs/AbCdEfGhIjKlMnOp.json`, { id: `${w.id}~AbCdEfGhIjKlMnOp`, status: 'running' });
  await updateWorkshop(user, w.id, (x) => {
    x.analysedAt = at;
    x.summary = { headline: 'Claims wait too long for triage.', bullets: ['Triage is manual.'], questions: [], builtins: [] };
    x.servers = [{ id: 'm_1', kind: 'demo', name: 'ClaimsHub (demo)', system: 'ClaimsHub', url: demoUrl(token), token, toolNames: ['search_claims'], tools: tools.map(toolSummary), createdAt: at, expiresAt }];
    x.skills = [{ id: 'k_1', name: 'triage-claims', title: 'Triage claims', target: 'cowork', version: 2, updatedAt: at }];
    x.plugin = { id: 'source-plugin-id', version: '1.0.4', name: 'Contoso claims' };
    x.rehearsal = { basis: 'source-workshop', at, shownAt: at };
  });
  await updateWorkshop(user, w.id, (x) => {
    x.deck = {
      title: 'Every claim to the right handler', subtitle: 'Handlers triage faster', problem: 'Triage waits', heard: [{ headline: 'Slow', detail: 'Manual triage' }],
      outcome: 'Right first time', todayTitle: 'Today', today: ['Manual'], agentTitle: 'With agent', withAgent: ['Search'], skills: [{ name: 'triage-claims', summary: 'Triage' }],
      demo: [{ title: 'Run it', shows: 'The list' }], next: [{ title: 'Pilot', detail: 'Four weeks' }], notes: {}, locale: 'en-GB', basis: deckBasis(x, 'en-GB'), createdAt: at,
    };
  });
  return { workshop: await getWorkshop(user, w.id), token };
}

describe('duplicating a workshop', () => {
  it('copies everything into a workshop of its own and leaves the original exactly as it was', async () => {
    const dana = person('tenant:dana');
    const { workshop: source, token } = await original(dana);
    const before = JSON.stringify(source);

    const made = await duplicateWorkshop(dana, source.id, 'Claims workshop (copy)');
    expect(made).toMatchObject({ name: 'Claims workshop (copy)', processId: source.processId, customerId: source.customerId, outsideSample: false });
    const copy = await getWorkshop(dana, made.id);
    expect(copy.id).not.toBe(source.id);
    expect(copy.rehearsal).toBeUndefined();
    for (const field of ['notes', 'evidence', 'summary', 'analysedAt', 'skills'] as const) expect(copy[field], field).toEqual(source[field]);

    // The files come along: evidence as uploaded and every skill version; the original's run records do not.
    const evidence = source.evidence[0];
    expect((await store().getBytes(keys.evidence(dana, copy.id, evidence.id, 'original')))?.toString()).toContain('senior handler');
    expect(await getJson(keys.skillVersion(dana, copy.id, 'k_1', 2))).toEqual(await getJson(keys.skillVersion(dana, source.id, 'k_1', 2)));
    expect(await store().list(`u/${dana.partition}/w/${copy.id}/jobs/`)).toEqual([]);

    // Its own demo server (same tools and data) and its own plugin identity; the deck story still matches.
    const server = copy.servers[0];
    expect(server.token).toBeTruthy();
    expect(server.token).not.toBe(token);
    expect(server.url).toBe(`https://studio.test/mcp/${server.token}`);
    const demo = (await readDemoServer(server.token!))!;
    expect(demo).toMatchObject({ partition: dana.partition, workshopId: copy.id, calls: 0, tools });
    expect(demo.data).toEqual((await readDemoServer(token))!.data);
    expect(copy.plugin).toEqual({ id: pluginId(dana.partition, copy.id), version: '1.0.0', name: 'Contoso claims' });
    expect(deckFresh(copy, 'en-GB')).toBe(true);

    // The original is untouched, and removing the copy never reaches it.
    expect(JSON.stringify(await getWorkshop(dana, source.id))).toBe(before);
    await remove(dana, 'workshop', copy.id);
    expect(await readDemoServer(server.token!)).toBeNull();
    expect(await readDemoServer(token)).not.toBeNull();
    expect((await readTree(dana)).workshops.map((w) => w.id)).toEqual([source.id]);
  });

  it('puts a copy of a sample workshop beside the sample, so a sample update never replaces it', async () => {
    const erin = person('tenant:erin');
    const { workshop: source } = await original(erin, true);
    const first = await duplicateWorkshop(erin, source.id, 'Claims workshop (copy)');
    const second = await duplicateWorkshop(erin, source.id, 'Claims workshop (copy)');
    expect(first.outsideSample).toBe(true);
    expect(second).toMatchObject({ name: 'Claims workshop (copy) (2)', customerId: first.customerId, processId: first.processId });

    const tree = await readTree(erin);
    const customer = tree.customers.find((c) => c.id === first.customerId)!;
    expect(customer).toMatchObject({ name: 'Contoso Bank' });
    expect(customer.sample).toBeUndefined();
    expect(tree.processes.find((p) => p.id === first.processId)).toMatchObject({ name: 'Claims triage', customerId: customer.id });
    expect((await getWorkshop(erin, first.id)).sample).toBeUndefined();
  });
});
