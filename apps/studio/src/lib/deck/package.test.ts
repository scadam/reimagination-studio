import JSZip from 'jszip';
import sharp from 'sharp';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { adventureStory, adventureWorks } from './workshop.fixture';
import { deckMetaText, deckText, placeDeckImage, renderDeckBuffer, tagDeck, type ImageSlot } from './render';
import { rewriteDeckWords, rightToLeftDeck, slideWords } from './package';

vi.mock('../mcp/servers', () => ({ readDemoServer: vi.fn() }));

const { workshop, details } = adventureWorks();
const withStory = { ...workshop, deck: adventureStory(workshop) };

const read = (zip: JSZip, name: string) => zip.file(name)!.async('string');
const names = (zip: JSZip) => Object.keys(zip.files).filter((n) => !n.endsWith('/'));
const bytesOf = (zip: JSZip, name: string) => zip.file(name)!.async('nodebuffer');

/** Where a relationship's target is, from the folder of the part that has it. */
function resolve(folder: string, target: string): string {
  const out: string[] = [];
  for (const p of (target.startsWith('/') ? target.slice(1) : `${folder}${target}`).split('/')) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }
  return out.join('/');
}

/** What would make PowerPoint refuse or repair the deck: a relationship or content type that points at nothing, a part that has no type, a reference with no relationship. */
async function problems(bytes: Buffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(bytes);
  const found: string[] = [];
  const types = await read(zip, '[Content_Types].xml');
  const defaults = new Set([...types.matchAll(/<Default\b[^>]*Extension="([^"]+)"/g)].map((m) => m[1].toLowerCase()));
  const overrides = new Set([...types.matchAll(/<Override\b[^>]*PartName="([^"]+)"/g)].map((m) => m[1]));
  for (const o of overrides) if (!zip.file(o.slice(1))) found.push(`content type for a part that is not there: ${o}`);
  for (const n of names(zip)) {
    if (n === '[Content_Types].xml') continue;
    if (!overrides.has(`/${n}`) && !defaults.has(n.split('.').pop()!.toLowerCase())) found.push(`no content type for ${n}`);
  }
  for (const rels of names(zip).filter((n) => n.endsWith('.rels'))) {
    const folder = rels.replace(/_rels\/[^/]*$/, '');
    const ids = new Set<string>();
    for (const m of (await read(zip, rels)).matchAll(/<Relationship\b[^>]*\/>/g)) {
      const id = /\sId="([^"]*)"/.exec(m[0])![1];
      if (ids.has(id)) found.push(`${rels}: ${id} twice`);
      ids.add(id);
      if (/TargetMode="External"/.test(m[0])) continue;
      const path = resolve(folder, /\sTarget="([^"]*)"/.exec(m[0])![1]);
      if (!zip.file(path)) found.push(`${rels}: ${id} points at ${path}, which is not there`);
    }
    // Every reference in the part this file belongs to has a relationship.
    const part = resolve(folder.replace(/_rels\/$/, ''), rels.split('/').pop()!.replace(/\.rels$/, ''));
    if (zip.file(part) && part.endsWith('.xml')) {
      for (const m of (await read(zip, part)).matchAll(/\sr:(?:embed|id|link)="([^"]*)"/g)) if (!ids.has(m[1])) found.push(`${part}: ${m[1]} has no relationship`);
    }
  }
  for (const slide of names(zip).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
    const ids = [...(await read(zip, slide)).matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
    if (new Set(ids).size !== ids.length) found.push(`${slide}: two shapes with the same id`);
  }
  return found;
}

