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
  { id: '2027-01-01', version: '2.19.0', title: 'whatsNew.r20270101.title', points: ['whatsNew.r20270101.p1', 'whatsNew.r20270101.p2'] },
  { id: '2026-12-31', version: '2.18.0', title: 'whatsNew.r20261231.title', points: ['whatsNew.r20261231.p1', 'whatsNew.r20261231.p2'] },
  { id: '2026-12-30', version: '2.17.0', title: 'whatsNew.r20261230.title', points: ['whatsNew.r20261230.p1', 'whatsNew.r20261230.p2'] },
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
