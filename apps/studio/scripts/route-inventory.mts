/**
 * The full route list in docs/architecture.md (Route inventory): every route handler of the Studio with its method, its path, who may
 * call it and the doc comment above it. Who may call it is read from the code, so a handler that changes its check changes the list:
 * the library promoters' check in the handler itself (`promoter(user)`), the service owners' check (`!isAdmin(`), a signed link, the
 * Cowork connector's bearer token, a demo server's token in its address, the public Launchpad download, or the api() wrapper's sign-in.
 * Anything else is listed as open to anyone, so a reviewer sees it.
 *
 *   npm run docs:routes                 rewrites the list between the route-inventory markers
 *   npm run docs:routes -- --check      exits 1 when the list is out of date, writing nothing
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const STUDIO = path.resolve(import.meta.dirname, '..');
const APP = path.join(STUDIO, 'src', 'app');
const DOC = path.resolve(STUDIO, '..', '..', 'docs', 'architecture.md');
const START = '<!-- route-inventory:start -->';
const END = '<!-- route-inventory:end -->';
const METHODS = 'GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS';

type Row = { method: string; path: string; who: string; text: string };

/** Every route.ts under src/app, sorted, as paths relative to it with forward slashes. */
function routeFiles(dir = APP): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const at = path.join(dir, e.name);
    if (e.isDirectory()) return routeFiles(at);
    return e.name === 'route.ts' ? [path.relative(APP, at).split(path.sep).join('/')] : [];
  }).sort();
}

/** The URL path of a route file, with its dynamic segments written <name> and catch-all segments <name…>. */
const urlPath = (file: string) => `/${file.replace(/\/?route\.ts$/, '')}`
  .replace(/\[\[\.\.\.(\w+)\]\]/g, '<$1…>').replace(/\[\.\.\.(\w+)\]/g, '<$1…>').replace(/\[(\w+)\]/g, '<$1>');

/** Who may call a handler, from its file's code and its own (`body`). */
function who(src: string, body: string, url: string, method: string): string {
  if (/\bpromoter\(user\)/.test(body)) return 'Library promoters (service owners in library_promoters)';
  if (/!\s*isAdmin\(/.test(src)) return 'Service owners';
  if (/verify\w*Link\(|verifyMediaLink|searchParams\.get\('sig'\)/.test(src)) return 'Signed link';
  if (url === '/api/mcp') return method === 'POST' ? 'Entra token (Cowork connector)' : 'Anyone (answers 405)';
  if (url.startsWith('/mcp/')) return 'Anyone with the demo server\'s address (its token)';
  if (url === '/launchpad/plugin') return 'Anyone (public download)';
  if (/\bapi\s*[<(]/.test(src) || /requireUser\(/.test(src)) return 'Signed-in person';
  return 'Anyone';
}

/** The doc comment above line `i`, as one line, without the method and path it may repeat or what the column already says. */
function comment(lines: string[], i: number): string {
  const block: string[] = [];
  let j = i - 1;
  if (j >= 0 && lines[j]!.trim().endsWith('*/')) {
    for (; j >= 0; j--) { block.unshift(lines[j]!); if (lines[j]!.trim().startsWith('/*')) break; }
  } else {
    for (; j >= 0 && lines[j]!.trim().startsWith('//'); j--) block.unshift(lines[j]!);
  }
  return block.map((l) => l.trim().replace(/^\/\*\*?|\*\/$|^\*|^\/\//g, '').trim()).join(' ').replace(/\s+/g, ' ').trim()
    .replace(new RegExp(`^(${METHODS}) \\/(?:[^ ]| (?=[a-z]+>))*(?: \\([^)]*\\))?[:,] `), '')
    .replace(/^For (the )?service owners: /, '')
    .replace(/^For the library's promoters: /, '')
    .replace(/\s*Any signed-in, admitted person \(api\(\)\)(, in the workspace they work in)?\./, '')
    .replace(/\s*Service owners only\./, '')
    .replace(/^./, (c) => c.toUpperCase());
}

const rows: Row[] = [];
for (const file of routeFiles()) {
  const src = readFileSync(path.join(APP, file), 'utf8');
  const url = urlPath(file);
  const lines = src.split(/\r?\n/);
  lines.forEach((line, i) => {
    const m = new RegExp(`^export (?:const|async function|function) (${METHODS})\\b`).exec(line);
    if (!m) return;
    // The handler's own code runs to the next export, so a check inside one handler is not taken for the others in its file.
    const next = lines.findIndex((l, j) => j > i && l.startsWith('export '));
    const body = lines.slice(i, next < 0 ? undefined : next).join('\n');
    rows.push({ method: m[1]!, path: url, who: who(src, body, url, m[1]!), text: comment(lines, i) || '(no comment)' });
  });
}

const cell = (s: string) => s.replace(/\|/g, '\\|');
const table = [
  START,
  '<details markdown="1">',
  `<summary>Every route handler (${rows.length}), from the code: <code>npm run docs:routes</code> writes this list again</summary>`,
  '',
  '| Method | Path | Who may call it | What it does |',
  '|---|---|---|---|',
  ...rows.map((r) => `| ${r.method} | \`${r.path}\` | ${r.who} | ${cell(r.text)} |`),
  '',
  '</details>',
  END,
].join('\n');

const doc = readFileSync(DOC, 'utf8');
const from = doc.indexOf(START);
const to = doc.indexOf(END);
if (from < 0 || to < from) throw new Error(`docs/architecture.md has no ${START} … ${END} block.`);
const next = doc.slice(0, from) + table + doc.slice(to + END.length);
const open = rows.filter((r) => r.who === 'Anyone').map((r) => `${r.method} ${r.path}`);
console.log(`${rows.length} handlers. Open to anyone without a check of their own: ${open.join(', ') || 'none'}.`);
if (next === doc) console.log('The list is current.');
else if (process.argv.includes('--check')) {
  console.error('The route list in docs/architecture.md is out of date: run npm run docs:routes.');
  process.exit(1);
} else {
  writeFileSync(DOC, next, 'utf8');
  console.log('Wrote the list in docs/architecture.md.');
}
