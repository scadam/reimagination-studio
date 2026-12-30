import JSZip from 'jszip';
import { loadSharp } from './sharp';
import { type ImageSlot, slotRadius } from './slots';

// Editing a finished deck as a package: reading its text, tagging it, taking its notes out and putting a picture where a
// placeholder is. Everything not touched is kept as it was.

const EMU = 914400;
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const IMAGE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const MAX_PIXELS = 40_000_000;

const escapeXml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function unescapeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, e: string) => {
    if (e[0] !== '#') return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()] ?? whole;
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

async function open(bytes: Buffer): Promise<JSZip> {
  try {
    return await JSZip.loadAsync(bytes);
  } catch {
    throw new Error('This file is not a PowerPoint deck.');
  }
}
const save = (zip: JSZip) => zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
const read = (zip: JSZip, name: string) => zip.file(name)?.async('string');

/** The parts matching a pattern with a number in it, in the order of the numbers. */
function numbered(zip: JSZip, pattern: RegExp): string[] {
  return Object.keys(zip.files)
    .flatMap((name) => { const m = pattern.exec(name); return m ? [{ name, n: Number(m[1]) }] : []; })
    .sort((a, b) => a.n - b.n).map((e) => e.name);
}

/** The words on a part: the runs of each paragraph together, a line to a paragraph. Fields (slide numbers) are not words. */
function wordsOf(xml: string): string {
  return xml.replace(/<a:fld\b[\s\S]*?<\/a:fld>/g, '').split(/<\/a:p>/)
    .map((para) => [...para.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br\b[^>]*\/>/g)].map((m) => (m[1] === undefined ? '\n' : unescapeXml(m[1]))).join(''))
    .filter((line) => line.trim()).join('\n');
}

/** All the text of a deck: its slides in order, then its speaker notes. For scanning a deck before it is shared. */
export async function deckText(bytes: Buffer): Promise<string> {
  const zip = await open(bytes);
  const parts = [...numbered(zip, /^ppt\/slides\/slide(\d+)\.xml$/), ...numbered(zip, /^ppt\/notesSlides\/notesSlide(\d+)\.xml$/)];
  const texts = await Promise.all(parts.map(async (name) => wordsOf((await read(zip, name)) ?? '')));
  return texts.filter(Boolean).join('\n\n');
}

/**
 * What a reader of a deck can see outside its slides' words: the document properties (title, author, keywords) and the alternative text
 * and titles of the shapes and pictures on its slides. For scanning a deck before it is shared, beside `deckText`.
 */
export async function deckMetaText(bytes: Buffer): Promise<string> {
  const zip = await open(bytes);
  const parts: string[] = [];
  for (const name of ['docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml']) {
    const xml = await read(zip, name);
    if (xml) parts.push(unescapeXml(xml.replace(/<[^>]+>/g, '\n')).split('\n').map((l) => l.trim()).filter(Boolean).join('\n'));
  }
  for (const name of numbered(zip, /^ppt\/slides\/slide(\d+)\.xml$/)) {
    const xml = (await read(zip, name)) ?? '';
    for (const m of xml.matchAll(/<p:cNvPr\b[^>]*>/g)) {
      for (const key of ['descr', 'title']) {
        const value = attr(m[0], key);
        if (value?.trim()) parts.push(unescapeXml(value));
      }
    }
  }
  return parts.join('\n');
}

/** Each slide's number, its first line (the eyebrow or heading a reader finds it by) and the words a reader can see on it (its text, and its shapes' and pictures' alternative text and titles), for saying where something is. */
export async function slideWords(bytes: Buffer): Promise<{ slide: number; title: string; text: string }[]> {
  const zip = await open(bytes);
  return Promise.all(numbered(zip, /^ppt\/slides\/slide(\d+)\.xml$/).map(async (name, i) => {
    const xml = (await read(zip, name)) ?? '';
    const words = wordsOf(xml);
    const alt = [...xml.matchAll(/<p:cNvPr\b[^>]*>/g)].flatMap((m) => ['descr', 'title'].map((key) => attr(m[0], key)).filter((v): v is string => Boolean(v?.trim())).map(unescapeXml));
    return { slide: i + 1, title: (words.split('\n')[0] ?? '').trim().slice(0, 80), text: [words, ...alt].join('\n') };
  }));
}

/**
 * The deck with `change` applied to every word a reader can see: each run of text on its slides and in its notes, the shapes' and
 * pictures' alternative text and titles, and the document properties. Everything else is kept as it was, and an unchanged deck is
 * returned as it came. `slides` are the numbers of the slides whose words changed (0 for the document properties).
 */
