// Validates the Microsoft Entra v2 access token that Copilot Cowork sends as a bearer token on every MCP request. Cowork obtains it
// through the plugin's OAuth client registration, so its audience is the Studio's own API and its client is the Studio's own app.
// With STUDIO_AUTOPILOT=on it also admits an Autopilot's own token once the Autopilot is paired with its owner.
// The token is never forwarded to any other service, and a session cookie is never accepted on this route.
import { createPublicKey, verify, type KeyObject } from 'node:crypto';
import { isLocal } from '../env';
import { accessPolicy, evaluateAccess, evaluateTenant, type AccessDecision } from '../identity/access';
import { autopilotEnabled, pairingOf } from '../identity/autopilot';
import { addressOf, isGuest, type Claims } from '../identity/claims';
import { partitionOf, workspaceUser, type User } from '../identity/session';
import { mcpConfig, testKeySet, type JsonWebKeyWithKid, type McpConfig } from './config';
import { AuthError } from './errors';
import type { Principal } from './types';

type TokenClaims = Record<string, unknown> & {
  iss?: string; aud?: string; tid?: string; oid?: string; scp?: string; roles?: unknown; azp?: string; appid?: string; exp?: number; nbf?: number;
  preferred_username?: string; upn?: string; name?: string; email?: string; xms_edov?: unknown; ver?: string; idtyp?: string;
  xms_act_fct?: unknown; xms_sub_fct?: unknown; acct?: unknown; idp?: unknown;
};

const MAX_TOKEN_CHARS = 8192;
const SKEW_SECONDS = 120;
/** An unknown key ID may mean Microsoft rotated its keys: look again, but not more often than this. */
const REFETCH_MS = 5 * 60_000;
/** After a failed fetch of the keys, wait this long before trying again, so that an outage does not make every call wait for a timeout. */
const RETRY_MS = 15_000;

const liveKeys = new Map<string, KeyObject>();
const testKeys = new Map<string, KeyObject>();
let lastFetch = 0;
let lastFailure = 0;
let fetching: Promise<void> | undefined;

const b64url = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function addKeys(into: Map<string, KeyObject>, keys: JsonWebKeyWithKid[]) {
  for (const k of keys) if (k.kid && k.kty === 'RSA') into.set(k.kid, createPublicKey({ key: k, format: 'jwk' }));
}

async function loadKeys(jwksUri: string): Promise<void> {
  try {
    const response = await fetch(jwksUri, { signal: AbortSignal.timeout(5000), cache: 'no-store' });
    if (!response.ok) throw new Error(`The signing keys could not be fetched (${response.status}).`);
    addKeys(liveKeys, ((await response.json()) as { keys: JsonWebKeyWithKid[] }).keys);
    lastFetch = Date.now();
  } catch (error) {
    lastFailure = Date.now();
    throw error;
  }
}

async function liveKey(kid: string, jwksUri: string): Promise<KeyObject | undefined> {
  const hit = liveKeys.get(kid);
  if (hit) return hit;
  if (liveKeys.size > 0 && Date.now() - lastFetch < REFETCH_MS) return undefined;
  // Calls that arrive together share one fetch; only a success counts towards the interval above.
  if (!fetching) {
    if (Date.now() - lastFailure < RETRY_MS) throw new Error('The signing keys are not available yet.');
    fetching = loadKeys(jwksUri).finally(() => { fetching = undefined; });
  }
  await fetching;
  return liveKeys.get(kid);
}

/** Forgets the signing keys held and when they were fetched, so that the next token fetches them again (for tests). */
export function resetKeyCache() { liveKeys.clear(); testKeys.clear(); lastFetch = 0; lastFailure = 0; fetching = undefined; }

const edov = (v: unknown) => v === true || v === 1 || v === '1' || (typeof v === 'string' && v.toLowerCase() === 'true');

