/**
 * Office charts (the chart parts of a workbook or a deck) drawn as SVG, close to how LibreOffice draws them when it prints the file:
 * the chart area, its title and legend, value and category axes with gridlines, and the series as columns or bars (clustered,
 * stacked or 100%), lines, or pie and doughnut slices. The output kit's charts use these; anything else draws as an empty frame.
 */
import { esc } from './movie-cards';
import { layoutLines, textWidth, CALIBRI, type Piece } from './movie-text';
import { all, at, attrOf, kid, kids, textOf, type XNode } from './movie-xml';

type Font = { size: number; bold: boolean; color: string };
type Series = { name: string; values: (number | null)[]; color: string | null; line: string | null; points: Map<number, string> };

const PALETTE = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47', '#264478', '#9e480e', '#636363', '#997300'];
const n1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** A colour from a shape's fill (solidFill with an RGB, or a scheme colour as Office's default palette). */
function fillOf(spPr: XNode | undefined, path = 'solidFill'): string | null | 'none' {
  if (!spPr) return null;
  if (kid(spPr, 'noFill') && path === 'solidFill') return 'none';
  const fill = kid(spPr, path);
  if (!fill) return null;
  const rgb = kid(fill, 'srgbClr');
  if (rgb) return `#${(attrOf(rgb, 'val') ?? '000000').toLowerCase()}`;
  const scheme = attrOf(kid(fill, 'schemeClr'), 'val');
  const map: Record<string, string> = { accent1: PALETTE[0], accent2: PALETTE[1], accent3: PALETTE[2], accent4: PALETTE[3], accent5: PALETTE[4], accent6: PALETTE[5], tx1: '#000000', bg1: '#ffffff', dk1: '#000000', lt1: '#ffffff' };
  return scheme ? map[scheme] ?? null : null;
}
/** The line colour of a shape's outline, or none. */
function lineOf(spPr: XNode | undefined): string | null | 'none' {
  const ln = kid(spPr, 'ln');
  if (!ln) return null;
  if (kid(ln, 'noFill')) return 'none';
  return fillOf(ln) as string | null;
}
/** The default text style of a text body (txPr), in points. */
function fontOf(txPr: XNode | undefined, base: Font): Font {
  const def = all(txPr, 'defRPr')[0];
  if (!def) return base;
  const sz = attrOf(def, 'sz');
  const color = fillOf(def);
  return { size: sz ? Number(sz) / 100 : base.size, bold: attrOf(def, 'b') === '1' ? true : attrOf(def, 'b') === '0' ? false : base.bold, color: typeof color === 'string' && color !== 'none' ? color : base.color };
}
/** A title's runs and their style. */
function titleOf(title: XNode | undefined, base: Font): { text: string; font: Font } | null {
  if (!title) return null;
  const rich = all(title, 'rich')[0];
  if (rich) {
    const runs = all(rich, 'r');
    const text = all(rich, 'p').map((p) => all(p, 't').map(textOf).join('')).join('\n');
    const rPr = runs.length ? kid(runs[0], 'rPr') : undefined;
    let font = fontOf(rich, base);
    if (rPr) {
      const color = fillOf(rPr);
      font = { size: attrOf(rPr, 'sz') ? Number(attrOf(rPr, 'sz')) / 100 : font.size, bold: attrOf(rPr, 'b') === '1' ? true : attrOf(rPr, 'b') === '0' ? false : font.bold, color: typeof color === 'string' && color !== 'none' ? color : font.color };
    }
    return text.trim() ? { text, font } : null;
  }
  const text = all(title, 'v').map(textOf).join(' ');
  return text.trim() ? { text, font: base } : null;
}

/** Numbers or labels from a series' reference cache. */
function cache(el: XNode | undefined): { values: string[]; format: string } {
  const c = el && (all(el, 'numCache')[0] ?? all(el, 'strCache')[0] ?? all(el, 'numLit')[0] ?? all(el, 'strLit')[0]);
  if (!c) return { values: [], format: 'General' };
  const count = Number(attrOf(kid(c, 'ptCount'), 'val') ?? 0);
  const values: string[] = Array.from({ length: count }, () => '');
  for (const pt of kids(c, 'pt')) values[Number(attrOf(pt, 'idx') ?? 0)] = textOf(kid(pt, 'v'));
  return { values, format: textOf(kid(c, 'formatCode')) || 'General' };
}

