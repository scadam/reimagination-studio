import JSZip from 'jszip';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { tFor } from '@/lib/i18n/catalogs';
import { ffmpegPath, runTool } from '@/lib/production/binaries';
import { withoutNotes } from './package';
import type { DemoKit } from '@/lib/model';
import { deckText, placeDeckImage, renderDeckBuffer, tagDeck, type MediaClip, type RenderInput } from './render';
import { loadSharp } from './sharp';
import { adventureStory, adventureWorks } from './workshop.fixture';

// The demo servers' store is not needed here: the fixture hands the deck what the server would read.
vi.mock('../mcp/servers', () => ({ readDemoServer: vi.fn() }));

const { workshop, details } = adventureWorks();
/** A demo design as the Studio saves it: the film's narration, with when each line starts once the film's media are made. */
const kit: DemoKit = {
  version: 3, title: 'Keep every click-and-collect promise', premise: 'A store lead prepares the week.', persona: 'Store operations lead',
  steps: [{ title: 'Run the main task', prompt: 'Using Orders.xlsx, prepare the week\'s promise check. PROMPT-IN-FULL', documents: ['Orders.xlsx'], shows: 'The check', value: 'Ready in minutes' }],
  documents: [{ file: 'Orders.xlsx', kind: 'xlsx', title: 'Orders', purpose: 'The orders', sheets: [{ name: 'Orders', columns: ['Order'], rows: [['A-1']] }] }],
  film: { accent: 'violet' }, locale: 'en-GB', basis: 'x', createdAt: '2026-01-01T00:00:00.000Z',
  narration: [{ beat: 'today', text: 'NARRATION-TODAY' }, { beat: 'result', text: 'NARRATION-RESULT' }],
  media: { key: 'v3-en-GB', seconds: 74.2, beats: { today: 0.4, result: 61.5 }, sound: true, poster: true, at: '2026-01-01T00:00:00.000Z' },
};
const withStory = { ...workshop, deck: adventureStory(workshop), demoKit: kit };
const render = (o: Partial<RenderInput> = {}) => renderDeckBuffer({ workshop: withStory, details, locale: 'en-GB', style: 'executive', variant: 'internal', ...o });

const EMU = 914400;
const SLIDE = { cx: Math.round(13.333 * EMU), cy: Math.round(7.5 * EMU) };
const VIDEO_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/video';
const MEDIA_REL = 'http://schemas.microsoft.com/office/2007/relationships/media';
const IMAGE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const t = tFor('en-GB');

/** Bytes that start as an MP4 does (an ftyp box), different for each clip: pptxgenjs never decodes them. */
function fakeMp4(tag: string): Buffer {
  const ftyp = Buffer.alloc(24);
  ftyp.writeUInt32BE(24, 0); ftyp.write('ftypisom', 4); ftyp.writeUInt32BE(0x200, 12); ftyp.write('isommp41', 16);
  const payload = Buffer.from(`not really a video: ${tag}`), mdat = Buffer.alloc(8);
  mdat.writeUInt32BE(8 + payload.length, 0); mdat.write('mdat', 4);
  return Buffer.concat([ftyp, mdat, payload]);
}
const poster = async (color: string) => (await loadSharp())({ create: { width: 160, height: 90, channels: 3, background: color } }).png().toBuffer();

const files = (zip: JSZip) => Object.keys(zip.files).filter((n) => !zip.files[n].dir);
const read = (zip: JSZip, name: string) => zip.file(name)!.async('string');
const bytesOf = (zip: JSZip, name: string) => zip.file(name)!.async('nodebuffer');
const mp4s = (zip: JSZip) => files(zip).filter((n) => /^ppt\/media\/[^/]+\.mp4$/.test(n)).sort();
const slideParts = (zip: JSZip) => files(zip).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)![1]) - Number(/(\d+)\.xml$/.exec(b)![1]));
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const resolve = (target: string) => `ppt/${target.replace(/^\.\.\//, '')}`;
/** A slide's relationships by id. */
async function relsOf(zip: JSZip, part: string): Promise<Map<string, { type: string; target: string }>> {
  const xml = await read(zip, part.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels');
  return new Map([...xml.matchAll(/<Relationship\b[^>]*\/>/g)].map((m) => [attr(m[0], 'Id')!, { type: attr(m[0], 'Type')!, target: attr(m[0], 'Target')! }]));
}

type Video = { part: string; xml: string; x: number; y: number; cx: number; cy: number; video: string; media: string; cover: string };
/** The video of this name: its slide, where it is, and the parts it plays and shows. */
async function videoNamed(zip: JSZip, name: string): Promise<Video | undefined> {
  for (const part of slideParts(zip)) {
    const xml = await read(zip, part);
    const pic = [...xml.matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)].map((m) => m[0]).find((p) => p.includes(`name="${name}"`));
    if (!pic) continue;
    const rels = await relsOf(zip, part);
    const link = /<a:videoFile r:link="([^"]+)"/.exec(pic)![1], embed = /<p14:media[^>]*r:embed="([^"]+)"/.exec(pic)![1], blip = /<a:blip r:embed="([^"]+)"/.exec(pic)![1];
    expect(rels.get(link)?.type).toBe(VIDEO_REL);
    expect(rels.get(embed)?.type).toBe(MEDIA_REL);
    expect(rels.get(blip)?.type).toBe(IMAGE_REL);
    const off = /<a:off x="(\d+)" y="(\d+)"\/>/.exec(pic)!, ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(pic)!;
    return {
      part, xml, x: Number(off[1]), y: Number(off[2]), cx: Number(ext[1]), cy: Number(ext[2]),
      video: resolve(rels.get(link)!.target), media: resolve(rels.get(embed)!.target), cover: resolve(rels.get(blip)!.target),
    };
  }
  return undefined;
}
const hiddenSlides = async (zip: JSZip) => (await Promise.all(slideParts(zip).map(async (n) => (await read(zip, n)).includes(' show="0"')))).filter(Boolean).length;

