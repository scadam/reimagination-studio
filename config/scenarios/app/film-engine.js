// The concept film engine: draws one film as live page elements and sets every element for a given moment.
// Generated from the film engine sources by make_film_engine.py; change the sources, not this file.
function createFilm(document, window) {
  // Styles are set one property at a time, which every browser security policy allows.
  const applyStyle = (node, text) => {
    for (const part of String(text).split(';')) {
      const at = part.indexOf(':');
      if (at > 0) node.style.setProperty(part.slice(0, at).trim(), part.slice(at + 1).trim());
    }
  };
  const setHTML = (node, html) => {
    node.innerHTML = String(html).replace(/\sstyle="/g, ' data-film-style="');
    for (const styled of node.querySelectorAll('[data-film-style]')) {
      applyStyle(styled, styled.getAttribute('data-film-style'));
      styled.removeAttribute('data-film-style');
    }
  };
// ===================== lib =====================
const SPEC = window.SPEC;
const root = document.getElementById('root');
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const E = {
  lin: x => x, io: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, out: x => 1 - Math.pow(1 - x, 3), in: x => x * x * x,
  back: x => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }, out4: x => 1 - Math.pow(1 - x, 4)
};
let DIRTY = false; const CACHE = new Map();
function S(el, prop, val) {
  let c = CACHE.get(el); if (!c) { c = new Map(); CACHE.set(el, c); }
  if (c.get(prop) === val) return; c.set(prop, val); DIRTY = true;
  if (prop === 'text') el.textContent = val; else if (prop === 'html') setHTML(el, val); else if (prop === 'class') el.className = val;
  else el.style.setProperty(prop, val);
}
const TR = [], UPD = [], CUES = [], XF = new Map(), SEEN = new Map();
function kf(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * E[b[2] || 'io']((t - a[0]) / (b[0] - a[0])); }
  return keys[keys.length - 1][1];
}
// A(el, prop, keys[, unit]) — prop: o (opacity+visibility), x, y, s, r (transform parts) or any CSS property with a unit
function A(el, prop, keys, unit) {
  if (!el) throw new Error('A: missing element for ' + prop);
  for (let i = 1; i < keys.length; i++) if (keys[i][0] < keys[i - 1][0]) throw new Error('A: keys out of order for ' + prop + ' ' + JSON.stringify(keys));
  let m = SEEN.get(el); if (!m) { m = new Set(); SEEN.set(el, m); } if (m.has(prop)) throw new Error('A: duplicate track ' + prop + ' on .' + el.className); m.add(prop);
  TR.push({ el, prop, keys, unit });
  if ('xysr'.includes(prop) && prop.length === 1 && !XF.has(el)) XF.set(el, { x: 0, y: 0, s: 1, r: 0 });
}
const U = fn => UPD.push(fn);
const cue = (t, name, gain = 0.2, o = {}) => CUES.push(Object.assign({ t: +t.toFixed(3), name, gain }, o));
function el(parent, cls, html, style) { const d = document.createElement('div'); if (cls) d.className = cls; if (html != null) setHTML(d, html); if (style) applyStyle(d, style); parent.appendChild(d); return d; }
const q = (s, r = document) => r.querySelector(s), qa = (s, r = document) => [...r.querySelectorAll(s)];
// show between t0 and t1 with fades
function appear(el, t, d = 0.3) { A(el, 'o', [[t, 0], [t + d, 1, 'out']]); }
function pop(el, t, d = 0.26, s0 = 0.84) { A(el, 'o', [[t, 0], [t + d * 0.55, 1, 'out']]); A(el, 's', [[t, s0], [t + d, 1, 'back']]); }
function rise(el, t, d = 0.32, dy = 18) { A(el, 'o', [[t, 0], [t + d * 0.7, 1, 'out']]); A(el, 'y', [[t, dy], [t + d, 0, 'out']]); }
function typer(elx, text, t0, cps) { const d = text.length / cps; U(t => S(elx, 'text', text.slice(0, clamp(Math.floor((Math.floor((t - t0) * 12 + 0.001) / 12) * cps + 0.0001), 0, text.length)))); return t0 + d; }
function blink(elx, t0, t1) { U(t => S(elx, 'opacity', (t < t0 || t > t1) ? '0' : (Math.floor((t - t0) * 2.2) % 2 ? '0' : '1'))); }
const textW = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; };
const lineCount = e => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].filter(x => x.width > 1).map(x => Math.round(x.top / 4))).size; };
function fitLines(elx, maxPx, minPx, maxLines, meas) { for (let f = maxPx; f >= minPx; f -= 2) { elx.style.fontSize = f + 'px'; if (lineCount(meas || elx) <= maxLines) return f; } return minPx; }
function fitWidth(elx, maxW, maxPx, minPx) { for (let f = maxPx; f >= minPx; f -= 1) { elx.style.fontSize = f + 'px'; if (textW(elx) <= maxW) return f; } return minPx; }
const R = e => { const r = e.getBoundingClientRect(), o = root.getBoundingClientRect(), x = r.left - o.left, y = r.top - o.top; return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2, r: x + r.width, b: y + r.height }; };
window.render = function (t) {
  DIRTY = false;
  for (const tr of TR) {
    const v = kf(tr.keys, t);
    if (tr.prop === 'o') { S(tr.el, 'opacity', v.toFixed(3)); S(tr.el, 'visibility', v <= 0.001 ? 'hidden' : 'visible'); }
    else if (tr.prop.length === 1 && 'xysr'.includes(tr.prop)) XF.get(tr.el)[tr.prop] = v;
    else S(tr.el, tr.prop, (tr.unit === '' ? v.toFixed(4) : v.toFixed(2) + (tr.unit || 'px')));
  }
  for (const [e, x] of XF) S(e, 'transform', `translate(${x.x.toFixed(2)}px,${x.y.toFixed(2)}px) rotate(${x.r.toFixed(2)}deg) scale(${x.s.toFixed(4)})`);
  for (const u of UPD) u(t);
  return DIRTY;
};

