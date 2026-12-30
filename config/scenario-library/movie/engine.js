(function(){
'use strict';
/* Cowork demo film engine. Deterministic: render(t) draws the frame for any time t from window.__TL.
   Generalised from the P&L gold film: any number of steps, outputs and viewers (workbook, document, deck, web page). */
const TL = window.__TL;
const DUR = TL.dur;
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const byId = id => document.getElementById(id);
const stage = $('#stage'), cam = $('#cam'), app = $('#app');
const clamp = (x,a,b) => Math.max(a, Math.min(b, x));
const lerp = (a,b,p) => a + (b-a)*p;
const eio = p => { p = clamp(p,0,1); return p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p+2, 3)/2; };
const eo = p => { p = clamp(p,0,1); return 1 - Math.pow(1-p, 3); };
const qs = new URLSearchParams(location.search);
const STILL = qs.has('t');
let T = STILL ? parseFloat(qs.get('t')) || 0 : 0;
let playing = false, wall0 = 0, t0 = 0, prevT = T;
if (STILL) document.body.classList.add('still');
if (qs.has('clean')) document.body.classList.add('clean');

/* ---------- stage fit ---------- */
function fit(){
  const W = window.innerWidth, H = window.innerHeight;
  const s = Math.min(W/1920, H/1080);
  stage.style.transform = `translate(${(W-1920*s)/2}px,${(H-1080*s)/2}px) scale(${s})`;
  placeBig();
}
function placeBig(){
  const big = byId('big'), h1 = $('#title h1'), side = $('#title .side');
  if (!big || !h1 || !side) return;
  const rg = document.createRange(); rg.selectNodeContents(h1);
  const a = rg.getBoundingClientRect(), b = side.getBoundingClientRect(), bw = big.offsetWidth || 104;
  if (b.left - a.right > bw + 24){ big.style.left = ((a.right + b.left)/2) + 'px'; big.style.top = (b.top + b.height/2) + 'px'; }
  else { big.style.left = '50%'; big.style.top = '50%'; }
}
window.addEventListener('resize', fit);

/* ---------- helpers ---------- */
function vis(t, a, b, fi, fo){ fi = fi||.35; fo = fo||.35; if (t < a) return 0; if (b != null && t > b + fo) return 0;
  let v = eo((t-a)/fi); if (b != null && t > b) v *= 1 - eo((t-b)/fo); return v; }
function inWins(t, wins, fi, fo){ let v = 0; for (const w of wins) v = Math.max(v, vis(t, w[0], w[1], fi, fo)); return v; }
function setVis(el, v, disp){ if (!el) return; if (v <= 0.001){ el.style.display = 'none'; } else { el.style.display = disp || ''; el.style.opacity = v >= .999 ? '' : v.toFixed(3); } }
function inWin(t, w){ return w != null && t >= w[0] && t < w[1]; }

/* ---------- camera ---------- */
let CAMS = {S:1.5, tx:0, ty:0};
const RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches && !STILL;
function camAt(t){
  if (RM) return {S: 1.5, tx: 0, ty: 0};
  const K = TL.cam; let z = K[0].z, x = K[0].x, y = K[0].y;
  for (const k of K){ if (t < k.t) break; const p = eio((t - k.t)/(k.d || .9)); z = lerp(z, k.z, p); x = lerp(x, k.x, p); y = lerp(y, k.y, p); }
  const S = 1.5*z, hw = 960/S, hh = 540/S;
  x = clamp(x, hw, 1280 - hw); y = clamp(y, hh, 720 - hh);
  return {S, tx: 960 - x*S, ty: 540 - y*S};
}

/* ---------- conversation ---------- */
const BL = TL.blocks; const nat = {}; const tops = {}, hts = {};
const bel = {}; BL.forEach(b => bel[b.id] = byId('b-' + b.id));
function measure(){
  const area = $('#convoArea'); area.style.width = '760px';
  $('#task').style.display = 'block'; $('#task').style.opacity = '0';
  for (const b of BL){ const el = bel[b.id]; el.style.display = 'block'; el.style.height = 'auto'; el.style.opacity = ''; nat[b.id] = el.offsetHeight; }
  const q = $('#qcard'); q.style.display = 'block'; TL._qh = q.offsetHeight;
  const ws = $('#ws'); ws.style.display = 'block';
  TL._outTop = 54 + $('#stsec').offsetHeight + 8;
  const os = $('#outsec'); os.style.display = 'block'; $$('#outsec .ofile').forEach(el => el.style.display = 'flex');
  TL._outH = os.offsetHeight;
}
function blockF(b, t){
  const wins = b.vis || [[b.at, b.until == null ? null : b.until]];
  let f = 0; for (const w of wins){ let v = (t < w[0]) ? 0 : eo((t - w[0])/.42); if (w[1] != null && t > w[1]) v *= 1 - eo((t - w[1])/.42); f = Math.max(f, v); }
  return f;
}
function layoutConvo(t){
  let y = 0;
  for (const b of BL){
    const el = bel[b.id], f = blockF(b, t);
    tops[b.id] = y;
    if (f <= 0.001){ el.style.display = 'none'; hts[b.id] = 0; continue; }
    el.style.display = 'block'; const h = nat[b.id]*f; el.style.height = h.toFixed(2) + 'px';
    el.style.opacity = f >= .999 ? '' : Math.pow(f, 1.6).toFixed(3); hts[b.id] = h; y += h;
    if (b.ok != null){ const ok = t >= b.ok; const icn = el.querySelector('.ic'); const want = ok ? 'ok' : 'wait';
      if (icn.dataset.s !== want){ icn.dataset.s = want; icn.innerHTML = ok ? TL._okIcon : (b.icon === 'skill' ? TL._skIcon : '<i class="dot"></i>'); } }
  }
  return y;
}
function scrollAt(t, contentH, viewH){
  const maxS = Math.max(0, contentH - viewH);
  const val = k => k.m === 'bottom' ? maxS : k.m === 'top' ? clamp(tops[k.id] - (k.off||0), 0, maxS)
            : k.m === 'end' ? clamp(tops[k.id] + hts[k.id] - viewH + (k.off||0), 0, maxS) : clamp(k.y||0, 0, maxS);
  const K = TL.scr; let s = val(K[0]);
  for (const k of K){ if (t < k.t) break; const p = eio((t - k.t)/(k.d || .6)); s = lerp(s, val(k), p); }
  return clamp(s, 0, maxS);
}

/* ---------- workspace ---------- */
const stepEls = $$('#steps .st'); const cntEl = $('#stepcnt');
const SPIN = '<svg width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7.6" fill="#fff" stroke="#d9d9d9" stroke-width="1.3"/><path class="spin" d="M9 1.4a7.6 7.6 0 0 1 7.6 7.6" fill="none" stroke="#242424" stroke-width="1.6" stroke-linecap="round"/></svg>';
function renderWS(t, wsW){
  const ws = $('#ws'); ws.style.left = (1280 - wsW) + 'px'; ws.style.display = wsW < 1 ? 'none' : 'block';
  let done = 0;
  TL.steps.forEach((s, i) => {
    const el = stepEls[i]; if (!el) return; const ic = el.querySelector('.si');
    let st = t >= s[1] ? 'done' : t >= s[0] ? 'cur' : 'pend'; if (st === 'done') done++;
    if (el.dataset.st !== st){ el.dataset.st = st; el.className = 'st ' + st;
      ic.innerHTML = st === 'done' ? '<svg width="18" height="18"><use href="#st-done"/></svg>' : st === 'pend' ? '<svg width="18" height="18"><use href="#st-pend"/></svg>' : SPIN; }
    if (st === 'cur'){ const sp = ic.querySelector('.spin'); if (sp) sp.setAttribute('transform', `rotate(${(t*300)%360} 9 9)`); }
  });
  cntEl.textContent = done + ' / ' + TL.steps.length;
  setVis($('#sksec'), vis(t, TL.skillA, null, .4), 'block');
  const ov = vis(t, TL.outA, null, .4); const os = $('#outsec'); setVis(os, ov, 'block'); os.style.top = TL._outTop + 'px';
  $('#sksec').style.top = (TL._outTop + (TL._outH + 14)*eio((t - TL.outA)/.5)) + 'px';
  $$('#outsec .ofile').forEach((el, i) => { setVis(el, vis(t, TL.outFiles[i], null, .4), 'flex'); el.classList.toggle('hov', inWin(t, (TL.ofHover||[])[i])); });
}

/* ---------- viewers ---------- */
const VIEWS = TL.views || [];
const vEls = {}; VIEWS.forEach(v => { vEls[v.i] = byId('v-' + v.i); });
let framesLeft = 0, framesStarted = false, inited = false;
function setupFrames(){
  framesStarted = true;
  $$('iframe[data-src]').forEach(f => {
    framesLeft++;
    f.addEventListener('load', () => { prepFrame(f); framesLeft = Math.max(0, framesLeft - 1); if (inited && !playing) render(T); });
    const s = byId(f.dataset.src);
    f.srcdoc = s.textContent.replace(/<\\\/script/gi, '</scr' + 'ipt').replace(/<\\!--/g, '<!--');
  });
}
function prepFrame(f){
  const d = f.contentDocument; if (!d) return;
  const st = d.createElement('style');
  st.textContent = 'html,body{scroll-behavior:auto!important}html{scrollbar-width:none}::-webkit-scrollbar{display:none}';
  (d.head || d.documentElement).appendChild(st);
  f._off = null;
}
function headerOff(f){
  const d = f.contentDocument; let off = 0;
  const els = d.body ? d.body.querySelectorAll('*') : [];
  for (let i = 0; i < Math.min(els.length, 600); i++){
    const cs = d.defaultView.getComputedStyle(els[i]);
    if ((cs.position === 'sticky' || cs.position === 'fixed') && (parseFloat(cs.top) || 0) <= 1){
      const r = els[i].getBoundingClientRect(); if (r.top <= 2 && r.height < 220 && r.width > 300) off = Math.max(off, r.bottom); }
  }
  return off + 20;
}
function keyScroll(K, t, valf){ let s = valf(K[0]); for (const k of K){ if (t < k.t) break; s = lerp(s, valf(k), eio((t - k.t)/(k.d || 1))); } return s; }
function renderPPT(v, t){
  const K = v.slides; let c = 0; for (let k = 0; k < K.length; k++) if (t >= K[k].t) c = k;
  for (let k = 0; k < K.length; k++){
    const el = byId('pps-' + v.i + '-' + k); if (!el) continue;
    let o = 0; if (k === c) o = k === 0 ? 1 : eo((t - K[k].t)/.4); else if (k === c - 1) o = 1;
    el.style.display = o > 0.001 ? 'block' : 'none'; el.style.opacity = o >= .999 ? '' : o.toFixed(3); el.style.zIndex = k === c ? 2 : 1;
  }
  const cur = K[c].s;
  $$('#ppth-' + v.i + ' .pp-th').forEach(el => el.classList.toggle('on', +el.dataset.s === cur));
  const offOf = k => Math.max(0, (K[k].s + 1)*v.thH + 16 - v.railH);
  const o0 = c > 0 ? offOf(c - 1) : 0, o1 = offOf(c);
  const off = c > 0 ? lerp(o0, o1, eio((t - K[c].t)/.5)) : o1;
  const rail = byId('ppth-' + v.i); if (rail) rail.style.transform = `translateY(${-off.toFixed(1)}px)`;
  const n = byId('ppn-' + v.i); if (n) n.textContent = 'Slide ' + (cur + 1) + ' of ' + v.total;
}
function renderViewer(t){
  let any = 0, cur = null;
  for (const v of VIEWS){ const o = vis(t, v.a, v.b, .22, .22); if (o > any){ any = o; cur = v; } }
  const vw = $('#viewer'); setVis(vw, any, 'block');
  if (!cur) return;
  for (const k in vEls) vEls[k].style.display = (+k === cur.i) ? 'block' : 'none';
  vw.style.transform = `scale(${(0.985 + 0.015*any).toFixed(4)})`;
  const vn = $('#vname');
  if (vn.dataset.i !== String(cur.i)){ vn.dataset.i = cur.i; vn.textContent = cur.name;
    $('#vicon').innerHTML = `<svg class="f" width="22" height="22" viewBox="0 0 24 24"><use href="#${cur.icon}"/></svg>`; }
  $('#vx').classList.toggle('hov', cur.xh != null && t >= cur.xh);
  if (cur.k === 'xl'){ const y = keyScroll(cur.scroll, t, k => k.y); byId('xlrows-' + cur.i).style.transform = `translateY(${(-y).toFixed(1)}px)`; }
  else if (cur.k === 'doc'){ const y = keyScroll(cur.scroll, t, k => k.y); byId('wdpages-' + cur.i).style.transform = `translateY(${(-y).toFixed(1)}px)`; }
  else if (cur.k === 'ppt'){ renderPPT(cur, t); }
  else if (cur.k === 'html'){
    const f = byId('pgframe-' + cur.i); const d = f && f.contentDocument; if (!d || !d.body) return;
    if (f._off == null && f.clientHeight > 0){ f.contentWindow.scrollTo(0, 0); f._off = headerOff(f); }
    const h2 = d.querySelectorAll('h2'), off = f._off || 24;
    const maxY = Math.max(0, d.documentElement.scrollHeight - f.clientHeight);
    // a heading already in the first screen (the hero of the kit's page) needs no scroll
    const at = k => { const e = h2[k.h]; if (!e) return 0; const top = e.getBoundingClientRect().top + f.contentWindow.scrollY;
      return top < f.clientHeight*.45 ? 0 : clamp(top - off, 0, maxY); };
    const y = keyScroll(cur.scroll, t, k => k.h == null ? (k.y||0) : at(k));
    f.contentWindow.scrollTo(0, Math.round(y));
  }
}

/* ---------- cursor ---------- */
const curEl = $('#cursor'), rip = $('#ripple');
function cursorAt(t){
  const K = TL.cur; if (!K.length) return null;
  if (t <= K[0].t) return {x: K[0].x, y: K[0].y};
  for (let i = 0; i < K.length - 1; i++){ const a = K[i], b = K[i+1];
    if (t >= a.t && t <= b.t){ const p = eio((t - a.t)/Math.max(.001, b.t - a.t)); return {x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p)}; } }
  const L = K[K.length-1]; return {x: L.x, y: L.y};
}
function renderCursor(t, C){
  const v = inWins(t, TL.curVis, .25, .3);
  if (v <= 0.001){ curEl.style.display = 'none'; rip.style.opacity = 0; return; }
  const p = cursorAt(t); const sx = C.tx + p.x*C.S, sy = C.ty + p.y*C.S;
  let press = 1; let rv = 0, rs = 0;
  for (const c of TL.clicks){ const d = t - c; if (d >= -0.06 && d < 0.14) press = 0.86; if (d >= 0 && d < .5){ rv = 1 - d/.5; rs = .35 + d*1.9; } }
  const sc = (C.S/1.5)*1.05*press;
  curEl.style.display = 'block'; curEl.style.opacity = v.toFixed(3);
  curEl.style.transform = `translate(${sx - 3*sc}px,${sy - 2*sc}px) scale(${sc})`;
  rip.style.left = sx + 'px'; rip.style.top = sy + 'px'; rip.style.opacity = (rv*.9).toFixed(3); rip.style.transform = `scale(${rs})`;
}

