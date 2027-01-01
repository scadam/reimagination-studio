import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { repoPath } from './env';
import { storedZip } from './studio-mcp/part-zip';
import { HANDLERS, type ToolDeps } from './studio-mcp/tools';

/*
 * The Reimagination Studio plugin's fetch_artifact.py, which puts a file the connector sent in parts back together in Cowork's
 * sandbox. Cowork saves each part where it keeps what tools return, under a name of its own: the script must find them, join them in
 * order, survive a figure copied wrongly or left out, and say exactly what to do when it cannot, three times at most.
 */
const SCRIPT = (skill: string) => repoPath('plugins', 'reimagination-studio', 'skills', skill, 'scripts', 'fetch_artifact.py');
const PYTHON = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'import sys; assert sys.version_info >= (3, 8)'], { encoding: 'utf8' }).status === 0);
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const PART = 4096;

let dirs: string[] = [];
afterEach(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); dirs = []; });

/** A deck in three parts, saved by "Cowork" under names of its own, out of order. */
function setUp() {
  const root = mkdtempSync(path.join(tmpdir(), 'rs-fetch-'));
  dirs.push(root);
  const saved = path.join(root, 'home', '.claude', 'projects', 'p1', 'tool-results');
  mkdirSync(saved, { recursive: true });
  const file = randomBytes(PART * 2 + 1808);
  const parts = [0, 1, 2].map((i) => file.subarray(i * PART, (i + 1) * PART));
  const paths = parts.map((p, i) => {
    const where = path.join(saved, `mcp-reimagination-studio-blob-${randomBytes(4).toString('hex')}.bin`);
    writeFileSync(where, p);
    // Saved out of order: part 2 first, then part 3, then part 1.
    const at = new Date(Date.now() - [10, 30, 20][i] * 1000);
    utimesSync(where, at, at);
    return where;
  });
  const partsArg = parts.map((p) => `${sha(p)}:${p.length}`).join(',');
  const out = path.join(root, 'work', 'out', 'Contoso - demo (RS-ABC123).pptx');
  return { root, file, parts, paths, partsArg, out };
}

function run(s: ReturnType<typeof setUp>, args: string[]) {
  const r = spawnSync(PYTHON!, [SCRIPT('reimagination-studio-build-demo'), '--sha256', sha(s.file), '--bytes', String(s.file.length), '--part-bytes', String(PART),
    '--out', s.out, '--artifact-id', 'a_1', ...args], {
    encoding: 'utf8', cwd: s.root,
    env: { ...process.env, FETCH_ARTIFACT_ROOTS: path.join(s.root, 'home'), HOME: path.join(s.root, 'home'), USERPROFILE: path.join(s.root, 'home'), PYTHONIOENCODING: 'utf-8' },
  });
  return { code: r.status, text: `${r.stdout}${r.stderr}`.replace(/\r\n/g, '\n') };
}
const counters = (s: ReturnType<typeof setUp>) => (existsSync(path.dirname(s.out)) ? readdirSync(path.dirname(s.out)).filter((f) => f.startsWith('.fetch-')) : []);

/**
 * Cowork's own sandbox, searched as the script searches it by default: the session's folders are the working directory
 * (workspace/.active) and its agent keeps what tools return in its state folder, beside them (workspace/.persist/.agent-state) or
 * in a folder CLAUDE_CONFIG_DIR names. Nothing tells the script where.
 */
function inCowork(named = false) {
  const s = setUp();
  const workspace = path.join(s.root, 'workspace');
  const active = path.join(workspace, '.active');
  mkdirSync(path.join(active, 'working'), { recursive: true });
  const state = named ? path.join(s.root, 'agent-state') : undefined;
  const saved = path.join(state ?? path.join(workspace, '.persist', '.agent-state'), 'projects', '-workspace--active', 'b1a2', 'tool-results');
  mkdirSync(saved, { recursive: true });
  for (const p of s.paths) {
    writeFileSync(path.join(saved, path.basename(p)), readFileSync(p));
    rmSync(p);
  }
  const { CLAUDE_CONFIG_DIR: _c, FETCH_ARTIFACT_ROOTS: _r, ...env } = process.env;
  const r = spawnSync(PYTHON!, [SCRIPT('reimagination-studio-get-files'), '--sha256', sha(s.file), '--bytes', String(s.file.length), '--part-bytes', String(PART),
    '--parts', s.partsArg, '--out', path.join('working', 'deck.pptx')], {
    encoding: 'utf8', cwd: active,
    env: { ...env, FETCH_ARTIFACT_WORKSPACE: workspace, ...(state ? { CLAUDE_CONFIG_DIR: state } : {}), HOME: path.join(s.root, 'home'),
      USERPROFILE: path.join(s.root, 'home'), PYTHONIOENCODING: 'utf-8' },
  });
  return { s, out: path.join(active, 'working', 'deck.pptx'), code: r.status, text: `${r.stdout}${r.stderr}`.replace(/\r\n/g, '\n') };
}

