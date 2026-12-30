/**
 * A PowerPoint deck in the library's deck viewer: each slide drawn as an SVG symbol from the slide's own parts (shapes with their fills,
 * outlines and theme shadows, text boxes, tables, native charts and pictures), as LibreOffice draws a slide when it converts the deck,
 * then a rail of thumbnails, the slides the movie shows and the viewer's status bar. Text is laid out with Calibri's measures (the
 * output kit writes its decks in Calibri) and each line is stretched to its measured width, so it lands where it was laid out.
 */
import JSZip from 'jszip';
import { chartSvg } from './movie-chart';
import { attr } from './movie-cards';
import { svgText } from './movie-sheet';
import { layoutLines, textWidth, type Line, type Piece } from './movie-text';
import { all, at, attrOf, kid, kids, nameOf, parseXml, textOf, type XNode } from './movie-xml';

/** One slide: its shape tree, the parts it refers to, and its background colour. */
type Slide = { tree: XNode | undefined; rels: Map<string, string>; bg: string };
/** A deck: its slide size in points, its slides, and what drawing them needs (the file's parts, the theme's colours and shadows). */
export type Deck = { w: number; h: number; slides: Slide[]; zip: JSZip; theme: Map<string, string>; shadows: (Shadow | null)[] };
type Shadow = { dx: number; dy: number; blur: number; color: string; alpha: number };
/** A picture made small enough for the movie, as a data URL. */
type Shrink = (bytes: Buffer, widthPt: number, mime: string) => Promise<string>;

const EMU = 12700;
const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
const emu = (v: string | undefined, d = 0) => (v === undefined ? d : Number(v) / EMU);

/** The parts a part refers to, by relationship id, as paths in the package. */
async function relsOf(zip: JSZip, part: string): Promise<Map<string, string>> {
  const dir = part.split('/').slice(0, -1).join('/');
  const xml = (await zip.file(`${dir}/_rels/${part.split('/').pop()}.rels`)?.async('string')) ?? '';
  const map = new Map<string, string>();
  for (const r of all(parseXml(xml), 'Relationship')) {
    const target = attrOf(r, 'Target') ?? '';
    const segs = target.startsWith('/') ? target.slice(1).split('/') : [...dir.split('/').filter(Boolean), ...target.split('/')];
    const out: string[] = [];
    for (const s of segs) { if (s === '..') out.pop(); else if (s !== '.') out.push(s); }
    map.set(attrOf(r, 'Id') ?? '', out.join('/'));
  }
  return map;
}

// ---------------------------------------------------------------------------------------------------------------
// Colours

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
function toHsl(c: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl([h, s, l]: [number, number, number]): string {
  if (!s) return hex(l * 255, l * 255, l * 255);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return hex(f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255);
}

/** A DrawingML colour (an RGB, a scheme or system colour, with its changes of shade and opacity), or null. */
function colourIn(el: XNode | undefined, theme: Map<string, string>): { color: string; alpha: number } | null {
  const c = el && kids(el).find((k) => /^(?:srgbClr|schemeClr|sysClr|prstClr|scrgbClr)$/.test(nameOf(k)));
  if (!c) return null;
  const kind = nameOf(c);
  let color = kind === 'srgbClr' ? `#${(attrOf(c, 'val') ?? '000000').toLowerCase()}`
    : kind === 'sysClr' ? `#${(attrOf(c, 'lastClr') ?? '000000').toLowerCase()}`
      : kind === 'prstClr' ? ({ white: '#ffffff', black: '#000000', red: '#ff0000' } as Record<string, string>)[attrOf(c, 'val') ?? ''] ?? '#000000'
        : kind === 'schemeClr' ? theme.get(attrOf(c, 'val') ?? '') ?? '#000000' : '#000000';
  let alpha = 1;
  for (const m of kids(c)) {
    const v = Number(attrOf(m, 'val') ?? 0) / 100000;
    const hsl = toHsl(color);
    switch (nameOf(m)) {
      case 'lumMod': hsl[2] *= v; color = fromHsl(hsl); break;
      case 'lumOff': hsl[2] = Math.min(1, hsl[2] + v); color = fromHsl(hsl); break;
      case 'tint': color = hex(...([1, 3, 5].map((i) => { const x = parseInt(color.slice(i, i + 2), 16); return x + (255 - x) * (1 - v); }) as [number, number, number])); break;
      case 'shade': color = hex(...([1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) * v) as [number, number, number])); break;
      case 'alpha': alpha = v; break;
    }
  }
  return { color, alpha };
}

