import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import type { ArtifactInfo, ArtifactKind } from '../studio-mcp/types';
import { libraryCatalog, libraryFile } from './catalog';

/** Read the published instructions as reference text, never executing the package. */
export async function librarySkillText(name: string): Promise<string | undefined> {
  const zip = await libraryFile(name, `${name}.zip`);
  if (!zip) return undefined;
  try {
    const archive = await JSZip.loadAsync(zip.bytes);
    const instructions = archive.file('SKILL.md');
    if (!instructions) throw new Error('SKILL.md is missing.');
    return await instructions.async('string');
  } catch (error) {
    console.warn('[scenario-library] Could not read the skill reference:', name, (error as Error).message);
    return undefined;
  }
}

/**
 * A library skill's files as the Studio hands them on: each by a short key, with the file it is in the skill's folder, the name it is
 * saved as (with the skill's name in front, so that the sample files of two skills never share a name) and what kind of file it is. They
 * are also artifacts, lib_<skill>__<key>, which get_artifact delivers (in parts when large, as any file) so that the plugin's skills can
 * bring them into Cowork; they are the library's public files, the same for everyone.
 */
export type LibraryFileKey = 'skill' | 'samples' | 'example_output' | 'movie' | 'what_cowork_did' | 'poster' | 'readme';

const FILES: Record<LibraryFileKey, { file: (skill: string) => string; kind: ArtifactKind; mime: string }> = {
  skill: { file: (skill) => `${skill}.zip`, kind: 'cowork_skill', mime: 'application/zip' },
  samples: { file: () => 'sample-files.zip', kind: 'demo_documents', mime: 'application/zip' },
  example_output: { file: () => 'example-output.zip', kind: 'report', mime: 'application/zip' },
  movie: { file: () => 'movie.html', kind: 'video', mime: 'text/html' },
  what_cowork_did: { file: () => 'what-cowork-did.html', kind: 'report', mime: 'text/html' },
  poster: { file: () => 'poster.png', kind: 'report', mime: 'image/png' },
  readme: { file: () => 'README.md', kind: 'report', mime: 'text/markdown' },
};
/** Every file key, in the order a skill's files are listed: the skill, the sample files, the example output, the pages, the poster. */
export const LIBRARY_FILE_KEYS = Object.keys(FILES) as LibraryFileKey[];

/** The file a key names in a skill's folder. */
export const fileOf = (skill: string, key: LibraryFileKey) => FILES[key].file(skill);

/** The name a skill's file is saved as: the skill's zip keeps its own name; every other file gets the skill's name in front. */
export const downloadName = (skill: string, file: string) => (file === `${skill}.zip` ? file : `${skill}-${file}`);

/** The artifact ID of a skill's file: lib_<skill>__<key>. */
export const libraryArtifactId = (skill: string, key: LibraryFileKey) => `lib_${skill}__${key}`;

/** The artifact a file is, from its bytes. */
function infoOf(skill: string, key: LibraryFileKey, bytes: Buffer, generated: string): ArtifactInfo {
  return {
    artifact_id: libraryArtifactId(skill, key), workshop_id: '', kind: FILES[key].kind, file_name: downloadName(skill, fileOf(skill, key)),
    mime_type: FILES[key].mime, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    created_at: `${/^\d{4}-\d{2}-\d{2}$/.test(generated) ? generated : '2026-12-03'}T00:00:00.000Z`, version: 1,
  };
}

/** A skill's file as an artifact by its ID (lib_<skill>__<key>; a skill's earlier name works too), or null for any other ID. */
export async function libraryArtifact(artifactId: string): Promise<{ info: ArtifactInfo; bytes: Buffer } | null> {
  const m = /^lib_([a-z0-9]+(?:-[a-z0-9]+)*)__([a-z_]+)$/.exec(artifactId);
  if (!m || !(m[2]! in FILES)) return null;
  const key = m[2] as LibraryFileKey;
  const lib = await libraryCatalog();
  const skill = lib.bySkill.get(m[1]!);
  if (!skill) return null;
  const got = await libraryFile(skill.skill, fileOf(skill.skill, key));
  return got ? { info: infoOf(skill.skill, key, got.bytes, lib.catalog.generated), bytes: got.bytes } : null;
}

/** A skill's files as artifacts, read together (each is fetched once and kept); a file the library does not have is left out. */
export async function libraryArtifacts(skill: string, keys: readonly LibraryFileKey[] = LIBRARY_FILE_KEYS): Promise<ArtifactInfo[]> {
  const lib = await libraryCatalog();
  const files = await Promise.all(keys.map(async (key) => {
    const got = await libraryFile(skill, fileOf(skill, key));
    return got ? infoOf(skill, key, got.bytes, lib.catalog.generated) : null;
  }));
  return files.filter((f): f is ArtifactInfo => f !== null);
}