describe.skipIf(!PYTHON)('fetch_artifact.py, putting a deck back together in Cowork', () => {
  it('joins the parts from parts_arg, wherever Cowork saved them, and says how to publish the file', () => {
    const s = setUp();
    const r = run(s, ['--parts', s.partsArg]);
    expect(r.code, r.text).toBe(0);
    expect(r.text).toMatch(/^SAVED .+ 10000 \(joined from 3 parts in .+tool-results\)$/m);
    expect(r.text).toContain('NEXT: publish it with CopyArtifact(surface="output", source="');
    expect(r.text).toContain('destination="Contoso - demo (RS-ABC123).pptx")');
    expect(readFileSync(s.out).equals(s.file)).toBe(true);
    expect(counters(s)).toEqual([]);
    // Run again, it finds the file already there.
    expect(run(s, ['--parts', s.partsArg]).text).toMatch(/^SAVED .+ \(already here\)$/m);
  });

  it('takes the parts list as get_artifact gave it (JSON)', () => {
    const s = setUp();
    const list = s.parts.map((p, i) => ({ part: i + 1, offset: i * PART, bytes: p.length, sha256: sha(p) })).reverse();
    const r = run(s, ['--parts', JSON.stringify(list)]);
    expect(r.code, r.text).toBe(0);
    expect(readFileSync(s.out).equals(s.file)).toBe(true);
  });

  it('still joins them when a figure was copied wrongly, or --parts was left out, the whole file\'s SHA-256 deciding', () => {
    const s = setUp();
    const wrong = s.partsArg.replace(/^([0-9a-f]{10})[0-9a-f]/, (_, a: string) => `${a}${a[0] === '0' ? '1' : '0'}`).split(',');
    wrong[1] = `${'f'.repeat(64)}:${PART}`;
    const r = run(s, ['--parts', wrong.join(',')]);
    expect(r.code, r.text).toBe(0);
    expect(readFileSync(s.out).equals(s.file)).toBe(true);

    const t = setUp();
    const u = run(t, []);
    expect(u.code, u.text).toBe(0);
    expect(readFileSync(t.out).equals(t.file)).toBe(true);
  });

  it('reads a part that was saved as base64 text', () => {
    const s = setUp();
    writeFileSync(s.paths[1], `${s.parts[1].toString('base64')}\n`);
    const r = run(s, ['--parts', s.partsArg]);
    expect(r.code, r.text).toBe(0);
    expect(readFileSync(s.out).equals(s.file)).toBe(true);
  });

  it('finds the parts where Cowork\'s agent keeps what tools return, with no path from the conversation', () => {
    // Beside the session's folders, as Cowork has it; then a state folder elsewhere, named by CLAUDE_CONFIG_DIR.
    const beside = inCowork();
    expect(beside.code, beside.text).toBe(0);
    expect(beside.text).toMatch(/^SAVED .+ 10000 \(joined from 3 parts in .+[\\/]\.persist[\\/]\.agent-state[\\/].+tool-results\)$/m);
    expect(readFileSync(beside.out).equals(beside.s.file)).toBe(true);
    const named = inCowork(true);
    expect(named.code, named.text).toBe(0);
    expect(named.text).toMatch(/^SAVED .+ \(joined from 3 parts in .+[\\/]agent-state[\\/].+tool-results\)$/m);
    expect(readFileSync(named.out).equals(named.s.file)).toBe(true);
  });

  it('reads a part held as base64 inside a tool result saved whole as text', () => {
    const s = setUp();
    const blob = s.parts[1].toString('base64').replaceAll('/', '\\/');
    writeFileSync(s.paths[1].replace(/\.bin$/, '.json'), JSON.stringify([{ type: 'text', text: '{"part":{"part":2,"of":3}}' },
      { type: 'resource', resource: { uri: 'rs://artifacts/a_1/deck.pptx.part2of3', mimeType: 'application/octet-stream', blob: 'BLOB' } }]).replace('BLOB', blob));
    rmSync(s.paths[1]);
    const r = run(s, ['--parts', s.partsArg]);
    expect(r.code, r.text).toBe(0);
    expect(readFileSync(s.out).equals(s.file)).toBe(true);
  });

  it('says exactly which parts to ask for again, one at a time, and to stop after the third attempt', () => {
    const s = setUp();
    const keep = readFileSync(s.paths[2]);
    rmSync(s.paths[2]);
    const first = run(s, ['--parts', s.partsArg]);
    expect(first.code).toBe(3);
    expect(first.text).toContain('PARTS MISSING: 3 of 3. Attempt 1 of 3. Call get_artifact with artifact_id "a_1" for part 3, one at a time');
    expect(run(s, ['--parts', s.partsArg]).text).toContain('Attempt 2 of 3');
    const third = run(s, ['--parts', s.partsArg]);
    expect(third.code).toBe(2);
    expect(third.text).toContain('This was attempt 3 of 3: stop here.');
    // Asking Cowork again is the way on, never a download from the Studio.
    expect(third.text).toContain('("get me the deck for <organisation>") tries once more');
    expect(third.text).not.toContain('it is in Reimagination Studio');
    expect(existsSync(s.out)).toBe(false);
    // The part arrives again: the file comes together and the count is cleared.
    writeFileSync(path.join(path.dirname(s.paths[0]), 'mcp-reimagination-studio-blob-again.bin'), keep);
    const done = run(s, ['--parts', s.partsArg]);
    expect(done.code, done.text).toBe(0);
    expect(readFileSync(s.out).equals(s.file)).toBe(true);
    expect(counters(s)).toEqual([]);
  });

  it('asks for the file again when nothing of it is here: by its parts, or, expected whole, in ZIP parts (inline: false)', () => {
    const s = setUp();
    for (const p of s.paths) rmSync(p);
    const r = run(s, ['--parts', s.partsArg]);
    expect(r.code).toBe(3);
    expect(r.text).toContain('PARTS MISSING: 1,2,3 of 3.');
    const whole = run(s, []);
    expect(whole.code).toBe(2);
    expect(whole.text).toMatch(/DOWNLOAD BLOCKED: .+\. Attempt 2 of 3\. Call get_artifact with artifact_id "a_1" and inline: false: the file then comes in parts, each a ZIP holding it\./);
  });

  it('names a protected copy of an Office file that Cowork saved, which can never match, and asks for the ZIP parts', () => {
    const s = setUp();
    for (const p of s.paths) rmSync(p);
    // A sensitivity label makes an Office file an OLE compound file: its bytes are no longer the Studio's.
    writeFileSync(path.join(path.dirname(s.paths[0]), 'Contoso - demo (RS-ABC123).pptx'), Buffer.concat([Buffer.from('D0CF11E0A1B11AE1', 'hex'), randomBytes(2048)]));
    const r = run(s, []);
    expect(r.code).toBe(2);
    expect(r.text).toMatch(/Cowork saved a protected copy of an Office file it was sent .+tool-results.+Contoso - demo \(RS-ABC123\)\.pptx\. Ask for the file in parts \(get_artifact with inline: false\)/);
    expect(r.text).toContain('and inline: false: the file then comes in parts');
  });

  it('is the same file in build-demo and get-files', () => {
    expect(readFileSync(SCRIPT('reimagination-studio-get-files')).equals(readFileSync(SCRIPT('reimagination-studio-build-demo')))).toBe(true);
  });
});

