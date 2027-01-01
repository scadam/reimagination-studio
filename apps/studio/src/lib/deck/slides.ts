import type PptxGenJS from 'pptxgenjs';
import { type CaseResult, compactMoney, compute, figurePaths, type FigurePath, getFigure, normaliseCase, num } from '@/lib/case';
import {
  arrow, budgetLines, capacityLine, capitalise, cash, cashRange, CHART, type ChartData, chartData, complexityKey, constraintKey, costLines, count, type Fmt, figureLabel, figureText, goalKey,
  changeLine, hours, indicatorKey, kindKey, kpi, type Line, lineText, movement, outcomeLine, paybackText, percent, pillars, profileKey, profileLine, proofOfSuccess, returnLines, riskTerm, type Segment,
  valueLadder, verdictLine, verdictText,
} from '@/lib/case/explain';
import { technologyOf } from '@/lib/case/technology';
import { iconFor, iconSvg } from '@/lib/diagram/icons';
import { chipFor, type DiagramText, FRAME_STYLE, frameTitle, KIND_STYLE, MARK_H, markPills, NODE_H, NODE_W, place, returnTags, skillInfo, TAG_H, toolMarks } from '@/lib/diagram/layout';
import type { Locale } from '@/lib/i18n/locales';
import type { Key, T } from '@/lib/i18n/translate';
import { meetingStory } from '@/lib/kit/meeting';
import { inPlugin, isPreWorkshop, routingNow, type Basis, type Case, type DeckNote, type DeckStory, type Diagram, type Indicator, type NodeKind, type PlanTarget, type Workshop } from '@/lib/model';
import { emWidth, fitRows, shortenRows, wrapRows } from '@/lib/deck/measure';
import { C, TONE } from './palette';
import type { Raster } from './raster';
import { type ImageSlot, SLOT_DPI, slotRadius, slotShapeName } from './slots';
import { dayText, PACK_PARTS, packPart, type PackPart } from './pack';
import { BRIEFING_PARTS, briefingPart, type BriefingPart } from './briefing';
import type { CustomerJourney } from '@/lib/position/journey';
import type { Persona } from '@/lib/position/format';
import type { PackData, PilotKpi } from '@/lib/pack/types';

// The deck, drawn the same way in the browser (the Export menu) and on the server (the MCP endpoint): nothing here touches
// the DOM or Node. Whatever needs a drawing surface goes through the `Raster` it is given.

/** What the deck needs of the interface language: its messages and the locale they are in. */
export type DeckI18n = { t: T; locale: Locale };
/**
 * executive: the one deck (since contract 2.14.0 it carries the story, the film and the demo, both workshops' agendas with their questions
 * in the speaker notes, the pilot plan and, once measured, the pilot's results, each part a PowerPoint section that opens with a slide of
 * its own); workshop: the demonstration block of a facilitated workshop; customer_pre_read: a short read before the meeting.
 * The workshop pack (deck/pack.ts), kept for older plugins: discovery (Workshop 1), build (Workshop 2), pilot (the dated plan and
 * the FinOps checklist), readout (the pilot's results and phase two) and account_plan (the account team's page and the sponsor prep,
 * always internal). account_briefing (deck/briefing.ts): the account plan deck, the account's position and plan, from
 * set_account_position; always internal.
 */
export type DeckStyle = 'executive' | 'workshop' | 'customer_pre_read' | 'discovery' | 'build' | 'pilot' | 'readout' | 'account_plan' | 'account_briefing';
/** internal: speaker notes and the case behind the numbers; customer (a copy to share): no notes and nothing that prices the work. */
export type DeckVariant = 'customer' | 'internal';
export type { ImageSlot };
/** Every deck style; the server refuses a deck asked for in any other (render.ts). */
export const DECK_STYLES: readonly DeckStyle[] = ['executive', 'workshop', 'customer_pre_read', 'discovery', 'build', 'pilot', 'readout', 'account_plan', 'account_briefing'];
/** The workshop-pack styles: drawn from the pack's data (lib/pack), which the server makes. */
export const PACK_STYLES: readonly DeckStyle[] = ['discovery', 'build', 'pilot', 'readout', 'account_plan'];
/** The styles whose internal deck shows the concept film. */
export const FILM_STYLES: readonly DeckStyle[] = ['executive', 'workshop', 'discovery', 'build'];
/** The styles drawn from the workshop and the pack's data alone: no slide copy, demo design or film to bring up to date first. */
export const MODEL_FREE_STYLES: readonly DeckStyle[] = ['pilot', 'readout', 'account_plan', 'account_briefing'];
/** The styles that are only ever internal: the account team's own pages. */
export const INTERNAL_STYLES: readonly DeckStyle[] = ['account_plan', 'account_briefing'];
/** Both variants; the server refuses a deck asked for in any other (render.ts). */
export const DECK_VARIANTS: readonly DeckVariant[] = ['customer', 'internal'];
/** A video for a slide, and the picture (PNG) PowerPoint shows until it plays. */
export type MediaClip = { data: Uint8Array; poster: Uint8Array; mime?: 'video/mp4' };
/** The video a deck can carry: the concept film of the demo design (drawn on the server), on the video slide. */
export type DeckMedia = { film?: MediaClip };

type Slide = PptxGenJS.Slide;
type Box = { x: number; y: number; w: number; h: number };
/** What the deck uses from each demo server beyond the workshop: its brand and the blocks of its MCP App views. */
export type ServerDetail = {
  brand?: { name: string; primary: string; accent: string; logoText: string; logo?: string };
  views?: { id: string; purpose: string; title: string; subtitle?: string; moment?: string; skill?: string; tools: string[]; blocks: string[] }[];
};
type Ctx = {
  pptx: PptxGenJS; t: T; locale: Locale; w: Workshop; story?: DeckStory;
  /** The outcome case, what it computes to, and how its numbers are written; absent when there is no case. */
  c?: Case; r?: CaseResult; f?: Fmt;
  words: DiagramText; details: Map<string, ServerDetail>;
  raster: Raster;
  /** The typeface and the language of the deck's text. */
  font: string; lang: string;
  style: DeckStyle; variant: DeckVariant;
  /** Whether the deck may show what the case says about money: the credits, the return and what the outcomes are worth. */
  priced: boolean;
  /** Whether the speaker notes are written. */
  talk: boolean;
  /** Whether the cover and the next steps carry a placeholder for a picture, and the ones made so far. */
  imageSlots: boolean; slots: ImageSlot[];
  /** How many slides there are so far, and the slides themselves. */
  count: number;
  made: Slide[];
  audience?: string;
  /** The film for the video slide, when the deck is made with it. */
  media?: DeckMedia;
  /** The workshop pack's data, for its styles. */
  pack?: PackData;
  /** The organisation's journey in the Studio, for the account briefing. */
  journey?: CustomerJourney;
  /** The personas for new cohorts (lib/position personasFor, on the server), for the account briefing. */
  personas?: Persona[];
  /** The one deck's PowerPoint sections: the one its slides go into, and the next, which opens with its first slide. */
  section?: string; nextSection?: string;
};

const W = 13.333, H = 7.5, M = 0.55, CW = W - 2 * M;
const INDICATOR_TINT: Record<Indicator, { fill: string; color: string }> = {
  lagging: TONE.plain, leading: TONE.info,
};
const basisColor: Record<Basis, string> = { evidence: C.navy, research: C.link, assumption: C.warn, input: C.muted };
/** Keep an organisation's colours, falling back to Studio blue when PowerPoint cannot read one. */
const strip = (c: string) => { const h = c.replace('#', '').slice(0, 6); return /^[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : C.action; };
/** Japanese and Chinese decks use a face with full glyph coverage so PowerPoint does not substitute. */
const fontFor = (locale: Locale) => (locale === 'ja-JP' ? 'Yu Gothic UI' : locale === 'ko-KR' ? 'Malgun Gothic' : locale === 'zh-CN' ? 'Microsoft YaHei UI' : 'Segoe UI');
/** A file name that keeps letters in any script. */
export const fileSlug = (s: string) => s.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 90);
/** The typeface and language of each slide's text, so text drawn with only the slide at hand (see `txt`) speaks the deck's language. */
const looks = new WeakMap<object, { font: string; lang: string }>();
const lookOf = (slide: Slide) => looks.get(slide) ?? { font: fontFor('en-GB'), lang: 'en-GB' };
/** A new slide in the deck, with its language remembered. */
function addSlide(x: Ctx, props?: PptxGenJS.AddSlideProps): Slide {
  // A section opens with its first slide, so that a section with nothing in it is never made.
  if (x.nextSection) {
    x.pptx.addSection({ title: x.nextSection });
    x.section = x.nextSection;
    x.nextSection = undefined;
  }
  const slide = x.pptx.addSlide(x.section ? { ...props, sectionTitle: x.section } : props);
  looks.set(slide, { font: x.font, lang: x.lang });
  x.count++;
  x.made.push(slide);
  slideNumber.set(slide, x.count);
  return slide;
}

// ---------------------------------------------------------------------------------------------------------------
// Text and shapes

type TOpts = Omit<PptxGenJS.TextPropsOptions, 'fontSize' | 'fontFace'> & {
  size: number; font?: string;
  /** Fit the text on one line of this width: drawn smaller rather than cut, and shortened only as a last resort (see `line`). */
  fitW?: number;
};
function txt(slide: Slide, text: string | PptxGenJS.TextProps[], o: TOpts) {
  const { size, font, fitW, ...rest } = o;
  const look = lookOf(slide);
  const one = fitW !== undefined && typeof text === 'string' ? line(text, fitW, size, Boolean(o.bold)) : undefined;
  const words = one?.text ?? text;
  slide.addText(words, { margin: 0, valign: 'top', color: C.body, lang: look.lang, ...rest, fontFace: font ?? look.font, fontSize: one?.size ?? size });
  const box = typeof o.x === 'number' && typeof o.y === 'number' && typeof o.w === 'number' && typeof o.h === 'number' ? { x: o.x, y: o.y, w: o.w, h: o.h } : undefined;
  drawn(slide, typeof words === 'string' ? [words] : words.map((run) => (typeof run.text === 'string' ? run.text : '')), box);
}

/**
 * Words shortened to fit a slide, by the words drawn, so that drawing them puts the full text in that slide's notes and in a tooltip over
 * them. An entry is taken when its words are drawn, which keeps the map small; the cap only guards against words measured and never drawn.
 */
const shortenedFrom = new Map<string, string>();
const fullTexts = new WeakMap<Slide, string[]>();
const slideNumber = new WeakMap<Slide, number>();
const tidyText = (s: string) => s.trim().replace(/\s+/g, ' ');
function shortened(short: string, full: string): string {
  if (short !== tidyText(full)) {
    if (shortenedFrom.size > 400) shortenedFrom.clear();
    shortenedFrom.set(short, tidyText(full));
  }
  return short;
}
/** A transparent picture, the size of whatever it covers. */
const CLEAR_PNG = 'image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==';
/**
 * Words were drawn on a slide: any that were shortened to fit are remembered for its notes, and over their box goes PowerPoint's own
 * tooltip (the ScreenTip of a link to the same slide, on a transparent picture), so pointing at them shows the full text.
 */
function drawn(slide: Slide, words: string[], box?: Box) {
  const fulls: string[] = [];
  for (const w of words) {
    const full = shortenedFrom.get(w);
    if (full === undefined) continue;
    shortenedFrom.delete(w);
    fulls.push(full);
    const list = fullTexts.get(slide) ?? [];
    if (!list.includes(full)) list.push(full);
    fullTexts.set(slide, list);
  }
  const n = slideNumber.get(slide);
  if (fulls.length && box && n) slide.addImage({ data: CLEAR_PNG, ...box, altText: fulls.join('\n'), hyperlink: { slide: n, tooltip: fulls.join('\n') } });
}
/** The speaker notes of each slide gain the full text of whatever was shortened on it, in the decks that have notes. */
function noteShortened(x: Ctx) {
  if (!x.talk) return;
  for (const slide of x.made) {
    const said = (notesOf.get(slide) ?? '').replace(/\s+/g, ' ');
    const list = (fullTexts.get(slide) ?? []).filter((t) => !said.includes(t));
    if (list.length) talk(x, slide, `${said ? '\n\n' : ''}${x.t('deck.inFull')}\n${list.map((t) => `• ${t}`).join('\n')}`);
  }
}

/** Lines a text takes in a box of width w, wrapped as PowerPoint wraps it. */
const linesOf = (text: string, w: number, size: number, bold = false) => wrapRows(text, w, size, bold).length;
/** The smallest size text is drawn at to fit rather than be shortened: four fifths of the smallest size asked for, and never below 6 pt. */
const floorOf = (min: number) => Math.min(min, Math.max(6, Math.round(min * 1.6) / 2));
/**
 * At most `lines` lines of a text: its leading whole sentences, never a sentence cut off. Only when even the first sentence is too long
 * (a purely visual label) is it shortened with an ellipsis; either way the full text goes to the slide's notes.
 */
function keep(text: string, w: number, size: number, lines: number, bold = false): { text: string; lines: number } {
  const r = fitRows(text, w, size, lines, bold);
  const out = r.lines <= Math.max(1, lines) ? { text: r.text, lines: r.lines } : shortenRows(r.text, w, size, lines, bold);
  return { text: shortened(out.text, text), lines: out.lines };
}
/** One line of text in a width: drawn smaller (down to three quarters of its size, never below 6 pt) rather than cut; shortened only as a last resort. */
function line(text: string, w: number, size: number, bold = false): { text: string; size: number } {
  const floor = Math.min(size, Math.max(6, Math.round(size * 1.5) / 2));
  for (let s = size; s >= floor; s -= 0.5) if (linesOf(text, w, s, bold) <= 1) return { text, size: s };
  return { text: keep(text, w, floor, 1, bold).text, size: floor };
}
/** The largest size, down to `min` and then a little further, at which the text fits in `lines` lines; whole sentences when it still does not. */
function fit(text: string, w: number, lines: number, max: number, min: number, bold = false): { text: string; size: number } {
  for (let size = max; size >= min; size -= 1) if (linesOf(text, w, size, bold) <= lines) return { text, size };
  const floor = floorOf(min);
  for (let size = min - 0.5; size >= floor; size -= 0.5) if (linesOf(text, w, size, bold) <= lines) return { text, size };
  return { text: keep(text, w, floor, lines, bold).text, size: floor };
}
const lineH = (size: number, lines = 1) => (size * 1.22 * lines) / 72;
/** The largest size, down to `min` and then a little further, at which the text fits a box of height h; whole sentences when it still does not. */
function fitBox(text: string, w: number, h: number, max: number, min: number, bold = false): { text: string; size: number; lines: number } {
  const floor = floorOf(min);
  for (let size = max; size >= floor; size -= 0.5) {
    const need = linesOf(text, w, size, bold);
    if (need <= Math.floor(h / lineH(size))) return { text, size, lines: need };
  }
  return { ...keep(text, w, floor, Math.max(1, Math.floor(h / lineH(floor))), bold), size: floor };
}
/** A monospaced name (a tool, a file) in a width: smaller rather than cut, shortened only as a last resort. */
function monoLine(text: string, w: number, size: number): { text: string; size: number } {
  const floor = Math.min(size, Math.max(6, Math.round(size * 1.5) / 2));
  const room = (s: number) => Math.floor((w * 72) / (s * MONO));
  for (let s = size; s >= floor; s -= 0.5) if ([...text].length <= room(s)) return { text, size: s };
  return { text: shortened(`${[...text].slice(0, Math.max(1, room(floor) - 1)).join('')}…`, text), size: floor };
}
/** A figure (an amount, a rate, a period) on one line of a width: as much smaller as it needs, down to 6.5 pt, and never shortened. */
function figureFit(text: string, w: number, max: number, bold = true): { text: string; size: number } {
  for (let size = max; size > 6.5; size -= 0.5) if (linesOf(text, w, size, bold) <= 1) return { text, size };
  return { text, size: 6.5 };
}
const MONO = 0.55;
/** Width of a text in inches; Consolas is monospaced. */
const textW = (s: string, size: number, bold = false, font?: string) => ((font === 'Consolas' ? [...s].length * MONO : emWidth(s, bold)) * size) / 72;
const firstSentence = (s = '') => s.split(/(?<=[.!?。！？])\s+/)[0] ?? s;

const shadow = (): PptxGenJS.ShadowProps => ({ type: 'outer', color: C.navy, opacity: 0.06, blur: 6, offset: 1.5, angle: 90 });
function card(x: Ctx, slide: Slide, b: Box, o: { fill?: string; radius?: number; line?: string; shadow?: boolean } = {}) {
  slide.addShape(x.pptx.ShapeType.roundRect, {
    ...b, rectRadius: o.radius ?? 0.14, fill: { color: o.fill ?? 'FFFFFF' }, line: { color: o.line ?? C.line, width: 0.75 },
    ...(o.shadow === false ? {} : { shadow: shadow() }),
  });
}
function disc(x: Ctx, slide: Slide, cx: number, cy: number, d: number, color: string, transparency = 0) {
  slide.addShape(x.pptx.ShapeType.ellipse, { x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: { color, transparency }, line: { color, width: 0, transparency: 100 } });
}
/** A pill with text; returns its width. A pill too narrow for its words draws them smaller rather than cutting them. */
function pill(x: Ctx, slide: Slide, text: string, at: { x: number; y: number }, o: { size?: number; fill: string; color: string; line?: string; bold?: boolean; h?: number; font?: string; maxW?: number }): number {
  const h = o.h ?? 0.28;
  const fitted = !o.maxW ? { text, size: o.size ?? 9 } : o.font === 'Consolas' ? monoLine(text, o.maxW - 0.26, o.size ?? 9) : line(text, o.maxW - 0.24, o.size ?? 9, Boolean(o.bold));
  const { text: label, size } = fitted;
  const w = Math.min(o.maxW ?? 99, textW(label, size, o.bold, o.font) + 0.26);
  slide.addText(label, {
    shape: x.pptx.ShapeType.roundRect, rectRadius: h / 2, x: at.x, y: at.y, w, h, fill: { color: o.fill }, line: { color: o.line ?? o.fill, width: 0.5 },
    fontFace: o.font ?? x.font, lang: x.lang, fontSize: size, color: o.color, bold: o.bold, align: 'center', valign: 'middle', margin: 0,
  });
  drawn(slide, [label], { x: at.x, y: at.y, w, h });
  return w;
}
/** Pills that wrap onto further rows within a width; returns the height used. Drawn only when `slide` is given. */
function pills(x: Ctx, slide: Slide | null, items: { text: string; fill: string; color: string; font?: string; size?: number }[], b: { x: number; y: number; w: number }, size = 9, gap = 0.08): number {
  let cx = b.x, cy = b.y;
  const h = 0.28;
  for (const it of items) {
    const w = Math.min(b.w, textW(it.text, it.size ?? size, false, it.font) + 0.26);
    if (cx > b.x && cx + w > b.x + b.w) { cx = b.x; cy += h + gap; }
    if (slide) pill(x, slide, it.text, { x: cx, y: cy }, { size: it.size ?? size, fill: it.fill, color: it.color, font: it.font, maxW: b.w });
    cx += w + gap;
  }
  return items.length ? cy - b.y + h : 0;
}

/** An icon for PowerPoint, as PNG (pptxgenjs image data). */
const iconPng = (x: Ctx, name: string, color = '#FFFFFF') => x.raster.icon(iconSvg(name, color, 96, 2.2));
async function icon(x: Ctx, slide: Slide, name: string, b: Box, color = '#FFFFFF') {
  slide.addImage({ data: await iconPng(x, name, color), ...b });
}
/** A coloured disc with a white icon in it. */
async function badge(x: Ctx, slide: Slide, name: string, at: { x: number; y: number }, d: number, color: string) {
  disc(x, slide, at.x + d / 2, at.y + d / 2, d, color);
  await icon(x, slide, name, { x: at.x + d * 0.26, y: at.y + d * 0.26, w: d * 0.48, h: d * 0.48 });
}
/** A native shape, so table headers and key statements stay editable. */
function panel(x: Ctx, slide: Slide, box: Box, fill = C.navy, radius = 0.1) {
  card(x, slide, box, { fill, line: fill, radius, shadow: false });
}
/** A soft panel where a picture can go (see placeDeckImage). It is named, so the picture finds its place, and sits on the slide being made. */
async function imageSlot(x: Ctx, slide: Slide, o: { id: string; box: Box; prompt: string; alt: string }) {
  const name = slotShapeName(o.id), { w, h } = o.box;
  slide.addImage({ data: await x.raster.placeholder(w, h, slotRadius(w, h)), ...o.box, objectName: name, altText: 'Decorative placeholder for a picture' });
  x.slots.push({ slot_id: o.id, slide_number: x.count, shape_name: name, width_px: Math.round(w * SLOT_DPI), height_px: Math.round(h * SLOT_DPI), suggested_prompt: o.prompt, alt_text: o.alt });
}

// ---------------------------------------------------------------------------------------------------------------
// The deck and its content slides

async function newDeck(footer: string, raster: Raster, font: string, lang: string): Promise<PptxGenJS> {
  const Pptx = (await import('pptxgenjs')).default;
  const pptx = new Pptx();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Reimagination Studio';
  pptx.defineSlideMaster({
    title: 'STUDIO',
    background: { data: await raster.artwork('content') },
    objects: [{ text: { text: line(footer, 10, 8).text, options: { x: M, y: H - 0.38, w: 10, h: 0.22, fontFace: font, lang, fontSize: line(footer, 10, 8).size, color: C.faint, margin: 0 } } }],
    slideNumber: { x: W - M - 0.5, y: H - 0.38, w: 0.5, h: 0.22, fontFace: font, lang, fontSize: 8, color: C.faint, align: 'right', margin: 0 },
  });
  return pptx;
}
const contentSlide = (x: Ctx) => addSlide(x, { masterName: 'STUDIO' });
/** Speaker notes, in the decks that have them. */
function talk(x: Ctx, slide: Slide, text: string) {
  if (!x.talk || !text) return;
  slide.addNotes(text);
  notesOf.set(slide, `${notesOf.get(slide) ?? ''}\n${text}`);
}
/** What each slide's notes say so far, so that text shortened on a slide is only repeated in full when the notes do not already say it. */
const notesOf = new WeakMap<Slide, string>();
function notes(x: Ctx, slide: Slide, key: DeckNote, extra?: string) {
  talk(x, slide, [x.story?.notes?.[key], extra].filter(Boolean).join('\n\n'));
}
/** Eyebrow, a title and an optional subtitle; returns where the content starts. `w` narrows the title for a picture beside it. */
function header(x: Ctx, slide: Slide, eyebrow: string, title: string, sub?: string, w = CW): number {
  txt(slide, eyebrow.toLocaleUpperCase(x.locale), { x: M, y: 0.42, w, h: 0.24, size: 10, bold: true, color: C.eyebrow, charSpacing: 1.5 });
  // One line when it fits; a long title takes two lines rather than lose its end, and what follows moves down.
  const tf = linesOf(title, w, 20, true) <= 1 ? fit(title, w, 1, 31, 20, true) : fit(title, w, 2, 22, 16, true);
  const tl = Math.max(1, Math.min(2, linesOf(tf.text, w, tf.size, true)));
  const titleH = tl === 1 ? 0.56 : lineH(tf.size, 2) + 0.08, extra = titleH - 0.56;
  txt(slide, tf.text, { x: M, y: 0.68, w, h: titleH, size: tf.size, bold: true, color: C.ink, valign: 'middle' });
  if (!sub) return 1.5 + extra;
  const sf = fit(sub, CW, 2, 13, 11);
  const lines = linesOf(sf.text, CW, sf.size);
  txt(slide, sf.text, { x: M, y: 1.28 + extra, w: CW, h: lineH(sf.size, lines), size: sf.size, color: C.muted });
  return 1.36 + extra + lineH(sf.size, lines) + 0.22;
}

// ---------------------------------------------------------------------------------------------------------------
// Diagrams: native, editable shapes, laid out to fill their frame