const REFUSALS: Record<string, string> = {
  'home-tenant-token': 'Accounts from the hosting tenant cannot use this endpoint.',
  'tenant-not-allowed': 'Your organisation is not enabled for Reimagination Studio.',
  'email-claim-missing': 'The access token carries no email. Ask the Studio owner to add the optional claims email and xms_edov to the access token of the Studio app registration.',
  'email-not-verified': 'The access token does not carry a verified email (xms_edov). Ask the Studio owner to add the optional claim xms_edov to the access token of the Studio app registration.',
  'domain-not-allowed': 'Your email domain is not enabled for Reimagination Studio.',
  'guest-not-allowed': 'Guest accounts cannot use this Reimagination Studio.',
  'agent-as-person': 'An agent\'s own identity is not accepted as a person.',
  'agent-for-person': 'Reimagination Studio does not accept an agent acting for a person yet. Pair the Autopilot instead: its owner starts this in the Studio\'s Settings.',
};

/** An Autopilot that is not paired with its owner yet: refused, with how to pair. */
export class AgentNotPaired extends AuthError {
  constructor() {
    super(403, 'insufficient_scope', 'This Autopilot is not paired with a person yet. Its owner opens Settings in Reimagination Studio and chooses '
      + 'Pair my Autopilot, then sends it the code; call pair_autopilot with that code.');
  }
}

/** Claims whose values the diagnostics log: what says which flow issued a token, and identifiers; never a name, an email, a sign-in name or the token. */
const DIAGNOSED = ['ver', 'iss', 'aud', 'tid', 'oid', 'idtyp', 'azp', 'appid', 'azpacr', 'appidacr', 'scp', 'roles', 'xms_act_fct', 'xms_sub_fct',
  'xms_tnt_fct', 'xms_par_app_azp', 'xms_idrel', 'xms_edov'];

/**
 * STUDIO_MCP_CLAIMS_LOG=on, for a short capture only: logs what a correctly signed token carries, to learn what an
 * Autopilot's call looks like. The names of all its claims, and the values of DIAGNOSED only.
 */
function logClaims(claims: TokenClaims): void {
  if (process.env.STUDIO_MCP_CLAIMS_LOG?.trim().toLowerCase() !== 'on') return;
  const values = Object.fromEntries(DIAGNOSED.filter((k) => claims[k] !== undefined).map((k) => [k, typeof claims[k] === 'string' ? (claims[k] as string).slice(0, 200) : claims[k]]));
  console.info('[mcp] token claims', JSON.stringify({ names: Object.keys(claims).sort(), ...values }).slice(0, 4000));
}

/** The facets of an Entra Agent ID claim (xms_act_fct, xms_sub_fct): space-separated numbers, in any order. */
const facets = (v: unknown) => String(v ?? '').split(/\s+/).filter(Boolean);
const AGENT_IDENTITY = '11';
const AGENT_USER = '13';

/**
 * Who an agent's token is for (Entra Agent ID): its own user account, the agent identity itself (app-only), or a person the agent acts
 * for. Undefined when no agent identity is the actor.
 */
function agentSubject(claims: TokenClaims): 'user' | 'app' | 'person' | undefined {
  if (!facets(claims.xms_act_fct).includes(AGENT_IDENTITY)) return undefined;
  const subject = facets(claims.xms_sub_fct);
  if (claims.idtyp === 'user' && subject.includes(AGENT_USER)) return 'user';
  if (claims.idtyp === 'app' && subject.includes(AGENT_IDENTITY)) return 'app';
  return 'person';
}

function userOf(claims: TokenClaims, tid: string, oid: string): User {
  const ownerKey = `${tid}:${oid}`.toLowerCase();
  const upn = String(claims.preferred_username ?? claims.upn ?? '').toLowerCase();
  const email = addressOf({ email: typeof claims.email === 'string' ? claims.email : undefined, emailVerified: edov(claims.xms_edov), preferredUsername: upn });
  return { ownerKey, partition: partitionOf(ownerKey), name: String(claims.name || upn || 'Signed in'), email, ...(upn ? { upn } : {}), local: isLocal() };
}

/** Any failure while checking a token, as an AuthError: anything that is not one already becomes 401 invalid_token. */
export function authFailure(error: unknown): AuthError {
  return error instanceof AuthError ? error : new AuthError(401, 'invalid_token', 'The token could not be validated.');
}

/**
 * The signed-in person behind a bearer token, or an AuthError (401 for a bad token, 403 for a person the Studio does not admit). With
 * STUDIO_AUTOPILOT=on, an Autopilot's own token is admitted once it is paired: it works in its owner's workspace, as the actor.
 * `pairing` is for the pair_autopilot tool only: an Autopilot that is not paired yet gets a principal of its own instead of AgentNotPaired.
 */
