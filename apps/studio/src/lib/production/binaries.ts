import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// The programs the concept film needs on the server: a Chromium to draw it, ffmpeg to encode it (ffprobe to check it in tests).
// Each is looked for once. They are always run with an argument list, never through a shell.

const isFile = (p: string | undefined): p is string => {
  if (!p) return false;
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};
const fromEnv = (name: string) => process.env[name]?.trim() || undefined;

/** Whether a program answers `-version` from the PATH. */
function runs(command: string): boolean {
  try {
    const r = spawnSync(command, ['-version'], { stdio: 'ignore', timeout: 15_000, windowsHide: true });
    return !r.error && r.status === 0;
  } catch {
    return false;
  }
}

let ffmpeg: string | null | undefined;
let ffprobe: string | null | undefined;
let chromium: string | null | undefined;

/** ffmpeg: STUDIO_FFMPEG_PATH when it names a file, else `ffmpeg` when it runs from the PATH, else null. */
export function ffmpegPath(): string | null {
  if (ffmpeg === undefined) {
    const set = fromEnv('STUDIO_FFMPEG_PATH');
    ffmpeg = isFile(set) ? set : runs('ffmpeg') ? 'ffmpeg' : null;
  }
  return ffmpeg;
}

/** ffprobe: STUDIO_FFPROBE_PATH when it names a file, else `ffprobe` from the PATH, else the ffprobe beside ffmpeg, else null. */
export function ffprobePath(): string | null {
  if (ffprobe === undefined) {
    const set = fromEnv('STUDIO_FFPROBE_PATH');
    ffprobe = isFile(set) ? set : runs('ffprobe') ? 'ffprobe' : besideFfmpeg();
  }
  return ffprobe;
}

function besideFfmpeg(): string | null {
  const ff = ffmpegPath();
  if (!ff || ff === 'ffmpeg') return null;
  const name = path.basename(ff);
  const probe = path.join(path.dirname(ff), /ffmpeg/i.test(name) ? name.replace(/ffmpeg/i, 'ffprobe') : `ffprobe${path.extname(name)}`);
  return isFile(probe) ? probe : null;
}

/** Chromium for drawing the film: STUDIO_CHROMIUM_PATH when it names a file, else the browser playwright-core has installed, else null. */
export function chromiumPath(): string | null {
  if (chromium === undefined) {
    const set = fromEnv('STUDIO_CHROMIUM_PATH');
    chromium = isFile(set) ? set : installedChromium();
  }
  return chromium;
}

function installedChromium(): string | null {
  // From this module first; from the working directory when a bundler has moved this module away from its node_modules.
  for (const from of [import.meta.url, path.join(process.cwd(), 'package.json')]) {
    try {
      const pw = createRequire(from)('playwright-core') as { chromium?: { executablePath(): string } };
      const exe = pw.chromium?.executablePath();
      return isFile(exe) ? exe : exe ? headlessShellBeside(exe) : null;
    } catch {
      // Not found from here.
    }
  }
  return null;
}

/**
 * The headless shell of the same Chromium revision, which `playwright-core install --only-shell chromium` installs on its own:
 * <browsers>/chromium-<rev>/<dir>/chrome becomes <browsers>/chromium_headless_shell-<rev>/<dir>/chrome-headless-shell.
 */
function headlessShellBeside(full: string): string | null {
  const revision = path.dirname(path.dirname(full));
  const shell = path.join(path.dirname(revision), path.basename(revision).replace(/^chromium-/, 'chromium_headless_shell-'));
  const exe = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
  try {
    for (const sub of readdirSync(shell)) {
      const candidate = path.join(shell, sub, exe);
      if (isFile(candidate)) return candidate;
    }
  } catch {
    // No headless shell either.
  }
  return null;
}

/** A file on ffmpeg's command line: absolute and behind `file:`, so a name is never read as an option or as another protocol. */
export const fileArg = (file: string) => `file:${path.resolve(file)}`;

/** How a program run ended: its exit code (null when stopped for time), its output, and the last 8,000 characters of its errors. */
export type ToolRun = { code: number | null; stdout: Buffer; stderr: string };

/**
 * Runs a program with an argument list (no shell) and collects its output. It is stopped after `timeoutMs`, or when `signal`
 * aborts; the promise settles once the program has gone, so the files it wrote can be removed.
 */
export function runTool(command: string, args: string[], o: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<ToolRun> {
  return new Promise((resolve, reject) => {
    if (o.signal?.aborted) { reject(o.signal.reason); return; }
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const out: Buffer[] = [];
    let err = '', failed: unknown, settled = false;
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      o.signal?.removeEventListener('abort', stop);
      if (o.signal?.aborted) reject(o.signal.reason);
      else if (failed) reject(failed);
      else resolve({ code, stdout: Buffer.concat(out), stderr: err });
    };
    const stop = () => child.kill('SIGKILL');
    const timer = setTimeout(stop, o.timeoutMs ?? 120_000);
    o.signal?.addEventListener('abort', stop, { once: true });
    child.stdout.on('data', (b: Buffer) => out.push(b));
    child.stderr.on('data', (b: Buffer) => { err = (err + b.toString('utf8')).slice(-8000); });
    // A program that never started has nothing to wait for; 'close' may not follow.
    child.on('error', (e) => { failed = e; setTimeout(() => finish(null), 1000); });
    child.on('close', (code) => finish(code));
  });
}

/** The last thing a tool complained about, for an error message. */
export const lastWords = (stderr: string) => stderr.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' ').slice(0, 400);
