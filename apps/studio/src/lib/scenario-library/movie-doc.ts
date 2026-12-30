/**
 * A Word document drawn as the scenario library's movies show it in their Word viewer: its first pages as SVG, laid out from the
 * document itself (styles, paragraphs, runs, bullets, tables with shading and borders, pictures, the header and footer with page
 * numbers) the way LibreOffice lays it out when it prints the file, which is how the library's own movies were made. Text is
 * measured with Calibri's widths, so no browser is needed and the pages look the same on any machine.
 */
import JSZip from 'jszip';
import { svgText } from './movie-sheet';
import { CALIBRI, layoutLines, textWidth, type Line, type Piece } from './movie-text';
import { all, attrOf, kid, kids, nameOf, parseXml, textOf, type XNode } from './movie-xml';

/** How a run is drawn besides its font: colour, lines and the page-number field it stands for. */
type RunData = { color: string; underline: boolean; strike: boolean; field?: 'PAGE' | 'NUMPAGES' };
type Run = { text: string; size: number; bold: boolean; italic: boolean; spacing: number; data: RunData; caps?: boolean };
type Border = { width: number; color: string } | null;
type Para = {
  kind: 'p'; runs: Run[]; image?: { rid: string; w: number; h: number };
  before: number; after: number; line: number; rule: 'auto' | 'exact' | 'atLeast'; jc: string;
  left: number; right: number; first: number; bullet?: { text: string; size: number; color: string; hanging: number };
  shade: string | null; keepNext: boolean; pageBreak: boolean; style: string; contextual: boolean; tabs: { pos: number; align: string }[]; markSize: number;
};
type Cell = { blocks: Block[]; span: number; fill: string | null; borders: Partial<Record<'top' | 'bottom' | 'left' | 'right', Border>>; vAlign: string; vMerge?: string; mar: Partial<Record<'top' | 'bottom' | 'left' | 'right', number>> };
type Row = { cells: Cell[]; height: number; exact: boolean; header: boolean; cantSplit: boolean };
type Table = { kind: 't'; grid: number[]; rows: Row[]; borders: Record<'top' | 'bottom' | 'left' | 'right' | 'insideH' | 'insideV', Border>; mar: { top: number; bottom: number; left: number; right: number }; jc: string; indent: number };
type Block = Para | Table;

/** A document read for drawing: its page, its blocks, its header and footer, and its pictures by relationship id. */
export type Doc = {
  page: { w: number; h: number; top: number; bottom: number; left: number; right: number; header: number; footer: number; titlePg: boolean };
  blocks: Block[];
  header?: Block[]; firstHeader?: Block[]; footer?: Block[]; firstFooter?: Block[];
  images: Map<string, { path: string; mime: string }>;
};

const tw = (v: string | undefined, d = 0) => (v === undefined || v === '' ? d : Number(v) / 20);
const on = (el: XNode | undefined) => !!el && !['0', 'false', 'off'].includes(attrOf(el, 'val') ?? '');
const hex = (v: string | undefined, d: string) => (v && /^[0-9A-Fa-f]{6}$/.test(v) ? `#${v.toLowerCase()}` : d);

type RProps = { size?: number; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; color?: string; caps?: boolean; spacing?: number };
type PProps = { before?: number; after?: number; line?: number; rule?: Para['rule']; jc?: string; left?: number; right?: number; first?: number; numId?: string; ilvl?: number; shade?: string | null; keepNext?: boolean; pageBreak?: boolean; contextual?: boolean; tabs?: Para['tabs'] };

