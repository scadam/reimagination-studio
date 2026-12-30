import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { getWorkshop, readTree, updateTree } from '../data';
import { deckFresh } from '../deck/basis';
import { repoPath } from '../env';
import { connectorEntry, loadSkills, serversUsed } from '../export/plugin';
import { filmPart } from '../film/render';
import { checkSkill, PACK_MODEL, SAMPLE_FILES } from '../forge/check';
import { KIT_PATHS } from '../forge/kit';
import { partitionOf, type User } from '../identity/session';
import { filmReady, kitFresh, voiceOutdated } from '../kit/basis';
import { PROMPT_MAX } from '../kit/write';
import { readExampleRun } from '../walkthrough/run';
import { ensureSample, FILM_FILE, readFixture, refreshSample, type SampleManifest } from './index';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-sample-'));
process.env.STUDIO_PUBLIC_URL = 'https://studio.test';
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;

const person = (key: string): User => ({ ownerKey: key, partition: partitionOf(key), name: key, email: `${key}@contoso.com`, local: false });
const fixtures = repoPath('fixtures', 'adventure-works');
const manifest = JSON.parse(readFileSync(path.join(fixtures, 'sample.json'), 'utf8')) as SampleManifest;
const worked = manifest.processes.filter((p) => p.workshop).map((p) => readFixture(p.workshop!));

