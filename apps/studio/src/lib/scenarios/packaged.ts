import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { ArtifactInfo, ArtifactKind } from '../studio-mcp/types';
import { scenariosDir } from './catalog';

/**
 * The packaged Cowork skills of the "Get started with Cowork" app, one for each Cowork industry scenario (config/scenarios/library,
 * described by config/scenarios/packaged.json): the skill to upload to Cowork, made-up sample
 * files, what a test run on them produced, a demo page, and the prompt and answers that start it. They are the scenarios' skills to run as
 * they are. New authoring benchmarks come from the current Cowork scenario library, not these legacy downloads.
 */
export type PackagedFileKey = 'skill' | 'samples' | 'test_output' | 'demo' | 'page';
/** One file of a packaged skill: its file in the library folder, the name it downloads as, its size in bytes and its SHA-256. */
export type PackagedFile = { file: string; name: string; bytes: number; sha256: string };
/** One packaged skill as packaged.json describes it: its scenario, the prompts that start it, what a run does and finds, and its files. */
export type Packaged = {
  n: number; skill: string; scenario_id: string; title: string; prompt: string; prompts: string[];
  industry: string; persona: string; function: string; description: string; category: string; icon: string;
  /** The four tasks a run shows, named as the scenario page names its steps. */
  tasks: string[];
  run_note: string;
  /** What a good run on the sample files finds, and the status each finding should have. */
  finds: { finding: string; status: string }[];
  good_run: string[];
  /** What to answer if Cowork asks. */
  asks: { question: string; answer: string }[];
  inputs_intro: string;
  inputs: { name: string; description: string }[];
  outputs: { name: string; description: string; kind: 'excel' | 'word' | 'powerpoint' | 'html' | 'chat' }[];
  notes: string[];
  replaces?: string;
  why?: string;
  files: Partial<Record<PackagedFileKey, PackagedFile>>;
};
type Loaded = { meta: { source: string; imported_at: string; skills: number }; skills: Packaged[]; byScenario: Map<string, Packaged>; bySkill: Map<string, Packaged> };
let loaded: Loaded | undefined;

function load(): Loaded {
  if (loaded) return loaded;
  const file = scenariosDir('packaged.json');
  const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Omit<Loaded, 'byScenario' | 'bySkill'> : { meta: { source: '', imported_at: '', skills: 0 }, skills: [] };
  loaded = { ...data, byScenario: new Map(data.skills.map((s) => [s.scenario_id, s])), bySkill: new Map(data.skills.map((s) => [s.skill, s])) };
  return loaded;
}

/** Every packaged skill, read once from packaged.json and kept (none when the file is missing). */
export const packagedAll = (): Packaged[] => load().skills;
/** The packaged skill of a scenario, by the scenario's id. */
export const packagedForScenario = (scenarioId: string): Packaged | undefined => load().byScenario.get(scenarioId);
/** A packaged skill by its skill name. */
export const packagedBySkill = (skill: string): Packaged | undefined => load().bySkill.get(skill);

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A packaged file's bytes, or null when the skill or the file is not in the library. */
export function packagedBytes(skill: string, key: PackagedFileKey): Buffer | null {
  const f = SKILL_NAME.test(skill) ? packagedBySkill(skill)?.files[key] : undefined;
  if (!f) return null;
  const at = scenariosDir('library', skill, f.file);
  return existsSync(at) ? readFileSync(at) : null;
}