function readRPr(rPr: XNode | undefined): RProps {
  if (!rPr) return {};
  const out: RProps = {};
  const sz = attrOf(kid(rPr, 'sz'), 'val');
  if (sz) out.size = Number(sz) / 2;
  if (kid(rPr, 'b')) out.bold = on(kid(rPr, 'b'));
  if (kid(rPr, 'i')) out.italic = on(kid(rPr, 'i'));
  if (kid(rPr, 'u')) out.underline = (attrOf(kid(rPr, 'u'), 'val') ?? 'single') !== 'none';
  if (kid(rPr, 'strike')) out.strike = on(kid(rPr, 'strike'));
  if (kid(rPr, 'caps')) out.caps = on(kid(rPr, 'caps'));
  const color = attrOf(kid(rPr, 'color'), 'val');
  if (color && color !== 'auto') out.color = hex(color, '#000000');
  const spacing = attrOf(kid(rPr, 'spacing'), 'val');
  if (spacing) out.spacing = Number(spacing) / 20;
  return out;
}
function readPPr(pPr: XNode | undefined): PProps {
  if (!pPr) return {};
  const out: PProps = {};
  const sp = kid(pPr, 'spacing');
  if (sp) {
    if (attrOf(sp, 'before') !== undefined) out.before = tw(attrOf(sp, 'before'));
    if (attrOf(sp, 'after') !== undefined) out.after = tw(attrOf(sp, 'after'));
    if (attrOf(sp, 'line') !== undefined) { out.line = Number(attrOf(sp, 'line')); out.rule = (attrOf(sp, 'lineRule') as Para['rule']) ?? 'auto'; }
  }
  const jc = attrOf(kid(pPr, 'jc'), 'val');
  if (jc) out.jc = jc;
  const ind = kid(pPr, 'ind');
  if (ind) {
    if (attrOf(ind, 'left') ?? attrOf(ind, 'start')) out.left = tw(attrOf(ind, 'left') ?? attrOf(ind, 'start'));
    if (attrOf(ind, 'right') ?? attrOf(ind, 'end')) out.right = tw(attrOf(ind, 'right') ?? attrOf(ind, 'end'));
    if (attrOf(ind, 'firstLine')) out.first = tw(attrOf(ind, 'firstLine'));
    if (attrOf(ind, 'hanging')) out.first = -tw(attrOf(ind, 'hanging'));
  }
  const num = kid(pPr, 'numPr');
  if (num) { out.numId = attrOf(kid(num, 'numId'), 'val'); out.ilvl = Number(attrOf(kid(num, 'ilvl'), 'val') ?? 0); }
  const shd = kid(pPr, 'shd');
  if (shd) { const f = attrOf(shd, 'fill'); out.shade = f && f !== 'auto' ? hex(f, '#ffffff') : null; }
  if (kid(pPr, 'keepNext')) out.keepNext = on(kid(pPr, 'keepNext'));
  if (kid(pPr, 'pageBreakBefore')) out.pageBreak = on(kid(pPr, 'pageBreakBefore'));
  if (kid(pPr, 'contextualSpacing')) out.contextual = on(kid(pPr, 'contextualSpacing'));
  const tabs = kids(kid(pPr, 'tabs'), 'tab');
  if (tabs.length) out.tabs = tabs.filter((t) => attrOf(t, 'val') !== 'clear').map((t) => ({ pos: tw(attrOf(t, 'pos')), align: attrOf(t, 'val') ?? 'left' }));
  return out;
}

