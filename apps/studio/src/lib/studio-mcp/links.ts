import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { isDeployed } from '../env';

/**
 * Signed, short-lived download links for artifacts. The link carries the person's storage partition (a hash: no name, email or id),
 * the artifact id and an expiry, signed with a key derived from the deployment secret. Whoever holds the link can fetch that one file until
 * it expires; the connector puts links only in answers to the person who asked.
 */
export function secret(): Buffer {
  const configured = process.env.STUDIO_SECRET_KEY?.trim() || process.env.STUDIO_EVIDENCE_CREDENTIAL_KEY?.trim();
  if (!configured) {
    if (isDeployed()) throw new Error('No signing key is configured for this deployment.');
    return createHash('sha256').update('studio-local-development-only-links').digest();
  }
  return createHash('sha256').update(`studio-v2-links:${configured}`).digest();
}

const sign = (partition: string, artifactId: string, exp: number) => createHmac('sha256', secret()).update(`${partition}.${artifactId}.${exp}`).digest('base64url');

/** The shape of an artifact ID, art_ and 18 hex digits: a link naming anything else is refused. */
export const ARTIFACT_ID = /^art_[0-9a-f]{18}$/;
/** The spaces a link may name: a person's storage partition (32 hex digits) or the scenario library's. */
export const LINK_PARTITION = /^([0-9a-f]{32}|library)$/;

/** A link to one file, signed for its space, ID and an expiry `minutes` away: whoever holds it can download that file until then. */
export function downloadLink(partition: string, artifactId: string, origin: string, minutes: number): { url: string; expires_at: string } {
  const exp = Math.floor(Date.now() / 1000) + Math.round(minutes * 60);
  return { url: `${origin}/api/artifacts/${artifactId}?p=${partition}&exp=${exp}&sig=${sign(partition, artifactId, exp)}`, expires_at: new Date(exp * 1000).toISOString() };
}

/** Whether a download link is genuine and in date: well-formed, not expired, and its signature matches (compared in constant time). */
export function verifyLink(partition: string, artifactId: string, exp: number, sig: string): boolean {
  if (!ARTIFACT_ID.test(artifactId) || !LINK_PARTITION.test(partition) || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const good = Buffer.from(sign(partition, artifactId, exp));
  const given = Buffer.from(sig);
  return given.length === good.length && timingSafeEqual(given, good);
}