/** Draw a diagram inside a box. A diagram nobody has arranged is laid out for the box's shape; the agent's is drawn skill by skill. */
async function drawDiagram(x: Ctx, slide: Slide, d: Diagram, area: Box, agent = false) {
  const words: DiagramText = agent
    ? { ...x.words, skills: skillInfo(x.w), marks: toolMarks(x.w), markLabel: { app: x.t('diagram.app'), form: x.t('diagram.form') } }
    : x.words;
  const p = place(d, words, d.grid ? undefined : area.w / area.h);
  const s = Math.min(area.w / p.width, area.h / p.height);
  const ox = area.x + (area.w - p.width * s) / 2, oy = area.y + (area.h - p.height * s) / 2;
  const X = (v: number) => ox + (v - p.minX) * s, Y = (v: number) => oy + (v - p.minY) * s;
  const pt = (px: number, min: number, max: number) => Math.max(min, Math.min(max, px * s * 72));
  const pptx = x.pptx;

  for (const f of p.frames) {
    const h = f.h * s;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: X(f.x), y: Y(f.y), w: f.w * s, h, rectRadius: Math.min(h / 2, 16 * s),
      fill: { color: strip(FRAME_STYLE.fill) }, line: { color: strip(FRAME_STYLE.stroke), width: 0.9, dashType: 'dash', transparency: 45 },
    });
  }
  for (const r of p.routes) {
    const color = r.back ? C.muted : C.action;
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i], b = r.points[i + 1];
      slide.addShape(pptx.ShapeType.line, {
        x: X(Math.min(a.x, b.x)), y: Y(Math.min(a.y, b.y)), w: Math.abs(b.x - a.x) * s, h: Math.abs(b.y - a.y) * s,
        flipH: b.x < a.x, flipV: b.y < a.y,
        line: { color, width: r.back ? 0.9 : 1.15, ...(r.back ? { dashType: 'dash' as const } : {}), ...(i === r.points.length - 2 ? { endArrowType: 'triangle' as const } : {}) },
      });
    }
  }
  const labelPt = pt(10.5, 6.5, 9);
  // Skill titles over the lines that pass behind them.
  const framePt = pt(10.5, 6, 9);
  for (const f of p.frames) {
    const t = frameTitle(f);
    // The pill grows to the whole title when the frame has the room (the layout sizes it for the studio's font, not the slide's).
    const full = `\u2726 ${f.title}`;
    const pillW = Math.min((f.w - 16) * s, Math.max(t.w * s, textW(full, framePt, true) + 16 / 72));
    const title = line(full, pillW - 12 * s, framePt, true);
    const box = { x: X(t.x), y: Y(t.y), w: pillW, h: t.h * s };
    slide.addText(title.text, {
      shape: pptx.ShapeType.roundRect, rectRadius: (t.h * s) / 2, ...box,
      fill: { color: strip(FRAME_STYLE.fill) }, line: { color: strip(FRAME_STYLE.fill), width: 0 },
      fontSize: title.size, bold: true, color: strip(FRAME_STYLE.text), fontFace: x.font, lang: x.lang, margin: 0, align: 'center', valign: 'middle', wrap: false,
    });
    drawn(slide, [title.text], box);
  }
  for (const r of p.routes) {
    if (!r.labelAt || !r.short) continue;
    const w = (emWidth(r.short) * labelPt + 10) / 72, h = (labelPt + 5) / 72;
    const box = { x: X(r.labelAt.x) - w / 2, y: Y(r.labelAt.y) - h / 2, w, h };
    slide.addText(shortened(r.short, r.label ?? r.short), {
      shape: pptx.ShapeType.roundRect, rectRadius: h / 2, ...box,
      fill: { color: C.white }, line: { color: C.line, width: 0.5 }, fontSize: labelPt, color: C.muted, fontFace: x.font, lang: x.lang, align: 'center', valign: 'middle', margin: 0,
    });
    drawn(slide, [r.short], box);
  }
  const labelSize = pt(13.5, 7.5, 12), chipSize = Math.max(6, labelSize - 2), toolSize = Math.max(6, labelSize - 1.5);
  for (const n of p.nodes) {
    const st = KIND_STYLE[n.kind] ?? KIND_STYLE.step;
    const bx = X(n.x), by = Y(n.y), w = NODE_W * s, h = NODE_H * s;
    const accent = strip(st.accent);
    const shape = n.kind === 'decision' ? pptx.ShapeType.hexagon : n.kind === 'file' ? pptx.ShapeType.snip1Rect : pptx.ShapeType.roundRect;
    slide.addShape(shape, {
      x: bx, y: by, w, h, fill: { color: strip(st.tint) }, line: { color: accent, width: 1 },
      ...(shape === pptx.ShapeType.roundRect ? { rectRadius: n.kind === 'user' ? h / 2 : Math.min(h / 2, 14 * s) } : {}),
    });
    const bubble = 30 * s, ix = bx + 13 * s, iy = by + h / 2 - bubble / 2;
    slide.addShape(pptx.ShapeType.ellipse, { x: ix, y: iy, w: bubble, h: bubble, fill: { color: accent }, line: { color: accent, width: 0 } });
    slide.addImage({ data: await iconPng(x, iconFor(n)), x: ix + bubble * 0.22, y: iy + bubble * 0.22, w: bubble * 0.56, h: bubble * 0.56 });
    const tw = w - (52 + (n.kind === 'user' ? 24 : n.kind === 'decision' ? 18 : 10)) * s;
    // The caption stops short of the badges for the form and MCP App a tool opens.
    const pills = markPills(n, words);
    const chipW = pills.length ? (pills[0].x - n.x - 56) * s : tw;
    // As many label lines as the box holds under its caption (and tool name); capitals are wide, so one caption line. A long
    // label is drawn a little smaller before anything is shortened.
    const rowH = (size: number) => (size * 1.33 * 0.92) / 72;
    const room = (size: number) => Math.max(1, Math.min(3, Math.floor((h - 4 * s - rowH(chipSize) - (n.tool ? rowH(toolSize) : 0)) / rowH(size))));
    let labelPtNode = labelSize;
    while (labelPtNode - 0.5 >= Math.max(6, labelSize * 0.8) && linesOf(n.label, tw, labelPtNode) > room(labelPtNode)) labelPtNode -= 0.5;
    const upper = n.chip.toLocaleUpperCase(x.locale);
    const chipRoom = chipW - (0.5 * [...n.chip].length) / 72;
    // Capitals are wide: a caption that does not fit in capitals tries its own case before anything is shortened.
    let chip = line(upper, chipRoom, chipSize, true);
    if (chip.text !== upper && linesOf(n.chip, chipRoom, Math.max(6, chipSize * 0.75), true) <= 1) chip = line(n.chip, chipRoom, chipSize, true);
    const label = keep(n.label, tw, labelPtNode, room(labelPtNode)).text;
    const tool = n.tool ? monoLine(n.tool, tw, toolSize) : undefined;
    const runs: PptxGenJS.TextProps[] = [
      { text: chip.text, options: { fontSize: chip.size, bold: true, color: accent, charSpacing: 0.5, breakLine: true } },
      { text: label, options: { fontSize: labelPtNode, color: strip(st.text), breakLine: Boolean(tool) } },
      ...(tool ? [{ text: tool.text, options: { fontSize: tool.size, color: accent, fontFace: 'Consolas' } }] : []),
    ];
    const textBox = { x: bx + 50 * s, y: by + 2 * s, w: tw, h: h - 4 * s };
    slide.addText(runs, { ...textBox, valign: 'middle', margin: 0, fontFace: x.font, lang: x.lang, lineSpacingMultiple: 0.92 });
    drawn(slide, [chip.text, label, tool?.text ?? ''], textBox);
    const pillPt = pt(9.5, 5.5, 8);
    for (const m of pills) {
      const solid = m.kind === 'app' && !m.suggested;
      slide.addText(m.text, {
        shape: pptx.ShapeType.roundRect, rectRadius: (MARK_H * s) / 2, x: X(m.x), y: Y(m.y), w: m.w * s, h: MARK_H * s,
        fill: { color: solid ? C.action : C.white }, line: { color: m.kind === 'app' ? C.action : C.muted, width: 0.75, ...(m.suggested ? { dashType: 'dash' as const } : {}) },
        fontSize: pillPt, bold: true, color: solid ? C.white : C.link, fontFace: x.font, lang: x.lang, align: 'center', valign: 'middle', margin: 0, wrap: false,
      });
    }
    for (const tag of returnTags(n, words)) {
      const clipped = tag.text.endsWith('…');
      const tagText = line(clipped ? shortened(tag.text, tag.title) : tag.text, tag.w * s - 6 / 72, Math.max(6, labelPt - 0.5));
      if (tagText.text !== tag.text) shortened(tagText.text, tag.title);
      const box = { x: X(tag.x), y: Y(tag.y), w: tag.w * s, h: TAG_H * s };
      slide.addText(tagText.text, {
        shape: pptx.ShapeType.roundRect, rectRadius: (TAG_H * s) / 2, ...box,
        fill: { color: C.white }, line: { color: C.muted, width: 0.75, dashType: 'dash' }, fontSize: tagText.size, color: C.muted,
        fontFace: x.font, lang: x.lang, align: 'center', valign: 'middle', margin: 0, wrap: false,
      });
      drawn(slide, [tagText.text], box);
    }
  }
}

/** The figures beside a diagram: how much work, how many hand-offs and loops today; what the agent does with it. */
function diagramStats(d: Diagram, agent: boolean): { value: number; label: Key }[] {
  const order = new Map(d.nodes.map((n, i) => [n.id, i]));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const count = (...kinds: NodeKind[]) => d.nodes.filter((n) => kinds.includes(n.kind)).length;
  const loops = d.edges.filter((e) => (order.get(e.from) ?? 0) > (order.get(e.to) ?? 0)).length;
  if (agent) {
    return [
      { value: count('skill', 'workiq', 'mcp', 'connector'), label: 'deck.stat.agentSteps' },
      { value: count('workiq'), label: 'deck.stat.workiq' },
      { value: count('mcp', 'connector'), label: 'deck.stat.systems' },
      { value: count('user', 'decision'), label: 'deck.stat.decide' },
    ];
  }
  const work: NodeKind[] = ['step', 'user', 'decision', 'system'];
  const handoffs = d.edges.filter((e) => {
    const a = byId.get(e.from), b = byId.get(e.to);
    return a && b && work.includes(a.kind) && work.includes(b.kind) && a.lane !== b.lane;
  }).length;
  const owners = new Set(d.nodes.filter((n) => work.includes(n.kind)).map((n) => d.lanes.find((l) => l.id === n.lane)?.label ?? n.lane)).size;
  return [
    { value: count('step', 'user', 'decision', 'system'), label: 'deck.stat.steps' },
    { value: handoffs, label: 'deck.stat.handoffs' },
    { value: owners, label: 'deck.stat.owners' },
    { value: loops, label: 'deck.stat.loops' },
  ];
}

/** Above the agent's picture: the KPIs it moves, each with the way it should go, and the goals those KPIs serve. */
function impactRow(x: Ctx, s: Slide, b: { x: number; y: number; w: number }) {
  const { t, c, r } = x;
  if (!c || !r) return false;
  const kpis = c.outcomes.flatMap((o, i) => { const d = r.outcomes[i]?.delta; return d ? [`${o.name} ${d > 0 ? '↑' : '↓'}`] : []; });
  const goals = x.priced ? pillars(r).map((p) => ({ text: t(goalKey[p.goal]), ...TONE.info })) : [];
  if (!kpis.length && !goals.length) return false;
  const size = 8.5, h = 0.26, gap = 0.08;
  const label = (key: Key) => t(key).toLocaleUpperCase(x.locale);
  const labelW = (text: string) => textW(text, 7.5, true) + text.length * 0.03 + 0.12;
  const kpiLabel = label('deck.kpisImpacted'), valueLabel = label('deck.valueBenefit');
  const goalsW = goals.length ? labelW(valueLabel) + goals.reduce((n, g) => n + textW(g.text, size) + 0.26 + gap, 0) : 0;
  const headLabel = (text: string, at: number) => txt(s, text, { x: at, y: b.y, w: labelW(text), h, size: 7.5, bold: true, color: C.eyebrow, charSpacing: 2, valign: 'middle', wrap: false });
  if (kpis.length) {
    headLabel(kpiLabel, b.x);
    let cx = b.x + labelW(kpiLabel);
    const limit = b.x + b.w - goalsW - (goalsW ? 0.25 : 0);
    // Whole KPIs while they fit; the first is always shown, drawn smaller if it must be.
    for (const [i, text] of kpis.entries()) {
      if (i > 0 && cx + textW(text, size) + 0.26 > limit) break;
      cx += pill(x, s, text, { x: cx, y: b.y }, { size, fill: C.white, color: C.link, line: C.line, h, maxW: limit - cx }) + gap;
    }
  }
  if (goals.length) {
    let cx = b.x + b.w - goalsW;
    headLabel(valueLabel, cx);
    cx += labelW(valueLabel);
    for (const g of goals) cx += pill(x, s, g.text, { x: cx, y: b.y }, { size, fill: g.fill, color: g.color, bold: true, h }) + gap;
  }
  return true;
}

/** A diagram on a white frame with a side bar: what it shows, the figures, the points to make and the legend. */
async function diagramSlide(x: Ctx, d: Diagram, kind: 'today' | 'agent', o: { eyebrow: string; title: string; points: string[]; facts?: string; diagnosis?: boolean }) {
  const s = contentSlide(x);
  const frame = { x: 3.05, y: 0.34, w: W - 3.05 - 0.32, h: 6.66 };
  card(x, s, frame, { radius: 0.18 });
  // On the agent's slide, the KPIs it moves and the goals they serve stand above the picture, and what the redesign does about
  // today's problems below it.
  const above = kind === 'agent' && impactRow(x, s, { x: frame.x + 0.26, y: frame.y + 0.2, w: frame.w - 0.52 }) ? 0.4 : 0;
  const below = kind === 'agent' && o.diagnosis && diagnosisItems(x).length ? DIAGNOSIS_H : 0;
  await drawDiagram(x, s, d, { x: frame.x + 0.22, y: frame.y + 0.24 + above, w: frame.w - 0.44, h: frame.h - 0.48 - above - below }, kind === 'agent');
  if (below) diagnosisStrip(x, s, { x: frame.x + 0.26, y: frame.y + frame.h - below - 0.12, w: frame.w - 0.52, h: below });

  const sx = 0.45, sw = 2.38, tile = (sw - 0.1) / 2;
  let y = 0.5;
  txt(s, o.eyebrow.toLocaleUpperCase(x.locale), { x: sx, y, w: sw, h: 0.24, size: 10, bold: true, color: C.eyebrow, charSpacing: 1, fitW: sw - 0.3 });
  y += 0.32;
  const tf = fit(o.title, sw, 3, 22, 16, true);
  const tl = linesOf(tf.text, sw, tf.size, true);
  txt(s, tf.text, { x: sx, y, w: sw, h: lineH(tf.size, tl), size: tf.size, bold: true, color: C.navy });
  y += lineH(tf.size, tl) + 0.22;

  const stats = diagramStats(d, kind === 'agent');
  stats.forEach((st, i) => {
    const bx = sx + (i % 2) * (tile + 0.1), by = y + Math.floor(i / 2) * 0.84;
    panel(x, s, { x: bx, y: by, w: tile, h: 0.74 }, C.wash);
    txt(s, num(st.value, 0, x.locale), { x: bx + 0.13, y: by + 0.06, w: tile - 0.2, h: 0.38, size: 19, bold: true, color: C.navy });
    txt(s, x.t(st.label, { count: st.value }), { x: bx + 0.13, y: by + 0.44, w: tile - 0.2, h: 0.24, size: 8.5, color: C.muted, fitW: tile - 0.2 });
  });
  y += 1.74;
  if (o.facts) {
    const fl = linesOf(o.facts, sw, 10.5);
    txt(s, o.facts, { x: sx, y, w: sw, h: lineH(10.5, fl), size: 10.5, bold: true, color: C.ink });
    y += lineH(10.5, fl) + 0.16;
  }
  // The legend takes the bottom of the side bar; the points fill the space above it.
  const kinds = (Object.keys(KIND_STYLE) as NodeKind[]).filter((k) => d.nodes.some((n) => n.kind === k));
  // Three to a row when every name fits, so the points keep more room.
  const cols = kinds.every((k) => textW(x.t(`diagram.kind.${k}`), 8) <= (sw - 0.2) / 3 - 0.22) ? 3 : 2;
  const cellW = (sw - 0.1 * (cols - 1)) / cols;
  // Then a line for each badge the agent's tools show: the forms and the MCP Apps.
  const marks = kind === 'agent' ? toolMarks(x.w) : {};
  const shown = d.nodes.flatMap((n) => (n.tool && marks[n.tool] ? [marks[n.tool]] : []));
  const badges = [
    ...(shown.some((m) => m.form) ? [{ text: x.t('diagram.form'), label: x.t('tools.legendForm'), solid: false, color: C.link, line: C.muted }] : []),
    ...(shown.some((m) => m.app) ? [{ text: x.t('diagram.app'), label: x.t('tools.legendApp'), solid: true, color: C.white, line: C.action }] : []),
  ];
  const kindRows = Math.ceil(kinds.length / cols);
  const legendTop = H - 0.55 - (kindRows + badges.length) * 0.26;
  if (o.points.length) {
    // Each point is its own paragraph after a bullet indent; shrink, then drop points from the end, to keep clear of the legend.
    const room = legendTop - y - 0.16, bw = sw - 0.2;
    const heightAt = (size: number, pts: string[]) => pts.reduce((h, p) => h + (size * 1.3 * linesOf(p, bw, size)) / 72, 0) + ((pts.length - 1) * 5) / 72;
    let pts = o.points, size = 11;
    for (;;) {
      while (size > 8.5 && heightAt(size, pts) > room) size -= 0.5;
      if (heightAt(size, pts) <= room || pts.length === 1) break;
      pts = pts.slice(0, -1);
      size = 11;
    }
    s.addText(pts.map((p, i) => ({ text: p, options: { bullet: { indent: 12 }, breakLine: i < pts.length - 1, paraSpaceAfter: 5 } })),
      { x: sx, y, w: sw, h: Math.max(0.5, room), fontFace: x.font, lang: x.lang, fontSize: size, color: C.body, valign: 'top', margin: 0 });
  }
  kinds.forEach((k, i) => {
    const lx = sx + (i % cols) * (cellW + 0.1), ly = legendTop + Math.floor(i / cols) * 0.26;
    s.addShape(x.pptx.ShapeType.roundRect, { x: lx, y: ly + 0.05, w: 0.14, h: 0.14, rectRadius: 0.03, fill: { color: strip(KIND_STYLE[k].tint) }, line: { color: strip(KIND_STYLE[k].accent), width: 1 } });
    txt(s, x.t(`diagram.kind.${k}`), { x: lx + 0.2, y: ly + 0.02, w: cellW - 0.2, h: 0.2, size: 8, color: C.muted, fitW: cellW - 0.2 });
  });
  badges.forEach((b, i) => {
    const ly = legendTop + (kindRows + i) * 0.26, bw = Math.max(0.3, textW(b.text, 7) + 0.12);
    s.addText(b.text, {
      shape: x.pptx.ShapeType.roundRect, rectRadius: 0.08, x: sx, y: ly + 0.04, w: bw, h: 0.16,
      fill: { color: b.solid ? C.action : C.white }, line: { color: b.line, width: 0.75 }, fontSize: 7, bold: true, color: b.color, fontFace: x.font, lang: x.lang, align: 'center', valign: 'middle', margin: 0, wrap: false,
    });
    txt(s, b.label, { x: sx + bw + 0.08, y: ly + 0.02, w: sw - bw - 0.08, h: 0.2, size: 8, color: C.muted, fitW: sw - bw - 0.1 });
  });
  return s;
}

/** The height of the diagnosis below the agent's diagram. */
const DIAGNOSIS_H = 1.42;
/** The order the redesigns are shown in: what goes first, then what the agent takes on, then what stays with people. */
const REDESIGN_ORDER = ['remove', 'prevent', 'delegate', 'prepare', 'control', 'keep'];
const REDESIGN_TINT: Record<string, { fill: string; color: string }> = {
  remove: TONE.plain, prevent: TONE.plain, delegate: TONE.info, prepare: TONE.info, control: TONE.warn, keep: TONE.plain,
};
/** The problems the diagnosis found, those the redesign removes or prevents first; four at most. */
const diagnosisItems = (x: Ctx) => [...(x.w.diagnosis?.problems ?? [])]
  .sort((a, b) => REDESIGN_ORDER.indexOf(a.redesign) - REDESIGN_ORDER.indexOf(b.redesign))
  .slice(0, 4);

/**
 * How the process is reimagined, under the agent's diagram: for each problem in today's process (waste, a bottleneck, rework,
 * variation), what the redesign does about it, in the diagnosis's own plain words. The full diagnosis is in the slide's notes.
 */
function diagnosisStrip(x: Ctx, s: Slide, b: Box) {
  const items = diagnosisItems(x);
  if (!items.length) return;
  txt(s, x.t('deck.diagnosisTitle').toLocaleUpperCase(x.locale), { x: b.x, y: b.y, w: b.w, h: 0.22, size: 8.5, bold: true, color: C.eyebrow, charSpacing: 2 });
  const n = items.length, gap = 0.14, cw = (b.w - gap * (n - 1)) / n, top = b.y + 0.27, ch = b.h - 0.27, iw = cw - 0.22;
  items.forEach((p, i) => {
    const bx = b.x + i * (cw + gap);
    card(x, s, { x: bx, y: top, w: cw, h: ch }, { fill: C.wash, radius: 0.08, shadow: false });
    const tint = REDESIGN_TINT[p.redesign] ?? REDESIGN_TINT.keep;
    const tag = line(x.t(`diagnosis.redesign.${p.redesign}` as Key), iw - 0.16, 7.5, true);
    const tw = Math.min(iw, textW(tag.text, tag.size, true) + 0.18);
    s.addText(tag.text, {
      shape: x.pptx.ShapeType.roundRect, rectRadius: 0.06, x: bx + 0.11, y: top + 0.09, w: tw, h: 0.19,
      fill: { color: tint.fill }, line: { color: tint.fill, width: 0 }, fontSize: tag.size, bold: true, color: tint.color, fontFace: x.font, lang: x.lang, align: 'center', valign: 'middle', margin: 0, wrap: false,
    });
    drawn(s, [tag.text], { x: bx + 0.11, y: top + 0.09, w: tw, h: 0.19 });
    const title = fit(p.title, iw, 2, 9, 8, true);
    const titleLines = linesOf(title.text, iw, title.size, true);
    txt(s, title.text, { x: bx + 0.11, y: top + 0.33, w: iw, h: lineH(title.size, titleLines), size: title.size, bold: true, color: C.navy });
    const change = fitBox(p.change, iw, ch - 0.42 - lineH(title.size, titleLines), 8, 7);
    txt(s, change.text, { x: bx + 0.11, y: top + 0.36 + lineH(title.size, titleLines), w: iw, h: lineH(change.size, change.lines), size: change.size, color: C.body });
  });
}

/** The whole diagnosis in the agent slide's notes: each problem, how firmly the evidence shows it, what changes, what stays human and how it is kept. */
function diagnosisNotes(x: Ctx): string {
  const d = x.w.diagnosis;
  if (!d?.problems.length) return '';
  const { t } = x;
  return [
    `${t('diagnosis.outcome')}: ${d.outcome}`,
    ...d.problems.map((p) => `- ${p.title} (${t(`diagnosis.kind.${p.kind === 'late-defect' ? 'lateDefect' : p.kind}` as Key)}; ${t(`diagnosis.evidence.${p.evidence.class}` as Key)}): ${t(`diagnosis.redesign.${p.redesign}` as Key)}. ${p.change}`),
    d.human.length ? `${t('diagnosis.human')}: ${d.human.join('; ')}` : '',
    d.controls.length ? `${t('diagnosis.controls')}: ${d.controls.join('; ')}` : '',
  ].filter(Boolean).join('\n');
}

// ---------------------------------------------------------------------------------------------------------------
// Cover, what we heard, the headline outcome

type Headline = PilotKpi & { targetBasis?: string };

/** Keep the agreed pilot row intact: its baseline and target may have been corrected since the case was modelled. */
function headline(x: Ctx): Headline | undefined {
  const pilot = x.w.pilot ?? (x.pack?.pilotDraft ? undefined : x.pack?.pilot);
  const agreed = pilot?.kpis.find((k) => k.name.trim());
  if (agreed) return agreed;
  const lead = x.r?.headline;
  if (lead && x.f) return {
    name: lead.name,
    ...(lead.baseline.value !== null ? { baseline: kpi(lead.baseline.value, lead.unit, x.f), source: x.t(`case.basis.${lead.baseline.basis}`) } : {}),
    ...(lead.target.value !== null ? { target: kpi(lead.target.value, lead.unit, x.f), targetBasis: x.t(`case.basis.${lead.target.basis}`) } : {}),
  };
  const goal = x.w.brief?.measures?.find((m) => m.name.trim());
  if (goal) return { name: goal.name, baseline: goal.today, target: goal.target, source: x.t('case.basis.input'), targetBasis: goal.by };
  return x.pack?.pilot?.kpis[0];
}