/** Reads a Word document (a .docx file's bytes) into what the view draws. */
export async function readDocument(bytes: Buffer | Uint8Array): Promise<{ doc: Doc; zip: JSZip }> {
  const zip = await JSZip.loadAsync(bytes);
  const read = async (p: string) => (await zip.file(p)?.async('string')) ?? '';
  const relsOf = async (part: string) => {
    const dir = part.split('/').slice(0, -1).join('/');
    const map = new Map<string, string>();
    for (const r of all(parseXml(await read(`${dir}/_rels/${part.split('/').pop()}.rels`)), 'Relationship')) {
      const target = attrOf(r, 'Target') ?? '';
      const segs = target.startsWith('/') ? target.slice(1).split('/') : [...dir.split('/').filter(Boolean), ...target.split('/')];
      const out: string[] = [];
      for (const s of segs) { if (s === '..') out.pop(); else if (s !== '.') out.push(s); }
      map.set(attrOf(r, 'Id') ?? '', out.join('/'));
    }
    return map;
  };
  const docRels = await relsOf('word/document.xml');
  const stylesXml = parseXml(await read('word/styles.xml'));
  const defaults = kid(stylesXml, 'docDefaults');
  const baseR: Required<RProps> = { size: 11, bold: false, italic: false, underline: false, strike: false, color: '#000000', caps: false, spacing: 0, ...readRPr(all(defaults, 'rPr')[0]) } as Required<RProps>;
  const baseP: PProps = { before: 0, after: 0, line: 240, rule: 'auto', jc: 'left', left: 0, right: 0, first: 0, ...readPPr(all(defaults, 'pPr')[0]) };
  const styles = new Map<string, XNode>();
  let defaultPara = 'Normal';
  for (const s of kids(stylesXml, 'style')) {
    const id = attrOf(s, 'styleId') ?? '';
    styles.set(id, s);
    if (attrOf(s, 'type') === 'paragraph' && attrOf(s, 'default') === '1') defaultPara = id;
  }
  const chain = (id: string | undefined): XNode[] => {
    const out: XNode[] = [];
    const seen = new Set<string>();
    while (id && styles.has(id) && !seen.has(id)) { seen.add(id); const s = styles.get(id)!; out.unshift(s); id = attrOf(kid(s, 'basedOn'), 'val'); }
    return out;
  };
  const styleR = (id: string | undefined): RProps => Object.assign({}, ...chain(id).map((s) => readRPr(kid(s, 'rPr'))));
  const styleP = (id: string | undefined): PProps => Object.assign({}, ...chain(id).map((s) => readPPr(kid(s, 'pPr'))));

  // Bullets and numbers: each list's levels, with their indents and the text they show.
  const numbering = parseXml(await read('word/numbering.xml'));
  const abstract = new Map<string, XNode>();
  for (const a of kids(numbering, 'abstractNum')) abstract.set(attrOf(a, 'abstractNumId') ?? '', a);
  const nums = new Map<string, XNode | undefined>();
  for (const n of kids(numbering, 'num')) nums.set(attrOf(n, 'numId') ?? '', abstract.get(attrOf(kid(n, 'abstractNumId'), 'val') ?? ''));
  const counters = new Map<string, number[]>();
  const listItem = (numId: string, ilvl: number) => {
    const lvl = kids(nums.get(numId), 'lvl').find((l) => Number(attrOf(l, 'ilvl') ?? 0) === ilvl);
    if (!lvl) return null;
    const fmt = attrOf(kid(lvl, 'numFmt'), 'val') ?? 'bullet';
    const c = counters.get(numId) ?? [];
    c[ilvl] = (c[ilvl] ?? Number(attrOf(kid(lvl, 'start'), 'val') ?? 1) - 1) + 1;
    c.length = ilvl + 1;
    counters.set(numId, c);
    let text = attrOf(kid(lvl, 'lvlText'), 'val') ?? '•';
    if (fmt === 'bullet') text = /[\uf0b7\uf0a7]|^$/.test(text) ? '•' : text.replace(/\uf0a7/g, '▪');
    else text = text.replace(/%(\d)/g, (_, k: string) => String(c[Number(k) - 1] ?? 1));
    return { text, p: readPPr(kid(lvl, 'pPr')), r: readRPr(kid(lvl, 'rPr')) };
  };

  const paragraph = (p: XNode): Para => {
    const pPr = kid(p, 'pPr');
    const styleId = attrOf(kid(pPr, 'pStyle'), 'val') ?? defaultPara;
    const sp = { ...baseP, ...styleP(styleId), ...readPPr(pPr) };
    // The paragraph mark's size sets the height of an empty paragraph.
    const markSize = { ...baseR, ...styleR(styleId), ...readRPr(kid(pPr, 'rPr')) }.size;
    const runs: Run[] = [];
    let image: Para['image'];
    let field: RunData['field'] | undefined, inResult = false;
    const runOf = (r: XNode, extra: RProps = {}) => {
      const rPr = kid(r, 'rPr');
      const props = { ...baseR, ...styleR(styleId), ...styleR(attrOf(kid(rPr, 'rStyle'), 'val')), ...extra, ...readRPr(rPr) };
      const push = (text: string, f?: RunData['field']) => runs.push({ text: props.caps ? text.toUpperCase() : text, size: props.size, bold: props.bold, italic: props.italic, spacing: props.spacing ?? 0, data: { color: props.color, underline: props.underline, strike: props.strike, field: f } });
      for (const k of kids(r)) {
        const n = nameOf(k);
        if (n === 'fldChar') {
          const type = attrOf(k, 'fldCharType');
          if (type === 'begin') { field = undefined; inResult = false; }
          else if (type === 'separate') inResult = true;
          else if (type === 'end') { field = undefined; inResult = false; }
        } else if (n === 'instrText') {
          const ins = textOf(k).trim().split(/\s+/)[0]?.toUpperCase();
          field = ins === 'PAGE' ? 'PAGE' : ins === 'NUMPAGES' || ins === 'SECTIONPAGES' ? 'NUMPAGES' : undefined;
        } else if (n === 't') { if (field && inResult) push('0', field); else if (!(field && !inResult)) push(textOf(k)); }
        else if (n === 'tab') push('\t');
        else if (n === 'br' || n === 'cr') push(attrOf(k, 'type') === 'page' ? '' : '\n');
        else if (n === 'noBreakHyphen') push('-');
        else if (n === 'drawing') {
          const blip = all(k, 'blip')[0];
          const ext = all(k, 'extent')[0];
          if (blip && ext) image = { rid: attrOf(blip, 'embed') ?? '', w: Number(attrOf(ext, 'cx') ?? 0) / 12700, h: Number(attrOf(ext, 'cy') ?? 0) / 12700 };
        }
      }
    };
    for (const k of kids(p)) {
      const n = nameOf(k);
      if (n === 'r') runOf(k);
      else if (n === 'hyperlink' || n === 'smartTag' || n === 'ins' || n === 'sdt' || n === 'fldSimple') {
        const instr = attrOf(k, 'instr')?.trim().split(/\s+/)[0]?.toUpperCase();
        for (const r of all(k, 'r')) {
          if (instr === 'PAGE' || instr === 'NUMPAGES') { const before = runs.length; runOf(r); for (let i = before; i < runs.length; i++) { runs[i].data.field = instr; runs[i].text = '0'; } }
          else runOf(r);
        }
      }
    }
    // Spaces at the end of a run followed by one set differently are not drawn, as LibreOffice sets the text.
    for (let k = 0; k < runs.length - 1; k++) {
      const a = runs[k], b = runs[k + 1];
      if (/\S/.test(b.text[0] ?? '') && (a.size !== b.size || a.bold !== b.bold || a.italic !== b.italic || a.data.color !== b.data.color)) a.text = a.text.replace(/ +$/, '');
    }
    let bullet: Para['bullet'];
    let left = sp.left ?? 0, first = sp.first ?? 0;
    if (sp.numId && sp.numId !== '0') {
      const item = listItem(sp.numId, sp.ilvl ?? 0);
      if (item) {
        left = readPPr(pPr).left ?? item.p.left ?? left;
        const hanging = -(readPPr(pPr).first ?? item.p.first ?? -18);
        first = -hanging;
        const r0 = runs[0];
        bullet = { text: item.text, size: item.r.size ?? r0?.size ?? baseR.size, color: item.r.color ?? r0?.data.color ?? baseR.color, hanging };
      }
    }
    return {
      kind: 'p', runs, image, before: sp.before ?? 0, after: sp.after ?? 0, line: sp.line ?? 240, rule: sp.rule ?? 'auto', jc: sp.jc ?? 'left',
      left, right: sp.right ?? 0, first, bullet, shade: sp.shade ?? null, keepNext: !!sp.keepNext, pageBreak: !!sp.pageBreak, style: styleId,
      contextual: !!sp.contextual, tabs: sp.tabs ?? [], markSize,
    };
  };
  const borderOf = (el: XNode | undefined): Border => {
    const v = attrOf(el, 'val');
    if (!el || !v || v === 'nil' || v === 'none') return null;
    return { width: Math.max(0.25, Number(attrOf(el, 'sz') ?? 4) / 8), color: hex(attrOf(el, 'color'), '#000000') };
  };
  const table = (t: XNode): Table => {
    const tblPr = kid(t, 'tblPr');
    const styleTbl = chain(attrOf(kid(tblPr, 'tblStyle'), 'val')).map((s) => kid(s, 'tblPr'));
    const pick = (name: string) => kid(tblPr, name) ?? styleTbl.map((x) => kid(x, name)).filter(Boolean).pop();
    const b = pick('tblBorders');
    const m = pick('tblCellMar');
    const mar = { top: tw(attrOf(kid(m, 'top'), 'w'), 0), bottom: tw(attrOf(kid(m, 'bottom'), 'w'), 0), left: tw(attrOf(kid(m, 'left') ?? kid(m, 'start'), 'w'), 5.4), right: tw(attrOf(kid(m, 'right') ?? kid(m, 'end'), 'w'), 5.4) };
    const grid = kids(kid(t, 'tblGrid'), 'gridCol').map((g) => tw(attrOf(g, 'w')));
    const rows: Row[] = kids(t, 'tr').map((tr) => {
      const trPr = kid(tr, 'trPr');
      const hr = kid(trPr, 'trHeight');
      return {
        height: tw(attrOf(hr, 'val')), exact: attrOf(hr, 'hRule') === 'exact', header: on(kid(trPr, 'tblHeader')), cantSplit: on(kid(trPr, 'cantSplit')),
        cells: kids(tr, 'tc').map((tc) => {
          const tcPr = kid(tc, 'tcPr');
          const tb = kid(tcPr, 'tcBorders');
          const borders: Cell['borders'] = {};
          for (const side of ['top', 'bottom', 'left', 'right'] as const) {
            const el = kid(tb, side) ?? kid(tb, side === 'left' ? 'start' : side === 'right' ? 'end' : side);
            if (el) borders[side] = borderOf(el);
          }
          const fill = attrOf(kid(tcPr, 'shd'), 'fill');
          const tm = kid(tcPr, 'tcMar');
          const cm: Cell['mar'] = {};
          for (const side of ['top', 'bottom', 'left', 'right'] as const) { const el = kid(tm, side); if (el) cm[side] = tw(attrOf(el, 'w')); }
          return {
            blocks: blocksOf(tc), span: Number(attrOf(kid(tcPr, 'gridSpan'), 'val') ?? 1), fill: fill && fill !== 'auto' ? hex(fill, '#ffffff') : null,
            borders, vAlign: attrOf(kid(tcPr, 'vAlign'), 'val') ?? 'top', vMerge: kid(tcPr, 'vMerge') ? attrOf(kid(tcPr, 'vMerge'), 'val') ?? 'continue' : undefined, mar: cm,
          };
        }),
      };
    });
    const bs = (n: string) => borderOf(kid(b, n) ?? kid(b, n === 'left' ? 'start' : n === 'right' ? 'end' : n));
    return {
      kind: 't', grid, rows, mar, jc: attrOf(kid(tblPr, 'jc'), 'val') ?? 'left', indent: tw(attrOf(kid(tblPr, 'tblInd'), 'w')),
      borders: { top: bs('top'), bottom: bs('bottom'), left: bs('left'), right: bs('right'), insideH: bs('insideH'), insideV: bs('insideV') },
    };
  };
  function blocksOf(parent: XNode | undefined): Block[] {
    const out: Block[] = [];
    for (const k of kids(parent)) {
      const n = nameOf(k);
      if (n === 'p') out.push(paragraph(k));
      else if (n === 'tbl') out.push(table(k));
      else if (n === 'sdt') out.push(...blocksOf(kid(k, 'sdtContent')));
    }
    return out;
  }
  const docXml = parseXml(await read('word/document.xml'));
  const body = kid(docXml, 'body');
  const sect = all(body, 'sectPr').pop();
  const pgSz = kid(sect, 'pgSz'), pgMar = kid(sect, 'pgMar');
  const page = {
    w: tw(attrOf(pgSz, 'w'), 595.3), h: tw(attrOf(pgSz, 'h'), 841.9), top: tw(attrOf(pgMar, 'top'), 72), bottom: tw(attrOf(pgMar, 'bottom'), 72),
    left: tw(attrOf(pgMar, 'left'), 72), right: tw(attrOf(pgMar, 'right'), 72), header: tw(attrOf(pgMar, 'header'), 36), footer: tw(attrOf(pgMar, 'footer'), 36), titlePg: on(kid(sect, 'titlePg')),
  };
  const part = async (ref: XNode | undefined) => {
    const target = ref ? docRels.get(attrOf(ref, 'id') ?? '') : undefined;
    return target ? blocksOf(parseXml(await read(target))) : undefined;
  };
  const refs = (name: string, type: string) => kids(sect, name).find((r) => (attrOf(r, 'type') ?? 'default') === type);
  const images = new Map<string, { path: string; mime: string }>();
  for (const [id, target] of docRels) if (/\.(png|jpe?g|gif)$/i.test(target)) images.set(id, { path: target, mime: /\.jpe?g$/i.test(target) ? 'image/jpeg' : /\.gif$/i.test(target) ? 'image/gif' : 'image/png' });
  const doc: Doc = {
    page, blocks: blocksOf(body), images,
    header: await part(refs('headerReference', 'default')), firstHeader: await part(refs('headerReference', 'first')),
    footer: await part(refs('footerReference', 'default')), firstFooter: await part(refs('footerReference', 'first')),
  };
  return { doc, zip };
}

