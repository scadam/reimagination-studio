import type { ConnectorAuth, ConnectorAuthType } from '../model';
import { fitText } from '../text-fit';

/**
 * A connected MCP server as a person gives it: an https address, or the JSON the MCP world already uses for one: VS Code's mcp.json
 * (`servers`), Claude's and Cursor's (`mcpServers`), the MCP registry's server.json (`remotes`), a Microsoft 365 app manifest's
 * `agentConnectors` (v1.29), or a plain `{ url, name, auth }`. Each server may say how Cowork signs in to it, as the plugin manifest
 * writes it: no sign-in, or a registration in Microsoft's vault named by its reference ID (the secret itself never comes here).
 * Headers are kept only for the one call that lists the server's tools, for a server that needs sign-in even for that.
 */
export const AUTH_TYPES: readonly ConnectorAuthType[] = ['None', 'OAuthPluginVault', 'ApiKeyPluginVault', 'DynamicClientRegistration', 'AzureKeyVault'];
/** Most servers one paste may connect. */
export const MAX_SERVERS_AT_ONCE = 10;
/** The longest reference ID of a sign-in registration accepted, in characters. */
export const MAX_REFERENCE_ID = 128;

/** One server found in what a person pasted: its https address, its name, how Cowork signs in to it, and what helps list its tools. */
export type ServerSpec = {
  url: string;
  name?: string;
  auth: ConnectorAuth;
  /** For listing the tools once; never stored. */
  headers?: Record<string, string>;
  /** The tools as the config lists them, for a server whose tools cannot be listed without sign-in. */
  tools?: { name: string; description: string }[];
};

/** A pasted configuration or sign-in setting that cannot be used; its message tells the person what to change. */
export class ConfigError extends Error {}

const ALIASES: Record<string, ConnectorAuthType> = {
  none: 'None', anonymous: 'None', noauth: 'None',
  oauthpluginvault: 'OAuthPluginVault', oauth: 'OAuthPluginVault', oauth2: 'OAuthPluginVault', 'oauth2.0': 'OAuthPluginVault',
  apikeypluginvault: 'ApiKeyPluginVault', apikey: 'ApiKeyPluginVault',
  dynamicclientregistration: 'DynamicClientRegistration', dcr: 'DynamicClientRegistration',
  azurekeyvault: 'AzureKeyVault',
};
/** The auth type as the manifest spells it, from any reasonable spelling ("OAuth", "api_key", "None"); undefined when it is not one. */
export function authType(value: unknown): ConnectorAuthType | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim().toLowerCase().replace(/\s+/g, '');
  return ALIASES[v] ?? ALIASES[v.replace(/[_-]/g, '')];
}

