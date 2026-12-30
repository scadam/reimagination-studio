import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { isDemo, repoPath } from '../env';
import { shared } from '../shared';
import { getJson, putJson, store } from '../store';
import { SCENARIO_PLATFORMS, SKILL_FILES, type LibraryCatalog, type LibrarySkill } from './types';

/**
 * The Copilot Cowork scenario library (github.com/scadam/cowork-scenario-library, published at aka.ms/cowork-scenario-library): the
 * ready-made skills the scenarios app in Cowork shows, each with its movie, poster, sample files, example output and "What Cowork did"
 * page. It is read live from the repository, so a skill promoted from the Studio appears without a release of the Studio: the catalogue
 * is kept for ten minutes, the last good copy is kept in the Studio's store, and the copy bundled in the image
 * (config/scenario-library/catalog.json) answers when GitHub cannot be reached. A skill's files are fetched when first asked for and
 * kept under the catalogue's fingerprint, so a new catalogue brings new files. Only the files a skill's folder holds can be fetched.
 */

/** How long a catalogue read from GitHub is used before it is read again, in milliseconds. */
export const CATALOG_TTL_MS = 10 * 60_000;
/** The longest wait for GitHub, in milliseconds. */
const FETCH_TIMEOUT_MS = 15_000;
/** The largest catalogue and the largest file the Studio takes from the repository, in bytes. */
const MAX_CATALOG_BYTES = 5 * 1024 * 1024;
const MAX_FILE_BYTES = 30 * 1024 * 1024;
/** How much of the skills' files the Studio keeps in memory, in bytes; the rest stay in its store. */
const MEMORY_BYTES = 96 * 1024 * 1024;
const STORE_CATALOG = 'scenario-library/catalog.json';

/** The repository the library is read from, and published to: STUDIO_SCENARIO_LIBRARY_REPO (owner/name) and its branch. */
export function libraryRepo(): { repo: string; branch: string } {
  const repo = process.env.STUDIO_SCENARIO_LIBRARY_REPO?.trim() || 'scadam/cowork-scenario-library';
  const branch = process.env.STUDIO_SCENARIO_LIBRARY_BRANCH?.trim() || 'main';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[A-Za-z0-9_./-]+$/.test(branch)) throw new Error('STUDIO_SCENARIO_LIBRARY_REPO must be owner/name.');
  return { repo, branch };
}

/** The address of a file in the repository as GitHub serves it raw. */
export function rawUrl(path: string): string {
  const { repo, branch } = libraryRepo();
  return `https://raw.githubusercontent.com/${repo}/${branch}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

const text = z.string().default('');
const SkillSchema = z.object({
  platform: z.enum(SCENARIO_PLATFORMS).optional(),
  skill: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), scenario_id: text, title: z.string().min(1), prompt: text, prompts: z.array(z.string()).default([]),
  industry: text, function: text, persona: text, summary: text, description: text,
  tasks: z.array(z.string()).default([]), outputs: z.array(z.string()).default([]), inputs: z.array(z.string()).default([]),
  urls: z.object({ folder: text, download: text, samples: text, example_output: text, movie: text, what_cowork_did: text, poster: text, readme: text }).partial().default({}),
  version: text, renamed_from: z.string().nullable().default(null), movie_length: text,
}).passthrough();
const CatalogSchema = z.object({
  schema: z.string().startsWith('cowork-scenario-library/'), generated: text, library_version: text, base: text, pages: text,
  renamed: z.record(z.string(), z.string()).default({}), skills: z.array(SkillSchema).min(1),
}).passthrough();

/** The catalogue as the Studio holds it: where it came from, when, its fingerprint, and the skills by name (old names included). */
export type LoadedLibrary = {
  catalog: LibraryCatalog;
  /** A fingerprint of the catalogue's text: files are kept under it, so they follow the catalogue. */
  stamp: string;
  source: 'github' | 'store' | 'bundled';
  fetchedAt: string;
  bySkill: Map<string, LibrarySkill>;
};

type State = { loaded?: LoadedLibrary; at: number; loading?: Promise<LoadedLibrary>; files: Map<string, Buffer>; fileBytes: number; fetching: Map<string, Promise<Buffer | null>> };
const state = () => shared<State>('scenarioLibrary', () => ({ at: 0, files: new Map(), fileBytes: 0, fetching: new Map() }));

/** A catalogue's text checked and indexed, or an error saying what is wrong with it. */
export function parseCatalog(body: string, source: LoadedLibrary['source'], fetchedAt = new Date().toISOString()): LoadedLibrary {
  const catalog = CatalogSchema.parse(JSON.parse(body)) as unknown as LibraryCatalog;
  const bySkill = new Map(catalog.skills.map((s) => [s.skill, s]));
  for (const [from, to] of Object.entries(catalog.renamed)) if (!bySkill.has(from) && bySkill.has(to)) bySkill.set(from, bySkill.get(to)!);
  return { catalog, stamp: createHash('sha256').update(body).digest('hex').slice(0, 16), source, fetchedAt, bySkill };
}

async function fetchBytes(url: string, max: number): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { 'user-agent': 'reimagination-studio' } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${url}.`);
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > max) throw new Error(`${url} is larger than the Studio takes.`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > max) throw new Error(`${url} is larger than the Studio takes.`);
  return bytes;
}