// ---------------------------------------------------------------------------------------------------------------
// Layout

type Draw = { y: number; h: number; svg: string };
const n1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** The lines of a paragraph in a width, with the height of each and where its text starts; page-number fields show the page's numbers. */
function paraLines(p: Para, width: number, page = { n: 1, total: 1 }): { lines: (Line<RunData> & { h: number; x0: number })[] } {
  const pieces: Piece<RunData>[] = p.runs.filter((r) => r.text).map((r) => ({
    text: r.data.field ? String(r.data.field === 'PAGE' ? page.n : page.total) : r.text,
    style: { size: r.size, bold: r.bold, italic: r.italic, spacing: r.spacing || undefined }, data: r.data,
  }));
  const firstW = width - p.left - p.right - (p.first > 0 ? p.first : 0);
  const restW = width - p.left - p.right;
  let lines = pieces.length ? layoutLines(pieces, firstW) : [];
  // Lines after the first may be wider (a first-line indent) or narrower (a hanging one): lay the rest out again in their width.
  if (lines.length > 1 && Math.abs(firstW - restW) > 0.5) {
    const firstText = lines[0].pieces.map((x) => x.text).join('');
    let used = 0;
    const rest: Piece<RunData>[] = [];
    for (const pc of pieces) {
      if (used >= firstText.length) { rest.push(pc); continue; }
      const take = Math.min(pc.text.length, firstText.length - used);
      used += take;
      const left = pc.text.slice(take).replace(/^\s+/, '');
      if (left) rest.push({ ...pc, text: left });
    }
    lines = [lines[0], ...layoutLines(rest, restW)];
  }
  if (!lines.length) {
    const size = p.markSize;
    lines = [{ pieces: [], width: 0, ascent: size * CALIBRI.ascent, descent: size * CALIBRI.descent }];
  }
  return {
    lines: lines.map((l, i) => {
      const natural = l.ascent + l.descent;
      const h = p.rule === 'exact' ? p.line / 20 : p.rule === 'atLeast' ? Math.max(p.line / 20, natural) : natural * (p.line / 240);
      const indent = p.left + (i === 0 ? p.first : 0);
      return { ...l, h, x0: indent };
    }),
  };
}

