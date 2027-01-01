import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { getWorkshop, keys, now, readTree, updateWorkshop } from '../data';
import { repoPath } from '../env';
import type { User } from '../identity/session';
import type { DemoKit, FilmMedia, FilmTimings, FilmVariant, NarrationBeat, Workshop } from '../model';
import { chromiumPath, ffmpegPath, fileArg, lastWords, runTool } from '../production/binaries';
import { shared } from '../shared';
import { store } from '../store';
import { FILM_VISUAL, filmKey, voiceOutdated } from '../kit/basis';
import { THEME_LOOK, themeOf } from '../kit/theme';
import { voiceAvailable, voiceTrack, type Placed } from '../voice';
import { PRONUNCIATION } from '../voice/pronounce';
import { filmBrand, mayCarryBrand, type FilmBrand } from './brand';
import { pipeFrames } from './frames';
import { filmDocument, filmFonts } from './page';

/*
 * The film on the server: the same document the Demo tab plays, opened in headless Chromium. Making the film's media reads its
 * timeline, takes the poster and mixes the sound track (seconds); rendering the MP4 for the deck draws every frame and encodes it with
 * the sound (a few minutes, one film at a time, below the web server's priority). A language version of the film (DemoKit.variants) has
 * media of its own, made the same way under a key of its own. How long each stage took is kept with the media and written to the log.
 * A film is drawn in the organisation's brand when they have one (lib/film/brand.ts): its media keep the brand's key, and a film whose
 * organisation's brand has changed since is made again, once, when it is next needed.
 */

/** Whether this Studio can make films, with the reason to give when it cannot. */
export type Availability = { ok: true } | { ok: false; reason: string };
/** The media kept for a workshop's film: its sound track, its poster and the MP4 for the deck. */
export type FilmPart = 'sound' | 'poster' | 'video';
const FILE: Record<FilmPart, string> = { sound: 'sound.m4a', poster: 'poster.jpg', video: 'film.mp4' };
/** The content type each part of the film is kept and served with. */
export const MIME: Record<FilmPart, string> = { sound: 'audio/mp4', poster: 'image/jpeg', video: 'video/mp4' };
/** The folder a film's media are kept in: in the workshop's folder of the person's storage, under the film's key (filmKey). */
export const filmFolder = (user: User, workshopId: string, key: string) => `${keys.workshopDir(user, workshopId)}film/${key}/`;
/** Where a part of the film is kept: in the workshop's folder of the person's storage, under the film's key (filmKey). */
export const filmPartKey = (user: User, workshopId: string, key: string, part: FilmPart) => `${filmFolder(user, workshopId, key)}${FILE[part]}`;
/** The key a language version's media are kept under: beside the main film's, named by the film it was written from, its language and when. */
export const variantKey = (v: Pick<FilmVariant, 'from' | 'locale' | 'at'>) => `${v.from ?? 'v0'}~${v.locale}~${v.at.replace(/\D/g, '')}`;

/** Frames a second of the MP4 drawn for the deck. */
export const FPS = 25;
const RENDER_LIMIT_MS = 20 * 60_000;

/** The Python that mixes the film's sound track (config/film/audio.py): STUDIO_PYTHON when set, else python3 (python on Windows). */
export function python(): string {
  return process.env.STUDIO_PYTHON?.trim() || (process.platform === 'win32' ? 'python' : 'python3');
}

