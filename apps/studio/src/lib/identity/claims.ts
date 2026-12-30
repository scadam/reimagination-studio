/**
 * Verified claims from the platform front door (Entra Easy Auth). The header is only
 * trusted when the app is deployed behind that front door, which strips any copy a
 * caller sends. Locally it is never read.
 */
export type Claims = {
  tenantId?: string;
  objectId?: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  preferredUsername?: string;
  /** A guest of the tenant rather than one of its own people (isGuest). */
  guest?: boolean;
};

/** The header in which the front door (Easy Auth) passes the verified claims, as base64 JSON; trusted only behind it (see Claims). */
export const PRINCIPAL_HEADER = 'x-ms-client-principal';
const MAX_PRINCIPAL_BYTES = 16 * 1024;

const ALIASES: Record<string, keyof Claims> = {
  'http://schemas.microsoft.com/identity/claims/tenantid': 'tenantId',
  tid: 'tenantId',
  'http://schemas.microsoft.com/identity/claims/objectidentifier': 'objectId',
  oid: 'objectId',
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress': 'email',
  email: 'email',
  name: 'name',
  preferred_username: 'preferredUsername',
  upn: 'preferredUsername',
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/upn': 'preferredUsername',
  xms_edov: 'emailVerified',
};
const IDENTITY_PROVIDER = new Set(['idp', 'http://schemas.microsoft.com/identity/claims/identityprovider']);

/**
 * Whether a sign-in is a tenant's guest. The optional claim acct says so (1) or not (0). Where the app registration does not ask for it,
 * the identity provider does: Entra names one (idp) only when the account's home is not the tenant that signed it in.
 */
export function isGuest(acct: unknown, idp: unknown, tenantId: string | undefined): boolean {
  const said = String(acct ?? '').trim();
  if (said === '0' || said === '1') return said === '1';
  const home = String(idp ?? '').trim().toLowerCase();
  return Boolean(home && tenantId) && !home.includes(tenantId!.toLowerCase());
}

/**
 * The address the Studio knows someone by, on which it also looks for them among the administrators, promoters and curators: their email
 * if their tenant has verified its domain, else their sign-in name. A tenant can write any other email on its accounts, so it proves nothing.
 */
export function addressOf(claims: Pick<Claims, 'email' | 'emailVerified' | 'preferredUsername'>): string {
  const signIn = claims.preferredUsername?.includes('@') ? claims.preferredUsername : '';
  return ((claims.emailVerified && claims.email) || signIn).toLowerCase();
}

/** The claims in the principal header; null when it is missing, over 16 KB or unreadable, or names neither a tenant nor an object. */
export function parsePrincipal(encoded: string | null): Claims | null {
  if (!encoded || encoded.length > MAX_PRINCIPAL_BYTES) return null;
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  } catch {
    return null;
  }
  const raw = (decoded as { claims?: unknown })?.claims;
  if (!Array.isArray(raw)) return null;
  const claims: Claims = {};
  let acct: string | undefined, idp: string | undefined;
  for (const item of raw as Array<{ typ?: unknown; val?: unknown }>) {
    if (typeof item?.typ !== 'string' || typeof item.val !== 'string') continue;
    if (item.typ === 'acct') acct = item.val;
    else if (IDENTITY_PROVIDER.has(item.typ)) idp = item.val;
    const field = ALIASES[item.typ];
    if (!field) continue;
    if (field === 'emailVerified') claims.emailVerified = item.val === 'true' || item.val === '1';
    else if (claims[field] === undefined) (claims as Record<string, unknown>)[field] = item.val;
  }
  if (isGuest(acct, idp, claims.tenantId)) claims.guest = true;
  return claims.tenantId || claims.objectId ? claims : null;
}