export async function authenticate(header: string | null, cfg: McpConfig = mcpConfig(), options: { pairing?: boolean } = {}): Promise<Principal> {
  if (!header || !/^Bearer\s+/i.test(header)) throw new AuthError(401, '', 'A bearer token is required.');
  const token = header.replace(/^Bearer\s+/i, '').trim();
  const parts = token.split('.');
  if (token.length > MAX_TOKEN_CHARS || parts.length !== 3) throw new AuthError(401, 'invalid_token', 'The token is malformed.');
  let head: { alg?: string; kid?: string }, claims: TokenClaims;
  try {
    head = JSON.parse(b64url(parts[0]).toString('utf8'));
    claims = JSON.parse(b64url(parts[1]).toString('utf8'));
  } catch {
    throw new AuthError(401, 'invalid_token', 'The token is malformed.');
  }
  if (head.alg !== 'RS256' || !head.kid) throw new AuthError(401, 'invalid_token', 'Unsupported token algorithm.');

  // Development only: tokens signed by the test key set, which names its own client and tenant.
  const test = testKeySet();
  if (test && testKeys.size === 0) addKeys(testKeys, test.jwks.keys);
  const viaTestKey = Boolean(test) && testKeys.has(head.kid);
  let key: KeyObject | undefined;
  try {
    key = viaTestKey ? testKeys.get(head.kid) : await liveKey(head.kid, cfg.jwks_uri);
  } catch (error) {
    // Not the caller's fault, and not a verdict on their token: a client that is told "invalid_token" may sign the person in again for nothing.
    console.error('[mcp] signing keys unavailable:', (error as Error).message);
    throw new AuthError(503, '', 'The token signing keys could not be loaded. Try again in a moment.');
  }
  if (!key) throw new AuthError(401, 'invalid_token', 'The token signing key is unknown.');
  if (!verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, b64url(parts[2]))) throw new AuthError(401, 'invalid_token', 'The token signature is invalid.');
  logClaims(claims);

  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp < now - SKEW_SECONDS) throw new AuthError(401, 'invalid_token', 'The token has expired.');
  if (typeof claims.nbf === 'number' && claims.nbf > now + SKEW_SECONDS) throw new AuthError(401, 'invalid_token', 'The token is not valid yet.');

  const tid = String(claims.tid ?? '').toLowerCase();
  if (!tid || claims.ver !== '2.0' || claims.iss !== `https://login.microsoftonline.com/${tid}/v2.0`) throw new AuthError(401, 'invalid_token', 'The token issuer is not accepted.');
  const clientId = viaTestKey ? test!.clientId : cfg.client_id;
  if (!clientId) throw new AuthError(401, 'invalid_token', 'The Studio is not configured for this token.');
  if (![clientId, `api://${clientId}`, ...cfg.audiences].includes(String(claims.aud))) throw new AuthError(401, 'invalid_token', 'The token was not issued for this service.');
  // Switched off, an agent's token goes no further than the check of the calling client, as before.
  const agent = autopilotEnabled() ? agentSubject(claims) : undefined;
  if (agent) return agentPrincipal(claims, tid, agent, cfg, viaTestKey ? test!.tenantId : undefined, options.pairing === true);
  if (String(claims.azp ?? claims.appid ?? '') !== clientId) throw new AuthError(401, 'invalid_token', 'The calling client is not accepted.');
  const oid = String(claims.oid ?? '').toLowerCase();
  if (!oid || claims.idtyp === 'app') throw new AuthError(401, 'invalid_token', 'The token has no user identity (application tokens are not accepted).');
  if (facets(claims.xms_sub_fct).some((f) => f === AGENT_IDENTITY || f === AGENT_USER)) throw new AuthError(403, 'insufficient_scope', REFUSALS['agent-as-person']);

  // The tenant is the control, then a verified email domain, exactly as for the web interface (config/access.yaml).
  if (viaTestKey) {
    if (tid !== test!.tenantId) throw new AuthError(403, 'insufficient_scope', REFUSALS['tenant-not-allowed']);
  } else {
    const identity: Claims = {
      tenantId: tid, objectId: oid, email: typeof claims.email === 'string' ? claims.email : undefined, emailVerified: edov(claims.xms_edov),
      name: typeof claims.name === 'string' ? claims.name : undefined, preferredUsername: String(claims.preferred_username ?? claims.upn ?? '') || undefined,
      guest: isGuest(claims.acct, claims.idp, tid),
    };
    const decision = evaluateAccess(identity, accessPolicy());
    if (!decision.allowed) {
      console.warn(`[mcp] admission refused: ${decision.reason}`);
      throw new AuthError(403, 'insufficient_scope', REFUSALS[decision.reason] ?? 'Your account is not enabled for Reimagination Studio.');
    }
  }
  const scopes = String(claims.scp ?? '').split(' ').filter(Boolean);
  if (!scopes.includes(cfg.scope)) throw new AuthError(403, 'insufficient_scope', `The token lacks the ${cfg.scope} permission.`);

  const user = userOf(claims, tid, oid);
  return { tid, oid, upn: user.upn ?? '', name: user.name, scopes, user };
}