/** Whether this Studio can make films: a Chromium to draw them, ffmpeg to encode them, and the sound kit. */
export function filmAvailable(): Availability {
  if (process.env.STUDIO_FILMS === '0') return { ok: false, reason: 'Movies are switched off on this Studio.' };
  if (!chromiumPath()) return { ok: false, reason: 'No Chromium is installed on this Studio to draw the movie.' };
  if (!ffmpegPath()) return { ok: false, reason: 'ffmpeg is not installed on this Studio.' };
  if (!existsSync(repoPath('config', 'film', 'audio.py'))) return { ok: false, reason: 'The movie\'s sound kit is missing from this Studio.' };
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// One film at a time on this Studio: drawing one takes the machine's processors for minutes

const gate = shared('film-gate', () => ({ busy: false, queue: [] as (() => void)[] }));
/** Whether a film is being drawn on this Studio now (the next one waits for it). */
export const filmBusy = () => gate.busy;
async function oneAtATime<T>(say: (note: string) => void, work: () => Promise<T>): Promise<T> {
  if (gate.busy) say('Waiting for another movie to finish');
  while (gate.busy) await new Promise<void>((resolve) => gate.queue.push(resolve));
  gate.busy = true;
  try { return await work(); } finally { gate.busy = false; gate.queue.shift()?.(); }
}

// ---------------------------------------------------------------------------------------------------------------
// The page

let fontUrls: Promise<{ family: string; weight: string; style: string; url: string }[]> | undefined;
/** The fonts as data URLs: the page is opened from memory, where it may not read files. */
function fontData() {
  fontUrls ??= Promise.all(filmFonts().map(async (f) => ({ family: f.family, weight: f.weight, style: f.style, url: `data:font/ttf;base64,${(await readFile(f.file)).toString('base64')}` })));
  return fontUrls;
}

/** The film's timeline as its page reports it, in seconds: length, marks, narration beats, sound cues, the poster's moment and warnings. */
export type Timeline = { duration: number; marks: Record<string, number>; beats: Partial<Record<NarrationBeat, number>>; cues: unknown[]; poster: number; warn: string[] };
type Opened = { browser: Browser; page: Page; timeline: Timeline; close: () => Promise<void> };

/**
 * What a film's media are made from: the main film or a language version (its spec, narration, language and title), the key they are
 * kept under, the voice it was voiced with before (kept when it is voiced again), how fast its narrator speaks, and how long its words
 * took to write.
 */
type Source = { kit: Pick<DemoKit, 'film' | 'narration' | 'locale' | 'title'>; key: string; voice?: string; rate: number; design?: number };

const mainSource = (kit: DemoKit): Source => ({ kit, key: filmKey(kit), voice: kit.media?.voice?.name, rate: THEME_LOOK[themeOf(kit)].rate, design: kit.designSeconds });
const variantSource = (kit: DemoKit, v: FilmVariant): Source => ({
  kit: { film: v.film, narration: v.narration, locale: v.locale, title: v.title || kit.title }, key: variantKey(v), voice: v.media?.voice?.name,
  rate: THEME_LOOK[themeOf(kit)].rate, design: v.designSeconds,
});

async function customerOf(user: User, w: Workshop): Promise<string> {
  const tree = await readTree(user).catch(() => null);
  return tree?.customers.find((c) => c.id === w.customerId)?.name ?? w.context.customer;
}

/** What a workshop's film is drawn with besides its design: the organisation's name, and their brand when they have one (lib/film/brand.ts). */
type Look = { customer: string; brand: FilmBrand | null };
async function lookOf(user: User, w: Workshop): Promise<Look> {
  const customer = await customerOf(user, w);
  // A brand that cannot be read leaves the film in its style's colours.
  return { customer, brand: w.customerBrand ? await filmBrand(user, w, customer) : null };
}
/** The key of the brand a film is drawn in ('' for none), as its media keep it (FilmMedia.brand). */
const brandKey = (look: Look) => look.brand?.key ?? '';
/** Whether media were drawn in the brand the film has now: media drawn before films carried a brand count as drawn without one. */
const sameBrand = (m: Pick<FilmMedia, 'brand'>, look: Look) => (m.brand ?? '') === brandKey(look);

async function openFilm(w: Workshop, kit: Source['kit'], look: Look): Promise<Opened> {
  return openPage(filmDocument({ mode: 'render', kit, customer: look.customer, sub: `${look.customer} · ${w.context.process}`, fonts: await fontData(), brand: look.brand }));
}

/** The timeline of a film from its spec alone (a library film's): its length, and when each narration line, scene and cue falls. */
export async function filmTimeline(kit: Pick<DemoKit, 'film' | 'narration' | 'locale' | 'title'>): Promise<Timeline> {
  const opened = await openPage(filmDocument({ mode: 'render', kit, customer: '', sub: '', fonts: await fontData() }));
  try { return opened.timeline; } finally { await opened.close(); }
}

async function openPage(html: string): Promise<Opened> {
  const executablePath = chromiumPath();
  if (!executablePath) throw new Error('No Chromium is installed on this Studio to draw the movie.');
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({
    executablePath, headless: true, chromiumSandbox: process.env.STUDIO_CHROMIUM_SANDBOX === '1',
    args: ['--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setContent(html, { waitUntil: 'load', timeout: 60_000 });
    const timeline = await page.evaluate(() => (window as unknown as { __film: { ready: Promise<Timeline> } }).__film.ready).catch((e: Error) => {
      throw new Error(`The movie could not be drawn: ${errors[0] ?? e.message}`.slice(0, 400));
    });
    return { browser, page, timeline, close: async () => { await browser.close().catch(() => undefined); } };
  } catch (error) {
    await browser.close().catch(() => undefined);
    throw error;
  }
}

async function frame(page: Page, t: number, cdp: { send: (m: 'Page.captureScreenshot', p: Record<string, unknown>) => Promise<{ data: string }> }, quality = 88): Promise<Buffer> {
  await page.evaluate((at) => (window as unknown as { __film: { renderAt: (s: number) => void } }).__film.renderAt(at), t);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true });
  return Buffer.from(shot.data, 'base64');
}

// ---------------------------------------------------------------------------------------------------------------
// The sound track

/** The music (kept as Opus) restored to WAV once, beside the sound effects, where the mixer reads them. */
let kitDir: Promise<string> | undefined;
async function soundKit(): Promise<string> {
  kitDir ??= (async () => {
    const ff = ffmpegPath();
    if (!ff) throw new Error('ffmpeg is not installed on this Studio.');
    const from = repoPath('config', 'film', 'sound');
    const dir = path.join(os.tmpdir(), 'studio-film-sound');
    await mkdir(dir, { recursive: true });
    for (const name of await readdir(from)) {
      const to = path.join(dir, name.replace(/\.opus$/, '.wav'));
      if (existsSync(to)) continue;
      if (name.endsWith('.wav')) await copyFile(path.join(from, name), to);
      else if (name.endsWith('.opus')) {
        const r = await runTool(ff, ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-i', fileArg(path.join(from, name)), '-ar', '44100', '-ac', '2', '-c:a', 'pcm_s16le', fileArg(to)], { timeoutMs: 120_000 });
        if (r.code !== 0) throw new Error(`The music could not be prepared: ${lastWords(r.stderr)}`);
      }
    }
    return dir;
  })().catch((error) => { kitDir = undefined; throw error; });
  return kitDir;
}

function runPython(args: string[], signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(python(), args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let tail = '';
    child.stdout.on('data', (b: Buffer) => { tail = (tail + b.toString('utf8')).slice(-2000); });
    child.stderr.on('data', (b: Buffer) => { tail = (tail + b.toString('utf8')).slice(-2000); });
    const stop = () => child.kill('SIGKILL');
    signal?.addEventListener('abort', stop, { once: true });
    child.on('error', (e) => { signal?.removeEventListener('abort', stop); reject(e); });
    child.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      if (code === 0) resolve();
      else reject(new Error(`The sound track could not be mixed: ${tail.trim().split(/\r?\n/).slice(-2).join(' ').slice(0, 300) || `exit ${code}`}`));
    });
  });
}