/** The markup of one laid-out line of a paragraph, its baseline at y, in a box from x to x + width. */
function drawLine(p: Para, line: Line<RunData> & { x0: number }, x: number, width: number, y: number, last: boolean): string {
  const out: string[] = [];
  const avail = width - line.x0 - p.right;
  // Tabs: the text after a right tab ends at the stop; after a left tab it starts at the next stop.
  const segments: { pieces: typeof line.pieces; width: number }[] = [{ pieces: [], width: 0 }];
  for (const pc of line.pieces) {
    const parts = pc.text.split('\t');
    parts.forEach((t, k) => {
      if (k > 0) segments.push({ pieces: [], width: 0 });
      if (!t) return;
      const w = textWidth(t, pc.style);
      const seg = segments[segments.length - 1];
      seg.pieces.push({ ...pc, text: t, width: w, x: seg.width });
      seg.width += w;
    });
  }
  let cx = x + line.x0;
  const total = line.width;
  if (segments.length === 1) {
    if (p.jc === 'center') cx += (avail - total) / 2;
    else if (p.jc === 'right' || p.jc === 'end') cx += avail - total;
  }
  segments.forEach((seg, k) => {
    if (k > 0) {
      const stop = p.tabs.find((t) => x + t.pos > cx + 0.5) ?? { pos: Math.ceil((cx - x + 0.5) / 36) * 36, align: 'left' };
      cx = stop.align === 'right' || stop.align === 'end' ? x + stop.pos - seg.width : stop.align === 'center' ? x + stop.pos - seg.width / 2 : x + stop.pos;
    }
    // Justified lines (not the last of the paragraph) spread their spaces to fill the width.
    const gaps = p.jc === 'both' && !last && segments.length === 1 ? (seg.pieces.map((pc) => pc.text).join('').trimEnd().match(/ /g) ?? []).length : 0;
    const extra = gaps ? (avail - total) / gaps : 0;
    let px = cx;
    for (const pc of seg.pieces) {
      const text = pc.text;
      const words = extra ? text.split(/(?<= )/) : [text];
      for (const word of words) {
        const ww = textWidth(word, pc.style);
        const lead = word.length - word.trimStart().length;
        const trimmed = word.trim();
        if (trimmed) {
          const off = lead ? textWidth(word.slice(0, lead), pc.style) : 0;
          const w = textWidth(trimmed, pc.style);
          out.push(svgText(px + off, y, trimmed, { ...pc.style, color: pc.data.color }, w));
          if (pc.data.underline) out.push(`<path d="M${n1(px + off)} ${n1(y + pc.style.size * 0.12)}h${n1(w)}" stroke="${pc.data.color}" stroke-width="${n1(Math.max(0.5, pc.style.size * 0.06))}"/>`);
          if (pc.data.strike) out.push(`<path d="M${n1(px + off)} ${n1(y - pc.style.size * 0.28)}h${n1(w)}" stroke="${pc.data.color}" stroke-width="${n1(Math.max(0.5, pc.style.size * 0.06))}"/>`);
        }
        px += ww + (extra && word.endsWith(' ') ? extra : 0);
      }
    }
    cx = px;
  });
  return out.join('');
}

