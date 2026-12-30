import type PptxGenJS from 'pptxgenjs';
import { parseNumber } from '@/lib/case';
import { arrow, cashRange } from '@/lib/case/explain';
import { isPreWorkshop, pluginSkill, type TestStatus } from '@/lib/model';
import { finopsChecklist, PATH_QUESTIONS, suggestedPath, type FinopsItem } from '@/lib/pack/kit';
import { hypothesis } from '@/lib/pack/pilot';
import { BUILD_AGENDA, DISCOVERY_AGENDA } from '@/lib/pack/questions';
import type { FourTests, KpiCard, PackData, PilotKpi } from '@/lib/pack/types';
import { C, TONE } from './palette';
import type { DeckCtx as Ctx, DeckKit as Kit, DeckSlide as Slide } from './slides';
import { TERMS } from '@/lib/terms';

// The workshop pack's slides: Workshop 1 (discovery), Workshop 2 (build), the pilot plan, the readout and the account plan.
// They draw with the deck's own helpers, handed over by slides.ts (this file imports nothing from it at run time). What the room sees is
// translated; the facilitator's notes (the guide and the question bank, in the speaker notes) and the account team's pages (the account
// context, the check-ins, the account plan and the hand-over) are English, and appear only in the internal deck.

/** The workshop pack's parts, each a slide or a few when its material is there; each deck style orders its own (PLAN in slides.ts). */
export const PACK_PARTS = [
  'packCover', 'agenda', 'sponsor', 'hook', 'metrics', 'workflow', 'canvas', 'options', 'measure', 'readiness', 'hypothesis', 'account',
  'brief', 'charters', 'buildList', 'tests', 'controls', 'finops', 'pilotPlan', 'checkins', 'results', 'use', 'phaseTwo', 'decision',
  'accountPlan', 'pathCheck', 'timeline', 'sponsorPrep', 'sponsorQuestions', 'handover',
  // The one deck (contract 2.14.0) carries both workshops: each opens its part of the deck with its agenda; the pilot opens its own part.
  'agenda1', 'agenda2', 'pilotBreak',
] as const;
/** One part of the workshop pack's slides. */
export type PackPart = (typeof PACK_PARTS)[number];

type Section = (typeof DISCOVERY_AGENDA)[number]['id'] | (typeof BUILD_AGENDA)[number]['id'];
const section = (x: Ctx, id: Section) => x.t(`pack.s.${id}`);

const STATUS: Record<TestStatus, { fill: string; color: string }> = {
  met: TONE.good, likely: TONE.info, unknown: TONE.warn, not_met: TONE.bad,
};
const BASIS: Record<KpiCard['basis'], { fill: string; color: string }> = {
  case: TONE.info, library: TONE.plain, to_confirm: TONE.warn,
};
const AMBER = C.warn;
const TESTS: (keyof FourTests)[] = ['suits_cowork', 'has_number', 'has_budget_owner', 'designed_by_few_run_by_many'];