/** Turn the translated action into a question, not an instruction to approve. */
function question({ locale }: Ctx, action: string): string {
  const mark = locale === 'ar-AE' ? '؟' : /^(zh|ja)-/.test(locale) ? '？' : locale === 'fr-FR' ? '\u00a0?' : '?';
  return `${locale === 'es-ES' ? '¿' : ''}${action}${mark}`;
}

/** A target is never a result. Only a reported result changes the question for the sponsor. */
function decisionAction(x: Ctx, measure?: Headline): string {
  const { t } = x;
  if (measure?.actual?.trim()) return [t('pack.decision.scale'), t('pack.decision.extend'), t('pack.decision.stop')].join('  /  ');
  if (!measure) return t('pack.optionsTitle');
  if (!measure.baseline || !measure.target) return t('pack.metricsTitle');
  return x.w.pilot?.agreed_at ? t('deck.next3Title') : question(x, t('deck.next2Title'));
}

/** The headline comparison on the proposal and in the sponsor's workshop, including unknowns. */
function comparison(x: Ctx, s: Slide, b: Box, m: Headline) {
  const { t } = x;
  const items = [
    { label: t(m.source ? 'pack.col.baseline' : 'pack.today'), value: m.baseline, detail: m.source },
    { label: t('pack.col.target'), value: m.target, detail: m.targetBasis },
    { label: t('pack.col.actual'), value: m.actual?.trim() },
  ];
  const w = b.w / items.length, tw = w - 0.36;
  panel(x, s, b, C.wash);
  items.forEach(({ label, value, detail }, i) => {
    const bx = b.x + i * w;
    if (i) s.addShape(x.pptx.ShapeType.line, { x: bx, y: b.y + 0.15, w: 0, h: b.h - 0.3, line: { color: C.line, width: 1 } });
    txt(s, label, { x: bx + 0.18, y: b.y + 0.12, w: tw, h: 0.22, size: 11, bold: true, color: C.muted, fitW: tw });
    const canShowBasis = Boolean(value && detail);
    const vh = b.h - (canShowBasis ? 0.74 : 0.51);
    const fig = fitBox(value || t(i === 2 ? 'pack.verdict.notMeasured' : 'pack.toConfirm'), tw, vh, value ? 28 : 14, 11, true);
    txt(s, fig.text, { x: bx + 0.18, y: b.y + 0.38, w: tw, h: vh, size: fig.size, bold: true, color: !value ? C.muted : i === 1 ? C.link : C.ink, valign: 'middle' });
    if (value && detail) txt(s, detail, { x: bx + 0.18, y: b.y + b.h - 0.31, w: tw, h: 0.22, size: 10, color: C.muted, fitW: tw });
  });
}

async function coverSlide(x: Ctx, logo: string | null) {
  const { t, c, locale } = x;
  const s = addSlide(x);
  s.background = { data: await x.raster.artwork('cover') };
  if (x.imageSlots) {
    const { customer, process } = x.w.context;
    await imageSlot(x, s, {
      id: 'hero', box: { x: 8.95, y: 0.85, w: 3.85, h: 5.6 },
      prompt: `Editorial photograph for ${customer}: a calm, modern operations floor where a small team reviews a finished pack for ${process}; natural light, no text, no logos, no recognisable faces.`,
      alt: 'A calm, modern operations floor where a small team reviews a finished pack.',
    });
  }
  const w = x.imageSlots ? 7.95 : CW;
  const inset = logo ? 0.8 : 0;
  if (logo) s.addImage({ data: logo, x: M, y: 0.54, w: 0.62, h: 0.62 });
  const byline = `REIMAGINATION STUDIO   |   ${x.w.context.customer.toLocaleUpperCase(locale)}${isPreWorkshop(x.w) ? `   |   ${t('tools.labelDemo')}` : ''}`;
  txt(s, byline, { x: M + inset, y: 0.7, w: w - inset, h: 0.3, size: 11, bold: true, color: C.eyebrow, charSpacing: 1.5, fitW: Math.max(2, w - inset - byline.length * 1.5 / 72) });
  const lead = headline(x);
  const title = fitBox(x.story?.title || x.w.context.process, w, 1.77, 42, 26, true);
  const th = lineH(title.size, title.lines);
  const y = lead ? 1.27 : 1.85;
  txt(s, title.text, { x: M, y, w, h: th, size: title.size, bold: true, color: C.ink, lineSpacingMultiple: 0.95 });
  const subtitle = x.story?.subtitle || x.w.brief?.outcome || c?.headline || firstSentence(x.w.summary?.headline);
  if (subtitle) {
    const sy = y + th + 0.16;
    const sf = fitBox(subtitle, w, (lead ? 3.78 : 5.35) - sy, 17, 12);
    txt(s, sf.text, { x: M, y: sy, w, h: lineH(sf.size, sf.lines), size: sf.size, color: C.body });
  }
  if (lead) {
    txt(s, lead.name, { x: M, y: 3.88, w, h: 0.34, size: 16, bold: true, color: C.ink, fitW: w });
    comparison(x, s, { x: M, y: 4.27, w, h: 1.34 }, lead);
  }
  const ask = `${t('pack.decision.eyebrow')}: ${decisionAction(x, lead)}`;
  const af = fitBox(ask, w - 0.4, 0.51, 16, 11, true);
  panel(x, s, { x: M, y: 5.82, w, h: 0.63 }, C.action);
  txt(s, af.text, { x: M + 0.2, y: 5.82, w: w - 0.4, h: 0.63, size: af.size, bold: true, color: C.white, valign: 'middle' });
  txt(s, `${x.w.context.process}  ·  ${new Date().toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}`, { x: M, y: 6.75, w, h: 0.3, size: 11, color: C.muted, fitW: w });
  notes(x, s, 'cover', x.audience ? `Audience: ${x.audience}` : undefined);
}

/** The list beside a part's opening slide, such as a workshop's agenda: its title, then rows each with an optional time and tag. */
export type SectionList = { title: string; rows: { time?: string; text: string; tag?: string }[] };
/**
 * The slide that opens a part of the one deck, on the cover's artwork: the part's name (a workshop's in two lines, its name in colour),
 * what it is for and when; beside it, a workshop's agenda.
 */
async function sectionSlide(x: Ctx, o: { title: string; purpose?: string; when?: string; list?: SectionList }): Promise<Slide> {
  const s = addSlide(x);
  s.background = { data: await x.raster.artwork('cover') };
  const lw = o.list ? 5.35 : 8;
  // The organisation's name above the part's (the cover says whose studio); its letter spacing counted, so that it stays on one line.
  const eyebrow = x.w.context.customer.toLocaleUpperCase(x.locale);
  txt(s, eyebrow, { x: 0.6, y: 1.42, w: lw, h: 0.3, size: 11, bold: true, color: C.eyebrow, charSpacing: 4, fitW: Math.max(1.5, lw - eyebrow.length * 4 / 72) });
  // "Workshop 1 · Discovery" as two lines; the size at which every line fits in three lines or fewer.
  const parts = o.title.split(' · ').map((p) => p.trim()).filter(Boolean);
  let size = 44;
  while (size > 26 && parts.reduce((n, p) => n + linesOf(p, lw, size, true), 0) > 3) size -= 2;
  const lines = parts.reduce((n, p) => n + linesOf(p, lw, size, true), 0);
  const runs: PptxGenJS.TextProps[] = parts.map((p, i) => ({ text: p, options: { color: i && i === parts.length - 1 ? C.link : C.ink, breakLine: i < parts.length - 1 } }));
  let y = 1.9;
  s.addText(runs, { x: 0.6, y, w: lw, h: lineH(size, lines), fontFace: x.font, lang: x.lang, fontSize: size, bold: true, margin: 0, valign: 'top', lineSpacingMultiple: 0.95 });
  drawn(s, parts, { x: 0.6, y, w: lw, h: lineH(size, lines) });
  y += lineH(size, lines) + 0.3;
  if (o.purpose) {
    const pf = fit(o.purpose, lw - 0.2, 5, 17, 13);
    const pl = linesOf(pf.text, lw - 0.2, pf.size);
    txt(s, pf.text, { x: 0.6, y, w: lw - 0.2, h: lineH(pf.size, pl), size: pf.size, color: C.body });
    y += lineH(pf.size, pl) + 0.38;
  }
  if (o.when) pill(x, s, o.when, { x: 0.6, y }, { fill: C.white, color: C.ink, line: C.line, bold: true, size: 12, h: 0.44, maxW: lw });
  txt(s, x.w.context.process, { x: 0.6, y: 6.55, w: lw, h: 0.3, size: 11, color: C.muted, fitW: lw });
  if (o.list?.rows.length) {
    const cx = 6.35, cy = 0.85, cw = W - M - cx, ch = H - 0.65 - cy, n = o.list.rows.length;
    card(x, s, { x: cx, y: cy, w: cw, h: ch });
    txt(s, o.list.title.toLocaleUpperCase(x.locale), { x: cx + 0.4, y: cy + 0.36, w: cw - 0.8, h: 0.26, size: 10, bold: true, color: C.eyebrow, charSpacing: 2, fitW: cw - 0.8 });
    const top = cy + 0.86, rowH = Math.min(0.74, (cy + ch - 0.3 - top) / n);
    const tagW = Math.max(...o.list.rows.map((r) => (r.tag ? textW(r.tag, 10) + 0.3 : 0)));
    const timeW = o.list.rows.some((r) => r.time) ? 1.12 : 0;
    const textX = cx + 0.82 + timeW, itemW = cx + cw - 0.4 - (tagW ? tagW + 0.15 : 0) - textX;
    o.list.rows.forEach((r, i) => {
      const mid = top + i * rowH + rowH / 2;
      if (i < n - 1) s.addShape(x.pptx.ShapeType.line, { x: cx + 0.5, y: mid, w: 0, h: rowH, line: { color: C.track, width: 1.5 } });
      disc(x, s, cx + 0.5, mid, 0.22, C.action);
      if (r.time) txt(s, r.time, { x: cx + 0.78, y: mid - 0.15, w: timeW, h: 0.3, size: 10.5, color: C.muted, valign: 'middle', fitW: timeW - 0.06 });
      const tf = fit(r.text, itemW, 2, 13.5, 10.5, true);
      txt(s, tf.text, { x: textX, y: mid - rowH / 2 + 0.04, w: itemW, h: rowH - 0.08, size: tf.size, bold: true, color: C.navy, valign: 'middle' });
      if (r.tag) pill(x, s, r.tag, { x: cx + cw - 0.4 - tagW, y: mid - 0.15 }, { ...TONE.info, size: 10, h: 0.3, maxW: tagW });
    });
  }
  return s;
}

async function heardSlide(x: Ctx) {
  const { t } = x;
  // Without a story, the analysis findings: "Topic (source): detail" becomes a short headline and its detail.
  const items = x.story?.heard?.length ? x.story.heard : (x.w.summary?.bullets ?? []).slice(0, 3).map((b) => {
    const topic = /^([^:]{3,70}):\s+(.+)$/s.exec(b);
    const head = topic ? topic[1].replace(/\s*\([^)]*\)\s*$/, '').trim() : firstSentence(b);
    return { headline: head, detail: topic ? topic[2] : b.slice(head.length).trim() || b } as DeckStory['heard'][number];
  });
  if (!items.length) return;
  const s = contentSlide(x);
  const example = isPreWorkshop(x.w);
  const top = header(x, s, example ? t('pack.toConfirm') : t('deck.heard'), x.story?.problem || (example ? x.w.context.process : t('deck.heardTitle')));
  const n = items.length, gap = 0.28, cw = (CW - gap * (n - 1)) / n, h = H - 0.75 - top - 0.35, iw = cw - 0.64;
  // One headline size and one detail size for every card: the largest that fits them all; quotes start on one line.
  const hs = Math.min(...items.map((it) => fit(it.headline, iw, 3, 18, 14, true).size));
  const quotes = items.map((it) => {
    if (!it.quote) return undefined;
    const f = fit(`“${it.quote}”`, cw - 0.84, 4, 12.5, 10.5);
    const qh = lineH(f.size, linesOf(f.text, cw - 0.84, f.size));
    return { f, qh, h: qh + (it.source ? 0.42 : 0.1) };
  });
  const quoteH = Math.max(0, ...quotes.map((q) => q?.h ?? 0));
  const quoteY = top + h - 0.26 - quoteH;
  const plans = items.map((it) => {
    const hf = fit(it.headline, iw, 3, hs, hs, true);
    const hl = linesOf(hf.text, iw, hs, true);
    const y = top + 1.0 + lineH(hs, hl) + 0.16;
    return { it, hf, hl, y, room: (it.quote ? quoteY - 0.02 : top + h - 0.3) - y };
  });
  const ds = Math.min(...plans.map((pl) => fitBox(pl.it.detail, iw, pl.room, 14, 10.5).size));
  for (let i = 0; i < n; i++) {
    const { it, hf, hl, y, room } = plans[i], bx = M + i * (cw + gap), accent = C.action;
    card(x, s, { x: bx, y: top, w: cw, h });
    await badge(x, s, example ? 'list-checks' : 'quote', { x: bx + 0.32, y: top + 0.32 }, 0.5, accent);
    txt(s, hf.text, { x: bx + 0.32, y: top + 1.0, w: iw, h: lineH(hs, hl), size: hs, bold: true, color: C.navy });
    const df = fitBox(it.detail, iw, room, ds, ds);
    txt(s, df.text, { x: bx + 0.32, y, w: iw, h: lineH(ds, df.lines), size: ds, color: C.body });
    const q = quotes[i];
    if (it.quote && q) {
      s.addShape(x.pptx.ShapeType.rect, { x: bx + 0.32, y: quoteY + 0.04, w: 0.05, h: q.qh, fill: { color: accent }, line: { color: accent, width: 0 } });
      txt(s, q.f.text, { x: bx + 0.5, y: quoteY, w: cw - 0.82, h: q.qh + 0.08, size: q.f.size, italic: true, color: C.ink });
      if (it.source) txt(s, `— ${it.source}`, { x: bx + 0.5, y: quoteY + q.qh + 0.14, w: cw - 0.82, h: 0.24, size: 9, color: C.muted, fitW: cw - 0.82 });
    }
  }
  txt(s, example ? t('pack.draft') : t('deck.fromEvidence', { count: x.w.evidence.length }), { x: M, y: H - 0.72, w: CW, h: 0.24, size: 9, italic: true, color: C.faint });
  notes(x, s, 'heard');
}

// ---------------------------------------------------------------------------------------------------------------
// The use case summary, the path to value, the value map, and what it costs and returns

/** How many figures in the case rest on each basis, under the case slides. */
function basisNote(x: Ctx, planning = true): string {
  const { t, c } = x;
  const counts: Record<Basis, number> = { evidence: 0, research: 0, assumption: 0, input: 0 };
  if (c) for (const p of figurePaths(c)) { const b = getFigure(c, p)?.basis; if (b) counts[b]++; }
  const keys: Record<Basis, Key> = { evidence: 'deck.basisEvidence', research: 'deck.basisResearch', assumption: 'deck.basisAssumption', input: 'deck.basisInput' };
  return [planning && t('deck.planning'), ...(Object.keys(keys) as Basis[]).filter((k) => counts[k] > 0).map((k) => t(keys[k], { count: counts[k] }))].filter(Boolean).join('  ·  ');
}

const profileName = (x: Ctx, key: keyof typeof profileKey) => (key === 'team' && x.c?.team.role ? x.c.team.role : key === 'app' && x.c?.cost.app?.label ? x.c.cost.app.label : x.t(profileKey[key]));

/** The arithmetic behind a case slide, for its speaker notes: every formula as a sentence. */
function workings(x: Ctx, parts: ('outcomes' | 'capacity' | 'cost' | 'drivers' | 'return' | 'verdict' | 'budget')[]): string {
  const { t, c, r, f } = x;
  if (!c || !r || !f) return '';
  const lines: string[] = [];
  if (parts.includes('outcomes')) {
    c.outcomes.forEach((o, i) => {
      const l = outcomeLine(o, r.outcomes[i], f, riskTerm(c, r.risk));
      const moved = changeLine(o, f);
      lines.push(`${o.name}: ${movement(o, f)}${l ? `; ${lineText(l)}` : ''}${o.why ? `. ${t('case.change.title')}: ${o.why}` : ''}${moved ? ` (${lineText(moved)})` : ''}`);
    });
  }
  const cap = capacityLine(c, r, f);
  if (parts.includes('capacity') && cap) lines.push(`${t('case.capacityTitle')}: ${lineText(cap)}`);
  if (parts.includes('cost')) {
    for (const p of r.profiles) lines.push(`${profileName(x, p.key)}: ${lineText(profileLine(c, p, f))}`);
    for (const l of costLines(c, r, f)) lines.push(lineText(l));
  }
  const how = parts.includes('return') ? returnLines(c, r, f) : null;
  if (parts.includes('drivers')) for (const k of ['model', 'context', 'reasoning', 'tools', 'iterations'] as const) if (c.cost.drivers[k]) lines.push(`${t(`case.driver.${k}`)}: ${c.cost.drivers[k]}`);
  if (how) {
    if (how.benefit) lines.push(`${t('case.return.benefitLine')}: ${lineText(how.benefit)}`);
    lines.push(`${t('case.return.netLine')}: ${lineText(how.net)}`, `${t('case.return.roiLine')}: ${lineText(how.roi)}`, `${t('case.return.paybackLine')}: ${lineText(how.payback)}`);
  }
  if (parts.includes('verdict')) {
    lines.push(verdictText(c, r, f));
    const l = verdictLine(r, f);
    if (l) lines.push(lineText(l));
  }
  if (parts.includes('budget')) lines.push(...budgetLines(c, r, f));
  return lines.length ? `${t('deck.workings')}\n${lines.map((l) => `• ${l}`).join('\n')}` : '';
}

/**
 * Cost against outcome for a year, in native shapes: the credits stacked by who uses them, with the range they may
 * fall in, beside what the outcomes are worth; the dashed line marks the high end of the cost against the outcomes. The key
 * stands beside the columns, grouped under the column each colour belongs to, so the columns keep the height of the box: a key
 * underneath took most of it once a case had a few outcomes and cost lines, and squashed the bars and their figures.
 */