/** A picture placed for drawing: its relationship id and box, in points. */
type PicturePlace = { rid: string; x: number; y: number; w: number; h: number };

type Ctx = {
  pages: Draw[][]; pics: PicturePlace[][]; y: number; page: number; width: number; x: number; top: number; bottom: number; total: number;
  prevStyle?: string; prevAfter: number;
};

/** The height a block needs when laid out in a width (a table's rows and its cells' paragraphs included). */
function blockHeight(b: Block, width: number): number {
  if (b.kind === 'p') {
    if (b.image) return b.before + b.after + b.image.h;
    return b.before + b.after + paraLines(b, width).lines.reduce((s, l) => s + l.h, 0);
  }
  return tableRows(b, width).reduce((s, r) => s + r.h, 0);
}

/** A table's rows measured: each row's height and its cells' boxes. */
function tableRows(t: Table, width: number) {
  const total = t.grid.reduce((s, g) => s + g, 0) || width;
  const scale = total > width * 1.05 ? width / total : 1;
  const grid = t.grid.map((g) => g * scale);
  return t.rows.map((row) => {
    let col = 0;
    const cells = row.cells.map((c) => {
      const x = grid.slice(0, col).reduce((s, g) => s + g, 0);
      const w = grid.slice(col, col + c.span).reduce((s, g) => s + g, 0) || width / Math.max(1, row.cells.length);
      col += c.span;
      const mar = { top: c.mar.top ?? t.mar.top, bottom: c.mar.bottom ?? t.mar.bottom, left: c.mar.left ?? t.mar.left, right: c.mar.right ?? t.mar.right };
      const inner = w - mar.left - mar.right;
      // The space after a cell's last paragraph is not added, as LibreOffice lays out a table cell.
      let h = c.blocks.reduce((s, b) => s + blockHeight(b, inner), 0);
      const last = c.blocks[c.blocks.length - 1];
      if (last?.kind === 'p') h -= last.after;
      return { cell: c, x, w, mar, contentH: h, startCol: col - c.span };
    });
    const need = Math.max(0, ...cells.map((c) => c.contentH + c.mar.top + c.mar.bottom));
    const h = row.exact ? row.height : Math.max(row.height, need);
    return { row, cells, h };
  });
}

/** Lays out blocks from the current position, moving to a new page when one is full. */
function flow(blocks: Block[], ctx: Ctx, opts: { cell?: boolean } = {}): void {
  blocks.forEach((b, i) => {
    if (b.kind === 'p') placePara(b, ctx, blocks[i + 1], opts.cell ?? false);
    else placeTable(b, ctx);
  });
}

function newPage(ctx: Ctx): void {
  ctx.pages.push([]); ctx.pics.push([]);
  ctx.page++; ctx.y = ctx.top; ctx.prevStyle = undefined; ctx.prevAfter = 0;
}

