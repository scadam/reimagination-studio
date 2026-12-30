import { describe, expect, it } from 'vitest';
import { hideName } from './hide-name';
import { isReleaseId, openingIndex, releaseDay, RELEASES, unseenReleases } from './whats-new';

/** Whether version a (major.minor.patch) comes after version b. */
const later = (a: string, b: string) => {
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};

describe('what’s new', () => {
  it('shows the last two weeks of releases to someone who never looked (at least the newest), and only later ones after that', () => {
    expect(unseenReleases(undefined, new Date('2026-12-13T09:00:00Z'))).toEqual(RELEASES.filter((r) => r.id >= '2026-11-29'));
    expect(unseenReleases(undefined, new Date('2027-06-01T09:00:00Z'))).toEqual([RELEASES[0]]);
    expect(unseenReleases(RELEASES[0].id)).toEqual([]);
    expect(unseenReleases('2000-01-01')).toEqual(RELEASES);
  });

  it('keeps releases newest first, with at most three points each, in every language', () => {
    expect([...RELEASES].sort((a, b) => b.id.localeCompare(a.id))).toEqual(RELEASES);
    for (const r of RELEASES) {
      expect(isReleaseId(r.id)).toBe(true);
      expect(r.points.length).toBeLessThanOrEqual(3);
    }
    expect(isReleaseId('2026-12-10; drop')).toBe(false);
  });

  it('tells a second release on one day after the first, on the same day', () => {
    expect(isReleaseId('2026-12-13.2')).toBe(true);
    expect(isReleaseId('2026-12-13.')).toBe(false);
    expect(unseenReleases('2026-12-13').map((r) => r.id)).toEqual(RELEASES.filter((r) => r.id > '2026-12-13').map((r) => r.id));
    expect('2026-12-14' > '2026-12-13.2' && '2026-12-13.2' > '2026-12-13').toBe(true);
    expect(releaseDay({ id: '2026-12-13.2' })).toBe('2026-12-13');
  });

  it('gives every release its own version, the newest first', () => {
    for (const r of RELEASES) expect(r.version, r.id).toMatch(/^\d+\.\d+\.\d+$/);
    expect(new Set(RELEASES.map((r) => r.version)).size).toBe(RELEASES.length);
    for (let i = 1; i < RELEASES.length; i++) {
      expect(later(RELEASES[i - 1].version, RELEASES[i].version), `${RELEASES[i - 1].version} before ${RELEASES[i].version}`).toBe(true);
    }
  });

  it('opens at the newest release, or at the oldest unseen one when several are unseen', () => {
    expect(openingIndex([])).toBe(0);
    expect(openingIndex(unseenReleases(RELEASES[1].id))).toBe(0);
    expect(openingIndex(unseenReleases(RELEASES[2].id))).toBe(1);
    expect(openingIndex(unseenReleases('2000-01-01'))).toBe(RELEASES.length - 1);
  });
});

describe('hiding a customer’s name', () => {
  it('replaces every mention in any case, and leaves other text alone', () => {
    expect(hideName('Contoso claims - CONTOSO review', 'Contoso', 'Customer')).toBe('Customer claims - Customer review');
    expect(hideName('Claims (A+B) review', 'A+B', 'Customer')).toBe('Claims (Customer) review');
    expect(hideName('Claims review', '', 'Customer')).toBe('Claims review');
  });
});
