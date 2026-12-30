import { existsSync } from 'node:fs';
import path from 'node:path';
import { repoPath } from '../env';

/**
 * Math.sumPrecise (ES2026) for runtimes that lack it: Neumaier's compensated sum, with the standard's rules for -0, NaN and the
 * infinities. Exact enough for what pdf.js adds up with it (byte counts, glyph sizes, text widths).
 */
export function sumPrecise(items: Iterable<unknown>): number {
  const wrong = () => new TypeError('Math.sumPrecise expects an iterable of numbers');
  if (items == null || typeof (items as { [Symbol.iterator]?: unknown })[Symbol.iterator] !== 'function') throw wrong();
  let sum = 0, carry = 0, finite = false, nan = false, plus = false, minus = false;
  for (const x of items) {
    if (typeof x !== 'number') throw wrong();
    if (Number.isNaN(x)) nan = true;
    else if (x === Infinity) plus = true;
    else if (x === -Infinity) minus = true;
    else if (!Object.is(x, -0)) {
      finite = true;
      const t = sum + x;
      carry += Math.abs(sum) >= Math.abs(x) ? sum - t + x : x - t + sum;
      sum = t;
    }
  }
  if (nan || (plus && minus)) return NaN;
  if (plus) return Infinity;
  if (minus) return -Infinity;
  if (!finite) return -0;
  return Number.isFinite(sum) ? sum + carry : sum;
}

/**
 * pdf.js (inside unpdf) calls Math.sumPrecise, which Node does not have yet. Without it every embedded TrueType font fails to load
 * (pdf.js falls back to a system font and logs "Math.sumPrecise is not a function") and a PDF encrypted with AES-256, such as a
 * report that only restricts editing, does not open at all.
 */
export function ensureSumPrecise(): void {
  if (typeof (Math as { sumPrecise?: unknown }).sumPrecise === 'function') return;
  Object.defineProperty(Math, 'sumPrecise', { value: sumPrecise, writable: true, configurable: true, enumerable: false });
}

/** Where pdf.js finds the CJK character maps and the standard fonts' data (see pdfAssets); empty when they are not installed. */
export type PdfAssets = { cMapUrl?: string; cMapPacked?: boolean; standardFontDataUrl?: string };
let assets: PdfAssets | undefined;

/**
 * Where pdf.js finds the character maps of Chinese, Japanese and Korean fonts and the data of the standard fonts: the folders of
 * pdfjs-dist, which the image copies in (Dockerfile). Without the maps, text set in a CJK font with a predefined encoding is lost.
 * In Node pdf.js reads them with fs, so they are folder paths ending in a slash; unpdf's own default is a file: URL, which fs
 * cannot read.
 */
export function pdfAssets(): PdfAssets {
  if (assets) return assets;
  const dir = [repoPath('node_modules', 'pdfjs-dist'), path.join(process.cwd(), 'node_modules', 'pdfjs-dist')]
    .find((d) => existsSync(path.join(d, 'cmaps')) && existsSync(path.join(d, 'standard_fonts')));
  assets = dir
    ? { cMapUrl: `${path.join(dir, 'cmaps')}/`, cMapPacked: true, standardFontDataUrl: `${path.join(dir, 'standard_fonts')}/` }
    : {};
  return assets;
}