/** A picture with something to see in it: stripes, so a crop shows where it was cut. */
const picture = (w: number, h: number, format: 'png' | 'jpeg') => {
  const stripes = Array.from({ length: 10 }, (_, i) => `<rect x="${(i * w) / 10}" y="0" width="${w / 10}" height="${h}" fill="hsl(${i * 36} 70% 55%)"/>`).join('');
  const image = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${stripes}</svg>`));
  return format === 'png' ? image.png().toBuffer() : image.jpeg({ quality: 90 }).toBuffer();
};

let deck: Buffer;
let slots: ImageSlot[];
// pptxgenjs's own package has a few quirks PowerPoint accepts (an Override for slide masters that are not there; two shapes that
// share an id on a crowded slide). An edit must not add to them.
let baseline: string[];
beforeAll(async () => {
  const r = await renderDeckBuffer({ workshop: withStory, details, locale: 'en-GB', style: 'workshop', variant: 'internal' });
  deck = r.bytes;
  slots = r.slots;
  baseline = await problems(deck);
}, 120_000);

describe('deckText', () => {
  it('is the text of the slides in order and then of the speaker notes', async () => {
    const text = await deckText(deck);
    expect(text).toContain('Keep every click-and-collect promise');
    expect(text.indexOf('WHAT WE HEARD')).toBeGreaterThan(text.indexOf('Keep every click-and-collect promise'));
    expect(text.indexOf('TALKTRACK-COVER')).toBeGreaterThan(text.indexOf('NEXT STEPS'));
    // A line to a paragraph.
    expect(text).toContain('At-risk orders are found by hand\nEach morning the team compares stock lines');
  });

  it('reads the characters XML writes as entities', async () => {
    const r = await renderDeckBuffer({ workshop: { ...workshop, deck: undefined, context: { customer: 'Fabrikam & Sons', process: 'Terms <review> & “sign-off”' } }, details, locale: 'en-GB', style: 'workshop', variant: 'customer' });
    const zip = await JSZip.loadAsync(r.bytes);
    expect(await read(zip, 'ppt/slides/slide1.xml')).toContain('FABRIKAM &amp; SONS');
    const text = await deckText(r.bytes);
    expect(text).toContain('FABRIKAM & SONS');
    expect(text).toContain('Terms <review> & “sign-off”');
  });

  it('says plainly when the file is not a deck', async () => {
    await expect(deckText(Buffer.from('not a zip'))).rejects.toThrow('This file is not a PowerPoint deck.');
  });
});

describe('deckMetaText', () => {
  it('is what a reader sees outside the words of the slides: the document properties, and the descriptions of pictures and shapes', async () => {
    const tagged = await tagDeck(deck, 'RS-K3F9QZ');
    const meta = await deckMetaText(tagged);
    expect(meta).toContain('Keep every click-and-collect promise');
    expect(meta).toContain('Reimagination Studio');
    expect(meta).toContain('RS-K3F9QZ');
    expect(meta).toContain('Decorative placeholder for a picture');
    // The words of the slides are deckText's.
    expect(meta).not.toContain('WHAT WE HEARD');
    // Markup is not text, and a deck that is not a deck says so.
    expect(meta).not.toMatch(/<[a-z]+:[a-z]+/i);
    await expect(deckMetaText(Buffer.from('not a zip'))).rejects.toThrow('This file is not a PowerPoint deck.');
  });

  it('reads the description a picture was given, with the characters XML writes as entities, though no slide shows it', async () => {
    const hero = slots.find((s) => s.slot_id === 'hero')!;
    const placed = await placeDeckImage(deck, hero, { bytes: await picture(1600, 900, 'png'), mime: 'image/png' }, 'Ask <jo@contoso.example> & "friends"');
    expect(await deckMetaText(placed)).toContain('Ask <jo@contoso.example> & "friends"');
    expect(await deckText(placed)).not.toContain('jo@contoso.example');
  });
});

describe('rewriteDeckWords', () => {
  it('changes every word a reader can see (the slides, the notes, the pictures\' descriptions, the properties) and says on which slides', async () => {
    const hero = slots.find((s) => s.slot_id === 'hero')!;
    const placed = await placeDeckImage(deck, hero, { bytes: await picture(1600, 900, 'png'), mime: 'image/png' }, 'Ask jo@contoso.example for it');
    const r = await rewriteDeckWords(placed, (text) => text
      .replace(/Keep every click-and-collect promise/g, 'Kept')
      .replace(/jo@contoso\.example/g, '[email address]')
      .replace(/TALKTRACK-COVER/g, 'Talk & <cover>'));
    // The slides that carried what changed (the title, the picture's description; the cover's notes are the cover's), and the properties.
    const before = await slideWords(placed);
    expect(r.slides).toEqual([0, ...before.filter((s) => /Keep every click-and-collect promise|jo@contoso\.example/.test(s.text)).map((s) => s.slide)]);
    expect(r.slides).toContain(1);
    const text = await deckText(r.bytes);
    expect(text).toContain('Kept');
    expect(text).not.toContain('Keep every click-and-collect promise');
    expect(text).toContain('Talk & <cover>');
    const meta = await deckMetaText(r.bytes);
    expect(meta).toContain('Ask [email address] for it');
    expect(meta).not.toContain('Keep every click-and-collect promise');
    expect((await slideWords(r.bytes))[0]).toMatchObject({ slide: 1, title: expect.any(String), text: expect.stringContaining('Ask [email address] for it') });
    // Nothing else changes: the package is as sound as before, and a deck with nothing to change comes back as it was.
    expect(await problems(r.bytes)).toEqual(await problems(placed));
    expect(await rewriteDeckWords(deck, (t) => t)).toEqual({ bytes: deck, slides: [] });
  });
});

describe('tagDeck', () => {
  it('writes the tag into the keywords, replaces an earlier one, and leaves every other part as it was', async () => {
    const tagged = await tagDeck(deck, 'RS-K3F9QZ');
    const core = await read(await JSZip.loadAsync(tagged), 'docProps/core.xml');
    expect(core).toContain('<cp:keywords>RS-K3F9QZ</cp:keywords>');
    expect(core).toContain('<dc:title>Keep every click-and-collect promise</dc:title>');
    expect(core).toContain('<dc:creator>Reimagination Studio</dc:creator>');

    const again = await tagDeck(tagged, 'RS-AAAAAA');
    const zip = await JSZip.loadAsync(again);
    const core2 = await read(zip, 'docProps/core.xml');
    expect(core2.match(/<cp:keywords>/g)).toHaveLength(1);
    expect(core2).toContain('<cp:keywords>RS-AAAAAA</cp:keywords>');
    expect(core2).not.toContain('RS-K3F9QZ');

    // Everything else is byte for byte the same.
    const before = await JSZip.loadAsync(deck);
    expect(names(zip)).toEqual(names(before));
    for (const n of names(before).filter((e) => e !== 'docProps/core.xml')) expect(Buffer.compare(await bytesOf(zip, n), await bytesOf(before, n)), n).toBe(0);
    expect(await problems(again)).toEqual(baseline);
    // The text of the deck is not changed either.
    expect(await deckText(again)).toBe(await deckText(deck));
  });

  it('escapes the tag, and refuses an empty one', async () => {
    const zip = await JSZip.loadAsync(await tagDeck(deck, 'RS-<1> & "2"'));
    expect(await read(zip, 'docProps/core.xml')).toContain('<cp:keywords>RS-&lt;1&gt; &amp; &quot;2&quot;</cp:keywords>');
    await expect(tagDeck(deck, '   ')).rejects.toThrow('The build tag is empty.');
  });
});

describe('rightToLeftDeck', () => {
  const TEXT = /^ppt\/(?:(?:slides\/slide|notesSlides\/notesSlide|slideLayouts\/slideLayout|slideMasters\/slideMaster|notesMasters\/notesMaster)\d+\.xml|presentation\.xml)$/;
  const paragraphs = (xml: string) => [...xml.matchAll(/<a:p>(<a:pPr\b[^>]*>)?/g)].map((m) => m[1] ?? '');
  const align = (props: string) => /\salgn="([^"]*)"/.exec(props)?.[1];
  // The XML without the direction and alignment of its paragraphs: what must not change.
  const plain = (xml: string) => xml.replace(/\s(?:algn|rtl)="[^"]*"/g, '').replace(/<a:pPr\/>/g, '');
  const slidesOf = async (bytes: Buffer) => {
    const zip = await JSZip.loadAsync(bytes);
    return (await Promise.all(names(zip).filter((n) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(n)).map((n) => read(zip, n)))).join('');
  };

  it('runs every paragraph from the right with left and right swapped, and changes nothing else', async () => {
    const turned = await rightToLeftDeck(deck);
    const [before, after] = await Promise.all([JSZip.loadAsync(deck), JSZip.loadAsync(turned)]);
    expect(names(after)).toEqual(names(before));
    for (const name of names(before)) {
      if (!TEXT.test(name)) {
        expect(Buffer.compare(await bytesOf(after, name), await bytesOf(before, name)), name).toBe(0);
        continue;
      }
      const [was, now] = await Promise.all([read(before, name), read(after, name)]);
      expect(plain(now), name).toBe(plain(was));
      expect(paragraphs(now).every((p) => p.includes(' rtl="1"')), name).toBe(true);
      expect(paragraphs(now).map(align), name).toEqual(paragraphs(was).map((p) => ({ l: 'r', r: 'l' } as Record<string, string>)[align(p) ?? 'l'] ?? align(p)));
      expect([...now.matchAll(/<a:(?:defPPr|lvl[1-9]pPr)\b[^>]*>/g)].every((m) => m[0].includes(' rtl="1"')), name).toBe(true);
    }
    expect(await read(after, 'ppt/presentation.xml')).toMatch(/<p:presentation\b[^>]*\srtl="1"/);
    expect(await deckText(turned)).toBe(await deckText(deck));
    expect(await problems(turned)).toEqual(baseline);
  });

  it('makes Hebrew and Arabic decks right to left, Arabic without letter spacing, and leaves an English deck as it was drawn', async () => {
    const hebrew = await slidesOf((await renderDeckBuffer({ workshop: withStory, details, locale: 'he-IL', style: 'workshop', variant: 'internal' })).bytes);
    const arabic = await slidesOf((await renderDeckBuffer({ workshop: withStory, details, locale: 'ar-AE', style: 'workshop', variant: 'customer' })).bytes);
    for (const xml of [hebrew, arabic]) {
      expect(paragraphs(xml).length).toBeGreaterThan(50);
      expect(paragraphs(xml).every((p) => p.includes(' rtl="1"'))).toBe(true);
    }
    expect(hebrew).toMatch(/\sspc="/);
    expect(arabic).not.toMatch(/\sspc="/);
    const english = await slidesOf(deck);
    expect(english).not.toContain(' rtl="1"');
    expect(english).toMatch(/\sspc="/);
  }, 120_000);
});

describe('placeDeckImage', () => {
  const hero = () => slots.find((s) => s.slot_id === 'hero')!;
  const closing = () => slots.find((s) => s.slot_id === 'closing')!;
  const shapeNames = (xml: string) => [...xml.matchAll(/<p:cNvPr id="\d+" name="([^"]*)"/g)].map((m) => m[1]);

  it('swaps the placeholder for a picture cropped to fill it, in the same place and layer, and the deck stays valid', async () => {
    const before = await JSZip.loadAsync(deck);
    expect(baseline.every((p) => /slideMaster\d+\.xml|two shapes with the same id/.test(p))).toBe(true);
    const placed = await placeDeckImage(deck, hero(), { bytes: await picture(1600, 1000, 'jpeg'), mime: 'image/jpeg' }, 'A calm operations floor');
    expect(await problems(placed)).toEqual(baseline);
    const zip = await JSZip.loadAsync(placed);

    const slide = await read(zip, 'ppt/slides/slide1.xml');
    const oldSlide = await read(before, 'ppt/slides/slide1.xml');
    // The same shapes in the same order, with the picture where the placeholder was.
    expect(shapeNames(slide)).toEqual(shapeNames(oldSlide));
    const pic = /<p:pic>(?:(?!<\/p:pic>)[\s\S])*name="RS Image Slot - hero"[\s\S]*?<\/p:pic>/.exec(slide)![0];
    expect(pic).toContain('descr="A calm operations floor"');
    expect(pic).toContain('prst="roundRect"');
    expect(pic.match(/<a:off x="(\d+)" y="(\d+)"/)!.slice(1)).toEqual(oldSlide.match(/name="RS Image Slot - hero"[\s\S]*?<a:off x="(\d+)" y="(\d+)"/)!.slice(1));
    expect(pic.match(/<a:ext cx="(\d+)" cy="(\d+)"/)!.slice(1)).toEqual(oldSlide.match(/name="RS Image Slot - hero"[\s\S]*?<a:ext cx="(\d+)" cy="(\d+)"/)!.slice(1));

    // The picture is in the package, in the slot's shape, at up to twice its pixels, as a JPEG.
    const rels = await read(zip, 'ppt/slides/_rels/slide1.xml.rels');
    const rId = /r:embed="([^"]+)"/.exec(pic)![1];
    const target = new RegExp(`Id="${rId}"[^>]*Target="\\.\\./media/([^"]+)"`).exec(rels)![1];
    expect(target).toMatch(/\.jpeg$/);
    const meta = await sharp(await bytesOf(zip, `ppt/media/${target}`)).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.width! / meta.height!).toBeCloseTo(hero().width_px / hero().height_px, 1);
    expect(meta.width!).toBeLessThanOrEqual(2 * hero().width_px);
    expect(meta.width!).toBeGreaterThan(hero().width_px);
    expect(await read(zip, '[Content_Types].xml')).toMatch(/<Default[^>]*Extension="jpeg"/);
    // The placeholder's own picture is gone, and the rest of the deck is untouched.
    expect(rels).not.toContain('image-1-2.png');
    for (const n of names(before).filter((e) => !['ppt/slides/slide1.xml', 'ppt/slides/_rels/slide1.xml.rels', '[Content_Types].xml', 'ppt/media/image-1-2.png'].includes(e))) {
      expect(Buffer.compare(await bytesOf(zip, n), await bytesOf(before, n)), n).toBe(0);
    }
  });

  it('crops from the middle: a wide picture loses its sides and keeps its centre', async () => {
    // Ten stripes, each 200 px wide: the middle of the picture is where the fifth stripe meets the sixth.
    const wide = await picture(2000, 500, 'png');
    const placed = await placeDeckImage(deck, hero(), { bytes: wide, mime: 'image/png' });
    const zip = await JSZip.loadAsync(placed);
    const media = names(zip).find((n) => /rs-slot-hero\.png$/.test(n))!;
    const { data, info } = await sharp(await bytesOf(zip, media)).raw().toBuffer({ resolveWithObject: true });
    expect(info.width / info.height).toBeCloseTo(hero().width_px / hero().height_px, 1);
    expect(info.width).toBeLessThanOrEqual(2 * hero().width_px);
    const at = (x: number) => [...data.subarray((Math.floor(info.height / 2) * info.width + x) * info.channels, (Math.floor(info.height / 2) * info.width + x) * info.channels + 3)];
    const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 12);
    const hsl = (h: number) => { const a = 0.7 * Math.min(0.55, 0.45), f = (n: number) => { const k = (n + h / 30) % 12; return 0.55 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)); };
    expect(near(at(1), hsl(4 * 36))).toBe(true);
    expect(near(at(info.width - 2), hsl(5 * 36))).toBe(true);
  });

  it('replaces its own earlier picture when it is called again, in the other format too, with nothing left over', async () => {
    const first = await placeDeckImage(deck, hero(), { bytes: await picture(1200, 900, 'png'), mime: 'image/png' }, 'First');
    const second = await placeDeckImage(first, hero(), { bytes: await picture(1200, 900, 'png'), mime: 'image/png' }, 'Second');
    const third = await placeDeckImage(second, hero(), { bytes: await picture(1200, 900, 'jpeg'), mime: 'image/jpeg' }, 'Third');
    for (const bytes of [first, second, third]) {
      expect(await problems(bytes)).toEqual(baseline);
      const zip = await JSZip.loadAsync(bytes);
      const slide = await read(zip, 'ppt/slides/slide1.xml');
      expect(slide.match(/name="RS Image Slot - hero"/g)).toHaveLength(1);
      expect(names(zip).filter((n) => n.startsWith('ppt/media/rs-slot-hero'))).toHaveLength(1);
      expect((await read(zip, 'ppt/slides/_rels/slide1.xml.rels')).match(/rs-slot-hero/g)).toHaveLength(1);
    }
    const zip = await JSZip.loadAsync(third);
    expect(await read(zip, 'ppt/slides/slide1.xml')).toContain('descr="Third"');
    expect(names(zip).some((n) => n === 'ppt/media/rs-slot-hero.jpeg')).toBe(true);
    expect(names(zip).some((n) => n === 'ppt/media/rs-slot-hero.png')).toBe(false);
    // The deck has no more pictures than it had with the placeholder in it.
    expect(names(zip).filter((n) => n.startsWith('ppt/media/'))).toHaveLength(names(await JSZip.loadAsync(deck)).filter((n) => n.startsWith('ppt/media/')).length);
  });

  it('fills both slots, and finds a slot whose slide has moved', async () => {
    const one = await placeDeckImage(deck, hero(), { bytes: await picture(1000, 800, 'jpeg'), mime: 'image/jpeg' });
    const both = await placeDeckImage(one, closing(), { bytes: await picture(1000, 800, 'png'), mime: 'image/png' });
    expect(await problems(both)).toEqual(baseline);
    const zip = await JSZip.loadAsync(both);
    expect(await read(zip, `ppt/slides/slide${closing().slide_number}.xml`)).toMatch(/<p:pic>[^]*name="RS Image Slot - closing" descr="Abstract illustration/);
    // The slot says slide 4, but the picture is on another slide.
    const moved = await placeDeckImage(deck, { ...closing(), slide_number: 4 }, { bytes: await picture(1000, 800, 'png'), mime: 'image/png' });
    expect(await read(await JSZip.loadAsync(moved), `ppt/slides/slide${closing().slide_number}.xml`)).toContain('name="RS Image Slot - closing" descr="Abstract illustration');
  });

  it('keeps the slot’s own alt text when none is given', async () => {
    const placed = await placeDeckImage(deck, closing(), { bytes: await picture(900, 300, 'png'), mime: 'image/png' });
    expect(await read(await JSZip.loadAsync(placed), `ppt/slides/slide${closing().slide_number}.xml`)).toContain(`descr="${closing().alt_text}"`);
  });

  it('does not enlarge a small picture beyond what it has', async () => {
    const placed = await placeDeckImage(deck, hero(), { bytes: await picture(200, 300, 'png'), mime: 'image/png' });
    const zip = await JSZip.loadAsync(placed);
    const meta = await sharp(await bytesOf(zip, names(zip).find((n) => /rs-slot-hero\.png$/.test(n))!)).metadata();
    expect(meta.width!).toBeLessThanOrEqual(200);
    expect(meta.width! / meta.height!).toBeCloseTo(hero().width_px / hero().height_px, 1);
  });

  it('turns a photograph the way it is meant to be seen before it crops', async () => {
    // 1000 × 400 pixels stored on its side: it is a 400 × 1000 portrait.
    const sideways = await sharp({ create: { width: 1000, height: 400, channels: 3, background: '#2F80ED' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const placed = await placeDeckImage(deck, hero(), { bytes: sideways, mime: 'image/jpeg' });
    const zip = await JSZip.loadAsync(placed);
    const meta = await sharp(await bytesOf(zip, names(zip).find((n) => /rs-slot-hero\.jpeg$/.test(n))!)).metadata();
    // Read as a portrait, the whole width is there (400); read as stored, only 275 pixels of it would be.
    expect(meta.width!).toBeGreaterThan(350);
    expect(meta.width!).toBeLessThanOrEqual(400);
    expect(meta.width! / meta.height!).toBeCloseTo(hero().width_px / hero().height_px, 1);
  });

  it('refuses what it cannot use, with a plain message, and leaves the deck as it was', async () => {
    const png = await picture(800, 600, 'png');
    await expect(placeDeckImage(deck, hero(), { bytes: Buffer.from('this is not a picture'), mime: 'image/png' })).rejects.toThrow('The image could not be read. Use a PNG or JPEG.');
    await expect(placeDeckImage(deck, hero(), { bytes: Buffer.alloc(0), mime: 'image/png' })).rejects.toThrow('The image is empty.');
    // A picture cut short.
    await expect(placeDeckImage(deck, hero(), { bytes: png.subarray(0, Math.floor(png.length / 2)), mime: 'image/png' })).rejects.toThrow('The image could not be read. Use a PNG or JPEG.');
    const jpeg = await picture(800, 600, 'jpeg');
    await expect(placeDeckImage(deck, hero(), { bytes: jpeg.subarray(0, Math.floor(jpeg.length / 2)), mime: 'image/jpeg' })).rejects.toThrow('The image could not be read. Use a PNG or JPEG.');
    // Other kinds of picture are not accepted, even if they say they are PNG.
    const webp = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#fff' } }).webp().toBuffer();
    await expect(placeDeckImage(deck, hero(), { bytes: webp, mime: 'image/png' })).rejects.toThrow('Use a PNG or JPEG.');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
    await expect(placeDeckImage(deck, hero(), { bytes: svg, mime: 'image/png' })).rejects.toThrow('Use a PNG or JPEG.');
    // A slot the deck does not have.
    await expect(placeDeckImage(deck, { ...hero(), shape_name: 'RS Image Slot - nowhere' }, { bytes: png, mime: 'image/png' })).rejects.toThrow('The deck has no place for this picture');
    await expect(placeDeckImage(Buffer.from('not a zip'), hero(), { bytes: png, mime: 'image/png' })).rejects.toThrow('This file is not a PowerPoint deck.');
  });

  it('refuses a picture of more than 40 megapixels', async () => {
    const big = await sharp({ create: { width: 7000, height: 6000, channels: 3, background: '#7B5CF5' } }).png({ compressionLevel: 1 }).toBuffer();
    await expect(placeDeckImage(deck, hero(), { bytes: big, mime: 'image/png' })).rejects.toThrow('The image is too large: it must be no more than 40 megapixels.');
    // Just under the limit is accepted.
    const ok = await sharp({ create: { width: 6000, height: 6600, channels: 3, background: '#7B5CF5' } }).png({ compressionLevel: 1 }).toBuffer();
    expect(ok.length).toBeGreaterThan(0);
    const placed = await placeDeckImage(deck, hero(), { bytes: ok, mime: 'image/png' });
    expect(await problems(placed)).toEqual(baseline);
  }, 60_000);
});
