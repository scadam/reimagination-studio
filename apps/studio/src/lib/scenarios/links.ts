import { createHmac, timingSafeEqual } from 'node:crypto';
import { secret } from '../studio-mcp/links';
import { MEDIA_KINDS, type MediaKind } from './catalog';

/**
 * Signed links to the scenarios' media (sound tracks, stills, the films' fonts and the skills' SKILL.md files), for the scenarios app in
 * Copilot Cowork, whose sandboxed frame has no Studio sign-in. A link names one file and an expiry and is signed with a key derived from
 * the deployment secret; the media hold nothing about a person or an organisation.
 */
export const MEDIA_HOURS = 12;

const sign = (kind: string, name: string, exp: number) => createHmac('sha256', secret()).update(`scenario-media.${kind}.${name}.${exp}`).digest('base64url');

/** A signed link to one medium, valid for 12 hours unless told otherwise. */
export function mediaLink(kind: MediaKind, name: string, origin: string, hours = MEDIA_HOURS): string {
  const exp = Math.floor(Date.now() / 1000) + Math.round(hours * 3600);
  return `${origin}/api/scenarios/media/${kind}/${encodeURIComponent(name)}?exp=${exp}&sig=${sign(kind, name, exp)}`;
}

/** Whether a media link is genuine and current: a known kind, an expiry still ahead and the right signature, compared in constant time. */
export function verifyMediaLink(kind: string, name: string, exp: number, sig: string): boolean {
  if (!(MEDIA_KINDS as readonly string[]).includes(kind) || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const good = Buffer.from(sign(kind, name, exp));
  const given = Buffer.from(sig);
  return given.length === good.length && timingSafeEqual(given, good);
}
