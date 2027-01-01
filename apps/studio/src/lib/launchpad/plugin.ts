import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { repoPath } from '../env';

/**
 * Launchpad for Cowork as released (7.1.0 and later): a Cowork plugin with one skill and no connector, made outside this repo. Its zip
 * is committed as released, config/launchpad/plugin/launchpad-for-cowork-<version>.zip, and ships in the image; a new release replaces
 * it there. It holds nothing internal and no organisation's settings, so /launchpad/plugin offers the newest to anyone, and a
 * workshop's Downloads tab to account teams, for the organisation's people.
 */
export const launchpadPluginFolder = () => repoPath('config', 'launchpad', 'plugin');
const NAME = /^launchpad-for-cowork-(\d{1,4})\.(\d{1,4})\.(\d{1,4})\.zip$/;

/** The newest Launchpad release in the folder (its file, version, path and size), or undefined when there is none to offer. */
export function launchpadPlugin(folder = launchpadPluginFolder()): { file: string; version: string; path: string; bytes: number } | undefined {
  let names: string[];
  try { names = readdirSync(folder); } catch { return undefined; }
  const found = names.flatMap((file) => {
    const m = NAME.exec(file);
    return m ? [{ file, parts: [Number(m[1]), Number(m[2]), Number(m[3])] }] : [];
  }).sort((a, b) => b.parts[0] - a.parts[0] || b.parts[1] - a.parts[1] || b.parts[2] - a.parts[2]);
  for (const c of found) {
    const p = path.join(folder, c.file);
    try {
      const stat = statSync(p);
      if (stat.isFile() && stat.size > 0) return { file: c.file, version: c.parts.join('.'), path: p, bytes: stat.size };
    } catch { /* try the next */ }
  }
  return undefined;
}