function placePara(p: Para, ctx: Ctx, next: Block | undefined, inCell: boolean): void {
  if (p.pageBreak && ctx.y > ctx.top + 1 && !inCell) newPage(ctx);
  const sameStyle = p.contextual && ctx.prevStyle === p.style;
  let before = sameStyle ? 0 : p.before;
  if (ctx.y <= ctx.top + 0.01 && !inCell) before = Math.min(before, p.before);
  const after = p.contextual && next?.kind === 'p' && next.style === p.style ? 0 : p.after;
  ctx.y += before;
  if (p.image) {
    if (!inCell && ctx.y + p.image.h > ctx.bottom && ctx.y > ctx.top + 1) newPage(ctx);
    const avail = ctx.width - p.left - p.right;
    const ix = ctx.x + p.left + (p.jc === 'center' ? (avail - p.image.w) / 2 : p.jc === 'right' ? avail - p.image.w : 0);
    ctx.pics[ctx.pics.length - 1].push({ rid: p.image.rid, x: ix, y: ctx.y, w: p.image.w, h: p.image.h });
    ctx.y += p.image.h + after;
    ctx.prevStyle = p.style; ctx.prevAfter = after;
    return;
  }
  const { lines } = paraLines(p, ctx.width, { n: ctx.page, total: ctx.total });
  // A paragraph that keeps with the next starts a new page when it and the next one's first line do not fit.
  if (!inCell && p.keepNext && next) {
    const own = lines.reduce((s, l) => s + l.h, 0) + after;
    const nextFirst = next.kind === 'p' ? (next.image ? next.image.h : paraLines(next, ctx.width).lines[0]?.h ?? 0) + next.before : (tableRows(next, ctx.width)[0]?.h ?? 0) + (tableRows(next, ctx.width)[1]?.h ?? 0);
    if (ctx.y + own + nextFirst > ctx.bottom && ctx.y > ctx.top + 1) { newPage(ctx); }
  }
  lines.forEach((line, i) => {
    if (!inCell && ctx.y + line.h > ctx.bottom + 0.5 && ctx.y > ctx.top + 1) newPage(ctx);
    const yBase = ctx.y + line.ascent;
    let svg = drawLine(p, line, ctx.x, ctx.width, yBase, i === lines.length - 1);
    if (i === 0 && p.bullet) {
      const bw = textWidth(p.bullet.text, { size: p.bullet.size });
      svg += svgText(ctx.x + p.left - p.bullet.hanging, yBase, p.bullet.text, { size: p.bullet.size, color: p.bullet.color }, bw);
    }
    if (p.shade) svg = `<rect x="${n1(ctx.x + p.left)}" y="${n1(ctx.y)}" width="${n1(ctx.width - p.left - p.right)}" height="${n1(line.h)}" fill="${p.shade}"/>${svg}`;
    ctx.pages[ctx.pages.length - 1].push({ y: ctx.y, h: line.h, svg });
    ctx.y += line.h;
  });
  ctx.y += after;
  ctx.prevStyle = p.style; ctx.prevAfter = after;
}

function placeTable(t: Table, ctx: Ctx): void {
  const rows = tableRows(t, ctx.width);
  const width = rows[0]?.cells.reduce((s, c) => s + c.w, 0) ?? ctx.width;
  const tx = ctx.x + t.indent + (t.jc === 'center' ? (ctx.width - width) / 2 : t.jc === 'right' ? ctx.width - width : 0);
  const headers = rows.filter((r) => r.row.header);
  const drawRow = (r: (typeof rows)[number], first: boolean, last: boolean) => {
    const y0 = ctx.y;
    const parts: string[] = [];
    const lines: string[] = [];
    r.cells.forEach((c, ci) => {
      const x = tx + c.x;
      if (c.cell.fill) parts.push(`<rect x="${n1(x)}" y="${n1(y0)}" width="${n1(c.w)}" height="${n1(r.h)}" fill="${c.cell.fill}"/>`);
      // Borders: the cell's own, else the table's (outer edges, or the inside lines between cells).
      const side = (s: 'top' | 'bottom' | 'left' | 'right') => {
        if (s in c.cell.borders) return c.cell.borders[s] ?? null;
        if (s === 'top') return first ? t.borders.top : t.borders.insideH;
        if (s === 'bottom') return last ? t.borders.bottom : t.borders.insideH;
        if (s === 'left') return ci === 0 ? t.borders.left : t.borders.insideV;
        return ci === r.cells.length - 1 ? t.borders.right : t.borders.insideV;
      };
      const draw = (b: Border, d: string) => { if (b) lines.push(`<path d="${d}" fill="none" stroke="${b.color}" stroke-width="${n1(b.width)}"/>`); };
      draw(side('top'), `M${n1(x)} ${n1(y0)}L${n1(x + c.w)} ${n1(y0)}`);
      draw(side('bottom'), `M${n1(x)} ${n1(y0 + r.h)}L${n1(x + c.w)} ${n1(y0 + r.h)}`);
      draw(side('left'), `M${n1(x)} ${n1(y0)}L${n1(x)} ${n1(y0 + r.h)}`);
      draw(side('right'), `M${n1(x + c.w)} ${n1(y0)}L${n1(x + c.w)} ${n1(y0 + r.h)}`);
      // The cell's paragraphs, laid out on their own and moved into the cell.
      const inner = c.w - c.mar.left - c.mar.right;
      const sub: Ctx = { pages: [[]], pics: [[]], y: 0, page: ctx.page, width: inner, x: x + c.mar.left, top: 0, bottom: Infinity, total: ctx.total, prevAfter: 0 };
      flow(c.cell.blocks, sub, { cell: true });
      const contentH = sub.y - (c.cell.blocks.at(-1)?.kind === 'p' ? (c.cell.blocks.at(-1) as Para).after : 0);
      const dy = y0 + c.mar.top + (c.cell.vAlign === 'center' ? (r.h - c.mar.top - c.mar.bottom - contentH) / 2 : c.cell.vAlign === 'bottom' ? r.h - c.mar.top - c.mar.bottom - contentH : 0);
      for (const d of sub.pages[0]) parts.push(`<g transform="translate(0 ${n1(dy)})">${d.svg}</g>`);
      for (const pic of sub.pics[0]) ctx.pics[ctx.pics.length - 1].push({ ...pic, y: pic.y + dy });
    });
    ctx.pages[ctx.pages.length - 1].push({ y: y0, h: r.h, svg: parts.join('') + lines.join('') });
    ctx.y += r.h;
  };
  rows.forEach((r, i) => {
    if (ctx.y + r.h > ctx.bottom + 0.5 && ctx.y > ctx.top + 1) {
      newPage(ctx);
      // Header rows repeat at the top of the next page.
      if (!r.row.header) headers.forEach((hr, k) => drawRow(hr, k === 0, false));
    }
    drawRow(r, i === 0 || (ctx.y <= ctx.top + 0.01), i === rows.length - 1);
  });
  ctx.prevStyle = undefined; ctx.prevAfter = 0;
}

