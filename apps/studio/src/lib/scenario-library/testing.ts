import { readFileSync } from 'node:fs';
import { repoPath } from '../env';

/**
 * The scenario library's GitHub, faked for tests, so that no test reaches GitHub: the catalogue answers from the copy the Studio ships
 * (config/scenario-library/catalog.json) and every skill file is a small stand-in made from its name (a PNG's signature for a poster,
 * a page that marks itself ready and has the player's play button for a movie, a zip's signature for a zip). The connector's tests
 * answer with it through serveJwks (lib/studio-mcp/testing.ts); others call libraryResponse from their own fetch stub.
 */
export const LIBRARY_HOST = 'https://raw.githubusercontent.com/';

let bundled: string | undefined;
/** The catalogue the Studio ships, as GitHub would serve it. */
export const bundledCatalogText = () => (bundled ??= readFileSync(repoPath('config', 'scenario-library', 'catalog.json'), 'utf8'));

/** A skill's file as the fake GitHub serves it: small, and the same for the same name. */
export function fakeLibraryFile(skill: string, file: string): Buffer {
  if (file.endsWith('.png')) return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`poster of ${skill}`)]);
  if (file === 'movie.html') {
    return Buffer.from(`<!DOCTYPE html><html><head><title>Cowork demo: ${skill}</title></head><body><button id="big">Play</button>`
      + '<script>document.body.classList.add("ready")</script></body></html>');
  }
  if (file.endsWith('.html')) return Buffer.from(`<!DOCTYPE html><html><head><title>What Cowork did: ${skill}</title></head><body><h1>What Cowork did</h1></body></html>`);
  if (file.endsWith('.md')) return Buffer.from(`# ${skill}\n\nThe library's header.\n\n---\n\nCowork skill \`${skill}\`.\n\n## What a good run finds in the sample files\n\n| # | Finding |\n|---|---|\n| 1 | A planted issue |\n`);
  return Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(`${file} of ${skill}`)]);
}

/** The fake GitHub's answer to a request, or undefined for a request that is not for the library's repository. */
export function libraryResponse(url: string): Response | undefined {
  if (!url.startsWith(LIBRARY_HOST)) return undefined;
  const parts = new URL(url).pathname.split('/').map(decodeURIComponent);
  // /<owner>/<repo>/<branch>/catalog.json, or /<owner>/<repo>/<branch>/skills/<skill>/<file>
  if (parts.at(-1) === 'catalog.json') return new Response(bundledCatalogText(), { headers: { 'content-type': 'application/json' } });
  const [skills, skill, file] = parts.slice(-3);
  if (skills !== 'skills' || !skill || !file) return new Response('404: Not Found', { status: 404 });
  return new Response(new Uint8Array(fakeLibraryFile(skill, file)));
}
