import { createHmac, timingSafeEqual } from 'node:crypto';
import { secret } from '../studio-mcp/links';

/**
 * Signed links to the scenario library's files (a skill's poster, movie, zip, sample files, example output, "What Cowork did" page and
 * README), served by /api/scenarios/library/<skill>/<file> for the scenarios app in Copilot Cowork, whose sandboxed frame has no Studio
 * sign-in. A link names one skill, one file and an expiry, and is signed with a key derived from the deployment secret, the same scheme as
 * the industry scenarios' media links (lib/scenarios/links.ts); the files are the library's public files and hold nothing about a person
 * or an organisation.
 */
export const LIBRARY_HOURS = 12;

/** A skill's name in a link: lower-case words joined by hyphens, as the library names its folders. */
const SKILL = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A file's name in a link: a name with an extension, no path. */
const FILE = /^[a-z0-9][a-z0-9._-]{0,120}\.(?:png|html|zip|md)$/;

const sign = (skill: string, file: string, exp: number) => createHmac('sha256', secret()).update(`scenario-library.${skill}.${file}.${exp}`).digest('base64url');

/**
 * A signed link to one file of a skill, valid for at least `hours` (12 unless told otherwise). The expiry is rounded up to the hour, so the
 * links given within the same hour are the same and the frame's browser can reuse a poster it has already loaded.
 */
export function libraryLink(skill: string, file: string, origin: string, hours = LIBRARY_HOURS): string {
  const exp = Math.ceil((Date.now() / 1000 + hours * 3600) / 3600) * 3600;
  return `${origin}/api/scenarios/library/${encodeURIComponent(skill)}/${encodeURIComponent(file)}?exp=${exp}&sig=${sign(skill, file, exp)}`;
}

/** Whether a library link is genuine and current: a skill and a file of the right shape, an expiry still ahead and the right signature. */
export function verifyLibraryLink(skill: string, file: string, exp: number, sig: string): boolean {
  if (!SKILL.test(skill) || !FILE.test(file) || file.includes('..') || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const good = Buffer.from(sign(skill, file, exp));
  const given = Buffer.from(sig);
  return given.length === good.length && timingSafeEqual(given, good);
}
