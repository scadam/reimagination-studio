/**
 * A workbook's opening sheet drawn as the scenario library's movies show it in their Excel viewer: the sheet's cells (values, rich
 * text, fonts, fills, borders, merged cells, wrapping and alignment) and its charts as one SVG at the viewer's 90% zoom, under
 * Excel's column letters and row numbers, with the sheet tabs in their colours. Cells are laid out as LibreOffice lays them out
 * when it prints the sheet, which is how the library's own movies were made, with Calibri's widths so no browser is needed.
 */
import JSZip from 'jszip';
import { attr, esc } from './movie-cards';
import { chartSvg } from './movie-chart';
import { layoutLines, textWidth, type Piece } from './movie-text';
import { all, at, attrOf, kid, kids, parseXml, textOf, type XNode } from './movie-xml';

/** How a cell's text is set: size in points, weight, slant, lines and colour. */
export type CellFont = { size: number; bold: boolean; italic: boolean; underline: boolean; strike: boolean; color: string };
/** One side of a cell's border: its width in points, colour and dash pattern. */
type Side = { width: number; color: string; dash?: string } | null;
/** A cell format: its font, fill, borders, number format and alignment. */
type Xf = { font: CellFont; fill: string | null; left: Side; right: Side; top: Side; bottom: Side; fmt: string; h: string; v: string; wrap: boolean; indent: number };
/** A cell with what it shows: its text in runs, and whether it is a number (numbers align right). */
type Cell = { row: number; col: number; xf: Xf; runs: { text: string; font: CellFont }[]; isNumber: boolean };
/** Where a drawing sits: from one cell corner (plus offsets) to another, in points. */
type Anchor = { x: number; y: number; w: number; h: number; chart?: XNode; image?: { mime: string; data: string } };

/** A sheet read from a workbook: its column widths and row heights in points, cells, merged ranges and drawings. */
export type Sheet = {
  name: string;
  colWidth: (c: number) => number;
  rowHeight: (r: number) => number;
  cells: Map<string, Cell>;
  merges: { r1: number; c1: number; r2: number; c2: number }[];
  anchors: Anchor[];
  maxRow: number;
  maxCol: number;
  firstCol: number;
};
/** A workbook as the viewer needs it: its tabs (name and colour), which one is open, and that sheet. */
export type Workbook = { tabs: { name: string; color: string | null }[]; active: number; sheet: Sheet };

/** Points per Excel character width at the viewer's zoom, and the default widths and heights, as the library's movies measure them. */
const PT_PER_CHAR = 5.549;
const DEFAULT_COL_PT = 48.17;
const DEFAULT_ROW_PT = 15;
/** Pixels per point in the viewer (90% zoom). */
export const XL_SCALE = 1.2;
/** Space between a cell's edge and its text, and per indent level, in points. */
const PAD_X = 1.0, PAD_TOP = 0.9, PAD_BOTTOM = 1.0, INDENT_PT = 7.5;
/** The colour LibreOffice draws a link in. */
const LINK = '#000080';

const key = (r: number, c: number) => `${r}:${c}`;
/** The column letters for a column index from 0 (A). */
export const colName = (i: number): string => (i < 0 ? '' : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
const refOf = (ref: string) => {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref.toUpperCase());
  if (!m) return { r: 0, c: 0 };
  let c = 0;
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
  return { r: Number(m[2]) - 1, c: c - 1 };
};

/** The 64 colours of Excel's legacy palette, by index. */
const INDEXED = ['000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080', '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF',
  '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF', '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
  '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696', '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333'];

/** A theme colour with a tint applied (towards white when positive, towards black when negative). */
function tinted(hex: string, tint: number): string {
  if (!tint) return hex;
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(tint < 0 ? v * (1 + tint) : v + (255 - v) * tint));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Reads a colour element (rgb, theme with tint, or palette index) as #rrggbb, or null when it has none. */
export function colourOf(el: XNode | undefined, theme: string[]): string | null {
  if (!el) return null;
  const rgb = attrOf(el, 'rgb');
  if (rgb && /^[0-9A-Fa-f]{6,8}$/.test(rgb)) return `#${rgb.slice(-6).toLowerCase()}`;
  const th = attrOf(el, 'theme');
  if (th !== undefined) {
    const base = theme[Number(th)] ?? '#000000';
    return tinted(base, Number(attrOf(el, 'tint') ?? 0));
  }
  const ix = attrOf(el, 'indexed');
  if (ix !== undefined) { const n = Number(ix); return n === 64 ? '#000000' : n === 65 ? '#ffffff' : INDEXED[n] ? `#${INDEXED[n].toLowerCase()}` : null; }
  return null;
}