/** Checks an auth setting: a known type, and a reference ID wherever the type needs one. */
export function checkAuth(raw: unknown, where = 'The server'): ConnectorAuth {
  if (raw === undefined || raw === null) return { type: 'None' };
  if (typeof raw === 'string') return checkAuth({ type: raw }, where);
  if (typeof raw !== 'object') throw new ConfigError(`${where}: the authorisation must be an object with a type.`);
  const r = raw as Record<string, unknown>;
  const type = authType(r.type ?? r.authType ?? r.kind);
  if (!type) throw new ConfigError(`${where}: the authorisation type must be one of ${AUTH_TYPES.join(', ')}.`);
  if (type === 'None') return { type };
  const ref = r.referenceId ?? r.reference_id ?? r.referenceID ?? r.id;
  const referenceId = typeof ref === 'string' ? ref.trim() : '';
  if (!referenceId) throw new ConfigError(`${where}: ${type} needs the reference ID of its registration (from the Teams Developer Portal or the admin centre).`);
  if (referenceId.length > MAX_REFERENCE_ID) throw new ConfigError(`${where}: the reference ID is longer than ${MAX_REFERENCE_ID} characters.`);
  if (/[\s"'<>]/.test(referenceId)) throw new ConfigError(`${where}: the reference ID has characters a reference ID never has.`);
  return { type, referenceId };
}

/** An https address; a plain address keeps the Studio's own messages (they are translated), an entry in a JSON names where it is. */
function httpsUrl(value: unknown, where?: string): string {
  const s = typeof value === 'string' ? value.trim() : '';
  let url: URL;
  try { url = new URL(s); } catch { throw new ConfigError(where ? `${where}: give the server's https address.` : 'Enter a valid https URL.'); }
  if (url.protocol !== 'https:') throw new ConfigError(where ? `${where}: only https MCP servers can be connected.` : 'Only https MCP servers can be connected.');
  return url.toString();
}

const HEADER_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const NOT_SENT = new Set(['host', 'content-type', 'accept', 'content-length', 'connection', 'cookie', 'mcp-session-id', 'transfer-encoding']);
/** Headers for listing the tools: names and values that can be sent as they are (placeholders such as ${input:token} are left out). */
export function cleanHeaders(raw: unknown): Record<string, string> | undefined {
  const pairs: [string, unknown][] = Array.isArray(raw)
    ? raw.filter((h): h is Record<string, unknown> => Boolean(h) && typeof h === 'object').map((h) => [String(h.name ?? ''), h.value])
    : raw && typeof raw === 'object' ? Object.entries(raw as Record<string, unknown>) : [];
  const out: Record<string, string> = {};
  for (const [name, value] of pairs) {
    if (!HEADER_NAME.test(name) || NOT_SENT.has(name.toLowerCase()) || typeof value !== 'string') continue;
    const v = value.trim();
    if (!v || v.length > 4096 || /\$\{[^}]*\}|[\r\n]/.test(v)) continue;
    out[name] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

function toolList(raw: unknown): ServerSpec['tools'] {
  if (!Array.isArray(raw)) return undefined;
  const tools = raw.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && typeof (x as { name?: unknown }).name === 'string')
    .map((x) => ({ name: String(x.name).trim(), description: typeof x.description === 'string' ? fitText(x.description, 600) : '' }))
    .filter((x) => /^[A-Za-z0-9_.-]{1,64}$/.test(x.name));
  return tools.length ? tools.slice(0, 80) : undefined;
}

/** One server entry from any of the shapes, or undefined when the entry runs locally (a command) rather than at an address. */
function entry(raw: Record<string, unknown>, key: string | undefined, where: string): ServerSpec | undefined {
  const remote = (raw.toolSource as { remoteMcpServer?: Record<string, unknown> } | undefined)?.remoteMcpServer;
  if (remote) {
    return {
      url: httpsUrl(remote.mcpServerUrl, where), auth: checkAuth(remote.authorization, where),
      ...(typeof raw.displayName === 'string' ? { name: raw.displayName.trim() } : typeof raw.id === 'string' ? { name: raw.id } : {}),
    };
  }
  if (Array.isArray(raw.remotes)) {
    const r = (raw.remotes as Record<string, unknown>[]).find((x) => x && typeof x.url === 'string' && x.type !== 'sse') ?? (raw.remotes as Record<string, unknown>[])[0];
    if (!r) throw new ConfigError(`${where}: the server lists no remote address.`);
    const title = typeof raw.title === 'string' ? raw.title : typeof raw.name === 'string' ? raw.name.split('/').pop() : undefined;
    return { url: httpsUrl(r.url, where), auth: checkAuth(raw.authorization ?? raw.auth, where), ...(title ? { name: title } : {}), ...(cleanHeaders(r.headers) ? { headers: cleanHeaders(r.headers) } : {}), ...(toolList(raw.tools) ? { tools: toolList(raw.tools) } : {}) };
  }
  const address = raw.url ?? raw.serverUrl ?? raw.httpUrl ?? raw.mcpServerUrl;
  if (address === undefined) {
    if (raw.command) return undefined;
    throw new ConfigError(`${where}: give the server's https address (url).`);
  }
  const name = typeof raw.name === 'string' ? raw.name : typeof raw.displayName === 'string' ? raw.displayName : key;
  return {
    url: httpsUrl(address, where), auth: checkAuth(raw.authorization ?? raw.auth, where),
    ...(name ? { name: name.trim() } : {}), ...(cleanHeaders(raw.headers) ? { headers: cleanHeaders(raw.headers) } : {}), ...(toolList(raw.tools) ? { tools: toolList(raw.tools) } : {}),
  };
}

/** The servers in what a person pasted: an https address or one of the JSON shapes above. */
export function parseServerConfig(input: string): ServerSpec[] {
  const text = input.trim();
  if (!text) throw new ConfigError('Paste the server\'s https address or its JSON configuration.');
  if (!/^[[{]/.test(text)) return [{ url: httpsUrl(text), auth: { type: 'None' } }];
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new ConfigError('That is not valid JSON. Paste an https address, or the configuration as JSON.'); }
  const specs: ServerSpec[] = [];
  let local = 0;
  const add = (raw: unknown, key: string | undefined, where: string) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ConfigError(`${where} is not a server entry.`);
    const s = entry(raw as Record<string, unknown>, key, where);
    if (s) specs.push(s); else local++;
  };
  const named = (map: unknown, label: string) => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw new ConfigError(`"${label}" must map each server's name to its settings.`);
    for (const [k, v] of Object.entries(map as Record<string, unknown>)) add(v, k, `Server "${k}"`);
  };
  if (Array.isArray(data)) data.forEach((x, i) => add(x, undefined, `Server ${i + 1}`));
  else if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    if (d.mcpServers !== undefined) named(d.mcpServers, 'mcpServers');
    else if (d.servers !== undefined) named(d.servers, 'servers');
    else if (Array.isArray(d.agentConnectors)) (d.agentConnectors as unknown[]).forEach((x, i) => add(x, undefined, `Connector ${i + 1}`));
    else add(d, undefined, 'The server');
  } else throw new ConfigError('Paste an https address, or the configuration as a JSON object.');
  if (!specs.length) throw new ConfigError(local ? 'These servers run on a computer (a command), not at an address: only https MCP servers can be connected.' : 'No server was found in that configuration.');
  if (specs.length > MAX_SERVERS_AT_ONCE) throw new ConfigError(`Connect at most ${MAX_SERVERS_AT_ONCE} servers at once.`);
  return specs;
}
