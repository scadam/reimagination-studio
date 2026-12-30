import { BadRequest } from '../http';
import { shared } from '../shared';
import { PACK_BYTES, PACK_CHUNK } from './limits';

/** The refusal when an upload's parts do not fit together: a bad upload id or part number, or a count of parts that changed. */
export const INCOMPLETE = 'The upload did not arrive in full. Try again.';
/** The refusal when the uploads held in memory, everyone's together, would pass twice the pack limit (400 MB). */
export const BUSY = 'The studio is busy with other imports. Try again in a minute.';
const TOO_LARGE = 'The pack is larger than the 200 MB import limit.';

/** The most parts an upload may have: as many as a 200 MB pack needs in 16 MB parts (13). */
export const MAX_PARTS = Math.ceil(PACK_BYTES / PACK_CHUNK);
const TTL = 15 * 60_000;
/** All uploads in progress, everyone together: the app runs as one replica, so this bounds its memory. */
const STAGED_MAX = 2 * PACK_BYTES;
const PER_PERSON = 2;

type Upload = { partition: string; parts: (Buffer | undefined)[]; bytes: number; touched: number };
const uploads = shared('pack-uploads', () => new Map<string, Upload>());

/**
 * One part of a pack upload, held in memory under the person's own partition. Returns the whole pack once every part
 * has arrived (and forgets the upload), otherwise null. Starting a third upload drops that person's oldest.
 */
export function stageChunk(partition: string, upload: string, part: number, parts: number, chunk: Buffer, at = Date.now()): Buffer | null {
  for (const [key, u] of uploads) if (at - u.touched > TTL) uploads.delete(key);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(upload) || !Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS ||
    !Number.isInteger(part) || part < 0 || part >= parts) throw new BadRequest(INCOMPLETE);
  if (chunk.length > PACK_CHUNK) throw new BadRequest(TOO_LARGE);

  const key = `${partition}:${upload}`;
  const current = uploads.get(key);
  if (current && current.parts.length !== parts) { uploads.delete(key); throw new BadRequest(INCOMPLETE); }
  const replaced = current?.parts[part]?.length ?? 0;
  if ((current?.bytes ?? 0) - replaced + chunk.length > PACK_BYTES) { uploads.delete(key); throw new BadRequest(TOO_LARGE); }
  const staged = [...uploads.values()].reduce((n, u) => n + u.bytes, 0);
  if (staged - replaced + chunk.length > STAGED_MAX) throw new BadRequest(BUSY);

  let u = current;
  if (!u) {
    const mine = [...uploads.entries()].filter(([, x]) => x.partition === partition).sort((a, b) => a[1].touched - b[1].touched);
    while (mine.length >= PER_PERSON) uploads.delete(mine.shift()![0]);
    u = { partition, parts: new Array<Buffer | undefined>(parts).fill(undefined), bytes: 0, touched: at };
    uploads.set(key, u);
  }
  u.parts[part] = chunk;
  u.bytes += chunk.length - replaced;
  u.touched = at;
  if (u.parts.some((p) => !p)) return null;
  uploads.delete(key);
  return Buffer.concat(u.parts as Buffer[], u.bytes);
}

/** For tests: forget every upload. */
export const clearUploads = () => uploads.clear();