/** The Studio's own get_artifact, over a file of the test's making, with parts of PART bytes (the inline limit less the room for the ZIP). */
function studio(file: Buffer, fileName: string, mime: string, cowork = false, libraryId?: string) {
  const info = { artifact_id: libraryId ?? `a_${randomBytes(4).toString('hex')}`, workshop_id: 'w_1', kind: 'presentation', file_name: fileName, mime_type: mime, bytes: file.length,
    sha256: sha(file), created_at: '2026-11-30T00:00:00.000Z', version: 1 };
  const d = {
    origin: 'https://studio.test',
    adapter: { readArtifact: async () => ({ info, bytes: file, library: Boolean(libraryId) }) },
    config: { limits: { inline_max_mb: (PART + 1024) / 1048576 } },
    link: () => ({ url: 'https://studio.test/d/x', expires_at: '2026-11-30T01:00:00.000Z' }),
  } as unknown as ToolDeps;
  return async (a: Record<string, unknown> = {}) => HANDLERS.get_artifact!({} as never, { artifact_id: info.artifact_id, ...a }, d, { cowork });
}

/**
 * What Copilot Cowork keeps of an answer, as the Craneware run of 30 November 2026 showed it (Claude Code 2.1.69 and later): a binary
 * resource of a kind its agent knows, a ZIP (an Office file is one) or a PDF, no larger than its store takes (here the inline limit, the
 * size Cowork is known to keep), saved under a name of its own where it keeps what tools return; anything else (raw bytes, a video) is
 * dropped.
 */