/** The forge's reference for a skill: its SKILL.md, its reference notes, its scripts, and what a good run finds. */
export function packagedReference(skill: string): string | undefined {
  const at = SKILL_NAME.test(skill) ? scenariosDir('library', skill, 'reference.md') : '';
  return at && existsSync(at) ? readFileSync(at, 'utf8') : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// The files as library artifacts: delivered by get_artifact (in parts when large) and by signed download links

const KIND: Record<PackagedFileKey, { kind: ArtifactKind; mime: string }> = {
  skill: { kind: 'cowork_skill', mime: 'application/zip' },
  samples: { kind: 'demo_documents', mime: 'application/zip' },
  test_output: { kind: 'report', mime: 'application/zip' },
  demo: { kind: 'video', mime: 'text/html' },
  page: { kind: 'report', mime: 'text/html' },
};
/** The files a packaged skill can have, in the order they are listed: the skill, the samples, the test output, the demo and the page. */
export const PACKAGED_FILES = Object.keys(KIND) as PackagedFileKey[];
/** The artifact ID of a packaged file: pk_<skill>__<file>. */
export const packagedArtifactId = (skill: string, key: PackagedFileKey) => `pk_${skill}__${key}`;

/** A packaged file as an artifact (its ID is pk_<skill>__<file>), or null for any other ID. */
export function packagedArtifact(artifactId: string): { info: ArtifactInfo; bytes: Buffer } | null {
  const m = /^pk_([a-z0-9-]+)__([a-z_]+)$/.exec(artifactId);
  if (!m || !(m[2]! in KIND)) return null;
  const skill = m[1]!, key = m[2] as PackagedFileKey;
  const p = packagedBySkill(skill);
  const f = p?.files[key];
  const bytes = f ? packagedBytes(skill, key) : null;
  if (!p || !f || !bytes) return null;
  return { info: packagedInfo(p, key, f, bytes), bytes };
}

function packagedInfo(p: Packaged, key: PackagedFileKey, f: PackagedFile, bytes?: Buffer): ArtifactInfo {
  return {
    artifact_id: packagedArtifactId(p.skill, key), workshop_id: '', kind: KIND[key].kind, file_name: f.name, mime_type: KIND[key].mime,
    bytes: bytes?.length ?? f.bytes, sha256: bytes ? createHash('sha256').update(bytes).digest('hex') : f.sha256,
    created_at: `${load().meta.imported_at || '2026-11-26'}T00:00:00.000Z`, version: 1,
  };
}

/** The packaged files of a scenario's skill, as artifacts to fetch (the skill, its sample files, the test output, the demo, the page). */
export function packagedArtifacts(p: Packaged, keys: readonly PackagedFileKey[] = PACKAGED_FILES): ArtifactInfo[] {
  return keys.filter((k) => p.files[k]).map((k) => packagedInfo(p, k, p.files[k]!));
}

// ---------------------------------------------------------------------------------------------------------------
// The packaged skill closest to a job

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'their', 'your', 'our', 'help', 'me', 'my', 'of', 'to', 'a', 'an', 'in', 'on', 'by',
  'each', 'every', 'per', 'draft', 'drafts', 'prepare', 'prepares', 'review', 'reviews', 'pack', 'skill', 'use', 'when', 'asked', 'work', 'it', 'is', 'are', 'or', 'as', 'at', 'be']);
const stem = (w: string) => w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '');
const terms = (text: string) => new Set(text.toLowerCase().replace(/p&l/g, 'pnl').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem));

/**
 * The packaged skill whose work is closest to a job (its title, job and trigger phrases against each skill's title, name, persona and
 * description), when it is close enough to be the bar: the share of the job's terms the skill covers, weighted by the skill's own.
 */
export function similarPackaged(job: string, o: { min?: number } = {}): { skill: Packaged; score: number } | undefined {
  return similarWork(job, packagedAll(), o.min);
}

export function similarWork<T extends Pick<Packaged, 'skill' | 'title' | 'persona' | 'function' | 'description' | 'tasks'>>(job: string, catalogue: T[], min = 0.34): { skill: T; score: number } | undefined {
  const want = terms(job);
  if (want.size < 2) return undefined;
  let best: { skill: T; score: number } | undefined;
  for (const p of catalogue) {
    const name = terms(`${p.skill.replace(/-/g, ' ')} ${p.title}`);
    const body = terms(`${p.persona} ${p.function} ${p.description} ${p.tasks.join(' ')}`);
    let hit = 0;
    for (const w of want) hit += name.has(w) ? 2 : body.has(w) ? 1 : 0;
    const score = hit / (2 * want.size);
    if (!best || score > best.score) best = { skill: p, score };
  }
  return best && best.score >= min ? best : undefined;
}