/* ---------- captions ---------- */
const capEl = $('#cap');
function setCap(c){ capEl.dataset.n = c.n; capEl.querySelector('.cn').textContent = c.n;
  capEl.querySelector('.ct').textContent = c.title; capEl.querySelector('.cx').textContent = c.text || '';
  capEl.querySelector('.cx').style.display = c.text ? '' : 'none'; }
function renderCaption(t){
  let cur = null, v = 0;
  for (const c of TL.caps){ const o = vis(t, c.a, c.b, .45, .4); if (o > v){ v = o; cur = c; } }
  if (!cur){ capEl.style.display = 'none'; return; }
  capEl.style.display = 'flex'; capEl.style.opacity = v.toFixed(3);
  if (capEl.dataset.n !== String(cur.n)) setCap(cur);
  const off = (1 - v)*14;
  if (cur.pos === 'top'){ capEl.style.top = (34 - off) + 'px'; capEl.style.bottom = 'auto'; }
  else { capEl.style.bottom = (34 - off) + 'px'; capEl.style.top = 'auto'; }
}

/* ---------- main render ---------- */
function render(t){
  T = t;
  setVis($('#title'), t < TL.titleB ? 1 : 1 - eo((t - TL.titleB)/.6), 'block');
  setVis($('#end'), vis(t, TL.endA, null, .7), 'block');
  const hv = 1 - eo((t - TL.task)/.35), tv = eo((t - TL.task)/.35);
  setVis($('#home'), t < TL.task ? 1 : hv, 'block'); setVis($('#task'), t < TL.task ? 0 : tv, 'block');
  $('#r-new').innerHTML = t < TL.task ? TL._newF : TL._newO; $('#r-new').classList.toggle('on', t < TL.task);
  // typing (the composer grows when the prompt wraps)
  const n = clamp(Math.floor((t - TL.typeA)*TL.cps), 0, TL.prompt.length);
  const typed = $('#typed'), ph = $('#hph');
  const caretOn = t >= TL.focus && t < TL.task && (Math.floor(t*2.2) % 2 === 0 || (n > 0 && n < TL.prompt.length));
  typed.innerHTML = TL.prompt.slice(0, n).replace(/&/g,'&amp;').replace(/</g,'&lt;') + (caretOn ? '<i class="caret"></i>' : '');
  ph.style.display = n > 0 ? 'none' : ''; typed.style.display = (n > 0 || caretOn) ? '' : 'none';
  $('#hsend').style.display = n > 0 ? 'flex' : 'none';
  const hc = $('#hcomp'); hc.style.borderColor = (t >= TL.focus && t < TL.task) ? '#c8c8c8' : '';
  const th = n > 0 ? $('#hcomp .ph').offsetHeight : 24; hc.style.height = Math.max(108, th + 84) + 'px';
  // workspace width and conversation column
  const wsW = 296*eio((t - TL.wsOpen)/.55);
  renderWS(t, wsW);
  const areaW = 1232 - wsW, colL = 48 + (areaW - 760)/2;
  // dock
  const qv = vis(t, TL.qA, TL.qB, .35, .3); const qh = TL._qh;
  const dockH = lerp(100, qh, qv); const dockTop = 690 - dockH;
  const dock = $('#dock'); dock.style.left = colL + 'px'; dock.style.top = dockTop + 'px'; dock.style.height = dockH + 'px';
  const tc = $('#tcomp'); setVis(tc, 1 - qv, 'block'); tc.style.top = (dockH - 100) + 'px';
  const qc = $('#qcard'); setVis(qc, qv, 'block'); qc.style.top = '0px';
  $('#disc').style.left = colL + 'px';
  const working = (t < TL.workEnd) && !(t > TL.qA - .2 && t < TL.qB + .2);
  $('#tph').textContent = working ? TL.ui.working : TL.ui.idle;
  $('#tstop').style.display = working ? 'flex' : 'none'; $('#tret').style.display = working ? 'flex' : 'none';
  $('#tsend').style.display = working ? 'none' : 'flex';
  const qsel = byId('q' + (TL.qIdx + 1));
  if (qsel){ qsel.classList.toggle('hov', t >= TL.qHover && t < TL.qSel); qsel.classList.toggle('sel', t >= TL.qSel); }
  $('#qbtn').classList.toggle('dn', t >= TL.qSubmit && t < TL.qSubmit + .2);
  $('#qbtn').classList.toggle('skip', t < TL.qSel); $('#qbl').textContent = t < TL.qSel ? TL.ui.skip : TL.ui.submit;
  // status text
  let stx = TL.status[0][1]; for (const s of TL.status){ if (t >= s[0]) stx = s[1]; }
  const sh = byId('stattx'); if (sh.textContent !== stx) sh.textContent = stx;
  sh.style.backgroundPosition = `${(100 - ((t*45) % 220)).toFixed(1)}% 0`;
  // conversation
  const area = $('#convoArea'); const viewH = dockTop - 8 - 48;
  area.style.left = colL + 'px'; area.style.height = viewH + 'px';
  const contentH = layoutConvo(t);
  const s = scrollAt(t, contentH, viewH);
  $('#convo').style.transform = `translateY(${(-s).toFixed(2)}px)`;
  $$('.fcard').forEach((el, i) => el.classList.toggle('hov', inWin(t, TL.fcHover[i])));
  // source previews
  (TL.pops || []).forEach((p, i) => { const pv = vis(t, p.a, p.b, .35, .35); const pop = byId('pop' + i); setVis(pop, pv, 'block');
    if (pv > 0){ pop.style.left = (colL + 410) + 'px'; pop.style.top = (dockTop - 172 + (1 - pv)*10) + 'px'; } });
  renderViewer(t);
  const C = camAt(t); CAMS = C; cam.style.transform = `translate(${C.tx.toFixed(2)}px,${C.ty.toFixed(2)}px) scale(${C.S.toFixed(4)})`;
  renderCursor(t, C); renderCaption(t);
  setVis($('#lapse'), vis(t, TL.lapse[0], TL.lapse[1], .4, .4), 'flex');
  setVis($('#mark'), vis(t, TL.titleB, TL.endA - .3, .5, .4), 'block');
  updateUI();
}

