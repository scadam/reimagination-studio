/**
 * Freeze the Adventure Works sample from workshops built locally with the real pipeline: everything a person's workshop holds once it
 * has been through the demo pack (the analysis, the diagnosis, the case, the skills, the demo servers, the slides' words and the demo
 * design), and the film's media beside them. Raising the sample's version gives every person the new sample when they next open the
 * Studio, in place of the one they had; raising the library seed's version has the scenario library build its starting scenarios again.
 * Usage (from apps/studio, with the same STUDIO_DATA_DIR the workshops were built in):
 *   STUDIO_LOCAL=1 STUDIO_DATA_DIR=... npx tsx scripts/export-sample.mts --from-refresh [--only invoices]       (after refresh-sample.mts)
 *   STUDIO_LOCAL=1 STUDIO_DATA_DIR=... npx tsx scripts/export-sample.mts "<seasonal id>" "<recovery id>" "<invoices id>"
 * With --only, the other fixtures are left as they are; the sample's version is raised either way.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { filmPartKey, type FilmPart } from '../src/lib/film/render';
import { filmKey } from '../src/lib/kit/basis';
import { readDemoServer } from '../src/lib/mcp/servers';
import { FILM_FILE, type SampleManifest, type SampleWorkshop } from '../src/lib/sample';
import { store } from '../src/lib/store';
import { getWorkshop, readVersionFiles, sampleUser, SAMPLE_FIXTURES } from './sample-helpers';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1]?.split(',') : undefined;
const fixtures = SAMPLE_FIXTURES.filter((f) => !only || only.includes(f.folder));
const ids: string[] = args.includes('--from-refresh')
  ? (() => {
    const record = JSON.parse(readFileSync(path.join(process.env.STUDIO_DATA_DIR ?? '', 'sample-refresh.json'), 'utf8')) as { workshops: Record<string, string>; failed: string[] };
    const failed = record.failed.filter((label) => fixtures.some((f) => f.folder === label));
    if (failed.length) throw new Error(`The refresh did not finish for ${failed.join(' and ')}: run it again before exporting.`);
    return fixtures.map((f) => record.workshops[f.folder]);
  })()
  : args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--only');
if (ids.length !== fixtures.length || ids.some((id) => !id)) throw new Error(`Pass --from-refresh, or the workshop ids of ${fixtures.map((f) => f.folder).join(', ')}.`);
const out = path.resolve(import.meta.dirname, '..', '..', '..', 'fixtures', 'adventure-works');
mkdirSync(out, { recursive: true });

async function freeze(id: string, f: (typeof SAMPLE_FIXTURES)[number]) {
  const w = await getWorkshop(id);
  const servers = [];
  for (const s of w.servers.filter((x) => x.kind === 'demo' && x.token)) {
    const demo = await readDemoServer(s.token!);
    if (demo) servers.push({ needId: s.needId, name: demo.name, system: demo.system, description: demo.description, tools: demo.tools, data: demo.seed, ...(demo.brand ? { brand: demo.brand } : {}), ...(demo.views?.length ? { views: demo.views } : {}) });
  }
  const skills = [];
  for (const k of w.skills) {
    skills.push({ name: k.name, title: k.title, target: k.target, suggestionId: k.suggestionId, summary: k.summary, ...(k.locale ? { locale: k.locale } : {}), files: await readVersionFiles(w.id, k.id, k.version) });
  }
  // Live systems the workshop is connected to, with their tools as listed: every copy of the sample points at the same server.
  const connected = w.servers.filter((s) => s.kind === 'connected').map((s) => ({
    ...(s.needId ? { needId: s.needId } : {}), name: s.name, ...(s.system ? { system: s.system } : {}), url: s.url,
    ...(s.auth && s.auth.type !== 'None' ? { auth: s.auth } : {}), tools: s.tools ?? s.toolNames.map((name) => ({ name, description: '' })),
    ...(s.apps?.length ? { apps: s.apps } : {}),
  }));

  // The film's media, beside the fixture, under the design they were made from.
  const kit = w.demoKit;
  let film: SampleWorkshop['film'];
  const dir = path.join(out, 'media', f.folder);
  rmSync(dir, { recursive: true, force: true });
  if (kit?.media && kit.media.key === filmKey(kit)) {
    const parts: FilmPart[] = [];
    for (const part of ['sound', 'poster', 'video'] as FilmPart[]) {
      const bytes = await store().getBytes(filmPartKey(sampleUser, w.id, kit.media.key, part));
      if (!bytes) continue;
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, FILM_FILE[part]), bytes);
      parts.push(part);
    }
    if (!parts.includes('sound') || !parts.includes('poster')) throw new Error(`${f.name}: the movie's sound or poster is missing; make the movie again first.`);
    film = { dir: `media/${f.folder}`, parts };
  }

  // Only the film as it is now is frozen with its media, so the films before its changes (Undo's) stay behind.
  let design = kit;
  if (kit) { const { undo: _undo, ...rest } = kit; design = rest; }
  const sample: SampleWorkshop = {
    name: f.name,
    notes: w.notes,
    evidence: w.evidence.map((e) => ({ name: e.name, file: `evidence/${f.folder}/${e.name}`, note: e.note })),
    summary: w.summary, questions: w.questions, asIs: w.asIs, toBe: w.toBe, case: w.case as SampleWorkshop['case'], research: w.research,
    ...(w.grounding ? { grounding: w.grounding } : {}), diagnosis: w.diagnosis,
    suggestions: w.suggestions, toolNeeds: w.toolNeeds, servers, ...(connected.length ? { connected } : {}), skills,
    deck: w.deck, demoKit: design, locale: w.locale, analysisDepth: w.analysisDepth, film,
  };
  // The evidence is the sample's own: its files must be in the fixture folder.
  for (const e of sample.evidence) if (!existsSync(path.join(out, e.file))) throw new Error(`${f.name}: the evidence file ${e.file} is not in the fixture folder.`);
  writeFileSync(path.join(out, f.file), JSON.stringify(sample, null, 1));
  console.log(`${f.file}: ${w.evidence.length} files, ${servers.length} servers, ${skills.length} skills, diagnosis ${w.diagnosis ? 'yes' : 'no'}, `
    + `grounding ${w.grounding ? `${w.grounding.primer.sources.length} sources` : 'none'}, design v${kit?.version ?? 0}${kit?.flow ? ' with its flow' : ''}${kit?.review ? `, reviewed (${kit.review.issues.length} findings)` : ''}, `
    + `movie ${film ? film.parts.join('+') : 'none'}${kit?.media?.voice ? ` voiced by ${kit.media.voice.name}` : ''}`);
}

for (const [i, f] of fixtures.entries()) await freeze(ids[i], f);
const today = new Date().toISOString().slice(0, 10);
const manifestFile = path.join(out, 'sample.json');
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as SampleManifest;
const n = Number(/^v(\d+)-/.exec(manifest.version)?.[1] ?? 0) + 1;
manifest.version = `v${n}-${today}`;
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`sample.json: version ${manifest.version} (every person is given the new sample when they next open the Studio or use its tools from Cowork)`);
// The scenario library's starting scenarios are built from the same fixtures: a new seed version has the Studio build them again.
const seedFile = path.resolve(import.meta.dirname, '..', '..', '..', 'config', 'library', 'seed.yaml');
const seed = readFileSync(seedFile, 'utf8');
const seedVersion = /^version: v(\d+)-\S+$/m.exec(seed);
if (seedVersion) {
  const next = `version: v${Number(seedVersion[1]) + 1}-${today}`;
  writeFileSync(seedFile, seed.replace(seedVersion[0], next));
  console.log(`seed.yaml: ${next} (the scenario library builds its starting scenarios again from the new fixtures)`);
}
process.exit(0);
