import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { repoPath } from './env';

/**
 * The Reimagination Studio plugin for Cowork, where it is packaged with the studio as a zip: in config/cowork-plugin, named
 * reimagination-studio-<version>.zip. It is the plugin that builds a demo for a customer meeting, logs work in the studio and fetches a
 * customer's files in Cowork (it is not the plugin the Skills tab exports from a workshop). The studio offers the newest it finds, with
 * the version taken from the file name; without one it packs the plugin's source for itself (lib/plugin-offer.ts).
 */
export type PluginAsset = { file: string; version: string; bytes: number; path: string };

const NAME = /^reimagination-studio-(\d{1,4})\.(\d{1,4})\.(\d{1,4})\.zip$/;

/** The folder the packaged plugin zips are kept in: config/cowork-plugin. */
export const pluginFolder = () => repoPath('config', 'cowork-plugin');

/** The newest plugin zip in the folder (a real, non-empty file), or nothing when none is packaged. */
export function pluginAsset(folder = pluginFolder()): PluginAsset | undefined {
  let names: string[];
  try { names = readdirSync(folder); } catch { return undefined; }
  const found = names.flatMap((file) => {
    const m = NAME.exec(file);
    return m ? [{ file, parts: [Number(m[1]), Number(m[2]), Number(m[3])] }] : [];
  }).sort((a, b) => b.parts[0] - a.parts[0] || b.parts[1] - a.parts[1] || b.parts[2] - a.parts[2]);
  for (const candidate of found) {
    const file = path.join(folder, candidate.file);
    try {
      const stat = statSync(file);
      if (stat.isFile() && stat.size > 0) return { file: candidate.file, version: candidate.parts.join('.'), bytes: stat.size, path: file };
    } catch { /* not readable: try the next one */ }
  }
  return undefined;
}
