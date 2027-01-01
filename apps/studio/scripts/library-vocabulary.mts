/**
 * Writes config/scenario-library/promote/vocabulary.txt: the generic English words a promotion into the scenario library never puts on
 * its deny-list on their own (lib/scenario-library/denylist.ts), so that an organisation's "Click-and-collect" workshop does not stop a generic
 * skill from saying "click" or "collect". The words come from text that names no organisation: the library's own skills (SKILL.md, their
 * references and READMEs, the catalogue and the library's README, from a clone of github.com/scadam/cowork-scenario-library), the
 * authoring guides, the Studio's documentation and its English interface. A word is kept when it appears in at least two files, so a
 * name that one file happens to mention stays out; a word never written in lower case is kept with its capital, as a name.
 *
 *   npx tsx scripts/library-vocabulary.mts [<clone of the library>]     (default: rs-csl in the temporary folder)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';

const repo = path.resolve(import.meta.dirname, '..', '..', '..');
const clone = process.argv[2] ? path.resolve(process.argv[2]) : path.join(tmpdir(), 'rs-csl');
if (!existsSync(path.join(clone, 'catalog.json'))) {
  console.error(`No clone of the library at ${clone}. Clone github.com/scadam/cowork-scenario-library and pass its folder.`);
  process.exit(1);
}

const WORD = /\p{L}+/gu;
const seen = new Map<string, number>();
/** The words seen in lower case somewhere: the others ("Priya", "Contoso") are only ever names. */
const lower = new Set<string>();
/** Counts each word of one file once. */
function add(text: string) {
  const found = (text.match(WORD) ?? []).filter((w) => w.length >= 3);
  // Addresses and links are written in lower case whatever they name ("aaron@contoso.com"), so they say nothing about a word.
  const prose = text.replace(/[\w.+-]+@[\w.-]+/g, ' ').replace(/https?:\/\/\S+/g, ' ');
  for (const w of prose.match(WORD) ?? []) if (w.length >= 3 && w === w.toLowerCase()) lower.add(w);
  for (const w of new Set(found.map((x) => x.toLowerCase()))) seen.set(w, (seen.get(w) ?? 0) + 1);
}
const walk = (dir: string, pick: (file: string) => boolean): string[] => readdirSync(dir).flatMap((name) => {
  const full = path.join(dir, name);
  return statSync(full).isDirectory() ? walk(full, pick) : pick(full) ? [full] : [];
});

// The library's skills: each skill's zip (SKILL.md and its references), its README, the catalogue and the library's README.
let files = 0;
for (const skill of readdirSync(path.join(clone, 'skills'))) {
  const folder = path.join(clone, 'skills', skill);
  const zip = path.join(folder, `${skill}.zip`);
  if (existsSync(zip)) {
    const z = await JSZip.loadAsync(readFileSync(zip));
    for (const entry of Object.values(z.files)) if (!entry.dir && /(^SKILL\.md|^references\/.+\.md)$/.test(entry.name)) { add(await entry.async('string')); files++; }
  }
  if (existsSync(path.join(folder, 'README.md'))) { add(readFileSync(path.join(folder, 'README.md'), 'utf8')); files++; }
}
for (const name of ['catalog.json', 'README.md', 'CHANGELOG.md']) { add(readFileSync(path.join(clone, name), 'utf8')); files++; }
// The Studio's own words: the authoring guides, the documentation and the English interface.
for (const file of [...walk(path.join(repo, 'config', 'authoring'), (f) => f.endsWith('.md')), ...walk(path.join(repo, 'docs'), (f) => f.endsWith('.md'))]) { add(readFileSync(file, 'utf8')); files++; }
add(readFileSync(path.join(repo, 'apps', 'studio', 'src', 'lib', 'i18n', 'messages', 'en-GB.ts'), 'utf8'));
files++;

// A word only ever written with a capital is a name (a made-up person's, a product's): it is written with its capital, so that a
// promotion still denies an organisation's colleague called Priya although the library's skills use the name too.
const words = [...seen].filter(([, n]) => n >= 2).map(([w]) => (lower.has(w) ? w : w[0]!.toUpperCase() + w.slice(1))).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
const out = path.join(repo, 'config', 'scenario-library', 'promote', 'vocabulary.txt');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${words.join('\n')}\n`, 'utf8');
console.log(`${words.length} words from ${files} files written to ${path.relative(repo, out)}.`);
