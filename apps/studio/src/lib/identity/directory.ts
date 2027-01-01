import { isAdmin, readUsage } from '../analytics';
import { readPortfolio } from '../insights/portfolio';
import { shared } from '../shared';
import { agentPartitions } from './autopilot';
import { LIBRARY_PARTITION } from './library';
import { PARTITION, readPeople, readPerson, type Person } from './people';
import { workspaceUser, type User } from './session';

export { workspaceUser };

/**
 * The service owners' directory: everyone with a workspace in the Studio, from the people records (lib/identity/people.ts), the names
 * the usage log holds for the last 90 days and the workspaces the portfolio reads, with how many workshops each holds for real
 * organisations. Service owners open a colleague's workspace from it; nobody else sees it.
 */
export type DirectoryEntry = Person & { workshops: number; customers: number };

const TTL_MS = 60_000;
const state = shared('people-directory', () => ({ at: 0, people: [] as DirectoryEntry[], loading: undefined as Promise<DirectoryEntry[]> | undefined }));

async function build(): Promise<DirectoryEntry[]> {
  const [records, events, portfolio, agents] = await Promise.all([
    readPeople().catch(() => [] as Person[]),
    readUsage(90).catch(() => []),
    readPortfolio().then((p) => p.facts).catch(() => []),
    agentPartitions().catch(() => new Set<string>()),
  ]);
  const map = new Map<string, DirectoryEntry>();
  const entry = (partition: string) => {
    let e = map.get(partition);
    if (!e) { e = { partition, name: '', email: '', workshops: 0, customers: 0 }; map.set(partition, e); }
    return e;
  };
  // The log is oldest first, so the newest name and email win. A paired Autopilot is in the log as itself, but it has no workspace.
  for (const e of events) {
    if (!PARTITION.test(e.u) || agents.has(e.u)) continue;
    const p = entry(e.u);
    if (e.n) p.name = e.n;
    if (e.e) p.email = e.e;
    if (!p.lastSeen || e.t > p.lastSeen) p.lastSeen = e.t;
  }
  for (const r of records) {
    const p = entry(r.partition);
    if (r.name) p.name = r.name;
    if (r.email) p.email = r.email;
    if (r.upn) p.upn = r.upn;
    if (r.lastSeen && (!p.lastSeen || r.lastSeen > p.lastSeen)) p.lastSeen = r.lastSeen;
  }
  const customers = new Map<string, Set<string>>();
  for (const f of portfolio) {
    if (!PARTITION.test(f.owner)) continue;
    const p = entry(f.owner);
    if (f.sample) continue;
    p.workshops++;
    if (!customers.has(f.owner)) customers.set(f.owner, new Set());
    customers.get(f.owner)!.add(f.customerId);
  }
  for (const [owner, set] of customers) entry(owner).customers = set.size;
  return [...map.values()]
    .filter((p) => p.partition !== LIBRARY_PARTITION)
    .sort((a, b) => (a.name ? 0 : 1) - (b.name ? 0 : 1) || a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
}

/** The directory, rebuilt at most once a minute (`fresh` forces it); callers that ask during a rebuild share it. */
export async function directory(fresh = false): Promise<DirectoryEntry[]> {
  if (!fresh && state.at && Date.now() - state.at < TTL_MS) return state.people;
  state.loading ??= build()
    .then((people) => { state.people = people; state.at = Date.now(); return people; })
    .finally(() => { state.loading = undefined; });
  return state.loading;
}

/** A person by storage partition, email or sign-in name (case does not matter). Of two workspaces with one email, the one seen last. */
export async function findPerson(who: string): Promise<Person | undefined> {
  const q = who.trim().toLowerCase();
  if (!q) return undefined;
  if (PARTITION.test(q)) {
    const record = await readPerson(q);
    if (record) return record;
    const listed = (await directory()).find((p) => p.partition === q) ?? (await directory(true)).find((p) => p.partition === q);
    return listed;
  }
  const match = (people: DirectoryEntry[]) => people
    .filter((p) => p.email.toLowerCase() === q || p.upn?.toLowerCase() === q)
    .sort((a, b) => (b.lastSeen ?? '').localeCompare(a.lastSeen ?? ''))[0];
  return match(await directory()) ?? match(await directory(true));
}

/** The cookie the home screen's workspace switch sets: the partition of the workspace a service owner works in. */
export const WORKSPACE_COOKIE = 'studio-workspace';

function cookieValue(header: string | null, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) { try { return decodeURIComponent(v.join('=')); } catch { return undefined; } }
  }
  return undefined;
}

/**
 * Whose workspace a web request works in: the colleague a service owner chose on the home screen, or the person who signed in. The
 * choice is honoured for service owners only, and only for a workspace the directory knows; for anyone else the cookie means nothing.
 */
export async function actingAs(user: User, cookieHeader: string | null): Promise<User> {
  const wanted = cookieValue(cookieHeader, WORKSPACE_COOKIE)?.toLowerCase();
  if (!wanted || !PARTITION.test(wanted) || wanted === user.partition || user.actor || !isAdmin(user)) return user;
  const person = await findPerson(wanted).catch(() => undefined);
  return person ? workspaceUser(person, user) : user;
}