function costChart(x: Ctx, s: Slide, b: Box, data: ChartData, f: Fmt) {
  const P = x.pptx.ShapeType;
  if (data.max <= 0) {
    const nf = fitBox(f.t('case.verdict.none'), b.w - 0.4, b.h, 11, 9);
    txt(s, nf.text, { x: b.x + 0.2, y: b.y, w: b.w - 0.4, h: b.h, size: nf.size, color: C.muted, align: 'center', valign: 'middle' });
    return;
  }
  const range = data.costRange;
  const dashed = Boolean(range && data.value.length);
  const risk: Segment[] = data.adjustment > 0 && data.value.length ? [{ key: 'risk', label: f.t('case.riskLabel'), value: data.adjustment, color: C.line, note: '' }] : [];

  // The key: each colour under the column it belongs to. What gives way when it is taller than the box: the subheadings, then the
  // second line of the longest names, then a smaller size, then the last names (counted instead).
  const keyW = Math.min(1.8, Math.max(1.35, b.w * 0.36)), keyX = b.x + b.w - keyW, sw = 0.11, textX = keyX + sw + 0.07, textWd = keyW - sw - 0.07;
  const groups = [
    { head: f.t('case.chartCost'), sub: f.t('case.chartCostSub'), items: data.cost },
    ...(data.value.length ? [{ head: f.t('case.chartValue'), sub: f.t('case.chartValueSub'), items: [...data.value, ...risk] }] : []),
  ].filter((g) => g.items.length);
  const GAP = 0.09;
  let size = 7.5, subs = true;
  const rowH = (lines: number) => lineH(size, lines) + 0.04;
  const headH = () => lineH(8, 1) + 0.03 + (subs ? lineH(7, 1) + 0.02 : 0);
  const lines = new Map<Segment, number>(groups.flatMap((g) => g.items).map((seg) => [seg, Math.min(2, linesOf(seg.label, textWd, size))]));
  const cut = new Map<number, number>();
  const shown = (gi: number) => groups[gi].items.slice(0, groups[gi].items.length - (cut.get(gi) ?? 0));
  const keyH = () => groups.reduce((n, _, gi) => n + headH() + shown(gi).reduce((m, seg) => m + rowH(lines.get(seg)!), 0) + (cut.get(gi) ? rowH(1) : 0), 0)
    + GAP * Math.max(0, groups.length - 1) + (dashed ? GAP + rowH(1) : 0);
  if (keyH() > b.h) subs = false;
  while (keyH() > b.h) {
    const two = groups.flatMap((_, gi) => shown(gi)).filter((seg) => lines.get(seg) === 2).sort((a, z) => textW(z.label, size) - textW(a.label, size))[0];
    if (!two) break;
    lines.set(two, 1);
  }
  if (keyH() > b.h) size = 7;
  while (keyH() > b.h) {
    // The longest list gives up its last names, keeping at least two.
    const gi = groups.map((_, i) => i).filter((i) => shown(i).length > 2).sort((a, z) => shown(z).length - shown(a).length)[0];
    if (gi === undefined) break;
    cut.set(gi, (cut.get(gi) ?? 0) + (cut.get(gi) ? 1 : 2));
  }
  // The key starts level with the top of the scale, or higher when it needs the room.
  let ky = b.y + Math.min(0.14, Math.max(0, b.h - keyH()));
  groups.forEach((g, gi) => {
    if (gi) ky += GAP;
    txt(s, g.head.toLocaleUpperCase(x.locale), { x: keyX, y: ky, w: keyW, h: lineH(8), size: 8, bold: true, color: C.navy, charSpacing: 1, fitW: keyW });
    ky += lineH(8) + 0.03;
    if (subs) {
      txt(s, g.sub, { x: keyX, y: ky, w: keyW, h: lineH(7), size: 7, color: C.faint, fitW: keyW });
      ky += lineH(7) + 0.02;
    }
    for (const seg of shown(gi)) {
      const n = lines.get(seg)!;
      const text = keep(seg.label, textWd, size, n).text;
      s.addShape(P.rect, { x: keyX, y: ky + (lineH(size) - sw) / 2, w: sw, h: sw, fill: { color: strip(seg.color) }, line: { color: strip(seg.color), width: 0 } });
      txt(s, text, { x: textX, y: ky, w: textWd, h: lineH(size, n), size, color: C.body });
      ky += rowH(n);
    }
    if (cut.get(gi)) {
      txt(s, f.t('case.tech.more', { n: cut.get(gi)! }), { x: textX, y: ky, w: textWd, h: lineH(size), size, italic: true, color: C.muted });
      ky += rowH(1);
    }
  });
  if (dashed) {
    ky += GAP;
    s.addShape(P.line, { x: keyX, y: ky + lineH(size) / 2, w: sw, h: 0, line: { color: C.ink, width: 0.75, dashType: 'dash' } });
    txt(s, f.t('case.chartBreakEven'), { x: textX, y: ky, w: textWd, h: lineH(size), size, color: C.body, fitW: textWd });
  }

  // The columns: the totals stand above them, their names below; the scale's figures take the room they need at the left (a
  // German axis says 600.000 £ in full).
  const raw = (data.max * 1.08) / 4, mag = 10 ** Math.floor(Math.log10(raw)), n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  const hi = Math.ceil((data.max * 1.08) / step) * step;
  const ticks: { v: number; text: string }[] = [];
  for (let v = 0; v <= hi + step / 2; v += step) ticks.push({ v, text: compactMoney(v, f.currency, f.locale) });
  const topPad = 0.27, capH = 0.24, leftPad = Math.min(0.95, Math.max(0.45, Math.max(...ticks.map((tk) => textW(tk.text, 8))) + 0.16));
  const plot = { x: b.x + leftPad, y: b.y + topPad, w: keyX - 0.16 - (b.x + leftPad), h: b.h - topPad - capH };
  const Y = (v: number) => plot.y + plot.h - (v / hi) * plot.h;
  for (const tk of ticks) {
    s.addShape(P.line, { x: plot.x, y: Y(tk.v), w: plot.w, h: 0, line: { color: tk.v === 0 ? C.muted : C.line, width: 0.75 } });
    txt(s, tk.text, { x: b.x, y: Y(tk.v) - 0.09, w: leftPad - 0.1, h: 0.18, size: 8, color: C.muted, align: 'right' });
  }
  const cw = Math.min(1.0, plot.w * 0.32), costX = plot.x + plot.w * 0.27, valueX = plot.x + plot.w * 0.73;
  // A figure inside its part of a column, at the largest size that fits; none when the part is too small to hold one.
  const inside = (text: string, cx: number, y0: number, y1: number, max: number, color: string): boolean => {
    if (y0 - y1 < lineH(Math.min(max, 7)) + 0.04) return false;
    for (let sz = max; sz >= 6; sz -= 0.5) {
      if (textW(text, sz, true) > cw - 0.08 || y0 - y1 < lineH(sz) + 0.04) continue;
      txt(s, text, { x: cx - cw / 2, y: y1, w: cw, h: y0 - y1, size: sz, bold: true, color, align: 'center', valign: 'middle' });
      return true;
    }
    return false;
  };
  const stack = (segs: Segment[], cx: number, labels: boolean) => {
    let base = 0;
    for (const seg of segs) {
      const y0 = Y(base), y1 = Y(base + seg.value);
      s.addShape(P.rect, { x: cx - cw / 2, y: y1, w: cw, h: Math.max(0.01, y0 - y1), fill: { color: strip(seg.color) }, line: { color: 'FFFFFF', width: 0.75 } });
      if (labels) inside(compactMoney(seg.value, f.currency, f.locale), cx, y0, y1, 9, 'FFFFFF');
      base += seg.value;
    }
  };
  // A total above its column, centred on it but kept between `left` and `right` (clear of the axis, the other column and the key):
  // smaller, then on two lines, when it is wider than that. It says where it went, so the other total can keep clear of it.
  const total = (text: string, cx: number, v: number, left: number, right: number, above?: Box): Box => {
    const room = Math.max(0.5, right - left);
    let size = 10.5;
    while (size > 8.5 && textW(text, size, true) > room) size -= 0.5;
    // Too wide still: a range breaks after its dash ("52.713 £–" over "108.851 £"); anything else wraps as PowerPoint would.
    const dash = text.indexOf('–');
    const rows = textW(text, size, true) <= room ? [text]
      : dash > 0 && [text.slice(0, dash + 1), text.slice(dash + 1)].every((r) => textW(r, size, true) <= room) ? [text.slice(0, dash + 1), text.slice(dash + 1)]
      : wrapRows(text, room, size, true);
    const w = Math.min(room, Math.max(...rows.map((r) => textW(r, size, true))) + 0.1), h = lineH(size, rows.length);
    const bx = Math.max(left, Math.min(right - w, cx - w / 2));
    let by = Y(v) - 0.05 - h;
    if (above && bx < above.x + above.w && above.x < bx + w && by < above.y + above.h && above.y < by + h) by = above.y - h - 0.02;
    const runs = rows.map((r, i) => ({ text: r, options: i < rows.length - 1 ? { breakLine: true } : {} }));
    txt(s, runs, { x: bx, y: by, w, h, size, bold: true, color: C.navy, align: 'center' });
    return { x: bx, y: by, w, h };
  };
  const otherEdge = data.value.length ? valueX - cw / 2 - 0.05 : keyX - 0.06;
  stack(data.cost, costX, false);
  let costTotal: Box | undefined;
  if (range) {
    if (range.high > range.low) {
      const wx = costX + cw / 2 + 0.09;
      s.addShape(P.line, { x: wx, y: Y(range.high), w: 0, h: Math.max(0.01, Y(range.low) - Y(range.high)), line: { color: C.ink, width: 1 } });
      for (const v of [range.low, range.high]) s.addShape(P.line, { x: wx - 0.05, y: Y(v), w: 0.1, h: 0, line: { color: C.ink, width: 1 } });
    }
    costTotal = total(cashRange(range, f), costX, range.high, plot.x - 0.05, otherEdge);
  }
  if (data.value.length) {
    stack(data.value, valueX, data.value.length > 1);
    // What the risk adjustment takes off stands above the outcomes in a lighter fill with a dashed edge.
    if (data.adjustment > 0) {
      const y0 = Y(data.valueTotal), y1 = Y(data.valueTotal + data.adjustment);
      s.addShape(P.rect, { x: valueX - cw / 2, y: y1, w: cw, h: Math.max(0.01, y0 - y1), fill: { color: C.line }, line: { color: strip(CHART.stake), width: 1, dashType: 'dash' } });
      // The share it takes off, with its name when the column is wide enough (the key names it either way).
      const share = `−${percent(data.adjustment / (data.valueTotal + data.adjustment), f)}`;
      if (!inside(`${share} ${f.t('case.riskTermLabel')}`, valueX, y0, y1, 7.5, C.body)) inside(share, valueX, y0, y1, 7.5, C.body);
    }
    total(compactMoney(data.valueTotal, f.currency, f.locale), valueX, data.valueTotal + data.adjustment, costX + cw / 2 + 0.2, keyX - 0.06, costTotal);
    if (range) {
      const from = costX + cw / 2 + 0.17, to = valueX + cw / 2 + 0.04;
      s.addShape(P.line, { x: from, y: Y(range.high), w: to - from, h: 0, line: { color: C.ink, width: 0.75, dashType: 'dash' } });
    }
  } else {
    // The case claims no money: the column says so. What is at stake is context, and is never drawn against the cost.
    const w = Math.min(cw + 0.6, 2 * (keyX - 0.06 - valueX));
    txt(s, f.t('case.ladder.noMoney'), { x: valueX - w / 2, y: Y(0) - 0.28, w, h: 0.2, size: 8, italic: true, color: C.muted, align: 'center', fitW: w });
  }
  const capW = Math.min(2.0, valueX - costX - 0.06);
  for (const [cx, head] of [[costX, f.t('case.chartCost')], [valueX, f.t('case.chartValue')]] as const) {
    txt(s, head, { x: cx - capW / 2, y: plot.y + plot.h + 0.05, w: capW, h: 0.19, size: 9, bold: true, color: C.navy, align: 'center', fitW: capW });
  }
}

/** A formula without its result, for where the result stands apart: a bracket that closed before the result stays. */
function withoutResult(l: Line): string {
  const last = l.terms.length - 1;
  if (!l.terms[last]?.result) return lineText(l);
  const text = lineText({ terms: l.terms.slice(0, last), ops: l.ops.slice(0, Math.max(0, last - 1)) });
  return l.ops[last - 1]?.startsWith(')') ? `${text})` : text;
}

/** The return in three tiles: net benefit, ROI and payback, at the high end of cost. */
function returnTiles(x: Ctx, s: Slide, b: Box) {
  const { t, r, f } = x;
  const ret = r?.ret;
  if (!ret || !f) return;
  const gap = 0.1, w = (b.w - 2 * gap) / 3;
  const tiles = [
    { title: t('case.return.net'), value: cash(ret.net.low, f), sub: t('case.return.netSub', { amount: cash(ret.net.high, f) }), color: ret.net.low >= 0 ? C.navy : C.bad },
    { title: t('case.return.roi'), value: percent(ret.roi.low, f), sub: t('case.return.roiSub'), color: ret.roi.low >= 0 ? C.navy : C.bad },
    { title: t('case.return.payback'), value: paybackText(ret, f), sub: t('case.return.paybackSub', { n: ret.rampMonths }), color: C.navy },
  ];
  tiles.forEach((tile, i) => {
    const tx = b.x + i * (w + gap);
    s.addShape(x.pptx.ShapeType.roundRect, { x: tx, y: b.y, w, h: b.h, rectRadius: 0.1, fill: { color: C.wash }, line: { color: C.line, width: 0.5 } });
    txt(s, tile.title, { x: tx + 0.12, y: b.y + 0.07, w: w - 0.24, h: 0.18, size: 8.5, color: C.muted, fitW: w - 0.24 });
    const vf = figureFit(tile.value, w - 0.24, 18);
    txt(s, vf.text, { x: tx + 0.12, y: b.y + 0.23, w: w - 0.24, h: 0.31, size: vf.size, bold: true, color: tile.color, valign: 'middle' });
    const sf = fitBox(tile.sub, w - 0.24, Math.max(0.2, b.h - 0.6), 8, 7);
    txt(s, sf.text, { x: tx + 0.12, y: b.y + 0.57, w: w - 0.24, h: Math.max(0.2, b.h - 0.6), size: sf.size, color: C.muted });
  });
}

/** Lead with the outcome the sponsor can test. The model, not a measured return, is alongside it. */
async function investSlide(x: Ctx) {
  const { t, c, r, f } = x;
  if (!c || !r || !f) return;
  const lead = r.headline;
  const s = contentSlide(x);
  const title = x.story?.investTitle || x.story?.outcome || lead?.name || x.w.context.process;
  const top = header(x, s, t('deck.investEyebrow'), title, t('deck.planning'));
  const bannerY = H - 1.3, bottom = bannerY - 0.16;
  const LW = 7.7, R = { x: M + LW + 0.28, w: CW - LW - 0.28 };
  const goals = pillars(r);
  const tech = technologyOf(x.w, t, Infinity).chips;

  // The challenge and the solution in the case's words; a case from before them says the work and why the agent helps.
  const perMonth = c.work.perMonth.value;
  const work = perMonth === null ? '' : c.work.hoursToday.value !== null
    ? t('deck.workText', { n: count(perMonth, f), items: c.work.items, hours: hours(c.work.hoursToday.value, f) })
    : t('deck.workVolume', { n: count(perMonth, f), items: c.work.items });
  const challenge = c.challenge || work, solution = c.solution || lead?.link || '';
  const blocks = [
    { label: c.challenge ? t('case.challenge') : t('deck.row.work'), text: challenge },
    { label: c.solution ? t('case.solution') : t('deck.row.why'), text: solution },
  ].filter((b) => b.text);
  const team = [c.team.role || t('case.profile.team'), c.team.owner && t('deck.ledBy', { owner: c.team.owner })].filter(Boolean).join('  ·  ');
  let y = top;
  if (lead) {
    panel(x, s, { x: M, y, w: LW, h: 1.08 }, C.tile);
    const left = M + 0.24, split = 4.2, vw = LW - split - 0.3;
    txt(s, t('pack.headline'), { x: left, y: y + 0.15, w: split - 0.38, h: 0.24, size: 11, bold: true, color: C.link, fitW: split - 0.38 });
    const nf = fitBox(lead.name, split - 0.38, 0.53, 17, 11, true);
    txt(s, nf.text, { x: left, y: y + 0.4, w: split - 0.38, h: 0.53, size: nf.size, bold: true, color: C.ink, valign: 'middle' });
    txt(s, t('deck.proofTarget'), { x: M + split, y: y + 0.15, w: vw, h: 0.24, size: 11, bold: true, color: C.link, fitW: vw });
    const vf = figureFit(movement(lead, f), vw, 24);
    txt(s, vf.text, { x: M + split, y: y + 0.4, w: vw, h: 0.53, size: vf.size, bold: true, color: C.navy, valign: 'middle' });
    y += 1.28;
  }
  const h = (bottom - y - 0.44) / Math.max(1, blocks.length);
  for (const b of blocks) {
    txt(s, b.label, { x: M, y, w: LW, h: 0.25, size: 13, bold: true, color: C.link, fitW: LW });
    const tf = fitBox(b.text, LW, h - 0.4, 14, 11);
    txt(s, tf.text, { x: M, y: y + 0.28, w: LW, h: h - 0.4, size: tf.size, color: C.body });
    y += h;
  }
  const who = fitBox(team, LW, 0.42, 11, 9);
  txt(s, who.text, { x: M, y: bottom - 0.42, w: LW, h: 0.42, size: who.size, color: C.muted });

  // The return, and the cost against the outcome it buys.
  const cb = { x: R.x, y: top, w: R.w, h: bottom - top };
  card(x, s, cb, { radius: 0.12 });
  let cy = cb.y + 0.14;
  if (r.ret) {
    txt(s, t('case.return.title').toLocaleUpperCase(x.locale), { x: cb.x + 0.2, y: cy, w: cb.w - 0.4, h: 0.22, size: 8.5, bold: true, color: C.eyebrow, charSpacing: 2 });
    returnTiles(x, s, { x: cb.x + 0.2, y: cy + 0.28, w: cb.w - 0.4, h: 0.88 });
    cy += 0.28 + 0.88 + 0.12;
  }
  txt(s, t('case.chartTitle').toLocaleUpperCase(x.locale), { x: cb.x + 0.2, y: cy, w: cb.w - 0.4, h: 0.22, size: 8.5, bold: true, color: C.eyebrow, charSpacing: 2 });
  costChart(x, s, { x: cb.x + 0.12, y: cy + 0.28, w: cb.w - 0.26, h: cb.y + cb.h - (cy + 0.28) - 0.1 }, chartData(c, r, f), f);

  const over = r.verdict.kind === 'over';
  panel(x, s, { x: M, y: bannerY, w: CW, h: 0.56 }, over ? TONE.bad.fill : C.wash);
  const vf = fit(verdictText(c, r, f), CW - 0.6, 2, 15, 10.5, true);
  txt(s, vf.text, { x: M + 0.3, y: bannerY, w: CW - 0.6, h: 0.56, size: vf.size, bold: true, color: over ? C.bad : C.ink, valign: 'middle' });
  txt(s, basisNote(x, false), { x: M, y: H - 0.66, w: CW, h: 0.22, size: 9, color: C.muted, fitW: CW });
  notes(x, s, 'outcome', [
    t('deck.noteBoard'), [team, c.team.industry, t(constraintKey[c.team.constraint])].filter(Boolean).join('  ·  '),
    ...blocks.map((b) => `${b.label}: ${b.text}`),
    goals.length && `${t('case.pillars')}: ${goals.map((g) => `${t(goalKey[g.goal])}: ${g.money ? cash(g.money, f) : t('case.kind.kpi')}`).join(' · ')}`,
    tech.length && `${t('case.technology')}: ${tech.join(' · ')}`,
    c.complexity && `${t('case.complexity')}: ${t(complexityKey[c.complexity.level])}. ${c.complexity.reason || ''}`,
    workings(x, ['outcomes', 'capacity', 'return', 'verdict']),
  ].filter(Boolean).join('\n\n'));
}

const LADDER_ICON = { productivity: 'clock', capacity: 'users', work: 'list-checks', outcomes: 'target', value: 'coins' } as const;
const LADDER_HEIGHT = [0.48, 0.61, 0.74, 0.87, 1];

/** From minutes saved to money, in five steps built from figures the case holds: capacity is the means, the outcomes are the benefit. */
async function pathSlide(x: Ctx) {
  const { t, c, r, f } = x;
  if (!c || !r || !f) return;
  const ladder = valueLadder(c, r, f);
  if (!ladder) return;
  const s = contentSlide(x);
  const title = r.money > 0 ? t('deck.pathTitle', { from: hours(c.work.hoursToday.value, f), to: cash(r.money, f) }) : t('deck.pathTitleKpi', { outcome: r.headline?.name ?? '' });
  const top = header(x, s, t('deck.pathEyebrow'), title, isPreWorkshop(x.w) ? t('case.ladder.sub') : t('deck.pathSub'));
  const bannerY = H - 1.3, gap = 0.14, bracketH = 0.34;
  const base = bannerY - 0.16 - bracketH, area = base - top;
  const bw = (CW - 4 * gap) / 5;
  for (const [i, step] of ladder.steps.entries()) {
    const h = area * LADDER_HEIGHT[i], bx = M + i * (bw + gap), by = base - h;
    const color = i === 4 ? C.white : C.navy;
    panel(x, s, { x: bx, y: by, w: bw, h }, i === 4 ? C.navy : i < 2 ? C.wash : C.tile);
    await icon(x, s, LADDER_ICON[step.key], { x: bx + 0.18, y: by + 0.17, w: 0.22, h: 0.22 }, `#${color}`);
    txt(s, t(step.title), { x: bx + 0.48, y: by + 0.15, w: bw - 0.62, h: 0.26, size: 11, bold: true, color, valign: 'middle', fitW: bw - 0.7 });
    let ty = by + 0.58;
    if (step.value) {
      const vf = figureFit(step.value, bw - 0.36, 24);
      txt(s, vf.text, { x: bx + 0.18, y: ty, w: bw - 0.36, h: lineH(vf.size), size: vf.size, bold: true, color });
      ty += lineH(vf.size) + 0.04;
    }
    const cf = fitBox(step.caption, bw - 0.36, by + h - ty - 0.14, step.sentence ? 13 : 10.5, 8.5);
    txt(s, cf.text, { x: bx + 0.18, y: ty, w: bw - 0.36, h: by + h - ty - 0.14, size: cf.size, color: i === 4 ? C.white : C.body });
  }
  // Who each step speaks to: the people doing the work feel steps 1–2, the owner answers for 3–4, finance and the board read step 5.
  const spans: { from: number; to: number; text: string }[] = [
    { from: 0, to: 1, text: t('case.ladder.audience.team') },
    { from: 2, to: 3, text: t('case.ladder.audience.owner', { owner: c.team.owner || t('case.theBusiness') }) },
    { from: 4, to: 4, text: t('case.ladder.audience.board') },
  ];
  for (const sp of spans) {
    const sx = M + sp.from * (bw + gap), sw = (sp.to - sp.from + 1) * bw + (sp.to - sp.from) * gap;
    txt(s, sp.text, { x: sx, y: base + 0.1, w: sw, h: 0.22, size: 10.5, color: C.muted, fitW: sw });
  }
  panel(x, s, { x: M, y: bannerY, w: CW, h: 0.56 }, C.wash);
  const banner = ladder.context ? `${t('case.ladder.contextOnly')} ${t('case.capacityMeans')}` : t('case.capacityMeans');
  const bf = fit(banner, CW - 0.6, 2, 14, 10.5, true);
  txt(s, bf.text, { x: M + 0.3, y: bannerY, w: CW - 0.6, h: 0.56, size: bf.size, bold: true, color: C.ink, align: 'center', valign: 'middle' });
  txt(s, basisNote(x), { x: M, y: H - 0.66, w: CW, h: 0.22, size: 9, italic: true, color: C.faint });
  // The speaker notes written for the summary slide belong there; this slide has its own.
  talk(x, s, t('deck.noteAudience'));
}

/** The value map: each outcome read from its goal and strategy, through the tactic and the KPI, to the benefit. */
async function outcomesSlide(x: Ctx) {
  const { t, c, r, f } = x;
  if (!c || !r || !f || !c.outcomes.length) return;
  const s = contentSlide(x);
  const top = header(x, s, t('deck.outcomesEyebrow'), t('deck.outcomesTitle', { team: c.team.role || t('case.profile.team') }), t('deck.outcomesSub'));
  const list = c.outcomes.slice(0, 6);
  const banner = list.length <= 4, total = r.money > 0;
  const bottom = (banner ? H - 1.3 - 0.16 : H - 0.82) - (total ? 0.38 : 0);
  // Goal, strategy, tactic / enabler, KPI, potential benefit.
  const col = [1.7, 1.35, 3.3, 2.6, 2.5], padX = 0.15, gapX = 0.1;
  const xs: number[] = [];
  let cx = M + padX;
  for (const w of col) { xs.push(cx); cx += w + gapX; }
  const bandH = 0.38;
  panel(x, s, { x: M, y: top, w: CW, h: bandH });
  (['case.col.goal', 'case.col.strategy', 'case.col.tactic', 'case.col.kpi', 'case.col.benefit'] as const).forEach((k, i) => {
    txt(s, t(k).toLocaleUpperCase(x.locale), { x: xs[i], y: top, w: col[i], h: bandH, size: 9, bold: true, color: 'FFFFFF', valign: 'middle', charSpacing: 2, fitW: col[i] });
  });
  const gap = 0.1, y0 = top + bandH + 0.1;
  const rh = Math.min(1.1, (bottom - y0 - gap * (list.length - 1)) / list.length);
  /** Text centred in a column's cell, as large as it fits. */
  const cell = (text: string, i: number, y: number, o: { max: number; min: number; bold?: boolean; italic?: boolean; color?: string }) => {
    const ff = fitBox(text, col[i], rh - 0.14, o.max, o.min, o.bold);
    txt(s, ff.text, { x: xs[i], y, w: col[i], h: rh, size: ff.size, bold: o.bold, italic: o.italic, color: o.color ?? C.body, valign: 'middle' });
  };
  list.forEach((o, i) => {
    const res = r.outcomes[c.outcomes.indexOf(o)], y = y0 + i * (rh + gap);
    card(x, s, { x: M, y, w: CW, h: rh }, { radius: 0.1, shadow: false, ...(o.headline ? { fill: C.wash, line: C.action } : {}) });
    // Goal and strategy.
    if (o.goal) {
      pill(x, s, t(goalKey[o.goal]), { x: xs[0], y: y + (rh - 0.28) / 2 }, { size: 9.5, ...TONE.info, bold: true, maxW: col[0] });
    } else txt(s, '—', { x: xs[0], y, w: col[0], h: rh, size: 11, color: C.faint, valign: 'middle' });
    if (o.strategy) cell(o.strategy, 1, y, { max: 10.5, min: 8.5, italic: true });
    // How the work moves the KPI: tactic by enabler.
    if (o.link) cell(o.link, 2, y, { max: 10.5, min: 8 });
    // The KPI: its name, today → target, and whether it lags or leads.
    const nf = fitBox(o.name, col[3], rh > 0.85 ? 0.4 : 0.2, 10.5, 9, true);
    const mf = figureFit(movement(o, f), col[3], 15);
    const nh = lineH(nf.size, Math.min(nf.lines, rh > 0.85 ? 2 : 1)), mh = lineH(mf.size), ph = o.indicator ? 0.28 : 0;
    let ky = y + (rh - nh - mh - ph) / 2;
    txt(s, nf.text, { x: xs[3], y: ky, w: col[3], h: nh, size: nf.size, bold: true, color: C.navy });
    ky += nh;
    txt(s, mf.text, { x: xs[3], y: ky, w: col[3], h: mh, size: mf.size, bold: true, color: o.headline ? C.link : C.ink });
    ky += mh + 0.02;
    if (o.indicator) pill(x, s, t(indicatorKey[o.indicator]), { x: xs[3], y: ky }, { size: 8.5, fill: INDICATOR_TINT[o.indicator].fill, color: INDICATOR_TINT[o.indicator].color, bold: true, h: 0.24, maxW: col[3] });
    // The benefit: money where it is direct, what is at stake, or the KPI on its own.
    const line = outcomeLine(o, res, f, riskTerm(c, r.risk));
    if (res.money !== null && res.money !== 0) {
      const kind = t(kindKey[o.kind]), pw = pill(x, s, kind, { x: xs[4], y: y + 0.1 }, { size: 8.5, ...(o.kind === 'cash' ? TONE.plain : TONE.info), h: 0.24, maxW: col[4] * 0.5 });
      const vf = figureFit(`${cash(res.money, f)} ${t('deck.aYear')}`, col[4] - pw - 0.1, 14);
      txt(s, vf.text, { x: xs[4] + pw + 0.1, y: y + 0.08, w: col[4] - pw - 0.1, h: 0.28, size: vf.size, bold: true, color: res.money > 0 ? C.navy : C.bad, valign: 'middle' });
      if (line) {
        // A working that does not fit whole is left to the notes, where every working is written out.
        const working = withoutResult(line);
        const df = fitBox(working, col[4], rh - 0.46, 8.5, 7);
        if (df.text === working) txt(s, df.text, { x: xs[4], y: y + 0.4, w: col[4], h: rh - 0.46, size: df.size, color: C.muted });
      }
    } else if (o.atStake?.value) {
      const vf = figureFit(cash(o.atStake.value, f), col[4], 13);
      txt(s, vf.text, { x: xs[4], y: y + 0.08, w: col[4], h: 0.3, size: vf.size, bold: true, color: C.muted, valign: 'middle' });
      const sf = fitBox(`${t('case.atStake')} · ${o.atStake.label}`, col[4], rh - 0.46, 8.5, 7);
      txt(s, sf.text, { x: xs[4], y: y + 0.4, w: col[4], h: rh - 0.46, size: sf.size, color: C.muted });
    } else if (o.atStake?.label) {
      // Only in words: what is at stake cannot be priced honestly, so it is said and not counted.
      const vf = fit(t('case.stake.notQuantified'), col[4], 1, 13, 9.5, true);
      txt(s, vf.text, { x: xs[4], y: y + 0.08, w: col[4], h: 0.3, size: vf.size, bold: true, color: C.muted, valign: 'middle' });
      const df = fitBox(`${t('case.atStake')} · ${o.atStake.label}`, col[4], rh - 0.46, 8.5, 7);
      txt(s, df.text, { x: xs[4], y: y + 0.4, w: col[4], h: rh - 0.46, size: df.size, color: C.muted });
    } else {
      const label = t(kindKey[o.kind]);
      pill(x, s, label, { x: xs[4], y: y + 0.1 }, { size: 8.5, ...TONE.plain, h: 0.24, maxW: col[4] });
      const why = o.noMoney ? t('case.noMoneyWhy', { reason: o.noMoney }) : t('case.noMoney');
      const detail = [line && lineText(line), why].filter(Boolean).join('\n');
      // The working is in the notes: when it and the reason do not both fit, the cell keeps the reason.
      let df = fitBox(detail, col[4], rh - 0.44, 8.5, 7);
      if (df.text !== detail) df = fitBox(why, col[4], rh - 0.44, 8.5, 7);
      txt(s, df.text, { x: xs[4], y: y + 0.38, w: col[4], h: rh - 0.44, size: df.size, color: C.muted });
    }
  });
  if (total) {
    const runs: PptxGenJS.TextProps[] = [
      { text: `${t('case.totalBenefit')}  `, options: { color: C.muted, fontSize: 10 } },
      { text: cash(r.money, f), options: { color: C.navy, bold: true, fontSize: 16 } },
    ];
    if (r.risk > 0 && r.gross > r.money) runs.push({ text: `   ${t('case.afterRisk', { risk: percent(r.risk, f, 1), gross: cash(r.gross, f) })}`, options: { color: C.muted, fontSize: 9 } });
    s.addText(runs, { x: M, y: bottom + 0.06, w: CW, h: 0.32, fontFace: x.font, lang: x.lang, align: 'right', valign: 'middle', margin: 0 });
  }
  if (banner) {
    const bannerY = H - 1.3;
    panel(x, s, { x: M, y: bannerY, w: CW, h: 0.56 }, C.wash);
    const bf = fit(t('deck.valueMapBanner'), CW - 0.6, 2, 14, 10.5, true);
    txt(s, bf.text, { x: M + 0.3, y: bannerY, w: CW - 0.6, h: 0.56, size: bf.size, bold: true, color: C.ink, align: 'center', valign: 'middle' });
  }
  const more = c.outcomes.length > list.length ? t('deck.moreOutcomes', { count: c.outcomes.length - list.length }) : '';
  txt(s, [more, basisNote(x)].filter(Boolean).join('  ·  '), { x: M, y: H - 0.66, w: CW, h: 0.22, size: 9, italic: true, color: C.faint, fitW: CW });
  notes(x, s, 'outcomes', workings(x, ['outcomes', 'capacity']));
}

