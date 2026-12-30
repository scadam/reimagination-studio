import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { isDeployed } from './env';

/** AES-256-GCM for secrets at rest (GitHub tokens). Key derived from a deployment secret. */
function key(): Buffer {
  const secret = process.env.STUDIO_SECRET_KEY?.trim() || process.env.STUDIO_EVIDENCE_CREDENTIAL_KEY?.trim();
  if (!secret) {
    if (isDeployed()) throw new Error('No encryption key is configured for this deployment.');
    return createHash('sha256').update('studio-local-development-only').digest();
  }
  return createHash('sha256').update(`studio-v2-secrets:${secret}`).digest();
}

/** Encrypts a secret for storage, with a fresh random IV each time, as "v1.<iv>.<tag>.<ciphertext>" in base64url. */
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

/** Decrypts a sealed value; throws for anything not sealed as v1 and for a value altered or sealed with another key (GCM's check). */
export function open(sealed: string): string {
  const [version, iv, tag, body] = sealed.split('.');
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Unrecognised sealed value.');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
}
