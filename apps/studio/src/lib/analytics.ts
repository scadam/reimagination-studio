import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { repoPath } from './env';
import { notePerson } from './identity/people';
import { actorOf, type User } from './identity/session';
import { categoryOf, type UsageEvent } from './insights/events';
import { shared } from './shared';
import { store } from './store';

export { categoryOf, type UsageEvent };

/**
 * Usage analytics for the service owners: who uses the studio, how often and for what. Events carry the user's
 * name and email, the action, the workshop id and timings; never evidence, prompts or outputs. They are buffered
 * and written as small JSON-lines blobs per day under `analytics/`. What the owners see of them is built in
 * lib/insights.
 */
type Who = Pick<User, 'partition' | 'email' | 'name'> & { actor?: User };

const state = shared('analytics', () => ({
  buffer: [] as UsageEvent[],
  seen: new Map<string, number>(),
  timer: undefined as ReturnType<typeof setTimeout> | undefined,
  instance: randomBytes(3).toString('hex'),
  hooked: false,
}));

/**
 * Writes the buffered events to storage, one blob per day under `analytics/<day>/`: every 20 seconds, at 50 events, when the replica
 * stops and before usage is read. Events whose write fails go back into the buffer while it holds fewer than 5,000.
 */
export async function flushUsage(): Promise<void> {
  if (!state.buffer.length) return;
  const events = state.buffer.splice(0);
  const byDay = new Map<string, UsageEvent[]>();
  for (const e of events) byDay.set(e.t.slice(0, 10), [...(byDay.get(e.t.slice(0, 10)) ?? []), e]);
  for (const [day, list] of byDay) {
    const key = `analytics/${day}/${new Date().toISOString().slice(11, 19).replace(/:/g, '')}-${state.instance}-${randomBytes(3).toString('hex')}.jsonl`;
    try {
      await store().putBytes(key, Buffer.from(`${list.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8'), 'application/x-ndjson');
    } catch (error) {
      console.error('[analytics] write failed:', (error as Error).message);
      if (state.buffer.length < 5000) state.buffer.unshift(...list);
    }
  }
}

function schedule() {
  if (!state.hooked) {
    state.hooked = true;
    process.once('SIGTERM', () => void flushUsage());
  }
  if (state.buffer.length >= 50) { void flushUsage(); return; }
  if (!state.timer) {
    state.timer = setTimeout(() => { state.timer = undefined; void flushUsage(); }, 20_000);
    state.timer.unref?.();
  }
}

/**
 * Records an action against the person who took it. When a service owner works in a colleague's workspace the action is theirs,
 * and `o` names the workspace it was taken in.
 */
export function track(who: Who, action: string, extra: Omit<UsageEvent, 't' | 'u' | 'e' | 'n' | 'a' | 'o'> = {}): void {
  if (process.env.STUDIO_ANALYTICS === 'off') return;
  const clean = Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined && v !== '')) as typeof extra;
  if (clean.err) clean.err = clean.err.slice(0, 200);
  if (clean.d) clean.d = clean.d.slice(0, 120);
  const by = who.actor ?? who;
  state.buffer.push({ t: new Date().toISOString(), u: by.partition, e: by.email, n: by.name, a: action, ...clean, ...(who.actor ? { o: who.partition } : {}) });
  schedule();
}

/** One "visit" per person per half hour of activity; the visit also keeps the person in the service owners' directory. */
export function touch(user: User): void {
  const me = actorOf(user);
  const now = Date.now();
  const last = state.seen.get(me.partition) ?? 0;
  state.seen.set(me.partition, now);
  if (now - last > 30 * 60_000) {
    track(me, 'visit');
    void notePerson(me);
  }
}

let admins: Set<string> | undefined;
/** The service owners in config/access.yaml (platform_admins) plus STUDIO_ADMINS; a local developer is an admin. */
export function isAdmin(user: User): boolean {
  if (actorOf(user).local) return true;
  if (!admins) {
    admins = new Set<string>();
    try {
      const policy = parse(readFileSync(repoPath('config', 'access.yaml'), 'utf8')) as { platform_admins?: { upn?: string; email?: string }[] };
      for (const a of policy.platform_admins ?? []) for (const id of [a.upn, a.email]) if (id) admins.add(id.trim().toLowerCase());
    } catch (error) {
      console.error('[analytics] access.yaml unreadable:', (error as Error).message);
    }
    for (const id of (process.env.STUDIO_ADMINS ?? '').split(',')) if (id.trim()) admins.add(id.trim().toLowerCase());
  }
  const me = actorOf(user);
  return [me.email, me.upn].some((id) => Boolean(id) && admins!.has(id!.toLowerCase()));
}

let promoters: { ids: Set<string>; names: string[] } | undefined;
/** The library's promoters in config/access.yaml (library_promoters) plus STUDIO_LIBRARY_PROMOTERS: by sign-in, and by name for the page. */
function libraryPromoters(): { ids: Set<string>; names: string[] } {
  if (promoters) return promoters;
  const ids = new Set<string>();
  const names: string[] = [];
  try {
    const policy = parse(readFileSync(repoPath('config', 'access.yaml'), 'utf8')) as { library_promoters?: { who?: string; upn?: string; email?: string }[] };
    for (const p of policy.library_promoters ?? []) {
      for (const id of [p.upn, p.email]) if (id) ids.add(id.trim().toLowerCase());
      if (p.who?.trim()) names.push(p.who.trim());
    }
  } catch (error) {
    console.error('[analytics] access.yaml unreadable:', (error as Error).message);
  }
  for (const id of (process.env.STUDIO_LIBRARY_PROMOTERS ?? '').split(',')) if (id.trim()) ids.add(id.trim().toLowerCase());
  return (promoters = { ids, names });
}

/**
 * Whether a service owner may change the Copilot Cowork scenario library from the Studio: promote a skill, make its movie, improve,
 * publish or discard a promotion. Only the library's promoters may (a local developer may); every service owner can see the tab.
 */
export function isLibraryPromoter(user: User): boolean {
  if (!isAdmin(user)) return false;
  const me = actorOf(user);
  return me.local || [me.email, me.upn].some((id) => Boolean(id) && libraryPromoters().ids.has(id!.toLowerCase()));
}

/** The library's promoters by name, as config/access.yaml lists them, for the page to say who can promote. */
export const libraryPromoterNames = () => libraryPromoters().names;

const DAY = 86_400_000;
/** Past days do not change, so they are kept for a few minutes (a late write from another replica is then picked up). */
const past = shared('analytics-days', () => new Map<string, { at: number; events: UsageEvent[] }>());
const PAST_TTL = 10 * 60_000;
const PAST_EVENTS = 400_000;

/** A day's events, and how many reads of it failed. Only a day read in full is kept: a failure must not be remembered as an empty day. */
async function readDay(day: string, today: string): Promise<{ events: UsageEvent[]; failed: number }> {
  const hit = past.get(day);
  if (hit && day !== today && Date.now() - hit.at < PAST_TTL) return { events: hit.events, failed: 0 };
  let failed = 0;
  const keys = await store().list(`analytics/${day}/`).catch((error) => { failed++; console.warn(`[analytics] ${day} could not be listed:`, (error as Error).message); return [] as string[]; });
  const events: UsageEvent[] = [];
  for (let i = 0; i < keys.length; i += 40) {
    const chunk = await Promise.all(keys.slice(i, i + 40).map((k) => store().getBytes(k).catch((error) => { failed++; console.warn(`[analytics] ${k} could not be read:`, (error as Error).message); return null; })));
    for (const bytes of chunk) {
      if (!bytes) continue;
      for (const line of bytes.toString('utf8').split('\n')) {
        if (!line.trim()) continue;
        try {
          const e = JSON.parse(line) as UsageEvent;
          if (typeof e?.t === 'string' && typeof e.a === 'string' && typeof e.u === 'string') events.push(e);
        } catch { /* a torn line is skipped */ }
      }
    }
  }
  if (day !== today && !failed) {
    past.set(day, { at: Date.now(), events });
    let held = 0;
    for (const v of past.values()) held += v.events.length;
    for (const d of [...past.keys()].sort()) { if (held <= PAST_EVENTS || past.size <= 1) break; held -= past.get(d)!.events.length; past.delete(d); }
  }
  return { events, failed };
}

/** The events of the last `span` days, today included, oldest first, and how many reads failed (so the numbers may be low). */
export async function readUsageCounted(span: number, now = Date.now()): Promise<{ events: UsageEvent[]; failed: number }> {
  await flushUsage();
  const today = new Date(now).toISOString().slice(0, 10);
  const first = new Date(now - (span - 1) * DAY).toISOString().slice(0, 10);
  let failed = 0;
  const listed = await store().children('analytics/').catch((error) => { failed++; console.warn('[analytics] the days could not be listed:', (error as Error).message); return [] as string[]; });
  const folders = listed.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= first && d <= today).sort();
  const out: UsageEvent[] = [];
  for (let i = 0; i < folders.length; i += 8) {
    for (const day of await Promise.all(folders.slice(i, i + 8).map((d) => readDay(d, today)))) {
      failed += day.failed;
      for (const e of day.events) out.push(e);
    }
  }
  return { events: out.sort((a, b) => a.t.localeCompare(b.t)), failed };
}

/** The events of the last `span` days, today included, oldest first. */
export async function readUsage(span: number, now = Date.now()): Promise<UsageEvent[]> {
  return (await readUsageCounted(span, now)).events;
}