/** What it will cost, and what returns: credits by who uses them, the size each person needs, what moves the cost, who pays, and the return. */
async function costSlide(x: Ctx) {
  const { t, c, r, f } = x;
  if (!c || !r || !f || !r.month) return;
  const s = contentSlide(x);
  const top = header(x, s, r.ret ? t('deck.costReturnEyebrow') : t('deck.costEyebrow'), r.ret ? t('deck.costReturnTitle') : t('deck.costTitle'), t('deck.costSub', { item: c.work.item }));
  const bannerY = H - 1.3, bottom = bannerY - 0.16;
  const LW = 7.6, R = { x: M + LW + 0.28, w: CW - LW - 0.28 };

  type Row = { color: string; title: string; hint: string; formula: string; amount: string; size?: string | null; payer?: string; once?: boolean };
  const rows: Row[] = r.profiles.filter((p) => p.cost).map((p) => ({
    color: strip(CHART[p.key]), title: profileName(x, p.key), hint: t(`case.profileHint.${p.key}`), formula: lineText(profileLine(c, p, f)),
    amount: cashRange(p.cost, f), size: p.size, payer: p.key === 'team' ? t('deck.paidByTeam', { owner: c.team.owner || t('case.theBusiness') }) : t('deck.paidByPilot'),
  }));
  if (c.cost.other && r.other) rows.push({ color: strip(CHART.other), title: capitalise(c.cost.other.label || t('case.label.otherCost'), x.locale), hint: t('deck.otherHint'), formula: '', amount: cash(r.other, f) });
  if (c.cost.oneOff && r.oneOff) rows.push({ color: C.muted, title: capitalise(c.cost.oneOff.label || t('case.label.oneOff'), x.locale), hint: t('case.oneOffHint'), formula: '', amount: cash(r.oneOff, f), once: true });
  const totalH = 0.78, gap = 0.08;
  const rh = Math.min(1.0, (bottom - top - totalH - gap * rows.length) / Math.max(1, rows.length));
  const titleW = 2.2, amountW = 1.55;
  rows.forEach((row, i) => {
    const y = top + i * (rh + gap);
    card(x, s, { x: M, y, w: LW, h: rh }, { radius: 0.1, shadow: false });
    s.addShape(x.pptx.ShapeType.rect, { x: M, y: y + 0.1, w: 0.06, h: rh - 0.2, fill: { color: row.color }, line: { color: row.color, width: 0 } });
    const tf = fit(row.title, titleW, 3, 12, 9.5, true), th = lineH(tf.size, linesOf(tf.text, titleW, tf.size, true));
    const hf = fitBox(row.hint, titleW, rh - th - 0.16, 8.5, 7.5);
    const ty = y + (rh - th - lineH(hf.size, hf.lines)) / 2;
    txt(s, tf.text, { x: M + 0.22, y: ty, w: titleW, h: th, size: tf.size, bold: true, color: C.navy });
    txt(s, hf.text, { x: M + 0.22, y: ty + th, w: titleW, h: lineH(hf.size, hf.lines), size: hf.size, color: C.muted });
    const fx = M + 0.22 + titleW + 0.2, fw = LW - (fx - M) - amountW - 0.3;
    if (row.formula) {
      const ff = fitBox(row.formula, fw, rh - 0.14, 10, 8);
      txt(s, ff.text, { x: fx, y, w: fw, h: rh, size: ff.size, color: C.body, valign: 'middle' });
    }
    const ax = M + LW - amountW - 0.18, af = figureFit(row.amount, amountW, 13);
    txt(s, af.text, { x: ax, y: y + 0.1, w: amountW, h: 0.3, size: af.size, bold: true, color: C.navy, align: 'right', valign: 'middle' });
    if (!row.once) txt(s, t('case.aMonth'), { x: ax, y: y + 0.4, w: amountW, h: 0.18, size: 8, color: C.muted, align: 'right' });
    if (rh >= 0.8 && (row.size || row.payer)) {
      const tags = [row.size && t('deck.sizeTag', { size: row.size }), row.payer].filter(Boolean).join('  ·  ');
      txt(s, tags, { x: ax - 0.6, y: y + rh - 0.27, w: amountW + 0.6, h: 0.18, size: 7.5, color: C.link, align: 'right', fitW: amountW + 0.6 });
    }
  });
  // The total: credits × price (+ other) a month, and a year.
  const ty = top + rows.length * (rh + gap);
  panel(x, s, { x: M, y: ty, w: LW, h: totalH }, C.tile);
  const lines = costLines(c, r, f).map(lineText);
  const tf = fitBox(lines.join('\n'), LW - 0.5 - 2.0, totalH - 0.12, 10.5, 8.5);
  txt(s, lines.join('\n'), { x: M + 0.22, y: ty, w: LW - 0.5 - 2.0, h: totalH, size: tf.size, color: C.ink, valign: 'middle' });
  const yf = figureFit(r.year ? cashRange(r.year, f) : '—', 1.9, 17);
  txt(s, yf.text, { x: M + LW - 2.1, y: ty + 0.12, w: 1.92, h: 0.34, size: yf.size, bold: true, color: C.ink, align: 'right', valign: 'middle' });
  txt(s, t('deck.aYear'), { x: M + LW - 2.1, y: ty + 0.46, w: 1.92, h: 0.2, size: 8.5, color: C.muted, align: 'right' });

  // The return, then what moves the cost, then the budget it sets out. The budget is as tall as its lines; what moves the cost is
  // drawn in the space left and only when it fits (its full text is in the speaker notes), otherwise the budget takes that space.
  const drivers = (['model', 'context', 'reasoning', 'tools', 'iterations'] as const).filter((k) => c.cost.drivers[k]);
  const allBudget = budgetLines(c, r, f);
  const how = returnLines(c, r, f);
  let ry = top;
  if (r.ret && how) {
    const retH = 1.7, tilesY = ry + 0.38, tilesH = 0.92;
    card(x, s, { x: R.x, y: ry, w: R.w, h: retH }, { radius: 0.12, shadow: false });
    txt(s, t('case.return.title').toLocaleUpperCase(x.locale), { x: R.x + 0.2, y: ry + 0.14, w: R.w - 0.4, h: 0.2, size: 8.5, bold: true, color: C.eyebrow, charSpacing: 2 });
    returnTiles(x, s, { x: R.x + 0.2, y: tilesY, w: R.w - 0.4, h: tilesH });
    const sum = [how.benefit && lineText(how.benefit), lineText(how.net)].filter(Boolean).join('  ·  ');
    const sf = fitBox(sum, R.w - 0.4, 0.3, 8, 7);
    txt(s, sf.text, { x: R.x + 0.2, y: tilesY + tilesH + 0.05, w: R.w - 0.4, h: 0.3, size: sf.size, color: C.muted });
    ry += retH + 0.12;
  }
  const bw = R.w - 0.4, dw = R.w - 0.4;
  const need = (lines: string[], sz: number) => lines.reduce((n, l) => n + lineH(sz, linesOf(l, bw - 0.18, sz)) + 0.05, 0);
  const sizeFor = (lines: string[], room: number) => { let sz = 9.5; while (sz > 7.5 && need(lines, sz) > room) sz -= 0.5; return sz; };
  // The floor to commit to, the caps and the measuring are the banner's words too, so beside the drivers the card keeps the first three lines.
  const few = allBudget.slice(0, 3), fewSize = sizeFor(few, 1.0), fewH = 0.44 + need(few, fewSize) + 0.08;
  const dh = bottom - fewH - ry - 0.12, room = dh - 0.56;
  const plain = drivers.map((k) => `${t(`case.driver.${k}`)} ${c.cost.drivers[k]}`).join('  ·  ');
  // PowerPoint sets a line at about 1.36 times its size and breaks a little earlier than the layout estimate used elsewhere: the whole
  // paragraph is measured in bold, which is wider than it is.
  const fits = (sz: number) => linesOf(plain, dw * 0.92, sz, true) <= Math.floor(room / ((sz * 1.36) / 72));
  let dsize = 9.5;
  while (dsize > 8 && !fits(dsize)) dsize -= 0.5;
  const withDrivers = drivers.length > 0 && room >= 0.3 && fits(dsize);
  if (withDrivers) {
    card(x, s, { x: R.x, y: ry, w: R.w, h: dh }, { radius: 0.12, shadow: false });
    txt(s, t('case.drivers').toLocaleUpperCase(x.locale), { x: R.x + 0.2, y: ry + 0.14, w: dw, h: 0.2, size: 8.5, bold: true, color: C.eyebrow, charSpacing: 2 });
    const runs: PptxGenJS.TextProps[] = drivers.flatMap((k, i) => [
      { text: `${t(`case.driver.${k}`)} `, options: { bold: true, color: C.navy } },
      { text: c.cost.drivers[k] + (i < drivers.length - 1 ? '  ·  ' : ''), options: { color: C.body } },
    ]);
    s.addText(runs, { x: R.x + 0.2, y: ry + 0.42, w: dw, h: room + 0.1, fontFace: x.font, lang: x.lang, fontSize: dsize, valign: 'top', margin: 0 });
  }
  const budget = withDrivers ? few : allBudget;
  const by = withDrivers ? bottom - fewH : ry, bh = bottom - by;
  const size = withDrivers ? fewSize : sizeFor(allBudget, bh - 0.48);
  card(x, s, { x: R.x, y: by, w: R.w, h: bh }, { radius: 0.12, shadow: false });
  txt(s, t('case.budgetTitle').toLocaleUpperCase(x.locale), { x: R.x + 0.2, y: by + 0.14, w: R.w - 0.4, h: 0.2, size: 8.5, bold: true, color: C.eyebrow, charSpacing: 2 });
  s.addText(budget.map((l, i) => ({ text: l, options: { bullet: { indent: 10 }, breakLine: i < budget.length - 1, paraSpaceAfter: 4 } })),
    { x: R.x + 0.2, y: by + 0.42, w: bw, h: bh - 0.48, fontFace: x.font, lang: x.lang, fontSize: size, color: C.body, valign: 'top', margin: 0, fit: 'shrink' });

  panel(x, s, { x: M, y: bannerY, w: CW, h: 0.56 }, C.wash);
  const bf = fit(t('deck.costBanner'), CW - 0.6, 2, 14, 10.5, true);
  txt(s, bf.text, { x: M + 0.3, y: bannerY, w: CW - 0.6, h: 0.56, size: bf.size, bold: true, color: C.ink, align: 'center', valign: 'middle' });
  txt(s, basisNote(x), { x: M, y: H - 0.66, w: CW, h: 0.22, size: 9, italic: true, color: C.faint });
  notes(x, s, 'cost', workings(x, ['cost', 'return', 'drivers', 'budget']));
}


// ---------------------------------------------------------------------------------------------------------------
// The concept film, and how it fits together

/** Every shape of the slide without a film is named, so the film can replace them by hand. */
export const VIDEO_PLACEHOLDER = 'Demo movie placeholder';
/** A video on a slide, with its poster until it is played; pptxgenjs takes both as base64 data URLs. */
function addVideo(slide: Slide, clip: MediaClip, b: Box, name: string) {
  slide.addMedia({
    type: 'video', data: `data:${clip.mime ?? 'video/mp4'};base64,${base64Of(clip.data)}`,
    cover: `data:image/${clip.poster[0] === 0xff ? 'jpeg' : 'png'};base64,${base64Of(clip.poster)}`, ...b, objectName: name,
  });
}
/** Base64 of bytes on the server and in the browser, which builds the deck too and has no Buffer of its own. */
function base64Of(b: Uint8Array): string {
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(b)) return b.toString('base64');
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The film's narration with the moment each line starts, for the presenter to speak to or over. */
function narrationNotes(x: Ctx): string {
  const kit = x.w.demoKit;
  if (!kit?.narration.length) return '';
  const beats = kit.media?.beats ?? {};
  return [x.t('deck.filmNarration'), ...kit.narration.map((n) => `${beats[n.beat] !== undefined ? `${clock(beats[n.beat]!)}  ` : ''}${n.text}`)].join('\n');
}
async function videoSlide(x: Ctx) {
  const { t } = x;
  const s = addSlide(x);
  s.background = { data: await x.raster.artwork('video') };
  const clip = x.media?.film;
  if (clip) {
    // pptxgenjs numbers a video's shape from its relationships (the background is the first): alone on the slide, no other shape shares it.
    addVideo(s, clip, { x: 0, y: 0, w: W, h: H }, 'Demo movie');
  } else {
    s.addShape(x.pptx.ShapeType.ellipse, { x: W / 2 - 0.62, y: 2.3, w: 1.24, h: 1.24, fill: { color: 'FFFFFF', transparency: 84 }, line: { color: 'FFFFFF', width: 1.25, transparency: 45 }, objectName: `${VIDEO_PLACEHOLDER}: play` });
    s.addImage({ data: await iconPng(x, 'play'), x: W / 2 - 0.22, y: 2.7, w: 0.48, h: 0.46, objectName: `${VIDEO_PLACEHOLDER}: icon`, altText: VIDEO_PLACEHOLDER });
    txt(s, t('deck.videoEyebrow').toLocaleUpperCase(x.locale), { x: M, y: 3.86, w: CW, h: 0.26, size: 10, bold: true, color: 'FFFFFF', transparency: 35, charSpacing: 4, align: 'center', objectName: `${VIDEO_PLACEHOLDER}: label` });
    const title = fit(x.w.demoKit?.title || x.story?.title || x.w.context.process, 10, 2, 32, 22, true);
    txt(s, title.text, { x: (W - 10) / 2, y: 4.2, w: 10, h: lineH(title.size, 2), size: title.size, bold: true, color: 'FFFFFF', align: 'center', objectName: `${VIDEO_PLACEHOLDER}: title` });
    txt(s, t('deck.videoHint'), { x: (W - 10) / 2, y: 5.5, w: 10, h: 0.3, size: 11, color: 'FFFFFF', transparency: 30, align: 'center', objectName: `${VIDEO_PLACEHOLDER}: hint` });
  }
  notes(x, s, 'video', [
    clip ? t('deck.filmOnSlide') : t('deck.filmMissing'),
    t('deck.filmPoint'),
    narrationNotes(x),
  ].filter(Boolean).join('\n\n'));
}

async function architectureSlide(x: Ctx) {
  const { t, w } = x;
  const apps = w.suggestions.some((sg) => routingNow(sg.routing) === 'app');
  const host = apps ? `Copilot Cowork · ${t('skills.routing.app')}` : 'Copilot Cowork';
  const s = contentSlide(x);
  const top = header(x, s, t('deck.archEyebrow'), isPreWorkshop(x.w) ? x.w.context.process : t('deck.archTitle'), t('deck.toolsSub'));
  const bottom = H - 0.8;
  const d = w.toBe ?? w.asIs;

  // People: the roles that do the work today and decide with the agent.
  const roleOf = (dg: Diagram | undefined, kinds: NodeKind[]) => (dg?.nodes ?? []).filter((n) => kinds.includes(n.kind))
    .filter((n) => (dg!.lanes.find((l) => l.id === n.lane)?.kind ?? 'role') !== 'system').map((n) => chipFor(n, dg!.lanes, () => ''));
  const roles = [...new Set([...roleOf(w.toBe, ['user']), ...roleOf(w.asIs, ['step', 'user', 'decision'])].filter(Boolean))].slice(0, 5);
  if (!roles.length) roles.push(t('diagram.laneUser'));
  const P = { x: M, w: 2.3 };
  txt(s, t('deck.people').toLocaleUpperCase(x.locale), { x: P.x, y: top, w: P.w, h: 0.24, size: 9, bold: true, color: C.eyebrow, charSpacing: 2 });
  const roleH = 0.56, roleGap = 0.14, rolesTop = top + 0.38;
  for (let i = 0; i < roles.length; i++) {
    const ry = rolesTop + i * (roleH + roleGap);
    card(x, s, { x: P.x, y: ry, w: P.w, h: roleH }, { radius: roleH / 2 });
    await badge(x, s, 'user-round', { x: P.x + 0.1, y: ry + 0.09 }, 0.38, C.navy);
    const rf = fit(roles[i], P.w - 0.66, 2, 11, 8.5, true);
    txt(s, rf.text, { x: P.x + 0.56, y: ry + 0.04, w: P.w - 0.66, h: roleH - 0.08, size: rf.size, bold: true, color: C.navy, valign: 'middle' });
  }
  const rolesEnd = rolesTop + roles.length * (roleH + roleGap) - roleGap;
  txt(s, t('deck.askDecide'), { x: P.x, y: rolesEnd + 0.14, w: P.w, h: 0.24, size: 9, italic: true, color: C.muted, align: 'center' });

  // The host, with the plugin and its skills, and the promise that people decide.
  const Q = { x: P.x + P.w + 0.5, y: top, w: 4.05, h: bottom - top };
  panel(x, s, Q, C.navy, 0.2);
  await badge(x, s, 'sparkles', { x: Q.x + 0.32, y: Q.y + 0.32 }, 0.5, C.action);
  txt(s, 'Microsoft 365 Copilot', { x: Q.x + 0.95, y: Q.y + 0.3, w: Q.w - 1.2, h: 0.24, size: 10, color: 'FFFFFF', transparency: 30 });
  const hf = fit(host, Q.w - 1.2, 2, 17, 13, true);
  const hl = linesOf(hf.text, Q.w - 1.2, hf.size, true);
  txt(s, hf.text, { x: Q.x + 0.95, y: Q.y + 0.52, w: Q.w - 1.2, h: lineH(hf.size, hl), size: hf.size, bold: true, color: 'FFFFFF' });
  let qy = Math.max(Q.y + 1.0, Q.y + 0.56 + lineH(hf.size, hl)) + 0.12;
  const pf = fit(t('deck.plugin', { name: w.plugin?.name || `${w.context.customer} ${w.context.process}` }), Q.w - 0.64, 2, 10, 8.5);
  const pl = linesOf(pf.text, Q.w - 0.64, pf.size);
  txt(s, pf.text, { x: Q.x + 0.32, y: qy, w: Q.w - 0.64, h: lineH(pf.size, pl), size: pf.size, color: 'FFFFFF', transparency: 25 });
  qy += lineH(pf.size, pl) + 0.2;
  const plugin = w.suggestions.filter((sg) => inPlugin(sg.routing));
  const skills = (plugin.length ? plugin : w.suggestions).slice(0, 5);
  const guardH = 0.62, sw = Q.w - 0.64;
  const slot = (Q.y + Q.h - guardH - 0.2 - qy) / Math.max(1, skills.length) - 0.1;
  // With room to spare, each skill says what it does under its name.
  const roomy = slot >= 0.95;
  const skillH = roomy ? Math.min(1.2, slot) : Math.min(0.62, slot);
  for (let i = 0; i < skills.length; i++) {
    const sy = qy + i * (skillH + 0.1);
    s.addShape(x.pptx.ShapeType.roundRect, { x: Q.x + 0.32, y: sy, w: sw, h: skillH, rectRadius: 0.1, fill: { color: 'FFFFFF', transparency: 88 }, line: { color: 'FFFFFF', width: 0.5, transparency: 70 } });
    if (roomy) {
      await icon(x, s, 'sparkles', { x: Q.x + 0.46, y: sy + 0.17, w: 0.24, h: 0.24 }, `#${C.tile}`);
      const sf = fit(skills[i].title, sw - 0.68, 1, 12, 9.5, true);
      txt(s, sf.text, { x: Q.x + 0.82, y: sy + 0.13, w: sw - 0.68, h: 0.3, size: sf.size, bold: true, color: 'FFFFFF', valign: 'middle' });
      const summary = x.story?.skills.find((k) => k.name === skills[i].name)?.summary || firstSentence(skills[i].job);
      const df = fitBox(summary, sw - 0.68, skillH - 0.58, 10, 8.5);
      txt(s, df.text, { x: Q.x + 0.82, y: sy + 0.46, w: sw - 0.68, h: lineH(df.size, df.lines), size: df.size, color: 'FFFFFF', transparency: 22 });
    } else {
      await icon(x, s, 'sparkles', { x: Q.x + 0.46, y: sy + skillH / 2 - 0.12, w: 0.24, h: 0.24 }, `#${C.tile}`);
      const sf = fit(skills[i].title, sw - 0.56, 2, 11.5, 9, true);
      txt(s, sf.text, { x: Q.x + 0.82, y: sy, w: sw - 0.56, h: skillH, size: sf.size, bold: true, color: 'FFFFFF', valign: 'middle' });
    }
  }
  s.addShape(x.pptx.ShapeType.line, { x: Q.x + 0.32, y: Q.y + Q.h - guardH, w: Q.w - 0.64, h: 0, line: { color: 'FFFFFF', width: 0.5, transparency: 70 } });
  await icon(x, s, 'shield-check', { x: Q.x + 0.34, y: Q.y + Q.h - guardH + 0.17, w: 0.28, h: 0.28 }, `#${C.sky}`);
  txt(s, t('deck.guardrail'), { x: Q.x + 0.74, y: Q.y + Q.h - guardH + 0.1, w: Q.w - 1.06, h: 0.44, size: 10, color: 'FFFFFF', valign: 'middle', fit: 'shrink' });

  // What the skills reach: Work IQ first, ready-made plugins, MCP servers for systems of record, files.
  const G = { x: Q.x + Q.w + 0.5, w: W - M - (Q.x + Q.w + 0.5) };
  const builtins = [...new Set([...(w.summary?.builtins ?? []), ...w.suggestions.flatMap((sg) => sg.builtins)])].slice(0, 10);
  const connectors = [...new Set((d?.nodes ?? []).filter((n) => n.kind === 'connector').map((n) => n.tool || n.label))].slice(0, 6);
  const files = [...new Set((d?.nodes ?? []).filter((n) => n.kind === 'file').map((n) => n.label))].slice(0, 4);
  const servers = w.servers.slice(0, 3);
  const unbuilt = w.toolNeeds.filter((n) => !w.servers.some((sv) => sv.needId === n.id)).slice(0, Math.max(0, 4 - servers.length));
  const inner = G.w - 0.5;
  // The deck calls them by the system they stand in for; "(demo)" is said once, in the line under the name.
  const plainName = (name: string) => name.replace(/\s*[(（][^()（）]*(demo|démo|synthetic|デモ|演示|示例)[^()（）]*[)）]\s*$/iu, '') || name;
  type Chip = { text: string; fill: string; color: string; font?: string };
  type Group = { key: 'workiq' | 'plugins' | 'mcp' | 'files'; icon: string; color: string; title: string; sub?: string; chips: Chip[]; rows?: { title: string; sub?: string; chips: Chip[] }[] };
  const groups: Group[] = [];
  if (builtins.length) groups.push({ key: 'workiq', icon: 'workflow', color: C.action, title: 'Work IQ · Microsoft 365', sub: t('deck.workiqSub'), chips: builtins.map((b) => ({ text: b, ...TONE.info })) });
  if (connectors.length) groups.push({ key: 'plugins', icon: 'puzzle', color: C.action, title: t('deck.pluginsGroup'), chips: connectors.map((p) => ({ text: p, ...TONE.info })) });
  if (servers.length || unbuilt.length) {
    groups.push({
      key: 'mcp', icon: 'plug', color: C.action, title: t('deck.mcpGroup'), chips: [],
      rows: [
        ...servers.map((sv) => ({
          title: plainName(sv.name), sub: sv.system ? t('tools.standsInFor', { system: sv.system }) : undefined,
          chips: (x.details.get(sv.id)?.views ?? sv.views ?? []).slice(0, 4).map((view) => ({ text: `▣ ${view.title}`, ...TONE.plain })),
        })),
        ...unbuilt.map((n) => ({ title: n.system, sub: t('deck.toBuild'), chips: n.tools.slice(0, 3).map((tool) => ({ text: tool.name, ...TONE.plain })) })),
      ],
    });
  }
  if (files.length) groups.push({ key: 'files', icon: 'file-text', color: C.muted, title: t('deck.filesGroup'), chips: files.map((f) => ({ text: f, ...TONE.plain })) });

  const subH = (sub?: string) => (sub ? lineH(8.5, Math.min(2, linesOf(sub, inner, 8.5))) + 0.06 : 0);
  const heightOf = (g: Group) => 0.62 + (g.chips.length ? pills(x, null, g.chips, { x: 0, y: 0, w: inner }) + 0.12 : 0)
    + (g.rows ?? []).reduce((n, r) => n + 0.26 + subH(r.sub) + (r.chips.length ? pills(x, null, r.chips, { x: 0, y: 0, w: inner }, 8.5) + 0.08 : 0) + 0.12, 0);
  const total = () => groups.reduce((n, g) => n + heightOf(g) + 0.16, 0) - 0.16;
  const group = (key: Group['key']) => groups.find((g) => g.key === key);
  const drop = (key: Group['key']) => { const i = groups.findIndex((g) => g.key === key); if (i >= 0) groups.splice(i, 1); };
  const trim = (key: Group['key'], n: number) => { const g = group(key); if (g) g.chips = g.chips.slice(0, n); };
  const trimRows = (n: number) => { for (const r of group('mcp')?.rows ?? []) r.chips = r.chips.slice(0, n); };
  // Shrink in order of least loss; the demo servers always stay.
  const shrink = [
    () => drop('files'), () => trim('workiq', 6), () => trimRows(2), () => trim('workiq', 4), () => trim('plugins', 3),
    () => trimRows(1), () => drop('plugins'), () => { for (const r of group('mcp')?.rows ?? []) r.sub = undefined; }, () => trim('workiq', 2),
  ];
  for (const step of shrink) { if (total() <= bottom - top) break; step(); }
  const spare = Math.max(0, bottom - top - total());
  let gy = top + Math.min(spare / 2, 0.3);
  const lines: number[] = [];
  for (const g of groups) {
    const gh = heightOf(g);
    card(x, s, { x: G.x, y: gy, w: G.w, h: gh });
    await badge(x, s, g.icon, { x: G.x + 0.22, y: gy + 0.18 }, 0.34, g.color);
    txt(s, g.title, { x: G.x + 0.66, y: gy + 0.16, w: G.w - 0.86, h: 0.22, size: 11, bold: true, color: C.navy, fit: 'shrink' });
    if (g.sub) txt(s, g.sub, { x: G.x + 0.66, y: gy + 0.37, w: G.w - 0.86, h: 0.2, size: 8.5, color: C.muted, fit: 'shrink' });
    let cy = gy + 0.62;
    if (g.chips.length) cy += pills(x, s, g.chips, { x: G.x + 0.25, y: cy, w: inner }) + 0.12;
    for (const r of g.rows ?? []) {
      txt(s, r.title, { x: G.x + 0.25, y: cy, w: inner, h: 0.24, size: 10.5, bold: true, color: C.navy, fitW: inner });
      cy += 0.26;
      if (r.sub) { const sub = keep(r.sub, inner, 8.5, 2); txt(s, sub.text, { x: G.x + 0.25, y: cy - 0.02, w: inner, h: lineH(8.5, sub.lines), size: 8.5, color: C.muted }); cy += subH(r.sub); }
      if (r.chips.length) cy += pills(x, s, r.chips, { x: G.x + 0.25, y: cy, w: inner }, 8.5) + 0.08;
      cy += 0.12;
    }
    lines.push(gy + Math.min(gh, 1.2) / 2);
    gy += gh + 0.16;
  }

  // Connections: people to the host, the host to what it reaches.
  const arrow = (x1: number, x2: number, y: number, both = false) => s.addShape(x.pptx.ShapeType.line, {
    x: x1, y, w: x2 - x1, h: 0, line: { color: C.action, width: 1.5, endArrowType: 'triangle', ...(both ? { beginArrowType: 'triangle' as const } : {}) },
  });
  const mid = rolesTop + (roles.length * (roleH + roleGap) - roleGap) / 2;
  arrow(P.x + P.w + 0.06, Q.x - 0.06, Math.min(Math.max(mid, Q.y + 0.4), Q.y + Q.h - 0.4), true);
  for (const ly of lines) arrow(Q.x + Q.w + 0.06, G.x - 0.06, Math.min(Math.max(ly, Q.y + 0.3), Q.y + Q.h - 0.3));
  notes(x, s, 'architecture');
}

