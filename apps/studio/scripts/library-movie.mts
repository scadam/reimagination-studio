/**
 * Makes the movie and poster of a skill in the Copilot Cowork scenario library from that skill's own files, with the Studio's movie
 * generator, so a maintainer can set the generator's movies beside the library's published ones.
 *
 * Usage, from apps/studio: npx tsx scripts/library-movie.mts <path to a library skill folder> <out folder>
 * The skill folder is skills/<name> of a clone of the library (its zip, sample-files.zip and example-output.zip are read); its
 * catalogue entry comes from the clone's catalog.json two levels up, else from config/scenario-library/catalog.json. It writes
 * <out folder>/movie.html and <out folder>/poster.png and prints the movie's length. Chromium comes from STUDIO_CHROMIUM_PATH, else
 * from playwright-core.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { buildMovie } from '../src/lib/scenario-library/movie';
import type { LibraryCatalog, MovieSource } from '../src/lib/scenario-library/types';

const [folderArg, outArg] = process.argv.slice(2);
if (!folderArg || !outArg) {
  console.error('Usage: npx tsx scripts/library-movie.mts <path to a library skill folder> <out folder>');
  process.exit(2);
}
const folder = path.resolve(folderArg);
const skill = path.basename(folder);
const repo = path.resolve(import.meta.dirname, '..', '..', '..');

/** The catalogue beside the skill's folder (skills/<name> sits two levels under it), else the one bundled with the Studio. */
function catalogue(): LibraryCatalog {
  const beside = path.join(folder, '..', '..', 'catalog.json');
  const file = existsSync(beside) ? beside : path.join(repo, 'config', 'scenario-library', 'catalog.json');
  return JSON.parse(readFileSync(file, 'utf8')) as LibraryCatalog;
}

/** The files of a zip, by their names without folders. */
async function unzip(file: string): Promise<{ name: string; bytes: Buffer }[]> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const out: { name: string; bytes: Buffer }[] = [];
  for (const [name, entry] of Object.entries(zip.files)) if (!entry.dir) out.push({ name, bytes: await entry.async('nodebuffer') });
  return out;
}
const json = (b: Buffer | undefined) => (b ? (JSON.parse(b.toString('utf8')) as Record<string, unknown>) : undefined);
const byName = (files: { name: string; bytes: Buffer }[], end: string) => files.find((f) => f.name === end || f.name.endsWith(`/${end}`))?.bytes;

const entry = catalogue().skills.find((s) => s.skill === skill);
if (!entry) throw new Error(`${skill} is not in the catalogue.`);
const pkg = await unzip(path.join(folder, `${skill}.zip`));
const output = await unzip(path.join(folder, 'example-output.zip'));
const samples = await unzip(path.join(folder, 'sample-files.zip'));
const result = json(byName(output, 'result-card.json'));
if (!result) throw new Error('example-output.zip has no result-card.json.');
const welcome = json(byName(pkg, 'references/welcome-card.json'));
if (!welcome) throw new Error(`${skill}.zip has no references/welcome-card.json.`);
// The made-up company is the first part of the result card's line under its title.
const subtitle = (Array.isArray(result.body) ? result.body : []).map((b: { type?: string; text?: string }) => (b.type === 'TextBlock' ? b.text ?? '' : '')).filter(Boolean)[1] ?? '';
const packModel = json(byName(pkg, 'examples/pack-model.json'));
const source: MovieSource = {
  entry, welcomeCard: welcome, resultCard: result,
  outputs: output.filter((f) => !f.name.endsWith('result-card.json')).map((f) => ({ name: path.basename(f.name), bytes: f.bytes })),
  ...(packModel ? { packModel } : {}),
  sampleFiles: samples.map((f) => path.basename(f.name)),
  company: subtitle.split(' · ')[0]?.trim() ?? '',
};
const started = performance.now();
const movie = await buildMovie(source);
mkdirSync(path.resolve(outArg), { recursive: true });
writeFileSync(path.join(path.resolve(outArg), 'movie.html'), movie.html);
writeFileSync(path.join(path.resolve(outArg), 'poster.png'), movie.poster);
console.log(`${skill}: ${movie.length} (${movie.seconds} s), ${Math.round(movie.html.length / 1024)} KB, made in ${Math.round((performance.now() - started) / 1000)} s`);