function keep(extra: unknown[] | undefined, saved: string): number {
  let kept = 0;
  for (const c of (extra ?? []) as { type: string; resource?: { blob?: string } }[]) {
    if (c.type !== 'resource' || !c.resource?.blob) continue;
    const bytes = Buffer.from(c.resource.blob, 'base64');
    if (bytes.length > PART + 1024) continue;
    if (bytes.subarray(0, 4).toString('latin1') !== 'PK\x03\x04' && bytes.subarray(0, 5).toString('latin1') !== '%PDF-') continue;
    writeFileSync(path.join(saved, `toolu_${randomBytes(6).toString('hex')}.zip`), bytes);
    kept++;
  }
  return kept;
}

/** Cowork's sandbox: the session's folders, and the agent's tool-results folder where it saves what it keeps. */
function coworkSandbox() {
  const root = mkdtempSync(path.join(tmpdir(), 'rs-cowork-'));
  dirs.push(root);
  const workspace = path.join(root, 'workspace');
  const active = path.join(workspace, '.active');
  const saved = path.join(workspace, '.persist', '.agent-state', 'projects', '-workspace--active', 's1', 'tool-results');
  mkdirSync(path.join(active, 'working'), { recursive: true });
  mkdirSync(saved, { recursive: true });
  const fetch = (first: { artifact: { sha256: string; bytes: number; artifact_id: string }; parts_arg?: string }, name: string) => {
    const { CLAUDE_CONFIG_DIR: _c, FETCH_ARTIFACT_ROOTS: _r, ...env } = process.env;
    const r = spawnSync(PYTHON!, [SCRIPT('reimagination-studio-get-files'), '--artifact-id', first.artifact.artifact_id, '--sha256', first.artifact.sha256,
      '--bytes', String(first.artifact.bytes), '--part-bytes', String(PART), ...(first.parts_arg ? ['--parts', first.parts_arg] : []), '--out', path.join('working', name)], {
      encoding: 'utf8', cwd: active,
      env: { ...env, FETCH_ARTIFACT_WORKSPACE: workspace, HOME: path.join(root, 'home'), USERPROFILE: path.join(root, 'home'), PYTHONIOENCODING: 'utf-8' },
    });
    return { code: r.status, text: `${r.stdout}${r.stderr}`.replace(/\r\n/g, '\n'), out: path.join(active, 'working', name) };
  };
  return { saved, fetch };
}

/** A file as the plugin brings it back: the first answer, then each part it lists, one at a time, each kept or dropped as Cowork would. */
async function bringBack(get: ReturnType<typeof studio>, saved: string) {
  const first = await get();
  let kept = keep(first.extra, saved);
  const parts = (first.structured.parts ?? []) as { part: number }[];
  for (const p of parts) kept += keep((await get({ part: p.part })).extra, saved);
  return { first: first.structured as { artifact: { sha256: string; bytes: number; artifact_id: string }; inline: boolean; parts_arg?: string; next_step?: string }, parts: parts.length, kept };
}