// ---------------------------------------------------------------------------------------------------------------
// Skills, the MCP Apps people see, the demo

async function skillsSlide(x: Ctx) {
  const { t, w } = x;
  // Every planned skill: the plugin's, and any skill people run inside Word, Excel or PowerPoint.
  const list = w.suggestions.slice(0, 6);
  if (!list.length) return;
  const s = contentSlide(x);
  const top = header(x, s, t('deck.skillsEyebrow'), t('deck.skillsTitle', { count: list.length }), t('deck.skillsSub'));
  const n = list.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const gap = 0.26, cw = (CW - gap * (cols - 1)) / cols, ch = (H - 0.8 - top - gap * (rows - 1)) / rows, iw = cw - 0.6;
  const routeLabel: Record<PlanTarget, Key> = { cowork: 'skills.routing.cowork', autopilot: 'skills.routing.autopilot', cmr: 'skills.routing.cmr', app: 'skills.routing.app' };
  const forged = new Set(w.skills.map((k) => k.suggestionId).filter(Boolean));
  const outSize = 9.5;

  // Lay every card out first, so all of them can share one summary size.
  const plans = list.map((sg, i) => {
    const bx = M + (i % cols) * (cw + gap), by = top + Math.floor(i / cols) * (ch + gap);
    const tf = fit(sg.title, iw, 2, 16, 12, true);
    const tl = linesOf(tf.text, iw, tf.size, true);
    const y = by + 0.72 + lineH(tf.size, tl) + 0.1;
    const footer = sg.conversion ? `${sg.conversion.owner} · ${sg.conversion.measure}` : '';
    const chips = [...sg.builtins.slice(0, 3).map((b) => ({ text: b, ...TONE.info })), ...sg.tools.slice(0, 3).map((tool) => ({ text: tool, ...TONE.plain, font: 'Consolas' }))];
    const chipsH = chips.length && ch > 2.4 ? pills(x, null, chips, { x: 0, y: 0, w: iw }, 8.5) : 0;
    const footH = footer ? 0.42 : 0;
    const avail = by + ch - 0.24 - footH - (chipsH ? chipsH + 0.18 : 0) - y;
    const summary = x.story?.skills.find((k) => k.name === sg.name)?.summary || firstSentence(sg.job);
    const trigger = sg.triggers[0] ? `“${sg.triggers[0]}”` : '';
    const outputs = sg.outputs.map((o) => o.trim()).filter(Boolean).slice(0, 3).map((o) => {
      const c = keep(o, iw - 0.2, outSize, 2);
      return { text: c.text, h: lineH(outSize, c.lines) + 0.08 };
    });
    // Two lines of summary come first, then the request that starts the skill, then what it produces.
    const least = lineH(10, 2) + 0.12;
    const trigH = trigger && avail - least >= 0.5 ? 0.5 : 0;
    const outH = (k: number) => (k ? 0.32 + outputs.slice(0, k).reduce((sum, o) => sum + o.h, 0) : 0);
    let k = outputs.length;
    while (k > 0 && avail - least - trigH < outH(k)) k--;
    const room = avail - trigH - outH(k) - 0.12;
    return { sg, i, bx, by, tf, tl, y, footer, footH, chips, chipsH, summary, trigger, trigH, outputs: outputs.slice(0, k), room };
  });
  const size = Math.min(...plans.map((pl) => fitBox(pl.summary, iw, pl.room, 13, 9.5).size));

  for (const pl of plans) {
    const { sg, bx, by } = pl;
    card(x, s, { x: bx, y: by, w: cw, h: ch });
    let px = bx + 0.3;
    px += pill(x, s, t(routeLabel[routingNow(sg.routing)]), { x: px, y: by + 0.3 }, { ...TONE.info, size: 8.5, bold: true, h: 0.26 }) + 0.08;
    if (forged.has(sg.id)) pill(x, s, `✓ ${t('skills.forged')}`, { x: px, y: by + 0.3 }, { ...TONE.good, size: 8.5, bold: true, h: 0.26 });
    txt(s, pl.tf.text, { x: bx + 0.3, y: by + 0.72, w: iw, h: lineH(pl.tf.size, pl.tl), size: pl.tf.size, bold: true, color: C.navy });
    let y = pl.y;
    const sf = fitBox(pl.summary, iw, pl.room, size, size);
    txt(s, sf.text, { x: bx + 0.3, y, w: iw, h: lineH(sf.size, sf.lines), size: sf.size, color: C.body });
    y += lineH(sf.size, sf.lines) + 0.12;
    if (pl.trigH) {
      const qf = fit(pl.trigger, iw, 2, 10.5, 9);
      txt(s, qf.text, { x: bx + 0.3, y, w: iw, h: lineH(qf.size, Math.min(2, linesOf(qf.text, iw, qf.size))), size: qf.size, italic: true, color: C.link });
      y += pl.trigH;
    }
    if (pl.outputs.length) {
      txt(s, t('deck.produces').toLocaleUpperCase(x.locale), { x: bx + 0.3, y, w: iw, h: 0.22, size: 8, bold: true, color: C.eyebrow, charSpacing: 2 });
      y += 0.3;
      for (const out of pl.outputs) {
        disc(x, s, bx + 0.36, y + lineH(outSize) / 2, 0.08, C.action);
        txt(s, out.text, { x: bx + 0.5, y, w: iw - 0.2, h: out.h - 0.06, size: outSize, color: C.body });
        y += out.h;
      }
    }
    if (pl.chipsH) pills(x, s, pl.chips, { x: bx + 0.3, y: by + ch - 0.24 - pl.footH - pl.chipsH, w: iw }, 8.5);
    if (pl.footer) txt(s, keep(pl.footer, iw, 8.5, 2).text, { x: bx + 0.3, y: by + ch - 0.18 - pl.footH, w: iw, h: pl.footH, size: 8.5, color: C.muted, valign: 'bottom' });
  }
  notes(x, s, 'skills');
}

type AppView = { title: string; purpose: string; moment?: string; skill?: string; tool: string; blocks: string[]; brand: NonNullable<ServerDetail['brand']> };
/** The views of every demo server, those that collect input first and results last. */
function appViews(x: Ctx): AppView[] {
  const rank: Record<string, number> = { collect: 0, review: 1, present: 2, record: 3 };
  return x.w.servers.flatMap((sv) => {
    const detail = x.details.get(sv.id);
    const brand = detail?.brand ?? { name: sv.name.replace(/\s*\((demo|synthetic)[^)]*\)\s*/gi, ''), primary: C.action, accent: C.link, logoText: sv.name.slice(0, 2).toUpperCase() };
    const views: AppView[] = detail?.views?.length
      ? detail.views.map((v) => ({ title: v.title, purpose: v.purpose, moment: v.moment, skill: v.skill, tool: v.tools[0] ?? '', blocks: v.blocks, brand }))
      : (sv.views ?? []).map((v) => ({ title: v.title, purpose: v.purpose, moment: v.moment, skill: v.skill, tool: v.tool, blocks: v.purpose === 'review' ? ['kpis', 'review'] : v.purpose === 'collect' ? ['picker'] : ['kpis', 'chart', 'table'], brand }));
    return views;
  }).sort((a, b) => (rank[a.purpose] ?? 9) - (rank[b.purpose] ?? 9)).slice(0, 6);
}

