import { artworkSvg, placeholderSvg, type Raster } from './raster';
import { loadSharp } from './sharp';

// The deck's pictures for the server: SVG strings rasterised with sharp (the browser draws them on a canvas, raster-browser.ts).

const png = (bytes: Buffer) => `image/png;base64,${bytes.toString('base64')}`;

/** Logos arrive as data URLs from the person who built the demo; only what a logo needs is drawn. */
const LOGO = /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,([A-Za-z0-9+/=]+)$/;
const SAFE_REF = '#|data:image\\/(?:png|jpeg|webp);base64,';
const UNSAFE_SVG = [/<!ENTITY|<!DOCTYPE[^>]*\[|<script|<foreignObject|<iframe|@import/i, new RegExp(`\\bhref\\s*=\\s*["'](?!${SAFE_REF})`, 'i'), new RegExp(`url\\(\\s*["']?(?!${SAFE_REF})`, 'i')];
const MAX_LOGO_BYTES = 3_000_000;

async function logo(dataUrl: string): Promise<string | null> {
  try {
    const m = LOGO.exec(dataUrl);
    if (!m) return null;
    const bytes = Buffer.from(m[1], 'base64');
    if (!bytes.length || bytes.length > MAX_LOGO_BYTES) return null;
    if (dataUrl.startsWith('data:image/svg+xml') && UNSAFE_SVG.some((re) => re.test(bytes.toString('utf8')))) return null;
    const sharp = await loadSharp();
    const out = await sharp(bytes, { limitInputPixels: 25_000_000, failOn: 'error' }).rotate()
      .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer();
    return png(out);
  } catch {
    return null;
  }
}

// The same icon or artwork is asked for again and again (every deck, every slide); a picture is a pure function of its input.
const cache = new Map<string, Promise<string>>();
function cached(key: string, make: () => Promise<string>): Promise<string> {
  let hit = cache.get(key);
  if (!hit) {
    hit = make();
    cache.set(key, hit);
    hit.catch(() => cache.delete(key));
  }
  return hit;
}

async function render(svg: string, opaque = false): Promise<string> {
  const sharp = await loadSharp();
  const image = sharp(Buffer.from(svg));
  return png(await (opaque ? image.removeAlpha() : image).png({ compressionLevel: 9 }).toBuffer());
}

/**
 * The deck's pictures for the server, rasterised with sharp; icons and artwork are made once and kept in memory. A logo comes from a
 * person, so it is drawn only from a PNG, JPEG, WebP or SVG of at most 3 MB with no script, entity or outside reference in it; else null.
 */
export const nodeRaster = (): Raster => ({
  icon: (svg) => cached(`icon|${svg}`, () => render(svg)),
  logo,
  artwork: (kind) => cached(`artwork|${kind}`, () => render(artworkSvg(kind), true)),
  placeholder: (w, h, radius) => render(placeholderSvg(w, h, radius)),
});