/* ---------- cursor targets that point at elements ---------- */
function appPoint(el, ax, ay){
  const r = el.getBoundingClientRect(), a = app.getBoundingClientRect(), s = a.width/1280;
  return {x: (r.left + r.width*ax - a.left)/s, y: (r.top + r.height*ay - a.top)/s};
}
function resolveTargets(){
  for (const k of TL.cur){ if (!k.el) continue; render(k.at != null ? k.at : k.t); const el = $(k.el);
    if (el){ const p = appPoint(el, k.ax == null ? .5 : k.ax, k.ay == null ? .5 : k.ay); k.x = p.x; k.y = p.y; }
    else { k.x = 640; k.y = 360; TL._missing = (TL._missing || []).concat(k.el); } }
}

/* ---------- fitting long texts ---------- */
function shrink(el, minPx, ok, lh){
  if (!el) return 0; let fs = parseFloat(getComputedStyle(el).fontSize);
  for (let i = 0; i < 40 && !ok() && fs > minPx; i++){ fs -= 2; el.style.fontSize = fs + 'px'; el.style.lineHeight = Math.round(fs*(lh||1.13)) + 'px'; }
  return fs;
}
const FIT = {};
function fitCards(){
  for (const id of ['title', 'end']){
    const card = byId(id); if (!card) continue; card.style.display = 'block'; card.style.opacity = '0';
    const wrap = card.querySelector('.wrap'), lc = card.querySelector('.lc'), h1 = card.querySelector('h1');
    const lh = parseFloat(getComputedStyle(h1).lineHeight) || 88;
    const maxLines = id === 'title' ? 3 : 4;
    FIT[id + 'H1'] = shrink(h1, 44, () => h1.offsetHeight <= maxLines*parseFloat(getComputedStyle(h1).lineHeight) + 4 && lc.scrollHeight <= wrap.clientHeight, 1.13);
    const side = card.querySelector('.side,.try');
    if (side){ const items = side.querySelectorAll('.stp,.try p,.try .pr'); let k = 0;
      while (side.offsetHeight > wrap.clientHeight && k < 12){ items.forEach(el => { const fs = parseFloat(getComputedStyle(el).fontSize) - 1.5; el.style.fontSize = fs + 'px'; el.style.lineHeight = Math.round(fs*1.35) + 'px'; }); k++; } }
    card.querySelectorAll('.tile .v').forEach(v => shrink(v, 30, () => v.scrollWidth <= v.clientWidth + 1, 1.15));
    FIT[id + 'Over'] = lc.scrollHeight > wrap.clientHeight + 2 || (side && side.offsetHeight > wrap.clientHeight + 2);
    card.style.opacity = '';
  }
}