/** The theme's colours by every name a slide may use for them (accent1, tx1, bg1 and so on). */
function themeColours(themeXml: string, masterXml: string): Map<string, string> {
  const map = new Map<string, string>();
  const scheme = all(parseXml(themeXml), 'clrScheme')[0];
  for (const k of kids(scheme)) {
    const c = kids(k)[0];
    if (!c) continue;
    map.set(nameOf(k), nameOf(c) === 'sysClr' ? `#${(attrOf(c, 'lastClr') ?? '000000').toLowerCase()}` : `#${(attrOf(c, 'val') ?? '000000').toLowerCase()}`);
  }
  const clrMap = all(parseXml(masterXml), 'clrMap')[0];
  const alias = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2', ...(clrMap?.attrs ?? {}) } as Record<string, string>;
  for (const [k, v] of Object.entries(alias)) if (map.has(v)) map.set(k, map.get(v)!);
  return map;
}

// ---------------------------------------------------------------------------------------------------------------
// Reading

/** Reads a deck (a .pptx file's bytes): its slide size, its slides in order, and the theme they are drawn with. */
export async function readDeck(bytes: Buffer | Uint8Array): Promise<Deck> {
  const zip = await JSZip.loadAsync(bytes);
  const read = async (p: string) => (await zip.file(p)?.async('string')) ?? '';
  const pres = parseXml(await read('ppt/presentation.xml'));
  const size = all(pres, 'sldSz')[0];
  const presRels = await relsOf(zip, 'ppt/presentation.xml');
  // A slide's and a master's relationship is its r:id (their plain id is a number).
  const parts = all(pres, 'sldId').map((s) => presRels.get(attrOf(s, 'r:id') ?? '') ?? '').filter(Boolean);
  const masterPart = presRels.get(attrOf(all(pres, 'sldMasterId')[0], 'r:id') ?? '') ?? 'ppt/slideMasters/slideMaster1.xml';
  const masterXml = await read(masterPart);
  const themePart = [...(await relsOf(zip, masterPart)).values()].find((p) => /theme\d*\.xml$/.test(p)) ?? 'ppt/theme/theme1.xml';
  const themeXml = await read(themePart);
  const theme = themeColours(themeXml, masterXml);
  const shadows = kids(all(parseXml(themeXml), 'effectStyleLst')[0], 'effectStyle').map((e): Shadow | null => {
    const s = all(e, 'outerShdw')[0];
    if (!s) return null;
    const dist = emu(attrOf(s, 'dist')), dir = Number(attrOf(s, 'dir') ?? 0) / 60000 * Math.PI / 180;
    const c = colourIn(s, theme) ?? { color: '#000000', alpha: 0.35 };
    return { dx: dist * Math.cos(dir), dy: dist * Math.sin(dir), blur: emu(attrOf(s, 'blurRad')), color: c.color, alpha: c.alpha };
  });
  const slides: Slide[] = [];
  for (const part of parts) {
    const xml = parseXml(await read(part));
    const bg = colourIn(at(xml, 'cSld/bg/bgPr/solidFill'), theme)?.color ?? '#ffffff';
    slides.push({ tree: at(xml, 'cSld/spTree'), rels: await relsOf(zip, part), bg });
  }
  return { w: emu(attrOf(size, 'cx'), 720), h: emu(attrOf(size, 'cy'), 540), slides, zip, theme, shadows };
}

// ---------------------------------------------------------------------------------------------------------------
// Text

type Run = { text: string; size: number; bold: boolean; italic: boolean; color: string };
type Para = { runs: Run[]; algn: string; marL: number; indent: number; before: number; after: number; line: number; bullet: string; endSize: number };
const DEFAULT_INSETS = { l: 7.2, r: 7.2, t: 3.6, b: 3.6 };

