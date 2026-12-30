import { isAdmin, track } from '../analytics';
import { readTree } from '../data';
import { findPerson, workspaceUser } from '../identity/directory';
import { spaceOf } from '../identity/library';
import { PARTITION } from '../identity/people';
import { actorOf } from '../identity/session';
import type { HostedEntry } from '../mcp/hosting';
import { shared } from '../shared';
import { getJson, store } from '../store';
import { readIndex } from './artifacts';
import { CODES, ToolError } from './errors';
import type { Principal } from './types';

/**
 * The service owners work in anyone's workspace through the connector. Two ways in:
 *
 * - `as_user` (an email or sign-in name) names the colleague whose workspace a call works in;
 * - the ID of a workshop, process, artifact or demo server that is not in the owner's own workspace finds the workspace that holds it.
 *
 * Either way the call runs in that workspace with the owner as its actor: the owner's GitHub Copilot runs the models, their quotas and
 * job list apply, and the usage log records the owner and the workspace. For anyone else `as_user` is refused, and an ID outside their own
 * workspace stays not found.
 */
export type Owned = 'workshop' | 'process' | 'artifact' | 'server';
type Index = Record<Owned, Map<string, string[]>>;

const TTL_MS = 5 * 60_000;
const state = shared('mcp-owners', () => ({ at: 0, index: undefined as Index | undefined, loading: undefined as Promise<Index> | undefined }));

/** Every workspace's workshops, processes, artifacts and demo servers, read once and kept for five minutes. */
async function build(): Promise<Index> {
  const parts = (await store().children('u/')).filter((p) => PARTITION.test(p));
  const index: Index = { workshop: new Map(), process: new Map(), artifact: new Map(), server: new Map() };
  const add = (kind: Owned, id: string, part: string) => index[kind].set(id, [...(index[kind].get(id) ?? []), part]);
  for (let i = 0; i < parts.length; i += 16) {
    await Promise.all(parts.slice(i, i + 16).map(async (part) => {
      const space = spaceOf(part);
      const [tree, artifacts, hosting] = await Promise.all([
        readTree(space).catch(() => null),
        readIndex(space).catch(() => []),
        getJson<{ servers?: HostedEntry[] }>(`u/${part}/hosting.json`).catch(() => null),
      ]);
      for (const w of tree?.workshops ?? []) add('workshop', w.id, part);
      for (const p of tree?.processes ?? []) add('process', p.id, part);
      for (const a of artifacts) add('artifact', a.artifact_id, part);
      for (const s of hosting?.servers ?? []) add('server', s.id, part);
    }));
  }
  return index;
}

async function index(fresh: boolean): Promise<Index> {
  if (!fresh && state.index && Date.now() - state.at < TTL_MS) return state.index;
  state.loading ??= build().then((i) => { state.index = i; state.at = Date.now(); return i; }).finally(() => { state.loading = undefined; });
  return state.loading;
}

/** The workspace (partition) that holds a thing, or undefined; read again once when it is not in the index. */
export async function ownerOf(kind: Owned, id: string): Promise<string | undefined> {
  const look = (i: Index) => i[kind].get(id);
  const found = look(await index(false)) ?? look(await index(true));
  if (!found?.length) return undefined;
  if (new Set(found).size > 1) throw new ToolError(CODES.VALIDATION_FAILED, `Two workspaces hold ${id}; it cannot be told apart.`, 'Pass as_user with the email of the person whose workspace you mean.');
  return found[0];
}

/** The thing a tool's arguments name, by the order a tool reads them. */
function named(args: Record<string, unknown>): { kind: Owned; id: string } | undefined {
  const one = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const workshop = one(args.workshop_id);
  if (workshop) return { kind: 'workshop', id: workshop };
  const artifact = one(args.artifact_id) ?? (Array.isArray(args.artifact_ids) ? one(args.artifact_ids[0]) : undefined);
  if (artifact) return { kind: 'artifact', id: artifact };
  const process = one(args.process_id);
  if (process) return { kind: 'process', id: process };
  const server = one(args.server_id);
  if (server) return { kind: 'server', id: server };
  return undefined;
}

/** Whether the caller's own workspace holds the thing (read from their own lists, never from the index). */
async function inOwnSpace(p: Principal, kind: Owned, id: string): Promise<boolean> {
  const me = actorOf(p.user);
  if (kind === 'workshop' || kind === 'process') {
    const tree = await readTree(me).catch(() => null);
    return Boolean(kind === 'workshop' ? tree?.workshops.some((w) => w.id === id) : tree?.processes.some((x) => x.id === id));
  }
  if (kind === 'artifact') return (await readIndex(me).catch(() => [])).some((a) => a.artifact_id === id);
  const hosting = await getJson<{ servers?: HostedEntry[] }>(`u/${me.partition}/hosting.json`).catch(() => null);
  return Boolean(hosting?.servers?.some((s) => s.id === id));
}

const inWorkspace = (p: Principal, partition: string, person: { name: string; email: string; upn?: string }): Principal =>
  ({ ...p, user: workspaceUser({ partition, name: person.name, email: person.email, upn: person.upn }, p.user) });

/**
 * The principal a tool call runs as. `asUser` (a service owner only) names a colleague's workspace; otherwise, for a service owner, the
 * thing the arguments name decides. Every call in someone else's workspace is recorded in the usage log against the owner and the
 * workspace.
 */
export async function principalFor(tool: string, p: Principal, args: Record<string, unknown>, asUser?: string): Promise<Principal> {
  const admin = isAdmin(p.user);
  if (asUser !== undefined && asUser.trim()) {
    if (!admin) {
      throw new ToolError(CODES.FORBIDDEN, 'Only the Studio\'s service owners can work in a colleague\'s workspace.', 'Leave out as_user to work in your own workspace.');
    }
    const person = await findPerson(asUser);
    if (!person) {
      throw new ToolError(CODES.NOT_FOUND, `No one with the email or sign-in name ${asUser.trim()} has a workspace in the Studio.`,
        'Check the address in get_usage_report (include people).');
    }
    if (person.partition === actorOf(p.user).partition) return p;
    const q = inWorkspace(p, person.partition, person);
    track(q.user, 'admin.connector', { d: tool });
    return q;
  }
  if (!admin) return p;
  const thing = named(args);
  if (!thing || await inOwnSpace(p, thing.kind, thing.id)) return p;
  const partition = await ownerOf(thing.kind, thing.id);
  if (!partition || partition === actorOf(p.user).partition) return p;
  const person = (await findPerson(partition).catch(() => undefined)) ?? { name: '', email: '' };
  const q = inWorkspace(p, partition, person);
  track(q.user, 'admin.connector', { d: tool, w: thing.kind === 'workshop' ? thing.id : undefined });
  return q;
}
