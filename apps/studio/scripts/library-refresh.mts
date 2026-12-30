/**
 * Refreshes the copy of the Copilot Cowork scenario library the Studio ships (config/scenario-library): the catalogue (catalog.json),
 * which answers when GitHub cannot be reached, and the gallery's groups (gallery.json: its industries, its eight business functions and
 * each skill's function, from the gallery's page). The Studio reads the live library on its own; this keeps the fallback and the groups
 * current, and the contract's industry and function lists follow gallery.json (docs/reference/mcp-endpoint/contract/make_tools.py).
 *
 *   npm run library:refresh                         from github.com/<STUDIO_SCENARIO_LIBRARY_REPO>, its main branch
 *   npm run library:refresh -- <clone folder>       from a local clone of the library
 *   add --check to say what would change without writing
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseCatalog, rawUrl } from '../src/lib/scenario-library/catalog';
import { galleryFromPage } from '../src/lib/scenario-library/gallery';

const args = process.argv.slice(2);
const check = args.includes('--check');
const folder = args.find((a) => !a.startsWith('--'));
const out = path.resolve(import.meta.dirname, '..', '..', '..', 'config', 'scenario-library');

async function read(file: string): Promise<string> {
  if (folder) return readFileSync(path.join(folder, file), 'utf8');
  const res = await fetch(rawUrl(file), { headers: { 'user-agent': 'reimagination-studio' } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${file}.`);
  return res.text();
}

const catalogText = await read('catalog.json');
const library = parseCatalog(catalogText, folder ? 'bundled' : 'github');
const gallery = galleryFromPage(await read('index.html'));
const missing = library.catalog.skills.filter((s) => !gallery.skills[s.skill]).map((s) => s.skill);
const unknown = [...new Set(library.catalog.skills.map((s) => s.industry))].filter((name) => !gallery.industries.some((i) => i.name === name));
const galleryText = `${JSON.stringify({ about: 'The gallery\'s industries, business functions and each skill\'s function, from its page (index.html). Written by apps/studio/scripts/library-refresh.mts.', ...gallery }, null, 2)}\n`;

const changes: string[] = [];
for (const [file, text] of [['catalog.json', catalogText], ['gallery.json', galleryText]] as const) {
  const at = path.join(out, file);
  if (!existsSync(at) || readFileSync(at, 'utf8') !== text) {
    changes.push(file);
    if (!check) writeFileSync(at, text, 'utf8');
  }
}

console.log(`Library version ${library.catalog.library_version} (${library.catalog.generated}): ${library.catalog.skills.length} skills, `
  + `${gallery.industries.length} industries, ${gallery.functions.length} functions.`);
if (missing.length) console.log(`Not grouped by the gallery yet (placed by their function's words): ${missing.join(', ')}.`);
if (unknown.length) console.log(`Industries the gallery does not list: ${unknown.join(', ')}.`);
console.log(changes.length ? `${check ? 'Would change' : 'Changed'}: ${changes.join(', ')}.` : 'Nothing to change.');
if (changes.includes('gallery.json') && !check) {
  console.log('The gallery\'s groups changed: run python contract/make_tools.py in docs/reference/mcp-endpoint, copy contract/tools.json to '
    + 'apps/studio/src/lib/studio-mcp/contract/tools.json and run npm run check:mcp.');
}