/**
 * An Autopilot's own token, already checked for signature, lifetime, issuer and audience. Its tenant passes the access policy, it carries
 * the Studio's permission (a delegated scope for its user account, an application role for the agent identity), and its owner has paired
 * it; then it works in the owner's workspace as the actor. An agent acting for a person is refused for now.
 */
async function agentPrincipal(claims: TokenClaims, tid: string, kind: 'user' | 'app' | 'person', cfg: McpConfig, testTenant: string | undefined, pairing: boolean): Promise<Principal> {
  if (kind === 'person') throw new AuthError(403, 'insufficient_scope', REFUSALS['agent-for-person']);
  const oid = String(claims.oid ?? '').toLowerCase();
  const appId = String(claims.azp ?? claims.appid ?? '').toLowerCase();
  if (!oid || !appId) throw new AuthError(401, 'invalid_token', 'The token does not say which agent is calling.');
  const tenant: AccessDecision = testTenant === undefined ? evaluateTenant(tid, accessPolicy())
    : tid === testTenant ? { allowed: true } : { allowed: false, reason: 'tenant-not-allowed' };
  if (!tenant.allowed) {
    console.warn(`[mcp] agent admission refused: ${tenant.reason}`);
    throw new AuthError(403, 'insufficient_scope', REFUSALS[tenant.reason] ?? 'This agent is not enabled for Reimagination Studio.');
  }
  const granted = kind === 'user' ? String(claims.scp ?? '').split(' ').filter(Boolean) : Array.isArray(claims.roles) ? claims.roles.map(String) : [];
  if (!granted.includes(cfg.scope)) throw new AuthError(403, 'insufficient_scope', `The token lacks the ${cfg.scope} permission.`);
  const key = `${tid}:${oid}`;
  let paired: Awaited<ReturnType<typeof pairingOf>>;
  try {
    paired = await pairingOf(key);
  } catch (error) {
    console.error('[mcp] the Autopilot pairing could not be read:', (error as Error).message);
    throw new AuthError(503, '', 'The Autopilot pairing could not be checked. Try again in a moment.');
  }
  // The pairing holds for the agent identity that redeemed the code, and no other.
  if (paired && paired.agent.appId !== appId) paired = null;
  const upn = String(claims.preferred_username ?? claims.upn ?? '').toLowerCase();
  const agent: User = {
    ownerKey: key, partition: partitionOf(key), name: String(claims.name || upn || 'Autopilot'), email: '', local: false,
    agent: { kind, appId, ...(upn ? { upn } : {}), ...(paired ? { owner: paired.owner.partition } : {}) },
  };
  const principal = { tid, oid, upn, name: agent.name, scopes: granted };
  if (paired) return { ...principal, user: workspaceUser(paired.owner, agent) };
  if (pairing) return { ...principal, user: agent };
  throw new AgentNotPaired();
}

/** The WWW-Authenticate challenge: where the protected resource metadata is, and why the call was refused. */
export function wwwAuthenticate(metadataUrl: string, scope: string, err?: AuthError): string {
  let v = `Bearer resource_metadata="${metadataUrl}"`;
  if (err?.oauthError) v += `, error="${err.oauthError}", error_description="${err.message.replace(/"/g, "'")}"`;
  if (err?.oauthError === 'insufficient_scope') v += `, scope="${scope}"`;
  return v;
}