/** The workbook theme's colours in the order cell styles number them (light 1, dark 1, light 2, dark 2, accents, links). */
function themeColours(xml: string): string[] {
  const scheme = all(parseXml(xml), 'clrScheme')[0];
  const get = (name: string) => {
    const el = kid(scheme, name);
    const c = el && (kid(el, 'srgbClr') ?? kid(el, 'sysClr'));
    const v = c ? attrOf(c, 'val') ?? attrOf(c, 'lastClr') : undefined;
    return v ? `#${v.toLowerCase()}` : '#000000';
  };
  return [get('lt1'), get('dk1'), get('lt2'), get('dk2'), ...[1, 2, 3, 4, 5, 6].map((i) => get(`accent${i}`)), get('hlink'), get('folHlink')]
    .map((c, i) => (scheme ? c : ['#ffffff', '#000000', '#e7e6e6', '#44546a', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47', '#0563c1', '#954f72'][i]));
}

const BUILTIN_FORMATS: Record<number, string> = {
  0: 'General', 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??', 14: 'd/m/yyyy',
  15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'd/m/yyyy h:mm', 37: '#,##0 ;(#,##0)',
  38: '#,##0 ;[Red](#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;[Red](#,##0.00)', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mmss.0', 48: '##0.0E+0', 49: '@',
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A number as General shows it: up to 11 significant digits, no trailing zeros. */
function general(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Number.isInteger(n) && Math.abs(n) < 1e11) return String(n);
  const s = Math.abs(n) >= 1e11 || (Math.abs(n) < 1e-9 && n !== 0) ? n.toExponential(5).replace(/\.?0+e/, 'E').replace('e', 'E') : Number(n.toPrecision(11)).toString();
  return s;
}

/** Formats a number with an Excel number format (sections, literals, thousands, decimals, percent, dates); General when unsure. */
export function formatNumber(n: number, format: string): string {
  if (!format || /^general$/i.test(format)) return general(n);
  if (format === '@') return general(n);
  const sections = format.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  let sec = sections[0], value = n;
  if (sections.length > 1 && n < 0) { sec = sections[1]; value = -n; }
  else if (sections.length > 2 && n === 0) sec = sections[2];
  sec = sec.replace(/\[(?:Red|Black|Blue|Green|White|Yellow|Magenta|Cyan|Color\s*\d+)\]/gi, '').replace(/\[[<>=][^\]]*\]/g, '');
  const bare = sec.replace(/"[^"]*"|\\./g, '');
  if (/[dmyhs]/i.test(bare.replace(/\[\$[^\]]*\]/g, '')) && !/[0#?]/.test(bare)) return formatDate(value, sec);
  // Literal pieces: quoted text, escaped characters and currency brackets ([$US$-409] shows US$).
  let out = '';
  const neg = n < 0 && sections.length === 1;
  const pct = (bare.match(/%/g) ?? []).length;
  let v = value * Math.pow(100, pct);
  const numPart = bare.match(/[#0?,.]+(?:E[+-][0#]+)?/)?.[0] ?? '';
  const scaleCommas = (numPart.match(/,+$/)?.[0].length ?? 0);
  v /= Math.pow(1000, scaleCommas);
  const dec = numPart.includes('.') ? (numPart.split('.')[1].replace(/,+$/, '').match(/[0#?]/g) ?? []).length : 0;
  const minDec = numPart.includes('.') ? (numPart.split('.')[1].match(/0/g) ?? []).length : 0;
  const thousands = /[0#?],[0#?]/.test(numPart);
  let digits = Math.abs(v).toFixed(dec);
  if (dec > minDec) digits = digits.replace(new RegExp(`0{1,${dec - minDec}}$`), '').replace(/\.$/, '');
  let [int, frac] = digits.split('.');
  const intZeros = (numPart.split('.')[0].match(/0/g) ?? []).length;
  if (int === '0' && intZeros === 0) int = '';
  int = int.padStart(intZeros, '0');
  if (thousands) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const number = frac ? `${int}.${frac}` : int;
  let placed = false;
  for (const tok of sec.match(/"[^"]*"|\\.|\[\$[^\]]*\]|[#0?,.]+(?:E[+-][0#]+)?|_.|\*.|%|[^"\\[#0?,._*%]+|./g) ?? []) {
    if (tok.startsWith('"')) out += tok.slice(1, -1);
    else if (tok.startsWith('\\')) out += tok.slice(1);
    else if (tok.startsWith('[$')) out += tok.slice(2, -1).split('-')[0];
    else if (/^[#0?,.]/.test(tok)) { if (!placed) { out += number; placed = true; } }
    else if (tok.startsWith('_')) out += ' ';
    else if (tok.startsWith('*')) out += '';
    else out += tok;
  }
  if (!placed) out += number;
  return (neg && Math.abs(v) >= Math.pow(10, -dec) / 2 ? '-' : '') + out;
}

/** A date serial number (1900 system) in a date format. */
function formatDate(serial: number, format: string): string {
  const ms = Math.round((serial - 25569) * 86_400_000);
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return general(serial);
  const Y = d.getUTCFullYear(), M = d.getUTCMonth(), D = d.getUTCDate(), wd = d.getUTCDay(), h = d.getUTCHours(), mi = d.getUTCMinutes(), s = d.getUTCSeconds();
  const ampm = /AM\/PM|A\/P/i.test(format);
  let out = '';
  const toks = format.match(/"[^"]*"|\\.|\[\$[^\]]*\]|yyyy|yy|mmmmm|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|AM\/PM|A\/P|./gi) ?? [];
  toks.forEach((tok, i) => {
    const t = tok.toLowerCase();
    const minute = (t === 'm' || t === 'mm') && (/h/i.test(toks.slice(0, i).join('').slice(-3)) || /^s/i.test(toks.slice(i + 1).find((x) => /[a-z]/i.test(x)) ?? ''));
    if (tok.startsWith('"')) out += tok.slice(1, -1);
    else if (tok.startsWith('\\')) out += tok.slice(1);
    else if (tok.startsWith('[$')) out += '';
    else if (t === 'yyyy') out += String(Y);
    else if (t === 'yy') out += String(Y % 100).padStart(2, '0');
    else if (t === 'mmmmm') out += MONTHS[M][0];
    else if (t === 'mmmm') out += MONTHS[M];
    else if (t === 'mmm') out += MONTHS[M].slice(0, 3);
    else if (t === 'mm') out += minute ? String(mi).padStart(2, '0') : String(M + 1).padStart(2, '0');
    else if (t === 'm') out += minute ? String(mi) : String(M + 1);
    else if (t === 'dddd') out += DAYS[wd];
    else if (t === 'ddd') out += DAYS[wd].slice(0, 3);
    else if (t === 'dd') out += String(D).padStart(2, '0');
    else if (t === 'd') out += String(D);
    else if (t === 'hh') out += String(ampm ? ((h + 11) % 12) + 1 : h).padStart(2, '0');
    else if (t === 'h') out += String(ampm ? ((h + 11) % 12) + 1 : h);
    else if (t === 'ss') out += String(s).padStart(2, '0');
    else if (t === 's') out += String(s);
    else if (t === 'am/pm') out += h < 12 ? 'AM' : 'PM';
    else if (t === 'a/p') out += h < 12 ? 'A' : 'P';
    else out += tok;
  });
  return out;
}

const SIDE_WIDTH: Record<string, number> = { hair: 0.35, thin: 0.7, dotted: 0.7, dashed: 0.7, dashDot: 0.7, dashDotDot: 0.7, medium: 1.5, mediumDashed: 1.5, mediumDashDot: 1.5, mediumDashDotDot: 1.5, slantDashDot: 1.5, thick: 2.5, double: 2 };
const SIDE_DASH: Record<string, string> = { dotted: '0.7 1.4', dashed: '3 1.5', mediumDashed: '4 2', dashDot: '3 1.5 0.7 1.5', mediumDashDot: '4 2 1 2', dashDotDot: '3 1 1 1 1 1', mediumDashDotDot: '4 2 1 2 1 2' };

/** Reads a workbook (an .xlsx file's bytes): its tabs, which one opens, and that sheet with its cells and charts. */
export async function readWorkbook(bytes: Buffer | Uint8Array): Promise<Workbook> {
  const zip = await JSZip.loadAsync(bytes);
  const read = async (p: string) => (await zip.file(p)?.async('string')) ?? '';
  const rels = async (part: string) => {
    const dir = part.split('/').slice(0, -1).join('/');
    const xml = await read(`${dir}/_rels/${part.split('/').pop()}.rels`);
    const map = new Map<string, string>();
    for (const r of all(parseXml(xml), 'Relationship')) {
      const target = attrOf(r, 'Target') ?? '';
      const parts = target.startsWith('/') ? target.slice(1).split('/') : [...dir.split('/').filter(Boolean), ...target.split('/')];
      const out: string[] = [];
      for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }
      map.set(attrOf(r, 'Id') ?? '', out.join('/'));
    }
    return map;
  };
  const theme = themeColours(await read('xl/theme/theme1.xml'));
  const wbXml = parseXml(await read('xl/workbook.xml'));
  const wbRels = await rels('xl/workbook.xml');
  const sheetEls = all(wbXml, 'sheet').filter((s) => attrOf(s, 'state') !== 'hidden' && attrOf(s, 'state') !== 'veryHidden');
  const activeTab = Number(attrOf(all(wbXml, 'workbookView')[0], 'activeTab') ?? 0);
  const files = sheetEls.map((s) => wbRels.get(attrOf(s, 'id') ?? '') ?? '');
  const docs = await Promise.all(files.map(async (f) => parseXml(await read(f))));
  const tabs = sheetEls.map((s, i) => ({ name: attrOf(s, 'name') ?? `Sheet${i + 1}`, color: colourOf(at(docs[i], 'sheetPr/tabColor'), theme) }));
  let active = docs.findIndex((d) => attrOf(at(d, 'sheetViews/sheetView'), 'tabSelected') === '1');
  if (active < 0) active = Math.min(Math.max(0, activeTab), Math.max(0, sheetEls.length - 1));

  // Styles: fonts, fills, borders and the cell formats that combine them.
  const st = parseXml(await read('xl/styles.xml'));
  const fmts = new Map<number, string>(Object.entries(BUILTIN_FORMATS).map(([k, v]) => [Number(k), v]));
  for (const f of all(st, 'numFmt')) fmts.set(Number(attrOf(f, 'numFmtId')), attrOf(f, 'formatCode') ?? 'General');
  const fontOf = (f: XNode | undefined): CellFont => ({
    size: Number(attrOf(kid(f, 'sz'), 'val') ?? 11),
    bold: !!kid(f, 'b') && attrOf(kid(f, 'b'), 'val') !== '0',
    italic: !!kid(f, 'i') && attrOf(kid(f, 'i'), 'val') !== '0',
    underline: !!kid(f, 'u') && attrOf(kid(f, 'u'), 'val') !== 'none',
    strike: !!kid(f, 'strike') && attrOf(kid(f, 'strike'), 'val') !== '0',
    color: colourOf(kid(f, 'color'), theme) ?? '#000000',
  });
  const fonts = kids(kid(st, 'fonts'), 'font').map(fontOf);
  const fills = kids(kid(st, 'fills'), 'fill').map((f) => {
    const p = kid(f, 'patternFill');
    if (!p || (attrOf(p, 'patternType') ?? 'none') === 'none') return null;
    return colourOf(kid(p, 'fgColor'), theme) ?? colourOf(kid(p, 'bgColor'), theme);
  });
  const sideOf = (s: XNode | undefined): Side => {
    const style = attrOf(s, 'style');
    if (!s || !style || style === 'none') return null;
    return { width: SIDE_WIDTH[style] ?? 0.7, color: colourOf(kid(s, 'color'), theme) ?? '#000000', dash: SIDE_DASH[style] };
  };
  const borders = kids(kid(st, 'borders'), 'border').map((b) => ({ left: sideOf(kid(b, 'left')), right: sideOf(kid(b, 'right')), top: sideOf(kid(b, 'top')), bottom: sideOf(kid(b, 'bottom')) }));
  const plainFont = fonts[0] ?? fontOf(undefined);
  const xfs: Xf[] = kids(kid(st, 'cellXfs'), 'xf').map((x) => {
    const al = kid(x, 'alignment');
    const b = borders[Number(attrOf(x, 'borderId') ?? 0)] ?? { left: null, right: null, top: null, bottom: null };
    return {
      font: fonts[Number(attrOf(x, 'fontId') ?? 0)] ?? plainFont, fill: fills[Number(attrOf(x, 'fillId') ?? 0)] ?? null, ...b,
      fmt: fmts.get(Number(attrOf(x, 'numFmtId') ?? 0)) ?? 'General',
      h: attrOf(al, 'horizontal') ?? 'general', v: attrOf(al, 'vertical') ?? 'bottom',
      wrap: attrOf(al, 'wrapText') === '1' || attrOf(al, 'wrapText') === 'true', indent: Number(attrOf(al, 'indent') ?? 0),
    };
  });
  const plainXf: Xf = xfs[0] ?? { font: plainFont, fill: null, left: null, right: null, top: null, bottom: null, fmt: 'General', h: 'general', v: 'bottom', wrap: false, indent: 0 };

  // Shared strings, with their rich text runs.
  const runFont = (rPr: XNode | undefined, base: CellFont): CellFont => {
    if (!rPr) return base;
    const has = (n: string) => !!kid(rPr, n) && attrOf(kid(rPr, n), 'val') !== '0' && attrOf(kid(rPr, n), 'val') !== 'false';
    return {
      size: Number(attrOf(kid(rPr, 'sz'), 'val') ?? base.size), bold: kid(rPr, 'b') ? has('b') : base.bold, italic: kid(rPr, 'i') ? has('i') : base.italic,
      underline: kid(rPr, 'u') ? attrOf(kid(rPr, 'u'), 'val') !== 'none' : base.underline, strike: kid(rPr, 'strike') ? has('strike') : base.strike,
      color: colourOf(kid(rPr, 'color'), theme) ?? base.color,
    };
  };
  type SharedRun = { text: string; rPr?: XNode };
  const shared: SharedRun[][] = kids(parseXml(await read('xl/sharedStrings.xml')), 'si').map((si) => {
    const rs = kids(si, 'r');
    if (!rs.length) return [{ text: textOf(kid(si, 't')) }];
    return rs.map((r) => ({ text: textOf(kid(r, 't')), rPr: kid(r, 'rPr') }));
  });

  // The open sheet.
  const doc = docs[active] ?? parseXml('');
  const file = files[active] ?? '';
  const fmtPr = at(doc, 'sheetFormatPr');
  const defRow = Number(attrOf(fmtPr, 'defaultRowHeight') ?? DEFAULT_ROW_PT);
  const defColChars = attrOf(fmtPr, 'defaultColWidth');
  const defCol = defColChars ? Number(defColChars) * PT_PER_CHAR : DEFAULT_COL_PT;
  const colW = new Map<number, number>();
  for (const c of all(at(doc, 'cols'), 'col')) {
    const w = attrOf(c, 'hidden') === '1' ? 0 : Number(attrOf(c, 'width') ?? 0) * PT_PER_CHAR;
    for (let i = Number(attrOf(c, 'min') ?? 1); i <= Math.min(Number(attrOf(c, 'max') ?? 1), 300); i++) colW.set(i - 1, w);
  }
  const rowH = new Map<number, number>();
  const cells = new Map<string, Cell>();
  // Cells with a hyperlink are drawn as LibreOffice draws a link: navy and underlined.
  const links = new Set<string>();
  for (const l of all(at(doc, 'hyperlinks'), 'hyperlink')) {
    const [a, b] = (attrOf(l, 'ref') ?? '').split(':');
    if (!a) continue;
    const p = refOf(a), q = refOf(b ?? a);
    for (let r = p.r; r <= q.r; r++) for (let c = p.c; c <= q.c; c++) links.add(key(r, c));
  }
  let maxRow = 0, maxCol = 0, firstCol = Infinity;
  for (const row of all(at(doc, 'sheetData'), 'row')) {
    const r = Number(attrOf(row, 'r') ?? 1) - 1;
    if (attrOf(row, 'hidden') === '1') rowH.set(r, 0);
    else if (attrOf(row, 'ht')) rowH.set(r, Number(attrOf(row, 'ht')));
    for (const c of kids(row, 'c')) {
      const { r: rr, c: cc } = refOf(attrOf(c, 'r') ?? 'A1');
      const xf = xfs[Number(attrOf(c, 's') ?? 0)] ?? plainXf;
      const t = attrOf(c, 't') ?? 'n';
      const v = textOf(kid(c, 'v'));
      let runs: Cell['runs'] = [];
      let isNumber = false;
      if (t === 's') runs = (shared[Number(v)] ?? []).map((x) => ({ text: x.text, font: runFont(x.rPr, xf.font) }));
      else if (t === 'inlineStr') {
        const is = kid(c, 'is');
        const rs = kids(is, 'r');
        runs = rs.length ? rs.map((x) => ({ text: textOf(kid(x, 't')), font: runFont(kid(x, 'rPr'), xf.font) })) : [{ text: textOf(kid(is, 't')), font: xf.font }];
      } else if (t === 'b') runs = [{ text: v === '1' ? 'TRUE' : 'FALSE', font: xf.font }];
      else if (t === 'str' || t === 'e') runs = v ? [{ text: v, font: xf.font }] : [];
      else if (v !== '') { isNumber = true; runs = [{ text: formatNumber(Number(v), xf.fmt), font: xf.font }]; }
      if (!runs.some((x) => x.text) && !xf.fill && !xf.left && !xf.right && !xf.top && !xf.bottom) continue;
      // Spaces at the end of a run followed by another are not drawn, as LibreOffice sets rich text.
      for (let k = 0; k < runs.length - 1; k++) if (/\S/.test(runs[k + 1].text[0] ?? '')) runs[k].text = runs[k].text.replace(/ +$/, '');
      if (links.has(key(rr, cc))) runs = runs.map((x) => ({ ...x, font: { ...x.font, color: LINK, underline: true } }));
      cells.set(key(rr, cc), { row: rr, col: cc, xf, runs: runs.filter((x) => x.text), isNumber });
      maxRow = Math.max(maxRow, rr); maxCol = Math.max(maxCol, cc);
      if (runs.some((x) => x.text) || xf.fill) firstCol = Math.min(firstCol, cc);
    }
  }
  const merges = all(at(doc, 'mergeCells'), 'mergeCell').map((m) => {
    const [a, b] = (attrOf(m, 'ref') ?? 'A1:A1').split(':');
    const p = refOf(a), q = refOf(b ?? a);
    return { r1: p.r, c1: p.c, r2: q.r, c2: q.c };
  });
  const colWidth = (c: number) => colW.get(c) ?? defCol;
  // A row without a set height takes the height its largest text needs, as LibreOffice sizes it on opening.
  const autoH = new Map<number, number>();
  for (const cell of cells.values()) {
    if (rowH.has(cell.row) || !cell.runs.length) continue;
    const merged = merges.some((m) => cell.row >= m.r1 && cell.row <= m.r2 && cell.col >= m.c1 && cell.col <= m.c2 && m.r1 !== m.r2);
    if (merged) continue;
    const pieces = cell.runs.map((r) => ({ text: r.text, style: { size: r.font.size, bold: r.font.bold, italic: r.font.italic }, data: 0 }));
    const width = colWidth(cell.col) - 2 * PAD_X;
    const lines = layoutLines(pieces, width, cell.xf.wrap);
    const need = lines.reduce((s, l) => s + l.ascent + l.descent, 0) - (lines[lines.length - 1]?.ascent ?? 0) - (lines[lines.length - 1]?.descent ?? 0)
      + Math.max(...cell.runs.map((r) => r.font.size)) * 1.238;
    autoH.set(cell.row, Math.max(autoH.get(cell.row) ?? defRow, need));
  }
  const rowHeight = (r: number) => rowH.get(r) ?? autoH.get(r) ?? defRow;

  // Drawings: charts (and pictures) anchored to cells.
  const anchors: Anchor[] = [];
  const sheetRels = await rels(file);
  const xAt = (c: number) => { let x = 0; for (let i = 0; i < c; i++) x += colWidth(i); return x; };
  const yAt = (r: number) => { let y = 0; for (let i = 0; i < r; i++) y += rowHeight(i); return y; };
  for (const d of kids(doc, 'drawing')) {
    const part = sheetRels.get(attrOf(d, 'id') ?? '');
    if (!part) continue;
    const drawing = parseXml(await read(part));
    const drawRels = await rels(part);
    for (const a of [...kids(drawing, 'twoCellAnchor'), ...kids(drawing, 'oneCellAnchor'), ...kids(drawing, 'absoluteAnchor')]) {
      const pos = (el: XNode | undefined) => el ? {
        x: xAt(Number(textOf(kid(el, 'col')))) + Number(textOf(kid(el, 'colOff')) || 0) / 12700,
        y: yAt(Number(textOf(kid(el, 'row')))) + Number(textOf(kid(el, 'rowOff')) || 0) / 12700,
      } : null;
      const from = pos(kid(a, 'from')) ?? { x: Number(attrOf(kid(a, 'pos'), 'x') ?? 0) / 12700, y: Number(attrOf(kid(a, 'pos'), 'y') ?? 0) / 12700 };
      const ext = kid(a, 'ext');
      const to = pos(kid(a, 'to')) ?? { x: from.x + Number(attrOf(ext, 'cx') ?? 0) / 12700, y: from.y + Number(attrOf(ext, 'cy') ?? 0) / 12700 };
      const anchor: Anchor = { x: from.x, y: from.y, w: Math.max(0, to.x - from.x), h: Math.max(0, to.y - from.y) };
      const chartRef = all(a, 'chart').find((n) => attrOf(n, 'id'));
      if (chartRef) {
        const chartPart = drawRels.get(attrOf(chartRef, 'id') ?? '');
        if (chartPart) anchor.chart = parseXml(await read(chartPart));
      }
      const blip = all(a, 'blip')[0];
      if (blip && !anchor.chart) {
        const media = drawRels.get(attrOf(blip, 'embed') ?? '');
        const bytes = media ? await zip.file(media)?.async('base64') : undefined;
        if (bytes && media) anchor.image = { mime: /\.jpe?g$/i.test(media) ? 'image/jpeg' : 'image/png', data: bytes };
      }
      if (anchor.chart || anchor.image) {
        anchors.push(anchor);
        maxRow = Math.max(maxRow, Number(textOf(at(a, 'to/row')) || 0));
      }
    }
  }
  return { tabs, active, sheet: { name: tabs[active]?.name ?? '', colWidth, rowHeight, cells, merges, anchors, maxRow, maxCol, firstCol: Number.isFinite(firstCol) ? firstCol : 0 } };
}

const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
const fontClass = (f: { bold?: boolean; italic?: boolean }) => `fc${f.bold ? ' wb' : ''}${f.italic ? ' wi' : ''}`;

/** One SVG text line piece, stretched to its measured width so it lands where it was laid out with any font. */
export function svgText(x: number, y: number, text: string, f: { size: number; bold?: boolean; italic?: boolean; color: string }, width: number): string {
  return `<text x="${n1(x)}" y="${n1(y)}" font-size="${n1(f.size)}" class="${fontClass(f)}" fill="${f.color}" textLength="${n1(width)}" lengthAdjust="spacingAndGlyphs">${esc(text)}</text>`;
}

/** The sheet drawn as SVG (in points): its fills, borders, text and charts, with its size. */
export function sheetSvg(sheet: Sheet): { svg: string; width: number; height: number; xs: number[]; ys: number[] } {
  const lastCol = sheet.maxCol, lastRow = sheet.maxRow;
  const xs = [0], ys = [0];
  for (let c = 0; c <= lastCol + 1; c++) xs.push(xs[c] + sheet.colWidth(c));
  for (let r = 0; r <= lastRow + 1; r++) ys.push(ys[r] + sheet.rowHeight(r));
  const mergeAt = new Map<string, { r1: number; c1: number; r2: number; c2: number }>();
  const inMerge = new Map<string, { r1: number; c1: number; r2: number; c2: number }>();
  const covered = new Set<string>();
  for (const m of sheet.merges) {
    mergeAt.set(key(m.r1, m.c1), m);
    for (let r = m.r1; r <= m.r2; r++) for (let c = m.c1; c <= m.c2; c++) {
      inMerge.set(key(r, c), m);
      if (r !== m.r1 || c !== m.c1) covered.add(key(r, c));
    }
  }
  const fills: string[] = [], lines: string[] = [], texts: string[] = [], extras: string[] = [];

  // Fills, joined into one rectangle where neighbouring cells share a colour.
  const spans = new Map<string, { y: number; h: number; x: number; w: number; color: string }>();
  for (let r = 0; r <= lastRow; r++) {
    let run: { x: number; w: number; color: string } | null = null;
    const end = () => {
      if (!run) return;
      const k = `${n1(run.x)}:${n1(run.w)}:${run.color}`;
      const prev = spans.get(k);
      if (prev && Math.abs(prev.y + prev.h - ys[r]) < 0.01) prev.h += sheet.rowHeight(r);
      else { if (prev) fills.push(rect(prev)); spans.set(k, { y: ys[r], h: sheet.rowHeight(r), ...run }); }
      run = null;
    };
    for (let c = 0; c <= lastCol; c++) {
      const color = sheet.cells.get(key(r, c))?.xf.fill ?? null;
      if (color && run && run.color === color) run.w += sheet.colWidth(c);
      else { end(); if (color) run = { x: xs[c], w: sheet.colWidth(c), color }; }
    }
    end();
    // A span that did not continue into this row is finished.
    for (const [k, s] of spans) if (Math.abs(s.y + s.h - ys[r + 1]) > 0.01) { fills.push(rect(s)); spans.delete(k); }
  }
  for (const s of spans.values()) fills.push(rect(s));

  // Borders, as segments joined along a row or column.
  const segs = new Map<string, { a: number; b: number; fixed: number; vertical: boolean; side: NonNullable<Side> }[]>();
  const addSeg = (vertical: boolean, fixed: number, a: number, b: number, side: Side) => {
    if (!side) return;
    const k = `${vertical ? 'v' : 'h'}:${n1(fixed)}:${side.color}:${side.width}:${side.dash ?? ''}`;
    const list = segs.get(k) ?? [];
    const last = list[list.length - 1];
    if (last && Math.abs(last.b - a) < 0.01) last.b = b;
    else list.push({ a, b, fixed, vertical, side });
    segs.set(k, list);
  };
  // Inside a merged range only its outer edges have borders.
  for (let r = 0; r <= lastRow; r++) for (let c = 0; c <= lastCol; c++) {
    const cell = sheet.cells.get(key(r, c));
    if (!cell) continue;
    const m = inMerge.get(key(r, c));
    if (!m || r === m.r1) addSeg(false, ys[r], xs[c], xs[c + 1], cell.xf.top);
    if (!m || r === m.r2) addSeg(false, ys[r + 1], xs[c], xs[c + 1], cell.xf.bottom);
  }
  for (let c = 0; c <= lastCol; c++) for (let r = 0; r <= lastRow; r++) {
    const cell = sheet.cells.get(key(r, c));
    if (!cell) continue;
    const m = inMerge.get(key(r, c));
    if (!m || c === m.c1) addSeg(true, xs[c], ys[r], ys[r + 1], cell.xf.left);
    if (!m || c === m.c2) addSeg(true, xs[c + 1], ys[r], ys[r + 1], cell.xf.right);
  }
  for (const list of segs.values()) for (const s of list) {
    const d = s.vertical ? `M${n1(s.fixed)} ${n1(s.a)}L${n1(s.fixed)} ${n1(s.b)}` : `M${n1(s.a)} ${n1(s.fixed)}L${n1(s.b)} ${n1(s.fixed)}`;
    lines.push(`<path d="${d}" fill="none" stroke="${s.side.color}" stroke-width="${s.side.width}"${s.side.dash ? ` stroke-dasharray="${s.side.dash}"` : ''}/>`);
  }

  // Text, cell by cell (a merged range's text fills the range).
  const isEmpty = (r: number, c: number) => { const x = sheet.cells.get(key(r, c)); return (!x || !x.runs.length) && !covered.has(key(r, c)) && !mergeAt.has(key(r, c)); };
  for (const cell of sheet.cells.values()) {
    if (!cell.runs.length || covered.has(key(cell.row, cell.col))) continue;
    const m = mergeAt.get(key(cell.row, cell.col));
    const c2 = m ? m.c2 : cell.col, r2 = m ? m.r2 : cell.row;
    let x0 = xs[cell.col], x1 = xs[c2 + 1];
    const y0 = ys[cell.row], y1 = ys[r2 + 1];
    const xf = cell.xf;
    const h = xf.h === 'general' ? (cell.isNumber ? 'right' : 'left') : xf.h;
    // An indent moves text set left or right only, as in Excel.
    const indent = xf.h === 'left' || xf.h === 'right' || xf.h === 'distributed' ? xf.indent * INDENT_PT : 0;
    const pieces: Piece<CellFont>[] = cell.runs.map((r) => ({ text: r.text, style: { size: r.font.size, bold: r.font.bold, italic: r.font.italic }, data: r.font }));
    const wrap = xf.wrap || xf.h === 'justify' || xf.v === 'justify';
    let avail = x1 - x0 - 2 * PAD_X - indent;
    let lines = layoutLines(pieces, avail, wrap);
    if (!wrap && !m) {
      // Text that does not fit runs on into empty neighbours, as far as they go.
      const need = Math.max(...lines.map((l) => l.width));
      if (need > avail && (h === 'left' || h === 'fill')) {
        let c = c2 + 1;
        while (need > avail && c <= lastCol + 12 && isEmpty(cell.row, c)) { x1 += sheet.colWidth(c); avail += sheet.colWidth(c); c++; }
      } else if (need > avail && h === 'right') {
        let c = cell.col - 1;
        while (need > avail && c >= 0 && isEmpty(cell.row, c)) { x0 -= sheet.colWidth(c); avail += sheet.colWidth(c); c--; }
      } else if (need > avail && (h === 'center' || h === 'centerContinuous')) {
        let l = cell.col - 1, r = c2 + 1;
        while (need > avail && ((l >= 0 && isEmpty(cell.row, l)) || (r <= lastCol + 12 && isEmpty(cell.row, r)))) {
          if (l >= 0 && isEmpty(cell.row, l)) { x0 -= sheet.colWidth(l); avail += sheet.colWidth(l); l--; }
          if (r <= lastCol + 12 && isEmpty(cell.row, r)) { x1 += sheet.colWidth(r); avail += sheet.colWidth(r); r++; }
        }
      }
      // What still does not fit is cut, as a neighbour's content would hide it.
      lines = lines.map((l) => (l.width > avail + 0.5 ? cutLine(l, avail) : l));
    }
    const blockH = lines.reduce((s, l) => s + (l.ascent + l.descent), 0);
    let y = xf.v === 'top' ? y0 + PAD_TOP : xf.v === 'center' || xf.v === 'distributed' ? y0 + (y1 - y0 - blockH) / 2 : y1 - PAD_BOTTOM - blockH;
    for (const line of lines) {
      const base = y + line.ascent;
      let lx = h === 'right' ? x1 - PAD_X - line.width : h === 'center' || h === 'centerContinuous' ? x0 + (x1 - x0 - line.width) / 2 : x0 + PAD_X + indent;
      if (h === 'right') lx -= indent;
      for (const p of line.pieces) {
        if (!p.text.trim()) continue;
        const lead = p.text.length - p.text.trimStart().length;
        const text = p.text.trim();
        const off = lead ? textWidth(p.text.slice(0, lead), p.style) : 0;
        const w = textWidth(text, p.style);
        texts.push(svgText(lx + p.x + off, base, text, { ...p.style, color: p.data.color }, w));
        if (p.data.underline) extras.push(`<path d="M${n1(lx + p.x + off)} ${n1(base + p.style.size * 0.1)}h${n1(w)}" stroke="${p.data.color}" stroke-width="${n1(Math.max(0.5, p.style.size * 0.06))}"/>`);
        if (p.data.strike) extras.push(`<path d="M${n1(lx + p.x + off)} ${n1(base - p.style.size * 0.28)}h${n1(w)}" stroke="${p.data.color}" stroke-width="${n1(Math.max(0.5, p.style.size * 0.06))}"/>`);
      }
      y += line.ascent + line.descent;
    }
  }

  // Charts and pictures.
  const drawings = sheet.anchors.map((a) => {
    if (a.chart) return `<g transform="translate(${n1(a.x)} ${n1(a.y)})">${chartSvg(a.chart, a.w, a.h)}</g>`;
    if (a.image) return `<image x="${n1(a.x)}" y="${n1(a.y)}" width="${n1(a.w)}" height="${n1(a.h)}" preserveAspectRatio="none" href="data:${a.image.mime};base64,${a.image.data}"/>`;
    return '';
  });
  const width = xs[lastCol + 1], height = ys[lastRow + 1];
  return { svg: [...fills, ...lines, ...drawings, ...texts, ...extras].join('\n'), width, height, xs, ys };
}

const rect = (s: { x: number; y: number; w: number; h: number; color: string }) => `<rect x="${n1(s.x)}" y="${n1(s.y)}" width="${n1(s.w)}" height="${n1(s.h)}" fill="${s.color}"/>`;

/** A line cut to a width, character by character from its end. */
function cutLine<T>(line: ReturnType<typeof layoutLines<T>>[number], width: number) {
  const pieces = [];
  let x = 0;
  for (const p of line.pieces) {
    if (x + p.width <= width) { pieces.push(p); x += p.width; continue; }
    let text = p.text;
    while (text && x + textWidth(text, p.style) > width) text = text.slice(0, -1);
    if (text) pieces.push({ ...p, text, width: textWidth(text, p.style) });
    break;
  }
  return { ...line, pieces, width: pieces.reduce((s, p) => s + p.width, 0) };
}

/** What the movie needs to show a workbook: the viewer's markup and where its content is, for the camera and the scroll. */
export type SheetView = {
  html: string;
  /** The content's left edge and width in the app's pixels (for the camera's zoom on the sheet). */
  left: number; width: number;
  /** The content's height in pixels, and the two scroll positions the viewer stops at. */
  height: number; scroll: [number, number];
};

/** The viewer's grid on screen: its width (the app less the rail), the row header's width, and the view the rows scroll in. */
const GRID_W = 1232, ROW_HEAD = 34, ROWS_VIEW = 534;

/**
 * The workbook in the Excel viewer of the library's movies (the markup of one viewer pane, v-<i>): the formula bar, the column
 * letters and row numbers sized to the sheet, the sheet as SVG, A1 selected, the tabs in their colours and the status bar.
 */
export function sheetView(wb: Workbook, i: number): SheetView {
  const { svg, width, height, xs, ys } = sheetSvg(wb.sheet);
  const s = XL_SCALE;
  const colPx = (c: number) => wb.sheet.colWidth(c) * s;
  const heads: string[] = [];
  for (let c = 0, x = ROW_HEAD; x < GRID_W; c++) {
    const w = colPx(c);
    heads.push(`<div class="${c === 0 ? 'sel' : ''}" style="left:${x.toFixed(1)}px;width:${w.toFixed(1)}px">${colName(c)}</div>`);
    x += w;
  }
  const contentPx = height * s;
  const rowsPx = contentPx + 740;
  const rows: string[] = [];
  let y = 0, r = 0;
  for (;;) {
    const h = wb.sheet.rowHeight(r) * s;
    if (y + h > rowsPx || r > 2000) break;
    if (h > 0) rows.push(`<div class="${r === 0 ? 'sel' : ''}" style="top:${y.toFixed(1)}px;height:${h.toFixed(1)}px;font-size:${h < 11 ? 8 : 11}px">${r + 1}</div>`);
    y += h; r++;
  }
  const a1w = colPx(0), a1h = wb.sheet.rowHeight(0) * s;
  const tabs = wb.tabs.map((t, k) => `<span class="tab${k === wb.active ? ' on' : ''}">${attr(t.name).replace(/'/g, '&#x27;')}<i class="tc" style="background:${(t.color ?? '#c9d3df').toUpperCase()}"></i></span>`).join('');
  const html = `<div id="v-${i}" class="vk" style="position:absolute;inset:0"><div class="xl-fb"><span class="xl-nb">A1<svg class="i s12" ><use href="#i-cd"/></svg></span><span class="xl-fx">fx</span><span class="xl-fbx"></span></div>`
    + `<div class="xl-grid"><div class="xl-corner"></div><div class="xl-ch">${heads.join('')}</div><div class="xl-rows" id="xlrows-${i}"><div class="xl-rh" style="top:0;height:${Math.round(y)}px">${rows.join('')}</div>`
    + `<svg class="doc" style="position:absolute;left:${ROW_HEAD.toFixed(1)}px;top:0.0px" width="${(width * s).toFixed(1)}" height="${contentPx.toFixed(1)}" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}">${svg}</svg>`
    + `<div class="xl-sel" style="left:${(ROW_HEAD - 1).toFixed(1)}px;top:-1.0px;width:${(a1w + 2).toFixed(1)}px;height:${(a1h + 2).toFixed(1)}px"></div></div></div>`
    + `<div class="xl-tabs"><span class="nav"><svg class="i s14" ><use href="#i-cl"/></svg><svg class="i s14" ><use href="#i-cr"/></svg><svg class="i s14" ><use href="#i-plus"/></svg></span>${tabs}</div>`
    + `<div class="xl-status"><span>Ready</span><span class="z">–<span style="display:inline-block;width:90px;height:2px;background:#bdbdbd;position:relative"><i style="position:absolute;left:40px;top:-5px;width:2px;height:12px;background:#616161"></i></span>+<span>90%</span></span></div></div>`;
  const first = Math.min(wb.sheet.firstCol, wb.sheet.maxCol);
  const left = 48 + ROW_HEAD + xs[first] * s;
  const contentW = (xs[wb.sheet.maxCol + 1] - xs[first]) * s;
  const y2 = Math.max(0, Math.round(contentPx - ROWS_VIEW));
  void ys;
  return { html, left, width: contentW, height: contentPx, scroll: [Math.round(y2 / 2), y2] };
}