/** A date (YYYY-MM-DD) as the deck's language writes it; `short` leaves out the year. */
export function dayText(x: Ctx, iso?: string, short = false): string {
  if (!iso) return '';
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(x.locale, short ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const join = (xs: (string | undefined)[], sep = ' · ') => xs.filter(Boolean).join(sep);
/** A question as a slide shows it: up to its first question mark, or its first sentence, in `max` characters at most. The notes keep it whole. */
function shortQuestion(q: string, max = 120): string {
  const flat = q.replace(/\s+/g, ' ').trim();
  const end = flat.search(/[?？](\s|$)/);
  let head = end >= 0 ? flat.slice(0, end + 1) : flat.split(/(?<=[.!。！])\s+/)[0] ?? flat;
  if (head.length > max) head = `${head.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
  return head;
}

/**
 * Lines (each its own paragraph) in a box: the largest size, from `max` down to `min`, at which they all fit; at `min`, the lines that
 * fit, the last marked as cut. (The measurer treats a line break as a space, so each line is measured on its own.)
 */
function fitLines(k: Kit, lines: string[], w: number, h: number, max: number, min: number, bold = false): { text: string; size: number } {
  const height = (ls: string[], size: number) => k.lineH(size, ls.reduce((n, l) => n + k.linesOf(l, w, size, bold), 0)) + ls.length * (size * 0.25) / 72;
  for (let size = max; size >= min; size -= 0.5) if (height(lines, size) <= h) return { text: lines.join('\n'), size };
  const kept = [...lines];
  while (kept.length > 1 && height(kept, min) > h) kept.pop();
  if (kept.length < lines.length) kept[kept.length - 1] = `${kept[kept.length - 1]} …`;
  return { text: kept.join('\n'), size: min };
}

// ---------------------------------------------------------------------------------------------------------------
// Layouts the pack's slides share: tiles, a paginated table and columns of text blocks.

type Tile = { label: string; value?: string; icon?: string; accent?: string };
/** Tiles in a grid; a short value is set bold, a long one (a sentence or a list) in the regular weight. */
async function tiles(k: Kit, x: Ctx, s: Slide, top: number, list: Tile[], cols: number, bottom = k.H - 0.85, maxH = 2.1) {
  const rows = Math.ceil(list.length / cols), gap = 0.22;
  const tw = (k.CW - gap * (cols - 1)) / cols, th = Math.min(maxH, (bottom - top - gap * (rows - 1)) / rows);
  for (let i = 0; i < list.length; i++) {
    const tile = list[i], bx = k.M + (i % cols) * (tw + gap), by = top + Math.floor(i / cols) * (th + gap);
    k.card(x, s, { x: bx, y: by, w: tw, h: th }, { radius: 0.12 });
    const inset = tile.icon ? 0.8 : 0.24;
    if (tile.icon) await k.badge(x, s, tile.icon, { x: bx + 0.22, y: by + 0.22 }, 0.44, tile.accent ?? C.action);
    k.txt(s, tile.label.toLocaleUpperCase(x.locale), { x: bx + inset, y: by + 0.3, w: tw - inset - 0.2, h: 0.26, size: 9.5, bold: true, color: k.C.eyebrow, charSpacing: 1, fitW: tw - inset - 0.2 });
    const empty = !tile.value;
    const strong = !empty && tile.value!.length <= 40;
    const lines = (tile.value ?? '').split('\n');
    const vf = lines.length > 1 ? { ...fitLines(k, lines, tw - 0.44, th - 0.92, 14, 9, strong), lines: 0 } : k.fitBox(tile.value || x.t('pack.toName'), tw - 0.44, th - 0.92, strong ? 15 : 13, 9.5, strong);
    k.txt(s, vf.text, { x: bx + 0.22, y: by + 0.8, w: tw - 0.44, h: th - 0.92, size: vf.size, bold: strong, italic: empty, color: empty ? AMBER : k.C.navy });
  }
  return top + rows * th + (rows - 1) * gap;
}

type Col = { label: string; w: number; align?: 'left' | 'right' | 'center'; bold?: boolean };
type Tint = { fill?: string; color?: string } | undefined;
/** A table over as many slides as it needs (at most `pages`), each row as tall as its longest cell; with few rows, larger type (up to `grow`). */
function tableSlides(k: Kit, x: Ctx, o: { eyebrow: string; title: string; sub?: string; cols: Col[]; rows: string[][]; foot?: string; size?: number; grow?: number; pages?: number; tint?: (row: number, col: number) => Tint }): Slide[] {
  const layout = (size: number) => {
    const prepared = o.rows.map((r) => r.map((cell, i) => k.fitBox(cell || '—', o.cols[i].w - 0.18, 0.7 + (size - 10.5) * 0.06, size, size - 1.5, o.cols[i].bold)));
    const heights = prepared.map((cells) => Math.max(0.38, 0.16 + Math.max(...cells.map((c) => k.lineH(c.size, c.lines)))));
    return { prepared, heights };
  };
  let size = o.size ?? 10.5;
  const roughRoom = k.H - 0.85 - (o.sub ? 2.0 : 1.5) - 0.38 - (o.foot ? 0.34 : 0);
  for (let s = o.grow ?? size; s > size; s -= 0.5) {
    if (layout(s).heights.reduce((a, h) => a + h, 0) <= roughRoom) { size = s; break; }
  }
  const { prepared, heights } = layout(size);
  const headings = o.cols.map((c) => k.fit(c.label, c.w - 0.24, 2, Math.min(size, 12), 9, true));
  const headH = Math.max(0.38, ...headings.map((h, i) => 0.14 + k.lineH(h.size, k.linesOf(h.text, o.cols[i].w - 0.24, h.size, true))));
  const width = o.cols.reduce((a, c) => a + c.w, 0);
  const out: Slide[] = [];
  let at = 0;
  for (let page = 0; at < o.rows.length && page < (o.pages ?? 3); page++) {
    const s = k.contentSlide(x);
    const top = k.header(x, s, o.eyebrow, o.title, page ? undefined : o.sub);
    const room = k.H - 0.85 - top - headH - (o.foot ? 0.34 : 0);
    let take = 0, used = 0;
    while (at + take < o.rows.length && used + heights[at + take] <= room) used += heights[at + take++];
    take = Math.max(1, take);
    const body: PptxGenJS.TableRow[] = prepared.slice(at, at + take).map((cells, ri) => cells.map((c, ci) => {
      const tint = o.tint?.(at + ri, ci);
      return { text: c.text, options: { fill: { color: tint?.fill ?? 'FFFFFF' }, color: tint?.color ?? k.C.body, fontSize: c.size, bold: o.cols[ci].bold, align: o.cols[ci].align ?? 'left' } };
    }));
    const head = headings.map((h, i) => ({ text: h.text, options: { fontSize: h.size, bold: true, color: C.ink, fill: { color: C.tile }, align: o.cols[i].align ?? 'left' } }));
    s.addTable([head, ...body], {
      x: k.M, y: top, w: width, colW: o.cols.map((c) => c.w), rowH: [headH, ...heights.slice(at, at + take)],
      fontSize: size, fontFace: x.font, lang: x.lang, color: C.body, valign: 'middle', border: { type: 'solid', color: C.line, pt: 0.5 },
    });
    k.drawn(s, [head, ...body].flat().map((c) => String(c.text ?? '')));
    if (o.foot) k.txt(s, o.foot, { x: k.M, y: k.H - 0.8, w: k.CW, h: 0.26, size: 9, italic: true, color: k.C.faint, fitW: k.CW });
    at += take;
    out.push(s);
  }
  return out;
}

type Block = { title?: string; items: { text: string; sub?: string }[] };
/** Blocks of bullet points in columns, over as many slides as they need: the facilitator's pages. */
function blockSlides(k: Kit, x: Ctx, eyebrow: string, title: string, blocks: Block[], o: { cols?: number; size?: number; pages?: number } = {}): Slide[] {
  const cols = o.cols ?? 2, size = o.size ?? 10.5, gap = 0.4;
  const cw = (k.CW - gap * (cols - 1)) / cols, bw = cw - 0.2;
  type Row = { title?: string; text?: string; sub?: string; h: number; mainH?: number };
  const rows: Row[] = [];
  for (const b of blocks) {
    if (!b.items.length) continue;
    if (b.title) rows.push({ title: b.title, h: k.lineH(size + 1.5, k.linesOf(b.title, cw, size + 1.5, true)) + 0.1 });
    for (const it of b.items) {
      const mainH = k.lineH(size, k.linesOf(it.text, bw, size));
      const subH = it.sub ? k.lineH(size - 1.5, k.linesOf(it.sub, bw, size - 1.5)) : 0;
      rows.push({ text: it.text, sub: it.sub, mainH, h: mainH + subH + 0.08 });
    }
    rows[rows.length - 1].h += 0.14;
  }
  const out: Slide[] = [];
  let i = 0;
  for (let page = 0; i < rows.length && page < (o.pages ?? 8); page++) {
    const s = k.contentSlide(x);
    const top = k.header(x, s, eyebrow, page ? `${title} (${page + 1})` : title);
    const bottom = k.H - 0.75;
    for (let c = 0; c < cols && i < rows.length; c++) {
      const cx = k.M + c * (cw + gap);
      let y = top;
      while (i < rows.length) {
        const r = rows[i];
        const fits = y + r.h <= bottom;
        // A block's title stays with its first point; a row taller than a whole column is drawn anyway.
        const orphan = r.title !== undefined && i + 1 < rows.length && y + r.h + rows[i + 1].h > bottom && y > top;
        if ((!fits || orphan) && y > top) break;
        if (r.title !== undefined) {
          k.txt(s, r.title, { x: cx, y, w: cw, h: r.h, size: size + 1.5, bold: true, color: k.C.ink });
        } else {
          s.addText(r.text!, { x: cx, y, w: cw, h: r.mainH!, fontFace: x.font, lang: x.lang, fontSize: size, color: k.C.body, bullet: { indent: 12 }, margin: 0, valign: 'top' });
          if (r.sub) k.txt(s, r.sub, { x: cx + 0.2, y: y + r.mainH!, w: bw, h: r.h - r.mainH! - 0.08, size: size - 1.5, italic: true, color: k.C.muted });
        }
        y += r.h;
        i++;
      }
    }
    out.push(s);
  }
  return out;
}

/** A pill and its words for a test's status. */
function statusPill(k: Kit, x: Ctx, s: Slide, test: keyof FourTests, status: TestStatus, at: { x: number; y: number }, maxW: number): number {
  const tint = STATUS[status];
  return k.pill(x, s, `${x.t(`pack.test.${test}`)}: ${x.t(`pack.status.${status}`)}`, at, { fill: tint.fill, color: tint.color, size: 9.5, h: 0.3, maxW });
}

// ---------------------------------------------------------------------------------------------------------------
// The cover and the agenda, for every style

const EYEBROW = { discovery: 'pack.eyebrow.discovery', build: 'pack.eyebrow.build', pilot: 'pack.eyebrow.pilot', readout: 'pack.eyebrow.readout', account_plan: 'pack.eyebrow.account' } as const;

/** The date of the moment the deck is for: the workshop, the pilot's start or its readout. */
function momentDate(x: Ctx, p: PackData): string | undefined {
  const d = p.engagement.dates ?? {};
  switch (x.style) {
    case 'discovery': return d.workshop_1 ?? p.engagement.planned_date;
    case 'build': return d.workshop_2;
    case 'pilot': return p.pilot?.start ?? d.pilot_start;
    case 'readout': return p.pilot?.readout ?? d.readout;
    default: return undefined;
  }
}

const CONSENT = 'Consent, before recording: "We would like to record this session so our notes are accurate. We write up roles, not names, and rounded figures, and we keep no customer content in our tools. Is everyone comfortable with that? If not, we take notes instead."';

async function cover(k: Kit, x: Ctx, p: PackData) {
  const s = k.addSlide(x);
  s.background = { data: await x.raster.artwork('cover') };
  const eyebrow = x.style in EYEBROW ? x.t(EYEBROW[x.style as keyof typeof EYEBROW]) : '';
  const head = `${eyebrow.toLocaleUpperCase(x.locale)}   |   ${x.w.context.customer.toLocaleUpperCase(x.locale)}`;
  k.txt(s, head, { x: 0.6, y: 1.42, w: 11.5, h: 0.3, size: 11, bold: true, color: C.link, charSpacing: 1.5, fitW: Math.max(2, 11.5 - head.length * 1.5 / 72) });
  const title = k.fit(p.kit.work || x.w.context.process, 9.5, 3, 42, 26, true);
  const tl = k.linesOf(title.text, 9.5, title.size, true);
  let y = 1.9;
  k.txt(s, title.text, { x: 0.6, y, w: 9.5, h: k.lineH(title.size, tl), size: title.size, bold: true, color: C.ink, lineSpacingMultiple: 0.95 });
  y += k.lineH(title.size, tl) + 0.3;
  const sponsor = p.engagement.sponsor_role || p.kit.decider;
  const who = p.kit.persona && sponsor ? x.t('pack.coverWho', { persona: p.kit.persona, sponsor }) : p.kit.persona || sponsor;
  if (who) {
    const wf = k.fit(who, 9, 2, 18, 13);
    k.txt(s, wf.text, { x: 0.6, y, w: 9, h: k.lineH(wf.size, 2), size: wf.size, color: C.body });
  }
  const when = momentDate(x, p);
  k.txt(s, join([x.w.context.process, dayText(x, when) || dayText(x, new Date().toISOString())], '  ·  '), { x: 0.6, y: 6.55, w: 9, h: 0.3, size: 11, color: k.C.muted, fitW: 9 });
  const e = p.engagement;
  k.talk(x, s, join([
    x.audience ? `Audience: ${x.audience}` : undefined,
    e.attendees?.length ? `In the room, by role: ${e.attendees.join('; ')}` : undefined,
    e.leads ? `Leads: ${join([e.leads.workshop_1 && `Workshop 1 ${e.leads.workshop_1}`, e.leads.workshop_2 && `Workshop 2 ${e.leads.workshop_2}`, e.leads.workshop_3 && `Workshop 3 ${e.leads.workshop_3}`], '; ')}` : undefined,
    x.style === 'discovery' || x.style === 'build' ? CONSENT : undefined,
    p.library.scenario ? `Library scenario: ${p.library.scenario.work} (${p.library.scenario.persona}${p.library.scenario.seen ? `; seen in ${p.library.scenario.seen} accounts` : ''})${p.library.packaged ? `; packaged skill "${p.library.packaged.title}"` : ''}.` : undefined,
  ], '\n\n'));
}

/**
 * A workshop's agenda: Workshop 1's (discovery) or Workshop 2's (build). In the one deck it is the slide that opens the workshop's part
 * (what the workshop is for, its date and the agenda beside them), and its notes carry the consent.
 */
async function agenda(k: Kit, x: Ctx, which: 'discovery' | 'build') {
  const items: readonly { id: Section; minutes: number }[] = which === 'build' ? BUILD_AGENDA : DISCOVERY_AGENDA;
  const total = items.reduce((a, i) => a + i.minutes, 0);
  const own = x.style === 'discovery' || x.style === 'build';
  let s: Slide;
  if (x.style === 'executive') {
    let at = 0;
    const rows = items.map((it) => {
      const row = { time: `${clock(at)}–${clock(at + it.minutes)}`, text: section(x, it.id), tag: x.t('pack.minutes', { n: it.minutes }) };
      at += it.minutes;
      return row;
    });
    const dates = x.pack?.engagement.dates;
    const when = which === 'build' ? dates?.workshop_2 : dates?.workshop_1 ?? x.pack?.engagement.planned_date;
    s = await k.sectionSlide(x, {
      title: x.t(which === 'build' ? 'pack.eyebrow.build' : 'pack.eyebrow.discovery'), purpose: x.t(which === 'build' ? 'pack.part.build' : 'pack.part.discovery'),
      when: dayText(x, when) || undefined, list: { title: x.t('pack.agendaTitle', { hours: clock(total) }), rows },
    });
  } else {
    s = k.contentSlide(x);
    const top = k.header(x, s, own ? x.t('pack.agenda') : x.t(which === 'build' ? 'pack.eyebrow.build' : 'pack.eyebrow.discovery'), x.t('pack.agendaTitle', { hours: clock(total) }));
    const rowH = Math.min(0.68, (k.H - 0.85 - top) / items.length);
    let start = 0;
    items.forEach((it, i) => {
      const y = top + i * rowH, mid = y + rowH / 2;
      if (i < items.length - 1) s.addShape(x.pptx.ShapeType.line, { x: k.M + 0.18, y: mid, w: 0, h: rowH, line: { color: k.C.track, width: 1.5 } });
      k.disc(x, s, k.M + 0.18, mid, 0.24, C.action);
      k.txt(s, `${clock(start)}–${clock(start + it.minutes)}`, { x: k.M + 0.5, y: mid - 0.15, w: 1.3, h: 0.3, size: 11, color: k.C.muted, valign: 'middle' });
      k.txt(s, section(x, it.id), { x: k.M + 1.9, y: mid - 0.2, w: 7.9, h: 0.4, size: 16, bold: true, color: k.C.navy, valign: 'middle', fitW: 7.9 });
      k.pill(x, s, x.t('pack.minutes', { n: it.minutes }), { x: k.M + 10.1, y: mid - 0.15 }, { ...TONE.info, h: 0.3, size: 10 });
      start += it.minutes;
    });
  }
  k.talk(x, s, which === 'build'
    ? `${TERMS.leads.build} Keep to the build: corrections to the redesign go straight into the skills, and every open question leaves with an owner.`
    : `${TERMS.leads.discovery} Only a few slides are shown: the method lives in the notes, each slide carrying the questions for its section. No ROI maths in the room; money only if the sponsor asks.`);
  if (!own) k.talk(x, s, CONSENT);
  // The one deck carries the facilitator guide once, on Workshop 1's opening.
  if (own || which === 'discovery') k.talk(x, s, facilitatorNotes(x.pack));
}

/** In the one deck, the pilot's part opens with a slide of its own once it has results: its dates, then what it measured and the decision. */
async function pilotBreak(k: Kit, x: Ctx, p: PackData) {
  const pilot = p.pilot;
  await k.sectionSlide(x, {
    title: x.t('pack.part.pilot'), purpose: x.t('pack.part.pilotSub'),
    when: pilot?.start && pilot.readout ? `${dayText(x, pilot.start)} – ${dayText(x, pilot.readout)}` : undefined,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Workshop 1: discovery

async function sponsorSlide(k: Kit, x: Ctx, p: PackData) {
  const lead = p.kit.kpis[0];
  if (!lead) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, section(x, 'open'), x.t('pack.sponsorTitle'));
  const cw = 7.4, ch = k.H - 0.95 - top;
  k.card(x, s, { x: k.M, y: top, w: cw, h: ch });
  const measure: PilotKpi = k.headline(x) ?? { name: lead.name, baseline: lead.today, target: lead.goal, source: x.t(`pack.basis.${lead.basis}`) };
  await k.badge(x, s, 'target', { x: k.M + 0.3, y: top + 0.32 }, 0.5, C.action);
  k.txt(s, x.t('pack.headline'), { x: k.M + 0.95, y: top + 0.42, w: cw - 1.25, h: 0.3, size: 13, bold: true, color: C.link });
  const name = k.fitBox(measure.name, cw - 0.6, 1, 26, 17, true);
  k.txt(s, name.text, { x: k.M + 0.3, y: top + 1.01, w: cw - 0.6, h: k.lineH(name.size, name.lines), size: name.size, bold: true, color: C.ink });
  k.comparison(x, s, { x: k.M + 0.3, y: top + 1.15 + k.lineH(name.size, name.lines), w: cw - 0.6, h: 1.55 }, measure);
  const owner = measure.owner || (measure.name === lead.name && lead.who) || x.t('pack.toName');
  const who = k.fitBox(`${x.t('pack.role.owner')}: ${owner}`, cw - 0.6, 0.66, 14, 10, true);
  k.txt(s, who.text, { x: k.M + 0.3, y: top + ch - 0.99, w: cw - 0.6, h: 0.66, size: who.size, bold: true, color: C.navy, valign: 'middle' });
  // An objective is not a quotation from the sponsor.
  const why = p.engagement.objective || (measure.name === lead.name && lead.why);
  const rx = k.M + cw + 0.3, rw = k.CW - cw - 0.3;
  const sponsor = p.engagement.sponsor_role || p.kit.decider;
  k.txt(s, sponsor ? `${x.t('pack.role.sponsor')}: ${sponsor}` : x.t('pack.role.sponsor'), { x: rx, y: top + 0.42, w: rw, h: 0.34, size: 13, bold: true, color: C.link, fitW: rw });
  if (why) {
    const wf = k.fitBox(why, rw, ch - 3, 19, 12);
    k.txt(s, wf.text, { x: rx, y: top + 1.01, w: rw, h: ch - 3, size: wf.size, color: C.body });
  }
  const ask = k.fitBox(x.t('walkthrough.fb.question', { measure: measure.name }), rw - 0.44, 1.3, 16, 11, true);
  k.panel(x, s, { x: rx, y: top + ch - 1.72, w: rw, h: 1.72 }, C.tile);
  k.txt(s, ask.text, { x: rx + 0.22, y: top + ch - 1.51, w: rw - 0.44, h: 1.3, size: ask.size, bold: true, color: C.navy, valign: 'middle' });
  k.talk(x, s, join([
    'Five minutes, the sponsor\'s: the number they report upwards, in their words, and why it matters now. Draft this slide with them on the prep call.',
    p.engagement.objective ? `What the sponsor agreed to say: ${p.engagement.objective}` : undefined,
    lead.why,
    `Then the hook (ten minutes): the movie of Cowork doing ${p.kit.work || 'this work'}.`,
  ], '\n\n'));
}

async function hook(k: Kit, x: Ctx) {
  await k.videoSlide(x);
  k.talk(x, x.made[x.made.length - 1], [
    'Debrief, five minutes:',
    '• What did you recognise?',
    '• What would be different here?',
    'Then close the book on tech: from here on it is their work, in their words.',
  ].join('\n'));
}

async function metricsSlide(k: Kit, x: Ctx, p: PackData) {
  const cards = p.kit.kpis;
  if (!cards.length) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, section(x, 'metrics'), x.t('pack.metricsTitle'), x.t('pack.metricsSub'));
  const n = cards.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols), gap = 0.24;
  const cw = (k.CW - gap * (cols - 1)) / cols, ch = (k.H - 0.85 - top - gap * (rows - 1)) / rows, iw = cw - 0.56;
  for (let i = 0; i < n; i++) {
    const c = cards[i], bx = k.M + (i % cols) * (cw + gap), by = top + Math.floor(i / cols) * (ch + gap);
    k.card(x, s, { x: bx, y: by, w: cw, h: ch });
    const outcome = c.basis === 'case' ? x.c?.outcomes.find((o) => o.name === c.name) : undefined;
    const basis = outcome ? x.t(`case.basis.${outcome.baseline.basis}`) : x.t(`pack.basis.${c.basis}`);
    const tint = outcome?.baseline.basis === 'assumption' ? TONE.warn : BASIS[c.basis];
    k.pill(x, s, basis, { x: bx + 0.28, y: by + 0.24 }, { ...tint, size: 9, h: 0.28, maxW: iw });
    const figH = 0.72, whoH = c.who ? 0.3 : 0;
    const nameRoom = Math.min(1.1, ch - 0.72 - figH - whoH - 0.2);
    const nf = k.fitBox(c.name, iw, nameRoom, 17, 11, true);
    k.txt(s, nf.text, { x: bx + 0.28, y: by + 0.64, w: iw, h: k.lineH(nf.size, nf.lines), size: nf.size, bold: true, color: k.C.navy });
    // Between the name and the figures, why the number moves: what the room will test.
    const whyY = by + 0.64 + k.lineH(nf.size, nf.lines) + 0.14, whyH = by + ch - figH - whoH - 0.24 - whyY;
    if (c.why && whyH > 0.35) {
      const wf = k.fitBox(c.why, iw, whyH, 11.5, 8.5);
      k.txt(s, wf.text, { x: bx + 0.28, y: whyY, w: iw, h: whyH, size: wf.size, color: k.C.muted });
    }
    const fy = by + ch - figH - whoH - 0.16, half = (iw - 0.2) / 2;
    for (const [j, label, value, color] of [[0, x.t('pack.today'), c.today, C.ink], [1, x.t('pack.col.target'), c.goal, C.link]] as const) {
      const fx = bx + 0.28 + j * (half + 0.2);
      k.txt(s, label.toLocaleUpperCase(x.locale), { x: fx, y: fy, w: half, h: 0.2, size: 8.5, bold: true, color: k.C.muted, charSpacing: 1 });
      const v = k.figureFit(value || x.t('pack.toConfirm'), half, 22);
      k.txt(s, v.text, { x: fx, y: fy + 0.22, w: half, h: 0.46, size: v.size, bold: true, color: value ? color : AMBER });
    }
    if (c.who) k.txt(s, x.t('pack.whoAsks', { who: c.who }), { x: bx + 0.28, y: by + ch - 0.4, w: iw, h: 0.24, size: 9.5, color: k.C.muted, fitW: iw });
  }
  k.talk(x, s, join([
    'Thirty minutes. The room picks one headline outcome and its owner; the others become checks. Never hours saved.',
    `What keeps the ${p.kit.persona || 'team'} up at night about ${p.kit.work || 'this work'}? What would the ${p.kit.decider || 'sponsor'} want to see change first?`,
    ...cards.map((c) => `• ${c.name}: who asks about it, how is it measured today, and what is this year's target?${c.basis === 'library' ? ' (library estimate: replace it with their own baseline)' : ''}${c.why ? ` Why it moves: ${c.why}` : ''}`),
  ], '\n'));
}

