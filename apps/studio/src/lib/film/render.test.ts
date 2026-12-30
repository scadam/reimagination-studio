import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deckText } from '../deck/render';
import { ffprobePath, runTool } from '../production/binaries';
import { filmAvailable } from './render';
import { mcpConfig } from '../studio-mcp/config';
import { artifactFile, newKeys, ok, personToken, prepareEnvironment, serveJwks } from '../studio-mcp/testing';

/*
 * The film drawn for real: the design, the poster and sound track, every frame in headless Chromium and the MP4 encoded by ffmpeg, then
 * embedded in the deck. It takes minutes and needs Chromium, ffmpeg and Python with numpy, so it runs only when asked:
 *   STUDIO_FILM_SMOKE=1 (and STUDIO_FILM_SMOKE_OUT=<folder> to keep the three deliverables and the extracted MP4).
 */
const smoke = process.env.STUDIO_FILM_SMOKE === '1';

prepareEnvironment();
const keys = newKeys();

beforeAll(async () => {
  if (!smoke) return;
  serveJwks(keys);
  mcpConfig().rate_limits.calls_per_minute = 100_000;
  await import('@/app/api/mcp/route');
}, 240_000);
afterAll(() => vi.unstubAllGlobals());

describe.skipIf(!smoke)('the film drawn on the Studio', () => {
  it('builds a customer-only demo and retrieves the plugin, samples and PowerPoint with a real embedded movie', { timeout: 1_200_000 }, async () => {
    expect(filmAvailable()).toEqual({ ok: true });
    const t = personToken(keys, 'film-smoke');
    expect((await ok(t, 'get_studio_status')).capabilities).toContain('customer_demo');
    const started = await ok(t, 'build_customer_demo', { customer_name: 'Fabrikam' });
    let done: any;
    for (const until = Date.now() + 1_100_000; Date.now() < until;) {
      done = await ok(t, 'get_job', { job_id: started.job_id, wait_seconds: 25 });
      if (done.status !== 'running' && done.status !== 'queued') break;
    }
    expect(done.status, JSON.stringify(done.error)).toBe('succeeded');
    const r = done.result;
    expect(r.film).toMatchObject({ status: 'made', embedded_in_deck: true, seconds: expect.any(Number) });
    expect(r.film.seconds).toBeGreaterThan(30);
    const design = await ok(t, 'get_demo_design', { workshop_id: r.workshop_id });
    expect(design.film.status).toBe('ready_for_deck');
    expect(r.meeting).toEqual(design.meeting);
    expect(r.plugin.validation).toMatchObject({ passed: true, errors: [] });
    const plugin = await artifactFile(t, r.plugin.artifact_id);
    const samples = await artifactFile(t, r.demo_documents.artifact_id);
    const pkg = await JSZip.loadAsync(plugin);
    expect(pkg.file('manifest.json')).not.toBeNull();
    expect(pkg.file(/\/SKILL\.md$/).length).toBeGreaterThan(0);
    const inputs = await JSZip.loadAsync(samples);
    expect(r.meeting.inputs.length).toBeGreaterThan(0);
    for (const name of r.meeting.inputs) expect(inputs.file(name), name).not.toBeNull();

    // The deck with its film is larger than the inline limit: it comes back in parts, as Copilot Cowork receives it.
    const pptx = await artifactFile(t, r.deck.artifact_id);
    expect(await deckText(pptx)).toContain(r.meeting.prompt);
    const zip = await JSZip.loadAsync(pptx);
    const mp4s = Object.keys(zip.files).filter((n) => /^ppt\/media\/.*\.mp4$/.test(n));
    expect(mp4s).toHaveLength(1);
    const mp4 = await zip.file(mp4s[0])!.async('nodebuffer');
    const dir = process.env.STUDIO_FILM_SMOKE_OUT || await mkdtemp(path.join(os.tmpdir(), 'studio-film-smoke-'));
    const file = path.join(dir, 'film.mp4');
    await writeFile(file, mp4);
    await writeFile(path.join(dir, 'deck.pptx'), pptx);
    if (process.env.STUDIO_FILM_SMOKE_OUT) {
      await writeFile(path.join(dir, 'plugin.zip'), plugin);
      await writeFile(path.join(dir, 'samples.zip'), samples);
    }

    const probe = ffprobePath();
    if (probe) {
      const p = await runTool(probe, ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', file]);
      const info = JSON.parse(p.stdout.toString('utf8')) as { streams: { codec_type: string; codec_name: string; width?: number; height?: number }[]; format: { duration: string } };
      expect(info.streams.find((s) => s.codec_type === 'video')).toMatchObject({ codec_name: 'h264', width: 1920, height: 1080 });
      expect(info.streams.find((s) => s.codec_type === 'audio')).toMatchObject({ codec_name: 'aac' });
      expect(Math.abs(Number(info.format.duration) - r.film.seconds)).toBeLessThan(1.5);
    }
    console.log(`[film smoke] ${r.film.seconds}s, ${(mp4.length / 1e6).toFixed(1)} MB, kept in ${dir}`);
    expect((await readFile(file)).subarray(4, 8).toString('latin1')).toBe('ftyp');
  });
});