async function load(): Promise<LoadedLibrary> {
  try {
    const body = (await fetchBytes(rawUrl('catalog.json'), MAX_CATALOG_BYTES)).toString('utf8');
    const loaded = parseCatalog(body, 'github');
    const kept = await getJson<{ body: string }>(STORE_CATALOG).catch(() => null);
    if (kept?.body !== body) await putJson(STORE_CATALOG, { body, fetchedAt: loaded.fetchedAt }).catch((e) => console.warn('[scenario-library] not kept:', (e as Error).message));
    return loaded;
  } catch (error) {
    console.warn('[scenario-library] GitHub read failed:', (error as Error).message);
    const kept = await getJson<{ body: string; fetchedAt: string }>(STORE_CATALOG).catch(() => null);
    if (kept?.body) { try { return parseCatalog(kept.body, 'store', kept.fetchedAt); } catch { /* a bad copy: the bundled one answers */ } }
    return bundledCatalog();
  }

}

export const bundledCatalog = () => parseCatalog(readFileSync(repoPath('config', 'scenario-library', 'catalog.json'), 'utf8'), 'bundled', '');

/** Discovery and workshop creation use the same upstream catalogue. Local scripted demos stay offline. */
export const discoveryCatalog = () => isDemo() ? Promise.resolve(bundledCatalog()) : libraryCatalog();

/**
 * The library's catalogue: the one read within the last ten minutes, else read again (from GitHub, else the store, else the bundled copy).
 * `refresh` reads it again now (the admin page's Refresh). Concurrent callers share one read.
 */
export async function libraryCatalog(o: { refresh?: boolean } = {}): Promise<LoadedLibrary> {
  const s = state();
  const fresh = s.loaded && Date.now() - s.at < (s.loaded.source === 'github' ? CATALOG_TTL_MS : 60_000);
  if (fresh && !o.refresh) return s.loaded!;
  if (!s.loading) {
    s.loading = load().then((loaded) => { s.loaded = loaded; s.at = Date.now(); return loaded; }).finally(() => { s.loading = undefined; });
  }
  // A caller with a catalogue in hand does not wait for a slow GitHub unless it asked for a refresh.
  return s.loaded && !o.refresh ? s.loaded : s.loading;
}

/** One skill by its name, or by a name it had before. */
export async function librarySkill(name: string): Promise<LibrarySkill | undefined> {
  return (await libraryCatalog()).bySkill.get(name);
}

/** Whether a file name is one a skill's folder holds: its zip, or one of the files every folder has. */
export const isSkillFile = (skill: string, file: string) => file === `${skill}.zip` || (SKILL_FILES as readonly string[]).includes(file);

/** The type a skill's file is served with. */
export function skillFileMime(file: string): string {
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.md')) return 'text/markdown; charset=utf-8';
  return 'application/zip';
}

function remember(s: State, key: string, bytes: Buffer): void {
  s.files.set(key, bytes);
  s.fileBytes += bytes.length;
  // The oldest files leave memory first; they stay in the store.
  for (const [k, b] of s.files) {
    if (s.fileBytes <= MEMORY_BYTES) break;
    s.files.delete(k);
    s.fileBytes -= b.length;
  }
}

/**
 * One file of a skill in the library (its poster, movie, zip, sample files, example output, "What Cowork did" page or README), or null
 * when the skill or the file is not in the library. Read from memory, else the store, else GitHub, and kept under the catalogue's
 * fingerprint.
 */
export async function libraryFile(name: string, file: string): Promise<{ bytes: Buffer; mime: string; skill: LibrarySkill } | null> {
  const lib = await libraryCatalog();
  const skill = lib.bySkill.get(name);
  if (!skill || !isSkillFile(skill.skill, file === `${name}.zip` ? `${skill.skill}.zip` : file)) return null;
  const real = file === `${name}.zip` ? `${skill.skill}.zip` : file;
  const key = `scenario-library/files/${lib.stamp}/${skill.skill}/${real}`;
  const s = state();
  const known = s.files.get(key);
  if (known) return { bytes: known, mime: skillFileMime(real), skill };
  let pending = s.fetching.get(key);
  if (!pending) {
    pending = (async () => {
      const kept = await store().getBytes(key).catch(() => null);
      if (kept) return kept;
      const bytes = await fetchBytes(rawUrl(`skills/${skill.skill}/${real}`), MAX_FILE_BYTES).catch((e) => { console.warn('[scenario-library]', (e as Error).message); return null; });
      if (bytes) await store().putBytes(key, bytes, skillFileMime(real)).catch(() => undefined);
      return bytes;
    })().finally(() => s.fetching.delete(key));
    s.fetching.set(key, pending);
  }
  const bytes = await pending;
  if (!bytes) return null;
  remember(s, key, bytes);
  return { bytes, mime: skillFileMime(real), skill };
}

/** Forget what is held in memory (tests). */
export function forgetLibrary(): void {
  const s = state();
  s.loaded = undefined; s.at = 0; s.files.clear(); s.fileBytes = 0;
}