async function workflowSlide(k: Kit, x: Ctx, p: PackData) {
  const kit = p.kit;
  const eyebrow = section(x, 'workflow');
  const from = kit.stepsFrom === 'none' ? 'library' : kit.stepsFrom;
  const example = isPreWorkshop(x.w);
  const subtitle = example ? x.t('pack.draft') : x.t('pack.workflowSub', { source: x.t(`pack.from.${from}`) });
  let s: Slide;
  // The one deck shows today's map in its story; Workshop 1 works on the steps, one card each, for the room to correct.
  if (kit.stepsFrom === 'workshop' && x.w.asIs?.nodes.length && x.style !== 'executive') {
    s = await k.diagramSlide(x, x.w.asIs, 'today', { eyebrow, title: x.t('pack.workflowTitle'), points: [subtitle], facts: k.diagramFacts(x, false) });
  } else {
    if (!kit.steps.length) return;
    s = k.contentSlide(x);
    const top = k.header(x, s, eyebrow, x.t('pack.workflowTitle'), subtitle);
    const n = kit.steps.length, perRow = n <= 4 ? n : Math.ceil(n / 2), rows = n <= 4 ? 1 : 2, gap = 0.42, vgap = 0.34;
    const cw = (k.CW - gap * (perRow - 1)) / perRow, ch = Math.min(2.5, (k.H - 0.95 - top - vgap * (rows - 1)) / rows), iw = cw - 0.5;
    for (let i = 0; i < n; i++) {
      const st = kit.steps[i], col = i % perRow, row = Math.floor(i / perRow);
      const bx = k.M + col * (cw + gap), by = top + row * (ch + vgap), accent = C.action;
      k.card(x, s, { x: bx, y: by, w: cw, h: ch });
      k.disc(x, s, bx + 0.45, by + 0.45, 0.46, accent);
      k.txt(s, String(i + 1), { x: bx + 0.22, y: by + 0.29, w: 0.46, h: 0.32, size: 14, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
      k.pill(x, s, '?', { x: bx + cw - 0.52, y: by + 0.3 }, { ...TONE.warn, bold: true, size: 12, h: 0.32 });
      const roleH = st.role ? 0.3 : 0;
      const sf = k.fitBox(st.step, iw, ch - 1.0 - roleH, 15, 10, true);
      k.txt(s, sf.text, { x: bx + 0.25, y: by + 0.86, w: iw, h: ch - 1.0 - roleH, size: sf.size, bold: true, color: k.C.navy });
      if (st.role) k.txt(s, st.role, { x: bx + 0.25, y: by + ch - 0.42, w: iw, h: 0.26, size: 9.5, color: k.C.muted, fitW: iw });
      if (col < perRow - 1 && i < n - 1) k.txt(s, '›', { x: bx + cw + 0.06, y: by + ch / 2 - 0.25, w: gap - 0.12, h: 0.5, size: 24, bold: true, color: k.C.faint, align: 'center', valign: 'middle' });
    }
  }
  k.talk(x, s, join([
    `Forty-five minutes. A draft from ${example ? 'the proposed example' : from === 'workshop' ? 'what they have shared' : from === 'library' ? 'similar teams in the library' : 'how this work is usually done'}: they correct it. Walk the last time it happened, from the trigger to the ${kit.decider || 'decider'} seeing the result, on a timeline by day.`,
    ...kit.steps.map((st, i) => `${i + 1}. ${st.step}${st.role ? ` (${st.role})` : ''}\n${st.probes.map((q) => `   • ${q}`).join('\n')}\n   Listen for: ${st.listen.join('; ')}`),
  ], '\n\n'));
}

async function canvasSlides(k: Kit, x: Ctx, p: PackData) {
  const recorded = (x.w.canvases ?? []).slice(0, 3);
  const freq = (f?: string) => (f && ['daily', 'weekly', 'monthly', 'quarterly', 'ad_hoc'].includes(f) ? x.t(`pack.freq.${f as 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'ad_hoc'}`) : '');
  const number = (m?: { name: string; unit?: string; baseline?: number; target?: number }) => m ? join([m.name, m.baseline !== undefined || m.target !== undefined ? `${m.baseline ?? '?'} ${arrow(x.locale)} ${m.target ?? '?'}${m.unit ? ` ${m.unit}` : ''}` : undefined], ': ') : '';
  const drafts = recorded.length
    ? recorded.map((c) => ({
      confirmed: true, title: c.title, role: c.persona_role, steps: c.steps ?? [], sources: c.sources ?? [], output: c.output ?? '', frequency: freq(c.frequency),
      measure: number(c.measure), owner: c.budget_owner_role ?? '', tests: { ...p.kit.tests, ...Object.fromEntries(Object.entries(c.tests ?? {}).filter(([, v]) => v)) } as FourTests,
    }))
    : [{ confirmed: false, title: p.kit.work, role: p.kit.persona, steps: p.kit.steps.map((st) => st.step), sources: p.kit.documents, output: '', frequency: '', measure: p.kit.kpis[0]?.name ?? '', owner: p.engagement.budget_owner_role ?? '', tests: p.kit.tests }];
  for (const d of drafts) {
    const s = k.contentSlide(x);
    const top = k.header(x, s, x.t('pack.canvasEyebrow'), d.title || x.t('pack.canvasTitle'), undefined, k.CW - 2.6);
    const flag = d.confirmed ? { text: x.t('pack.confirmed'), ...TONE.good } : { text: x.t('pack.toFill'), ...TONE.warn };
    k.pill(x, s, flag.text, { x: k.W - k.M - 2.4, y: 0.74 }, { fill: flag.fill, color: flag.color, bold: true, size: 10, h: 0.34, maxW: 2.4 });
    const fields: [string, string][] = [
      [x.t('pack.canvas.role'), d.role], [x.t('pack.canvas.steps'), d.steps.join(` ${arrow(x.locale)} `)], [x.t('pack.canvas.sources'), d.sources.join(' · ')], [x.t('pack.canvas.output'), d.output],
      [x.t('pack.canvas.frequency'), d.frequency], [x.t('pack.canvas.measure'), d.measure], [x.t('pack.canvas.owner'), d.owner], [x.t('pack.canvas.tests'), ''],
    ];
    const cols = 4, gap = 0.2, fw = (k.CW - gap * (cols - 1)) / cols, fh = (k.H - 0.85 - top - gap) / 2;
    fields.forEach(([label, value], i) => {
      const bx = k.M + (i % cols) * (fw + gap), by = top + Math.floor(i / cols) * (fh + gap);
      k.card(x, s, { x: bx, y: by, w: fw, h: fh }, { radius: 0.1, shadow: false, fill: i === 7 ? k.C.wash : 'FFFFFF' });
      k.txt(s, label.toLocaleUpperCase(x.locale), { x: bx + 0.18, y: by + 0.16, w: fw - 0.36, h: 0.24, size: 9, bold: true, color: k.C.eyebrow, charSpacing: 1, fitW: fw - 0.36 });
      if (i === 7) {
        TESTS.forEach((test, j) => statusPill(k, x, s, test, d.tests[test], { x: bx + 0.18, y: by + 0.52 + j * 0.4 }, fw - 0.36));
        return;
      }
      const empty = !value;
      const vf = k.fitBox(value || x.t('pack.toFill'), fw - 0.36, fh - 0.62, 13, 9, false);
      k.txt(s, vf.text, { x: bx + 0.18, y: by + 0.48, w: fw - 0.36, h: fh - 0.62, size: vf.size, italic: empty, color: empty ? AMBER : k.C.navy });
    });
    k.talk(x, s, 'One canvas for each task, filled during the workflow section: roles never names, rounded figures, file layouts not contents. A canvas logged after the session (log-work) comes back to the Studio as "confirmed in the room".');
  }
}

async function optionsSlide(k: Kit, x: Ctx, p: PackData) {
  const opts = p.kit.options;
  if (!opts.length) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, section(x, 'redesign'), x.t('pack.optionsTitle'));
  const n = opts.length, gap = 0.26, cw = (k.CW - gap * (n - 1)) / n, foot = 1.02, ch = k.H - 0.85 - top - foot - 0.16, iw = cw - 0.56;
  // One size for every option's steps: the largest at which the longest list fits.
  const common = Math.min(...opts.map((o) => fitLines(k, o.cowork.map((st) => `• ${st}`), iw, ch - 1.0 - 2 * 0.82 - 0.32, 13, 9).size));
  for (let i = 0; i < n; i++) {
    const o = opts[i], bx = k.M + i * (cw + gap), accent = C.action;
    k.card(x, s, { x: bx, y: top, w: cw, h: ch });
    k.disc(x, s, bx + 0.5, top + 0.48, 0.5, accent);
    k.txt(s, String.fromCharCode(65 + i), { x: bx + 0.25, y: top + 0.3, w: 0.5, h: 0.36, size: 16, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    const nf = k.fit(o.name, cw - 1.1, 2, 16, 12, true);
    k.txt(s, nf.text, { x: bx + 0.9, y: top + 0.26, w: cw - 1.1, h: 0.46, size: nf.size, bold: true, color: k.C.navy, valign: 'middle' });
    // What Cowork takes on gets most of the card, a step to a line; who decides and where it stops, a line or two each.
    const label = (text: string, py: number) => k.txt(s, text.toLocaleUpperCase(x.locale), { x: bx + 0.28, y: py, w: iw, h: 0.22, size: 8.5, bold: true, color: accent, charSpacing: 1, fitW: iw });
    const small = 0.82, big = ch - 1.0 - 2 * small;
    label(x.t('pack.option.cowork'), top + 0.92);
    const steps = fitLines(k, o.cowork.map((st) => `• ${st}`), iw, big - 0.32, common, 9);
    k.txt(s, steps.text, { x: bx + 0.28, y: top + 1.17, w: iw, h: big - 0.32, size: steps.size, color: k.C.body, paraSpaceAfter: 3 });
    ([[x.t('pack.option.people'), o.people], [x.t('pack.option.approval'), o.approval]] as const).forEach(([name, text], j) => {
      const py = top + 0.92 + big + j * small;
      label(name, py);
      const tf = k.fitBox(text, iw, small - 0.32, 12.5, 9);
      k.txt(s, tf.text, { x: bx + 0.28, y: py + 0.25, w: iw, h: small - 0.32, size: tf.size, color: k.C.body });
    });
  }
  const fy = top + ch + 0.16;
  k.txt(s, x.t('pack.fourTests').toLocaleUpperCase(x.locale), { x: k.M, y: fy, w: 2.2, h: 0.3, size: 9, bold: true, color: k.C.eyebrow, charSpacing: 1, valign: 'middle' });
  let px = k.M + 2.25;
  for (const test of TESTS) px += statusPill(k, x, s, test, p.kit.tests[test], { x: px, y: fy }, (k.CW - 2.25) / 4 - 0.08) + 0.08;
  const lot = `${x.t('pack.parkingLot')}: ${x.t('pack.parkingItems')}`;
  k.txt(s, lot, { x: k.M, y: fy + 0.44, w: k.CW, h: 0.3, size: 10.5, italic: true, color: k.C.muted, fitW: k.CW });
  k.talk(x, s, [
    'Thirty minutes. For each option: what Cowork takes on, where people decide, where it stops for approval. Ask which they would trust first.',
    'Why Cowork, not chat and not an agent: chat answers a question in a conversation; Cowork does a piece of work end to end in the background, on the person\'s own files, and hands back finished files to check. An agent fits work that must run unattended against systems; the skill and its tests carry over.',
    'Steer away from automation scripts (RPA): they break when the inputs change. Cowork reads documents as a person does and stops for a person where judgement is needed. Park RPA, chat-style questions and integration work on the parking lot.',
    `The four tests: ${TESTS.map((t) => `${t.replace(/_/g, ' ')} = ${p.kit.tests[t]}`).join('; ')}.`,
  ].join('\n\n'));
}

function kpiRows(x: Ctx, p: PackData, withResult = false): string[][] {
  const rows = (p.pilot?.kpis ?? []).map((kp: PilotKpi) => [
    kp.name, kp.baseline ? join([kp.baseline, kp.source && `(${kp.source})`], ' ') : x.t('pack.toConfirm'), kp.target || x.t('pack.toConfirm'),
    ...(withResult ? [kp.actual || '—'] : [kp.owner || x.t('pack.toName'), kp.how || x.t('pack.kpiHow')]),
  ]);
  if (rows.length) return rows;
  return p.kit.kpis.slice(0, 5).map((c) => [
    c.name, c.today ? `${c.today} (${x.t(`pack.basis.${c.basis}`)})` : x.t('pack.toConfirm'), c.goal || x.t('pack.toConfirm'),
    ...(withResult ? ['—'] : [c.who || x.t('pack.toName'), x.t('pack.kpiHow')]),
  ]);
}

function measureSlide(k: Kit, x: Ctx, p: PackData) {
  const rows = kpiRows(x, p);
  if (!rows.length) return;
  const cols: Col[] = [
    { label: x.t('pack.col.kpi'), w: 3.5, bold: true }, { label: x.t('pack.col.baseline'), w: 2.7 }, { label: x.t('pack.col.target'), w: 1.7 },
    { label: x.t('pack.col.who'), w: 2.0 }, { label: x.t('pack.col.how'), w: k.CW - 9.9 },
  ];
  const [s] = tableSlides(k, x, { eyebrow: section(x, 'measure'), title: x.t('pack.measureTitle'), cols, rows, foot: x.t('pack.measureNote'), pages: 1, grow: 13 });
  k.talk(x, s, 'Twenty minutes. KPI, baseline and its source, target, who tracks it, and how the pilot measures it each week. Never hours saved; money only if the sponsor asks. A library estimate stays labelled until their own baseline replaces it.');
}

async function readinessSlide(k: Kit, x: Ctx, p: PackData) {
  const e = p.engagement, pilot = p.pilot;
  const named = (re: RegExp) => (e.attendees ?? []).find((a) => re.test(a));
  const cohort = pilot ? x.t('pack.cohortValue', { n: pilot.cohort.size, type: pilot.cohort.user_type }) : e.cohort?.size ? x.t('pack.cohortValue', { n: e.cohort.size, type: e.cohort.user_type || p.kit.persona }) : undefined;
  const s = k.contentSlide(x);
  const top = k.header(x, s, section(x, 'readiness'), x.t('pack.readinessTitle'));
  await tiles(k, x, s, top, [
    { label: x.t('pack.role.sponsor'), value: e.sponsor_role || p.kit.decider, icon: 'user-check' },
    { label: x.t('pack.role.budget'), value: (p.pilotDraft ? e.budget_owner_role : pilot?.budget_owner_role) || e.budget_owner_role, icon: 'coins' },
    { label: x.t('pack.role.owner'), value: p.kit.kpis[0]?.who, icon: 'target' },
    { label: x.t('pack.role.cohort'), value: p.pilotDraft ? (e.cohort?.size ? cohort : undefined) : cohort, icon: 'users' },
    { label: x.t('pack.role.data'), value: p.kit.documents.slice(0, 3).join(' · ') || undefined, icon: 'database' },
    { label: x.t('pack.role.it'), value: named(/\bIT\b|technolog|infrastructure|platform/i), icon: 'plug' },
    { label: x.t('pack.role.security'), value: named(/security|risk|compliance|CISO|privacy/i), icon: 'shield-check' },
    { label: x.t('pack.role.finops'), value: named(/finops|procurement|licen[cs]|finance operations/i), icon: 'chart-column' },
  ], 4);
  k.talk(x, s, [
    'Fifteen minutes: name the roles, not the people. Workshop 3 (FinOps) starts now, in parallel with the build.',
    '• Budget owner: who funds the pilot and phase two, and how is Copilot paid for today (PayGo, P3 or credit packs)?',
    '• Cohort: which user types, how many, and who are the early adopters?',
    '• Data: which files the pilot may use, and who approves (redacted or synthetic is fine for Workshop 2).',
    '• IT, security and FinOps: who joins Workshop 3 for access, policies, caps and tracking?',
  ].join('\n'));
}

function pilotSentence(x: Ctx, p: PackData) {
  const text = hypothesis(p.pilot, p.kit, x.t, (d) => dayText(x, d));
  return p.pilotDraft && isPreWorkshop(x.w) ? `${x.t('pack.draft')}: ${text}` : text;
}

async function hypothesisSlide(k: Kit, x: Ctx, p: PackData) {
  const s = k.contentSlide(x);
  const top = k.header(x, s, section(x, 'hypothesis'), x.t('pack.hypothesisTitle'));
  const sentence = pilotSentence(x, p);
  const qh = 2.1;
  k.panel(x, s, { x: k.M, y: top, w: k.CW, h: qh }, C.tile);
  await k.badge(x, s, 'target', { x: k.M + 0.32, y: top + 0.32 }, 0.54, C.action);
  const sf = k.fitBox(sentence, k.CW - 1.5, qh - 0.5, 24, 15, true);
  k.txt(s, sf.text, { x: k.M + 1.1, y: top + 0.25, w: k.CW - 1.5, h: qh - 0.5, size: sf.size, bold: true, color: k.C.ink, valign: 'middle' });
  const open = (x.w.questions ?? []).filter((q) => !q.answer);
  const w2 = p.engagement.dates?.workshop_2;
  // The open questions, each in a line or two with its owner: the full questions are in the notes.
  const asked: { text: string; owner?: string }[] = open.length ? open : p.bank.settle;
  const cards: { icon: string; title: string; body: string; lines?: string[] }[] = [
    { icon: 'calendar-days', title: x.t('pack.next.workshop2'), body: w2 ? dayText(x, w2) : x.t('pack.dateTbc') },
    { icon: 'file-text', title: x.t('pack.next.files'), body: x.t('pack.next.filesDetail') },
    {
      icon: 'list-checks', title: asked.length && asked.length <= 3 && !isPreWorkshop(x.w) ? x.t('pack.next.questions', { count: asked.length }) : x.t('pack.next.questionsTitle'),
      body: x.t('pack.next.questionsNone'), lines: asked.length ? asked.slice(0, 3).map((q) => `• ${shortQuestion(q.text)}${q.owner ? ` (${q.owner})` : ''}`) : undefined,
    },
  ];
  const cy = top + qh + 0.26, gap = 0.26, cw = (k.CW - gap * 2) / 3, ch = k.H - 0.85 - cy;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i], bx = k.M + i * (cw + gap);
    k.card(x, s, { x: bx, y: cy, w: cw, h: ch });
    await k.badge(x, s, c.icon, { x: bx + 0.26, y: cy + 0.26 }, 0.44, C.action);
    k.txt(s, c.title, { x: bx + 0.84, y: cy + 0.3, w: cw - 1.05, h: 0.36, size: 13, bold: true, color: k.C.navy, valign: 'middle', fitW: cw - 1.05 });
    const bf = c.lines ? fitLines(k, c.lines, cw - 0.52, ch - 0.95, 12, 9.5) : k.fitBox(c.body, cw - 0.52, ch - 0.95, 12, 9);
    k.txt(s, bf.text, { x: bx + 0.26, y: cy + 0.84, w: cw - 0.52, h: ch - 0.95, size: bf.size, color: k.C.body, paraSpaceAfter: c.lines ? 4 : 0 });
  }
  k.talk(x, s, join([
    'Twenty minutes. Agree the hypothesis in one sentence: cohort, work, KPI, from and to. Then the Workshop 2 date, the file request (redacted is fine) and an owner for each open question.',
    p.bank.settle.length ? `To settle, with owners:\n${p.bank.settle.map((q) => `• ${q.text} (${q.owner})`).join('\n')}` : undefined,
  ], '\n\n'));
}

// ---------------------------------------------------------------------------------------------------------------
// The facilitator's notes (internal, English): the guide in the agenda's notes, the questions in each section's

const GUARDRAILS = [
  'One headline outcome, one owner.',
  'Never hours saved; money only if the sponsor asks. The business case goes to the sponsor after the workshop.',
  'Close the book on tech after the hook: their work, in their words.',
  'Roles, not names; rounded figures; file layouts, not contents.',
  'Every number on a slide says where it comes from: their evidence, a library estimate, or to confirm.',
  'Park chat-style questions, automation scripts (RPA) and integration work.',
  'Every open question leaves the room with an owner.',
];
const OBJECTIONS: [string, string][] = [
  ['We already have Copilot Chat.', 'Chat answers a question in a conversation. Cowork does a piece of work end to end in the background, on the person\'s own files, and hands back finished files to check. Use chat for questions and drafting; Cowork for the recurring work behind the number.'],
  ['Is this not an agent? We build agents already.', 'A skill is designed by a few and run by many, on their own files, with no build project. When the work must run unattended against systems, an agent fits, and the skill and its tests carry over.'],
  ['Our data cannot leave.', 'Cowork works inside the person\'s Microsoft 365, with their own permissions. Take the security team through the current data-handling documentation on Microsoft Learn; for Workshop 2, synthetic documents in their formats are enough.'],
  ['Is it secure?', 'Skills stop for approval before anything is sent, posted or changed, and every run ends with a summary of what it read, did and produced. Workshop 3 sets the policies, access and caps with IT and security.'],
  ['What will it cost?', 'It is paid by use. PayGo or P3 count toward the Azure commitment (MACC); credit packs do not. The pilot measures the real cost per task, under spending caps set in Workshop 3.'],
  ['We tried automation before.', 'Scripts break when the inputs change. Cowork reads the documents as a person does and stops for a person where judgement is needed. Keep RPA for stable, high-volume system steps.'],
  ['Will it replace people?', 'The measure is the business number, never hours saved. The work moves towards review and decisions, and the team decides where it stops for approval.'],
];

/** The facilitator guide, in the agenda's speaker notes: the guardrails, objection handling and who leads. */
function facilitatorNotes(p?: PackData): string {
  const leads = p?.engagement.leads ? Object.entries(p.engagement.leads).map(([w, r]) => `• ${w.replace('_', ' ').replace('workshop', 'Workshop')}: ${r}`) : [];
  return [
    'FACILITATOR GUIDE', 'Guardrails:', ...GUARDRAILS.map((g) => `• ${g}`),
    '', 'Objection handling (they say / we answer):', ...OBJECTIONS.map(([a, b]) => `• ${a}\n  ${b}`),
    ...(leads.length ? ['', 'Who leads:', ...leads] : []),
  ].join('\n');
}

/** A Workshop 1 section's questions, for the speaker notes of its slide: what to ask, what to listen for, and at the workflow the probes for each step. */
function sectionQuestions(p: PackData, id: string): string {
  const sec = p.bank.workshop1.find((s) => s.id === id);
  if (!sec) return '';
  const asked = sec.questions.filter((q) => !q.step);
  const lines = [`QUESTIONS FOR THIS SECTION (${sec.minutes} min)`, ...asked.map((q, i) => `${i + 1}. ${q.text}${q.listen ? `\n   Listen for: ${q.listen}` : ''}`)];
  if (id === 'workflow' && p.kit.steps.length) {
    const probes = p.kit.steps[0].probes.map((q, i) => (i === 0 ? q.replace(/"[^"]*"/, 'this step') : q));
    lines.push('', 'At each step, the six probes:', ...probes.map((q) => `• ${q}`), '', 'The steps, and what to listen for:',
      ...p.kit.steps.map((st) => `• ${st.step}${st.role ? ` (${st.role})` : ''}: ${st.listen.join('; ')}`));
  }
  if (id === 'hypothesis' && p.bank.open.length) lines.push('', 'Open questions from the analysis:', ...p.bank.open.map((q) => `• ${q.text}`));
  return lines.join('\n');
}
/** Which Workshop 1 section each slide is for. */
const PART_SECTION: Partial<Record<PackPart, string>> = { sponsor: 'open', metrics: 'metrics', workflow: 'workflow', options: 'redesign', measure: 'measure', readiness: 'readiness', hypothesis: 'hypothesis' };

function accountContext(k: Kit, x: Ctx, p: PackData) {
  const e = p.engagement, a = e.account;
  const play = e.play ? TERMS.plays[e.play] : undefined;
  if (!play && !a && !e.path) return;
  const money = (n?: number) => (n === undefined ? undefined : `${a?.currency ?? ''} ${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(n)}`.trim());
  blockSlides(k, x, 'Account context (internal)', 'The play, the path and the budget', [
    { title: 'Account team only', items: [
      ...(play ? [{ text: `Play ${e.play}: ${play}` }] : []),
      ...(e.path ? [{ text: `Path first: ${e.path === 'personal' ? 'personal (people\'s own work drives use)' : 'process (a funded persona makes the case)'}` }] : []),
      ...(a?.budget_used_pct !== undefined ? [{ text: `Budget used: ${a.budget_used_pct}%` }] : []),
      ...(a?.macc_headroom !== undefined || a?.macc_state ? [{ text: `${TERMS.commitment}: ${join([money(a?.macc_headroom), a?.macc_state && (a?.macc_headroom !== undefined ? `(${a.macc_state})` : a.macc_state)], ' ')}` }] : []),
      ...(a?.note ? [{ text: a.note }] : []),
    ] },
    { title: 'The business case', items: [
      { text: 'The case is in this appendix. Send it to the sponsor after Workshop 1, or when they ask: no ROI maths in the room.' },
      ...(x.r && x.f && x.r.money > 0 ? [{ text: `Planning estimate: ${cashRange({ low: x.r.money, high: x.r.money }, x.f)} a year, after the risk adjustment.` }] : []),
    ] },
  ]);
}

// ---------------------------------------------------------------------------------------------------------------
// Workshop 2: build

async function brief(k: Kit, x: Ctx, p: PackData) {
  const lead = p.pilot?.kpis[0] ?? (p.kit.kpis[0] ? { name: p.kit.kpis[0].name, baseline: p.kit.kpis[0].today, target: p.kit.kpis[0].goal, owner: p.kit.kpis[0].who } : undefined);
  const s = k.contentSlide(x);
  const example = isPreWorkshop(x.w) && !x.story?.heard.some((item) => item.quote);
  const top = k.header(x, s, section(x, 'brief'), x.t(example ? 'evidence.openQuestions' : 'pack.briefTitle'));
  const lw = 5.3, ch = k.H - 0.85 - top;
  k.card(x, s, { x: k.M, y: top, w: lw, h: ch });
  await k.badge(x, s, 'target', { x: k.M + 0.3, y: top + 0.3 }, 0.5, C.action);
  let y = top + 0.3;
  const field = (label: string, value: string, size: number, bold: boolean, h: number) => {
    k.txt(s, label.toLocaleUpperCase(x.locale), { x: k.M + 0.96, y, w: lw - 1.2, h: 0.22, size: 9, bold: true, color: k.C.eyebrow, charSpacing: 1, fitW: lw - 1.2 });
    const f = k.fitBox(value, lw - 1.2, h, size, size - 4, bold);
    k.txt(s, f.text, { x: k.M + 0.96, y: y + 0.26, w: lw - 1.2, h, size: f.size, bold, color: k.C.navy });
    y += h + 0.42;
  };
  if (lead) {
    const headline = join([lead.name, lead.baseline && lead.target ? `${lead.baseline} ${arrow(x.locale)} ${lead.target}` : undefined], ': ');
    const hf = k.fitBox(headline, lw - 1.2, 1.0, 16, 12, true);
    field(x.t('pack.headline'), headline, 16, true, k.lineH(hf.size, hf.lines) + 0.04);
  }
  field(x.t('pack.owner'), lead?.owner || p.engagement.sponsor_role || p.kit.decider || x.t('pack.toName'), 13, false, 0.5);
  field(x.t('pack.success'), pilotSentence(x, p), 13, false, Math.max(0.8, top + ch - y - 0.6));
  // Beside it, what to settle today, each with its owner; under that, where the four tests stand.
  const rx = k.M + lw + 0.3, rw = k.CW - lw - 0.3, testsH = 1.25;
  k.txt(s, x.t('pack.settle').toLocaleUpperCase(x.locale), { x: rx, y: top, w: rw, h: 0.26, size: 10, bold: true, color: k.C.eyebrow, charSpacing: 2 });
  const list = p.bank.settle.slice(0, 6);
  if (!list.length) k.txt(s, x.t('pack.next.questionsNone'), { x: rx, y: top + 0.4, w: rw, h: 0.4, size: 13, italic: true, color: k.C.muted });
  const rowH = Math.min(0.9, (ch - 0.4 - testsH) / Math.max(1, list.length));
  list.forEach((q, i) => {
    const ry = top + 0.4 + i * rowH;
    k.card(x, s, { x: rx, y: ry, w: rw, h: rowH - 0.1 }, { radius: 0.08, shadow: false });
    const qf = k.fitBox(shortQuestion(q.text), rw - 2.6, rowH - 0.24, 12, 9.5);
    k.txt(s, qf.text, { x: rx + 0.18, y: ry + 0.07, w: rw - 2.6, h: rowH - 0.24, size: qf.size, color: k.C.body, valign: 'middle' });
    if (q.owner) k.pill(x, s, q.owner, { x: rx + rw - 2.3, y: ry + (rowH - 0.1) / 2 - 0.15 }, { ...TONE.info, size: 9.5, h: 0.3, maxW: 2.15 });
  });
  const ty = top + ch - testsH;
  k.txt(s, x.t('pack.fourTests').toLocaleUpperCase(x.locale), { x: rx, y: ty, w: rw, h: 0.26, size: 10, bold: true, color: k.C.eyebrow, charSpacing: 2 });
  TESTS.forEach((test, i) => statusPill(k, x, s, test, p.kit.tests[test], { x: rx + (i % 2) * (rw / 2), y: ty + 0.4 + Math.floor(i / 2) * 0.42 }, rw / 2 - 0.1));
  k.talk(x, s, join([
    example ? 'Use this example to ask what differs in practice. Check the proposed measure, its owner and the decision date.'
      : 'Fifteen minutes. What we heard and what we think it means; the metric, its owner and the success criterion; then the open questions, each settled or given an owner and a date.',
    list.length ? `To settle today, in full:\n${list.map((q) => `• ${q.text}${q.owner ? ` (${q.owner})` : ''}`).join('\n')}` : undefined,
  ], '\n\n'));
}

async function charters(k: Kit, x: Ctx, p: PackData) {
  const list = p.charters;
  for (let at = 0; at < list.length; at += 2) {
    const pair = list.slice(at, at + 2);
    const s = k.contentSlide(x);
    const top = k.header(x, s, x.t('pack.chartersEyebrow'), pair.length === 1 ? pair[0].title : `${pair[0].title} · ${pair[1].title}`);
    const gap = 0.3, cw = (k.CW - gap) / 2, ch = k.H - 0.85 - top;
    pair.forEach((c, i) => {
      const bx = k.M + i * (cw + gap);
      k.card(x, s, { x: bx, y: top, w: cw, h: ch });
      const rows: [string, string][] = [
        [x.t('pack.charter.trigger'), c.trigger], [x.t('pack.charter.inputs'), c.inputs.join(' · ')], [x.t('pack.charter.actions'), c.actions.join(' · ')],
        [x.t('pack.charter.owner'), c.owner], [x.t('pack.charter.checkpoints'), c.checkpoints.join(' · ')], [x.t('pack.charter.guardrails'), c.guardrails.join(' · ')],
        [x.t('pack.charter.escalation'), c.escalation], [x.t('pack.charter.metric'), c.metric],
      ];
      const lw = 1.55, vw = cw - lw - 0.5;
      k.txt(s, c.title, { x: bx + 0.25, y: top + 0.14, w: cw - 0.5, h: 0.3, size: 12.5, bold: true, color: k.C.ink, fitW: cw - 0.5 });
      // Each row as tall as what it says, in the same proportion when the card is too small or roomier than they need.
      const need = rows.map(([, v]) => k.lineH(10.5, k.linesOf(v || '—', vw, 10.5)) + 0.14);
      const scale = Math.min(1.3, (ch - 0.6) / need.reduce((a, b) => a + b, 0));
      let ry = top + 0.48;
      rows.forEach(([label, value], j) => {
        const each = need[j] * scale;
        if (j) s.addShape(x.pptx.ShapeType.line, { x: bx + 0.25, y: ry - 0.02, w: cw - 0.5, h: 0, line: { color: k.C.line, width: 0.5 } });
        k.txt(s, label, { x: bx + 0.25, y: ry + 0.04, w: lw, h: Math.max(0.2, each - 0.08), size: 9.5, bold: true, color: k.C.eyebrow });
        const vf = k.fitBox(value || '—', vw, Math.max(0.2, each - 0.08), 11, 8);
        k.txt(s, vf.text, { x: bx + 0.25 + lw + 0.05, y: ry + 0.04, w: vw, h: Math.max(0.2, each - 0.08), size: vf.size, color: k.C.body });
        ry += each;
      });
    });
    k.talk(x, s, 'Within "correct the redesign": one charter for each skill. Read each line aloud; the owner corrects it. Corrections go into the skill before the build.');
  }
}

async function buildList(k: Kit, x: Ctx, p: PackData) {
  const skills = x.w.skills.filter(pluginSkill);
  const jobOf = (name: string, id?: string) => x.w.suggestions.find((sg) => sg.id === id || sg.name === name)?.job ?? '';
  const sentence = (s: string) => { const f = s.replace(/\s+/g, ' ').trim().split(/(?<=[.!?。！？])\s+/)[0] ?? ''; return f.length > 120 ? `${f.slice(0, 117).replace(/\s+\S*$/, '')}…` : f; };
  const planned = skills.length
    ? skills.flatMap((sk) => [`• ${sk.title}${sk.check ? (sk.check.errors ? ` (${x.t('pack.build.toFix', { n: sk.check.errors })})` : ` (${x.t('pack.build.checksPass')})`) : ''}`, sentence(jobOf(sk.name, sk.suggestionId))].filter(Boolean))
    : p.charters.map((c) => `• ${c.title}`);
  const docs = (x.w.demoKit?.documents ?? []).map((d) => d.file);
  const s = k.contentSlide(x);
  const top = k.header(x, s, section(x, 'build'), x.t('pack.buildListTitle'));
  const columns: { icon: string; title: string; lines: string[] }[] = [
    { icon: 'sparkles', title: x.t('pack.build.skills'), lines: planned },
    { icon: 'puzzle', title: x.t('pack.build.plugin'), lines: [`• ${x.w.plugin ? `${x.w.plugin.name ?? x.w.context.process} ${x.w.plugin.version}` : x.t('pack.build.pluginNew')}`] },
    { icon: 'file-spreadsheet', title: x.t('pack.build.files'), lines: [...(docs.length ? docs : p.kit.documents).slice(0, 6).map((d) => `• ${d}`), `• ${x.t('pack.build.filesSynthetic')}`, `• ${x.t('pack.build.filesRedacted')}`] },
  ];
  const band = 1.3, gap = 0.22, widths = [k.CW * 0.42, k.CW * 0.22, k.CW * 0.36 - 2 * gap], ch = k.H - 0.85 - top - band - 0.2;
  let bx = k.M;
  for (let i = 0; i < columns.length; i++) {
    const c = columns[i], cw = widths[i];
    k.card(x, s, { x: bx, y: top, w: cw, h: ch });
    await k.badge(x, s, c.icon, { x: bx + 0.24, y: top + 0.24 }, 0.46, C.action);
    k.txt(s, c.title, { x: bx + 0.8, y: top + 0.28, w: cw - 0.98, h: 0.38, size: 13, bold: true, color: k.C.navy, valign: 'middle', fitW: cw - 0.98 });
    const tf = fitLines(k, c.lines, cw - 0.48, ch - 1.0, 12.5, 8.5);
    k.txt(s, tf.text, { x: bx + 0.24, y: top + 0.9, w: cw - 0.48, h: ch - 1.0, size: tf.size, color: k.C.body, paraSpaceAfter: 4 });
    bx += cw + gap;
  }
  // Underneath, the hands-on steps in order.
  const by = top + ch + 0.2;
  k.panel(x, s, { x: k.M, y: by, w: k.CW, h: band }, C.tile);
  await k.badge(x, s, 'list-checks', { x: k.M + 0.24, y: by + (band - 0.46) / 2 }, 0.46, C.action);
  k.txt(s, x.t('pack.build.steps'), { x: k.M + 0.82, y: by + 0.2, w: 1.6, h: band - 0.4, size: 13, bold: true, color: k.C.navy, valign: 'middle', fitW: 1.6 });
  const handsOn = [x.t('pack.build.step1'), x.t('pack.build.step2'), x.t('pack.build.step3'), x.t('pack.build.step4')];
  const sx = k.M + 2.55, sw = (k.CW - 2.75) / 4;
  handsOn.forEach((step, i) => {
    const cx = sx + i * sw;
    k.disc(x, s, cx + 0.2, by + band / 2, 0.36, C.action);
    k.txt(s, String(i + 1), { x: cx + 0.02, y: by + band / 2 - 0.15, w: 0.36, h: 0.3, size: 12, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    const f = k.fitBox(step, sw - 0.6, band - 0.3, 12, 9);
    k.txt(s, f.text, { x: cx + 0.48, y: by + 0.15, w: sw - 0.6, h: band - 0.3, size: f.size, color: k.C.ink, valign: 'middle' });
  });
  k.talk(x, s, join([
    'Seventy-five minutes, hands on. Install the plugin in their Cowork, run each skill on the files (their redacted files, or the synthetic documents in their formats), correct the skill where it is wrong, run it again and compare.',
    x.w.demoKit?.steps.length ? `The demo flow, prompt by prompt:\n${x.w.demoKit.steps.map((st, i) => `${i + 1}. ${st.title}: ${st.prompt}`).join('\n')}` : undefined,
  ], '\n\n'));
}

function testsSlide(k: Kit, x: Ctx, p: PackData) {
  const persona = p.kit.persona || x.t('pack.theTeam');
  const flaw = x.w.demoKit?.flaw;
  const rules = (x.w.grounding?.primer.rules ?? []).slice(0, 2).map((r) => r.rule);
  const checked = x.w.skills.filter((sk) => sk.check);
  const open = (x.w.questions ?? []).filter((q) => !q.answer);
  const gaps = open.slice(0, 1);
  const rows: string[][] = [
    ...(flaw ? [[x.t('pack.test.planted', { what: flaw.what }), flaw.catch, persona]] : []),
    ...rules.map((rule) => [x.t('pack.test.rule', { rule }), x.t('pack.test.ruleExpect'), persona]),
    [x.t('pack.test.replay'), x.t('pack.test.replayExpect'), persona],
    [x.t('pack.test.missing'), x.t('pack.test.missingExpect'), persona],
    [x.t('pack.test.conflict'), x.t('pack.test.conflictExpect'), persona],
    [x.t('pack.test.approval'), x.t('pack.test.approvalExpect'), x.t('pack.role.security')],
    ...(checked.length ? [[x.t('pack.test.checks'), x.t('pack.test.checksExpect', { n: checked.length }), x.t('pack.role.builder')]] : []),
    ...gaps.map((q) => [x.t('pack.test.gap', { question: q.text }), x.t('pack.test.gapExpect'), p.engagement.sponsor_role || p.kit.decider || x.t('pack.role.sponsor')]),
  ];
  const [s] = tableSlides(k, x, {
    eyebrow: section(x, 'break'), title: x.t('pack.testsTitle'),
    cols: [{ label: x.t('pack.col.test'), w: 5.2, bold: true }, { label: x.t('pack.col.expect'), w: k.CW - 7.6 }, { label: x.t('pack.col.owner'), w: 2.4 }],
    rows, foot: x.t('pack.scoreNote'), pages: 1, grow: 12.5,
  });
  if (s) k.talk(x, s, join(['Thirty minutes: try to break it. Run the planted issue first, then the edge cases from their rules. A gap the skill cannot answer is marked "not stated" with an owner, never guessed.',
    open.length > 1 ? `More open questions to test:\n${open.slice(1, 6).map((q) => `• ${q.text}`).join('\n')}` : undefined], '\n\n'));
}

async function controls(k: Kit, x: Ctx, p: PackData) {
  const stops = [...new Set(p.charters.flatMap((c) => c.checkpoints))].slice(0, 3);
  const cost = x.variant === 'internal' && x.r?.perItem && x.f && x.c
    ? x.t('pack.control.costBody', { range: cashRange(x.r.perItem, x.f), item: x.c.work.item })
    : x.t('pack.control.costCustomer');
  const s = k.contentSlide(x);
  const top = k.header(x, s, section(x, 'controls'), x.t('pack.controlsTitle'));
  const end = await tiles(k, x, s, top, [
    { label: x.t('pack.control.approvals'), value: stops.length ? stops.join(' · ') : x.t('pack.checkpointDefault', { role: p.kit.persona || x.t('pack.theTeam') }), icon: 'user-check' },
    { label: x.t('pack.control.audit'), value: x.t('pack.control.auditBody'), icon: 'list-checks' },
    { label: x.t('pack.control.caps'), value: x.t('pack.control.capsBody'), icon: 'coins' },
    { label: x.t('pack.control.cost'), value: cost, icon: 'chart-column' },
  ], 2, k.H - 1.6);
  const by = end + 0.2;
  k.panel(x, s, { x: k.M, y: by, w: k.CW, h: k.H - 0.85 - by }, C.tile);
  k.txt(s, `${x.t('pack.control.summary')}: ${x.t('pack.control.summaryBody')}`, { x: k.M + 0.25, y: by + 0.08, w: k.CW - 0.5, h: k.H - 0.85 - by - 0.16, size: 11.5, color: k.C.ink, valign: 'middle', fitW: k.CW - 0.5 });
  k.talk(x, s, 'Thirty minutes, live: trigger an approval, show the run summary, set a spending cap for the cohort, and read the cost of a real run. Leave IT and security with the summary. PayGo or P3 count toward the Azure commitment (MACC); credit packs do not.');
}

async function finops(k: Kit, x: Ctx, p: PackData) {
  const groups = finopsChecklist(x.t);
  const s = k.contentSlide(x);
  // In the one deck it is part of Workshop 2's controls and FinOps, not a workshop of its own.
  const top = k.header(x, s, x.style === 'executive' ? section(x, 'controls') : x.t('pack.finopsEyebrow'), x.t('pack.finopsTitle'));
  const gap = 0.26, cw = (k.CW - gap * 2) / 3, ch = k.H - 0.85 - top;
  const when: Record<FinopsItem['when'], { text: string; fill: string; color: string }> = {
    before: { text: x.t('pack.when.before'), ...TONE.plain }, day1: { text: x.t('pack.when.day1'), ...TONE.info }, weekly: { text: x.t('pack.when.weekly'), ...TONE.info },
  };
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i], bx = k.M + i * (cw + gap);
    k.card(x, s, { x: bx, y: top, w: cw, h: ch });
    await k.badge(x, s, ['coins', 'shield-check', 'chart-column'][i], { x: bx + 0.24, y: top + 0.24 }, 0.46, C.action);
    k.txt(s, g.group, { x: bx + 0.8, y: top + 0.28, w: cw - 1.0, h: 0.38, size: 14, bold: true, color: k.C.navy, valign: 'middle', fitW: cw - 1.0 });
    const each = (ch - 0.95) / Math.max(4, g.items.length);
    g.items.forEach((it, j) => {
      const iy = top + 0.9 + j * each;
      const chip = when[it.when];
      k.pill(x, s, chip.text, { x: bx + 0.24, y: iy }, { fill: chip.fill, color: chip.color, size: 8.5, h: 0.26, maxW: cw - 0.48 });
      const tf = k.fitBox(it.text, cw - 0.48, each - 0.36, 11, 8.5);
      k.txt(s, tf.text, { x: bx + 0.24, y: iy + 0.3, w: cw - 0.48, h: each - 0.36, size: tf.size, color: k.C.body });
    });
  }
  k.talk(x, s, join([
    TERMS.leads.finops,
    p.pilot ? `Cohort to give access: ${p.pilot.cohort.size} ${p.pilot.cohort.user_type}. Budget owner: ${p.pilot.budget_owner_role || 'to name'}.` : undefined,
    TERMS.leads.handsOn,
  ], '\n\n'));
}

async function pilotPlanSlide(k: Kit, x: Ctx, p: PackData) {
  const pilot = p.pilot;
  if (!pilot) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, x.style === 'build' ? section(x, 'pilot') : x.t('pack.eyebrow.pilot'), x.t('pack.pilotTitle', { weeks: pilot.weeks }), undefined, p.pilotDraft ? k.CW - 2.4 : k.CW);
  if (p.pilotDraft) k.pill(x, s, x.t('pack.draft'), { x: k.W - k.M - 2.2, y: 0.74 }, { ...TONE.warn, bold: true, size: 10, h: 0.34, maxW: 2.2 });
  // The timeline: the start, a check-in each week, the readout.
  const marks = [{ label: x.t('pack.pilot.start'), date: pilot.start, color: C.navy }, ...pilot.checkins.map((d, i) => ({ label: x.t('pack.weekN', { n: i + 1 }), date: d, color: C.action })), { label: x.t('pack.pilot.readout'), date: pilot.readout, color: C.navy }];
  const tx = k.M + 0.3, tw = k.CW - 0.6, ty = top + 0.55;
  s.addShape(x.pptx.ShapeType.roundRect, { x: tx, y: ty - 0.04, w: tw, h: 0.08, rectRadius: 0.04, fill: { color: k.C.track }, line: { color: k.C.track, width: 0 } });
  const step = tw / Math.max(1, marks.length - 1);
  const label = Math.min(1.5, step - 0.04);
  marks.forEach((m, i) => {
    const mx = tx + i * step, big = i === 0 || i === marks.length - 1;
    k.disc(x, s, mx, ty, big ? 0.26 : 0.16, m.color);
    k.txt(s, m.label, { x: mx - label / 2, y: ty - 0.48, w: label, h: 0.26, size: big ? 10 : 8.5, bold: big, color: big ? k.C.navy : k.C.muted, align: 'center', fitW: label });
    k.txt(s, dayText(x, m.date, true), { x: mx - label / 2, y: ty + 0.2, w: label, h: 0.24, size: big ? 10 : 8.5, color: k.C.muted, align: 'center', fitW: label });
  });
  const kpis = pilot.kpis.slice(0, 4).map((kp) => join([kp.name, kp.baseline && kp.target ? `${kp.baseline} ${arrow(x.locale)} ${kp.target}` : undefined], ': ')).join('\n');
  await tiles(k, x, s, ty + 0.75, [
    { label: x.t('pack.pilot.cohort'), value: x.t('pack.cohortValue', { n: pilot.cohort.size, type: pilot.cohort.user_type }), icon: 'users' },
    { label: x.t('pack.pilot.scope'), value: pilot.scope, icon: 'workflow' },
    { label: x.t('pack.pilot.budget'), value: pilot.budget_owner_role, icon: 'coins' },
    { label: x.t('pack.pilot.kpis'), value: kpis || undefined, icon: 'target' },
  ], 4, k.H - 0.85, 3.6);
  k.talk(x, s, join([
    p.pilotDraft ? 'A draft from the engagement and the case: agree it with the sponsor, then record it (plan_pilot) and log "pilot agreed".' : pilot.agreed_at ? `Agreed on ${pilot.agreed_at.slice(0, 10)}.` : undefined,
    `Check-ins: ${pilot.checkins.join(', ') || 'none'}. Readout: ${pilot.readout}.`,
    `At each check-in:\n${p.bank.pilot.map((q) => `• ${q.text}`).join('\n')}`,
  ], '\n\n'));
}

function checkins(k: Kit, x: Ctx, p: PackData) {
  blockSlides(k, x, 'Pilot check-ins (internal)', 'What to ask each week, and at the readout', [
    { title: p.pilot ? `Check-ins: ${p.pilot.checkins.map((d) => dayText(x, d, true)).join(', ')}` : 'Check-ins', items: p.bank.pilot.map((q) => ({ text: q.text, sub: q.listen && `Listen for: ${q.listen}` })) },
    { title: 'Log after each check-in', items: [{ text: 'record_outcome usage_reported with active users, tasks a month and returning users.' }, { text: 'plan_pilot with each KPI\'s result and the credits used.' }] },
  ]);
}

// ---------------------------------------------------------------------------------------------------------------
// The readout

/** Only compare like-for-like figures. A comment or a missing baseline is not evidence of progress. */
function verdict(kp: PilotKpi, locale: string): keyof typeof VERDICT {
  if (!kp.actual?.trim()) return 'notMeasured';
  const values = [kp.baseline, kp.target, kp.actual].map((s) => s?.trim().normalize('NFKC').match(/^(\p{Sc}?)\s*([+-]?\p{Nd}+(?:[.,٫٬' ]\p{Nd}+)*)\s*([^\p{Nd}]*)$/u));
  if (values.some((m) => !m || m[1] !== values[0]?.[1] || m[3] !== values[0]?.[3])) return 'unknown';
  const [base, target, actual] = values.map((m) => parseNumber(m![2], locale));
  if (base === null || target === null || actual === null || base === target) return 'unknown';
  const goal = target - base, moved = actual - base;
  if (Math.sign(moved) !== Math.sign(goal) || moved === 0) return 'notYet';
  return Math.abs(moved) >= Math.abs(goal) ? 'reached' : 'progress';
}
const VERDICT = { reached: TONE.good, progress: TONE.info, notYet: TONE.warn, notMeasured: TONE.plain, unknown: TONE.warn };

function results(k: Kit, x: Ctx, p: PackData) {
  const kpis = p.pilot?.kpis ?? [];
  if (!kpis.length) return;
  const verdicts = kpis.map((kp) => verdict(kp, x.locale));
  const rows = kpis.map((kp, i) => {
    const status = verdicts[i];
    return [kp.name, kp.baseline ? join([kp.baseline, kp.source && `(${kp.source})`], ' ') : '—', kp.target || '—', kp.actual?.trim() || '—', x.t(status === 'unknown' ? 'pack.toConfirm' : `pack.verdict.${status}`)];
  });
  const [s] = tableSlides(k, x, {
    eyebrow: x.t('pack.eyebrow.readout'), title: x.t('pack.resultsTitle'),
    cols: [{ label: x.t('pack.col.kpi'), w: 4.0, bold: true }, { label: x.t('pack.col.baseline'), w: 2.1 }, { label: x.t('pack.col.target'), w: 1.9 }, { label: x.t('pack.col.actual'), w: 2.0, bold: true }, { label: x.t('pack.col.status'), w: k.CW - 10.0 }],
    rows, pages: 1, grow: 14, tint: (r, c) => (c === 4 ? VERDICT[verdicts[r]] : undefined),
  });
  if (s) k.talk(x, s, 'The KPIs against the baseline, each with its source. Read the headline first. Where a result is not measured yet, say when it will be.');
}

async function use(k: Kit, x: Ctx, p: PackData) {
  const u = p.pilot?.usage, rep = p.reported;
  const active = u?.active_users ?? rep?.cowork_users;
  const figures: { value: string; label: string; icon: string }[] = [];
  if (active !== undefined) figures.push({ value: p.pilot ? `${active} / ${p.pilot.cohort.size}` : String(active), label: x.t('pack.use.active'), icon: 'users' });
  if (u?.focused_runs !== undefined) figures.push({ value: String(u.focused_runs), label: x.t('pack.use.focused', { work: p.kit.work }), icon: 'target' });
  if (u?.free_runs !== undefined) figures.push({ value: String(u.free_runs), label: x.t('pack.use.free'), icon: 'sparkles' });
  if (u?.focused_runs === undefined && rep?.tasks_per_month !== undefined) figures.push({ value: String(rep.tasks_per_month), label: x.t('pack.use.tasks'), icon: 'list-checks' });
  if (u?.credits_used !== undefined && u.credits_budget) figures.push({ value: `${Math.round((u.credits_used / u.credits_budget) * 100)}%`, label: x.t('pack.use.budget'), icon: 'coins' });
  if (!figures.length) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, x.t('pack.use.eyebrow'), x.t('pack.use.title'));
  const n = figures.length, gap = 0.26, cw = (k.CW - gap * (n - 1)) / n, ch = Math.min(3.2, k.H - 0.85 - top);
  for (let i = 0; i < n; i++) {
    const f = figures[i], bx = k.M + i * (cw + gap);
    k.card(x, s, { x: bx, y: top, w: cw, h: ch });
    await k.badge(x, s, f.icon, { x: bx + 0.28, y: top + 0.28 }, 0.5, C.action);
    const v = k.figureFit(f.value, cw - 0.56, 40);
    k.txt(s, v.text, { x: bx + 0.28, y: top + 1.0, w: cw - 0.56, h: 0.8, size: v.size, bold: true, color: k.C.ink });
    const lf = k.fitBox(f.label, cw - 0.56, ch - 2.0, 13, 9.5);
    k.txt(s, lf.text, { x: bx + 0.28, y: top + 1.85, w: cw - 0.56, h: ch - 2.0, size: lf.size, color: k.C.muted });
  }
  if (u?.at) k.txt(s, x.t('pack.use.asOf', { date: dayText(x, u.at) }), { x: k.M, y: k.H - 0.8, w: k.CW, h: 0.26, size: 9, italic: true, color: k.C.faint });
  k.talk(x, s, join(['Focused use is the workshop\'s work; free use is each person\'s own. Use against the budget sizes phase two.', u?.note], '\n\n'));
}

async function phaseTwo(k: Kit, x: Ctx, p: PackData) {
  const team = x.c?.work.people.value ?? x.w.canvases?.[0]?.runners ?? p.library.scenario?.team;
  const cohort = p.pilot?.cohort;
  const more = team && cohort ? Math.max(0, Math.round(team - cohort.size)) : 0;
  const next = p.library.next;
  if (!more && !next.length) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, x.t('pack.phaseTwo.eyebrow'), x.t('pack.phaseTwo.title'));
  const lw = more ? 4.2 : 0, ch = k.H - 0.85 - top;
  if (more && cohort) {
    k.panel(x, s, { x: k.M, y: top, w: lw, h: ch }, C.tile);
    await k.badge(x, s, 'users', { x: k.M + 0.3, y: top + 0.3 }, 0.56, C.action);
    const v = k.figureFit(x.t('pack.phaseTwo.more', { count: more }), lw - 0.6, 40);
    k.txt(s, v.text, { x: k.M + 0.3, y: top + 1.1, w: lw - 0.6, h: 0.8, size: v.size, bold: true, color: k.C.ink });
    const tf = k.fitBox(x.t('pack.phaseTwo.rest', { type: cohort.user_type }), lw - 0.6, ch - 2.2, 15, 11);
    k.txt(s, tf.text, { x: k.M + 0.3, y: top + 1.95, w: lw - 0.6, h: ch - 2.2, size: tf.size, color: k.C.body });
  }
  if (next.length) {
    const rx = k.M + (lw ? lw + 0.3 : 0), rw = k.CW - (lw ? lw + 0.3 : 0);
    k.txt(s, x.t('pack.phaseTwo.next').toLocaleUpperCase(x.locale), { x: rx, y: top, w: rw, h: 0.26, size: 10, bold: true, color: k.C.eyebrow, charSpacing: 2 });
    const rowH = Math.min(1.25, (ch - 0.4) / next.length);
    for (let i = 0; i < next.length; i++) {
      const n = next[i], ry = top + 0.4 + i * rowH;
      k.card(x, s, { x: rx, y: ry, w: rw, h: rowH - 0.14 }, { radius: 0.1 });
      await k.badge(x, s, 'rocket', { x: rx + 0.2, y: ry + (rowH - 0.14) / 2 - 0.22 }, 0.44, C.action);
      k.txt(s, n.title || n.work, { x: rx + 0.8, y: ry + 0.12, w: rw - 1.0, h: 0.34, size: 13, bold: true, color: k.C.navy, fitW: rw - 1.0 });
      k.txt(s, join([n.persona, n.industry]), { x: rx + 0.8, y: ry + 0.48, w: rw - 1.0, h: 0.26, size: 10, color: k.C.muted, fitW: rw - 1.0 });
    }
  }
  k.talk(x, s, 'Phase two: the rest of the team on the same work, and the next personas from the library (each has a movie and a packaged skill to start from).');
}

async function decision(k: Kit, x: Ctx, p: PackData) {
  const s = k.contentSlide(x);
  const owner = p.pilot?.budget_owner_role || p.engagement.budget_owner_role || p.engagement.sponsor_role || p.kit.decider;
  const top = k.header(x, s, x.t('pack.decision.eyebrow'), k.question(x, x.t('pack.decision.title')), owner ? x.t('pack.decision.who', { role: owner }) : undefined);
  const options: [string, string, string][] = [
    ['trending-up', x.t('pack.decision.scale'), x.t('pack.decision.scaleDetail')],
    ['rocket', x.t('pack.decision.extend'), x.t('pack.decision.extendDetail')],
    ['circle-dot', x.t('pack.decision.stop'), x.t('pack.decision.stopDetail')],
  ];
  const gap = 0.26, cw = (k.CW - gap * 2) / 3, ch = Math.min(3.4, k.H - 0.85 - top);
  for (let i = 0; i < options.length; i++) {
    const [icon, title, detail] = options[i], bx = k.M + i * (cw + gap);
    k.card(x, s, { x: bx, y: top, w: cw, h: ch });
    await k.badge(x, s, icon, { x: bx + 0.3, y: top + 0.3 }, 0.56, C.action);
    k.txt(s, title, { x: bx + 0.3, y: top + 1.05, w: cw - 0.6, h: 0.42, size: 17, bold: true, color: k.C.navy, fitW: cw - 0.6 });
    const df = k.fitBox(detail, cw - 0.6, ch - 1.7, 13, 10);
    k.txt(s, df.text, { x: bx + 0.3, y: top + 1.55, w: cw - 0.6, h: ch - 1.7, size: df.size, color: k.C.body });
  }
  const a = p.engagement.account;
  k.talk(x, s, join([
    `The decision: who funds phase two, and from which budget. ${TERMS.commitmentHelp}`,
    a?.macc_headroom !== undefined ? `${TERMS.commitment} (account team only): ${a.currency ?? ''} ${a.macc_headroom}${a.macc_state ? ` (${a.macc_state})` : ''}.` : a?.macc_state ? `${TERMS.commitment} (account team only): ${a.macc_state}.` : undefined,
    p.engagement.play ? `Play ${p.engagement.play}: ${TERMS.plays[p.engagement.play]}.` : undefined,
  ], '\n\n'));
}

// ---------------------------------------------------------------------------------------------------------------
// The account plan and the sponsor prep (internal, English)

async function accountPlan(k: Kit, x: Ctx, p: PackData) {
  const e = p.engagement, a = e.account, lib = p.library;
  const money = (n?: number) => (n === undefined ? undefined : `${a?.currency ?? ''} ${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(n)}`.trim());
  const s = k.contentSlide(x);
  const top = k.header(x, s, 'Account plan (internal)', 'The play, the path and the persona');
  await tiles(k, x, s, top, [
    { label: 'Play', value: e.play ? `${e.play}: ${TERMS.plays[e.play]}` : undefined, icon: 'target' },
    { label: 'Path first', value: e.path ?? suggestedPath(e.path_answers), icon: 'split' },
    { label: 'Budget used', value: a?.budget_used_pct !== undefined ? `${a.budget_used_pct}%` : undefined, icon: 'chart-column' },
    { label: TERMS.commitment, value: a?.macc_headroom !== undefined ? join([money(a.macc_headroom), a.macc_state && `(${a.macc_state})`], ' ') : a?.macc_state, icon: 'coins' },
    { label: 'Persona and work', value: join([p.kit.persona, p.kit.work], ': ') || undefined, icon: 'user-round' },
    { label: 'From the library', value: lib.scenario ? join([lib.scenario.work, lib.packaged ? `packaged skill "${lib.packaged.title}"` : undefined, lib.scenario.seen ? `seen ${lib.scenario.seen} times` : undefined], ' · ') : 'No close match: the persona comes from the evidence', icon: 'sparkles' },
    { label: 'Sponsor', value: e.sponsor_role || p.kit.decider, icon: 'user-check' },
    { label: 'Leads', value: e.leads ? join([e.leads.workshop_1 && `W1 ${e.leads.workshop_1}`, e.leads.workshop_2 && `W2 ${e.leads.workshop_2}`, e.leads.workshop_3 && `W3 ${e.leads.workshop_3}`]) : undefined, icon: 'users' },
  ], 4);
  k.talk(x, s, join([a?.note, `${TERMS.fiveQuestions} set which comes first, personal or process; the play comes from the account's data (the budget used, the commitment unused).`], '\n\n'));
}

function pathCheck(k: Kit, x: Ctx, p: PackData) {
  const a = p.engagement.path_answers ?? {};
  // Nothing known yet: the account plan's "Path first" tile says so, rather than a page of "Not known".
  if (!p.engagement.path && !PATH_QUESTIONS.some((q) => a[q.key] !== undefined)) return;
  const answer = (v?: boolean) => (v === true ? 'Yes' : v === false ? 'No' : 'Not known');
  const suggestion = suggestedPath(a);
  tableSlides(k, x, {
    eyebrow: 'Account plan (internal)', title: `Which path first: ${TERMS.fiveQuestions.charAt(0).toLowerCase()}${TERMS.fiveQuestions.slice(1)}`,
    sub: suggestion ? `The answers point to the ${suggestion} path first${p.engagement.path && p.engagement.path !== suggestion ? `; the account team chose ${p.engagement.path}` : ''}.` : 'The answers do not settle it yet: the account team decides.',
    cols: [{ label: 'Question', w: 6.6, bold: true }, { label: 'Answer', w: 1.8 }, { label: 'Points to', w: k.CW - 8.4 }],
    rows: PATH_QUESTIONS.map((q) => [q.text, answer(a[q.key]), a[q.key] === true ? `${q.points} path` : '—']),
    pages: 1, grow: 13,
  });
}

function timeline(k: Kit, x: Ctx, p: PackData) {
  const d = p.engagement.dates ?? {};
  const stops: [string, string | undefined][] = [
    ['Sponsor call', d.sponsor_call], ['Workshop 1: discovery', d.workshop_1 ?? p.engagement.planned_date], ['Workshop 2: build', d.workshop_2],
    ['Workshop 3: FinOps', d.workshop_3], ['Pilot starts', d.pilot_start ?? (p.pilotDraft ? undefined : p.pilot?.start)], ['Readout', d.readout ?? (p.pilotDraft ? undefined : p.pilot?.readout)],
  ];
  // No date agreed yet: no slide of "To agree" (the dates are set when the account team plans the engagement).
  if (!stops.some(([, date]) => date)) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, 'Account plan (internal)', 'Target dates');
  const tx = k.M + 0.6, tw = k.CW - 1.2, ty = top + 1.6, step = tw / (stops.length - 1);
  s.addShape(x.pptx.ShapeType.roundRect, { x: tx, y: ty - 0.05, w: tw, h: 0.1, rectRadius: 0.05, fill: { color: k.C.track }, line: { color: k.C.track, width: 0 } });
  stops.forEach(([label, date], i) => {
    const mx = tx + i * step;
    k.disc(x, s, mx, ty, 0.34, date ? C.action : C.line);
    k.txt(s, label, { x: mx - 1.0, y: ty - 0.9, w: 2.0, h: 0.5, size: 12, bold: true, color: k.C.navy, align: 'center', valign: 'bottom' });
    k.txt(s, date ? dayText(x, date) : 'To agree', { x: mx - 1.0, y: ty + 0.3, w: 2.0, h: 0.3, size: 11, italic: !date, color: date ? k.C.body : AMBER, align: 'center' });
  });
  k.talk(x, s, 'Working back from the pilot: Workshop 2 within two weeks of Workshop 1, Workshop 3 in parallel, the readout 30 to 90 days after the pilot starts.');
}

function sponsorPrep(k: Kit, x: Ctx, p: PackData) {
  const roles = p.engagement.attendees?.length ? p.engagement.attendees
    : ['The sponsor', `People who do the work (${p.kit.persona || 'the persona'})`, 'The owner of the number', 'IT', 'Security', 'FinOps'];
  blockSlides(k, x, 'Sponsor prep (internal)', 'Our first hunch, to test on the sponsor call', [
    { title: 'Likely KPIs', items: p.kit.kpis.map((c) => ({ text: c.name, sub: join([c.today && `today ${c.today}`, c.goal && `goal ${c.goal}`, c.basis === 'library' ? 'library estimate' : c.basis === 'to_confirm' ? 'to confirm' : 'from their evidence'], ', ') })) },
    { title: 'First hunch at the workflow', items: p.kit.steps.map((st) => ({ text: st.step, sub: st.role })) },
    { title: 'Who must be in the room', items: roles.map((r) => ({ text: r })) },
    ...(p.kit.documents.length ? [{ title: 'Files to ask about (layouts, not contents)', items: p.kit.documents.map((d) => ({ text: d })) }] : []),
  ], { cols: 3, size: 10 });
}

/** The hand-over to the team that runs the work, when the decision is to scale (internal): what they receive and run. */
async function handover(k: Kit, x: Ctx, p: PackData) {
  if (!p.pilot || p.pilotDraft) return;
  const s = k.contentSlide(x);
  const top = k.header(x, s, 'Hand-over (internal)', TERMS.runsIt, 'When the decision is to scale: everything needed to run it without the workshop team.');
  const skills = x.w.skills.filter(pluginSkill);
  const kpis = p.pilot.kpis.slice(0, 3);
  const charter = p.charters[0];
  await tiles(k, x, s, top, [
    { label: 'The plugin and its skills', value: [x.w.plugin ? `Plugin ${x.w.plugin.version}` : undefined, ...skills.slice(0, 3).map((sk) => sk.title)].filter(Boolean).join('\n') || undefined, icon: 'puzzle' },
    { label: 'The KPIs and their owner', value: [...kpis.map((kp) => `${kp.name}: ${kp.baseline ?? '—'} → ${kp.actual ?? kp.target ?? '—'}`), p.pilot.budget_owner_role && `Owner: ${p.pilot.budget_owner_role}`].filter(Boolean).join('\n') || undefined, icon: 'target' },
    { label: 'How it runs', value: [charter?.trigger && `Starts: ${charter.trigger}`, `Run by: ${p.pilot.cohort.user_type} (${p.pilot.cohort.size} in the pilot)`, charter?.checkpoints[0] && `Stops for: ${charter.checkpoints[0]}`].filter(Boolean).join('\n'), icon: 'workflow' },
    { label: 'The next personas', value: p.library.next.slice(0, 3).map((n) => `${n.persona}: ${n.title || n.work}`).join('\n') || undefined, icon: 'rocket' },
  ], 2);
  k.talk(x, s, 'The hand-over note in the output folder carries the detail: the skills and the plugin version, each KPI with its baseline, result and owner, how it runs (trigger, cadence, sources, approvals), open risks and the next personas. Launchpad for the pilot cohort keeps each person finding more work for Cowork.');
}

function sponsorQuestions(k: Kit, x: Ctx, p: PackData) {
  blockSlides(k, x, 'Sponsor prep (internal)', 'Questions for the sponsor call', [
    { items: p.bank.sponsor.map((q, i) => ({ text: `${i + 1}. ${q.text}`, sub: q.listen && `Listen for: ${q.listen}` })) },
  ]);
}

/** Draws one part of a workshop-pack deck; a part whose material is missing draws nothing. */
export async function packPart(k: Kit, x: Ctx, part: PackPart): Promise<void> {
  const p = x.pack;
  if (!p) return;
  const draw: Record<PackPart, () => unknown> = {
    packCover: () => cover(k, x, p), agenda: () => agenda(k, x, x.style === 'build' ? 'build' : 'discovery'), sponsor: () => sponsorSlide(k, x, p), hook: () => hook(k, x),
    metrics: () => metricsSlide(k, x, p), workflow: () => workflowSlide(k, x, p), canvas: () => canvasSlides(k, x, p), options: () => optionsSlide(k, x, p),
    measure: () => measureSlide(k, x, p), readiness: () => readinessSlide(k, x, p), hypothesis: () => hypothesisSlide(k, x, p),
    account: () => accountContext(k, x, p),
    brief: () => brief(k, x, p), charters: () => charters(k, x, p), buildList: () => buildList(k, x, p), tests: () => testsSlide(k, x, p),
    controls: () => controls(k, x, p), finops: () => finops(k, x, p), pilotPlan: () => pilotPlanSlide(k, x, p), checkins: () => checkins(k, x, p),
    results: () => results(k, x, p), use: () => use(k, x, p), phaseTwo: () => phaseTwo(k, x, p), decision: () => decision(k, x, p),
    accountPlan: () => accountPlan(k, x, p), pathCheck: () => pathCheck(k, x, p), timeline: () => timeline(k, x, p),
    sponsorPrep: () => sponsorPrep(k, x, p), sponsorQuestions: () => sponsorQuestions(k, x, p), handover: () => handover(k, x, p),
    agenda1: () => agenda(k, x, 'discovery'), agenda2: () => agenda(k, x, 'build'), pilotBreak: () => pilotBreak(k, x, p),
  };
  const before = x.made.length;
  await draw[part]();
  // The question bank is in the notes of each Workshop 1 section's slide, not on slides of its own: in the discovery deck and the one deck.
  const id = x.style === 'discovery' || x.style === 'executive' ? PART_SECTION[part] : undefined;
  if (id && x.made.length > before) k.talk(x, x.made[before], sectionQuestions(p, id));
}