/** The paragraphs of a text body, with each run's own style or the shape's default (18 pt, the given colour). */
function paragraphsOf(body: XNode | undefined, theme: Map<string, string>, color: string, scale = 1): Para[] {
  const lstDef = all(kid(body, 'lstStyle'), 'defRPr')[0];
  const baseSize = Number(attrOf(lstDef, 'sz') ?? 1800) / 100;
  return kids(body, 'p').map((p) => {
    const pPr = kid(p, 'pPr');
    const spc = (el: XNode | undefined, size: number) => (kid(el, 'spcPts') ? Number(attrOf(kid(el, 'spcPts'), 'val') ?? 0) / 100
      : kid(el, 'spcPct') ? Number(attrOf(kid(el, 'spcPct'), 'val') ?? 0) / 100000 * size * 1.2 : 0);
    const runs: Run[] = [];
    for (const r of kids(p)) {
      const n = nameOf(r);
      if (n !== 'r' && n !== 'fld' && n !== 'br') continue;
      const rPr = kid(r, 'rPr');
      const size = Number(attrOf(rPr, 'sz') ?? baseSize * 100) / 100 * scale;
      const fill = colourIn(kid(rPr, 'solidFill'), theme);
      runs.push({ text: n === 'br' ? '\n' : textOf(kid(r, 't')), size, bold: attrOf(rPr, 'b') === '1', italic: attrOf(rPr, 'i') === '1', color: fill?.color ?? color });
    }
    const endSize = Number(attrOf(kid(p, 'endParaRPr'), 'sz') ?? baseSize * 100) / 100 * scale;
    const size = Math.max(endSize * (runs.length ? 0 : 1), ...runs.map((r) => r.size), 1);
    const lnPct = kid(kid(pPr, 'lnSpc'), 'spcPct');
    const bu = attrOf(kid(pPr, 'buChar'), 'char') ?? '';
    return {
      runs, algn: attrOf(pPr, 'algn') ?? 'l', marL: emu(attrOf(pPr, 'marL')), indent: emu(attrOf(pPr, 'indent')),
      before: spc(kid(pPr, 'spcBef'), size), after: spc(kid(pPr, 'spcAft'), size), line: lnPct ? Number(attrOf(lnPct, 'val') ?? 100000) / 100000 : 1,
      bullet: bu, endSize,
    };
  });
}

/** One paragraph's lines in a width (less its left margin). */
function paraLines(p: Para, width: number, wrap: boolean): Line<Run>[] {
  const pieces: Piece<Run>[] = p.runs.filter((r) => r.text !== '').map((r) => ({ text: r.text, style: { size: r.size, bold: r.bold, italic: r.italic }, data: r }));
  return pieces.length ? layoutLines(pieces, width - p.marL, wrap) : [];
}
/** A line's pitch: LibreOffice sets a deck's lines 1.2 times their largest size apart, the baseline one size below the line's top. */
const lineSize = (l: Line<Run>) => Math.max(...l.pieces.map((q) => q.style.size));

/** Text in a box: its paragraphs laid out line by line, anchored at the top, middle or bottom, each line aligned as its paragraph says. */
function textBlock(paras: Para[], box: Box, ins: typeof DEFAULT_INSETS, anchor: string, wrap: boolean): { svg: string; height: number } {
  const width = Math.max(1, box.w - ins.l - ins.r);
  const laid = paras.map((p) => ({ p, lines: paraLines(p, width, wrap) }));
  const heights = laid.map(({ p, lines }, i) => (i > 0 ? p.before : 0) + p.after
    + (lines.length ? lines.reduce((s, l) => s + 1.2 * lineSize(l) * p.line, 0) : 1.2 * p.endSize * p.line));
  const total = heights.reduce((a, b) => a + b, 0);
  const inner = box.h - ins.t - ins.b;
  let y = box.y + ins.t + (anchor === 'ctr' ? (inner - total) / 2 : anchor === 'b' ? inner - total : 0);
  const out: string[] = [];
  laid.forEach(({ p, lines }, i) => {
    if (i > 0) y += p.before;
    if (!lines.length) y += 1.2 * p.endSize * p.line;
    lines.forEach((l, li) => {
      const size = lineSize(l);
      let left = li === 0 ? p.marL + p.indent : p.marL;
      if (li === 0 && p.bullet) {
        const r = l.pieces[0].data;
        const style = { size: r.size, bold: r.bold, italic: r.italic, color: r.color };
        out.push(svgText(box.x + ins.l + left, y + size, p.bullet, style, textWidth(p.bullet, style)));
        left = p.indent < 0 ? p.marL : left + textWidth(`${p.bullet} `, style);
      }
      const drawn = l.pieces.map((q) => ({ q, text: q.text.replace(/\s+$/, '') })).filter((d) => d.text.trim());
      const end = drawn.length ? drawn[drawn.length - 1].q.x + textWidth(drawn[drawn.length - 1].text, drawn[drawn.length - 1].q.style) : 0;
      const free = width - left - end;
      const shift = p.algn === 'ctr' ? free / 2 : p.algn === 'r' ? free : 0;
      for (const { q, text } of drawn) {
        const r = q.data;
        const style = { size: r.size, bold: r.bold, italic: r.italic, color: r.color };
        out.push(svgText(box.x + ins.l + left + q.x + shift, y + size, text, style, textWidth(text, style)));
      }
      y += 1.2 * size * p.line;
    });
    y += p.after;
  });
  return { svg: out.join(''), height: total };
}