// ===================== palette + icons =====================
const PAL = {
  violet: ['#5B5BD6', '#9A4FD0', '#EEEAFE'], blue: ['#2F5BE0', '#1AA3E8', '#E5EFFF'], pink: ['#C2338B', '#F0663A', '#FDE9F2'], teal: ['#0E9F8E', '#1479D1', '#E0F5F1'],
  amber: ['#CF5A12', '#EFA01C', '#FDF0DF'], green: ['#2B9A62', '#12A0A0', '#E3F5EB'], cyan: ['#0A8FB5', '#4062DC', '#E1F2F8'], purple: ['#8747C2', '#D0409C', '#F2E8FB']
};
const P = PAL[SPEC.accent] || PAL.violet;
root.style.setProperty('--a1', P[0]); root.style.setProperty('--a2', P[1]); root.style.setProperty('--tint', P[2]);
const IC = {
  plus: '<path d="M12 5v14M5 12h14"/>', pluscircle: '<circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none"/><path d="M12 7.8v8.4M7.8 12h8.4" stroke="#fff"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', library: '<rect x="4" y="4" width="3.6" height="16" rx="1"/><rect x="9.6" y="4" width="3.6" height="16" rx="1"/><path d="M15.6 6.6l3-.9 3 13.4-3 .9z"/>',
  loop: '<path d="M17 3.5l3 3-3 3"/><path d="M20 6.5H8a4 4 0 0 0-4 4v1"/><path d="M7 20.5l-3-3 3-3"/><path d="M4 17.5h12a4 4 0 0 0 4-4v-1"/>',
  blocks: '<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/><path d="M13 7.5h7M16.5 4v7M4 16.5h7"/>',
  agent: '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M9.5 15l5-6"/>', layers: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 16l8 4 8-4"/>',
  chat: '<path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V16A2.5 2.5 0 0 1 5 13.5z"/>',
  folder: '<path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>', pin: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>',
  panel: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M9.5 5v14"/>', home: '<path d="M4.5 11L12 4.5l7.5 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-3.5v-6h-5v6H6A1.5 1.5 0 0 1 4.5 19z"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>', chev: '<path d="M6 9.5l6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  dots: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h8"/>', up: '<path d="M7 11v9H4.5v-9zM7 11l4-7.5c1.5 0 2.5 1 2.5 2.5V10h4.6a2 2 0 0 1 2 2.4l-1.2 6a2 2 0 0 1-2 1.6H7"/>',
  share: '<path d="M13 5h6v6M19 5l-8 8"/><path d="M17 14v3.5A1.5 1.5 0 0 1 15.5 19h-9A1.5 1.5 0 0 1 5 17.5v-9A1.5 1.5 0 0 1 6.5 7H10"/>',
  comment: '<path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6a2.5 2.5 0 0 1-2.5 2.5H12l-4 3.5V15H7.5A2.5 2.5 0 0 1 5 12.5z"/>',
  pencil: '<path d="M5 19l1-4L16.5 4.5a2 2 0 0 1 3 3L9 18z"/><path d="M14.5 6.5l3 3"/>', arrowup: '<path d="M12 19V5M6 11l6-6 6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  file: '<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M14 3.5V8h4"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"/>', mail: '<rect x="3.5" y="6" width="17" height="12.5" rx="2"/><path d="M4 7.5l8 6 8-6"/>',
  filter: '<path d="M5 7h14M8 12h8M10.5 17h3"/>', grid9: [5, 12, 19].map(y => [5, 12, 19].map(x => `<circle cx="${x}" cy="${y}" r="1.3" fill="currentColor" stroke="none"/>`).join('')).join(''),
  compose: '<rect x="4" y="6.5" width="13" height="13" rx="2.5"/><path d="M11.5 12.5L20 4"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  flag: '<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>', alert: '<path d="M12 4.5l8.5 15h-17z"/><path d="M12 10.5v4M12 17v.4"/>', cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  person: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/>', data: '<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5v11c0 1.7 3.1 3 7 3s7-1.3 7-3v-11M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', min: '<path d="M6 12h12"/>', max: '<rect x="6.5" y="6.5" width="11" height="11" rx="1"/>'
};
const ico = (n, s = 22, c = 'currentColor', w = 1.6, st = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" style="${st}">${IC[n]}</svg>`;
// generic app tiles (letters, not logos)
const APP = {
  word: { c: '#185ABD', l: 'W', label: 'Word document', open: 'Open in Word', ext: 'docx' }, excel: { c: '#107C41', l: 'X', label: 'Excel workbook', open: 'Open in Excel', ext: 'xlsx' },
  ppt: { c: '#C43E1C', l: 'P', label: 'PowerPoint presentation', open: 'Open in PowerPoint', ext: 'pptx' }, page: { c: '#5B6272', l: '', label: 'HTML page', open: 'Share', ext: 'html' },
  mail: { c: '#0F6CBD', l: '', label: 'Email draft', open: '', ext: '' }, data: { c: '#6B7385', l: '', label: 'Data', open: '', ext: '' }, pdf: { c: '#D93F3F', l: 'PDF', label: 'PDF', open: '', ext: 'pdf' },
  chat: { c: '#5B5FC7', l: '', label: 'Chat', open: '', ext: '' }
};
function tile(type, s = 22) {
  const a = APP[type] || APP.word; const r = Math.round(s * 0.24);
  const inner = type === 'page' ? ico('globe', s * 0.66, '#fff', 1.8) : type === 'mail' ? ico('mail', s * 0.66, '#fff', 1.8) : type === 'data' ? ico('data', s * 0.66, '#fff', 1.8) : type === 'chat' ? ico('chat', s * 0.66, '#fff', 1.8)
    : `<span style="font:700 ${Math.round(s * (a.l.length > 1 ? 0.34 : 0.56))}px Noto;line-height:1">${a.l}</span>`;
  return `<span class="tile" style="width:${s}px;height:${s}px;border-radius:${r}px;background:${a.c}">${inner}</span>`;
}
const bars = (ws, h = 12, gap = 16, col = '#E3E5EB') => ws.map(w => `<i class="bar" style="width:${w}%;height:${h}px;margin-top:${gap}px;background:${col}"></i>`).join('');

// ===================== backdrop =====================
const bg = el(root, '', null, 'position:absolute;inset:0');
(function () {
  const v = (SPEC.bg || 0) % 3, t = P[2];
  const g = [`radial-gradient(900px 640px at 12% 8%, ${t} 0%, rgba(255,255,255,0) 70%), radial-gradient(1000px 700px at 92% 96%, ${t} 0%, rgba(255,255,255,0) 68%)`,
  `radial-gradient(1000px 660px at 90% 6%, ${t} 0%, rgba(255,255,255,0) 70%), radial-gradient(900px 700px at 6% 98%, ${t} 0%, rgba(255,255,255,0) 66%)`,
  `radial-gradient(1300px 560px at 50% -6%, ${t} 0%, rgba(255,255,255,0) 72%), radial-gradient(800px 520px at 50% 108%, ${t} 0%, rgba(255,255,255,0) 70%)`][v];
  bg.style.background = g + ', #F7F6F3';
})();

// ===================== Act 1: TODAY =====================
function motif(M, name, bt, L) {
  // bt = four beat times; every motif ends on a red chip (L.late)
  const chip = el(M, 'rchip', ico(name === 'calendar' ? 'flag' : 'clock', 30, '#fff', 2) + esc(L.late), 'right:0;bottom:6px'); pop(chip, bt[3] + 0.25, 0.4);
  cue(bt[3] + 0.3, 'pop', 0.2, { pitch: 0.8 });
  if (name === 'docs') {
    const pg = [0, 1, 2].map(i => el(M, 'card', `<div style="padding:36px 34px">${i === 2 ? `<div style="font:700 23px Noto;margin-bottom:6px">${esc(L.doc)}</div><div style="font:400 15px Noto;color:#8A90A0">${esc(L.docsub)}</div>` : ''}${bars([92, 100, 84, 96, 70, 100, 88, 60, 94, 78].slice(0, i === 2 ? 8 : 10))}</div>`,
      `left:${[30, 150, 280][i]}px;top:${[92, 50, 104][i]}px;width:410px;height:520px;transform-origin:50% 60%`));
    pg.forEach((p, i) => { A(p, 'o', [[bt[0] + i * 0.22, 0], [bt[0] + i * 0.22 + 0.3, 1, 'out']]); A(p, 'y', [[bt[0] + i * 0.22, 60], [bt[0] + i * 0.22 + 0.5, 0, 'out']]); A(p, 'r', [[bt[0], [-7, 4, -1.5][i]], [bt[0] + 1, [-7, 4, -1.5][i]]]); cue(bt[0] + i * 0.22, 'whoosh_fast_swipe', 0.1); });
    [[60, 214, 170], [60, 298, 250], [60, 382, 120]].forEach((m, i) => { const r = el(pg[2], '', null, `position:absolute;left:${m[0] - 26}px;top:${m[1]}px;width:${m[2]}px;height:5px;border-radius:3px;background:#E5484D;transform-origin:0 50%`); A(r, 'o', [[bt[1] + i * 0.25, 0], [bt[1] + i * 0.25 + 0.1, 1]]); A(r, 'width', [[bt[1] + i * 0.25, 0], [bt[1] + i * 0.25 + 0.3, m[2], 'out']]); });
    [[330, 190], [342, 336]].forEach((m, i) => { const c = el(pg[2], '', '?', `position:absolute;left:${m[0]}px;top:${m[1]}px;width:46px;height:46px;border-radius:23px 23px 23px 4px;background:#E5484D;color:#fff;font:700 26px Rubik;line-height:46px;text-align:center`); pop(c, bt[1] + 0.5 + i * 0.3); cue(bt[1] + 0.5 + i * 0.3, 'pop', 0.14, { pitch: 1.1 }); });
    const st = el(M, 'stamp', esc(L.stamp), 'left:300px;top:330px'); A(st, 'o', [[bt[2], 0], [bt[2] + 0.12, 1]]); A(st, 's', [[bt[2], 1.7], [bt[2] + 0.26, 1, 'out']]); A(st, 'r', [[bt[2], -11], [bt[2] + 1, -11]]); cue(bt[2] + 0.2, 'pop', 0.26, { pitch: 0.6 });
  } else if (name === 'sheet') {
    const c = el(M, 'card', '', 'left:10px;top:70px;width:760px;height:500px;overflow:hidden'); rise(c, bt[0], 0.5, 40); cue(bt[0], 'whoosh_fast_swipe', 0.12);
    const cols = L.cols || ['Item', 'Source', 'Check', 'Status'], W = [250, 190, 160, 160];
    el(c, '', cols.map((x, i) => `<span style="display:inline-block;width:${W[i]}px;padding-left:18px">${esc(x)}</span>`).join(''), 'height:56px;line-height:56px;background:#F3F4F7;border-bottom:1px solid #E1E2E8;font:700 19px Noto;color:#4A4F5C;white-space:nowrap');
    const cells = [];
    for (let r = 0; r < 7; r++) {
      const row = el(c, '', '', 'height:62px;border-bottom:1px solid #ECEDF1;display:flex;position:relative'); appear(row, bt[0] + 0.35 + r * 0.12, 0.2);
      W.forEach((w, i) => cells.push({ r, i, e: el(row, '', `<i class="bar" style="width:${[70, 58, 46, 52][i] + ((r * 7 + i * 13) % 24)}%;margin-top:25px"></i>`, `width:${w}px;padding:0 18px;border-right:1px solid #ECEDF1;position:relative`) }));
    }
    const mark = (r, i, t, col, bgc, txt) => { const cc = cells.find(x => x.r === r && x.i === i).e; const m = el(cc, '', esc(txt), `position:absolute;inset:0;background:${bgc};color:${col};font:700 20px Noto;line-height:62px;text-align:center`); A(m, 'o', [[t, 0], [t + 0.18, 1]]); cue(t, 'type_tick', 0.14); };
    mark(1, 2, bt[1], '#96500A', '#FFEFD0', '?'); mark(3, 1, bt[1] + 0.3, '#96500A', '#FFEFD0', '?'); mark(4, 3, bt[1] + 0.6, '#96500A', '#FFEFD0', 'Check'); mark(5, 2, bt[1] + 0.9, '#96500A', '#FFEFD0', '?');
    mark(2, 3, bt[2], '#C22B31', '#FFE1E1', L.err || 'Mismatch'); mark(5, 3, bt[2] + 0.35, '#C22B31', '#FFE1E1', L.err2 || 'Missing'); mark(0, 2, bt[2] + 0.7, '#C22B31', '#FFE1E1', '#REF!');
  } else if (name === 'inbox') {
    const c = el(M, 'card', '', 'left:40px;top:40px;width:690px;height:590px;overflow:hidden'); rise(c, bt[0], 0.5, 40); cue(bt[0], 'whoosh_fast_swipe', 0.12);
    const hd = el(c, '', `<span>${esc(L.box || 'Inbox')}</span><b class="n" style="margin-left:14px;display:inline-block;min-width:54px;height:36px;border-radius:18px;background:#1B1F2A;color:#fff;font:700 19px Noto;line-height:36px;text-align:center;padding:0 12px;vertical-align:3px"></b>`, 'height:76px;line-height:76px;padding-left:28px;font:700 26px Noto;border-bottom:1px solid #E1E2E8');
    const n = q('.n', hd), N = L.counts || [12, 37, 64, 88]; U(t => { S(n, 'text', String(t < bt[1] ? N[0] : t < bt[1] + 0.9 ? Math.round(N[0] + (N[1] - N[0]) * clamp((t - bt[1]) / 0.9)) : t < bt[2] ? N[1] : t < bt[2] + 0.9 ? Math.round(N[1] + (N[2] - N[1]) * clamp((t - bt[2]) / 0.9)) : t < bt[3] ? N[2] : N[3])); S(n, 'background', t >= bt[2] ? '#E5484D' : '#1B1F2A'); });
    const rows = [];
    for (let r = 0; r < 6; r++) {
      const row = el(c, '', `<span style="flex:none;width:46px;height:46px;border-radius:23px;background:#E8EAF0"></span><span style="flex:1"><i class="bar" style="width:${[52, 44, 60, 38, 56, 48][r]}%;height:13px;background:#C9CCD6"></i><i class="bar" style="width:${[84, 72, 90, 66, 78, 88][r]}%;margin-top:12px"></i></span><span class="fl" style="flex:none;height:34px;padding:0 13px;border-radius:17px;background:#FFE1E1;color:#C22B31;font:700 16px Noto;line-height:34px">${esc(L.flag || 'Overdue')}</span>`, 'height:84px;display:flex;align-items:center;gap:20px;padding:0 26px;border-bottom:1px solid #ECEDF1');
      const t0 = r < 3 ? bt[0] + 0.4 + r * 0.22 : bt[1] + (r - 3) * 0.24; A(row, 'o', [[t0, 0], [t0 + 0.22, 1]]); A(row, 'x', [[t0, 40], [t0 + 0.36, 0, 'out']]); cue(t0, 'pop', 0.1, { pitch: 1 + r * 0.04 }); rows.push(row);
      const f = q('.fl', row); if ([0, 2, 3, 5].includes(r)) pop(f, bt[2] + 0.1 + [0, 2, 3, 5].indexOf(r) * 0.22, 0.3); else f.style.visibility = 'hidden';
    }
  } else {
    const c = el(M, 'card', '', 'left:60px;top:44px;width:660px;height:580px;padding:26px 30px'); rise(c, bt[0], 0.5, 40); cue(bt[0], 'whoosh_fast_swipe', 0.12);
    el(c, '', `<span>${esc(L.month || 'This month')}</span><span style="font:400 19px Noto;color:#8A90A0">${esc(L.dl || 'Deadline')} ${ico('flag', 20, '#E5484D', 2, 'display:inline;vertical-align:-3px')}</span>`, 'display:flex;justify-content:space-between;align-items:center;font:700 27px Noto;height:54px');
    el(c, '', ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span style="flex:1;text-align:center">${d}</span>`).join(''), 'display:flex;font:700 16px Noto;color:#8A90A0;margin-top:10px;height:30px');
    const g = el(c, '', '', 'display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-top:6px');
    const DL = 23;
    for (let d = 1; d <= 28; d++) {
      const cell = el(g, '', `<span style="position:relative;z-index:1">${d}</span>`, `height:94px;border-radius:14px;background:${d === DL ? '#fff' : '#F3F4F7'};border:${d === DL ? '2.5px solid #E5484D' : '1px solid #ECEDF1'};font:700 21px Noto;color:#4A4F5C;padding:9px 12px;position:relative`);
      if (d < DL) { const xm = el(cell, '', `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="${d > 17 ? '#E5484D' : '#B4B9C6'}" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`, 'position:absolute;left:50%;top:54%;margin:-20px 0 0 -20px'); const t0 = d <= 7 ? bt[0] + 0.5 + d * 0.07 : d <= 14 ? bt[1] + (d - 7) * 0.1 : bt[2] + (d - 14) * 0.1; A(xm, 'o', [[t0, 0], [t0 + 0.1, 1]]); if (d % 3 === 0) cue(t0, 'type_tick_soft', 0.12); }
      if (d === DL) { el(cell, '', ico('flag', 30, '#E5484D', 2.2), 'position:absolute;right:10px;bottom:10px'); const f = el(cell, '', '', 'position:absolute;inset:-2.5px;border-radius:14px;background:#E5484D;z-index:0'); A(f, 'o', [[bt[3], 0], [bt[3] + 0.3, 1]]); U(t => S(q('span', cell), 'color', t >= bt[3] + 0.15 ? '#fff' : '#4A4F5C')); }
    }
  }
}
function sceneToday(t0) {
  const L1 = el(root, 'layer'), s = SPEC;
  const left = el(L1, 'a1left', `<div class="today"><i></i>TODAY</div><div class="a1title"><span class="tx"></span><span class="caret"></span></div>
    <div class="a1persona">${esc(s.persona)}<i>·</i>${esc(s.industry)}</div>
    <div class="a1steps">${s.today.map((x, i) => `<div class="a1step"><b>${i + 1}</b><span>${esc(x)}</span></div>`).join('')}</div>`);
  const ttl = q('.a1title', left), tx = q('.tx', ttl);
  tx.textContent = s.title; fitLines(ttl, 90, 58, 2, tx); ttl.style.minHeight = ttl.scrollHeight + 'px'; tx.textContent = '';
  const pe = q('.a1persona', left); fitWidth(pe, 880, 32, 22);
  qa('.a1step span', left).forEach(e => fitWidth(e, 780, 38, 26));
  const tEnd = typer(tx, s.title, t0 + 0.4, 24); blink(q('.caret', ttl), t0, tEnd + 1.6);
  for (let i = 0; i < s.title.length; i += 2) if (s.title[i] !== ' ') cue(t0 + 0.4 + i / 24, 'type_tick_soft', 0.2);
  rise(pe, tEnd + 0.2, 0.45, 14);
  const b0 = Math.max(t0 + 3.4, tEnd + 1.5), BD = 2.15, bt = [0, 1, 2, 3].map(i => b0 + i * BD);
  qa('.a1step', left).forEach((e, i) => { A(e, 'o', [[bt[i], 0], [bt[i] + 0.3, 1, 'out'], ...(i < 3 ? [[bt[i + 1] - 0.1, 1], [bt[i + 1] + 0.25, 0.38]] : [])]); A(e, 'x', [[bt[i], -26], [bt[i] + 0.42, 0, 'out']]); cue(bt[i], 'pop', 0.16, { pitch: 0.9 + i * 0.05 }); });
  const M = el(L1, 'motif'); motif(M, s.motif || 'docs', bt, Object.assign({ late: 'Deadline missed', doc: s.title, docsub: 'Draft v7', stamp: 'REWORK' }, s.labels || {}));
  const tp = bt[3] + BD + 0.25;                       // pain
  A(left, 'o', [[t0, 1], [tp - 0.35, 1], [tp, 0, 'in']]); A(M, 'o', [[t0, 1], [tp - 0.35, 1], [tp, 0, 'in']]);
  const pain = el(L1, 'pain', s.pain.fig ? `<div class="painfig">${esc(s.pain.fig)}<i>.</i></div><div class="painlab">${esc(s.pain.label)}</div>` : `<div class="painline">${esc(s.pain.line.replace(/\.$/, ''))}<i>.</i></div>`);
  if (s.pain.fig) fitWidth(q('.painfig', pain), 1700, 250, 130); else fitLines(q('.painline', pain), 124, 76, 2);
  const HOLD = 3.1; A(pain, 'o', [[tp, 0], [tp + 0.3, 1, 'out'], [tp + HOLD - 0.4, 1], [tp + HOLD, 0, 'in']]); A(pain, 's', [[tp, 0.93], [tp + 0.6, 1, 'out']]);
  cue(tp + 0.05, 'whoosh_deep_swoop', 0.4);
  return tp + HOLD;
}
function sceneLock(t0) {
  const L = el(root, 'lock', 'Copilot Cowork'); const D = 2.2;
  A(L, 'o', [[t0, 0], [t0 + 0.45, 1, 'out'], [t0 + D - 0.4, 1], [t0 + D, 0, 'in']]); A(L, 's', [[t0, 0.96], [t0 + 0.6, 1, 'out']]);
  cue(t0 + 0.1, 'whoosh_reverse_swell', 0.26);
  return t0 + D;
}

// ===================== Act 3: result =====================
function parseNum(v) { const m = String(v).match(/^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/); if (!m) return null; return { pre: m[1], n: parseFloat(m[2].replace(/,/g, '')), dec: (m[2].split('.')[1] || '').length, suf: m[3], comma: m[2].includes(',') || parseFloat(m[2].replace(/,/g, '')) >= 1000 }; }
const fmtNum = (p, n) => p.pre + (p.comma ? Number(n.toFixed(p.dec)).toLocaleString('en-US', { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec }) : n.toFixed(p.dec)) + p.suf;
function sceneResult(t0) {
  const L = el(root, 'layer'), k = SPEC.kpi;
  const Lk = [[t0, 0], [t0 + 0.4, 1, 'out']]; A(L, 'o', Lk);
  const goal = el(L, 'goal', `<span><i></i>${esc((SPEC.goal || '').toUpperCase())}</span>`); rise(goal, t0 + 0.2, 0.4, 12);
  const lab = el(L, 'klab', esc(k.label)); fitWidth(lab, 1560, 42, 28); rise(lab, t0 + 0.4, 0.45, 14);
  let tEnd;
  if (k.from != null) {
    const pf = parseNum(k.from), pt = parseNum(k.to);
    const from = el(L, 'kfrom', esc(k.from)), to = el(L, 'kto', `<span class="grad"></span>`), tov = q('.grad', to);
    tov.textContent = k.to; fitWidth(to, 1500, 250, 150); fitWidth(from, 1200, 210, 130);
    const tagA = el(L, 'ktag', 'TODAY', 'left:0;width:1920px'), tagB = el(L, 'ktag', 'WITH COPILOT COWORK', 'left:0;width:1920px');
    const a = t0 + 0.9, b = a + 2.0;        // from shows, then hands over to "to"
    A(from, 'o', [[a, 0], [a + 0.3, 1, 'out'], [b, 1], [b + 0.45, 0, 'in']]); A(from, 's', [[a, 0.9], [a + 0.5, 1, 'out'], [b, 1], [b + 0.45, 0.8, 'in']]); A(from, 'y', [[b, 0], [b + 0.45, -30, 'in']]);
    A(tagA, 'o', [[a + 0.1, 0], [a + 0.4, 1], [b, 1], [b + 0.3, 0]]); A(tagB, 'o', [[b + 0.35, 0], [b + 0.7, 1]]);
    A(to, 'o', [[b + 0.3, 0], [b + 0.6, 1, 'out']]); A(to, 's', [[b + 0.3, 0.86], [b + 0.9, 1, 'out4']]);
    if (pf && pt && pf.pre === pt.pre && pf.suf === pt.suf) { const dec = Math.max(pf.dec, pt.dec), pp = Object.assign({}, pt, { dec }); U(t => { const x = E.out(clamp((t - (b + 0.35)) / 1.25)); S(tov, 'text', x >= 1 ? k.to : fmtNum(pp, pf.n + (pt.n - pf.n) * x)); }); }
    cue(a, 'pop', 0.2, { pitch: 0.7 }); cue(b + 0.35, 'whoosh_reverse_swell', 0.3); cue(b + 1.55, 'pop', 0.24);
    if (pf && pt && pf.suf === '%' && pt.suf === '%') {       // percentage: a gauge bar under the number
      const gb = el(L, 'gbar', `<i style="background:#C9CCD6"></i><i style="background:linear-gradient(90deg,${P[0]},${P[1]})"></i>`), ia = gb.children[0], ib = gb.children[1];
      A(gb, 'o', [[a + 0.2, 0], [a + 0.5, 1]]); A(ia, 'width', [[a + 0.3, 0], [a + 1.0, 11 * pf.n, 'out']]); A(ib, 'width', [[b + 0.35, 11 * pf.n], [b + 1.6, 11 * pt.n, 'out']]); A(ib, 'o', [[b + 0.3, 0], [b + 0.4, 1]]);
      const tk = el(L, 'gtick', '', `left:${410 + 11 * pf.n - 1}px`); A(tk, 'o', [[b + 0.3, 0], [b + 0.5, 1]]);
    }
    tEnd = b + 1.9;
  } else {
    const pg = parseNum(k.gain), to = el(L, 'kto', `<span class="grad"></span><span class="kunit">${esc(k.unit || '')}</span>`), tov = q('.grad', to);
    tov.textContent = k.gain; fitWidth(to, 1640, 250, 120);
    const a = t0 + 0.9; A(to, 'o', [[a, 0], [a + 0.3, 1, 'out']]); A(to, 's', [[a, 0.86], [a + 0.7, 1, 'out4']]);
    if (pg) U(t => { const x = E.out(clamp((t - a) / 1.6)); S(tov, 'text', x >= 1 ? k.gain : fmtNum(pg, pg.n * x)); });
    const tagB = el(L, 'ktag', 'WITH COPILOT COWORK', 'left:0;width:1920px'); A(tagB, 'o', [[a, 0], [a + 0.4, 1]]);
    const ln = el(L, 'gbar', `<i style="background:linear-gradient(90deg,${P[0]},${P[1]})"></i>`, 'left:660px;width:600px;height:10px;border-radius:5px;background:transparent'); A(ln.children[0], 'width', [[a + 0.2, 0], [a + 1.6, 600, 'out']]);
    cue(a, 'whoosh_reverse_swell', 0.3); cue(a + 1.6, 'pop', 0.24);
    tEnd = a + 2.3;
  }
  const line = el(L, 'kline', esc(SPEC.result_line)); fitWidth(line, 1500, 44, 30); rise(line, tEnd - 0.2, 0.5, 16);
  const pills = el(L, 'pills', SPEC.pills.map(p => `<div class="pill">${esc(p)}</div>`).join(''));
  qa('.pill', pills).forEach((p, i) => { pop(p, tEnd + 0.5 + i * 0.3, 0.36); cue(tEnd + 0.5 + i * 0.3, 'pop', 0.14, { pitch: 1.1 + i * 0.04 }); });
  const out = tEnd + 4.6; Lk.push([out - 0.5, 1], [out, 0, 'in']);
  // end card
  const Z = el(root, 'lock', `Copilot Cowork<small>From the Copilot Cowork scenarios</small>`); const zd = 3.6;
  A(Z, 'o', [[out, 0], [out + 0.5, 1, 'out'], [out + zd - 0.55, 1], [out + zd, 0, 'in']]);
  cue(out, 'whoosh_slow_airy', 0.16);
  return out + zd;
}

// ===================== Act 2: the product =====================
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
function cellHTML(c) { const k = { '+': 'g', '~': 'a', '!': 'r' }[String(c)[0]]; return k ? `<span class="st ${k}">${esc(String(c).slice(1))}</span>` : esc(c); }
function tableHTML(o, cls, style) {
  return `<table class="${cls}" style="${style || ''}"><tr>${o.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${o.rows.map((r, ri) => `<tr>${r.map(c => `<td>${ri === o.hl ? '<i class="hl" style="width:0"></i>' : ''}<span class="v">${cellHTML(c)}</span></td>`).join('')}</tr>`).join('')}</table>`;
}
const kpisHTML = o => (o.kpis || []).map(k => `<div class="kpi"><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('');
const RIB = { word: ['File', 'Home', 'Insert', 'Layout', 'References', 'Review', 'View', 'Help'], excel: ['File', 'Home', 'Insert', 'Share', 'Page Layout', 'Formulas', 'Data', 'Review', 'View', 'Help'], ppt: ['File', 'Home', 'Insert', 'Draw', 'Design', 'Transitions', 'Animations', 'Slide Show', 'Review', 'View'] };
const BODY = {
  word: o => `<div class="page"><div class="dtitle">${esc(o.title)}</div><div class="dmeta">${esc(o.meta || 'Draft for review. Every figure and statement is linked to its source.')}</div>
    <div class="dh">Summary</div><div class="dsum">${esc(o.summary)}<i class="bar" style="width:96%"></i><i class="bar" style="width:64%"></i></div>
    <div class="dh">1. ${esc(o.sections[0])}</div>${tableHTML(o, 'dt')}
    <div class="dh">2. ${esc(o.sections[1])}</div><div class="skel">${bars([100, 97, 99, 62], 9, 10, '#E0E3EA')}</div>
    <div class="dh">3. ${esc(o.sections[2])}</div><div class="skel">${bars([100, 95, 98, 40], 9, 10, '#E0E3EA')}</div></div>`,
  excel: o => {
    const n = o.cols.length, base = { 3: [380, 320, 296], 4: [300, 250, 236, 210], 5: [262, 204, 190, 180, 160], 6: [226, 170, 160, 150, 150, 140] }[n], Wd = o.w || base, LET = 'ABCDEFGH';
    const empty = Math.max(0, 15 - o.rows.length);
    return `<div class="fx"><span class="nb">A1</span>${ico('x', 15, '#8A90A0')}${ico('check', 15, '#8A90A0')}<i style="font:italic 400 15px NotoSerif;color:#5B6272">fx</i><span class="fb2">${esc(o.title)}</span></div>
    <div class="grid"><div class="xr lett"><span class="xn"></span>${o.cols.map((c, i) => `<span class="xc" style="width:${Wd[i]}px">${LET[i]}</span>`).join('')}</div>
    <div class="xr ttl"><span class="xn">1</span><span class="xc" style="width:996px">${esc(o.title)}</span></div>
    <div class="xr hd" style="background:${o.hc || '#1F3864'}"><span class="xn">2</span>${o.cols.map((c, i) => `<span class="xc" style="width:${Wd[i]}px">${esc(c)}</span>`).join('')}</div>
    ${o.rows.map((r, ri) => `<div class="xr dr"><span class="xn">${ri + 3}</span>${r.map((c, i) => `<span class="xc${ri === o.hl ? ' hlc' : ''}" style="width:${Wd[i]}px">${ri === o.hl ? '<i class="hl" style="width:0"></i>' : ''}<span class="v">${cellHTML(c)}</span></span>`).join('')}</div>`).join('')}
    ${Array.from({ length: empty }, (_, i) => `<div class="xr"><span class="xn">${o.rows.length + 3 + i}</span>${o.cols.map((c, j) => `<span class="xc" style="width:${Wd[j]}px"></span>`).join('')}</div>`).join('')}
    <div class="sel"></div></div><div class="tabs">${ico('filter', 17, '#5B6272')}${(o.tabs || ['Summary', 'Detail', 'Sources']).map((t, i) => i ? `<span>${esc(t)}</span>` : `<b>${esc(t)}</b>`).join('')}<span>+</span></div>`;
  },
  ppt: o => `<div class="slide cur" style="top:22px"><div class="s1lab">${esc((o.label || SPEC.industry).toUpperCase())}</div><div class="s1t">${esc(o.title)}</div><div class="s1s">${esc(o.sub || '')}</div>
    <div class="rb" style="right:-90px;top:60px;width:430px;height:150px;transform:rotate(-24deg)"></div><div class="rb" style="right:-130px;top:245px;width:470px;height:150px;transform:rotate(-24deg);opacity:.74"></div><div class="rb" style="right:-70px;top:420px;width:310px;height:130px;transform:rotate(-24deg);opacity:.46"></div></div>
    <div class="sno" style="top:548px"><b>1</b> of ${o.count || 12}</div>
    <div class="slide" style="top:582px"><div class="s2lab">${esc((o.sections[0] || 'Overview').toUpperCase())}</div><div class="s2t">${esc(o.title2 || o.sections[1] || o.title)}</div>
    <div class="kpis" style="left:48px;top:120px;width:820px">${kpisHTML(o)}</div>${tableHTML(o, 'pt', 'left:48px;top:250px;width:820px')}</div>
    <div class="sno" style="top:1108px"><b>2</b> of ${o.count || 12}</div>`,
  page: o => `<div class="hero"><div class="hl1">${esc((o.label || SPEC.industry).toUpperCase())}</div><div class="ht">${esc(o.title)}</div><div class="hs">${esc(o.sub || '')}</div></div>
    <div class="hbody"><div class="kpis">${kpisHTML(o)}</div><div class="hsec">${esc(o.sections[0])}</div>${tableHTML(o, 'ht2')}<div class="hsec">${esc(o.sections[1] || '')}</div><div class="skel">${bars([100, 96, 70], 10, 12)}</div></div>`
};
function paneHTML(o) {
  const a = APP[o.type], fname = o.name + '.' + a.ext;
  return `<div class="ph1">${tile(o.type, 30)}<span class="fn">${esc(o.type === 'page' ? fname : o.name)}</span>${o.type === 'page' ? `<span class="btn line" style="height:38px;font-size:15px">${ico('share', 17)}Share</span>` : `<span class="ibtn">${ico('comment', 19)}</span><span class="ibtn">${ico('pencil', 19)}</span><span class="obtn" style="background:${a.c}">${a.open}</span>`}${ico('dots', 20, '#4A4F5C')}${ico('x', 19, '#4A4F5C')}</div>
    ${o.type === 'page' ? '' : `<div class="rib">${RIB[o.type].map((x, i) => i === 1 ? `<b>${x}</b>` : `<span>${x}</span>`).join('')}</div>`}
    <div class="canvas${o.type === 'page' ? ' plain' : ''}"><div class="scrollw" style="position:absolute;left:0;top:0;width:1040px">${BODY[o.type](o)}</div></div>`;
}
const TRY = [['Schedule my weekly status report', '<u style="left:14px;top:12px;width:24px;height:24px;border-radius:12px"></u><u style="left:14px;top:46px;width:56px;height:5px;opacity:.5"></u><u style="left:14px;top:58px;width:44px;height:5px;opacity:.5"></u><u style="left:14px;top:70px;width:50px;height:5px;opacity:.5"></u>'],
['Draft replies for Teams and email', '<u style="left:22px;top:12px;width:42px;height:14px"></u><u style="left:12px;top:32px;width:52px;height:44px;opacity:.45"></u>'],
['Make a pitch deck in PowerPoint', '<u style="left:10px;top:12px;width:64px;height:60px;background:none;border:2px solid #E8695B;border-radius:8px"></u><u style="left:28px;top:28px;width:28px;height:28px;border-radius:14px"></u>']];

function sceneProduct(t0) {
  const s = SPEC, n = s.steps.length, O = s.outputs, low = x => (x.length > 1 && x[1] === x[1].toUpperCase() && /[A-Z]/.test(x[1])) ? x : x.charAt(0).toLowerCase() + x.slice(1);
  const L = el(root, 'layer'), Lk = [[t0, 0], [t0 + 0.5, 1, 'out']]; A(L, 'o', Lk);
  const cam = el(L, '', ''); cam.id = 'cam'; const win = el(cam, '', ''); win.id = 'win';
  const CHROME = `<div class="chrome">${ico('min', 17)}${ico('max', 17)}${ico('x', 17)}</div>`;
  // ---- task screen (under the home screen)
  const task = el(win, 'scr', `<div class="rail">${['panel', 'home'].map(i => ico(i, 21)).join('')}<span class="gapx"></span>${['pluscircle', 'search', 'library', 'loop', 'blocks', 'agent', 'layers'].map(i => ico(i, 21)).join('')}<span class="gapx"></span>${['pin', 'folder'].map(i => ico(i, 21)).join('')}<span class="ava">${ico('person', 20)}</span></div>
    ${CHROME}<div class="topline"></div><div class="convhead">${esc(s.task_title)}</div><div class="convicons">${ico('clock', 20)}${ico('dots', 20)}${ico('panel', 20)}</div>
    <div id="shift"><div id="clip"><div id="flow">
      <div class="ububble">${esc(s.prompt)}</div>
      <div class="para" id="intro">${md(s.intro)}</div>
      <div class="readlab">Reading</div><div class="chips">${s.sources.map(x => `<span class="chip">${tile(x[1], 20)}${esc(x[0])}</span>`).join('')}</div>
      <div class="sumwrap"><div class="prog"><span class="dots3"><i></i><i></i><i></i></span><span class="ptxt"></span></div><div class="sum">${s.reply.map(r => `<div class="para">${md(r)}</div>`).join('')}</div></div>
      <div class="cards">${O.map(o => `<div class="ocard"><span class="tilebig">${tile(o.type, 26)}</span><span class="tt"><div class="nm">${esc(o.name)}</div><div class="ty">${APP[o.type].label}</div></span></div>`).join('')}</div>
      <div class="appr"><div class="ah">${tile(s.send.via === 'chat' ? 'chat' : 'mail', 28)}<span>${esc(s.send.title || 'Ready to send for review')}</span></div>
        <div class="al"><b>To:</b> ${esc(s.decider)}<br><b>Subject:</b> ${esc(s.send.subject)}</div>
        <div class="ab"><span class="btn dark bsend">Send</span><span class="btn line bedit">Edit</span><span class="sent">${ico('check', 20, '#1F8A4C', 2.6)}Sent to the ${esc(low(s.decider))}</span></div></div>
    </div></div>
    <div class="composer">Message Cowork<div class="crow">${ico('plus', 21)}<span class="sp"></span>Auto ${ico('chev', 13)}${ico('mic', 20)}</div></div><div class="ainote">AI-generated content may be incorrect</div></div>
    <div id="wsp"><div class="wsh"><span>Workspace ${ico('chev', 14)}</span>${ico('x', 18)}</div>
      <div class="wsl">Steps<span><span class="cnt">0 / ${n}</span>${ico('chev', 15)}</span></div>
      <div class="steps">${s.steps.map(x => `<div class="step"><span class="cir">${ico('check', 13, '#33373F', 2.8)}</span><span>${esc(x)}</span></div>`).join('')}</div>
      <div class="wsl" style="margin-top:20px">Output<span>${ico('filter', 17)}${ico('chev', 15)}</span></div>
      <div class="outs">${O.map(o => `<div class="out">${tile(o.type, 26)}<span><div class="nm">${esc(o.name)}.${APP[o.type].ext}</div><div class="up">Updated just now</div></span></div>`).join('')}</div></div>`);
  const panes = O.slice(0, 2).map(o => el(task, 'pane', paneHTML(o)));
  // ---- home screen (on top until the prompt is sent)
  const home = el(win, 'scr', `<div class="nav"><div class="navtop"><span class="brand">Copilot</span><span class="navicons">${ico('grid9', 19)}${ico('compose', 19)}${ico('panel', 19)}</span></div>
    <div class="segm"><span class="on">Home</span><span>Code</span></div>
    ${[['pluscircle', 'New', 1], ['search', 'Search'], ['library', 'Library'], ['loop', 'Automations'], ['blocks', 'Plugins'], ['agent', 'Agents'], ['layers', 'Workspaces']].map((x, i) => `<div class="navitem${x[2] ? ' on' : ''}" ${i ? '' : 'style="margin-top:16px"'}>${ico(x[0], 21)}${x[1]}</div>`).join('')}
    <div class="navlab">Pinned</div>${s.pinned.map(p => `<div class="navitem">${ico('chat', 21)}<span>${esc(p)}</span></div>`).join('')}
    <div class="navlab">Projects</div>${s.projects.map(p => `<div class="navitem">${ico('folder', 21)}<span>${esc(p)}</span></div>`).join('')}
    <div class="navuser"><span class="ava">${ico('person', 22)}</span><span><span class="wtag">Work</span>${esc(s.role_short)}</span></div></div>
    <div class="hmain">${CHROME}<div class="workiq">Work IQ</div><div class="greet">Hi, what can I help you with?</div>
    <div class="pbox"><div class="ptext"><span class="ph">Start a task</span><span class="tx"></span><span class="caret"></span></div>
      <div class="prow">${ico('plus', 22)}<span class="tog"><span>Chat</span><span class="on">Cowork</span></span><span class="sp"></span><span class="auto">Auto ${ico('chev', 14)}</span>${ico('mic', 21)}<span class="sendb">${ico('arrowup', 19, '#fff', 2.3)}</span></div></div>
    <div class="tryhead"><b>Try these next</b><span>Show more</span></div>
    <div class="trycards">${TRY.map(x => `<div class="tcard"><div class="tart">${x[1]}</div><span>${x[0]}</span></div>`).join('')}</div></div>`);
  const cur = el(cam, '', `<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 3l14 8.2-6.3 1.6L10 19z" fill="#15171C" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`); cur.id = 'cursor';
  const ring = el(cam, '', ''); ring.id = 'ring';
  const capL = el(L, '', ''); capL.id = 'cap';

  // ---- measure (no transforms applied yet)
  const rP = R(q('.pbox', home)), rSend = R(q('.sendb', home)), rCards = qa('.ocard', task).map(R), rClip = R(q('#clip', task)), rAppr = R(q('.appr', task)), rBS = R(q('.bsend', task));
  // ---- helpers: camera, cursor, captions
  const CAM = { x: [[t0, 960]], y: [[t0, 540]], z: [[t0, 1]] };
  const camTo = (ta, tb, x, y, z) => { x = clamp(x, 960 / z, 1920 - 960 / z); y = clamp(y, 540 / z, 1080 - 540 / z); for (const [k, v] of [['x', x], ['y', y], ['z', z]]) { const a = CAM[k], last = a[a.length - 1][1]; a.push([ta, last], [tb, v, 'io']); } };
  U(t => { const z = kf(CAM.z, t), x = kf(CAM.x, t), y = kf(CAM.y, t); S(cam, 'transform', `translate(${(960 - x * z).toFixed(2)}px,${(540 - y * z).toFixed(2)}px) scale(${z.toFixed(4)})`); });
  const CU = { x: [[t0, 1500]], y: [[t0, 900]], o: [[t0, 0]], rs: [[t0, 0.3]], ro: [[t0, 0]], rx: [[t0, 0]], ry: [[t0, 0]] };
  const moveTo = (ta, tb, x, y) => { for (const [k, v] of [['x', x], ['y', y]]) { const a = CU[k]; a.push([ta, a[a.length - 1][1]], [tb, v, 'io']); } };
  const tele = (t, x, y) => { for (const [k, v] of [['x', x], ['y', y]]) { const a = CU[k]; a.push([t - 0.02, a[a.length - 1][1]], [t - 0.01, v, 'lin']); } };
  const curShow = (ta, on) => { const a = CU.o; a.push([ta, a[a.length - 1][1]], [ta + 0.25, on ? 1 : 0]); };
  const click = (t, x, y) => { CU.rx.push([t - 0.02, CU.rx[CU.rx.length - 1][1]], [t - 0.01, x, 'lin']); CU.ry.push([t - 0.02, CU.ry[CU.ry.length - 1][1]], [t - 0.01, y, 'lin']); CU.rs.push([t - 0.01, 0.3], [t, 0.3, 'lin'], [t + 0.42, 1.25, 'out'], [t + 0.44, 0.3, 'lin']); CU.ro.push([t - 0.01, 0], [t, 0.9, 'lin'], [t + 0.42, 0, 'out']); cue(t, 'mouse_click', 0.4); };
  const cap = (ta, tb, text, chip) => { const c = el(capL, 'capp', `<i>${chip}</i>${esc(text)}`); const w = c.getBoundingClientRect().width; c.style.left = (960 - w / 2) + 'px'; A(c, 'o', [[ta, 0], [ta + 0.14, 1, 'out'], [tb - 0.12, 1], [tb, 0, 'in']]); A(c, 'y', [[ta, 12], [ta + 0.16, 0, 'out']]); };

  // ---- home: type the prompt, send
  const ptx = q('.ptext .tx', home), pcar = q('.ptext .caret', home), ph = q('.ptext .ph', home), sb = q('.sendb', home);
  const tType = t0 + 1.3, CPS = 30, tTyped = tType + s.prompt.length / CPS;
  U(t => { S(ph, 'display', t >= tType ? 'none' : 'inline'); S(ptx, 'text', s.prompt.slice(0, clamp(Math.floor((Math.floor((t - tType) * 12 + 0.001) / 12) * CPS), 0, s.prompt.length))); });
  blink(pcar, tType - 0.6, tTyped + 0.2); pop(sb, tType + 0.1, 0.3);
  cue(tType, 'typing_run', 0.3, { maxdur: Math.min(s.prompt.length / CPS, 3.2) }); if (s.prompt.length / CPS > 3.2) cue(tType + 3.1, 'typing_run', 0.26, { maxdur: s.prompt.length / CPS - 3.1 });
  camTo(t0 + 0.6, t0 + 1.5, rP.cx, rP.cy + 30, 1.5);
  const tClick = tTyped + 0.75; curShow(tTyped - 0.35, true); CU.x[0][1] = rSend.cx + 210; CU.y[0][1] = rSend.cy + 190; moveTo(tTyped - 0.2, tClick - 0.1, rSend.cx - 4, rSend.cy - 2); click(tClick, rSend.cx, rSend.cy);
  const tSw = tClick + 0.16; A(home, 'o', [[tSw, 1], [tSw + 0.32, 0, 'in']]); camTo(tSw + 0.05, tSw + 0.75, 960, 540, 1); curShow(tSw + 0.2, false); cue(tSw, 'whoosh_fast_swipe', 0.16);
  // ---- task runs
  const intro = q('#intro', task), wsp = q('#wsp', task), shift = q('#shift', task), flow = q('#flow', task);
  rise(intro, tSw + 0.75, 0.4, 12); A(wsp, 'x', [[tSw + 0.5, 430], [tSw + 1.0, 0, 'out']]);
  const tRun = tSw + 1.7, SD = 2.0, tDone = tRun + n * SD + 0.15;
  const stepE = qa('.step', task), cnt = q('.cnt', task), ptxt = q('.ptxt', task), d3 = qa('.dots3 i', task);
  U(t => { let done = 0; stepE.forEach((e, i) => { const c = t >= tRun + (i + 1) * SD ? 'step done' : t >= tRun + i * SD ? 'step act' : 'step'; if (c === 'step done') done++; S(e, 'class', c); }); S(cnt, 'text', `${done} / ${n}`);
    const i = clamp(Math.floor((t - tRun) / SD), 0, n - 1); S(ptxt, 'text', s.steps[i]); const k = Math.floor(t * 3) % 3; d3.forEach((d, j) => S(d, 'class', j === k ? 'on' : '')); });
  for (let i = 0; i < n; i++) cue(tRun + (i + 1) * SD, 'pop', 0.13, { pitch: 1.0 + i * 0.03 });
  appear(q('.readlab', task), tRun + 0.1, 0.25); qa('.chip', task).forEach((c, i) => { pop(c, tRun + 0.3 + i * 0.3, 0.3); cue(tRun + 0.3 + i * 0.3, 'pop', 0.12, { pitch: 1.15 + i * 0.03 }); });
  A(q('.prog', task), 'o', [[tRun - 0.2, 0], [tRun, 1], [tDone - 0.15, 1], [tDone, 0]]);
  qa('.out', task).forEach((e, j) => { const tt = tRun + (n - O.length + j + 1) * SD - 0.25; rise(e, tt, 0.35, 10); });
  camTo(tRun + 0.25, tRun + 1.05, 1168, 440, 1.3);
  const CAPS = s.captions; CAPS.forEach((c, i) => cap(tRun + i * (n * SD / CAPS.length) + 0.05, tRun + (i + 1) * (n * SD / CAPS.length) - 0.05, c, String(i + 1)));
  qa('.sum .para', task).forEach((p, i) => rise(p, tDone + 0.1 + i * 0.4, 0.4, 12));
  qa('.ocard', task).forEach((c, i) => { pop(c, tDone + 0.95 + i * 0.22, 0.34); cue(tDone + 0.95 + i * 0.22, 'pop', 0.16, { pitch: 0.95 + i * 0.05 }); });
  const rSum = R(q('.sum', task)); camTo(tDone - 0.2, tDone + 0.6, rSum.cx + 20, (rSum.y + rCards[0].b) / 2 - 20, 1.5);
  // ---- open the outputs
  const DX = -305, D = [7.4, 6.8], tO = [tDone + 2.6]; tO.push(tO[0] + D[0] + 0.5);
  const tDec = tO[1] + D[1] + 0.3;
  // ---- the designed process (a Studio design's flow), as a strip over the window: each step's stage lit while it runs, then the decision's
  const F = s.flow;
  if (F && Array.isArray(F.stages) && F.stages.length > 1 && Array.isArray(F.at) && F.at.length === n) {
    const WHO = { person: 'person', agent: 'agent', system: 'data' };
    const strip = el(L, 'pstrip', F.stages.map((x, i) => `${i ? `<span class="psep">${ico('chev', 16, 'currentColor', 2.2, 'transform:rotate(-90deg)')}</span>` : ''}<span class="pst"><i>${ico(WHO[x.who] || 'agent', 18, '#fff', 2)}</i><span class="pl">${esc(x.label)}</span></span>`).join(''));
    const chips = qa('.pst', strip);
    qa('.pl', strip).forEach(p => fitLines(p, 17, 13, 2));
    strip.style.left = (960 - strip.getBoundingClientRect().width / 2) + 'px';
    const dec = Number.isInteger(F.decide) && F.decide >= 0 && F.decide < F.stages.length ? F.decide : F.stages.length - 1;
    A(strip, 'o', [[tRun - 0.3, 0], [tRun, 1, 'out'], [tDone + 0.1, 1], [tDone + 0.45, 0, 'in'], [tDec + 0.2, 0], [tDec + 0.55, 1, 'out'], [tDec + 4.9, 1], [tDec + 5.2, 0, 'in']]);
    U(t => { const cur = t >= tDec ? dec : F.at[clamp(Math.floor((t - tRun) / SD), 0, n - 1)]; chips.forEach((c, i) => S(c, 'class', i === cur ? 'pst on' : i < cur ? 'pst done' : 'pst')); });
  }
  A(shift, 'x', [[tO[0], 0], [tO[0] + 0.55, DX, 'io']]); A(q('.convicons', task), 'x', [[tO[0], 0], [tO[0] + 0.55, -610, 'io']]);
  const scroll2 = Math.max(0, rAppr.b - rClip.b + 26);
  A(flow, 'y', [[tDec, 0], [tDec + 0.6, -scroll2, 'io']]);
  panes.forEach((p, i) => {
    const o = O[i], t = tO[i], c = rCards[i], dx = i ? DX : 0;
    curShow(t - 1.0, true); if (i === 0) tele(t - 1.0, c.cx + 260, c.cy + 220); moveTo(t - 0.85, t - 0.12, c.cx + dx - 30, c.cy + 6); click(t, c.cx + dx - 30, c.cy + 6); curShow(t + 0.5, false);
    if (i === 0) { A(p, 'x', [[t, 1040], [t + 0.55, 0, 'out']]); cue(t + 0.05, 'whoosh_fast_swipe', 0.2); } else { A(p, 'o', [[t, 0], [t + 0.35, 1, 'out']]); cue(t + 0.05, 'whoosh_fast_swipe', 0.14); }
    const sw = q('.scrollw', p), hl = qa('.hl', p), zin = t + 0.95, zout = t + D[i] - 0.95;
    if (i === 0) camTo(t - 0.1, t + 0.75, 960, 540, 1);
    camTo(zin, zin + 0.8, 1360, 371, 1.8); camTo(zout, zout + 0.75, 960, 540, 1);
    // ppt scrolls to the second slide inside the pane; every type then pans so the highlighted row sits clear of the caption
    const inner = o.type === 'ppt' ? 560 : 0, hr = hl.length ? R(hl[0].parentElement) : null, rowY = hr ? hr.cy - inner : 0, cy2 = Math.max(371, rowY - 96);
    let th = t + 2.5;
    if (inner) { A(sw, 'y', [[t + 2.6, 0], [t + 3.7, -inner, 'io']]); th = t + 4.0; }
    if (cy2 > 391) { const tp = inner ? t + 3.8 : t + 2.9; camTo(tp, tp + 0.8, 1360, cy2, 1.8); th = tp + 0.9; }
    hl.forEach(h => A(h, 'width', [[th, 0], [th + 0.5, 100, 'out']], '%')); if (hl.length) cue(th, 'type_tick', 0.2);
    if (o.type === 'excel') { const cell = qa('.hlc', p).pop(), sel = q('.sel', p); if (cell) { const g = R(q('.grid', p)), r = R(cell); applyStyle(sel, `left:${r.x - g.x - 1}px;top:${r.y - g.y - 1}px;width:${r.w + 1}px;height:${r.h + 1}px`); A(sel, 'o', [[th + 0.45, 0], [th + 0.6, 1]]); } else sel.style.display = 'none'; }
    cap(t + 0.7, t + D[i] - 0.3, o.cap, ico('check', 24, '#fff', 2.8));
  });
  // ---- the decision
  const appr = q('.appr', task), bs = q('.bsend', task), be = q('.bedit', task), sent = q('.sent', task);
  rise(appr, tDec + 0.35, 0.45, 18); cue(tDec + 0.4, 'pop', 0.2, { pitch: 0.85 });
  const ax = rAppr.cx + DX, ay = rAppr.cy - scroll2;
  camTo(tDec + 0.5, tDec + 1.3, ax + 120, ay - 40, 1.5);
  const tC = tDec + 2.9; curShow(tDec + 1.5, true); tele(tDec + 1.5, rBS.cx + DX + 330, rBS.cy - scroll2 + 150); moveTo(tDec + 1.7, tC - 0.12, rBS.cx + DX, rBS.cy - scroll2 + 2); click(tC, rBS.cx + DX, rBS.cy - scroll2);
  A(bs, 'o', [[tC + 0.1, 1], [tC + 0.3, 0]]); A(be, 'o', [[tC + 0.1, 1], [tC + 0.3, 0]]); A(sent, 'o', [[tC + 0.25, 0], [tC + 0.5, 1]]); cue(tC + 0.3, 'pop', 0.22, { pitch: 1.2 }); curShow(tC + 0.7, false);
  cap(tDec + 0.6, tDec + 5.0, s.decide_line, ico('person', 26, '#fff', 2));
  const tEnd = tDec + 5.3; Lk.push([tEnd - 0.45, 1], [tEnd, 0, 'in']); camTo(tEnd - 1.0, tEnd - 0.2, 960, 540, 1);
  window.POSTER_T = tO[0] + 2.4;
  // register the cursor and ring tracks
  A(cur, 'x', CU.x); A(cur, 'y', CU.y); A(cur, 'o', CU.o); A(ring, 'x', CU.rx); A(ring, 'y', CU.ry); A(ring, 's', CU.rs); A(ring, 'o', CU.ro);
  return tEnd;
}

window.init = async function () {
  await Promise.all(['700 20px Rubik', '400 20px Noto', '700 20px Noto', 'italic 400 20px Noto', '400 20px NotoSerif', '700 20px NotoSerif'].map(f => document.fonts.load(f)));
  let t = 0; const marks = {};
  t = sceneToday(t); marks.lock = t; t = sceneLock(t); marks.product = t; t = sceneProduct(t); marks.result = t; t = sceneResult(t);
  for (const tr of TR) for (let i = 1; i < tr.keys.length; i++) if (tr.keys[i][0] < tr.keys[i - 1][0] - 1e-9) throw new Error('keys out of order: ' + tr.prop + ' on .' + tr.el.className + ' ' + JSON.stringify(tr.keys));
  const warn = []; for (const e of document.querySelectorAll('.xc,.ocard .nm,.chip,.step,.out .nm,.s2t,.ht,.hs,.s1lab,.convhead,.navitem,.ph1 .fn,.tabs,.rib,table.pt td,table.ht2 td,.kpi b,.a1step span,.a1persona,.pill,.capp,.wtag')) { if (e.scrollWidth > e.clientWidth + 2) warn.push((e.className || e.tagName) + ': ' + e.textContent.trim().slice(0, 40)); }
  for (const e of document.querySelectorAll('.slide,.kpis,.hbody,.ptext,.pills,.cards,.pst .pl')) { if (e.scrollHeight > e.clientHeight + 3 && getComputedStyle(e).overflow === 'hidden') warn.push('tall ' + e.className + ': ' + e.textContent.trim().slice(0, 30)); }
  window.DURATION = t; window.CUES = CUES; window.MARKS = marks; window.WARN = warn;
  window.render(0);
  return { duration: +t.toFixed(2), marks, cues: CUES.length, tracks: TR.length, warn };
};

  return window;
}
