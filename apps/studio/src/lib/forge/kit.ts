import { guide } from '../guide';

/**
 * The files every Cowork skill in the experience frame carries, supplied by the Studio from config/authoring/kit: the output kit
 * (cwkit.py: readers, check and build) and the sample writer. They are added when a package is saved and never authored.
 */
export const KIT: ReadonlyArray<readonly [string, string]> = [['scripts/cwkit.py', 'kit/cwkit.py'], ['scripts/sample_files.py', 'kit/sample_files.py']];
/** The package paths of the kit files, which the Studio supplies and no one authors. */
export const KIT_PATHS = new Set(KIT.map(([p]) => p));
/** The kit files at their package paths, with the Studio's current copy of each. */
export const kitFiles = (): [string, string][] => KIT.map(([p, g]) => [p, guide(g)]);
/** The Studio's current copy of a kit file, by its package path, or undefined for any other path. */
export const kitBody = (path: string): string | undefined => { const g = KIT.find(([p]) => p === path)?.[1]; return g ? guide(g) : undefined; };
/** Whether a package file is the Studio's own copy of a kit file, as it stands. */
export const isKitCopy = (path: string, body: string): boolean => KIT.some(([p, g]) => p === path && body === guide(g));
