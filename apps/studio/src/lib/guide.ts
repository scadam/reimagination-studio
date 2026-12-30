import { readFileSync } from 'node:fs';
import { repoPath } from './env';

const cache = new Map<string, string>();

/** Read a file from config/authoring (cached). */
export function guide(name: string): string {
  if (!cache.has(name)) cache.set(name, readFileSync(repoPath('config', 'authoring', name), 'utf8'));
  return cache.get(name)!;
}