export async function rewriteDeckWords(bytes: Buffer, change: (text: string) => string): Promise<{ bytes: Buffer; slides: number[] }> {
  const zip = await open(bytes);
  const touched = new Set<number>();
  const edit = (escaped: string) => { const text = unescapeXml(escaped); const next = change(text); return next === text ? undefined : escapeXml(next); };
  const runs = (xml: string) => xml.replace(/(<a:t(?:\s[^>]*)?>)([\s\S]*?)(<\/a:t>)/g, (whole, start: string, inner: string, end: string) => {
    const next = edit(inner);
    return next === undefined ? whole : `${start}${next}${end}`;
  });
  const names = (xml: string) => xml.replace(/<p:cNvPr\b[^>]*>/g, (tag) => tag.replace(/\s(descr|title)="([^"]*)"/g, (whole, key: string, value: string) => {
    const next = edit(value);
    return next === undefined ? whole : ` ${key}="${next}"`;
  }));
  const slides = numbered(zip, /^ppt\/slides\/slide(\d+)\.xml$/);
  for (const [i, name] of slides.entries()) {
    const xml = (await read(zip, name)) ?? '';
    const next = names(runs(xml));
    if (next !== xml) { zip.file(name, next); touched.add(i + 1); }
  }
  // A notes part belongs to the slide whose relationships name it.
  const owner = new Map<string, number>();
  for (const [i, name] of slides.entries()) {
    const rels = (await read(zip, name.replace(/^ppt\/slides\//, 'ppt/slides/_rels/').replace(/\.xml$/, '.xml.rels'))) ?? '';
    for (const m of rels.matchAll(/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/g)) owner.set(`ppt/notesSlides/${m[1]}`, i + 1);
  }
  for (const name of numbered(zip, /^ppt\/notesSlides\/notesSlide(\d+)\.xml$/)) {
    const xml = (await read(zip, name)) ?? '';
    const next = runs(xml);
    if (next !== xml) { zip.file(name, next); touched.add(owner.get(name) ?? 0); }
  }
  for (const name of ['docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml']) {
    const xml = await read(zip, name);
    if (!xml) continue;
    const next = xml.replace(/>([^<]+)</g, (whole, inner: string) => { const changed = edit(inner); return changed === undefined ? whole : `>${changed}<`; });
    if (next !== xml) { zip.file(name, next); touched.add(0); }
  }
  return touched.size ? { bytes: await save(zip), slides: [...touched].sort((a, b) => a - b) } : { bytes, slides: [] };
}

/** A rendered MP4 alone is not an embedded film. Follow the slide's media reference to the actual movie bytes. */
async function containsFilm(zip: JSZip, film: Uint8Array): Promise<boolean> {
  for (const rels of numbered(zip, /^ppt\/slides\/_rels\/slide(\d+)\.xml\.rels$/)) {
    const xml = await read(zip, rels);
    if (!xml?.includes('.mp4')) continue;
    for (const [rel] of xml.matchAll(/<Relationship\b[^>]*\/>/g)) {
      const target = attr(rel, 'Target'), id = attr(rel, 'Id');
      if (!id || !target?.match(/^\.\.\/media\/[^/]+\.mp4$/) || attr(rel, 'TargetMode') === 'External' || !attr(rel, 'Type')?.endsWith('/media')) continue;
      const slide = await read(zip, rels.replace('_rels/', '').replace(/\.rels$/, ''));
      if (!slide || ![...slide.matchAll(/<p14:media\b[^>]*>/g)].some(([media]) => attr(media, 'r:embed') === id)) continue;
      const movie = await zip.file(`ppt/${target.slice(3)}`)?.async('nodebuffer');
      if (movie?.length && movie.equals(film)) return true;
    }
  }
  return false;
}

/** Writes a build tag into the document properties, verifying any promised movie while the package is open. */
export async function tagDeck(bytes: Buffer, tag: string, expectedFilm?: Uint8Array): Promise<Buffer> {
  const text = tag.replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('The build tag is empty.');
  const zip = await open(bytes);
  if (expectedFilm && !await containsFilm(zip, expectedFilm)) throw new Error('The PowerPoint deck does not embed the rendered movie.');
  const xml = await read(zip, 'docProps/core.xml');
  const root = xml && /<(?:(\w+):)?coreProperties\b/.exec(xml);
  if (!xml || !root) throw new Error('This deck has no document properties.');
  const prefix = /xmlns:(\w+)="http:\/\/schemas\.openxmlformats\.org\/package\/2006\/metadata\/core-properties"/.exec(xml)?.[1] ?? root[1] ?? 'cp';
  const name = prefix ? `${prefix}:keywords` : 'keywords';
  const element = `<${name}>${escapeXml(text)}</${name}>`;
  const earlier = new RegExp(`<${name}(?:\\s[^>]*)?(?:/>|>[\\s\\S]*?</${name}>)`, 'g');
  let placed = false;
  let next = xml.replace(earlier, () => { if (placed) return ''; placed = true; return element; });
  if (!placed) next = next.replace(/<\/((?:\w+:)?coreProperties)>/, (_, close: string) => `${element}</${close}>`);
  zip.file('docProps/core.xml', next);
  return save(zip);
}

/** The parts of a deck that hold paragraphs: slides, notes, layouts and masters, and the presentation's default text style. */
const TEXT_PARTS = /^ppt\/(?:(?:slides\/slide|notesSlides\/notesSlide|slideLayouts\/slideLayout|slideMasters\/slideMaster|notesMasters\/notesMaster)\d+\.xml|presentation\.xml)$/;

/** Paragraph properties (of a paragraph, or a list level's defaults) right to left: rtl="1", and left and right swapped (left is the default). */
function rightToLeftProps(tag: string): string {
  const m = /^<(a:(?:pPr|defPPr|lvl[1-9]pPr))\b([^>]*?)(\/?)>$/.exec(tag);
  if (!m) return tag;
  const align = attr(tag, 'algn');
  const next = align === undefined || align === 'l' ? 'r' : align === 'r' ? 'l' : align;
  return `<${m[1]}${m[2].replace(/\s(?:algn|rtl)="[^"]*"/g, '')} algn="${next}" rtl="1"${m[3]}>`;
}

/**
 * A deck in a language written right to left (Hebrew, Arabic): every paragraph runs from the right, with left and right alignment swapped,
 * on the slides and in the notes, layouts and masters, and PowerPoint opens it right to left. Shapes, tables and pictures stay where they
 * are. In Arabic the letter spacing of the eyebrows is taken out: it would pull the joined letters apart.
 */
export async function rightToLeftDeck(bytes: Buffer, o: { arabic?: boolean } = {}): Promise<Buffer> {
  const zip = await open(bytes);
  for (const name of Object.keys(zip.files).filter((n) => TEXT_PARTS.test(n))) {
    const xml = (await read(zip, name)) ?? '';
    let next = xml.replace(/<a:(?:pPr|defPPr|lvl[1-9]pPr)\b[^>]*>/g, rightToLeftProps).replace(/<a:p>(?!\s*<a:pPr\b)/g, '<a:p><a:pPr algn="r" rtl="1"/>');
    if (o.arabic) next = next.replace(/(<a:(?:rPr|defRPr|endParaRPr)\b[^>]*?)\sspc="-?\d+"/g, '$1');
    if (name === 'ppt/presentation.xml') next = next.replace(/<p:presentation\b[^>]*>/, (tag) => `${tag.slice(0, -1).replace(/\srtl="[^"]*"/, '')} rtl="1">`);
    if (next !== xml) zip.file(name, next);
  }
  return save(zip);
}

/** A deck without its speaker notes: no notes parts, and nothing in the package that points at one. */
export async function withoutNotes(bytes: Buffer): Promise<Buffer> {
  const zip = await open(bytes);
  for (const name of Object.keys(zip.files)) {
    if (name.startsWith('ppt/notesSlides/')) zip.remove(name);
    else if (/^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/.test(name)) {
      const rels = (await read(zip, name)) ?? '';
      zip.file(name, rels.replace(/<Relationship\b[^>]*\/notesSlide"[^>]*\/>/g, ''));
    }
  }
  const types = await read(zip, '[Content_Types].xml');
  if (types) zip.file('[Content_Types].xml', types.replace(/<Override\b[^>]*PartName="\/ppt\/notesSlides\/[^"]*"[^>]*\/>/g, ''));
  const app = await read(zip, 'docProps/app.xml');
  if (app) zip.file('docProps/app.xml', app.replace(/<Notes>\d+<\/Notes>/, '<Notes>0</Notes>'));
  return save(zip);
}

// ---------------------------------------------------------------------------------------------------------------
// Pictures

/** The path a relationship target points at, from the folder of the part that has the relationship. */
function resolve(folder: string, target: string): string {
  const parts = (target.startsWith('/') ? target.slice(1) : `${folder}${target}`).split('/');
  const out: string[] = [];
  for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }
  return out.join('/');
}

/** The slide parts in the order of the presentation, as PowerPoint shows them. */
async function slideParts(zip: JSZip): Promise<string[]> {
  const fallback = numbered(zip, /^ppt\/slides\/slide(\d+)\.xml$/);
  const presentation = await read(zip, 'ppt/presentation.xml'), rels = await read(zip, 'ppt/_rels/presentation.xml.rels');
  if (!presentation || !rels) return fallback;
  const targets = new Map([...rels.matchAll(/<Relationship\b[^>]*\/>/g)].flatMap((m) => {
    const id = attr(m[0], 'Id'), target = attr(m[0], 'Target');
    return id && target ? [[id, resolve('ppt/', target)] as const] : [];
  }));
  const ordered = [...presentation.matchAll(/<p:sldId\b[^>]*\/>/g)].flatMap((m) => { const t = targets.get(attr(m[0], 'r:id') ?? ''); return t ? [t] : []; });
  return ordered.length ? ordered : fallback;
}

type Found = { start: number; end: number; xml: string; id: string; embed?: string; x: number; y: number; cx: number; cy: number };
/** The shape or picture with this name on a slide, where it is in the slide's XML, and where it sits on the slide. */
function findShape(slide: string, name: string): Found | undefined {
  const named = new RegExp(`<p:cNvPr\\b[^>]*\\sname="${escapeRe(escapeXml(name))}"`);
  for (const m of slide.matchAll(/<p:(sp|pic)\b[^>]*>[\s\S]*?<\/p:\1>/g)) {
    if (!named.test(m[0])) continue;
    const id = attr(/<p:cNvPr\b[^>]*>/.exec(m[0])?.[0] ?? '', 'id') ?? '2';
    const off = /<a:off\b[^>]*\/>/.exec(m[0])?.[0], ext = /<a:ext\b[^>]*\/>/.exec(m[0])?.[0];
    if (!off || !ext) continue;
    return {
      start: m.index, end: m.index + m[0].length, xml: m[0], id, embed: /r:embed="([^"]*)"/.exec(m[0])?.[1],
      x: Number(attr(off, 'x')), y: Number(attr(off, 'y')), cx: Number(attr(ext, 'cx')), cy: Number(attr(ext, 'cy')),
    };
  }
  return undefined;
}

/** The picture cropped to fill the slot, at up to twice the slot's pixels, and kept in its own format. */
async function fitted(image: { bytes: Buffer }, slot: ImageSlot): Promise<{ data: Buffer; ext: 'png' | 'jpeg' }> {
  if (!image?.bytes?.length) throw new Error('The image is empty.');
  const sharp = await loadSharp();
  let meta;
  try {
    meta = await sharp(image.bytes, { limitInputPixels: false }).metadata();
  } catch {
    throw new Error('The image could not be read. Use a PNG or JPEG.');
  }
  const format = meta.format === 'png' ? 'png' : meta.format === 'jpeg' ? 'jpeg' : undefined;
  if (!format || !meta.width || !meta.height) throw new Error('The image could not be read. Use a PNG or JPEG.');
  if (meta.width * meta.height > MAX_PIXELS) throw new Error('The image is too large: it must be no more than 40 megapixels.');
  // A turned photograph is read as it is meant to be seen.
  const turned = (meta.orientation ?? 1) >= 5;
  const [w, h] = turned ? [meta.height, meta.width] : [meta.width, meta.height];
  const aspect = slot.width_px / slot.height_px;
  const cropW = w / h > aspect ? h * aspect : w;
  const scale = Math.min(1, (2 * slot.width_px) / cropW);
  const outW = Math.max(1, Math.round(cropW * scale)), outH = Math.max(1, Math.round(outW / aspect));
  try {
    const pipeline = sharp(image.bytes, { limitInputPixels: MAX_PIXELS, failOn: 'error' }).rotate().resize(outW, outH, { fit: 'cover', position: 'centre' });
    const data = await (format === 'png' ? pipeline.png({ compressionLevel: 9 }) : pipeline.jpeg({ quality: 90, mozjpeg: true })).toBuffer();
    return { data, ext: format };
  } catch {
    throw new Error('The image could not be read. Use a PNG or JPEG.');
  }
}

/**
 * Puts a picture where a placeholder is, cropped to fill it: the placeholder (or the picture put there before) is replaced
 * by a picture of the same size, place and layer, with its rounded corners. The rest of the deck is as it was.
 */
export async function placeDeckImage(bytes: Buffer, slot: ImageSlot, image: { bytes: Buffer; mime: 'image/png' | 'image/jpeg' }, altText?: string): Promise<Buffer> {
  const picture = await fitted(image, slot);
  const zip = await open(bytes);
  const slides = await slideParts(zip);
  // The slide the slot was made on, and if the slides have moved, any slide that has it.
  const first = slides[slot.slide_number - 1];
  let part: string | undefined, found: Found | undefined, xml = '';
  for (const name of first ? [first, ...slides.filter((s) => s !== first)] : slides) {
    xml = (await read(zip, name)) ?? '';
    found = findShape(xml, slot.shape_name);
    if (found) { part = name; break; }
  }
  if (!part || !found) throw new Error(`The deck has no place for this picture (${slot.shape_name}).`);

  // The relationship from the slide to the new picture, and the picture's part.
  const relsName = part.replace(/^ppt\/slides\//, 'ppt/slides/_rels/') + '.rels';
  let rels = (await read(zip, relsName)) ?? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${REL}"></Relationships>`;
  const used = new Set([...rels.matchAll(/\sId="([^"]*)"/g)].map((m) => m[1]));
  let n = 1;
  while (used.has(`rId${n}`)) n++;
  const rId = `rId${n}`;
  const media = `ppt/media/rs-slot-${slot.slot_id.replace(/[^A-Za-z0-9_-]+/g, '-') || 'slot'}.${picture.ext}`;
  zip.file(media, picture.data);

  // What the slide pointed at before, when it was a picture and no other shape on the slide uses it.
  let replaced: string | undefined;
  const others = xml.slice(0, found.start) + xml.slice(found.end);
  if (found.embed && !others.includes(`r:embed="${found.embed}"`)) {
    const old = [...rels.matchAll(/<Relationship\b[^>]*\/>/g)].find((m) => attr(m[0], 'Id') === found!.embed);
    if (old) {
      replaced = resolve('ppt/slides/', attr(old[0], 'Target') ?? '');
      rels = rels.replace(old[0], '');
    }
  }
  const added = `<Relationship Id="${rId}" Type="${IMAGE_REL}" Target="../media/${media.split('/').pop()}"/>`;
  rels = /<\/Relationships>/.test(rels) ? rels.replace(/<\/Relationships>\s*$/, `${added}</Relationships>`) : rels.replace(/<Relationships\b([^>]*?)\/>/, `<Relationships$1>${added}</Relationships>`);
  zip.file(relsName, rels);

  // The new picture takes the placeholder's name, place and size, and its layer in the slide.
  const wIn = found.cx / EMU, hIn = found.cy / EMU;
  const adj = Math.round((slotRadius(wIn, hIn) / Math.max(0.01, Math.min(wIn, hIn))) * 100000);
  const alt = escapeXml((altText ?? slot.alt_text ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000));
  const pic = `<p:pic><p:nvPicPr><p:cNvPr id="${found.id}" name="${escapeXml(slot.shape_name)}" descr="${alt}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
    + `<p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>`
    + `<p:spPr><a:xfrm><a:off x="${found.x}" y="${found.y}"/><a:ext cx="${found.cx}" cy="${found.cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.min(50000, adj)}"/></a:avLst></a:prstGeom></p:spPr></p:pic>`;
  zip.file(part, xml.slice(0, found.start) + pic + xml.slice(found.end));

  // The earlier picture's part goes when nothing points at it any more.
  if (replaced && replaced !== media && replaced.startsWith('ppt/media/')) {
    let inUse = false;
    for (const name of Object.keys(zip.files).filter((f) => f.endsWith('.rels'))) {
      const folder = name.replace(/_rels\/[^/]*$/, '');
      const text = (await read(zip, name)) ?? '';
      if ([...text.matchAll(/<Relationship\b[^>]*\/>/g)].some((m) => attr(m[0], 'TargetMode') !== 'External' && resolve(folder, attr(m[0], 'Target') ?? '') === replaced)) { inUse = true; break; }
    }
    if (!inUse) zip.remove(replaced);
  }

  // The picture's type must be known to the package.
  const types = (await read(zip, '[Content_Types].xml')) ?? '';
  if (types && !new RegExp(`<Default\\b[^>]*Extension="${picture.ext}"`, 'i').test(types)) {
    zip.file('[Content_Types].xml', types.replace(/(<Types\b[^>]*>)/, `$1<Default Extension="${picture.ext}" ContentType="image/${picture.ext}"/>`));
  }
  return save(zip);
}