/* ---------- self check, used by make_film.py --check ---------- */
window.__qa = function(){
  const w = [], info = {};
  info.fit = FIT;
  if (FIT.titleH1 && FIT.titleH1 < 56) w.push('The scenario title is long: the title card shrank it to ' + FIT.titleH1 + ' px.');
  if (FIT.titleOver) w.push('The title card content does not fit. Shorten the subtitle or the step names.');
  if (FIT.endOver) w.push('The end card content does not fit. Shorten the headline or the lines.');
  const was = capEl.dataset.n;
  for (const c of TL.caps){ capEl.style.display = 'flex'; setCap(c); const r = capEl.getBoundingClientRect(), s = stage.getBoundingClientRect().width/1920;
    const hh = r.height/s; if (hh > 140) w.push(`Caption ${c.n} "${c.title}" wraps to more than two lines. Shorten it.`); }
  capEl.dataset.n = was || '';
  info.qcard = TL._qh; if (TL._qh > 560) w.push('The question card is very tall (' + TL._qh + ' px). Shorten the option descriptions.');
  info.outTop = TL._outTop; info.outH = TL._outH;
  if (TL._outTop + TL._outH + 14 + 80 > 712) w.push('The workspace panel overflows: shorten the step names or use fewer outputs.');
  $$('#steps .st').forEach((el, i) => { if (el.offsetHeight > 82) w.push(`Step ${i+1} name wraps to three lines or more in the workspace panel.`); });
  for (const v of VIEWS){
    if (v.k === 'html'){ const f = byId('pgframe-' + v.i), d = f && f.contentDocument; const n = d ? d.querySelectorAll('h2').length : 0; info['h2_' + v.i] = n;
      for (const k of v.scroll) if (k.h != null && k.h >= n) w.push(`Web page section ${k.h} does not exist (the page has ${n} h2 headings).`); }
  }
  for (const b of BL){ info['h_' + b.id] = nat[b.id]; }
  if (TL._missing) w.push('Cursor targets not found: ' + TL._missing.join(', '));
  const ov = []; $$('.ac-card *').forEach(el => { if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && el.clientWidth > 0) ov.push(el.className); });
  if (ov.length) w.push('Card content is clipped in ' + ov.length + ' places.');
  return {warnings: w, info};
};

