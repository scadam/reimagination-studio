import { existsSync, readFileSync } from 'node:fs';
import type { JsonWebKey } from 'node:crypto';
import { parse } from 'yaml';
import { z } from 'zod';
import { isDeployed, isDemo, isLocal, publicOrigin, repoPath } from '../env';
import { accessPolicy } from '../identity/access';
import contract from './contract/tools.json';

/** The tool contract this endpoint serves (generated in docs/reference/mcp-endpoint; `npm run check:mcp` keeps the copies equal). */
export type ToolDef = { name: string; description: string; inputSchema: Record<string, unknown>; outputSchema?: Record<string, unknown>; annotations?: Record<string, unknown> };
/** The tool contract served here, from contract/tools.json: its version, the tools that change something, and each tool's description, schemas and hints. */
export const CONTRACT = contract as unknown as { contract_version: string; changes?: string[]; tools: ToolDef[] };
/** The name the endpoint gives itself when a client connects. */
export const SERVER_NAME = 'reimagination-studio';

const Limits = z.object({
  max_request_mb: z.number().default(64),
  max_evidence_mb: z.number().default(25),
  max_files_per_call: z.number().default(8),
  inline_max_mb: z.number().positive().default(2),
  max_image_mb: z.number().default(20),
  max_task_finder_kb: z.number().default(64),
  max_accounts_per_personalise: z.number().default(50),
  link_minutes: z.number().default(15),
  tool_call_seconds: z.number().default(30),
});
const RateLimits = z.object({ calls_per_minute: z.number().default(120), concurrent_jobs: z.number().default(3) });
const Hosting = z.object({ default_days: z.number().default(30), max_days: z.number().default(90), library_days: z.number().default(365) });

const Config = z.object({
  enabled: z.boolean().default(true),
  client_id: z.string().default(''),
  scope: z.string().default('Studio.ReadWrite'),
  audiences: z.array(z.string()).default([]),
  jwks_uri: z.string().default('https://login.microsoftonline.com/common/discovery/v2.0/keys'),
  authorization_server: z.string().default(''),
  limits: Limits.default(() => Limits.parse({})),
  rate_limits: RateLimits.default(() => RateLimits.parse({})),
  hosting: Hosting.default(() => Hosting.parse({})),
  onedrive_delivery: z.boolean().default(false),
  confirm_changes: z.boolean().default(false),
});
/**
 * The endpoint's settings from config/mcp.yaml, with defaults: whether it is on, the tokens it accepts (client, scope, audiences, signing
 * keys, authorisation server), its size and rate limits, how many days demo servers are hosted, whether OneDrive delivery is on, and
 * whether Copilot Cowork asks the user before a tool that changes something.
 */
export type McpConfig = z.infer<typeof Config>;

let cached: McpConfig | undefined;
/** Where clients sign people in: the one tenant of a single-tenant app registration (Entra refuses any wider address for it), else any organisation. */
function signInAuthority(): string {
  const { tenancy, allowed_tenants: tenants } = accessPolicy();
  return `https://login.microsoftonline.com/${tenancy.shape === 'single-tenant' && tenants.length === 1 ? tenants[0].tenant_id : 'organizations'}/v2.0`;
}

/** The endpoint's settings, read once and cached; STUDIO_MCP_CLIENT_ID and STUDIO_MCP_ENABLED=0 override the file. */
export function mcpConfig(): McpConfig {
  if (cached) return cached;
  const file = repoPath('config', 'mcp.yaml');
  const parsed = Config.parse(existsSync(file) ? parse(readFileSync(file, 'utf8')) ?? {} : {});
  const fromEnv = process.env.STUDIO_MCP_CLIENT_ID?.trim();
  if (fromEnv) parsed.client_id = fromEnv;
  if (process.env.STUDIO_MCP_ENABLED === '0') parsed.enabled = false;
  parsed.authorization_server ||= signInAuthority();
  return (cached = parsed);
}
/** Forgets the cached settings, so that the next call reads them again (for tests). */
export const resetMcpConfig = () => { cached = undefined; };

/** The test signing keys (development only): tokens signed by them are accepted with the tenant and client they name. */
export type TestKeys = {
  jwks: { keys: JsonWebKeyWithKid[] };
  clientId: string;
  tenantId: string;
  curators: string[];
};
/** A public signing key as a key set lists it, with its key ID. */
export type JsonWebKeyWithKid = JsonWebKey & { kid?: string };

const looksLikeProduction = () => process.env.NODE_ENV === 'production' || isDeployed();

