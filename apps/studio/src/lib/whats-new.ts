import type { Key } from './i18n/translate';

/**
 * What changed in each release, newest first, for the top bar's What's new and for Cowork (get_studio_status): its id (the release
 * date, yyyy-mm-dd, with .2, .3… for a second release on one day, so that ids still sort in release order), its version, a title and
 * at most three short points, as message keys so that every language has them. Add the newest release first, with its messages in every
 * catalogue.
 *
 * Every release has its own version, the Studio's and its Cowork plugin's together. A release that ships a new Cowork plugin takes
 * that plugin's version (`version` in plugins/reimagination-studio/manifest.json). A release of the Studio alone takes the next patch
 * number after the latest release: 2.14.1 after 2.14.0.
 */
export type Release = { id: string; version: string; title: Key; points: Key[] };
export const RELEASES: Release[] = [
  { id: '2026-12-30', version: '2.17.0', title: 'whatsNew.r20261230.title', points: ['whatsNew.r20261230.p1', 'whatsNew.r20261230.p2'] },
  { id: '2026-12-18.2', version: '2.16.3', title: 'downloads.launchpad.title', points: ['whatsNew.r20261218b.p1'] },
  { id: '2026-12-18', version: '2.16.2', title: 'whatsNew.r20261218.title', points: ['whatsNew.r20261218.p1', 'whatsNew.r20261218.p2'] },
  { id: '2026-12-17.3', version: '2.16.1', title: 'whatsNew.r20261217c.title', points: ['whatsNew.r20261217c.p1', 'whatsNew.r20261217c.p2'] },
  { id: '2026-12-17.2', version: '2.16.0', title: 'whatsNew.r20261217b.title', points: ['whatsNew.r20261217b.p1', 'whatsNew.r20261217b.p2'] },
  { id: '2026-12-17', version: '2.15.0', title: 'whatsNew.r20261217.title', points: ['whatsNew.r20261217.p1', 'whatsNew.r20261217.p2'] },
  { id: '2026-12-13.2', version: '2.14.1', title: 'whatsNew.r20261213b.title', points: ['whatsNew.r20261213b.p1', 'whatsNew.r20261213b.p2', 'whatsNew.r20261213b.p3'] },
  { id: '2026-12-13', version: '2.14.0', title: 'whatsNew.r20261213.title', points: ['whatsNew.r20261213.p1', 'whatsNew.r20261213.p2'] },
  { id: '2026-12-12', version: '2.13.1', title: 'whatsNew.r20261212.title', points: ['whatsNew.r20261212.p1', 'whatsNew.r20261212.p2'] },
  { id: '2026-12-10', version: '2.13.0', title: 'whatsNew.r20261210.title', points: ['whatsNew.r20261210.p1', 'whatsNew.r20261210.p2', 'whatsNew.r20261210.p3'] },
];

/**
 * The releases a person has not seen yet: everything after the one they last saw. Someone who never looked sees the releases of the
 * last two weeks (at least the newest), so a release made a day after a bigger one does not hide it.
 */
export function unseenReleases(seen?: string, now = new Date()): Release[] {
  if (!seen) {
    const since = new Date(now.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);
    const recent = RELEASES.filter((r) => r.id >= since);
    return recent.length ? recent : RELEASES.slice(0, 1);
  }
  return RELEASES.filter((r) => r.id > seen);
}

/**
 * Where What's new opens, as an index in RELEASES. Someone with several releases unseen starts at the oldest of them, so that Newer
 * walks them forward to the latest; anyone else starts at the newest.
 */
export function openingIndex(unseen: readonly Release[]): number {
  if (unseen.length < 2) return 0;
  const oldest = unseen.reduce((a, r) => (r.id < a.id ? r : a));
  return Math.max(0, RELEASES.findIndex((r) => r.id === oldest.id));
}

/** A release id as settings keep it: its date, with the number of a second release on the same day. */
export const isReleaseId = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(\.\d{1,2})?$/.test(v);

/** The day a release was made, yyyy-mm-dd. */
export const releaseDay = (r: Pick<Release, 'id'>): string => r.id.slice(0, 10);