/* ---------- audio (generated, calm) ---------- */
let AC = null, master = null, bus = null, muted = qs.get('mute') === '1', voices = [], nextEv = 0;
const CHORDS = [[38,50,57,62,66,69,73,76],[35,47,54,62,66,69,71,74],[31,43,50,59,62,66,71,74],[33,45,52,61,64,69,71,76]];
const BEAT = 0.75;
function mtof(m){ return 440*Math.pow(2, (m-69)/12); }
function buildChain(ctx, dest, vol){
  const m = ctx.createGain(); m.gain.value = vol;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; m.connect(comp); comp.connect(dest);
  const b = ctx.createGain(); b.gain.value = 1; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; b.connect(lp); lp.connect(m);
  const dl = ctx.createDelay(1.5); dl.delayTime.value = BEAT*1.5; const fb = ctx.createGain(); fb.gain.value = .3; const wet = ctx.createGain(); wet.gain.value = .32;
  b.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(lp);
  return {master: m, bus: b};
}
function tone(ctx, out, when, f, dur, gain, type, attack, release, list){
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(gain, when + attack);
  g.gain.setValueAtTime(gain, when + Math.max(attack, dur - release)); g.gain.linearRampToValueAtTime(0, when + dur);
  o.connect(g); g.connect(out); o.start(when); o.stop(when + dur + .05); if (list) list.push({o, g, end: when + dur});
}
function envAt(ft){ return clamp(ft/2.5, 0, 1)*clamp((DUR - ft)/4, 0, 1); }
function synthEvent(ctx, out, ev, when, list){
  const step = Math.round(ev/(BEAT/2)), bar = Math.floor(ev/(BEAT*4) + 1e-6), ch = CHORDS[Math.floor(bar/2) % 4], e = envAt(ev);
  if (e <= 0) return;
  if (step % 16 === 0){
    [1,2,3,4].forEach(idx => { tone(ctx, out, when, mtof(ch[idx]), BEAT*8 + .3, .028*e, 'sine', 1.6, 2.2, list); tone(ctx, out, when, mtof(ch[idx])*1.003, BEAT*8 + .3, .014*e, 'triangle', 1.8, 2.2, list); });
    tone(ctx, out, when, mtof(ch[0]), BEAT*8, .05*e, 'sine', .8, 1.5, list);
  }
  const pat = [4,5,6,5,7,6,5,4]; const idx = pat[step % 8]; const rnd = ((step*9301 + 49297) % 233280)/233280;
  if (step % 2 === 0 || rnd > .55) tone(ctx, out, when, mtof(ch[Math.min(7, idx)] + 12), 1.1, .022*e, 'sine', .006, 1.0, list);
}
window.__synth = {buildChain, synthEvent, BEAT, DUR};
function initAudio(){
  if (AC) return; const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  AC = new Ctx(); const c = buildChain(AC, AC.destination, muted ? 0 : 1.3); master = c.master; bus = c.bus;
}
function schedule(){
  if (!AC || !playing) return;
  const now = AC.currentTime, ftNow = T, ahead = .25;
  while (nextEv < ftNow + ahead){ const when = now + (nextEv - ftNow); if (when >= now - .01) synthEvent(AC, bus, nextEv, Math.max(now, when), voices); nextEv += BEAT/2; }
}
function stopVoices(){ if (!AC) return; const n = AC.currentTime; voices.forEach(v => { try { v.g.gain.cancelScheduledValues(n); v.g.gain.setTargetAtTime(0, n, .05); v.o.stop(n + .3); } catch(e){} }); voices = []; }
function clickSnd(gain){
  if (!AC || muted) return; const n = AC.currentTime, len = Math.floor(AC.sampleRate*.03), buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random()*2 - 1)*Math.pow(1 - i/len, 3);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'bandpass'; f.frequency.value = 2600; g.gain.value = gain;
  s.buffer = buf; s.connect(f); f.connect(g); g.connect(master); s.start(n);
}
setInterval(() => { if (playing && AC){ schedule(); voices = voices.filter(v => v.end > AC.currentTime); } }, 60);

