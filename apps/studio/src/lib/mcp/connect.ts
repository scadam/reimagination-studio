import { getWorkshop, newId, NotFound, now, updateWorkshop } from '../data';
import type { User } from '../identity/session';
import type { ConnectorAuth, ServerRef } from '../model';
import { checkAuth, cleanHeaders, ConfigError, parseServerConfig } from './config';
import { discoverServer, SignInNeeded } from './servers';

/** What a person gives to connect servers: the address or JSON pasted, and the sign-in and headers chosen where it gives none. */
export type ConnectInput = {
  /** An https address, or a JSON configuration with one or more servers. */
  config: string;
  /** The sign-in chosen in the form, for servers whose configuration does not say. */
  auth?: unknown;
  /** Headers chosen in the form for listing the tools once, for servers whose configuration gives none. */
  headers?: unknown;
};

/**
 * Lists each server's tools and adds it to the workshop as a connected server, with how Cowork signs in to it. A server already connected
 * at the same address is refreshed (its name, tools and sign-in) rather than added twice. Nothing given for listing the tools is kept.
 */
export async function connectServers(user: User, workshopId: string, input: ConnectInput): Promise<ServerRef[]> {
  const specs = parseServerConfig(input.config);
  const formAuth = input.auth === undefined || input.auth === null ? undefined : checkAuth(input.auth, 'The sign-in');
  const formHeaders = cleanHeaders(input.headers);
  const refs: ServerRef[] = [];
  for (const spec of specs) {
    const auth: ConnectorAuth = spec.auth.type !== 'None' ? spec.auth : formAuth ?? spec.auth;
    const label = specs.length > 1 ? `${spec.name ?? new URL(spec.url).hostname}: ` : '';
    let found: Awaited<ReturnType<typeof discoverServer>>;
    try {
      found = await discoverServer(spec.url, { headers: spec.headers ?? formHeaders });
    } catch (error) {
      // A server that needs sign-in even to list its tools can still be connected with the tools its configuration lists.
      if (error instanceof SignInNeeded && spec.tools?.length) found = { name: spec.name ?? new URL(spec.url).hostname, tools: spec.tools };
      else throw new ConfigError(`${label}${(error as Error).message}`);
    }
    if (!found.tools.length) throw new ConfigError(`${label}The server lists no tools.`);
    refs.push({
      id: newId('m_'), kind: 'connected', name: (spec.name || found.name).slice(0, 120), url: spec.url,
      toolNames: found.tools.map((t) => t.name), tools: found.tools, ...(found.apps?.length ? { apps: found.apps } : {}), createdAt: now(),
      ...(auth.type !== 'None' ? { auth } : {}),
    });
  }
  await updateWorkshop(user, workshopId, (w) => {
    for (const ref of refs) {
      const same = w.servers.find((s) => s.kind === 'connected' && s.url === ref.url);
      if (!same) { w.servers.push(ref); continue; }
      same.name = ref.name; same.toolNames = ref.toolNames; same.tools = ref.tools;
      if (ref.apps) same.apps = ref.apps; else delete same.apps;
      if (ref.auth) same.auth = ref.auth; else delete same.auth;
      ref.id = same.id; ref.createdAt = same.createdAt;
    }
  });
  return refs;
}

/** Changes how Cowork signs in to a connected server; None removes the sign-in. */
export async function setServerAuth(user: User, workshopId: string, serverId: string, raw: unknown): Promise<ConnectorAuth> {
  const auth = checkAuth(raw, 'The sign-in');
  await updateWorkshop(user, workshopId, (w) => {
    const s = w.servers.find((x) => x.id === serverId);
    if (!s) throw new NotFound('Server not found.');
    if (s.kind !== 'connected') throw new ConfigError('Demo servers need no sign-in.');
    if (auth.type === 'None') delete s.auth; else s.auth = auth;
  });
  return auth;
}

/**
 * Lists a connected server's tools again (they change as the system does), keeping its name and how Cowork signs in. Headers given for
 * listing them are used once and never kept.
 */
export async function refreshServer(user: User, workshopId: string, serverId: string, headers?: unknown): Promise<ServerRef> {
  const server = (await getWorkshop(user, workshopId)).servers.find((s) => s.id === serverId);
  if (!server) throw new NotFound('Server not found.');
  if (server.kind !== 'connected') throw new ConfigError('Only a connected server lists its tools again.');
  let found: Awaited<ReturnType<typeof discoverServer>>;
  try { found = await discoverServer(server.url, { headers: cleanHeaders(headers) }); } catch (error) { throw new ConfigError((error as Error).message); }
  if (!found.tools.length) throw new ConfigError('The server lists no tools.');
  return updateWorkshop(user, workshopId, (w) => {
    const s = w.servers.find((x) => x.id === serverId);
    if (!s) throw new NotFound('Server not found.');
    s.tools = found.tools;
    s.toolNames = found.tools.map((t) => t.name);
    if (found.apps?.length) s.apps = found.apps; else delete s.apps;
    return { ...s };
  });
}