// ---------------------------------------------------------------------------------------------------------------
// Shapes

type Box = { x: number; y: number; w: number; h: number };
type Place = (b: Box) => Box;

/** A shape's box from its transform, placed by the group it sits in. */
function boxOf(xfrm: XNode | undefined, place: Place): Box | null {
  const off = kid(xfrm, 'off'), ext = kid(xfrm, 'ext');
  if (!off || !ext) return null;
  return place({ x: emu(attrOf(off, 'x')), y: emu(attrOf(off, 'y')), w: emu(attrOf(ext, 'cx')), h: emu(attrOf(ext, 'cy')) });
}

/** The outline of a box in a preset shape (a rectangle, a rounded rectangle or an ellipse), as an SVG element's start. */
function geometry(prst: string, b: Box, adj: number): string {
  if (prst === 'ellipse') return `<ellipse cx="${n1(b.x + b.w / 2)}" cy="${n1(b.y + b.h / 2)}" rx="${n1(b.w / 2)}" ry="${n1(b.h / 2)}"`;
  const r = prst === 'roundRect' ? Math.min(b.w, b.h) * adj : 0;
  return `<rect x="${n1(b.x)}" y="${n1(b.y)}" width="${n1(b.w)}" height="${n1(b.h)}"${r ? ` rx="${n1(r)}"` : ''}`;
}

/** Draws one slide's shapes, pictures, tables and charts, in order. */
async function treeSvg(deck: Deck, slide: Slide, tree: XNode | undefined, place: Place, shrink: Shrink): Promise<string> {
  const out: string[] = [];
  for (const el of kids(tree)) {
    const kind = nameOf(el);
    if (kind === 'sp' || kind === 'cxnSp') out.push(shapeSvg(deck, el, place, kind === 'cxnSp'));
    else if (kind === 'pic') out.push(await pictureSvg(deck, slide, el, place, shrink));
    else if (kind === 'graphicFrame') out.push(await frameSvg(deck, slide, el, place));
    else if (kind === 'grpSp') {
      // A group's children are placed in its own frame (chOff, chExt), scaled into the group's box on the slide.
      const x = at(el, 'grpSpPr/xfrm');
      const off = kid(x, 'off'), ext = kid(x, 'ext'), chOff = kid(x, 'chOff'), chExt = kid(x, 'chExt');
      if (!off || !ext || !chOff || !chExt) { out.push(await treeSvg(deck, slide, el, place, shrink)); continue; }
      const cx = emu(attrOf(chOff, 'x')), cy = emu(attrOf(chOff, 'y'));
      const sx = emu(attrOf(chExt, 'cx')) ? emu(attrOf(ext, 'cx')) / emu(attrOf(chExt, 'cx')) : 1;
      const sy = emu(attrOf(chExt, 'cy')) ? emu(attrOf(ext, 'cy')) / emu(attrOf(chExt, 'cy')) : 1;
      const inner: Place = (b) => place({ x: emu(attrOf(off, 'x')) + (b.x - cx) * sx, y: emu(attrOf(off, 'y')) + (b.y - cy) * sy, w: b.w * sx, h: b.h * sy });
      out.push(await treeSvg(deck, slide, el, inner, shrink));
    }
  }
  return out.join('');
}