/** A sketch of one MCP App view: its branded header and the blocks it is made of, in grey. */
function mockup(x: Ctx, s: Slide, b: Box, view: AppView) {
  const { t } = x;
  const P = x.pptx.ShapeType, primary = strip(view.brand.primary || C.action), accent = strip(view.brand.accent || view.brand.primary || C.link);
  const rect = (r: Box, color: string, radius = 0.03) => s.addShape(P.roundRect, { ...r, rectRadius: radius, fill: { color }, line: { color, width: 0 } });
  s.addShape(P.rect, { ...b, fill: { color: C.white }, line: { color: C.line, width: 0.75 }, shadow: shadow() });
  const pillText = view.purpose === 'collect' ? t('view.yourInput') : view.purpose === 'review' ? t('view.needsApproval') : view.brand.name;
  const pw = Math.min(1.25, textW(pillText, 7, true) + 0.22);
  // The header grows with the title: one line when it fits, two when not.
  const titleW = b.w - pw - 0.72;
  const tf = linesOf(view.title, titleW, 8.5, true) === 1 ? fit(view.title, titleW, 1, 9.5, 8.5, true) : fit(view.title, titleW, 2, 9, 7.5, true);
  const tl = Math.min(2, linesOf(tf.text, titleW, tf.size, true));
  const hh = Math.min(0.62, Math.max(0.38, lineH(tf.size, tl) + 0.18));
  s.addShape(P.rect, { x: b.x, y: b.y, w: b.w, h: hh, fill: { color: primary }, line: { color: primary, width: 0 } });
  s.addShape(P.rect, { x: b.x, y: b.y + hh, w: b.w, h: 0.04, fill: { color: accent }, line: { color: accent, width: 0 } });
  // The brand's monogram: its first three letters at most, as a logo would show them.
  txt(s, [...(view.brand.logoText || '')].slice(0, 3).join(''), { x: b.x + 0.12, y: b.y + (hh - 0.3) / 2, w: 0.3, h: 0.3, size: 7, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', shape: P.roundRect, rectRadius: 0.06, fill: { color: 'FFFFFF', transparency: 78 } });
  txt(s, pillText, { x: b.x + b.w - pw - 0.12, y: b.y + (hh - 0.22) / 2, w: pw, h: 0.22, size: 7, bold: true, color: primary, align: 'center', valign: 'middle', shape: P.roundRect, rectRadius: 0.11, fill: { color: 'FFFFFF' }, fitW: pw - 0.1 });
  txt(s, tf.text, { x: b.x + 0.5, y: b.y, w: titleW, h: hh, size: tf.size, bold: true, color: 'FFFFFF', valign: 'middle' });

  // The blocks that define the view come first; summary blocks join only when there is room. All stretch to fill.
  const inner = { x: b.x + 0.14, w: b.w - 0.28 };
  const top = b.y + hh + 0.16, end = b.y + b.h - 0.14, room = end - top, gapY = 0.1;
  const grey = C.tile, mid = C.line, soft = C.wash;
  const least: Record<string, number> = { hero: 0.42, kpis: 0.4, chart: 0.5, table: 0.5, cards: 0.46, board: 0.62, timeline: 0.5, checklist: 0.46, fields: 0.42, review: 0.74, picker: 0.96, form: 0.6, actions: 0.22, note: 0.26 };
  const defining: Record<string, string[]> = { review: ['review', 'checklist', 'table'], collect: ['picker', 'form', 'fields'], present: ['chart', 'board', 'timeline', 'cards', 'table'], record: ['timeline', 'table', 'checklist'] };
  const order = ['review', 'picker', 'form', 'board', 'timeline', 'chart', 'table', 'cards', 'checklist', 'fields', 'hero', 'kpis', 'note', 'actions'];
  const rank = (k: string) => { const p = (defining[view.purpose] ?? []).indexOf(k); return p >= 0 ? p : 10 + (order.indexOf(k) >= 0 ? order.indexOf(k) : 20); };
  const blocks = [...new Set(view.blocks)].filter((k) => k in least);
  const sorted = [...blocks].sort((p, q) => rank(p) - rank(q));
  const chosen = new Set<string>();
  // The block that defines the view always shows, squeezed when it must be; others join while there is room.
  let used = sorted.length ? Math.min(room, least[sorted[0]]) : 0;
  if (sorted.length) chosen.add(sorted[0]);
  for (const k of sorted.slice(1)) {
    if (used + least[k] + gapY <= room) { chosen.add(k); used += least[k] + gapY; }
  }
  const fixed = new Set(['kpis', 'hero', 'actions', 'note']);
  const flex = blocks.filter((k) => chosen.has(k) && !fixed.has(k));
  const extra = Math.max(0, room - used) / Math.max(1, flex.length);
  let y = top;
  const X = inner.x, Wd = inner.w;
  for (const kind of blocks.filter((k) => chosen.has(k))) {
    const bh = Math.min(room, least[kind] + (fixed.has(kind) ? 0 : extra));
    if (kind === 'kpis' || kind === 'hero') {
      const k = kind === 'hero' ? 1 : Wd < 2.2 ? 2 : 3, kw = (Wd - 0.1 * (k - 1)) / k;
      for (let i = 0; i < k; i++) {
        rect({ x: X + i * (kw + 0.1), y, w: kw, h: bh }, soft, 0.05);
        rect({ x: X + i * (kw + 0.1) + 0.08, y: y + 0.08, w: kw * 0.5, h: 0.06 }, mid);
        rect({ x: X + i * (kw + 0.1) + 0.08, y: y + 0.2, w: kw * (kind === 'hero' ? 0.25 : 0.35), h: Math.min(0.16, bh - 0.26) }, i === 0 ? primary : accent);
      }
    } else if (kind === 'chart') {
      const bars = Math.max(5, Math.min(10, Math.floor(Wd / 0.32)));
      for (let i = 0; i < bars; i++) {
        const v = 0.25 + ((i * 37 + view.title.length * 13) % 65) / 100;
        rect({ x: X + i * (Wd / bars) + 0.035, y: y + bh * (1 - v), w: Wd / bars - 0.07, h: bh * v }, i % 3 === 0 ? accent : primary, 0.02);
      }
      s.addShape(P.line, { x: X, y: y + bh, w: Wd, h: 0, line: { color: mid, width: 0.75 } });
    } else if (kind === 'table') {
      const rowsN = Math.max(3, Math.min(9, Math.floor(bh / 0.17))), rh = bh / rowsN;
      for (let i = 0; i < rowsN; i++) {
        const ry = y + i * rh;
        if (i === 0) { rect({ x: X, y: ry, w: Wd, h: rh - 0.04 }, grey); continue; }
        rect({ x: X + 0.06, y: ry + rh / 2 - 0.035, w: Wd * 0.4, h: 0.07 }, mid);
        rect({ x: X + Wd * 0.52, y: ry + rh / 2 - 0.035, w: Wd * 0.18, h: 0.07 }, grey);
        rect({ x: X + Wd * 0.8, y: ry + rh / 2 - 0.06, w: Wd * 0.16, h: 0.12 }, i % 3 === 1 ? accent : soft, 0.06);
      }
    } else if (kind === 'checklist' || kind === 'timeline') {
      const rowsN = Math.max(2, Math.min(7, Math.floor(bh / 0.2))), rh = bh / rowsN;
      if (kind === 'timeline') s.addShape(P.line, { x: X + 0.07, y: y + rh / 2, w: 0, h: bh - rh, line: { color: mid, width: 1 } });
      for (let i = 0; i < rowsN; i++) {
        const ry = y + i * rh + rh / 2;
        disc(x, s, X + 0.07, ry, kind === 'timeline' ? 0.1 : 0.12, kind === 'timeline' ? (i === 0 ? accent : primary) : i % 4 === 1 ? C.warn : C.good);
        rect({ x: X + 0.22, y: ry - 0.035, w: Wd * (0.38 + ((i * 17) % 20) / 100), h: 0.07 }, mid);
        rect({ x: X + Wd * 0.74, y: ry - 0.035, w: Wd * 0.2, h: 0.07 }, grey);
      }
    } else if (kind === 'cards' || kind === 'board') {
      const k = kind === 'board' ? 3 : 2, kw = (Wd - 0.1 * (k - 1)) / k;
      for (let i = 0; i < k; i++) {
        const cx = X + i * (kw + 0.1);
        rect({ x: cx, y, w: kw, h: bh }, soft, 0.05);
        rect({ x: cx + 0.08, y: y + 0.1, w: kw * 0.55, h: 0.07 }, i === 0 ? primary : mid);
        if (kind === 'board') {
          const items = Math.max(1, Math.floor((bh - 0.3) / 0.3)) - (i === 2 ? 1 : 0);
          for (let j = 0; j < Math.max(1, items); j++) {
            rect({ x: cx + 0.06, y: y + 0.26 + j * 0.3, w: kw - 0.12, h: 0.24 }, 'FFFFFF', 0.04);
            rect({ x: cx + 0.12, y: y + 0.34 + j * 0.3, w: (kw - 0.24) * 0.7, h: 0.06 }, j === 0 && i === 0 ? accent : grey);
          }
        } else {
          for (let j = 0; j < Math.max(1, Math.floor((bh - 0.24) / 0.14)); j++) rect({ x: cx + 0.08, y: y + 0.26 + j * 0.14, w: kw * (0.8 - (j % 2) * 0.2), h: 0.06 }, grey);
        }
      }
    } else if (kind === 'review' || kind === 'picker') {
      const off = kind === 'picker' ? 0.24 : 0;
      if (kind === 'picker') for (let i = 0; i < 3; i++) rect({ x: X + i * 0.62, y, w: 0.54, h: 0.14 }, i === 0 ? primary : grey, 0.07);
      const rowsN = Math.max(1, Math.floor((bh - off - 0.28) / 0.22));
      for (let i = 0; i < rowsN; i++) {
        const ry = y + off + i * 0.22, on = kind === 'picker' ? i % 3 !== 2 : i !== 1;
        s.addShape(P.rect, { x: X, y: ry, w: 0.11, h: 0.11, fill: { color: on ? primary : 'FFFFFF' }, line: { color: on ? primary : mid, width: 0.75 } });
        rect({ x: X + 0.2, y: ry + 0.02, w: Wd * (0.42 + ((i * 23) % 18) / 100), h: 0.07 }, mid);
        if (kind === 'review') rect({ x: X + Wd * 0.74, y: ry, w: Wd * 0.16, h: 0.11 }, i === 1 ? 'FBE7C6' : 'DDF3E6', 0.05);
        else rect({ x: X + Wd * 0.74, y: ry + 0.02, w: Wd * 0.16, h: 0.07 }, grey);
      }
      rect({ x: X + Wd - 0.9, y: y + bh - 0.2, w: 0.9, h: 0.2 }, primary, 0.05);
      if (kind === 'review') rect({ x: X + Wd - 1.9, y: y + bh - 0.2, w: 0.9, h: 0.2 }, grey, 0.05);
    } else if (kind === 'form') {
      const fieldsN = Math.max(1, Math.floor((bh - 0.28) / 0.28));
      for (let i = 0; i < fieldsN; i++) {
        rect({ x: X, y: y + i * 0.28, w: Wd * 0.3, h: 0.06 }, mid);
        s.addShape(P.roundRect, { x: X, y: y + i * 0.28 + 0.09, w: Wd, h: 0.14, rectRadius: 0.03, fill: { color: 'FFFFFF' }, line: { color: mid, width: 0.75 } });
      }
      rect({ x: X + Wd - 0.8, y: y + bh - 0.2, w: 0.8, h: 0.2 }, primary, 0.05);
    } else if (kind === 'fields') {
      const rowsN = Math.max(1, Math.floor(bh / 0.24));
      for (let i = 0; i < rowsN * 2; i++) {
        const fx = X + (i % 2) * (Wd / 2), fy = y + Math.floor(i / 2) * 0.24;
        rect({ x: fx, y: fy, w: Wd * 0.18, h: 0.05 }, grey);
        rect({ x: fx, y: fy + 0.09, w: Wd * 0.3, h: 0.07 }, mid);
      }
    } else if (kind === 'actions') {
      rect({ x: X, y, w: 0.8, h: 0.22 }, primary, 0.05);
      rect({ x: X + 0.9, y, w: 0.8, h: 0.22 }, grey, 0.05);
    } else if (kind === 'note') {
      rect({ x: X, y, w: Wd, h: bh }, 'FFF7E6', 0.04);
      rect({ x: X + 0.1, y: y + bh / 2 - 0.03, w: Wd * 0.7, h: 0.06 }, 'F1DDB2');
    }
    y += bh + gapY;
  }
}

async function appsSlide(x: Ctx) {
  const { t } = x;
  const views = appViews(x);
  if (!views.length) return;
  const s = contentSlide(x);
  const brands = [...new Set(views.map((v) => v.brand.name).filter(Boolean))];
  const top = header(x, s, t('deck.appsEyebrow'), t('deck.appsTitle'), brands.length === 1 ? t('deck.appsSub', { brand: brands[0] }) : t('deck.appsSubPlain'));
  const n = views.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const gap = 0.32, caption = 0.69;
  const cw = Math.min(4.4, (CW - gap * (cols - 1)) / cols), ch = Math.min(3.6, (H - 0.8 - top - (gap + caption) * rows + gap) / rows);
  const ox = M + (CW - (cw * cols + gap * (cols - 1))) / 2;
  for (let i = 0; i < n; i++) {
    const v = views[i], bx = ox + (i % cols) * (cw + gap), by = top + Math.floor(i / cols) * (ch + caption + gap);
    mockup(x, s, { x: bx, y: by, w: cw, h: ch }, v);
    const purpose = (['collect', 'review', 'present', 'record'].includes(v.purpose) ? t(`tools.purpose.${v.purpose as 'collect'}`) : v.purpose).toLocaleUpperCase(x.locale);
    txt(s, [
      { text: purpose, options: { bold: true, color: C.link, fontSize: 8, charSpacing: 1.5 } },
      { text: v.moment ? `   ${v.moment}` : '', options: { color: C.muted, fontSize: 9 } },
    ], { x: bx, y: by + ch + 0.08, w: cw, h: 0.34, size: 9, fit: 'shrink' });
    if (v.tool) {
      const tool = monoLine(v.tool, cw, 8);
      txt(s, tool.text, { x: bx, y: by + ch + 0.45, w: cw, h: 0.2, size: tool.size, color: C.muted, font: 'Consolas' });
    }
  }
  notes(x, s, 'apps');
}

/**
 * The demo steps: the demo design's when there is one (its prompts use its documents, and the film shows the same task), else the
 * story's, else one per plugin skill and one per view.
 */
function demoSteps(x: Ctx): DeckStory['demo'] {
  const kit = x.w.demoKit;
  if (kit?.steps.length) return kit.steps.slice(0, 5).map((s) => ({ title: s.title, say: s.ask || s.prompt, shows: s.shows, ...(s.skill ? { skill: s.skill } : {}), ...(s.tool ? { tool: s.tool } : {}), ...(s.view ? { view: s.view } : {}) }));
  if (x.story?.demo?.length) return x.story.demo;
  const steps: DeckStory['demo'] = [];
  for (const sg of x.w.suggestions.filter((g) => inPlugin(g.routing)).slice(0, 2)) {
    steps.push({ title: sg.title, say: sg.triggers[0], shows: firstSentence(sg.job), skill: sg.name });
  }
  for (const v of appViews(x).slice(0, Math.max(0, 5 - steps.length))) steps.push({ title: v.title, shows: v.moment ?? '', view: v.title, tool: v.tool });
  return steps.slice(0, 5);
}

async function demoSlide(x: Ctx) {
  const { t } = x;
  const steps = demoSteps(x);
  if (!steps.length) return;
  const s = contentSlide(x);
  const top = header(x, s, t('deck.demoEyebrow'), t('deck.demoTitle'), t('deck.demoSub'));
  const n = steps.length, gap = 0.22, cw = (CW - gap * (n - 1)) / n, iw = cw - 0.44;
  const lineY = top + 0.3, cardY = top + 0.78, ch = H - 0.8 - cardY;
  // Every card shares one title size and one text size, the largest that fits them all.
  const ts = Math.min(...steps.map((st) => fit(st.title, iw, 2, 14, 11, true).size));
  const plans = steps.map((st) => {
    const tf = fit(st.title, iw, 2, ts, ts, true);
    const tl = linesOf(tf.text, iw, ts, true);
    let y = cardY + 0.24 + lineH(ts, tl) + 0.14;
    // The prompt to type, whole when it fits. A long one shows its opening whole sentences and, in a deck with notes, says the
    // full prompt is there; one whose first sentence alone is too long is left to the notes rather than cut.
    const pw = cw - 0.84, quoted = st.say ? `“${st.say}”` : '';
    let say = st.say ? fit(quoted, pw, 4, 10.5, 9) : undefined;
    let sayLines = say ? linesOf(say.text, pw, say.size) : 0;
    if (say && st.say && say.text !== tidyText(quoted)) {
      const size = floorOf(9), note = x.talk ? t('deck.demoPromptInNotes') : '';
      const lead = fitRows(st.say, pw - 0.06, size, note ? 3 : 4);
      const leads = lead.lines <= (note ? 3 : 4);
      say = leads ? { text: `“${lead.text}”${note ? `\n${note}` : ''}`, size } : note ? { text: note, size } : undefined;
      sayLines = (leads ? lead.lines : 0) + (note ? linesOf(note, pw, size) : 0);
    }
    const sayH = say ? lineH(say.size, sayLines) + 0.24 : 0;
    if (say) y += sayH + 0.14;
    // Tool names shrink to fit rather than lose their ends, one pill each (a step may name several); the view's title gets two lines.
    const monoSize = (name: string) => Math.max(6.5, Math.min(8, ((iw - 0.28) * 72) / ([...name].length * MONO)));
    const tools = (st.tool ?? '').split(/\s*[,;]\s*/).map((name) => name.trim()).filter(Boolean);
    const tags = [
      ...(st.skill ? [{ text: st.skill, ...TONE.info }] : []),
      ...tools.map((name) => ({ text: name, ...TONE.plain, font: 'Consolas', size: monoSize(name) })),
    ] as { text: string; fill: string; color: string; font?: string; size?: number }[];
    const view = st.view ? keep(`▣ ${st.view}`, iw - 0.24, 8, 2) : undefined;
    const viewH = view ? lineH(8, view.lines) + 0.14 : 0;
    const pillsH = pills(x, null, tags, { x: 0, y: 0, w: iw }, 8);
    const tagsH = pillsH + (view ? (pillsH ? 0.08 : 0) + viewH : 0);
    return { st, tf, tl, say, sayH, y, tags, pillsH, view, viewH, tagsH, room: cardY + ch - 0.22 - (tagsH ? tagsH + 0.12 : 0) - y };
  });
  const shown = plans.filter((pl) => pl.st.shows && pl.room > 0.2);
  const bs = shown.length ? Math.min(...shown.map((pl) => fitBox(pl.st.shows, iw, pl.room, 12, 9).size)) : 11;
  if (n > 1) s.addShape(x.pptx.ShapeType.line, { x: M + cw / 2, y: lineY, w: (n - 1) * (cw + gap), h: 0, line: { color: C.line, width: 2 } });
  for (let i = 0; i < n; i++) {
    const pl = plans[i], bx = M + i * (cw + gap);
    disc(x, s, bx + cw / 2, lineY, 0.56, C.action);
    txt(s, String(i + 1), { x: bx + cw / 2 - 0.28, y: lineY - 0.28, w: 0.56, h: 0.56, size: 16, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    card(x, s, { x: bx, y: cardY, w: cw, h: ch });
    txt(s, pl.tf.text, { x: bx + 0.22, y: cardY + 0.24, w: iw, h: lineH(ts, pl.tl), size: ts, bold: true, color: C.navy });
    if (pl.say) {
      const sy = cardY + 0.24 + lineH(ts, pl.tl) + 0.14;
      panel(x, s, { x: bx + 0.22, y: sy, w: iw, h: pl.sayH }, C.tile);
      await icon(x, s, 'message-square-text', { x: bx + 0.32, y: sy + 0.12, w: 0.2, h: 0.2 }, `#${C.link}`);
      txt(s, pl.say.text, { x: bx + 0.58, y: sy + 0.12, w: cw - 0.9, h: pl.sayH - 0.2, size: pl.say.size, italic: true, color: C.ink });
    }
    if (pl.st.shows && pl.room > 0.2) {
      const shf = fitBox(pl.st.shows, iw, pl.room, bs, bs);
      txt(s, shf.text, { x: bx + 0.22, y: pl.y, w: iw, h: lineH(bs, shf.lines), size: bs, color: C.body });
    }
    let ty = cardY + ch - 0.22 - pl.tagsH;
    if (pl.pillsH) ty += pills(x, s, pl.tags, { x: bx + 0.22, y: ty, w: iw }, 8) + 0.08;
    if (pl.view) {
      panel(x, s, { x: bx + 0.22, y: ty, w: iw, h: pl.viewH }, C.wash);
      txt(s, pl.view.text, { x: bx + 0.34, y: ty + 0.07, w: iw - 0.24, h: pl.viewH - 0.14, size: 8, color: C.navy });
    }
  }
  notes(x, s, 'demo', demoNotes(x, steps));
}

/** Every prompt in full, with the files it uses and what to point out, and the planted issue: the presenter runs the demo from these notes. */
function demoNotes(x: Ctx, steps: DeckStory['demo']): string | undefined {
  const { t } = x;
  const kit = x.w.demoKit;
  if (kit?.steps.length) {
    const story = meetingStory(x.w, kit, t, x.locale);
    return [
      `${story.role}: ${story.why}`,
      `${t('seller.whySkill')}: ${story.method}`,
      `${t('seller.finished')}: ${story.result} ${story.decision}`,
      story.estimated_credits, story.pilot_question,
      ...kit.steps.slice(0, 5).map((s, i) => [
        `${i + 1}. ${s.title}`,
        `${t('deck.demoType')} “${s.prompt}”`,
        s.documents.length ? `${t('deck.demoFiles')} ${s.documents.join(', ')}` : '',
        `${t('deck.demoShows')} ${s.shows}`,
        `${t('deck.demoValue')} ${s.value}`,
      ].filter(Boolean).join('\n')),
      kit.flaw ? `${t('deck.demoFlaw', { step: kit.flaw.step, file: kit.flaw.document })} ${kit.flaw.what} ${kit.flaw.catch}` : '',
      t('deck.demoFilesNote'),
    ].filter(Boolean).join('\n\n');
  }
  const prompts = steps.filter((step) => step.say).map((step) => `${t('deck.demoType')} “${step.say}”`).join('\n');
  return prompts ? `${t('deck.demoSuggested')}\n${prompts}` : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// Next steps and the appendix

async function nextSlide(x: Ctx) {
  const { t, w, c, r, f, locale } = x;
  const pilot = w.pilot ?? (x.pack?.pilotDraft ? undefined : x.pack?.pilot);
  const lead = headline(x), readout = Boolean(lead?.actual?.trim());
  const step = (i: 1 | 2 | 3) => ({ title: t(`deck.next${i}Title`), detail: t(`deck.next${i}Detail`) });
  // A deck that does not price the work leaves out the credits and the budget: the last step says what the pilot measures instead.
  const planned = x.story?.next?.length ? x.story.next
    : x.priced ? [step(1), step(2), step(3)]
      : [step(1), step(2), { title: t('deck.next3Title'), detail: diagramFacts(x, true) ?? t('deck.proofBaselines') }];
  // Validating the case is always the last step: the planning estimates become a full assessment with the pilot's measured KPIs.
  const steps = readout
    ? (['scale', 'extend', 'stop'] as const).map((k) => ({ title: t(`pack.decision.${k}`), detail: t(`pack.decision.${k}Detail`) }))
    : x.priced && planned.length < 4 ? [...planned, { title: t('deck.next4Title'), detail: t('deck.next4Detail') }] : planned;
  const s = contentSlide(x);
  // The closing picture stands to the right of the title.
  const top = header(x, s, t('deck.nextEyebrow'), readout ? t('pack.decision.eyebrow') : decisionAction(x, lead), undefined, x.imageSlots ? CW - 3 : CW);
  if (x.imageSlots) {
    const { customer, process } = w.context;
    await imageSlot(x, s, {
      id: 'closing', box: { x: W - M - 2.6, y: 0.3, w: 2.6, h: 0.95 },
      prompt: `Abstract illustration of work flowing smoothly from many documents into one reviewed answer, navy and sky blue on white, no text, no logos; the theme is ${process} at ${customer}.`,
      alt: 'Abstract illustration of work flowing from many documents into one reviewed answer.',
    });
  }
  // The banner explains the two kinds of KPI, when the proof of success shows them. Without the case's prices, the cost per item is not a measure.
  const proof = c && r && f ? proofOfSuccess(c, r, f).filter((p) => x.priced || p.kind !== 'cost') : [];
  const banner = !pilot && proof.some((p) => p.indicator);
  const bannerY = H - 1.3, bottom = banner ? bannerY - 0.16 : H - 0.8;

  // The steps, joined by a line.
  const L = { x: M, w: 6.3 };
  const stepH = (bottom - top) / steps.length;
  if (steps.length > 1) s.addShape(x.pptx.ShapeType.line, { x: L.x + 0.3, y: top + 0.3, w: 0, h: stepH * (steps.length - 1), line: { color: C.line, width: 2 } });
  steps.forEach((st, i) => {
    const sy = top + i * stepH;
    disc(x, s, L.x + 0.3, sy + 0.3, 0.6, C.action);
    txt(s, String(i + 1), { x: L.x, y: sy, w: 0.6, h: 0.6, size: 18, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    const tf = fit(st.title, L.w - 0.9, 1, 17, 13, true);
    txt(s, tf.text, { x: L.x + 0.85, y: sy + 0.06, w: L.w - 0.9, h: 0.4, size: tf.size, bold: true, color: C.navy });
    const df = fit(st.detail, L.w - 0.9, Math.max(1, Math.floor((stepH - 0.6) / lineH(12))), 12, 10);
    txt(s, df.text, { x: L.x + 0.85, y: sy + 0.5, w: L.w - 0.9, h: stepH - 0.62, size: df.size, color: C.body });
  });

  // The proof of success, and the questions still open; each row as tall as its text.
  const R = { x: M + L.w + 0.45, w: CW - L.w - 0.45 };
  type Measure = { name: string; type?: { text: string; fill: string; color: string }; value?: string };
  // The KPIs the team answers for, the time per item and the cost of an item; without a case, the measures the skills name.
  const typeOf = (row: { indicator?: Indicator; kind: 'kpi' | 'time' | 'cost' }) => row.kind === 'cost'
    ? { text: t('case.chartCost'), ...TONE.plain }
    : row.indicator ? { text: t(indicatorKey[row.indicator]), ...INDICATOR_TINT[row.indicator] } : undefined;
  let measures: Measure[] = pilot?.kpis.length ? pilot.kpis.map((kp) => ({
    name: kp.name, value: `${kp.baseline || '—'} ${arrow(locale)} ${kp.target || '—'}`,
    type: { text: kp.actual?.trim() || t('pack.verdict.notMeasured'), ...(kp.actual?.trim() ? TONE.info : TONE.plain) },
  })) : proof.map((p) => ({ name: p.name, value: p.movement, type: typeOf(p) }));
  if (!measures.length && lead) measures = [{ name: lead.name, value: `${lead.baseline || '—'} ${arrow(locale)} ${lead.target || '—'}` }];
  if (!measures.length) measures = w.suggestions.filter((sg) => sg.conversion?.measure).slice(0, 5).map((sg) => ({ name: sg.conversion!.measure }));
  const conversion = w.suggestions.find((sg) => sg.conversion?.owner && sg.conversion.period)?.conversion;
  const footer = pilot ? [
    `${t('pack.role.owner')}: ${lead?.owner || t('pack.toName')}`,
    `${t('pack.pilot.readout')}: ${dayText(x, pilot.readout) || t('pack.toConfirm')}`,
  ].join(' · ') : [conversion ? t('deck.proofFooter', { owner: conversion.owner, period: conversion.period }) : '', t('deck.proofBaselines')].filter(Boolean).join(' · ');
  const nameW = R.w * 0.5 - (pilot ? 0.56 : 0.3), typeW = pilot ? 1.26 : 0.95, valueW = R.w - 0.48 - nameW - typeW - 0.2;
  const rowOf = (m: Measure) => {
    const nf = fit(m.name, nameW, 2, 10.5, 9);
    const lines = Math.min(2, linesOf(nf.text, nameW, nf.size));
    return { ...m, nf, lines, h: Math.max(0.4, lineH(nf.size, lines) + 0.16) };
  };
  const head = 0.66, proofHead = 0.98, footH = footer ? lineH(8, linesOf(footer, R.w - 0.48, 8)) + 0.16 : 0.12;
  let rows = measures.map(rowOf);
  while (rows.length > 1 && proofHead + rows.reduce((n, q) => n + q.h, 0) + footH > bottom - top) rows = rows.slice(0, -1);
  const mH = rows.length ? proofHead + rows.reduce((n, q) => n + q.h, 0) + footH : 0;
  let y = top;
  if (rows.length) {
    card(x, s, { x: R.x, y, w: R.w, h: mH });
    await badge(x, s, 'target', { x: R.x + 0.24, y: y + 0.2 }, 0.34, C.action);
    txt(s, t('deck.measure').toLocaleUpperCase(locale), { x: R.x + 0.7, y: y + 0.26, w: R.w - 0.9, h: 0.24, size: 9.5, bold: true, color: C.eyebrow, charSpacing: 2 });
    // Column titles: the measure, its type, and where it moves from and to.
    const tx = R.x + 0.24, cy = y + 0.66;
    const colTitle = (text: string, cx: number, cw: number, align: 'left' | 'right' = 'left') => txt(s, text.toLocaleUpperCase(locale), { x: cx, y: cy, w: cw, h: 0.2, size: 7.5, bold: true, color: C.eyebrow, charSpacing: 1, align, fitW: cw });
    colTitle(t('deck.proofMeasure'), tx, nameW);
    if (rows.some((q) => q.type)) colTitle(t(pilot ? 'pack.col.actual' : 'deck.proofType'), tx + nameW + 0.1, typeW);
    colTitle(t('deck.proofTarget'), R.x + R.w - 0.24 - valueW, valueW, 'right');
    let my = y + proofHead - 0.06;
    rows.forEach((q) => {
      s.addShape(x.pptx.ShapeType.line, { x: tx, y: my, w: R.w - 0.48, h: 0, line: { color: C.line, width: 0.5 } });
      txt(s, q.nf.text, { x: tx, y: my, w: nameW, h: q.h, size: q.nf.size, color: C.body, valign: 'middle' });
      if (q.type) pill(x, s, q.type.text, { x: tx + nameW + 0.1, y: my + (q.h - 0.24) / 2 }, { size: 8, fill: q.type.fill, color: q.type.color, bold: true, h: 0.24, maxW: typeW });
      if (q.value) {
        const vf = fit(q.value, valueW, 1, 11.5, 8.5, true);
        txt(s, vf.text, { x: R.x + R.w - 0.24 - valueW, y: my, w: valueW, h: q.h, size: vf.size, bold: true, color: C.navy, align: 'right', valign: 'middle' });
      }
      my += q.h;
    });
    const ff = fitBox(footer, R.w - 0.48, footH - 0.1, 8, 7);
    txt(s, ff.text, { x: tx, y: my + 0.08, w: R.w - 0.48, h: footH - 0.1, size: ff.size, color: C.faint });
    y += mH + 0.22;
  }
  // As many open questions as the space left can take.
  const qw = R.w - 0.48;
  const open = (w.questions ?? []).filter((q) => !q.answer).map((q) => { const f = fit(q.text, qw - 0.18, 3, 10.5, 9); return { f, h: lineH(f.size, Math.min(3, linesOf(f.text, qw - 0.18, f.size))) + 0.14 }; });
  let qs = open.slice(0, 4);
  while (qs.length && y + head + qs.reduce((n, q) => n + q.h, 0) + 0.1 > bottom) qs = qs.slice(0, -1);
  if (qs.length) {
    const qH = head + qs.reduce((n, q) => n + q.h, 0) + 0.1;
    card(x, s, { x: R.x, y, w: R.w, h: qH });
    await badge(x, s, 'message-square-text', { x: R.x + 0.24, y: y + 0.2 }, 0.34, C.warn);
    txt(s, t('deck.openQuestions').toLocaleUpperCase(locale), { x: R.x + 0.7, y: y + 0.26, w: R.w - 0.9, h: 0.24, size: 9.5, bold: true, color: C.eyebrow, charSpacing: 2 });
    let qy = y + head;
    for (const q of qs) {
      disc(x, s, R.x + 0.3, qy + lineH(q.f.size) / 2, 0.07, C.warn);
      txt(s, q.f.text, { x: R.x + 0.42, y: qy, w: qw - 0.18, h: q.h - 0.1, size: q.f.size, color: C.body });
      qy += q.h;
    }
  }
  if (banner) {
    panel(x, s, { x: M, y: bannerY, w: CW, h: 0.56 }, C.tile);
    const bf = fit(lead ? t('walkthrough.fb.question', { measure: lead.name }) : t('deck.proofBanner'), CW - 0.6, 2, 14, 10.5, true);
    txt(s, bf.text, { x: M + 0.3, y: bannerY, w: CW - 0.6, h: 0.56, size: bf.size, bold: true, color: C.ink, align: 'center', valign: 'middle' });
    if (x.priced) txt(s, basisNote(x), { x: M, y: H - 0.66, w: CW, h: 0.22, size: 9, italic: true, color: C.faint });
  }
  notes(x, s, 'next', banner ? t('deck.proofBanner') : undefined);
}

/** Where the outcomes' numbers come from: each KPI's goal, its calculation in one line, and the sources and assumptions behind its figures. */
async function outcomeAppendix(x: Ctx) {
  const { t, c, r, f } = x;
  if (!c || !r || !f || !c.outcomes.length) return;
  const col = [1.7, 2.35, 3.45], gapX = 0.12, padX = 0.15;
  const srcW = CW - 2 * padX - col.reduce((n, w) => n + w, 0) - col.length * gapX;
  const xs: number[] = [];
  let cx = M + padX;
  for (const w of [...col, srcW]) { xs.push(cx); cx += w + gapX; }
  // Each source in three lines at most, or in two when that keeps every outcome on one slide.
  const entriesFor = (most: number) => c.outcomes.map((o, i) => {
    const res = r.outcomes[i];
    const line = outcomeLine(o, res, f, riskTerm(c, r.risk));
    const moved = changeLine(o, f);
    const calc = [line ? lineText(line) : movement(o, f), moved ? lineText(moved) : '', o.kind === 'kpi' ? (o.noMoney ? t('case.noMoneyWhy', { reason: o.noMoney }) : t('case.noMoney')) : ''].filter(Boolean).join('\n');
    const paths = [...figurePaths(c).filter((p) => p.startsWith(`outcome.${o.id}.`)), ...(res.money !== null && r.risk > 0 ? ['riskAdjustment' as FigurePath] : [])]
      .filter((p) => getFigure(c, p)?.value !== null);
    const sources = paths.map((p) => {
      const fig = getFigure(c, p)!, name = figureLabel(c, p, f);
      const label = `${name.startsWith(`${o.name}: `) ? name.slice(o.name.length + 2) : name}: ${figureText(c, p, f)} (${t(`case.basis.${fig.basis}`)})`;
      const detail = [fig.quote && `“${fig.quote}”`, fig.source].filter(Boolean).join(' ');
      const full = `${label}${detail ? ` — ${detail}` : ''}`;
      // Keep the figure and its basis together; only the quotation may give way to the full text in the notes.
      const width = srcW - 0.25;
      const room = Math.max(most, linesOf(label, width, 8, true));
      const kept = fitRows(full, width, 8, room, true);
      const short = kept.lines <= room ? kept.text : shortenRows(full, width, 8, room, true).text;
      const text = shortened(short.startsWith(label) ? short : label, full);
      return { color: basisColor[fig.basis], text, lines: linesOf(text, width, 8, true) };
    });
    const srcLines = sources.reduce((n, sx) => n + sx.lines, 0);
    const calcLines = calc.split('\n').reduce((n, part) => n + linesOf(part, col[2], 9), 0);
    const h = Math.max(0.6, 0.24 + Math.max(lineH(8, srcLines) + 0.03 * sources.length, lineH(9, calcLines), 0.34));
    return { o, calc, sources, h };
  });
  const bandH = 0.38, gap = 0.1;
  const room = H - 0.95 - (1.85 + bandH + 0.1);
  const total = (list: { h: number }[]) => list.reduce((n, e) => n + e.h, 0) + gap * Math.max(0, list.length - 1);
  type Entry = ReturnType<typeof entriesFor>[number];
  // Two slides, split where their heights are most even.
  const split = (list: Entry[]): Entry[][] => {
    let best = 1;
    for (let k = 2; k < list.length; k++) if (Math.max(total(list.slice(0, k)), total(list.slice(k))) < Math.max(total(list.slice(0, best)), total(list.slice(best)))) best = k;
    return [list.slice(0, best), list.slice(best)];
  };
  // One slide when every outcome fits, otherwise two: each source keeps the most lines (three at most) that let every outcome in, and
  // what it leaves out is in the speaker notes.
  let pages: Entry[][] | undefined;
  for (const most of [3, 2, 1]) {
    const list = entriesFor(most);
    if (total(list) <= room) { pages = [list]; break; }
  }
  if (!pages) {
    for (const most of [3, 2, 1]) {
      const list = entriesFor(most);
      if (list.length < 2) break;
      const two = split(list);
      if (two.every((p) => total(p) <= room)) { pages = two; break; }
    }
  }
  if (!pages) { const list = entriesFor(1); pages = list.length > 1 ? split(list) : [list]; }
  let left = 0;
  for (const [page, rows] of pages.entries()) {
    const s = contentSlide(x);
    const top = header(x, s, t('deck.appendix'), t('deck.caseTitle'), page ? undefined : t('deck.caseSub'));
    panel(x, s, { x: M, y: top, w: CW, h: bandH });
    (['case.col.goal', 'case.col.kpi', 'case.col.logic', 'case.col.sources'] as const).forEach((k, i) => {
      txt(s, t(k).toLocaleUpperCase(x.locale), { x: xs[i], y: top, w: [...col, srcW][i], h: bandH, size: 9, bold: true, color: 'FFFFFF', valign: 'middle', charSpacing: 2, fitW: [...col, srcW][i] });
    });
    const limit = H - 0.95 - (top + bandH + 0.1);
    const take: Entry[] = [];
    let used = 0;
    for (const e of rows) {
      if (take.length && used + e.h + gap > limit) break;
      take.push(e);
      used += e.h + gap;
    }
    left += rows.length - take.length;
    let y = top + bandH + 0.1;
    for (const e of take) {
      const h = Math.min(e.h, limit);
      card(x, s, { x: M, y, w: CW, h }, { radius: 0.1, shadow: false });
      if (e.o.goal) pill(x, s, t(goalKey[e.o.goal]), { x: xs[0], y: y + 0.12 }, { size: 9.5, ...TONE.info, bold: true, maxW: col[0] });
      else txt(s, '—', { x: xs[0], y: y + 0.12, w: col[0], h: 0.28, size: 11, color: C.faint, valign: 'middle' });
      const nf = fitBox(e.o.name, col[1], h * 0.6, 10.5, 8.5, true);
      txt(s, nf.text, { x: xs[1], y: y + 0.1, w: col[1], h: lineH(nf.size, nf.lines), size: nf.size, bold: true, color: C.navy });
      if (e.o.strategy) {
        const sf = fitBox(e.o.strategy, col[1], Math.max(0.2, h - 0.2 - lineH(nf.size, nf.lines)), 9, 7.5);
        txt(s, sf.text, { x: xs[1], y: y + 0.12 + lineH(nf.size, nf.lines), w: col[1], h: lineH(sf.size, sf.lines), size: sf.size, color: C.muted });
      }
      const cf = fitBox(e.calc, col[2], h - 0.2, 9, 7.5);
      txt(s, cf.text, { x: xs[2], y: y + 0.11, w: col[2], h: h - 0.2, size: cf.size, color: C.body });
      const runs: PptxGenJS.TextProps[] = e.sources.flatMap((sx, k) => [
        { text: '● ', options: { color: sx.color } },
        { text: sx.text, options: { color: C.body, breakLine: k < e.sources.length - 1 } },
      ]);
      drawn(s, e.sources.map((sx) => sx.text), { x: xs[3], y: y + 0.11, w: srcW, h: h - 0.2 });
      if (runs.length) s.addText(runs, { x: xs[3], y: y + 0.11, w: srcW, h: h - 0.2, fontFace: x.font, lang: x.lang, fontSize: 8, valign: 'top', margin: 0, fit: 'shrink', paraSpaceAfter: 2 });
      y += h + gap;
    }
    // What the slides leave out, then where the figures come from, on one line: never one over the other.
    const more = page === pages.length - 1 && left ? t('deck.moreOutcomes', { count: left }) : '';
    txt(s, [more, basisNote(x)].filter(Boolean).join('  ·  '), { x: M, y: H - 0.66, w: CW, h: 0.22, size: 9, italic: true, color: C.faint, fitW: CW });
  }
}

/** The numbers behind the case, in two parts: the outcomes (goal, calculation, sources), then the work and the cost, two slides at most. */
async function caseAppendix(x: Ctx) {
  const { t, c, f } = x;
  if (!c || !f) return;
  await outcomeAppendix(x);
  const paths = figurePaths(c).filter((p) => !p.startsWith('outcome.') && getFigure(c, p)?.value !== null);
  if (!paths.length) return;
  const rowH = 0.27, colW = [3.4, 1.35, 1.15, CW - 5.9];
  const head = { bold: true, color: C.ink, fill: { color: C.tile } };
  let rest = paths;
  for (let page = 0; rest.length && page < 2; page++) {
    const s = contentSlide(x);
    const top = header(x, s, t('deck.appendix'), c.outcomes.length ? t('deck.caseWorkTitle') : t('deck.caseTitle'), page || c.outcomes.length ? undefined : t('deck.caseSub'));
    // A row is one line, or two when a name or a source needs them: drawn smaller rather than cut, and figures never cut.
    const prepared = rest.map((p) => {
      const fig = getFigure(c, p)!;
      const source = [fig.quote && `“${fig.quote}”`, fig.source].filter(Boolean).join(' ');
      const name = fitBox(figureLabel(c, p, f), colW[0] - 0.2, 0.3, 8.5, 7.5);
      const value = figureFit(figureText(c, p, f), colW[1] - 0.2, 8.5);
      const from = fitBox(source || '—', colW[3] - 0.2, 0.3, 8, 7);
      const h = Math.max(rowH, 0.1 + Math.max(lineH(name.size, name.lines), lineH(from.size, from.lines)));
      return { fig, name, value, from, h };
    });
    const room = H - 0.85 - top - rowH;
    let take = 0, used = 0;
    while (take < prepared.length && used + prepared[take].h <= room) used += prepared[take++].h;
    take = Math.max(1, take);
    if (page === 0 && take < prepared.length) {
      // Two slides: split where their heights are most even, rather than leave a few rows on a slide of their own.
      const n = prepared.length, sum = (a: number, b: number) => prepared.slice(a, b).reduce((s, r) => s + r.h, 0);
      const roomNext = H - 0.85 - 1.5 - rowH;
      let best = -1;
      for (let k = 1; k <= take; k++) {
        if (sum(k, n) > roomNext) continue;
        if (best < 0 || Math.max(sum(0, k), sum(k, n)) < Math.max(sum(0, best), sum(best, n))) best = k;
      }
      if (best > 0) { take = best; used = sum(0, best); }
    }
    const last = page === 1 || take >= rest.length;
    // The last page keeps a row to say how many figures are left in the studio.
    while (last && take < rest.length && take > 1 && used + rowH > room) used -= prepared[--take].h;
    const rows: PptxGenJS.TableRow[] = [[
      { text: t('deck.figure'), options: head }, { text: t('deck.value'), options: { ...head, align: 'right' } },
      { text: t('deck.basis'), options: head }, { text: t('deck.source'), options: head },
    ]];
    const heights = [rowH];
    let cy = top + rowH;
    for (const r of prepared.slice(0, take)) {
      rows.push([
        { text: r.name.text, options: { fill: { color: 'FFFFFF' }, fontSize: r.name.size } },
        { text: r.value.text, options: { fill: { color: 'FFFFFF' }, align: 'right', bold: true, fontSize: r.value.size } },
        { text: t(`case.basis.${r.fig.basis}`), options: { fill: { color: 'FFFFFF' }, color: basisColor[r.fig.basis], fontSize: 8 } },
        { text: r.from.text, options: { fill: { color: 'FFFFFF' }, color: C.muted, fontSize: r.from.size } },
      ]);
      heights.push(r.h);
      drawn(s, [r.name.text], { x: M, y: cy, w: colW[0], h: r.h });
      drawn(s, [r.from.text], { x: M + colW[0] + colW[1] + colW[2], y: cy, w: colW[3], h: r.h });
      cy += r.h;
    }
    rest = rest.slice(take);
    if (last && rest.length) {
      rows.push([{ text: t('deck.moreFigures', { count: rest.length }), options: { colspan: 4, italic: true, color: C.faint, fill: { color: 'FFFFFF' } } }]);
      heights.push(rowH);
      rest = [];
    }
    s.addTable(rows, { x: M, y: top, w: CW, colW, rowH: heights, fontSize: 8.5, fontFace: x.font, lang: x.lang, color: C.body, valign: 'middle', border: { type: 'solid', color: C.line, pt: 0.5 } });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Exports

const diagramWords = (t: T): DiagramText => ({ kind: (k) => t(`diagram.kind.${k}`), returnsTo: (label) => t('diagram.returnsTo', { label }) });

type Options = { style: DeckStyle; variant: DeckVariant; imageSlots: boolean; audience?: string; media?: DeckMedia; pack?: PackData; journey?: CustomerJourney; personas?: Persona[] };

async function context(w: Workshop, details: Map<string, ServerDetail>, i18n: DeckI18n, raster: Raster, o: Options): Promise<Ctx> {
  const { t, locale } = i18n;
  const c = w.case ? normaliseCase(w.case, t) : undefined;
  // A story in another language is not mixed into the deck; the deck is made without it.
  const story = w.deck && w.deck.locale === locale ? w.deck : undefined;
  const font = fontFor(locale);
  return {
    pptx: await newDeck(`${w.context.customer}  ·  ${w.context.process}`, raster, font, locale),
    t, locale, w, story, words: diagramWords(t), details, raster, font, lang: locale,
    style: o.style, variant: o.variant,
    // The credits, the return and what the outcomes are worth are for the people who own the case, not for a deck that is shown or left behind.
    priced: o.style === 'executive' && o.variant === 'internal', talk: o.variant === 'internal',
    imageSlots: o.imageSlots, slots: [], count: 0, made: [], ...(o.audience ? { audience: o.audience } : {}), ...(o.media ? { media: o.media } : {}),
    ...(o.pack ? { pack: o.pack } : {}), ...(o.journey ? { journey: o.journey } : {}), ...(o.personas ? { personas: o.personas } : {}),
    ...(c ? { c, r: compute(c), f: { t, locale, currency: c.currency } } : {}),
  };
}

/** The case beside a diagram: the work and the headline KPI today, and the KPI the agent is there to reach. */
function diagramFacts(x: Ctx, agent: boolean): string | undefined {
  const { t, c, r, f } = x;
  const lead = r?.headline;
  if (!c || !f || !lead) return undefined;
  if (agent) return lead.target.value !== null ? t('deck.agentFacts', { outcome: lead.name, value: kpi(lead.target.value, lead.unit, f) }) : undefined;
  const volume = c.work.perMonth.value !== null ? t('deck.workVolume', { n: count(c.work.perMonth.value, f), items: c.work.items }) : '';
  const today = lead.baseline.value !== null ? t('deck.todayFacts', { outcome: lead.name, value: kpi(lead.baseline.value, lead.unit, f) }) : '';
  return [volume, today].filter(Boolean).join(' · ') || undefined;
}

/** One diagram as a slide, for the diagram tab's PowerPoint button; the caller writes the file (`fileSlug` names it). */
export async function buildDiagramDeck(d: Diagram, title: string, i18n: DeckI18n, w: Workshop, raster: Raster): Promise<PptxGenJS> {
  const x = await context(w, new Map(), i18n, raster, { style: 'executive', variant: 'internal', imageSlots: false });
  const agent = d === w.toBe || d.nodes.some((n) => n.kind === 'skill' || n.kind === 'workiq' || n.kind === 'mcp');
  const story = w.deck?.locale === i18n.locale ? w.deck : undefined;
  await diagramSlide(x, d, agent ? 'agent' : 'today', {
    eyebrow: title, title: (agent ? story?.agentTitle : story?.todayTitle) || x.t(agent ? 'deck.agentTitle' : 'deck.todayTitle'),
    points: (agent ? story?.withAgent : story?.today) ?? [], facts: diagramFacts(x, agent),
  });
  noteShortened(x);
  return x.pptx;
}

type Part = 'cover' | 'heard' | 'video' | 'demo' | 'invest' | 'path' | 'outcomes' | 'cost' | 'today' | 'agent' | 'architecture' | 'skills' | 'apps' | 'next' | 'appendixBreak' | 'appendix' | PackPart | BriefingPart;
/** The slides of each style, in order; a slide whose material is missing (no case, no diagram) is left out. */
const PLAN: Record<DeckStyle, Part[]> = {
  // The one deck (contract 2.14.0), in PowerPoint sections that open with a slide of their own: the demo (the cover, the story and the
  // case), Workshop 1 (its opening with the agenda, then the slides the room works on, their questions in the speaker notes), Workshop 2
  // (its opening, what the room settles and builds, and the pilot plan), the pilot once it has results, and the appendix behind the figures.
  // It grows as the work does; people hide or cut a slide or a whole section. The account team's own pages are the account plan deck's.
  executive: [
    'cover', 'heard', 'video', 'demo', 'invest', 'path', 'outcomes', 'cost', 'today', 'agent', 'architecture', 'skills', 'apps', 'next',
    'agenda1', 'sponsor', 'metrics', 'workflow', 'options', 'measure', 'readiness', 'hypothesis',
    'agenda2', 'brief', 'charters', 'buildList', 'tests', 'controls', 'finops', 'pilotPlan',
    'pilotBreak', 'results', 'use', 'phaseTwo', 'decision', 'handover',
    'appendixBreak', 'appendix',
  ],
  workshop: ['cover', 'heard', 'video', 'agent', 'demo', 'architecture', 'skills', 'apps', 'next'],
  customer_pre_read: ['cover', 'heard', 'today', 'agent', 'demo', 'skills', 'next'],
  // Workshop 1: only the slides the room needs; the method, the facilitator guide and the question bank are in the speaker notes. The case
  // behind the numbers is the executive deck's, not the workshop's.
  discovery: ['packCover', 'agenda', 'sponsor', 'hook', 'metrics', 'workflow', 'canvas', 'options', 'measure', 'readiness', 'hypothesis', 'account'],
  build: ['packCover', 'agenda', 'heard', 'brief', 'today', 'agent', 'charters', 'skills', 'buildList', 'demo', 'tests', 'controls', 'finops', 'pilotPlan', 'video', 'architecture', 'apps'],
  pilot: ['packCover', 'pilotPlan', 'measure', 'readiness', 'finops', 'checkins'],
  readout: ['packCover', 'results', 'use', 'phaseTwo', 'decision', 'handover'],
  account_plan: ['packCover', 'accountPlan', 'pathCheck', 'timeline', 'sponsorPrep', 'sponsorQuestions'],
  account_briefing: [...BRIEFING_PARTS],
};
/**
 * What a deck for the organisation leaves out: the film's slide, every slide that prices the work or shows the case behind the price, and the
 * account team's own pages (the account context, the check-in questions, the account plan, the hand-over and the account briefing).
 */
const INTERNAL: Part[] = ['video', 'invest', 'path', 'outcomes', 'cost', 'appendixBreak', 'appendix', 'hook', 'account', 'checkins', 'accountPlan', 'pathCheck', 'sponsorPrep', 'sponsorQuestions', 'handover', ...BRIEFING_PARTS];
/**
 * The one deck's parts that wait for what the pilot measured: the readout and the hand-over. (The questions for each week's check-in
 * are in the pilot plan's speaker notes.)
 */
const MEASURED: Part[] = ['results', 'use', 'phaseTwo', 'decision', 'handover'];
function due(x: Ctx, part: Part): boolean {
  if (x.style !== 'executive') return true;
  const p = x.pack;
  if (MEASURED.includes(part)) return Boolean(p?.pilot?.kpis.some((k) => k.actual) || p?.pilot?.usage || p?.reported);
  return true;
}
/** The parts of the one deck that open a PowerPoint section, and its name. */
const SECTION_OF: Partial<Record<Part, (t: T) => string>> = {
  cover: (t) => t('deck.demoEyebrow'), agenda1: (t) => t('pack.eyebrow.discovery'), agenda2: (t) => t('pack.eyebrow.build'),
  pilotBreak: (t) => t('pack.part.pilot'), appendixBreak: (t) => t('deck.appendix'),
};
/** What a section's opening slide opens: it is drawn only when one of these is. */
const SECTION_BODY: Partial<Record<Part, Part[]>> = { pilotBreak: MEASURED, appendixBreak: ['appendix'] };

/** What a deck is built from: the workshop, its demo servers' details, the language, the style, the variant and what some styles need. */
export type BuildInput = {
  workshop: Workshop; details: Map<string, ServerDetail>; i18n: DeckI18n;
  style: DeckStyle; variant: DeckVariant;
  /** Who will see the deck; it is written in the speaker notes of the cover. */
  audience?: string;
  /** Whether the cover and the next steps carry a placeholder for a picture. Default true. */
  imageSlots?: boolean;
  /** The film for the video slide; without it the slide carries a placeholder. A deck for the organisation has no video slide. */
  media?: DeckMedia;
  /** The workshop pack's data (lib/pack packData), which its styles need; made on the server. */
  pack?: PackData;
  /** The organisation's journey in the Studio (lib/position/load), which the account briefing shows. */
  journey?: CustomerJourney;
  /** The personas for new cohorts (lib/position personasFor), which the account briefing shows. */
  personas?: Persona[];
};
/** A deck built but not yet written: the presentation, its picture placeholders, how many slides it has and the file name to give it. */
export type BuiltDeck = { pptx: PptxGenJS; slots: ImageSlot[]; slideCount: number; fileName: string };

/**
 * The deck that goes with the Cowork demo, in the style and for the audience asked: the story, the outcome, the video,
 * both processes, how it works, the skills, the MCP Apps, the demo, next steps and the case behind it. Figures come live
 * from the case. The caller writes the file: the browser downloads it, the server keeps its bytes.
 */
export async function buildDeck(input: BuildInput, raster: Raster): Promise<BuiltDeck> {
  const { workshop: w, details, i18n, style, variant } = input;
  if (PACK_STYLES.includes(style) && !input.pack) throw new Error(`The ${style} deck needs the workshop pack's data.`);
  if (style === 'account_briefing' && !w.position) throw new Error('The account briefing needs the account position (set_account_position).');
  // The account plan and the account briefing are internal pages: never in a deck to share.
  const shown: DeckVariant = INTERNAL_STYLES.includes(style) ? 'internal' : variant;
  const x = await context(w, details, i18n, raster, { style, variant: shown, imageSlots: input.imageSlots ?? true, audience: input.audience, media: input.media, pack: input.pack, journey: input.journey, personas: input.personas });
  const { t } = x;
  x.pptx.title = w.deck?.title || w.context.process;
  const brandLogo = w.customerBrand && [...details.values()].map((d) => d.brand?.logo).find(Boolean);
  const logo = brandLogo ? await raster.logo(brandLogo) : null;
  const make: Record<Part, () => Promise<unknown>> = {
    cover: () => coverSlide(x, logo),
    heard: () => heardSlide(x),
    video: () => videoSlide(x),
    demo: () => demoSlide(x),
    invest: () => investSlide(x),
    path: () => pathSlide(x),
    outcomes: () => outcomesSlide(x),
    cost: () => costSlide(x),
    today: async () => {
      if (!w.asIs) return;
      const s = await diagramSlide(x, w.asIs, 'today', { eyebrow: t('diagram.today'), title: x.story?.todayTitle || t('deck.todayTitle'), points: x.story?.today ?? [], facts: diagramFacts(x, false) });
      notes(x, s, 'today');
    },
    agent: async () => {
      if (!w.toBe) return;
      const s = await diagramSlide(x, w.toBe, 'agent', { eyebrow: t('diagram.withAgent'), title: x.story?.agentTitle || t('deck.agentTitle'), points: x.story?.withAgent ?? [], facts: diagramFacts(x, true), diagnosis: true });
      notes(x, s, 'agent', diagnosisNotes(x));
    },
    architecture: () => architectureSlide(x),
    skills: () => skillsSlide(x),
    apps: () => appsSlide(x),
    next: () => nextSlide(x),
    appendixBreak: async () => { if (x.c && x.f) await sectionSlide(x, { title: t('deck.appendix'), purpose: t('deck.caseSub') }); },
    appendix: () => caseAppendix(x),
    ...Object.fromEntries(PACK_PARTS.map((part) => [part, () => packPart(KIT, x, part)])) as Record<PackPart, () => Promise<unknown>>,
    ...Object.fromEntries(BRIEFING_PARTS.map((part) => [part, () => briefingPart(KIT, x, part)])) as Record<BriefingPart, () => Promise<unknown>>,
  };
  const shows = (part: Part): boolean => (shown === 'internal' || !INTERNAL.includes(part)) && due(x, part) && (SECTION_BODY[part]?.some(shows) ?? true);
  for (const part of PLAN[style]) {
    if (!shows(part)) continue;
    const opens = style === 'executive' ? SECTION_OF[part] : undefined;
    if (opens) x.nextSection = opens(t);
    await make[part]();
  }
  noteShortened(x);
  const label = PACK_STYLES.includes(style) || style === 'account_briefing' ? `-${style.replace('_', '-')}` : '';
  return { pptx: x.pptx, slots: x.slots, slideCount: x.count, fileName: `${fileSlug(`${w.context.customer}-${w.context.process}`) || 'workshop'}${label}.pptx` };
}

/**
 * The slides' own drawing helpers and slides, for the workshop pack's slides (deck/pack.ts), which receive them rather than import this file,
 * so that the two never import each other at run time.
 */
const KIT = {
  addSlide, contentSlide, txt, card, disc, pill, pills, badge, header, talk, notes, fit, fitBox, line, linesOf, lineH, textW, figureFit, drawn, firstSentence,
  heardSlide, videoSlide, diagramSlide, diagramFacts, diagnosisNotes, skillsSlide, caseAppendix, sectionSlide,
  C, M, W, H, CW, panel, headline, comparison, question,
};
/** The drawing helpers and slides handed to the workshop pack's and the account briefing's slides (pack.ts, briefing.ts). */
export type DeckKit = typeof KIT;
/** The deck being built (its language, style, variant, case and slides so far), as pack.ts and briefing.ts receive it. */
export type DeckCtx = Ctx;
/** A slide of the deck being built, for pack.ts and briefing.ts. */
export type DeckSlide = Slide;