/** What would make PowerPoint repair a deck around its videos: a part without a content type, a relationship to nothing, a reference without a relationship, two shapes with one id. */
async function problems(zip: JSZip, parts: string[]): Promise<string[]> {
  const found: string[] = [];
  const types = await read(zip, '[Content_Types].xml');
  const defaults = new Set([...types.matchAll(/<Default\b[^>]*Extension="([^"]+)"/g)].map((m) => m[1].toLowerCase()));
  const overrides = new Set([...types.matchAll(/<Override\b[^>]*PartName="([^"]+)"/g)].map((m) => m[1]));
  for (const n of files(zip)) if (n !== '[Content_Types].xml' && !overrides.has(`/${n}`) && !defaults.has(n.split('.').pop()!.toLowerCase())) found.push(`no content type for ${n}`);
  for (const part of parts) {
    const xml = await read(zip, part), rels = await relsOf(zip, part);
    const exists = (target: string) => !!zip.file(resolve(target)) || !!zip.file(`ppt/slides/${target}`);
    for (const [id, r] of rels) if (!/^https?:/.test(r.target) && !exists(r.target)) found.push(`${part}: ${id} points at nothing`);
    // PowerPoint itself writes the empty r:id of a media click action.
    for (const m of xml.matchAll(/\sr:(?:embed|id|link)="([^"]+)"/g)) if (!rels.has(m[1])) found.push(`${part}: ${m[1]} has no relationship`);
    const ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
    if (new Set(ids).size !== ids.length) found.push(`${part}: two shapes with one id (${ids.join(', ')})`);
  }
  return found;
}

describe('the concept movie in the deck', () => {
  let film: MediaClip, withFilm: Awaited<ReturnType<typeof render>>, without: Awaited<ReturnType<typeof render>>;
  beforeAll(async () => {
    film = { data: fakeMp4('film'), poster: await poster('#5B54EE'), mime: 'video/mp4' };
    [withFilm, without] = await Promise.all([render({ media: { film } }), render()]);
  }, 120_000);

  it('puts the movie on the video slide, full-bleed, in place of the placeholder', async () => {
    const zip = await JSZip.loadAsync(withFilm.bytes);
    expect(mp4s(zip)).toHaveLength(1);
    const v = (await videoNamed(zip, 'Demo movie'))!;
    expect(v).toBeTruthy();
    expect(v.video).toBe(v.media);
    expect(await bytesOf(zip, v.video)).toEqual(film.data);
    expect(await bytesOf(zip, v.cover)).toEqual(film.poster);
    expect([v.x, v.y]).toEqual([0, 0]);
    expect(Math.abs(v.cx - SLIDE.cx)).toBeLessThan(1000);
    expect(Math.abs(v.cy - SLIDE.cy)).toBeLessThan(1000);
    // The dark artwork stays behind it; the placeholder's shapes are gone from every slide.
    expect(v.xml).toContain('<p:bg><p:bgPr><a:blipFill');
    for (const part of slideParts(zip)) expect(await read(zip, part)).not.toContain('Demo movie placeholder');
    expect(withFilm.slideCount).toBe(without.slideCount);
    // Nothing is hidden: there is no hand-off slide for a recording any more.
    expect(await hiddenSlides(zip)).toBe(0);
  });

  it('says in the notes that the movie is on its slide, with its narration timed, and keeps the demo\'s prompts in full', async () => {
    const text = await deckText(withFilm.bytes);
    expect(text).toContain(t('deck.filmOnSlide'));
    expect(text).toContain(t('deck.filmPoint'));
    expect(text).not.toContain(t('deck.filmMissing'));
    expect(text).toContain(t('deck.filmNarration'));
    expect(text).toContain('0:00  NARRATION-TODAY');
    expect(text).toContain('1:01  NARRATION-RESULT');
    expect(text).toContain('PROMPT-IN-FULL');
    expect(text).not.toMatch(/sizzle|MANUAL STEP|INSERT DEMO VIDEO/i);
  });

  it('is a sound package: an MP4 content type, relationships that lead somewhere, one id to a shape', async () => {
    const zip = await JSZip.loadAsync(withFilm.bytes);
    expect(await read(zip, '[Content_Types].xml')).toMatch(/<Default Extension="mp4" ContentType="video\/mp4"\/>/);
    expect(await problems(zip, [(await videoNamed(zip, 'Demo movie'))!.part])).toEqual([]);
  });

  it('has the movie\'s placeholder and says how to get the movie when there is none, with no MP4 and no hidden slide', async () => {
    const zip = await JSZip.loadAsync(without.bytes);
    expect(mp4s(zip)).toEqual([]);
    expect(await hiddenSlides(zip)).toBe(0);
    expect(await videoNamed(zip, 'Demo movie')).toBeUndefined();
    const text = await deckText(without.bytes);
    expect(text).toContain(t('deck.filmMissing'));
    expect(text).toContain(t('deck.videoHint'));
    const xml = (await Promise.all(slideParts(zip).map((n) => read(zip, n)))).join('');
    expect(xml).toContain('Demo movie placeholder: play');
  });

  it('shows the movie in the workshop deck too', async () => {
    const r = await render({ style: 'workshop', media: { film } });
    const zip = await JSZip.loadAsync(r.bytes);
    expect(mp4s(zip)).toHaveLength(1);
    expect(await bytesOf(zip, mp4s(zip)[0])).toEqual(film.data);
    expect(await videoNamed(zip, 'Demo movie')).toBeTruthy();
    expect(await hiddenSlides(zip)).toBe(0);
  });

  it('leaves the movie out of a deck for the customer and out of the pre-read', async () => {
    for (const style of ['executive', 'workshop', 'customer_pre_read'] as const) {
      const r = await render({ style, variant: 'customer', media: { film } });
      const zip = await JSZip.loadAsync(r.bytes);
      expect(mp4s(zip), style).toEqual([]);
      expect(files(zip).filter((n) => n.startsWith('ppt/notesSlides/')), style).toEqual([]);
    }
    const pre = await JSZip.loadAsync((await render({ style: 'customer_pre_read', media: { film } })).bytes);
    expect(mp4s(pre)).toEqual([]);
  });

  it('refuses a promised movie when the movie is different or not reachable from a slide', async () => {
    await expect(tagDeck(withFilm.bytes, 'RS-TEST-0001', fakeMp4('another movie'))).rejects.toThrow('does not embed');
    const broken = await JSZip.loadAsync(withFilm.bytes);
    const video = (await videoNamed(broken, 'Demo movie'))!;
    broken.file(video.part, video.xml.replace('<p14:media ', '<p14:mediaMissing '));
    await expect(tagDeck(await broken.generateAsync({ type: 'nodebuffer' }), 'RS-TEST-0001', film.data)).rejects.toThrow('does not embed');
  });

  it('keeps the movie when the deck is tagged, given a picture or stripped of its notes', async () => {
    const hero = withFilm.slots.find((s) => s.slot_id === 'hero')!;
    const picture = await (await loadSharp())({ create: { width: 640, height: 480, channels: 3, background: '#D24BC4' } }).png().toBuffer();
    const tagged = await tagDeck(withFilm.bytes, 'RS-TEST-0001', film.data);
    const pictured = await placeDeckImage(tagged, hero, { bytes: picture, mime: 'image/png' });
    const stripped = await withoutNotes(pictured);
    for (const [step, bytes] of [['tagDeck', tagged], ['placeDeckImage', pictured], ['withoutNotes', stripped]] as const) {
      const zip = await JSZip.loadAsync(bytes);
      expect(mp4s(zip), step).toHaveLength(1);
      const v = (await videoNamed(zip, 'Demo movie'))!;
      expect(await bytesOf(zip, v.video), step).toEqual(film.data);
      expect(await bytesOf(zip, v.cover), step).toEqual(film.poster);
      expect(await problems(zip, [v.part]), step).toEqual([]);
    }
    const zip = await JSZip.loadAsync(stripped);
    expect(files(zip).filter((n) => n.startsWith('ppt/notesSlides/'))).toEqual([]);
    expect(await read(zip, 'docProps/core.xml')).toContain('RS-TEST-0001');
  });

  it('takes the movie as plain bytes, as the browser hands it over', async () => {
    const bytes = { data: new Uint8Array(film.data), poster: new Uint8Array(film.poster), mime: 'video/mp4' as const };
    const zip = await JSZip.loadAsync((await render({ media: { film: bytes } })).bytes);
    expect(await bytesOf(zip, mp4s(zip)[0])).toEqual(film.data);
  });

  it.skipIf(!ffmpegPath())('embeds a real MP4 made by ffmpeg, byte for byte', async () => {
    const made = await runTool(ffmpegPath()!, [
      '-hide_banner', '-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x5B54EE:s=160x90:r=10', '-t', '1',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1',
    ]);
    expect(made.code).toBe(0);
    expect(made.stdout.subarray(4, 8).toString('latin1')).toBe('ftyp');
    const clip = { data: made.stdout, poster: await poster('#5B54EE') };
    const zip = await JSZip.loadAsync((await render({ media: { film: clip } })).bytes);
    expect(mp4s(zip)).toHaveLength(1);
    expect(await bytesOf(zip, mp4s(zip)[0])).toEqual(made.stdout);
  });
});