/** A shape: its fill and outline (or the theme's, from its style), its theme shadow, and its text. */
function shapeSvg(deck: Deck, sp: XNode, place: Place, connector: boolean): string {
  const spPr = kid(sp, 'spPr');
  const b = boxOf(kid(spPr, 'xfrm'), place);
  if (!b) return '';
  const style = kid(sp, 'style');
  const geom = kid(spPr, 'prstGeom');
  const prst = attrOf(geom, 'prst') ?? 'rect';
  const gd = all(geom, 'gd').find((g) => attrOf(g, 'name') === 'adj');
  const adj = gd ? Number((attrOf(gd, 'fmla') ?? 'val 16667').split(' ')[1]) / 100000 : 0.16667;
  const fill = kid(spPr, 'noFill') ? null : kid(spPr, 'solidFill') ? colourIn(kid(spPr, 'solidFill'), deck.theme)
    : kid(spPr, 'gradFill') || kid(spPr, 'pattFill') ? colourIn(all(kid(spPr, 'gradFill') ?? kid(spPr, 'pattFill'), 'gs')[0] ?? all(spPr, 'fgClr')[0], deck.theme)
      : Number(attrOf(kid(style, 'fillRef'), 'idx') ?? 0) > 0 ? colourIn(kid(style, 'fillRef'), deck.theme) : null;
  const ln = kid(spPr, 'ln');
  const lineColour = ln && kid(ln, 'noFill') ? null : ln && kid(ln, 'solidFill') ? colourIn(kid(ln, 'solidFill'), deck.theme)
    : Number(attrOf(kid(style, 'lnRef'), 'idx') ?? 0) > 0 ? colourIn(kid(style, 'lnRef'), deck.theme) : null;
  const lineW = emu(attrOf(ln, 'w'), 0.75) || 0.75;
  // LibreOffice draws the shadow of the shape's theme effect even when the shape clears its own effects.
  const effect = Number(attrOf(kid(style, 'effectRef'), 'idx') ?? 0);
  const shadow = effect > 0 && (fill || lineColour) ? deck.shadows[effect - 1] : null;
  const out: string[] = [];
  if (connector) {
    const flipV = attrOf(kid(spPr, 'xfrm'), 'flipV') === '1';
    if (lineColour) out.push(`<path d="M${n1(b.x)} ${n1(flipV ? b.y + b.h : b.y)}L${n1(b.x + b.w)} ${n1(flipV ? b.y : b.y + b.h)}" stroke="${lineColour.color}" stroke-width="${n1(lineW)}"${lineColour.alpha < 1 ? ` stroke-opacity="${lineColour.alpha}"` : ''} fill="none"/>`);
  } else if (fill || lineColour) {
    out.push(`${geometry(prst, b, adj)} fill="${fill ? fill.color : 'none'}"${fill && fill.alpha < 1 ? ` fill-opacity="${fill.alpha}"` : ''}`
      + `${lineColour ? ` stroke="${lineColour.color}" stroke-width="${n1(lineW)}"` : ''}${shadow ? ' filter="url(#dk-sh)"' : ''}/>`);
  }
  const body = kid(sp, 'txBody');
  if (body && all(body, 't').some((t) => textOf(t).trim())) {
    const bodyPr = kid(body, 'bodyPr');
    const ins = { l: emu(attrOf(bodyPr, 'lIns'), DEFAULT_INSETS.l), r: emu(attrOf(bodyPr, 'rIns'), DEFAULT_INSETS.r), t: emu(attrOf(bodyPr, 'tIns'), DEFAULT_INSETS.t), b: emu(attrOf(bodyPr, 'bIns'), DEFAULT_INSETS.b) };
    const fontColour = colourIn(kid(style, 'fontRef'), deck.theme)?.color ?? deck.theme.get('tx1') ?? '#000000';
    const scale = Number(attrOf(kid(bodyPr, 'normAutofit'), 'fontScale') ?? 100000) / 100000;
    const anchor = attrOf(bodyPr, 'anchor') ?? (kid(sp, 'nvSpPr') && attrOf(at(sp, 'nvSpPr/cNvSpPr'), 'txBox') === '1' ? 't' : 'ctr');
    out.push(textBlock(paragraphsOf(body, deck.theme, fontColour, scale), b, ins, anchor, attrOf(bodyPr, 'wrap') !== 'none').svg);
  }
  return out.join('');
}