/** The film's sound track as AAC: the music the design chose, fitted to the film, with the engine's sound effects on their cues and, when the
 * narration is spoken, its voice over the music. */
async function mixSound(timeline: Timeline, music: string, dir: string, signal?: AbortSignal, voice: { t: number; file: string }[] = []): Promise<Buffer> {
  const ff = ffmpegPath();
  if (!ff) throw new Error('ffmpeg is not installed on this Studio.');
  const cues = path.join(dir, 'cues.json'), wav = path.join(dir, 'sound.wav'), m4a = path.join(dir, 'sound.m4a');
  await writeFile(cues, JSON.stringify({ duration: timeline.duration, cues: timeline.cues, ...(voice.length ? { voice } : {}) }));
  await runPython([repoPath('config', 'film', 'audio.py'), cues, wav, music, await soundKit()], signal);
  const r = await runTool(ff, ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-i', fileArg(wav), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', fileArg(m4a)], { timeoutMs: 120_000, signal });
  if (r.code !== 0) throw new Error(`The sound track could not be encoded: ${lastWords(r.stderr)}`);
  return readFile(m4a);
}

/** Spoken lines as 44.1 kHz mono WAV files where the mixer reads them, each with the moment it starts (all converted at once). */
export async function voiceFiles(placed: Placed[], dir: string, signal?: AbortSignal): Promise<{ t: number; file: string }[]> {
  const ff = ffmpegPath();
  if (!ff) throw new Error('ffmpeg is not installed on this Studio.');
  const made = await Promise.allSettled(placed.map(async (p, i) => {
    const mp3 = path.join(dir, `voice-${i}.mp3`), wav = path.join(dir, `voice-${i}.wav`);
    await writeFile(mp3, p.audio);
    const r = await runTool(ff, ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-i', fileArg(mp3), '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', fileArg(wav)], { timeoutMs: 60_000, signal });
    if (r.code !== 0) throw new Error(`The voice could not be prepared: ${lastWords(r.stderr)}`);
    return { t: p.at, file: wav };
  }));
  const failed = made.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
  return made.map((r) => (r as PromiseFulfilledResult<{ t: number; file: string }>).value);
}

/**
 * The film's narration spoken at the moments the player shows each line, in the film's language at its style's pace, ready for the mixer;
 * none where the Studio has no voice. A voice that fails (or places no line) leaves the film with its music, and says so; `failed` is kept
 * with the media.
 */
async function narrationVoice(user: User, w: Workshop, source: Source, timeline: Timeline, dir: string, say: (note: string) => void, signal?: AbortSignal): Promise<{ name?: string; files: { t: number; file: string }[]; failed?: string }> {
  const { kit } = source;
  if (!kit.narration.length || !voiceAvailable()) return { files: [] };
  try {
    say('Recording the narration');
    const lines = kit.narration.map((n) => ({ at: Math.min(timeline.beats[n.beat] ?? 0, timeline.duration - 0.5), text: n.text }));
    // A film voiced again (its voice outdated, or added) keeps the narrator it had.
    const { voice, placed } = await voiceTrack(lines, timeline.duration, kit.locale, w.id, `${keys.workshopDir(user, w.id)}voice/`, { voice: source.voice, rate: source.rate });
    if (!placed.length) throw new Error('no line of the narration could be placed in the movie');
    return { name: voice, files: await voiceFiles(placed, dir, signal) };
  } catch (error) {
    const reason = (error as Error).message.slice(0, 200);
    say(`The narration could not be spoken; the movie keeps its music (${reason.slice(0, 120)})`);
    return { files: [], failed: reason };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The film's media, and the MP4

const secondsSince = (t: number) => Math.round((Date.now() - t) / 100) / 10;
const timingsText = (t: FilmTimings) => Object.entries(t).map(([stage, s]) => `${stage} ${s}s`).join(', ');

/**
 * Makes a film's media, kept under its key: its timeline (length and when each scene starts, for the narration), the poster and the sound
 * track with the narration's voice, and how long each took, with the key of the organisation's brand it was drawn in ('' for none). The
 * workshop is not changed here.
 */
async function makeMedia(user: User, w: Workshop, source: Source, say: (note: string) => void, signal?: AbortSignal): Promise<FilmMedia> {
  const started = Date.now();
  say('Drawing the movie');
  const look = await lookOf(user, w);
  const opened = await openFilm(w, source.kit, look);
  const dir = await mkdtemp(path.join(os.tmpdir(), 'studio-film-'));
  try {
    const cdp = await opened.page.context().newCDPSession(opened.page);
    const poster = await frame(opened.page, Math.min(opened.timeline.poster, opened.timeline.duration - 1), cdp, 90);
    const timings: FilmTimings = { ...(source.design ? { design: source.design } : {}), page: secondsSince(started) };
    let lap = Date.now();
    const voice = await narrationVoice(user, w, source, opened.timeline, dir, say, signal);
    timings.voice = secondsSince(lap);
    say('Mixing the sound track');
    lap = Date.now();
    const sound = await mixSound(opened.timeline, String(source.kit.film.music ?? 'calm'), dir, signal, voice.files);
    timings.sound = secondsSince(lap);
    await store().putBytes(filmPartKey(user, w.id, source.key, 'poster'), poster, MIME.poster);
    await store().putBytes(filmPartKey(user, w.id, source.key, 'sound'), sound, MIME.sound);
    console.log(`[film] ${w.id} ${source.key}: media made in ${secondsSince(started)}s (${timingsText(timings)})`);
    return {
      key: source.key, seconds: Math.round(opened.timeline.duration * 100) / 100, beats: opened.timeline.beats, sound: true, poster: true, brand: brandKey(look), visual: FILM_VISUAL,
      ...(opened.timeline.warn.length ? { warnings: opened.timeline.warn.slice(0, 20) } : {}),
      ...(voice.name && voice.files.length ? { voice: { name: voice.name, lines: voice.files.length, pronounced: PRONUNCIATION } } : {}),
      ...(voice.failed ? { voiceFailed: { at: now(), reason: voice.failed } } : {}), timings, at: now(),
    };
  } finally {
    await opened.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Makes the film's media from the saved design: its timeline (length and when each scene starts, for the narration), the poster and
 * the sound track, kept with the workshop under the design's version and language.
 */
export async function makeFilmMedia(user: User, workshopId: string, say: (note: string) => void, signal?: AbortSignal): Promise<FilmMedia> {
  return oneAtATime(say, async () => {
    const w = await getWorkshop(user, workshopId);
    const kit = w.demoKit;
    if (!kit) throw new Error('The demo has not been designed yet.');
    const source = mainSource(kit);
    const media = await makeMedia(user, w, source, say, signal);
    await updateWorkshop(user, workshopId, (x) => { if (x.demoKit && filmKey(x.demoKit) === source.key) x.demoKit.media = media; });
    return media;
  });
}

/**
 * The film's media made from the current design, made again only when the design has changed since, or when the organisation's brand has (a
 * film drawn before the brand was known is drawn again once in it), or when the Studio can now speak the narration of a film made without
 * its voice, or say a name in it as it did not when it was voiced. A film whose voice failed when it was made keeps its music until a person
 * asks to try again (`retryVoice`), so that a Speech outage does not make every deck draw the film again. Media made before films carried a
 * brand, for an organisation who has none, look as they would now: they are kept, and recorded as drawn without one.
 */
export async function ensureFilmMedia(user: User, workshopId: string, say: (note: string) => void, signal?: AbortSignal, o: { retryVoice?: boolean } = {}): Promise<FilmMedia> {
  const w = await getWorkshop(user, workshopId);
  const kit = w.demoKit;
  const m = kit?.media;
  const voiced = (Boolean(m?.voice) && !voiceOutdated(kit!)) || !voiceAvailable() || !kit?.narration.length || (Boolean(m?.voiceFailed) && !o.retryVoice);
  if (kit && m && m.key === filmKey(kit) && m.sound && voiced) {
    const look = await lookOf(user, w);
    if (sameBrand(m, look)) {
      // A design made before the field palette already has a synchronised soundtrack. Refresh the still, not the voice.
      if (m.visual !== FILM_VISUAL && filmAvailable().ok && m.poster && await filmPart(user, w, 'poster')) {
        return oneAtATime(say, async () => {
          const current = await getWorkshop(user, workshopId);
          const before = current.demoKit?.media;
          if (!current.demoKit || !before || before.key !== m.key || before.at !== m.at) throw new Error('The demo changed while its movie was being changed. Try again.');
          const opened = await openFilm(current, current.demoKit, look);
          try {
            const cdp = await opened.page.context().newCDPSession(opened.page);
            const still = await frame(opened.page, Math.min(opened.timeline.poster, opened.timeline.duration - 1), cdp, 90);
            await store().putBytes(filmPartKey(user, workshopId, m.key, 'poster'), still, MIME.poster);
            const refreshed: FilmMedia = { ...before, video: undefined, visual: FILM_VISUAL, brand: brandKey(look), at: now() };
            await updateWorkshop(user, workshopId, (x) => {
              if (!x.demoKit || x.demoKit.media?.key !== m.key || x.demoKit.media.at !== m.at) throw new Error('The demo changed while its movie was being changed. Try again.');
              x.demoKit.media = refreshed;
            });
            return refreshed;
          } finally { await opened.close(); }
        });
      }
      if (m.brand !== undefined) return m;
      const brand = brandKey(look);
      await updateWorkshop(user, workshopId, (x) => { const y = x.demoKit?.media; if (y && y.key === m.key && y.at === m.at && y.brand === undefined) y.brand = brand; });
      return { ...m, brand };
    }
  }
  return makeFilmMedia(user, workshopId, say, signal);
}

/**
 * After a change that may change the organisation's brand (their Office files or a picture of their logo added to the evidence or taken from
 * it, `file`; a logo uploaded for the demo servers' views): when the brand is no longer the one the film's MP4 was drawn in, the MP4 is let
 * go (its file stays under the film's key until it is drawn again), so the Demo tab offers to draw it and the next deck draws it in the
 * brand as it is now. Language versions keep theirs until they are next drawn, and a Studio that cannot draw films keeps the MP4 it has.
 * A brand that has not changed changes nothing.
 */
export async function checkFilmBrand(user: User, workshopId: string, file?: { name: string; type?: string }): Promise<void> {
  if ((file && !mayCarryBrand(file.name, file.type)) || !filmAvailable().ok) return;
  const w = await getWorkshop(user, workshopId);
  const m = w.demoKit?.media;
  if (!m?.video || m.key !== filmKey(w.demoKit!)) return;
  const look = await lookOf(user, w);
  if (sameBrand(m, look)) return;
  await updateWorkshop(user, workshopId, (x) => { const y = x.demoKit?.media; if (y?.video && y.key === m.key && y.at === m.at && !sameBrand(y, look)) delete y.video; });
}

/**
 * Draws a film frame by frame (with its narration and chapters, as the tab shows it, in the organisation's brand when they have one) and encodes
 * it with its sound track as an MP4, below the web server's priority. Each frame is captured while the one before is encoded (pipeFrames).
 * Says how long capturing the frames and finishing the encoding took.
 */
async function drawVideo(user: User, w: Workshop, source: Source, look: Look, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<{ bytes: Buffer; timings: FilmTimings }> {
  const ff = ffmpegPath();
  if (!ff) throw new Error('ffmpeg is not installed on this Studio.');
  const sound = await store().getBytes(filmPartKey(user, w.id, source.key, 'sound'));
  if (!sound) throw new Error('The movie\'s sound track is missing; design the demo again.');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'studio-film-video-'));
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), RENDER_LIMIT_MS);
  const abort = () => stop.abort();
  signal?.addEventListener('abort', abort, { once: true });
  let opened: Opened | undefined;
  try {
    opened = await openFilm(w, source.kit, look);
    const page = opened.page;
    const soundFile = path.join(dir, 'sound.m4a'), out = path.join(dir, 'film.mp4');
    await writeFile(soundFile, sound);
    const frames = Math.ceil(opened.timeline.duration * FPS);
    const nice = process.platform === 'linux' && existsSync('/usr/bin/nice');
    const args = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0',
      '-i', fileArg(soundFile), '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', fileArg(out)];
    const enc = spawn(nice ? '/usr/bin/nice' : ff, nice ? ['-n', '15', ff, ...args] : args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    let err = '';
    enc.stderr.on('data', (b: Buffer) => { err = (err + b.toString('utf8')).slice(-4000); });
    // A broken pipe is reported by the write that meets it.
    enc.stdin.on('error', () => undefined);
    const done = new Promise<number | null>((resolve, reject) => { enc.on('error', reject); enc.on('close', resolve); });
    const write = (b: Buffer) => new Promise<void>((resolve, reject) => {
      if (enc.stdin.destroyed) { reject(new Error(`The movie could not be encoded: ${lastWords(err)}`)); return; }
      enc.stdin.write(b, (e) => (e ? reject(e) : resolve()));
    });
    const cdp = await page.context().newCDPSession(page);
    const started = Date.now();
    let stats;
    try {
      stats = await pipeFrames(frames, async (i) => {
        if (stop.signal.aborted) throw new Error('Drawing the movie took too long and was stopped.');
        if (i % FPS === 0) onProgress(i / frames);
        return frame(page, i / FPS, cdp);
      }, write);
    } catch (error) {
      enc.kill('SIGKILL');
      throw error;
    } finally {
      enc.stdin.end();
    }
    const drawn = Date.now();
    const code = await done;
    if (code !== 0 || !existsSync(out)) throw new Error(`The movie could not be encoded: ${lastWords(err) || `exit ${code}`}`);
    const timings: FilmTimings = { frames: Math.round((drawn - started) / 100) / 10, encode: secondsSince(drawn) };
    console.log(`[film] ${w.id} ${source.key}: MP4 made, ${frames} frames in ${timings.frames}s (${Math.round(stats.capture / frames)} ms a frame to capture, `
      + `${Math.round(stats.wait / 100) / 10}s waiting for the encoder), the encoding finished ${timings.encode}s after`);
    return { bytes: await readFile(out), timings };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    await opened?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Draws the film frame by frame and encodes it with its sound track as an MP4 for the deck (drawVideo). Kept with the film's media, so a
 * deck made again uses it without drawing it again. A film changed while it waited for another to be drawn is drawn as it is now, and so
 * is a film whose organisation's brand changed meanwhile (its media made again first, so that the poster and the MP4 agree).
 */
export async function renderFilmVideo(user: User, workshopId: string, onProgress: (fraction: number) => void, say: (note: string) => void, signal?: AbortSignal, o: { retryVoice?: boolean } = {}): Promise<Buffer> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const media = await ensureFilmMedia(user, workshopId, say, signal, o);
    const existing = media.video ? await store().getBytes(filmPartKey(user, workshopId, media.key, 'video')).catch(() => null) : null;
    if (existing) return existing;
    const bytes = await oneAtATime(say, async () => {
      const w = await getWorkshop(user, workshopId);
      const kit = w.demoKit;
      if (!kit) throw new Error('The demo has not been designed yet.');
      if (filmKey(kit) !== media.key) return null;
      const look = await lookOf(user, w);
      if (!sameBrand(media, look)) return null;
      say('Drawing the movie for the deck');
      const made = await drawVideo(user, w, mainSource(kit), look, onProgress, signal);
      await store().putBytes(filmPartKey(user, workshopId, media.key, 'video'), made.bytes, MIME.video);
      await updateWorkshop(user, workshopId, (x) => {
        const m = x.demoKit?.media;
        if (m && m.key === media.key && sameBrand(m, look)) { m.video = { bytes: made.bytes.length, at: now() }; m.timings = { ...m.timings, ...made.timings }; }
      });
      onProgress(1);
      return made.bytes;
    });
    if (bytes) return bytes;
  }
  throw new Error('The demo changed while its movie was being changed. Try again.');
}

/** One of the film's media, as kept (undefined when it has not been made for the current design). */
export async function filmPart(user: User, w: Workshop, part: FilmPart): Promise<Buffer | undefined> {
  const kit = w.demoKit;
  if (!kit?.media || kit.media.key !== filmKey(kit)) return undefined;
  if (part === 'video' && !kit.media.video) return undefined;
  return (await store().getBytes(filmPartKey(user, w.id, kit.media.key, part)).catch(() => null)) ?? undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// The film in other languages

const versionOf = (w: Workshop, locale: string) => w.demoKit?.variants?.find((v) => v.locale === locale);
const NOT_WRITTEN = 'The movie has not been written in that language yet.';

/** Makes the media of the film's version in a language (writeFilmLanguage wrote it), with a voice in that language, one film at a time. */
export async function makeVariantMedia(user: User, workshopId: string, locale: string, say: (note: string) => void, signal?: AbortSignal): Promise<FilmMedia> {
  return oneAtATime(say, async () => {
    const w = await getWorkshop(user, workshopId);
    const v = versionOf(w, locale);
    if (!w.demoKit || !v) throw new Error(NOT_WRITTEN);
    const source = variantSource(w.demoKit, v);
    const media = await makeMedia(user, w, source, say, signal);
    await updateWorkshop(user, workshopId, (x) => { const y = versionOf(x, locale); if (y && variantKey(y) === source.key) y.media = media; });
    return media;
  });
}

/**
 * Draws the film's version in a language as an MP4 (its media first, when they have not been made, or were drawn in a brand the organisation no
 * longer has), kept with it, so that it is drawn once. A version written again while it waited for another film is drawn as it is now.
 */
export async function renderVariantVideo(user: User, workshopId: string, locale: string, onProgress: (fraction: number) => void, say: (note: string) => void, signal?: AbortSignal): Promise<Buffer> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const w0 = await getWorkshop(user, workshopId);
    const v = versionOf(w0, locale);
    if (!v) throw new Error(NOT_WRITTEN);
    const kept = v.media?.sound && v.media.visual === FILM_VISUAL && v.media.key === variantKey(v) && sameBrand(v.media, await lookOf(user, w0));
    const media = kept ? v.media! : await makeVariantMedia(user, workshopId, locale, say, signal);
    const existing = media.video ? await store().getBytes(filmPartKey(user, workshopId, media.key, 'video')).catch(() => null) : null;
    if (existing) return existing;
    const bytes = await oneAtATime(say, async () => {
      const w = await getWorkshop(user, workshopId);
      const current = versionOf(w, locale);
      if (!w.demoKit || !current) throw new Error(NOT_WRITTEN);
      if (variantKey(current) !== media.key) return null;
      const look = await lookOf(user, w);
      if (!sameBrand(media, look)) return null;
      say('Drawing the movie');
      const made = await drawVideo(user, w, variantSource(w.demoKit, current), look, onProgress, signal);
      await store().putBytes(filmPartKey(user, workshopId, media.key, 'video'), made.bytes, MIME.video);
      await updateWorkshop(user, workshopId, (x) => {
        const m = versionOf(x, locale)?.media;
        if (m && m.key === media.key && sameBrand(m, look)) { m.video = { bytes: made.bytes.length, at: now() }; m.timings = { ...m.timings, ...made.timings }; }
      });
      onProgress(1);
      return made.bytes;
    });
    if (bytes) return bytes;
  }
  throw new Error('The demo changed while its movie was being changed. Try again.');
}

/** One of the media of the film's version in a language, as kept (undefined when they have not been made for it). */
export async function variantPart(user: User, w: Workshop, locale: string, part: FilmPart): Promise<Buffer | undefined> {
  const v = versionOf(w, locale);
  if (!v?.media || v.media.key !== variantKey(v)) return undefined;
  if (part === 'video' && !v.media.video) return undefined;
  return (await store().getBytes(filmPartKey(user, w.id, v.media.key, part)).catch(() => null)) ?? undefined;
}