/* ---------- playback ---------- */
function tick(){
  if (!playing) return;
  const t = t0 + (performance.now() - wall0)/1000;
  if (t >= DUR){ render(DUR); pause(); return; }
  if (AC && !muted){ for (const c of TL.clicks){ if (prevT < c && t >= c) clickSnd(.22); }
    const n0 = Math.floor((prevT - TL.typeA)*TL.cps), n1 = Math.floor((t - TL.typeA)*TL.cps);
    if (n1 > n0 && n1 > 0 && n0 < TL.prompt.length) clickSnd(.05); }
  prevT = t; render(t); requestAnimationFrame(tick);
}
function play(){
  if (T >= DUR - .05) T = 0;
  initAudio(); if (AC) AC.resume();
  playing = true; t0 = T; prevT = T; wall0 = performance.now(); nextEv = Math.ceil(T/(BEAT/2))*(BEAT/2);
  document.body.classList.add('playing'); requestAnimationFrame(tick); idleKick();
}
function pause(){ playing = false; stopVoices(); document.body.classList.remove('playing'); document.body.classList.remove('idle'); updateUI(); }
function seek(t){ const was = playing; if (was){ playing = false; stopVoices(); } render(clamp(t, 0, DUR)); if (was) play(); }

/* ---------- controls ---------- */
const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0'); };
function updateUI(){
  const fl = $('#bar .fl'), kn = $('#bar .kn'); if (!fl) return; const p = T/DUR*100;
  fl.style.width = p + '%'; kn.style.left = p + '%'; $('#time').textContent = fmt(T) + ' / ' + fmt(DUR);
  const ppw = playing ? 'pause' : 'play';
  if ($('#pp').dataset.s !== ppw){ $('#pp').dataset.s = ppw; $('#pp').innerHTML = playing ? '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8c.6-.4.6-1.4 0-1.8L9.6 4.3C8.9 3.9 8 4.4 8 5.2Z"/></svg>'; }
  const mw = muted ? 'm' : 's';
  if ($('#mu').dataset.s !== mw){ $('#mu').dataset.s = mw; $('#mu').innerHTML = muted ? '<svg viewBox="0 0 24 24"><path d="M4 9h3.5L12 5v14l-4.5-4H4zM16 9.5l4.5 4.5M20.5 9.5 16 14" stroke="#fff" stroke-width="1.8" fill="#fff"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9h3.5L12 5v14l-4.5-4H4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>'; }
  let ch = ''; for (const c of TL.caps){ if (T >= c.a - .5) ch = c.title; } if (T < TL.titleB) ch = TL.ui.intro; if (T >= TL.endA) ch = TL.ui.end;
  const ce = $('#chap'); if (ce.textContent !== ch) ce.textContent = ch;
}
function buildBar(){
  const bar = $('#bar'); for (const c of TL.caps){ const k = document.createElement('i'); k.className = 'tk'; k.style.left = (c.a/DUR*100) + '%'; k.title = c.title; bar.appendChild(k); }
  const toT = e => { const r = bar.getBoundingClientRect(); return clamp((e.clientX - r.left)/r.width, 0, 1)*DUR; };
  let drag = false;
  bar.addEventListener('pointerdown', e => { drag = true; bar.setPointerCapture(e.pointerId); seek(toT(e)); });
  bar.addEventListener('pointermove', e => { if (drag) seek(toT(e)); });
  bar.addEventListener('pointerup', () => drag = false);
}
let idleTimer = null;
function idleKick(){ document.body.classList.remove('idle'); clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (playing) document.body.classList.add('idle'); }, 2200); }
function toggle(){ playing ? pause() : play(); }
function setMute(m){ muted = m; if (master) master.gain.setTargetAtTime(muted ? 0 : 1.3, AC.currentTime, .05); updateUI(); }