/** Round axis bounds and a step for values from lo to hi, as spreadsheet charts choose them. */
export function niceAxis(lo: number, hi: number, unit?: number): { min: number; max: number; step: number } {
  if (lo === hi) { hi = lo === 0 ? 1 : lo > 0 ? lo * 1.2 : 0; lo = Math.min(lo, 0); }
  const span = hi - lo;
  let step = unit && unit > 0 ? unit : 0;
  if (!step) {
    // As LibreOffice does: the smallest step of 1, 2 or 5 times a power of ten that needs at most ten of them.
    const raw = span / 10;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag;
    step = (f <= 1 + 1e-9 ? 1 : f <= 2 + 1e-9 ? 2 : f <= 5 + 1e-9 ? 5 : 10) * mag;
  }
  const min = Math.floor(lo / step + 1e-9) * step;
  // An automatic top leaves room above the highest value, as spreadsheet charts do.
  let max = unit ? Math.ceil(hi / step - 1e-9) * step : Math.ceil((hi + 0.05 * span) / step - 1e-9) * step;
  if (unit && max <= hi && hi > 0) max = Math.ceil((hi + 0.05 * span) / step - 1e-9) * step;
  return { min: Math.min(0, min), max: max === min ? min + step : max, step };
}

/** An axis label: a number in the axis's format (thousands separators, a fixed number of decimals, or percent). */
function axisLabel(v: number, format: string): string {
  const pct = format.includes('%');
  const x = pct ? v * 100 : v;
  const dec = format.includes('.') ? (format.split('.')[1].match(/0/g) ?? []).length : Number.isInteger(Math.round(x * 1e6) / 1e6) ? 0 : 1;
  let s = Math.abs(x).toFixed(dec);
  if (/#,##|,0/.test(format) || (format === 'General' && Math.abs(x) >= 10000)) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const pre = format.match(/^"([^"]*)"/)?.[1] ?? format.match(/\[\$([^\]-]*)/)?.[1] ?? '';
  return `${x < 0 ? '-' : ''}${pre}${s}${pct ? '%' : ''}`;
}

const text = (x: number, y: number, s: string, f: Font, anchor: 'start' | 'middle' | 'end' = 'start', extra = '') => {
  const w = textWidth(s, f);
  const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  return `<text x="${n1(left)}" y="${n1(y)}" font-size="${n1(f.size)}" class="fc${f.bold ? ' wb' : ''}" fill="${f.color}" textLength="${n1(w)}" lengthAdjust="spacingAndGlyphs"${extra}>${esc(s)}</text>`;
};

/** Text wrapped to a width and centred on x, its first baseline at y; returns the markup and the height it took. */
function wrapped(x: number, y: number, s: string, f: Font, width: number): { svg: string; height: number } {
  const lines = layoutLines([{ text: s, style: { size: f.size, bold: f.bold }, data: 0 } as Piece<number>], width);
  const lh = f.size * CALIBRI.line;
  return { svg: lines.map((l, i) => text(x, y + i * lh, l.pieces.map((p) => p.text).join('').trim(), f, 'middle')).join(''), height: lines.length * lh };
}

/** A chart (a chartSpace part) drawn in a box of w by h points, as SVG elements from (0, 0). */
export function chartSvg(space: XNode, w: number, h: number): string {
  const out: string[] = [];
  const spaceSp = kid(space, 'spPr');
  const bg = fillOf(spaceSp), border = lineOf(spaceSp);
  out.push(`<rect x="0" y="0" width="${n1(w)}" height="${n1(h)}" fill="${bg && bg !== 'none' ? bg : bg === 'none' ? 'none' : '#ffffff'}"${border && border !== 'none' ? ` stroke="${border}" stroke-width="0.75"` : ''}/>`);
  const chart = kid(space, 'chart');
  // The chart's own text style, which its legend and axes start from.
  const base: Font = fontOf(kid(space, 'txPr'), { size: 9, bold: false, color: '#595959' });
  const plot = kid(chart, 'plotArea');
  if (!plot) return out.join('');
  let top = 7, bottom = h - 7;
  const left0 = 15, right0 = w - 12;

  // Title
  const deleted = attrOf(kid(chart, 'autoTitleDeleted'), 'val') === '1';
  const title = deleted ? null : titleOf(kid(chart, 'title'), { size: 14, bold: true, color: '#595959' });
  if (title) {
    const t = wrapped(w / 2, 10.5 + title.font.size * CALIBRI.ascent, title.text, title.font, w - 20);
    out.push(t.svg);
    top = 10.5 + t.height + 12;
  }

  const groups = kids(plot).filter((k) => /Chart$/.test(k.name.split(':').pop() ?? ''));
  const series: (Series & { kind: string })[] = [];
  let categories: string[] = [];
  for (const g of groups) {
    const kind = (g.name.split(':').pop() ?? '').replace(/Chart$/, '');
    for (const s of kids(g, 'ser')) {
      const sp = kid(s, 'spPr');
      const fill = fillOf(sp);
      const points = new Map<number, string>();
      for (const dp of kids(s, 'dPt')) { const c = fillOf(kid(dp, 'spPr')); if (typeof c === 'string' && c !== 'none') points.set(Number(attrOf(kid(dp, 'idx'), 'val') ?? 0), c); }
      const cats = cache(kid(s, 'cat'));
      if (cats.values.length > categories.length) categories = cats.values;
      series.push({
        kind, name: all(kid(s, 'tx'), 'v').map(textOf).join(' '),
        values: cache(kid(s, 'val')).values.map((v) => (v === '' ? null : Number(v))),
        color: fill === 'none' ? 'none' : fill, line: (lineOf(sp) as string | null), points,
      });
    }
  }
  if (!series.length) return out.join('');
  series.forEach((s, i) => { if (!s.color) s.color = PALETTE[i % PALETTE.length]; });
  const first = groups[0];
  const kind = (first.name.split(':').pop() ?? '').replace(/Chart$/, '');

  // Legend
  const legend = kid(chart, 'legend');
  if (legend) {
    const pos = attrOf(kid(legend, 'legendPos'), 'val') ?? 'r';
    const lf = fontOf(kid(legend, 'txPr'), base);
    const pie = kind === 'pie' || kind === 'doughnut' || kind === 'pie3D';
    const entries = (pie ? categories.map((c, i) => ({ name: c, color: series[0].points.get(i) ?? PALETTE[i % PALETTE.length] })) : series.filter((s) => s.color !== 'none' && s.name).map((s) => ({ name: s.name, color: s.color! })));
    const sw = lf.size * 0.75;
    if (pos === 't' || pos === 'b') {
      const items = entries.map((e) => ({ ...e, w: sw + 4 + textWidth(e.name, lf) }));
      const rowsOf: (typeof items)[] = [[]];
      let rowW = 0;
      for (const it of items) { if (rowW + it.w + 12 > w - 20 && rowsOf[rowsOf.length - 1].length) { rowsOf.push([]); rowW = 0; } rowsOf[rowsOf.length - 1].push(it); rowW += it.w + 12; }
      const lh = lf.size * CALIBRI.line + 2;
      const blockH = rowsOf.length * lh;
      let y = pos === 't' ? top : bottom - blockH;
      for (const row of rowsOf) {
        const total = row.reduce((s, it) => s + it.w, 0) + (row.length - 1) * 12;
        let x = (w - total) / 2;
        for (const it of row) {
          out.push(`<rect x="${n1(x)}" y="${n1(y + (lh - sw) / 2)}" width="${n1(sw)}" height="${n1(sw)}" fill="${it.color}"/>`);
          out.push(text(x + sw + 4, y + (lh - lf.size * CALIBRI.line) / 2 + lf.size * CALIBRI.ascent, it.name, lf));
          x += it.w + 12;
        }
        y += lh;
      }
      if (pos === 't') top += blockH + 10; else bottom -= blockH + 6;
    } else {
      const maxW = Math.min(w * 0.35, Math.max(...entries.map((e) => textWidth(e.name, lf))) + sw + 4);
      const lh = lf.size * CALIBRI.line + 2;
      let y = (top + bottom) / 2 - (entries.length * lh) / 2;
      const x = pos === 'l' ? left0 : right0 - maxW;
      for (const e of entries) {
        out.push(`<rect x="${n1(x)}" y="${n1(y + (lh - sw) / 2)}" width="${n1(sw)}" height="${n1(sw)}" fill="${e.color}"/>`);
        out.push(text(x + sw + 4, y + (lh - lf.size * CALIBRI.line) / 2 + lf.size * CALIBRI.ascent, e.name, lf));
        y += lh;
      }
      if (pos === 'l') return out.join('') + pieOrAxes(left0 + maxW + 10, top, right0, bottom);
      return out.join('') + pieOrAxes(left0, top, right0 - maxW - 10, bottom);
    }
  }
  return out.join('') + pieOrAxes(left0, top, right0, bottom);

  function pieOrAxes(x0: number, y0: number, x1: number, y1: number): string {
    if (kind === 'pie' || kind === 'doughnut' || kind === 'pie3D') return pie(x0, y0, x1, y1);
    return axes(x0, y0, x1, y1);
  }

  function pie(x0: number, y0: number, x1: number, y1: number): string {
    const s = series[0];
    const vals = s.values.map((v) => Math.max(0, v ?? 0));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const r = Math.max(4, Math.min(x1 - x0, y1 - y0) / 2 - 4);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const hole = kind === 'doughnut' ? Number(attrOf(kid(first, 'holeSize'), 'val') ?? 50) / 100 : 0;
    let a = -Math.PI / 2 + (Number(attrOf(kid(first, 'firstSliceAng'), 'val') ?? 0) * Math.PI) / 180;
    const parts: string[] = [];
    vals.forEach((v, i) => {
      if (!v) return;
      const b = a + (v / total) * Math.PI * 2;
      const color = s.points.get(i) ?? PALETTE[i % PALETTE.length];
      const large = b - a > Math.PI ? 1 : 0;
      const p = (ang: number, rr: number) => `${n1(cx + rr * Math.cos(ang))} ${n1(cy + rr * Math.sin(ang))}`;
      if (v === total) parts.push(`<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}" fill="${color}"/>`);
      else if (hole) parts.push(`<path d="M${p(a, r)}A${n1(r)} ${n1(r)} 0 ${large} 1 ${p(b, r)}L${p(b, r * hole)}A${n1(r * hole)} ${n1(r * hole)} 0 ${large} 0 ${p(a, r * hole)}Z" fill="${color}" stroke="#ffffff" stroke-width="0.75"/>`);
      else parts.push(`<path d="M${n1(cx)} ${n1(cy)}L${p(a, r)}A${n1(r)} ${n1(r)} 0 ${large} 1 ${p(b, r)}Z" fill="${color}" stroke="#ffffff" stroke-width="0.75"/>`);
      a = b;
    });
    if (hole && vals.some((v) => v === total)) parts.push(`<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r * hole)}" fill="#ffffff"/>`);
    return parts.join('');
  }

  function axes(x0: number, y0: number, x1: number, y1: number): string {
    const parts: string[] = [];
    const horizontal = attrOf(kid(first, 'barDir'), 'val') === 'bar';
    const grouping = attrOf(kid(first, 'grouping'), 'val') ?? 'clustered';
    const stacked = grouping === 'stacked' || grouping === 'percentStacked';
    const percent = grouping === 'percentStacked';
    const valAx = kids(plot, 'valAx')[0];
    const catAx = kids(plot, 'catAx')[0] ?? kids(plot, 'dateAx')[0];
    const vf = fontOf(kid(valAx, 'txPr'), base);
    const cf = fontOf(kid(catAx, 'txPr'), base);
    const valDeleted = attrOf(kid(valAx, 'delete'), 'val') === '1';
    const catDeleted = attrOf(kid(catAx, 'delete'), 'val') === '1';
    const n = Math.max(categories.length, ...series.map((s) => s.values.length));
    // The value range: each category's stack for stacked charts, every value otherwise.
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) {
      if (stacked) {
        let pos = 0, neg = 0;
        for (const s of series) { const v = s.values[i] ?? 0; if (v >= 0) pos += v; else neg += v; }
        if (percent) { pos = pos ? 1 : 0; neg = neg ? -1 : 0; }
        hi = Math.max(hi, pos); lo = Math.min(lo, neg);
      } else for (const s of series) { const v = s.values[i]; if (v != null) { hi = Math.max(hi, v); lo = Math.min(lo, v); } }
    }
    const scaling = kid(valAx, 'scaling');
    const fixedMin = attrOf(kid(scaling, 'min'), 'val'), fixedMax = attrOf(kid(scaling, 'max'), 'val');
    const unit = Number(attrOf(kid(valAx, 'majorUnit'), 'val') ?? 0) || undefined;
    const axis = niceAxis(fixedMin !== undefined ? Number(fixedMin) : lo, fixedMax !== undefined ? Number(fixedMax) : hi, unit);
    if (fixedMin !== undefined) axis.min = Number(fixedMin);
    if (fixedMax !== undefined) axis.max = Number(fixedMax);
    const fmt = attrOf(kid(valAx, 'numFmt'), 'formatCode') ?? (percent ? '0%' : 'General');
    const ticks: number[] = [];
    for (let v = axis.min; v <= axis.max + axis.step * 1e-6; v += axis.step) ticks.push(Math.round(v / axis.step) * axis.step);
    const labelW = valDeleted ? 0 : Math.max(...ticks.map((t) => textWidth(axisLabel(t, fmt), vf))) + 6;
    const vTitle = titleOf(kid(valAx, 'title'), { size: 10, bold: true, color: '#595959' });
    const cTitle = titleOf(kid(catAx, 'title'), { size: 10, bold: true, color: '#595959' });
    // Space for the category labels: each wraps within its slot.
    const slotPx = horizontal ? 0 : (x1 - x0 - labelW - (vTitle ? vTitle.font.size * 1.6 : 0)) / Math.max(1, n);
    const catLines = categories.map((c) => layoutLines([{ text: c, style: { size: cf.size, bold: cf.bold }, data: 0 } as Piece<number>], horizontal ? (x1 - x0) * 0.3 : Math.max(10, slotPx - 4)));
    const catLH = cf.size * CALIBRI.line;
    const catH = catDeleted ? 0 : horizontal ? 0 : Math.max(1, ...catLines.map((l) => l.length)) * catLH + 5;
    const catW = catDeleted ? 0 : horizontal ? Math.max(...catLines.map((ls) => Math.max(...ls.map((l) => l.width)))) + 6 : 0;
    let px0 = x0 + (horizontal ? catW : labelW) + (vTitle && !horizontal ? vTitle.font.size * 1.6 + 12 : 0) + (cTitle && horizontal ? cTitle.font.size * 1.6 : 0);
    let py1 = y1 - (horizontal ? (valDeleted ? 0 : vf.size * CALIBRI.line + 4) : catH) - (cTitle && !horizontal ? cTitle.font.size * 1.6 : 0) - (vTitle && horizontal ? vTitle.font.size * 1.6 : 0);
    const px1 = x1 - 4, py0 = y0 + 4;
    px0 = Math.min(px0, px1 - 20); py1 = Math.max(py1, py0 + 20);
    const span = axis.max - axis.min || 1;
    const vpos = (v: number) => (horizontal ? px0 + ((v - axis.min) / span) * (px1 - px0) : py1 - ((v - axis.min) / span) * (py1 - py0));
    // Gridlines and value labels.
    const grid = kid(valAx, 'majorGridlines');
    const gridColour = grid ? (lineOf(kid(grid, 'spPr')) as string | null) ?? '#d9d9d9' : null;
    for (const t of ticks) {
      const p = vpos(t);
      if (gridColour && gridColour !== 'none') parts.push(horizontal ? `<path d="M${n1(p)} ${n1(py0)}L${n1(p)} ${n1(py1)}" stroke="${gridColour}" stroke-width="0.75"/>` : `<path d="M${n1(px0)} ${n1(p)}L${n1(px1)} ${n1(p)}" stroke="${gridColour}" stroke-width="0.75"/>`);
      if (!valDeleted) parts.push(horizontal ? text(p, py1 + 3 + vf.size * CALIBRI.ascent, axisLabel(t, fmt), vf, 'middle') : text(px0 - 5, p + vf.size * 0.33, axisLabel(t, fmt), vf, 'end'));
    }
    if (vTitle) {
      if (horizontal) parts.push(text((px0 + px1) / 2, y1 - 2, vTitle.text, vTitle.font, 'middle'));
      else {
        const tw = textWidth(vTitle.text, vTitle.font);
        const tx = x0 + vTitle.font.size * CALIBRI.ascent, ty = (py0 + py1) / 2 + tw / 2;
        parts.push(`<text transform="translate(${n1(tx)} ${n1(ty)}) rotate(-90)" font-size="${n1(vTitle.font.size)}" class="fc${vTitle.font.bold ? ' wb' : ''}" fill="${vTitle.font.color}" textLength="${n1(tw)}" lengthAdjust="spacingAndGlyphs">${esc(vTitle.text)}</text>`);
      }
    }
    // The category axis line and labels.
    const axLine = lineOf(kid(catAx, 'spPr'));
    const zero = vpos(Math.max(axis.min, Math.min(axis.max, 0)));
    if (axLine !== 'none') parts.push(horizontal ? `<path d="M${n1(zero)} ${n1(py0)}L${n1(zero)} ${n1(py1)}" stroke="${axLine ?? '#d9d9d9'}" stroke-width="0.75"/>` : `<path d="M${n1(px0)} ${n1(zero)}L${n1(px1)} ${n1(zero)}" stroke="${axLine ?? '#d9d9d9'}" stroke-width="0.75"/>`);
    const slot = (horizontal ? py1 - py0 : px1 - px0) / Math.max(1, n);
    const reversed = horizontal && attrOf(kid(kid(catAx, 'scaling'), 'orientation'), 'val') !== 'maxMin';
    const slotStart = (i: number) => (horizontal ? (reversed ? py1 - (i + 1) * slot : py0 + i * slot) : px0 + i * slot);
    if (!catDeleted) categories.forEach((_, i) => {
      const lines = catLines[i] ?? [];
      if (horizontal) {
        const mid = slotStart(i) + slot / 2;
        const y = mid - ((lines.length - 1) * catLH) / 2 + cf.size * 0.33;
        lines.forEach((l, k) => parts.push(text(px0 - 5, y + k * catLH, l.pieces.map((p) => p.text).join('').trim(), cf, 'end')));
      } else {
        const mid = slotStart(i) + slot / 2;
        lines.forEach((l, k) => parts.push(text(mid, py1 + 4 + cf.size * CALIBRI.ascent + k * catLH, l.pieces.map((p) => p.text).join('').trim(), cf, 'middle')));
      }
    });
    if (cTitle) parts.push(horizontal ? `<text transform="translate(${n1(x0 + cTitle.font.size)} ${n1((py0 + py1) / 2)}) rotate(-90)" font-size="${n1(cTitle.font.size)}" class="fc" fill="${cTitle.font.color}">${esc(cTitle.text)}</text>` : text((px0 + px1) / 2, y1 - 2, cTitle.text, cTitle.font, 'middle'));
    // Bars and lines.
    const bars = series.filter((s) => s.kind === 'bar' || s.kind === 'bar3D');
    const gap = Number(attrOf(kid(first, 'gapWidth'), 'val') ?? 150) / 100;
    const overlap = stacked ? 1 : Number(attrOf(kid(first, 'overlap'), 'val') ?? 0) / 100;
    const count = stacked ? 1 : Math.max(1, bars.length);
    const bw = slot / (gap + count - overlap * (count - 1));
    const sums = { pos: new Array(n).fill(0), neg: new Array(n).fill(0) };
    const totals = Array.from({ length: n }, (_, i) => bars.reduce((s, b) => s + Math.abs(b.values[i] ?? 0), 0) || 1);
    bars.forEach((s, k) => {
      for (let i = 0; i < n; i++) {
        let v = s.values[i];
        if (v == null) continue;
        if (percent) v = v / totals[i];
        const startV = stacked ? (v >= 0 ? sums.pos[i] : sums.neg[i]) : 0;
        const endV = startV + v;
        if (stacked) { if (v >= 0) sums.pos[i] += v; else sums.neg[i] += v; }
        if (s.color === 'none') continue;
        const off = slotStart(i) + (slot - (bw * count - bw * overlap * (count - 1))) / 2 + (stacked ? 0 : k * bw * (1 - overlap));
        const a = vpos(Math.max(axis.min, Math.min(axis.max, startV))), b = vpos(Math.max(axis.min, Math.min(axis.max, endV)));
        const color = s.points.get(i) ?? s.color ?? PALETTE[k % PALETTE.length];
        parts.push(horizontal
          ? `<rect x="${n1(Math.min(a, b))}" y="${n1(off)}" width="${n1(Math.abs(b - a))}" height="${n1(bw)}" fill="${color}"/>`
          : `<rect x="${n1(off)}" y="${n1(Math.min(a, b))}" width="${n1(bw)}" height="${n1(Math.abs(b - a))}" fill="${color}"/>`);
      }
    });
    const linesOf = series.filter((s) => s.kind === 'line' || s.kind === 'scatter' || s.kind === 'area');
    linesOf.forEach((s, k) => {
      const pts = s.values.map((v, i) => (v == null ? null : [slotStart(i) + slot / 2, vpos(v)] as const)).filter((p): p is readonly [number, number] => !!p);
      if (!pts.length) return;
      const color = s.line && s.line !== 'none' ? s.line : s.color && s.color !== 'none' ? s.color : PALETTE[k % PALETTE.length];
      if (s.kind === 'area') parts.push(`<path d="M${n1(pts[0][0])} ${n1(zero)}${pts.map((p) => `L${n1(p[0])} ${n1(p[1])}`).join('')}L${n1(pts[pts.length - 1][0])} ${n1(zero)}Z" fill="${color}" opacity="0.85"/>`);
      else {
        parts.push(`<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${n1(p[0])} ${n1(p[1])}`).join('')}" fill="none" stroke="${color}" stroke-width="2"/>`);
        for (const p of pts) parts.push(`<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="2.2" fill="${color}"/>`);
      }
    });
    // Data labels where the series asks for its values.
    series.forEach((s) => {
      const g = groups.find((x) => kids(x, 'ser').length && s.kind === (x.name.split(':').pop() ?? '').replace(/Chart$/, ''));
      const showVal = [...all(g, 'dLbls')].some((d) => attrOf(kid(d, 'showVal'), 'val') === '1');
      if (!showVal || s.color === 'none' || stacked) return;
      const k = bars.indexOf(s);
      s.values.forEach((v, i) => {
        if (v == null || k < 0) return;
        const off = slotStart(i) + (slot - (bw * count - bw * overlap * (count - 1))) / 2 + k * bw * (1 - overlap) + bw / 2;
        const p = vpos(v);
        const label = axisLabel(v, fmt);
        parts.push(horizontal ? text(p + 3, off + vf.size * 0.33, label, vf) : text(off, p - 3, label, vf, 'middle'));
      });
    });
    void at;
    return parts.join('');
  }
}