/** A picture, made small for the movie. */
async function pictureSvg(deck: Deck, slide: Slide, pic: XNode, place: Place, shrink: Shrink): Promise<string> {
  const b = boxOf(at(pic, 'spPr/xfrm'), place);
  const rid = attrOf(all(pic, 'blip')[0], 'embed');
  const path = rid ? slide.rels.get(rid) : undefined;
  const bytes = path ? await deck.zip.file(path)?.async('nodebuffer') : undefined;
  if (!b || !bytes) return '';
  const mime = /\.jpe?g$/i.test(path ?? '') ? 'image/jpeg' : 'image/png';
  return `<image x="${n1(b.x)}" y="${n1(b.y)}" width="${n1(b.w)}" height="${n1(b.h)}" preserveAspectRatio="none" href="${attr(await shrink(bytes, b.w, mime))}"/>`;
}

/** A table or a chart in a graphic frame. */
async function frameSvg(deck: Deck, slide: Slide, frame: XNode, place: Place): Promise<string> {
  const b = boxOf(kid(frame, 'xfrm'), place);
  if (!b) return '';
  const data = all(frame, 'graphicData')[0];
  const tbl = kid(data, 'tbl');
  if (tbl) return tableSvg(deck, tbl, b);
  const chart = kids(data).find((k) => nameOf(k) === 'chart');
  const rid = attrOf(chart, 'r:id') ?? attrOf(chart, 'id');
  const part = rid ? slide.rels.get(rid) : undefined;
  const xml = part ? await deck.zip.file(part)?.async('string') : undefined;
  if (!xml) return '';
  return `<g transform="translate(${n1(b.x)} ${n1(b.y)})">${chartSvg(parseXml(xml), b.w, b.h)}</g>`;
}

/** A table: each row as tall as its tallest cell, cell fills and text, and the table style's white rules between cells. */
function tableSvg(deck: Deck, tbl: XNode, b: Box): string {
  const cols = kids(kid(tbl, 'tblGrid'), 'gridCol').map((c) => emu(attrOf(c, 'w')));
  const xs = [b.x];
  for (const w of cols) xs.push(xs[xs.length - 1] + w);
  const rows = kids(tbl, 'tr');
  const cellsOf = (tr: XNode) => kids(tr, 'tc');
  const cellText = (tc: XNode, w: number) => {
    const tcPr = kid(tc, 'tcPr');
    const ins = { l: emu(attrOf(tcPr, 'marL'), 7.2), r: emu(attrOf(tcPr, 'marR'), 7.2), t: emu(attrOf(tcPr, 'marT'), 3.6), b: emu(attrOf(tcPr, 'marB'), 3.6) };
    const paras = paragraphsOf(kid(tc, 'txBody'), deck.theme, deck.theme.get('tx1') ?? '#000000');
    const probe = textBlock(paras, { x: 0, y: 0, w, h: 0 }, ins, 't', true);
    return { ins, paras, height: probe.height + ins.t + ins.b, anchor: attrOf(tcPr, 'anchor') ?? 't', fill: colourIn(kid(tcPr, 'solidFill'), deck.theme) };
  };
  const ys = [b.y];
  const laid = rows.map((tr) => {
    let col = 0;
    const cells = cellsOf(tr).map((tc) => {
      const span = Number(attrOf(tc, 'gridSpan') ?? 1);
      const merged = attrOf(tc, 'hMerge') === '1' || attrOf(tc, 'vMerge') === '1';
      const x = xs[col], w = (xs[Math.min(col + span, cols.length)] ?? xs[xs.length - 1]) - x;
      col += span;
      return { tc, x, w, merged, ...cellText(tc, w) };
    });
    const h = Math.max(emu(attrOf(tr, 'h')), ...cells.filter((c) => !c.merged).map((c) => c.height));
    ys.push(ys[ys.length - 1] + h);
    return { cells, h };
  });
  const out: string[] = [];
  laid.forEach((row, r) => {
    for (const c of row.cells) {
      if (c.merged) continue;
      if (c.fill) out.push(`<rect x="${n1(c.x)}" y="${n1(ys[r])}" width="${n1(c.w)}" height="${n1(row.h)}" fill="${c.fill.color}"/>`);
      out.push(textBlock(c.paras, { x: c.x, y: ys[r], w: c.w, h: row.h }, c.ins, c.anchor, true).svg);
    }
  });
  // The output kit's tables keep the default table style, whose rules between cells are white, one point wide.
  const rules: string[] = [];
  for (let r = 1; r < ys.length - 1; r++) rules.push(`M${n1(b.x)} ${n1(ys[r])}H${n1(xs[xs.length - 1])}`);
  for (let c = 1; c < xs.length - 1; c++) rules.push(`M${n1(xs[c])} ${n1(b.y)}V${n1(ys[ys.length - 1])}`);
  if (rules.length) out.push(`<path d="${rules.join('')}" stroke="#ffffff" stroke-width="1" fill="none"/>`);
  return out.join('');
}

