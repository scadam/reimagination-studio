// Mints an Entra-shaped v2 access token signed with the local development key, for a Studio run for development only.
import { createPrivateKey, sign } from 'node:crypto';

/**
 * A test access token shaped like an Entra v2 one (audience the client id, issued by the tenant, scope Studio.ReadWrite, valid an hour
 * by default), signed with the local development key: only a server that trusts that key accepts it.
 */
export function mintToken(o: { privateKeyPem: string; kid: string; clientId: string; tenantId: string; oid: string; upn?: string; name?: string; scope?: string; ttlSeconds?: number }) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { aud: o.clientId, iss: `https://login.microsoftonline.com/${o.tenantId}/v2.0`, tid: o.tenantId, oid: o.oid, azp: o.clientId, ver: '2.0',
    scp: o.scope ?? 'Studio.ReadWrite', preferred_username: o.upn ?? `${o.oid}@example.com`, name: o.name ?? o.oid, iat: now, nbf: now - 10, exp: now + (o.ttlSeconds ?? 3600) };
  const enc = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const data = enc({ alg: 'RS256', typ: 'JWT', kid: o.kid }) + '.' + enc(claims);
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), createPrivateKey(o.privateKeyPem)).toString('base64url');
}
