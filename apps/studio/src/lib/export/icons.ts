import { deflateSync } from 'node:zlib';

const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 6; header[10] = 0; header[11] = 0; header[12] = 0;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// The workshop package, not the Studio spark. A two-pixel stroke on the 32px grid
// keeps the lid, seam and sides legible when Cowork shrinks the colour tile.
const edges = [
  [16, 4, 27, 10], [27, 10, 27, 22], [27, 22, 16, 28],
  [16, 28, 5, 22], [5, 22, 5, 10], [5, 10, 16, 4],
  [5, 10, 16, 16], [16, 16, 27, 10], [16, 16, 16, 28],
  [10.5, 7, 21.5, 13],
] as const;

function packageIcon(size: 192 | 32): Buffer {
  const scale = size / 32;
  return png(size, (x, y) => {
    const u = (x + 0.5) / scale, v = (y + 0.5) / scale;
    // Distance to the nearest segment gives rounded joins and a 1px anti-aliased edge at either resolution.
    let distance = Infinity;
    for (const [x1, y1, x2, y2] of edges) {
      const dx = x2 - x1, dy = y2 - y1;
      const t = Math.min(1, Math.max(0, ((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy)));
      distance = Math.min(distance, Math.hypot(u - x1 - t * dx, v - y1 - t * dy));
    }
    const coverage = Math.min(1, Math.max(0, (1 - distance) * scale + 0.5));
    if (size === 32) return [255, 255, 255, Math.round(255 * coverage)];
    const blend = (channel: number) => Math.round(channel + (255 - channel) * coverage);
    return [blend(0x12), blend(0x3d), blend(0x70), 255];
  });
}

export const colorIcon = () => packageIcon(192);
export const outlineIcon = () => packageIcon(32);
