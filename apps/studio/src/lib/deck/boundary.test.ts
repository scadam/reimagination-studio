import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The browser downloads the deck from components/deck.ts. Nothing it reaches may need sharp, Node or the server's store: the
// native module would break the browser bundle (and weigh it down). This follows every import the browser's file makes.

const src = path.resolve(import.meta.dirname, '../..');
const file = (base: string) => ['.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => base + e).concat(base).find((f) => existsSync(f) && statSync(f).isFile());
const resolveSpec = (from: string, spec: string) => (spec.startsWith('@/') ? file(path.join(src, spec.slice(2))) : spec.startsWith('.') ? file(path.resolve(path.dirname(from), spec)) : undefined);
/** The modules a file imports as values: a type-only import leaves no trace in the bundle. */
function importsOf(code: string): string[] {
  const specs: string[] = [];
  for (const m of code.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/gm)) specs.push(m[1]);
  for (const m of code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.push(m[1]);
  return specs;
}
function reach(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>(), packages = new Set<string>(), todo = [entry];
  while (todo.length) {
    const f = todo.pop()!;
    if (files.has(f)) continue;
    files.add(f);
    for (const spec of importsOf(readFileSync(f, 'utf8'))) {
      const next = resolveSpec(f, spec);
      if (next) todo.push(next); else if (!spec.startsWith('.') && !spec.startsWith('@/')) packages.add(spec);
    }
  }
  return { files, packages };
}
const rel = (files: Set<string>) => [...files].map((f) => path.relative(src, f).replace(/\\/g, '/'));

describe('what the browser’s deck reaches', () => {
  const { files, packages } = reach(path.join(src, 'components/deck.ts'));
  const seen = rel(files);

  it('is the shared slides and the canvas, and none of the server’s files', () => {
    expect(seen).toEqual(expect.arrayContaining(['components/deck.ts', 'lib/deck/slides.ts', 'lib/deck/raster-browser.ts', 'lib/deck/raster.ts']));
    for (const server of ['lib/deck/raster-node.ts', 'lib/deck/sharp.ts', 'lib/deck/package.ts', 'lib/deck/render.ts', 'lib/deck/details.ts']) expect(seen).not.toContain(server);
    expect(seen.filter((f) => /^lib\/(mcp|store|data|identity|copilot|forge|analysis|export)\b/.test(f))).toEqual([]);
  });

  it('needs no package but pptxgenjs, and nothing from Node', () => {
    expect([...packages].sort()).toEqual(['pptxgenjs']);
    for (const f of files) expect(readFileSync(f, 'utf8'), path.relative(src, f)).not.toMatch(/from\s+['"](?:node:|sharp\b|jszip\b|fs\b|path\b|crypto\b)/);
  });

  it('draws nothing on a canvas until a picture is asked for', async () => {
    // Importing the browser’s drawing code in Node (no document, no Image) is harmless; using it is what needs a browser.
    expect(typeof document).toBe('undefined');
    const { browserRaster } = await import('./raster-browser');
    expect(Object.keys(browserRaster).sort()).toEqual(['artwork', 'icon', 'logo', 'placeholder']);
    const slides = await import('./slides');
    expect(slides.VIDEO_PLACEHOLDER).toBe('Demo movie placeholder');
  });
});
