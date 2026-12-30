import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { repoPath } from '../env';
import { decodeAsset, isBinary } from '../forge/assets';
import { pythonCommand } from '../forge/check';
import { kitFiles } from '../forge/kit';

/**
 * The files a library skill's folder holds, built on the server from the generic package: the made-up sample files written by the
 * kit's scripts/sample_files.py from assets/sample-files.json, the example output built by scripts/cwkit.py from
 * examples/pack-model.json (the workbook, the document or deck, the "What Cowork did" page and the result card), and the zips, made
 * the way the library makes them (sorted, one fixed date, no folder entries). Only the Studio's own copies of the kit's scripts run,
 * reading the package's JSON as data: nothing the model wrote is executed.
 */

const run = promisify(execFile);
/** A file by its name and bytes. */
export type NamedFile = { name: string; bytes: Buffer };
/** What the kit built: the sample files, the outputs of the example run, its result card and the "What Cowork did" page among the outputs. */
export type KitBuild = { samples: NamedFile[]; outputs: NamedFile[]; card: Record<string, unknown>; page?: NamedFile };

/** A build that could not be made: what the kit said, for the author to fix in the package's JSON. */
export class KitBuildError extends Error {}

/** The date every file in the library's zips carries. */
const ZIP_DATE = new Date(Date.UTC(2026, 0, 1, 9, 0, 0));
const KIT = (name: string) => repoPath('config', 'authoring', 'kit', name);

/** Files as one zip in the library's way: sorted by name whatever its case, each dated 1 January 2026 09:00, readable by all, no folder entries. */
export async function zipFiles(files: NamedFile[]): Promise<Buffer> {
  const zip = new JSZip();
  for (const f of [...files].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase(), 'en'))) {
    zip.file(f.name, f.bytes, { date: ZIP_DATE, unixPermissions: 0o100644, createFolders: false });
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 }, platform: 'UNIX' });
}

/** The files of a zip, by name. */
export async function unzipFiles(bytes: Buffer): Promise<NamedFile[]> {
  const zip = await JSZip.loadAsync(bytes);
  const out: NamedFile[] = [];
  for (const entry of Object.values(zip.files)) if (!entry.dir) out.push({ name: entry.name, bytes: await entry.async('nodebuffer') });
  return out;
}

/**
 * The skill's zip as the library ships it: SKILL.md at the top with its references, scripts (the kit's cwkit.py and sample_files.py
 * among them, as the Studio holds them), assets and examples; its development files (dev/) stay out.
 */
export function skillZipFiles(files: Map<string, string>): NamedFile[] {
  const all = new Map(files);
  for (const [p, body] of kitFiles()) all.set(p, body);
  return [...all].filter(([p]) => !p.startsWith('dev/'))
    .map(([name, body]) => ({ name, bytes: isBinary(body) ? decodeAsset(body).bytes : Buffer.from(body, 'utf8') }));
}

/** Runs one of the kit's scripts; what it printed comes back whether or not it succeeded. */
async function python(args: string[], cwd: string): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  const py = await pythonCommand();
  if (!py) throw new KitBuildError('Python 3 is not installed where the Studio runs, so the kit cannot build the files.');
  // matplotlib keeps its font cache in a folder the Studio can write to, kept between builds.
  const mpl = path.join(tmpdir(), 'studio-matplotlib');
  await mkdir(mpl, { recursive: true }).catch(() => undefined);
  try {
    const { stdout, stderr } = await run(py, args, {
      cwd, timeout: 240_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', MPLBACKEND: 'Agg', MPLCONFIGDIR: mpl },
    });
    return { ok: true, stdout: String(stdout), stderr: String(stderr) };
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string; message: string };
    return { ok: false, stdout: String(e.stdout ?? ''), stderr: String(e.stderr ?? e.message) };
  }
}

/** A script's failure as the author reads it: its last lines, with the temporary folder's path taken out. */
function failure(script: string, r: { stdout: string; stderr: string }, cwd: string): KitBuildError {
  const said = `${r.stderr}\n${r.stdout}`.split('\n').map((l) => l.trim()).filter(Boolean);
  if (said.some((l) => /No module named '?(openpyxl|docx|pptx)/.test(l))) {
    return new KitBuildError('The Studio\'s Python is missing openpyxl, python-docx or python-pptx, so the kit cannot build the files.');
  }
  return new KitBuildError(`${script}: ${said.slice(-6).join(' ').replaceAll(cwd, '.').slice(0, 900) || 'it failed without saying why.'}`);
}

async function filesIn(dir: string): Promise<NamedFile[]> {
  const names = (await readdir(dir, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name);
  return Promise.all(names.map(async (name) => ({ name, bytes: await readFile(path.join(dir, name)) })));
}

/**
 * Builds the sample files and the example run's outputs and result card from the package's assets/sample-files.json and
 * examples/pack-model.json, in a temporary folder that is removed afterwards. The kit checks the PACK MODEL first: its errors come
 * back as a KitBuildError, for the author to fix.
 */
export async function buildWithKit(samples: string, model: string): Promise<KitBuild> {
  const dir = await mkdtemp(path.join(tmpdir(), 'studio-library-'));
  try {
    await writeFile(path.join(dir, 'sample-files.json'), samples, 'utf8');
    await writeFile(path.join(dir, 'pack-model.json'), model, 'utf8');
    const written = await python([KIT('sample_files.py'), 'sample-files.json', 'samples'], dir);
    if (!written.ok) throw failure('sample_files.py', written, dir);
    const checked = await python([KIT('cwkit.py'), 'check', 'pack-model.json'], dir);
    const errors = checked.stdout.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('Error:'));
    if (errors.length) throw new KitBuildError(`cwkit.py check: ${errors.slice(0, 8).join(' ')}`);
    if (!checked.ok) throw failure('cwkit.py check', checked, dir);
    const built = await python([KIT('cwkit.py'), 'build', 'pack-model.json', 'out', '--card', 'result-card.json'], dir);
    if (!built.ok) throw failure('cwkit.py build', built, dir);
    const outputs = await filesIn(path.join(dir, 'out'));
    if (!outputs.length) throw new KitBuildError('cwkit.py build made no files.');
    const card = JSON.parse(await readFile(path.join(dir, 'result-card.json'), 'utf8')) as Record<string, unknown>;
    return { samples: await filesIn(path.join(dir, 'samples')), outputs, card, page: outputs.find((f) => f.name.toLowerCase().endsWith('.html')) };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