/** The studio never starts with the test key set outside development: anyone holding the matching private key could mint tokens. */
export function assertTestKeysAllowed(): void {
  if (process.env.MCP_TEST_JWKS_FILE?.trim() && looksLikeProduction()) {
    throw new Error('MCP_TEST_JWKS_FILE is set in a production or deployed environment. Refusing to start: remove it.');
  }
}

let testKeys: TestKeys | null | undefined;
/** The test key set MCP_TEST_JWKS_FILE names, read once, or null without one; it refuses to load in production or a deployment. */
export function testKeySet(): TestKeys | null {
  if (testKeys !== undefined) return testKeys;
  assertTestKeysAllowed();
  const file = process.env.MCP_TEST_JWKS_FILE?.trim();
  if (!file) return (testKeys = null);
  const jwks = JSON.parse(readFileSync(file, 'utf8')) as TestKeys['jwks'];
  // `dev.json` from docs/reference/mcp-endpoint/scripts/dev-keys.ts names the client, the tenant and the curator.
  const dev = process.env.MCP_TEST_CONFIG_FILE?.trim() && existsSync(process.env.MCP_TEST_CONFIG_FILE)
    ? JSON.parse(readFileSync(process.env.MCP_TEST_CONFIG_FILE, 'utf8')) as { client_id?: string; tenant_id?: string; users?: { curator?: string } }
    : {};
  const curators = [dev.users?.curator, ...(process.env.MCP_TEST_CURATORS ?? '').split(',')].map((c) => c?.trim().toLowerCase()).filter((c): c is string => Boolean(c));
  const clientId = process.env.MCP_TEST_CLIENT_ID?.trim() || dev.client_id || '';
  const tenantId = (process.env.MCP_TEST_TENANT_ID?.trim() || dev.tenant_id || '').toLowerCase();
  if (!clientId || !tenantId) throw new Error('MCP_TEST_JWKS_FILE needs MCP_TEST_CONFIG_FILE (dev.json) or MCP_TEST_CLIENT_ID and MCP_TEST_TENANT_ID.');
  return (testKeys = { jwks, clientId, tenantId, curators });
}

/** The endpoint answers when it is switched on and knows its client ID (or runs on test keys in development). */
export function mcpReady(): { ready: true } | { ready: false; reason: string } {
  const c = mcpConfig();
  if (!c.enabled) return { ready: false, reason: 'The Studio MCP endpoint is switched off.' };
  if (!c.client_id && !testKeySet()) return { ready: false, reason: 'The Studio MCP endpoint is not configured: set STUDIO_MCP_CLIENT_ID (or client_id in config/mcp.yaml).' };
  return { ready: true };
}

/** The path of the connector's MCP endpoint, where Cowork calls the Studio with a bearer token. */
export const mcpPath = '/api/mcp';
/** The path of the endpoint's OAuth protected resource metadata, which tells a client where to get a token for it. */
export const resourceMetadataPath = `/.well-known/oauth-protected-resource${mcpPath}`;

/** The endpoint's public addresses (the configured origin, else the request's): the origin, the MCP resource and its metadata. */
export function resourceUrls(request?: string) {
  const origin = publicOrigin(request);
  return { origin, resource: `${origin}${mcpPath}`, metadata: `${origin}${resourceMetadataPath}` };
}

let curatorSet: Set<string> | undefined;
/** Library curators: access.yaml (`library_curators`) plus STUDIO_CURATORS, matched on the verified email or the sign-in name. */
export function isCurator(person: { ownerKey: string; email: string; upn?: string; local: boolean; actor?: { ownerKey: string; email: string; upn?: string; local: boolean } }): boolean {
  // The role is the signed-in person's, also while a service owner works in a colleague's workspace.
  const user = person.actor ?? person;
  if (user.ownerKey === 'local:developer') return true;
  if (!curatorSet) {
    curatorSet = new Set<string>();
    try {
      const policy = parse(readFileSync(repoPath('config', 'access.yaml'), 'utf8')) as { library_curators?: { upn?: string; email?: string }[] };
      for (const c of policy.library_curators ?? []) for (const id of [c.upn, c.email]) if (id) curatorSet.add(id.trim().toLowerCase());
    } catch (error) {
      console.error('[mcp] access.yaml unreadable:', (error as Error).message);
    }
    for (const id of (process.env.STUDIO_CURATORS ?? '').split(',')) if (id.trim()) curatorSet.add(id.trim().toLowerCase());
  }
  const keys = [user.email, user.upn].filter((id): id is string => Boolean(id)).map((id) => id.toLowerCase());
  if (keys.some((id) => curatorSet!.has(id))) return true;
  const test = testKeySet();
  return Boolean(test) && keys.concat(user.ownerKey.split(':')[1] ?? '').some((id) => test!.curators.includes(id));
}

export { isDemo, isLocal };