// ---------------------------------------------------------------------------------------------------------------
// The view

/** The deck view: its markup, the slide symbols it uses, and what the timeline needs (the slides shown, the count, the rail's measures). */
export type DeckView = { html: string; defs: string; shown: number[]; total: number; thH: number; railH: number; texts: string[] };

/** The slides the movie shows, as the library's movies choose them: the first, the second, the fourth, the fifth and the seventh. */
export const shownSlides = (total: number) => (total >= 7 ? [0, 1, 3, 4, 6] : Array.from({ length: Math.min(5, total) }, (_, k) => k));

/** Draws a deck as the library's deck viewer shows it: the first seven slides in the rail, five of them in turn, the status bar. */
export async function deckView(deck: Deck, i: number, shrink: Shrink): Promise<DeckView> {
  const total = deck.slides.length;
  const shown = shownSlides(total);
  const thumbs = Math.min(7, total);
  const used = [...new Set([...Array.from({ length: thumbs }, (_, k) => k), ...shown])].sort((a, b) => a - b);
  const vb = `0 0 ${deck.w.toFixed(2)} ${deck.h.toFixed(2)}`;
  const symbols: string[] = [];
  for (const k of used) {
    const s = deck.slides[k];
    const body = await treeSvg(deck, s, s.tree, (b) => b, shrink);
    symbols.push(`<symbol id="sl-${i}-${k}" viewBox="${vb}" xml:space="preserve"><g class="doc"><rect width="${deck.w.toFixed(2)}" height="${deck.h.toFixed(2)}" fill="${s.bg}"/>${body}</g></symbol>`);
  }
  const shadow = deck.shadows.find(Boolean);
  const filter = shadow ? `<filter id="dk-sh" x="-10%" y="-40%" width="120%" height="300%"><feDropShadow dx="${n1(shadow.dx)}" dy="${n1(shadow.dy)}" stdDeviation="${n1(shadow.blur / 2)}" flood-color="${shadow.color}" flood-opacity="${shadow.alpha}"/></filter>` : '';
  const thumbH = Math.round(134 * deck.h / deck.w * 10) / 10;
  const thH = Math.round((thumbH + 22) * 10) / 10;
  const scale = Math.min(982 / deck.w, 552 / deck.h);
  const sw = Math.round(deck.w * scale), sh = Math.round(deck.h * scale);
  const rail = Array.from({ length: thumbs }, (_, k) => `<div class="pp-th" data-s="${k}"><span class="n">${k + 1}</span><svg viewBox="${vb}" style="height:${n1(thumbH)}px"><use href="#sl-${i}-${k}"/></svg></div>`).join('');
  const main = shown.map((s, k) => `<div class="pp-slide" id="pps-${i}-${k}" style="width:${sw}px;height:${sh}px;margin:-${sh / 2}px 0 0 -${sw / 2}px;display:none"><svg viewBox="${vb}"><use href="#sl-${i}-${s}"/></svg></div>`).join('');
  const zoom = Math.round(sw / (deck.w * 4 / 3) * 100);
  const html = `<div id="v-${i}" class="vk" style="position:absolute;inset:0"><div class="pp-canvas" style="--thh:${n1(thH)}px"><div class="pp-rail"><div class="pp-thumbs" id="ppth-${i}">${rail}</div></div>`
    + `<div class="pp-main">${main}</div><div class="pp-status"><span id="ppn-${i}">Slide 1 of ${total}</span><span>English (United Kingdom)</span><span class="z"><span>Notes</span><span>Comments</span><span>${zoom}%</span></span></div></div></div>`;
  const defs = `<svg class="doc" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${filter}${symbols.join('')}</defs></svg>`;
  const texts = deck.slides.flatMap((s) => all(s.tree, 'p').map((p) => all(p, 't').map(textOf).join('')).filter((t) => t.trim()));
  return { html, defs, shown, total, thH, railH: 620, texts };
}