describe('the Adventure Works sample every person is given', () => {
  it('is fully worked: the analysis with its diagnosis, the case, the skills, the demo designed with its film and the slides\' words', () => {
    expect(worked).toHaveLength(3);
    for (const f of worked) {
      expect(f.summary?.headline, f.name).toBeTruthy();
      expect(f.diagnosis?.problems.length, f.name).toBeGreaterThan(0);
      expect(f.case?.outcomes.length, f.name).toBeGreaterThan(0);
      expect(f.skills.length, f.name).toBeGreaterThan(0);
      expect(f.skills.every((k) => f.suggestions.some((s) => s.id === k.suggestionId)), f.name).toBe(true);
      expect(f.deck?.title, f.name).toBeTruthy();
      expect(f.demoKit?.steps.length, f.name).toBeGreaterThan(0);
      // The prompts are what a person types: the skills hold the method.
      expect(f.demoKit!.steps.filter((s) => s.prompt.length > PROMPT_MAX).map((s) => s.title), f.name).toEqual([]);
      expect(f.demoKit?.documents.length, f.name).toBeGreaterThan(0);
      expect(f.demoKit?.narration.length, f.name).toBeGreaterThan(0);
      expect(f.demoKit?.media?.sound, f.name).toBe(true);
      expect(f.film?.parts, f.name).toEqual(['sound', 'poster', 'video']);
    }
  });

  it('arrives ready to use: the design and the slides describe the person\'s own copy, and the film plays and goes in the deck', async () => {
    const ann = person('ann');
    await ensureSample(ann);
    const tree = await readTree(ann);
    expect(tree.sampleVersion).toBe(manifest.version);
    for (const f of worked) {
      const ref = tree.workshops.find((w) => w.name === f.name)!;
      const w = await getWorkshop(ann, ref.id);
      expect(w.sample).toBe(true);
      expect(w.diagnosis).toEqual(f.diagnosis);
      expect(w.research).toEqual(f.research);
      // Fresh against the person's own skills and servers (new IDs), so neither the Demo tab nor the deck designs it again.
      expect(kitFresh(w, w.demoKit!.locale), f.name).toBe(true);
      expect(deckFresh(w, w.deck!.locale), f.name).toBe(true);
      expect(filmReady(w, true), f.name).toBe(true);
      // Voiced as the Studio says its narration now, so the deck has no film to voice again.
      expect(voiceOutdated(w.demoKit!), f.name).toBe(false);
      for (const part of ['sound', 'poster', 'video'] as const) {
        const bytes = await filmPart(ann, w, part);
        expect(bytes?.equals(readFileSync(path.join(fixtures, f.film!.dir, FILM_FILE[part]))), `${f.name} ${part}`).toBe(true);
      }
    }
  });

  describe('the Cowork skills in the local copy', () => {
    const user = person('ann');
    const results: Record<string, RegExp> = {
      'draft-decision-brief': /£18,000/,
      'review-decision-brief': /24\.0%.*26\.5%/,
      'recover-routine-orders': /Two £20.*£48.*£35/,
      'prepare-recovery-decision': /Nina Cole.*£48/,
      'resolve-supplier-invoice-exceptions': /£72,277\.80/,
    };
    beforeAll(() => ensureSample(user));

    it.each(worked)('passes strict checks on $name with the original evidence and companions', async (f) => {
      const tree = await readTree(user);
      const w = await getWorkshop(user, tree.workshops.find((x) => x.name === f.name)!.id);
      const skills = await loadSkills(user, w, []);
      expect(skills).toHaveLength(f.skills.length);
      await Promise.all(skills.map(async ({ ref, files }) => {
        const contents = new Map(files.map((file) => [file.path, file.body]));
        const report = await checkSkill(contents, { frame: 'require' });
        expect([...report.errors, ...report.warnings], ref.name).toEqual([]);
        for (const path of KIT_PATHS) expect(contents.has(path), `${ref.name}: ${path}`).toBe(true);
        const original = f.skills.find((s) => s.name === ref.name)!;
        expect(files, ref.name).toEqual(expect.arrayContaining(original.files.filter((x) => x.path !== 'SKILL.md')));
        const samples = JSON.parse(contents.get(SAMPLE_FILES)!) as { documents: { file: string }[] };
        expect(samples.documents.map((d) => d.file), ref.name).toEqual(expect.arrayContaining(f.demoKit!.documents.map((d) => d.file)));
        const run = readExampleRun(contents.get(PACK_MODEL))!;
        expect(run.how.map((h) => h.step), ref.name).toEqual(run.steps.map((s) => s.name));
        expect(run.check.length, ref.name).toBeGreaterThan(0);
        expect(run.headline, ref.name).toMatch(results[ref.name]);
      }));
    });
  });

  it('replaces the sample a person had when its version changes', async () => {
    const bo = person('bo');
    await ensureSample(bo);
    const before = await readTree(bo);
    await updateTree(bo, (t) => { t.sampleVersion = 'v0-2026-01-01'; });
    await ensureSample(bo);
    const after = await readTree(bo);
    expect(after.sampleVersion).toBe(manifest.version);
    expect(after.customers.filter((c) => c.sample)).toHaveLength(1);
    expect(after.customers.find((c) => c.sample)!.id).not.toBe(before.customers.find((c) => c.sample)!.id);
    expect(after.workshops.filter((w) => worked.some((f) => f.name === w.name))).toHaveLength(3);
  });

  it('keeps the Coupa workshop connected to the live system: every copy calls the same server, by the names its skills use', async () => {
    const f = worked.find((x) => x.connected?.length)!;
    expect(f, 'a worked workshop connected to a live system').toBeTruthy();
    const live = f.connected![0];
    expect(live).toMatchObject({ name: 'Coupa', url: expect.stringMatching(/^https:\/\/\S+\/coupa\/mcp$/) });
    expect(live.tools.length).toBeGreaterThan(10);
    const eve = person('eve');
    await ensureSample(eve);
    const tree = await readTree(eve);
    const w = await getWorkshop(eve, tree.workshops.find((x) => x.name === f.name)!.id);
    // The live system serves the plan: nothing is made for it, and it carries no demo token.
    expect(w.servers.map((s) => s.kind)).toEqual(['connected']);
    expect(w.servers[0]).toMatchObject({ name: 'Coupa', url: live.url });
    expect(w.servers[0].token).toBeUndefined();
    // Its own apps come with it: the tools that open one say which, as the server lists them, so the Studio can show them live.
    expect(w.servers[0].apps?.length).toBeGreaterThan(10);
    expect(w.servers[0].tools?.find((t) => t.name === 'get_supplier')?.app).toBe('ui://widget/coupa-supplier-profile.html');
    expect(w.servers[0].apps?.every((a) => w.servers[0].tools?.some((t) => t.app === a.uri))).toBe(true);
    const names = new Set(live.tools.map((t) => t.name));
    const called = w.suggestions.flatMap((s) => s.steps.filter((x) => x.uses === 'mcp' && x.tool).map((x) => x.tool!));
    expect(called.length).toBeGreaterThan(0);
    expect(called.filter((n) => !names.has(n))).toEqual([]);
    // The plugin's connector points Cowork at the live server, with no sign-in.
    const skills = await loadSkills(eve, w, w.skills.map((k) => k.id));
    const used = serversUsed(w, skills);
    expect(used.map((s) => s.name)).toEqual(['Coupa']);
    expect(connectorEntry(used[0]).toolSource.remoteMcpServer).toEqual({ mcpServerUrl: live.url, authorization: { type: 'None' } });
  });

  it('is brought up to date from Cowork for a person who has it, and not given to someone who never opened the Studio', async () => {
    const cy = person('cy');
    await refreshSample(cy);
    const untouched = await readTree(cy);
    expect(untouched.customers).toHaveLength(0);
    expect(untouched.sampleVersion).toBeUndefined();
    const di = person('di');
    await ensureSample(di);
    await updateTree(di, (t) => { t.sampleVersion = 'v0-2026-01-01'; });
    await refreshSample(di);
    const after = await readTree(di);
    expect(after.sampleVersion).toBe(manifest.version);
    expect(after.customers.filter((c) => c.sample)).toHaveLength(1);
  });
});