function init(){
  setupFrames();
  measure();
  TL._okIcon = '<span class="ok"><svg class="i s16"><use href="#i-check"/></svg></span>';
  TL._skIcon = '<span class="skillic"><svg width="15" height="15" viewBox="0 0 16 16"><use href="#i-sk"/></svg></span>';
  TL._newF = '<svg class="i"><use href="#i-newf"/></svg>'; TL._newO = '<svg class="i"><use href="#i-new"/></svg>';
  fitCards();
  const T0 = T; resolveTargets();
  render(T0); fit();
  if (!STILL){
    buildBar();
    $('#pp').addEventListener('click', toggle); $('#big').addEventListener('click', toggle);
    $('#stage').addEventListener('click', toggle);
    $('#mu').addEventListener('click', () => setMute(!muted));
    $('#fs').addEventListener('click', () => { const p = $('#player'); if (document.fullscreenElement) document.exitFullscreen(); else if (p.requestFullscreen) p.requestFullscreen(); });
    window.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'k'){ e.preventDefault(); toggle(); } else if (e.key === 'ArrowRight') seek(T + 5); else if (e.key === 'ArrowLeft') seek(T - 5);
      else if (e.key === 'm') setMute(!muted); else if (e.key === 'f') $('#fs').click(); idleKick(); });
    window.addEventListener('mousemove', idleKick);
    document.addEventListener('pointerdown', () => { if (AC && AC.state === 'suspended') AC.resume(); });
    if (qs.get('autoplay') === '1') play();
  }
  inited = true; window.__seek = t => render(t); window.__ifr = () => framesStarted && framesLeft === 0;
  document.body.classList.add('ready');
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(init); else window.addEventListener('load', init);
})();
