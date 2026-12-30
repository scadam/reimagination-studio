/**
 * Builds the Reimagination Studio plugin for Cowork from plugins/reimagination-studio: `npm run plugin:build`.
 *
 * You rarely need it: a deployed Studio packs the plugin for itself (lib/plugin-offer.ts). It is for changing the plugin, and for a zip
 * without a running Studio. It fills the manifest's blanks for one Studio, checks the package against what Cowork and the app manifest
 * refuse a package for and against the release rules (the README and the change log name the manifest's version), then writes
 * config/cowork-plugin/reimagination-studio-<version>.zip. The same source always gives the same bytes, so building again is safe. A
 * different zip under a version already built needs --force; a release that has been uploaded anywhere needs a new version instead.
 *
 *   npm run plugin:build -- --check                                       check the source, with a made-up Studio in the blanks
 *   npm run plugin:build -- --host studio.contoso.com --reference-id <id> build for that Studio (default: local/deployment.json)
 *   npm run plugin:build -- --force                                       replace a zip of the same version that has different bytes
 *   npm run plugin:build -- --source <folder> --out <folder>              another plugin source, and where to write its zip
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { repoPath } from '../src/lib/env';
import { pluginFolder } from '../src/lib/plugin';
import { checkPlugin, forStudio, packPlugin, pluginSource, readPluginSource, releaseDate, sizeText, unpackPlugin, type PackageFile } from '../src/lib/plugin-package';

const argv = process.argv.slice(2);
const args = new Set(argv);
const option = (name: string) => { const at = argv.indexOf(`--${name}`); return at >= 0 ? argv[at + 1] : undefined; };
const checkOnly = args.has('--check');
const force = args.has('--force');

/** The Studio the package is for: the command line, else local/deployment.json, else (for a check) a made-up one. */
function deployment() {
  const file = repoPath('local', 'deployment.json');
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as { url?: string; plugin?: { referenceId?: string; id?: string; organisation?: string; privacyUrl?: string; termsUrl?: string } } : {};
  const host = option('host') ?? (saved.url ? new URL(saved.url).host : checkOnly ? 'studio.example.com' : undefined);
  const referenceId = option('reference-id') ?? saved.plugin?.referenceId ?? (checkOnly ? 'checking-only-no-registration' : undefined);
  if (!host || !referenceId) fail('Say which Studio the plugin is for: --host <host name> and --reference-id <the OAuth client registration ID from the Teams Developer Portal>, or put url and plugin.referenceId in local/deployment.json.');
  return { ...saved.plugin, host, referenceId, ...(option('organisation') ? { organisation: option('organisation') } : {}) };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Syntax errors in the skills' Python scripts, or undefined when no Python is installed (the check is then skipped). */
function pythonProblems(dir: string, files: PackageFile[]): string[] | undefined {
  const scripts = files.filter((f) => f.path.endsWith('.py')).map((f) => path.join(dir, f.path));
  if (!scripts.length) return [];
  const code = [
    'import ast, sys',
    'for p in sys.argv[1:]:',
    '    try:',
    '        ast.parse(open(p, "rb").read(), p)',
    '    except SyntaxError as e:',
    '        print(f"{p}:{e.lineno}: {e.msg}")',
  ].join('\n');
  for (const python of ['python3', 'python']) {
    try {
      return execFileSync(python, ['-c', code, ...scripts], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split(/\r?\n/).filter(Boolean)
        .map((line) => line.replace(dir + path.sep, '').replaceAll(path.sep, '/'));
    } catch { /* not this interpreter (on Windows "python3" can be a store alias that only explains how to install it) */ }
  }
  return undefined;
}

const NAME = /^reimagination-studio-(\d+)\.(\d+)\.(\d+)\.zip$/;
const parts = (v: string) => v.split('.').map(Number);
const older = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The newest zip in the folder below this version: the release this one is compared with. */
function previousRelease(folder: string, version: string): { version: string; file: string } | undefined {
  const mine = parts(version);
  return (existsSync(folder) ? readdirSync(folder) : []).flatMap((file) => {
    const m = NAME.exec(file);
    return m ? [{ version: `${m[1]}.${m[2]}.${m[3]}`, file: path.join(folder, file) }] : [];
  }).filter((r) => older(parts(r.version), mine) < 0).sort((a, b) => older(parts(b.version), parts(a.version)))[0];
}

const source = option('source') ? path.resolve(repoPath(), option('source')!) : pluginSource();
if (!existsSync(source)) fail(`There is no plugin source at ${source}.`);
const own = readPluginSource(source);
// A package that names its Studio already (no blanks) needs no deployment.
const files = own.find((f) => f.path === 'manifest.json')?.bytes.includes('{{') ? forStudio(own, deployment()) : own;
const { errors, warnings, manifest } = checkPlugin(files);
const python = pythonProblems(source, files);
if (python === undefined) warnings.push('No Python found, so the scripts\' syntax was not checked.');
else errors.push(...python.map((p) => `Python syntax error: ${p}`));
for (const w of warnings) console.warn(`warning: ${w}`);
if (errors.length) fail(`The plugin cannot be built (${errors.length} problem${errors.length === 1 ? '' : 's'}):\n${errors.map((e) => `  - ${e}`).join('\n')}`);

const version = manifest!.version!;
const changelog = files.find((f) => f.path === 'CHANGELOG.md')!.bytes.toString('utf8');
const date = releaseDate(changelog, version)!;
const zip = await packPlugin(files, date);
// What was written must read back as the source, file for file and byte for byte.
const back = await unpackPlugin(zip);
if (back.length !== files.length || back.some((f, n) => f.path !== files[n].path || !f.bytes.equals(files[n].bytes))) fail('The zip does not read back as the source: nothing was written.');

const folder = option('out') ? path.resolve(repoPath(), option('out')!) : pluginFolder();
const target = path.join(folder, `reimagination-studio-${version}.zip`);
const relative = path.relative(repoPath(), target).replaceAll(path.sep, '/');
const sha256 = createHash('sha256').update(zip).digest('hex');

console.log(`Reimagination Studio plugin ${version}, ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`);
for (const skill of manifest!.agentSkills ?? []) {
  const folderName = (skill.folder ?? '').replace(/^\.\//, '');
  const own = files.filter((f) => f.path.startsWith(`${folderName}/`));
  console.log(`  skill ${folderName.slice('skills/'.length)}: ${own.length} files, ${sizeText(own.reduce((sum, f) => sum + f.bytes.length, 0))}`);
}
for (const c of manifest!.agentConnectors ?? []) {
  const remote = c.toolSource?.remoteMcpServer;
  const tools = remote?.mcpToolDescription?.file ? `tools from ${remote.mcpToolDescription.file}` : 'tools found when Cowork connects (tools/list)';
  console.log(`  connector ${c.id}: ${remote?.mcpServerUrl} (${remote?.authorization?.type ?? 'no authorization'}); ${tools}`);
}
console.log(`  ${files.length} files, ${sizeText(zip.length)} zip, sha256 ${sha256}`);

const previous = previousRelease(folder, version);
if (previous) {
  const before = new Map((await unpackPlugin(readFileSync(previous.file))).map((f) => [f.path, f.bytes]));
  const now = new Map(files.map((f) => [f.path, f.bytes]));
  const added = [...now.keys()].filter((p) => !before.has(p));
  const removed = [...before.keys()].filter((p) => !now.has(p));
  const changed = [...now.keys()].filter((p) => before.has(p) && !before.get(p)!.equals(now.get(p)!));
  const lines = [...changed.map((p) => `changed ${p}`), ...added.map((p) => `added ${p}`), ...removed.map((p) => `removed ${p}`)];
  console.log(`  since ${previous.version}:${lines.length ? `\n    ${lines.join('\n    ')}` : ' no file changed'}`);
}

if (existsSync(target)) {
  const existing = readFileSync(target);
  if (existing.equals(zip)) { console.log(`  ${relative} is already this build.`); process.exit(0); }
  if (!force) fail(`${relative} exists with different bytes. Raise the version for a new release (README.md and CHANGELOG.md too), or use --force to replace a build that was never uploaded.`);
}
if (checkOnly) { console.log('  Checked: nothing was written (--check).'); process.exit(0); }
mkdirSync(folder, { recursive: true });
writeFileSync(target, zip);
console.log(`  written: ${relative}`);
