// Files and parts of files as Copilot Cowork keeps them. The agent Cowork runs (the Claude Agent SDK; Claude Code 2.1.69 and later) saves a
// binary embedded resource that a connector returns only when it recognises the kind of file: a PDF, an Office file or a ZIP archive (or
// audio, which the Studio does not make). Anything else is dropped: a video, a web page, a text file, and every part of a larger file but
// the first, which is raw bytes (seen on 30 November 2026: a deck's parts 2 to 5 and every part of its concept film never arrived). So the
// Studio sends each part, and any file Cowork would not keep, as a small ZIP archive holding it, which Cowork keeps as it keeps any ZIP; the
// plugin's fetch_artifact.py opens it.
import * as zlib from 'node:zlib';

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
// 1 January 1980, 00:00: a fixed date, so that the same part always makes the same bytes.
const DOS_DATE = (1 << 5) | 1;
// UTF-8 names (general purpose flag, bit 11).
const UTF8 = 0x0800;

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const native = (zlib as unknown as { crc32?: (data: Uint8Array) => number }).crc32;
function crc32(data: Buffer): number {
  if (native) return native(data) >>> 0;
  let c = 0xffffffff;
  for (const x of data) c = TABLE[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Whether the bytes begin as a ZIP archive does (an Office file is one). */
export const isZip = (bytes: Buffer) => bytes.length >= 4 && bytes.readUInt32LE(0) === LOCAL;
const isPdf = (bytes: Buffer) => bytes.subarray(0, 5).toString('latin1') === '%PDF-';

/** Whether Copilot Cowork keeps this file when a connector returns it as it is: a ZIP archive (an Office file is one) or a PDF. */
export const keptWhole = (bytes: Buffer) => isZip(bytes) || isPdf(bytes);

/** What a file Cowork does not keep is, in a few words, for the answer that says why it comes as a ZIP. */
export function kindOf(mime: string): string {
  if (mime.startsWith('video/')) return 'a video';
  if (mime.startsWith('audio/')) return 'a sound file';
  if (mime === 'text/html') return 'a web page';
  if (mime.startsWith('text/') || mime === 'application/json') return 'a text file';
  if (mime.startsWith('image/')) return 'a picture';
  return 'this kind of file';
}

/**
 * A ZIP archive holding `data` as its one entry, `name`, stored (not compressed: a deck and a video are compressed already, and a part
 * of one cannot be). Written the same way every time: no extra fields, a fixed date.
 */
export function storedZip(name: string, data: Buffer): Buffer {
  if (data.length >= 0xffffffff) throw new Error('A part of a file must be smaller than 4 GB.');
  const entry = Buffer.from(name.replace(/[\\/]/g, '_'), 'utf8');
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(LOCAL, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(UTF8, 6);
  local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(entry.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(CENTRAL, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(UTF8, 8);
  central.writeUInt16LE(DOS_DATE, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(entry.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + entry.length, 12);
  end.writeUInt32LE(30 + entry.length + data.length, 16);
  return Buffer.concat([local, entry, data, central, entry, end]);
}