describe.skipIf(!PYTHON)('contract 2.10.0: every file reaches Cowork\'s folder, though Cowork keeps only the kinds of file it knows', () => {
  const deck = () => Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), randomBytes(PART * 4 + 911)]);
  const film = () => Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom', 'latin1'), randomBytes(PART * 2 + 77)]);

  it('drops what the Studio sent before: every part of a deck but the first, and every part of a film (the Craneware run)', () => {
    const box = coworkSandbox();
    const d = deck(), f = film();
    const raw = (b: Buffer) => [0, 1, 2, 3, 4].map((i) => b.subarray(i * PART, (i + 1) * PART)).filter((x) => x.length)
      .map((x) => ({ type: 'resource', resource: { mimeType: 'application/octet-stream', blob: x.toString('base64') } }));
    expect(keep(raw(d), box.saved)).toBe(1);
    expect(keep(raw(f), box.saved)).toBe(0);
  });

  it('brings back a deck in five parts and a film in three, each part as a ZIP, and the script joins them', async () => {
    const box = coworkSandbox();
    for (const [file, name, mime, count] of [[deck(), 'Craneware - demo (RS-ABC123).pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 5],
      [film(), 'Craneware - demo film (RS-ABC123).mp4', 'video/mp4', 3]] as const) {
      const got = await bringBack(studio(file, name, mime), box.saved);
      expect(got.first.inline).toBe(false);
      expect(got.parts).toBe(count);
      expect(got.kept).toBe(count);
      const r = box.fetch(got.first, name);
      expect(r.code, r.text).toBe(0);
      expect(r.text).toMatch(new RegExp(`^SAVED .+ ${file.length} \\(joined from ${count} parts in .+tool-results\\)$`, 'm'));
      expect(readFileSync(r.out).equals(file)).toBe(true);
    }
  });

  it('brings back a small file Cowork would not keep as it is, such as a web page, as one ZIP part', async () => {
    const box = coworkSandbox();
    const page = Buffer.from(`<!doctype html><title>What Cowork did</title><p>${'x'.repeat(900)}</p>`, 'utf8');
    const got = await bringBack(studio(page, 'What Cowork did.html', 'text/html'), box.saved);
    expect(got.first).toMatchObject({ inline: false, next_step: expect.stringMatching(/^Copilot Cowork does not keep a web page/) });
    expect(got).toMatchObject({ parts: 1, kept: 1 });
    const r = box.fetch(got.first, 'What Cowork did.html');
    expect(r.code, r.text).toBe(0);
    expect(readFileSync(r.out).equals(page)).toBe(true);
    // To another client a ZIP that fits still comes whole, as Cowork keeps it.
    const plugin = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), randomBytes(1500)]);
    const whole = await bringBack(studio(plugin, 'plugin.zip', 'application/zip'), box.saved);
    expect(whole).toMatchObject({ first: { inline: true }, parts: 0, kept: 1 });
    const w = box.fetch(whole.first, 'plugin.zip');
    expect(w.code, w.text).toBe(0);
    expect(w.text).toMatch(/^SAVED .+ \(from .+tool-results.+\)$/m);
  });

  it('contract 2.11.1: brings a small deck to Cowork as one ZIP part, as every file comes to Cowork, and the script opens it', async () => {
    const box = coworkSandbox();
    const small = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), randomBytes(1700)]);
    const got = await bringBack(studio(small, 'Stanmere - Account briefing (RS-ABC123).pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', true), box.saved);
    expect(got.first).toMatchObject({ inline: false, next_step: expect.stringMatching(/^Copilot Cowork reliably keeps only the ZIPs a connector sends/) });
    expect(got).toMatchObject({ parts: 1, kept: 1 });
    const r = box.fetch(got.first, 'Stanmere - Account briefing (RS-ABC123).pptx');
    expect(r.code, r.text).toBe(0);
    expect(readFileSync(r.out).equals(small)).toBe(true);
  });

  it('recovers a dropped public ZIP part with the original library file, never a different ZIP', async () => {
    const box = coworkSandbox();
    const file = storedZip('sample.csv', Buffer.from('Month,Total\nMay,42'));
    const name = 'example-sample-files.zip';
    const artifact_id = 'lib_example__samples';
    const get = studio(file, name, 'application/zip', true, artifact_id);
    const { structured } = await get({ part: 1 });
    const artifact = { artifact_id, bytes: file.length, sha256: sha(file) };
    const wrapped = { artifact, parts_arg: `${artifact.sha256}:${artifact.bytes}` };
    expect(structured).toMatchObject({ ...wrapped, if_not_saved: { artifact_id, inline: true } });
    // The host dropped the wrapper and saved an unrelated ZIP of the same size.
    keep([{ type: 'resource', resource: { blob: storedZip('sample.csv', Buffer.from('Month,Total\nMay,43')).toString('base64') } }], box.saved);
    const lost = box.fetch(wrapped, name);
    expect(existsSync(lost.out)).toBe(false);
    expect(lost.text).toContain('inline: true');
    const whole = await get({ artifact_id, inline: true });
    expect(keep(whole.extra, box.saved)).toBe(1);
    const saved = box.fetch({ artifact }, name);
    expect(saved.code, saved.text).toBe(0);
    expect(readFileSync(saved.out)).toEqual(file);

    const privateFile = await studio(file, name, 'application/zip', true)({ part: 1 });
    expect(privateFile.structured).not.toHaveProperty('if_not_saved');
  });

  it('reads a ZIP part held as base64 inside a tool result saved whole as text', () => {
    const s = setUp();
    const zipped = storedZip('Contoso - demo (RS-ABC123).pptx.part2of3', s.parts[1]);
    writeFileSync(s.paths[1].replace(/\.bin$/, '.json'), JSON.stringify([{ type: 'resource', resource: { uri: 'rs://artifacts/a_1/deck.pptx.part2of3.zip', mimeType: 'application/zip',
      blob: zipped.toString('base64') } }]).replaceAll('/', '\\/'));
    rmSync(s.paths[1]);
    const r = run(s, ['--parts', s.partsArg]);
    expect(r.code, r.text).toBe(0);
    expect(readFileSync(s.out).equals(s.file)).toBe(true);
  });
});