/** Lays a document out in pages: each page's markup (without pictures), the pictures it holds, and how many pages there are. */
export function layoutDocument(doc: Doc): { pages: string[]; pictures: PicturePlace[][]; total: number } {
  const pg = doc.page;
  const run = (total: number) => {
    const ctx: Ctx = { pages: [[]], pics: [[]], y: pg.top, page: 1, width: pg.w - pg.left - pg.right, x: pg.left, top: pg.top, bottom: pg.h - pg.bottom, total, prevAfter: 0 };
    flow(doc.blocks, ctx);
    return ctx;
  };
  // Twice: the first pass counts the pages the footer's "Page n of N" needs.
  const total = run(0).pages.length;
  const ctx = run(total);
  const pages = ctx.pages.map((draws, i) => {
    const n = i + 1;
    const header = n === 1 && pg.titlePg ? doc.firstHeader : doc.header;
    const footer = n === 1 && pg.titlePg ? doc.firstFooter : doc.footer;
    const extra: string[] = [];
    if (header?.length) {
      const h: Ctx = { pages: [[]], pics: [[]], y: pg.header, page: n, width: ctx.width, x: pg.left, top: pg.header, bottom: Infinity, total, prevAfter: 0 };
      flow(header, h, { cell: true });
      extra.push(...h.pages[0].map((d) => d.svg));
    }
    if (footer?.length) {
      const height = footer.reduce((s, b) => s + blockHeight(b, ctx.width), 0) - (footer.at(-1)?.kind === 'p' ? (footer.at(-1) as Para).after : 0);
      const f: Ctx = { pages: [[]], pics: [[]], y: pg.h - pg.footer - height, page: n, width: ctx.width, x: pg.left, top: 0, bottom: Infinity, total, prevAfter: 0 };
      flow(footer, f, { cell: true });
      extra.push(...f.pages[0].map((d) => d.svg));
    }
    return [...draws.map((d) => d.svg), ...extra].join('\n');
  });
  return { pages, pictures: ctx.pics, total };
}

/** A picture as the view embeds it: a data URL with its size in pixels. */
export type Picture = { href: string };

/** What the movie needs to show a document: the viewer's markup and how many pages it shows. */
export type DocView = { html: string; pages: number };

/**
 * The document in the Word viewer of the library's movies (the markup of one viewer pane, v-<i>): its first pages as SVG at 640
 * pixels wide, each picture drawn from the data URL the caller gives for it (left out when there is none).
 */
export function docView(doc: Doc, i: number, pictures: Map<string, Picture>, maxPages = 3): DocView {
  const laid = layoutDocument(doc);
  const pg = doc.page;
  const shown = laid.pages.slice(0, maxPages);
  const height = (640 * pg.h) / pg.w;
  const pages = shown.map((svg, k) => {
    const pics = (laid.pictures[k] ?? []).map((p) => {
      const pic = pictures.get(p.rid);
      return pic ? `<image x="${n1(p.x)}" y="${n1(p.y)}" width="${n1(p.w)}" height="${n1(p.h)}" preserveAspectRatio="none" href="${pic.href}"/>` : '';
    }).join('');
    return `<div class="wd-page"><svg class="doc" viewBox="0 0 ${pg.w.toFixed(2)} ${pg.h.toFixed(2)}" width="640" height="${height.toFixed(1)}"><rect width="100%" height="100%" fill="#fff"/>${pics}${svg}</svg></div>`;
  }).join('');
  return { html: `<div id="v-${i}" class="vk" style="position:absolute;inset:0"><div class="wd-canvas"><div class="wd-pages" id="wdpages-${i}">${pages}</div></div></div>`, pages: shown.length };
}
