/**
 * The view SDK: the script every designed view ships with, before the view's own code. It speaks the MCP Apps bridge (SEP-1865
 * 2026-01-26: ui/initialize, the tool's input and result, host context, tools/call, ui/message, ui/request-display-mode, size-changed,
 * teardown), with the OpenAI Apps SDK (window.openai) as a fallback, and gives the view's code one object, `app`: the data the view
 * was opened with, render() and on() for drawing and events, call() for tools, confirm() and say(), full screen, formatting in the
 * server's language, an escaping html`` template, charts and components.
 *
 * What it enforces, whatever the view's code does through it:
 * - a tool that writes runs only after the person confirms in the SDK's own sheet (a trusted click), or within moments of a confirm;
 * - say() reaches the conversation only within moments of a person's click (or a call such a click started); otherwise nothing is sent;
 * - full screen is asked for only after a click;
 * - render() output is HTML only when made with app.html``, which escapes every value; a plain string is shown as text;
 * - the host is reached only through the SDK: window.parent and window.frames are replaced by the window itself before the view's code
 *   runs, and messages are accepted only from the host.
 * The script is plain ES2017 inside String.raw: no template literals or "${" anywhere in it.
 */

/** The script every designed view ships with (window.app). */
export const VIEW_SDK = String.raw`
(function () {
'use strict';
var W = window, D = document, DE = D.documentElement;
var V = W.__VIEW__ || {}, TOOLS = W.__TOOLS__ || {}, B = W.__BRAND__ || {}, I18N = W.__I18N__ || {};
var LOC = I18N.locale || 'en-GB', MSG = I18N.m || {};
/* tests run with untrusted (scripted) clicks; read once, before the view's own code can set anything */
var TEST = W.__STUDIO_TEST__ === true;
var host = W.parent && W.parent !== W ? W.parent : null;
var oa = W.openai;
/* from here on the view's code sees itself as its own parent: it reaches the host only through this SDK */
['parent', 'frames'].forEach(function (k) { try { Object.defineProperty(W, k, { value: W, configurable: true, writable: false }); } catch (e) {} });
try { Object.defineProperty(W, 'opener', { value: null, configurable: true, writable: false }); } catch (e) {}

function L(k, vars) { var s = String(MSG[k] != null ? MSG[k] : k); return vars ? s.replace(/\{(\w+)\}/g, function (_, n) { return vars[n] == null ? '' : String(vars[n]); }) : s; }
var GESTURE_MS = 10000, WRITE_MS = 15000;
var input = {}, result = null, mode = 'inline', expanded = false, canFull = false, dark = false, mcp = false, ready = false;
var currentTool = (V.tools && V.tools[0]) || null;
var renderFn = null, rendered = 0, sheet = null, teardowns = [], bound = {}, errors = [];
var gestureUntil = 0, chain = 0, writeUntil = 0, writing = 0, busyN = 0, lastWidth = 0;
var appEl = D.getElementById('app'), root = D.getElementById('view'), fsBtn = D.querySelector('[data-sdk="fullscreen"]');
try { Object.defineProperty(W, '__viewErrors', { value: errors, configurable: true }); } catch (e) {}

/* ---------- escaping and the html template ---------- */
function Safe(s) { this.s = s; }
Safe.prototype.toString = function () { return this.s; };
function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function piece(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Safe) return v.s;
  if (Array.isArray(v)) return v.map(piece).join('');
  return esc(v);
}
function html(strings) {
  /* called as a function with a string rather than as a tag: the string is text, never markup */
  if (!Array.isArray(strings) || !strings.raw) return new Safe(piece(strings));
  var out = strings[0];
  for (var i = 1; i < strings.length; i++) out += piece(arguments[i]) + strings[i];
  return new Safe(out);
}
function safe(s) { return new Safe(s); }

/* ---------- problems: kept for the Studio's checks and shown to the person ---------- */
function note(msg) { errors.push(String(msg)); try { console.error(msg); } catch (e) {} }
function fail(err) {
  var msg = err && err.message ? err.message : String(err);
  note(msg);
  toast(msg, 'bad');
}
W.addEventListener('error', function (e) { note('Uncaught: ' + (e.message || e.error || 'error')); });
W.addEventListener('unhandledrejection', function (e) { var r = e.reason; fail(r && r.message ? r : new Error(String(r))); });
D.addEventListener('securitypolicyviolation', function (e) { note('Blocked by the content security policy: ' + (e.effectiveDirective || e.violatedDirective || '') + ' ' + (e.blockedURI || '')); });

/* ---------- a person's clicks ---------- */
function mark(e) { if (e.isTrusted || TEST) gestureUntil = Date.now() + GESTURE_MS; }
D.addEventListener('click', mark, true);
D.addEventListener('change', mark, true);
D.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') mark(e); if (e.key === 'Escape' && sheet) sheet.done(false); }, true);
function gesture() { return Date.now() < gestureUntil || chain > 0; }
function writeOpen() { return Date.now() < writeUntil || writing > 0; }

/* ---------- the host bridge (MCP Apps; window.openai only when no MCP Apps host answers) ---------- */
var seq = 1, waiting = {}, on = {};
function post(m) { if (host) { try { host.postMessage(m, '*'); } catch (e) {} } }
function request(method, params, ms) {
  var id = seq++;
  post({ jsonrpc: '2.0', id: id, method: method, params: params || {} });
  return new Promise(function (yes, no) {
    waiting[id] = { yes: yes, no: no };
    setTimeout(function () { if (waiting[id]) { delete waiting[id]; no(new Error(L('noAnswer'))); } }, ms || 60000);
  });
}
function notify(method, params) { post({ jsonrpc: '2.0', method: method, params: params || {} }); }
function useOa() { return !mcp && !!oa; }
W.addEventListener('message', function (e) {
  /* only the host speaks to the view; scripted (untrusted) events come from the view itself */
  if (e.isTrusted && e.source !== host) return;
  var m = e.data;
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0') return;
  if (m.id != null && !m.method) {
    var w = waiting[m.id]; if (!w) return; delete waiting[m.id];
    if (m.error) w.no(new Error(m.error.message || L('requestFailed'))); else w.yes(m.result);
    return;
  }
  if (m.method && m.id != null) {
    if (m.method === 'ui/resource-teardown') { teardowns.forEach(function (f) { try { f(); } catch (x) {} }); post({ jsonrpc: '2.0', id: m.id, result: {} }); }
    else if (m.method === 'ping') post({ jsonrpc: '2.0', id: m.id, result: {} });
    else post({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found: ' + m.method } });
    return;
  }
  if (m.method && on[m.method]) on[m.method](m.params || {});
});
on['ui/notifications/tool-input'] = function (p) { input = p.arguments || {}; };
on['ui/notifications/tool-result'] = function (p) {
  /* a host that leaves the data out of a large result: fetch it rather than draw nothing */
  if (!p.structuredContent && !(p.content && p.content.length) && !p.isError) { fetchResult(true); return; }
  result = p; fresh(); draw();
};
on['ui/notifications/tool-cancelled'] = function () { result = { isError: true, cancelled: true, content: [{ type: 'text', text: L('cancelled') }] }; draw(); };
on['ui/notifications/host-context-changed'] = function (p) { context(p); };
function context(c) {
  if (!c) return;
  if (c.availableDisplayModes) { canFull = c.availableDisplayModes.indexOf('fullscreen') >= 0; if (fsBtn) fsBtn.hidden = !canFull; }
  if (c.theme) setTheme(c.theme);
  if (c.displayMode) setMode(c.displayMode);
  if (c.toolInfo && c.toolInfo.tool && c.toolInfo.tool.name) currentTool = c.toolInfo.tool.name;
}
function setTheme(t) { var d = t === 'dark'; if (d === dark) return; dark = d; DE.classList.toggle('dark', d); draw(); }
function setMode(m) {
  var next = m === 'fullscreen' ? 'fullscreen' : 'inline';
  if (next === mode && !expanded) return;
  mode = next; expanded = false;
  DE.classList.toggle('full', mode === 'fullscreen');
  if (fsBtn) { fsBtn.innerHTML = icon(mode === 'fullscreen' ? 'collapse' : 'expand', { size: 15 }).s; fsBtn.title = mode === 'fullscreen' ? L('backToChat') : L('fullScreen'); fsBtn.setAttribute('aria-label', fsBtn.title); }
  draw();
}
function want(next) {
  if (!gesture()) { note('Full screen was asked for without a click, so the view stays as it is.'); return Promise.resolve(mode); }
  if (next === 'fullscreen' && !canFull && !(useOa() && oa.requestDisplayMode)) {
    /* a host without full screen: the view grows in place instead */
    expanded = !expanded; DE.classList.toggle('full', expanded); draw(); return Promise.resolve(expanded ? 'fullscreen' : 'inline');
  }
  if (useOa()) return Promise.resolve(oa.requestDisplayMode({ mode: next })).then(function (r) { setMode((r && r.mode) || next); return mode; });
  return request('ui/request-display-mode', { mode: next }, 15000).then(function (r) { setMode((r && r.mode) || next); return mode; }, function () { return mode; });
}

/* ---------- data ---------- */
function textOf(r) {
  var c = r && r.content;
  if (c && c.length) for (var i = 0; i < c.length; i++) if (c[i] && c[i].type === 'text' && c[i].text) return c[i].text;
  return (r && r.message) || L('toolProblem');
}
function dataOf(r) {
  if (!r) return null;
  if (r.structuredContent != null) return r.structuredContent;
  var t = textOf(r);
  try { return JSON.parse(t); } catch (e) { return { message: t }; }
}
function get(o, path) {
  if (path == null || path === '') return o;
  var parts = String(path).split('.');
  for (var i = 0; i < parts.length; i++) { if (o == null) return undefined; o = o[parts[i]]; }
  return o;
}
function pick(row, f) { return typeof f === 'function' ? f(row) : get(row, f); }
function invoke(name, args) {
  if (useOa() && oa.callTool) return Promise.resolve(oa.callTool(name, args)).then(function (out) { return out && (out.structuredContent !== undefined || out.content) ? out : { structuredContent: out }; });
  return request('tools/call', { name: name, arguments: args || {} }, 90000);
}
function setBusy(d) { busyN = Math.max(0, busyN + d); DE.setAttribute('aria-busy', busyN ? 'true' : 'false'); }
function callTool(name, args, opts) {
  var info = TOOLS[name];
  if (!info) { var bad = new Error('There is no tool called ' + name + ' on this server.'); note(bad.message); return Promise.reject(bad); }
  opts = opts || {};
  function run() {
    var g = gesture(), w = !info.readOnly;
    if (g) chain++;
    if (w) writing++;
    setBusy(1);
    function done() {
      setBusy(-1);
      if (g) { chain--; gestureUntil = Math.max(gestureUntil, Date.now() + GESTURE_MS); }
      if (w) { writing--; writeUntil = Math.max(writeUntil, Date.now() + WRITE_MS); }
    }
    return invoke(name, args || {}).then(function (r) {
      done();
      if (r && r.isError) { var e = new Error(textOf(r)); e.tool = name; throw e; }
      return dataOf(r);
    }, function (e) { done(); throw e; });
  }
  if (!info.readOnly && !writeOpen()) {
    return confirmSheet(opts.confirm || L('confirmWrite', { tool: info.title || name }), opts.ok).then(function (yes) { return yes ? run() : null; });
  }
  return run();
}
function fetchResult(force) {
  if ((result && !force) || !currentTool || !TOOLS[currentTool] || !TOOLS[currentTool].readOnly) return;
  invoke(currentTool, input || {}).then(function (r) { if (!result || force) { result = r; fresh(); draw(); } }, function () {});
}
function refresh(args) {
  if (!currentTool || !TOOLS[currentTool] || !TOOLS[currentTool].readOnly) return Promise.resolve(dataOf(result));
  if (args && typeof args === 'object') input = Object.assign({}, input, args);
  return callTool(currentTool, input).then(function (d) { result = { structuredContent: d }; draw(); return d; });
}

/* ---------- the person's confirmation and the conversation ---------- */
function button(label, cls, role) { var b = D.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('data-sdk', role); b.textContent = label; return b; }
function confirmSheet(text, ok) {
  if (sheet) return Promise.resolve(false);
  return new Promise(function (resolve) {
    var el = D.createElement('div'), card = D.createElement('div'), q = D.createElement('div'), row = D.createElement('div');
    el.className = 'sdk-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    card.className = 'sdk-card'; q.className = 'sdk-q'; q.textContent = String(text); row.className = 'sdk-btns';
    var no = button(L('cancel'), 'btn', 'cancel'), yes = button(ok || L('confirm'), 'btn primary', 'confirm');
    row.appendChild(no); row.appendChild(yes); card.appendChild(q); card.appendChild(row); el.appendChild(card);
    sheet = { done: function (v) {
      if (!sheet) return;
      sheet = null; if (el.parentNode) el.parentNode.removeChild(el);
      if (v) writeUntil = Date.now() + WRITE_MS;
      resolve(v);
    } };
    var s = sheet;
    /* only a person's own click confirms: a click the view's code makes is not trusted */
    yes.addEventListener('click', function (e) { if (e.isTrusted || TEST) s.done(true); });
    no.addEventListener('click', function () { s.done(false); });
    el.addEventListener('click', function (e) { if (e.target === el) s.done(false); });
    (appEl || D.body).appendChild(el);
    try { yes.focus(); } catch (e) {}
  });
}
function say(text) {
  text = String(text == null ? '' : text).trim();
  if (!text) return false;
  if (!gesture()) { note('app.say() was called without a click, so nothing was sent to the conversation.'); return false; }
  if (text.length > 4000) text = text.slice(0, 4000);
  if (useOa() && oa.sendFollowUpMessage) oa.sendFollowUpMessage({ prompt: text });
  /* content is a list of content blocks (McpUiMessageRequest); hosts refuse a single object */
  else request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }, 30000).catch(function () {});
  toast(L('sent'));
  return true;
}
function toast(text, tone) {
  var el = D.createElement('div');
  el.className = 'sdk-toast' + (tone ? ' ' + tone : ''); el.setAttribute('role', 'status'); el.textContent = String(text);
  (appEl || D.body).appendChild(el);
  setTimeout(function () { el.className += ' out'; }, 2400);
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2800);
}

/* ---------- drawing ---------- */
function ctx() { return { input: input, mode: mode, full: mode === 'fullscreen' || expanded, dark: dark, width: W.innerWidth, tool: currentTool, locale: LOC }; }
function fresh() { DE.classList.add('fresh'); setTimeout(function () { DE.classList.remove('fresh'); }, 450); }
function errCard(text) { return '<div class="sdk-err" role="alert">' + icon('alert').s + '<div>' + esc(text) + '</div></div>'; }
var waitTimer = 0;
function draw() {
  if (!root) return;
  if (result && result.cancelled) { root.innerHTML = '<div class="empty">' + esc(textOf(result)) + '</div>'; after(); return; }
  if (result && result.isError) { root.innerHTML = errCard(textOf(result)); after(); return; }
  if (!result) return;
  var d = dataOf(result);
  if (d && d.status === 'choose' && Array.isArray(d.choose)) { root.innerHTML = chooser(d); after(); return; }
  if (!renderFn) {
    if (!waitTimer) waitTimer = setTimeout(function () { if (!renderFn) { note('The view did not call app.render().'); root.innerHTML = errCard(L('cannotShow', { error: 'app.render' })); after(); } }, 2500);
    return;
  }
  var out;
  try { out = renderFn(d, ctx()); }
  catch (e) { note(e && e.stack ? String(e.stack).split('\n').slice(0, 3).join(' ') : String(e)); root.innerHTML = errCard(L('cannotShow', { error: e && e.message })); after(); return; }
  if (!(out instanceof Safe)) {
    if (out != null && out !== '') note('render() returned a plain string: return app.html, so values are escaped. It is shown as text.');
    out = new Safe(esc(out == null ? '' : out));
  }
  root.innerHTML = out.s;
  after();
}
function after() {
  rendered++;
  DE.setAttribute('data-rendered', String(rendered));
  soon();
}
W.addEventListener('resize', function () {
  /* some views lay out by width: draw again when the width changes, never for a change of height (the host sizes the frame) */
  var w = W.innerWidth;
  if (Math.abs(w - lastWidth) < 2) return;
  lastWidth = w; draw();
});

/* ---------- events, delegated from the view's root so they survive every redraw ---------- */
function onEvent(type, sel, fn) {
  if (typeof sel === 'function') { fn = sel; sel = null; }
  if (!root || typeof fn !== 'function') return;
  if (!bound[type]) {
    bound[type] = [];
    root.addEventListener(type, function (e) {
      var list = bound[type];
      for (var i = 0; i < list.length; i++) {
        var h = list[i], el = h.sel ? (e.target && e.target.closest ? e.target.closest(h.sel) : null) : root;
        if (!el || !root.contains(el)) continue;
        try { var out = h.fn.call(el, el, e); if (out && typeof out.then === 'function') out.then(null, fail); } catch (err) { fail(err); }
      }
    });
  }
  bound[type].push({ sel: sel, fn: fn });
}
D.addEventListener('click', function (e) {
  var t = e.target && e.target.closest ? e.target.closest('[data-sdk]') : null;
  if (!t) return;
  var role = t.getAttribute('data-sdk');
  if (role === 'fullscreen') want(mode === 'fullscreen' || expanded ? 'inline' : 'fullscreen');
  else if (role === 'more') { if (!(mode === 'fullscreen' || expanded)) want('fullscreen'); }
  else if (role === 'pick') pickAndRun(t);
  else if (role === 'pick-go') pickAndRun(null);
});

/* ---------- choosing what to work on, when the host could not show the server's form ---------- */
function chooser(d) {
  var fields = d.choose.filter(function (x) { return x && x.arg && Array.isArray(x.options) && x.options.length; });
  var can = !!(currentTool && TOOLS[currentTool] && TOOLS[currentTool].readOnly);
  var top = '<div class="answer">' + esc(d.message || L('chooseTitle')) + '</div><div class="lede">' + esc(can ? L('chooseHint') : L('chooseInChat')) + '</div>';
  if (fields.length === 1) {
    var x = fields[0];
    return top + '<div class="list">' + x.options.slice(0, 50).map(function (o, j) {
      var parts = String(o.label || o.value).split(' \u00b7 ');
      return '<button type="button" class="li" style="all:unset;display:flex;gap:10px;padding:7px 10px;border-bottom:1px solid var(--line-soft);cursor:pointer" data-sdk="pick" data-arg="' + esc(x.arg) + '" data-j="' + j + '"' + (can ? '' : ' disabled') + '><span class="li-t">' + esc(parts[0]) + '</span><span class="li-s clip">' + esc(parts.slice(1).join(' \u00b7 ')) + '</span></button>';
    }).join('') + '</div>';
  }
  return top + '<div class="stack">' + fields.map(function (x) {
    return '<label class="field">' + esc(x.title || x.arg) + '<select class="in" data-field="' + esc(x.arg) + '">' + x.options.map(function (o) { return '<option value="' + esc(o.value) + '">' + esc(o.label || o.value) + '</option>'; }).join('') + '</select></label>';
  }).join('') + '</div><div class="actions"><button type="button" class="btn primary" data-sdk="pick-go"' + (can ? '' : ' disabled') + '>' + esc(L('continue')) + '</button></div>';
}
function pickAndRun(el) {
  var d = dataOf(result) || {}, picks = [];
  function field(arg) { return (d.choose || []).filter(function (y) { return y.arg === arg; })[0]; }
  if (el) { var x = field(el.getAttribute('data-arg')), o = x && x.options[Number(el.getAttribute('data-j'))]; if (o) picks.push({ x: x, o: o }); }
  else Array.prototype.forEach.call(root.querySelectorAll('[data-field]'), function (s) { var y = field(s.getAttribute('data-field')), o2 = y && y.options.filter(function (z) { return String(z.value) === s.value; })[0]; if (o2) picks.push({ x: y, o: o2 }); });
  if (!picks.length || !currentTool || !TOOLS[currentTool] || !TOOLS[currentTool].readOnly) return;
  var args = Object.assign({}, input);
  picks.forEach(function (p) { args[p.x.arg] = p.o.value; });
  input = args;
  callTool(currentTool, args).then(function (data) {
    result = { structuredContent: data }; fresh(); draw();
    say(L('picked', { list: picks.map(function (p) { return (p.x.title || p.x.arg) + ': ' + (p.o.label || p.o.value); }).join('; ') }));
  }, fail);
}

/* ---------- size: the host fits the frame to the view ---------- */
var lastH = -1, sizeTimer = 0;
function reportSize() {
  if (!ready || !appEl) return;
  var h = Math.ceil(appEl.getBoundingClientRect().height);
  if (Math.abs(h - lastH) < 1) return;
  lastH = h;
  if (useOa()) { if (oa.notifyIntrinsicHeight) { try { oa.notifyIntrinsicHeight(h); } catch (e) {} } return; }
  notify('ui/notifications/size-changed', { height: h });
}
function soon() {
  if (sizeTimer) return;
  var raf = W.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
  sizeTimer = raf(function () { sizeTimer = 0; reportSize(); });
}
if (W.ResizeObserver && appEl) new W.ResizeObserver(soon).observe(appEl);

/* ---------- formatting in the server's language ---------- */
var DASH = '\u2014', nfs = {}, dfs = {};
function NF(o) { var k = JSON.stringify(o); return nfs[k] || (nfs[k] = new Intl.NumberFormat(LOC, o)); }
function DF(o) { var k = JSON.stringify(o); if (!dfs[k]) { var p = Object.assign({ timeZone: 'UTC' }, o); dfs[k] = new Intl.DateTimeFormat(LOC, p); } return dfs[k]; }
function isNum(n) { return typeof n === 'number' ? isFinite(n) : typeof n === 'string' && n.trim() !== '' && isFinite(Number(n)); }
/* dates are shown as written in the data (its wall-clock time), wherever the person is */
function when(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds()));
  var s = String(v), m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
  var d = new Date(s);
  return isNaN(d) ? null : new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()));
}
function dfmt(o) { return function (v) { var d = when(v); return d ? DF(o).format(d) : DASH; }; }
var fmt = {
  num: function (n, dp) {
    if (!isNum(n)) return DASH;
    n = Number(n);
    var max = dp != null ? dp : Number.isInteger(n) || Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2;
    return NF({ minimumFractionDigits: dp != null ? dp : 0, maximumFractionDigits: max }).format(n);
  },
  money: function (n, o) {
    if (!isNum(n)) return DASH;
    n = Number(n); o = o || {};
    var c = o.cur || o.currency || B.currency || 'GBP';
    try {
      if (o.compact) return NF({ style: 'currency', currency: c, notation: 'compact', maximumFractionDigits: 1 }).format(n);
      var minor = NF({ style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits;
      var d = o.dp != null ? o.dp : Number.isInteger(n) ? 0 : minor;
      return NF({ style: 'currency', currency: c, minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
    } catch (e) { return fmt.num(n, 2); }
  },
  pct: function (n, dp) {
    if (!isNum(n)) return DASH;
    n = Number(n);
    var max = dp != null ? dp : Number.isInteger(n) ? 0 : 1;
    return NF({ style: 'percent', minimumFractionDigits: dp != null ? dp : 0, maximumFractionDigits: max }).format(n / 100);
  },
  ratio: function (n, dp) { return isNum(n) ? fmt.pct(Number(n) * 100, dp) : DASH; },
  compact: function (n) { return isNum(n) ? NF({ notation: 'compact', maximumFractionDigits: 1 }).format(Number(n)) : DASH; },
  date: dfmt({ day: 'numeric', month: 'short', year: 'numeric' }),
  day: dfmt({ weekday: 'short', day: 'numeric', month: 'short' }),
  time: dfmt({ hour: '2-digit', minute: '2-digit' }),
  datetime: dfmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
  rel: function (v, from) {
    var d = when(v), now = new Date(), f = from != null ? when(from) : new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()));
    if (!d || !f) return DASH;
    var s = (d - f) / 1000, a = Math.abs(s), unit = 'second', n = s;
    if (a >= 86400 * 7) { unit = 'week'; n = s / (86400 * 7); } else if (a >= 86400) { unit = 'day'; n = s / 86400; } else if (a >= 3600) { unit = 'hour'; n = s / 3600; } else if (a >= 60) { unit = 'minute'; n = s / 60; }
    try { return new Intl.RelativeTimeFormat(LOC, { numeric: 'auto' }).format(Math.round(n), unit); } catch (e) { return fmt.datetime(v); }
  },
  count: function (n, one, other) {
    var k = 'other';
    try { k = new Intl.PluralRules(LOC).select(Number(n)); } catch (e) {}
    return fmt.num(n) + ' ' + (k === 'one' || other == null ? one : other);
  },
  list: function (items) {
    var xs = (items || []).map(String);
    try { return new Intl.ListFormat(LOC, { style: 'long', type: 'conjunction' }).format(xs); } catch (e) { return xs.join(', '); }
  },
};

/* ---------- tones from status words (English, French, Spanish, Japanese, Chinese) ---------- */
var TONE_BAD = /(^|[^a-z\u00e0-\u00ff])(en retard|retard|en [ée]chec|[ée]checs?|[ée]chou[ée]e?s?|annul[ée]e?s?|bloqu[ée]e?s?|expir[ée]e?s?|refus[ée]e?s?|rejet[ée]e?s?|manquante?s?|erreurs?|critiques?|impay[ée]e?s?|introuvables?|indisponibles?|[àa] risque|atrasad[oa]s?|vencid[oa]s?|fallid[oa]s?|cancelad[oa]s?|bloquead[oa]s?|caducad[oa]s?|rechazad[oa]s?|faltantes?|cr[íi]tic[oa]s?|impagad[oa]s?|no disponibles?|en riesgo)(?![a-z\u00e0-\u00ff])|遅延|期限切れ|失敗|キャンセル|却下|エラー|未払|欠品|延迟|逾期|失败|已取消|拒绝|错误|缺失|未付/;
var TONE_WARN = /(^|[^a-z\u00e0-\u00ff])(en attente|attente|en cours|brouillons?|[àa] v[ée]rifier|en revue|en r[ée]vision|planifi[ée]e?s?|programm[ée]e?s?|provisoires?|pendientes?|en curso|borrador(?:es)?|en revisi[óo]n|programad[oa]s?|en espera|provisional(?:es)?)(?![a-z\u00e0-\u00ff])|保留|確認中|下書き|予定|進行中|審査中|未完了|未承認|未確定|未定|待ち|待处理|审核中|草稿|进行中|计划中|待定|未确认/;
var TONE_GOOD = /(^|[^a-z\u00e0-\u00ff])(termin[ée]e?s?|approuv[ée]e?s?|actifs?|actives?|valid[ée]e?s?|confirm[ée]e?s?|r[ée]solue?s?|pay[ée]e?s?|livr[ée]e?s?|pr[êe]te?s?|sign[ée]e?s?|accept[ée]e?s?|disponibles?|cl[ôo]tur[ée]e?s?|compl[ée]t[ée]e?s?|r[ée]ussie?s?|completad[oa]s?|aprobad[oa]s?|activ[oa]s?|confirmad[oa]s?|resuelt[oa]s?|pagad[oa]s?|entregad[oa]s?|firmad[oa]s?|aceptad[oa]s?|cerrad[oa]s?)(?![a-z\u00e0-\u00ff])|完了|承認済|有効|確定|解決済|支払済|配達済|準備完了|署名済|已完成|已批准|有效|已确认|已解决|已支付|已交付|就绪|已签署|已接受|已关闭/;
function toneOf(v) {
  var s = String(v == null ? '' : v).toLowerCase().replace(/[_-]+/g, ' ');
  if (/\b(at risk|risk|late|overdue|fail|failed|failing|cancel|cancelled|canceled|blocked|blocker|breach|breached|expired|red|declined|rejected|gap|missing|taken|suspended|error|no stock|critical|unpaid|not found|false|exception|mismatch|disputed|on hold|cannot|can't)\b/.test(s) || TONE_BAD.test(s)) return 'bad';
  if (/\b(wait|waiting|pending|queued|review|in review|draft|amber|partly|partial|query|open|new|scheduled|in progress|warning|warn|medium|due soon|tentative|proposed|awaiting|needs|unverified|provisional|hold)\b/.test(s) || TONE_WARN.test(s)) return 'warn';
  if (/\b(recovered|complete|completed|done|approved|active|ok|pass|passed|kept|booked|confirmed|resolved|won|paid|on track|green|met|ready|submitted|signed|accepted|available|in stock|true|yes|reserved|delivered|closed|matched|cleared|verified)\b/.test(s) || TONE_GOOD.test(s)) {
    /* "not reserved", "no approval yet", "unverified": a good word negated is still to do */
    return /\b(not|no|non|un|without|unable)\b/.test(s) ? 'warn' : 'good';
  }
  return '';
}
var TONES = { brand: 1, good: 1, warn: 1, bad: 1, info: 1, muted: 1, now: 1, hl: 1 };
function tone(v) { if (v == null || v === '' || v === false) return ''; var s = String(v); return TONES[s] ? s : toneOf(s); }

/* ---------- components ---------- */
var ICONS = {
  check: '<path d="M3.5 8.5l3 3 6-7"/>',
  x: '<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>',
  alert: '<path d="M8 2.2l6.3 11H1.7z"/><path d="M8 6.4v3.4M8 11.6v.1"/>',
  info: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.3v3.9M8 4.9v.1"/>',
  clock: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.3 1.5"/>',
  calendar: '<rect x="2.2" y="3.2" width="11.6" height="10.6" rx="1.6"/><path d="M2.2 6.6h11.6M5.3 1.8v2.6M10.7 1.8v2.6"/>',
  arrow: '<path d="M3 8h10M9.2 4.2L13 8l-3.8 3.8"/>',
  up: '<path d="M8 13V3M4.2 6.8L8 3l3.8 3.8"/>',
  down: '<path d="M8 3v10M4.2 9.2L8 13l3.8-3.8"/>',
  expand: '<path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.3 2.7L9.2 6.8M2.7 13.3l4.1-4.1"/>',
  collapse: '<path d="M13.5 6.5h-4v-4M2.5 9.5h4v4M9.6 6.4l3.9-3.9M6.4 9.6l-3.9 3.9"/>',
  user: '<circle cx="8" cy="5.4" r="2.7"/><path d="M2.8 13.8c.6-2.6 2.7-4.1 5.2-4.1s4.6 1.5 5.2 4.1"/>',
  users: '<circle cx="6" cy="5.6" r="2.4"/><path d="M1.6 13.6c.5-2.3 2.3-3.7 4.4-3.7s3.9 1.4 4.4 3.7M10.6 3.4a2.3 2.3 0 010 4.4M12.2 9.9c1.1.6 1.9 1.9 2.2 3.4"/>',
  doc: '<path d="M4 1.8h5.3L12.6 5v9.2H4z"/><path d="M9.2 1.8V5h3.4M6 8.2h4.6M6 10.8h4.6"/>',
  box: '<path d="M8 1.8l5.6 3v6.4L8 14.2l-5.6-3V4.8z"/><path d="M2.4 4.8L8 7.8l5.6-3M8 7.8v6.4"/>',
  truck: '<path d="M1.6 4h7.9v6.6H1.6zM9.5 6.4h2.7l2.2 2.4v1.8H9.5"/><circle cx="4.4" cy="11.8" r="1.3"/><circle cx="11.7" cy="11.8" r="1.3"/>',
  money: '<rect x="1.6" y="4" width="12.8" height="8" rx="1.4"/><circle cx="8" cy="8" r="1.9"/><path d="M4 6.2v.1M12 9.8v.1"/>',
  cart: '<path d="M1.8 2.6h2l1.6 7.6h7.2l1.4-5.4H4.4"/><circle cx="6.2" cy="12.9" r="1"/><circle cx="11.6" cy="12.9" r="1"/>',
  store: '<path d="M2.2 6.2l1-3.6h9.6l1 3.6M2.6 6.2v7.4h10.8V6.2M2.2 6.2h11.6M6.4 13.6V9.8h3.2v3.8"/>',
  flag: '<path d="M3.4 14.2V2M3.4 2.6h8.4l-1.6 2.8 1.6 2.8H3.4"/>',
  link: '<path d="M6.8 9.2a2.8 2.8 0 004 0l2-2a2.8 2.8 0 00-4-4l-.8.8M9.2 6.8a2.8 2.8 0 00-4 0l-2 2a2.8 2.8 0 004 4l.8-.8"/>',
  search: '<circle cx="7" cy="7" r="4.4"/><path d="M10.3 10.3l3.5 3.5"/>',
  bolt: '<path d="M9 1.8L3.4 9h4.2L7 14.2 12.6 7H8.4z"/>',
  shield: '<path d="M8 1.8l5.2 2v4c0 3.1-2.2 5.4-5.2 6.4-3-1-5.2-3.3-5.2-6.4v-4z"/><path d="M5.8 8.1l1.6 1.6 2.9-3.1"/>',
  chart: '<path d="M2.4 13.6h11.2M4.4 11.2V7.6M8 11.2V4M11.6 11.2V8.8"/>',
  mail: '<rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.4"/><path d="M2.2 4.2L8 8.6l5.8-4.4"/>',
  pound: '<path d="M11.4 4.2A2.9 2.9 0 006 5.4v8.2M3.8 8.6h5.6M3.8 13.6h8.6"/>',
  lock: '<rect x="3" y="7" width="10" height="7" rx="1.4"/><path d="M5.3 7V5.1a2.7 2.7 0 015.4 0V7"/>',
  star: '<path d="M8 2l1.8 3.8 4.1.5-3 2.8.8 4.1L8 11.2l-3.7 2 .8-4.1-3-2.8 4.1-.5z"/>',
};
function icon(name, o) {
  var p = ICONS[name]; if (!p) return new Safe('');
  var s = (o && o.size) || 14;
  return new Safe('<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>');
}
function full() { return mode === 'fullscreen' || expanded; }
function moreRow(n) { return '<button type="button" class="more-btn" data-sdk="more">' + esc(L('more', { n: n })) + '</button>'; }
function label(v) { var s = String(v == null ? '' : v); return /^[a-z0-9]+(_[a-z0-9]+)+$/.test(s) ? s.replace(/_/g, ' ') : s; }
var ui = {
  icon: icon,
  pill: function (text, t) { if (text == null || text === '') return new Safe(''); var k = t === undefined ? toneOf(text) : tone(t); return new Safe('<span class="pill' + (k ? ' ' + k : '') + '">' + esc(label(text)) + '</span>'); },
  kpi: function (o) {
    o = o || {}; var k = tone(o.tone);
    return new Safe('<div class="kpi' + (k ? ' ' + k : '') + '"><div class="k-l">' + (o.icon ? icon(o.icon, { size: 13 }).s : '') + '<span class="clip">' + esc(o.label) + '</span></div><div class="k-v">' + piece(o.value == null ? DASH : o.value) + '</div>' + (o.sub != null && o.sub !== '' ? '<div class="k-s">' + piece(o.sub) + '</div>' : '') + (o.spark ? '<div class="k-sp">' + ui.spark(o.spark, { tone: k, w: 48, h: 16, area: false }).s + '</div>' : '') + '</div>');
  },
  alert: function (o) {
    o = o || {}; var k = tone(o.tone) || 'bad';
    return new Safe('<div class="alert ' + k + '" role="note"><span class="a-i">' + icon(o.icon || (k === 'good' ? 'check' : k === 'info' || k === 'brand' ? 'info' : 'alert')).s + '</span><div class="a-b">' + (o.title != null ? '<div class="a-t">' + piece(o.title) + '</div>' : '') + (o.body != null ? '<div class="a-d">' + piece(o.body) + '</div>' : '') + '</div>' + (o.action ? '<div class="a-x">' + piece(o.action) + '</div>' : '') + '</div>');
  },
  bars: function (rows, o) {
    o = o || {}; rows = rows || [];
    var lim = !full() && o.limit ? o.limit : 0, shown = lim ? rows.slice(0, lim) : rows;
    var vals = shown.map(function (r) { var v = Number(pick(r, o.value)); return isFinite(v) ? v : 0; });
    var max = o.max || Math.max.apply(null, vals.concat([0])) || 1;
    return new Safe('<div class="bars">' + shown.map(function (r, i) {
      var v = vals[i], w = Math.max(0, Math.min(100, v / max * 100)), k = o.tone ? tone(pick(r, o.tone)) : '', l = pick(r, o.label);
      return '<div class="b-row"><span class="b-l" title="' + esc(l) + '">' + esc(label(l)) + '</span><span class="b-t"><i class="' + k + '" style="width:' + w.toFixed(1) + '%"></i></span><span class="b-v">' + piece(o.format ? o.format(v, r) : fmt.num(v)) + '</span></div>';
    }).join('') + (lim && rows.length > lim ? moreRow(rows.length - lim) : '') + '</div>');
  },
  spark: function (values, o) {
    o = o || {};
    var w = o.w || 80, h = o.h || 22, xs = (values || []).map(Number).filter(function (x) { return isFinite(x); });
    if (xs.length < 2) return new Safe('');
    var mn = Math.min.apply(null, xs), mx = Math.max.apply(null, xs), span = mx - mn || 1, step = (w - 4) / (xs.length - 1);
    var pts = xs.map(function (v, i) { return [2 + i * step, h - 2 - (v - mn) / span * (h - 4)]; });
    var line = pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '), last = pts[pts.length - 1], k = tone(o.tone);
    return new Safe('<svg class="spark' + (k ? ' ' + k : '') + '" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + (o.area === false ? '' : '<path class="sp-a" d="M' + line.split(' ').join(' L') + ' L' + last[0].toFixed(1) + ',' + h + ' L2,' + h + ' Z"/>') + '<polyline class="sp-l" points="' + line + '"/><circle class="sp-d" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2"/></svg>');
  },
  donut: function (parts, o) {
    o = o || {};
    var size = o.size || 76, th = o.thick || 10, r = (size - th) / 2, c = 2 * Math.PI * r, mid = size / 2;
    var list = (parts || []).filter(function (p) { return Number(p.value) > 0; }), total = list.reduce(function (t, p) { return t + Number(p.value); }, 0) || 1, off = 0;
    var cls = function (p, i) { return tone(p.tone) || 'c' + (i % 6 + 1); };
    var segs = list.map(function (p, i) {
      var len = Number(p.value) / total * c, gap = list.length > 1 ? Math.min(1.5, len / 3) : 0;
      var s = '<circle class="dn-s ' + cls(p, i) + '" r="' + r.toFixed(2) + '" cx="' + mid + '" cy="' + mid + '" stroke-width="' + th + '" stroke-dasharray="' + Math.max(0, len - gap).toFixed(2) + ' ' + c.toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"/>';
      off += len; return s;
    }).join('');
    var svg = '<svg class="dn" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><g transform="rotate(-90 ' + mid + ' ' + mid + ')"><circle class="dn-t" r="' + r.toFixed(2) + '" cx="' + mid + '" cy="' + mid + '" stroke-width="' + th + '"/>' + segs + '</g>' + (o.center != null ? '<text class="dn-c" x="' + mid + '" y="' + mid + '" text-anchor="middle" dominant-baseline="central">' + esc(o.center) + '</text>' : '') + '</svg>';
    var legend = o.legend === false ? '' : '<div class="legend">' + list.map(function (p, i) { return '<span><i class="' + cls(p, i) + '"></i><span class="clip">' + esc(label(p.label)) + '</span><b>' + piece(o.format ? o.format(Number(p.value), p) : fmt.num(p.value)) + '</b></span>'; }).join('') + '</div>';
    return new Safe('<div class="donut">' + svg + legend + '</div>');
  },
  meter: function (value, max, o) {
    o = o || {};
    var v = Number(value), m = Number(max == null ? 100 : max) || 100, w = isFinite(v) ? Math.max(0, Math.min(100, v / m * 100)) : 0, k = tone(o.tone);
    return new Safe('<div class="meter' + (k ? ' ' + k : '') + '" role="img" aria-label="' + esc(o.label || fmt.pct(w)) + '"><i style="width:' + w.toFixed(1) + '%"></i></div>');
  },
  table: function (rows, cols, o) {
    o = o || {}; rows = rows || []; cols = cols || [];
    if (!rows.length) return new Safe('<div class="empty">' + esc(o.empty || L('noData')) + '</div>');
    var lim = full() ? 500 : o.limit || 0, shown = lim ? rows.slice(0, lim) : rows;
    var colg = '<colgroup>' + cols.map(function (c) { var w = c.w || (c.num ? '16%' : ''); return '<col' + (w ? ' style="width:' + esc(w) + '"' : '') + '>'; }).join('') + '</colgroup>';
    var head = '<thead><tr>' + cols.map(function (c) { return '<th' + (c.num ? ' class="num"' : '') + ' title="' + esc(c.label) + '">' + esc(c.label) + '</th>'; }).join('') + '</tr></thead>';
    var body = shown.map(function (r) {
      var k = o.highlight ? tone(o.highlight(r)) : '', key = o.key ? pick(r, o.key) : null;
      var attrs = (k ? ' class="hl' + (k === 'hl' || k === 'brand' ? '' : ' ' + k) + '"' : '') + (key != null ? ' data-key="' + esc(key) + '"' : '') + (o.act && key != null ? ' data-act="' + esc(o.act) + '"' : '');
      return '<tr' + attrs + '>' + cols.map(function (c) {
        var v = pick(r, c.value), out = c.format ? c.format(v, r) : c.num && isNum(v) ? fmt.num(v) : v;
        var title = typeof out === 'string' || typeof out === 'number' ? ' title="' + esc(out) + '"' : '';
        return '<td' + (c.num ? ' class="num"' : c.wrap ? ' class="wrap"' : '') + title + '>' + piece(out == null || out === '' ? DASH : typeof out === 'string' ? label(out) : out) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var more = lim && rows.length > shown.length ? '<tr class="more" data-sdk="more"><td colspan="' + cols.length + '">' + esc(L('more', { n: rows.length - shown.length })) + '</td></tr>' : '';
    return new Safe('<div class="tbl-wrap"><table class="tbl">' + colg + head + '<tbody>' + body + more + '</tbody></table></div>');
  },
  steps: function (items) {
    return new Safe('<div class="steps">' + (items || []).map(function (s) {
      var st = ['done', 'now', 'todo', 'warn', 'bad'].indexOf(s.state) >= 0 ? s.state : 'todo';
      return '<div class="step ' + st + '"><span class="s-bar"></span><span class="s-l" title="' + esc(s.label) + '">' + esc(s.label) + '</span>' + (s.sub != null && s.sub !== '' ? '<span class="s-s">' + piece(s.sub) + '</span>' : '') + '</div>';
    }).join('') + '</div>');
  },
  timeline: function (items, o) {
    o = o || {}; items = items || [];
    var lim = !full() && o.limit ? o.limit : 0, shown = lim ? items.slice(0, lim) : items;
    /* the date column is as wide as its longest date, so "2 Oct, 17:00" is never cut */
    var w = shown.reduce(function (m, it) { return Math.max(m, String(it.when instanceof Safe ? it.when.s.replace(/<[^>]*>/g, '') : it.when == null ? '' : it.when).length); }, 4);
    return new Safe('<div class="tl" style="--tl-w:' + Math.min(18, w + 1) + 'ch">' + shown.map(function (it) {
      var k = it.tone === 'now' ? 'now' : tone(it.tone);
      return '<div class="tl-i' + (k ? ' ' + k : '') + '"><span class="tl-w">' + piece(it.when) + '</span><span class="tl-d"></span><span><span class="tl-t">' + piece(it.title) + '</span>' + (it.sub != null && it.sub !== '' ? '<div class="tl-s">' + piece(it.sub) + '</div>' : '') + '</span></div>';
    }).join('') + '</div>' + (lim && items.length > lim ? moreRow(items.length - lim) : ''));
  },
  avatar: function (name) {
    var parts = String(name == null ? '' : name).replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
    var ini = parts.length ? (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '')).toUpperCase() : '?';
    return new Safe('<span class="av" title="' + esc(name) + '">' + esc(ini) + '</span>');
  },
  more: function (n) { return n > 0 ? new Safe(moreRow(n)) : new Safe(''); },
  empty: function (text) { return new Safe('<div class="empty">' + esc(text || L('noData')) + '</div>'); },
};

/* ---------- the strip ---------- */
function strip(o) {
  o = o || {};
  var t = D.getElementById('sdk-title'), s = D.getElementById('sdk-sub'), p = D.getElementById('sdk-pill');
  if (t && o.title != null) t.textContent = String(o.title);
  if (s && o.sub != null) s.textContent = String(o.sub);
  if (p && o.pill !== undefined) p.innerHTML = o.pill ? ui.pill(o.pill, o.tone === undefined ? 'brand' : o.tone).s : '';
}

/* ---------- the object the view's code uses ---------- */
var app = {
  render: function (fn) { if (typeof fn !== 'function') throw new TypeError('app.render needs a function'); renderFn = fn; draw(); },
  update: function () { draw(); },
  on: onEvent,
  call: function (name, args, opts) { return callTool(String(name), args, opts); },
  confirm: function (text, opts) { return confirmSheet(text, opts && opts.ok); },
  say: say,
  toast: function (text, t) { toast(text, t === 'bad' ? 'bad' : ''); },
  refresh: refresh,
  fullscreen: function () { return want('fullscreen'); },
  inline: function () { return want('inline'); },
  strip: strip,
  onTeardown: function (fn) { if (typeof fn === 'function') teardowns.push(fn); },
  html: html,
  fmt: Object.freeze(fmt),
  ui: Object.freeze(ui),
  tone: toneOf,
  get: get,
  list: function (path) { var v = get(dataOf(result), path); return Array.isArray(v) ? v : []; },
  sum: function (rows, f) { return (rows || []).reduce(function (t, r) { var v = Number(pick(r, f)); return isFinite(v) ? t + v : t; }, 0); },
  group: function (rows, f) {
    var m = {}, order = [];
    (rows || []).forEach(function (r) { var k = pick(r, f); k = k == null ? '' : String(k); if (!m[k]) { m[k] = []; order.push(k); } m[k].push(r); });
    return order.map(function (k) { return { key: k, rows: m[k], count: m[k].length }; });
  },
};
Object.defineProperties(app, {
  data: { get: function () { return dataOf(result); } },
  input: { get: function () { return input; } },
  tool: { get: function () { return currentTool; } },
  mode: { get: function () { return mode; } },
  full: { get: full },
  dark: { get: function () { return dark; } },
  locale: { value: LOC },
  brand: { value: Object.freeze({ name: B.name, primary: B.primary, accent: B.accent, currency: B.currency || 'GBP' }) },
  view: { value: Object.freeze({ id: V.id, title: V.title, purpose: V.purpose || 'present' }) },
  tools: { value: Object.freeze(Object.keys(TOOLS).map(function (k) { return Object.freeze({ name: k, title: TOOLS[k].title || k, readOnly: !!TOOLS[k].readOnly }); })) },
});
Object.freeze(app);
try { Object.defineProperty(W, 'app', { value: app, writable: false, configurable: true }); } catch (e) {}

/* ---------- start ---------- */
try { dark = !!(W.matchMedia && W.matchMedia('(prefers-color-scheme: dark)').matches); DE.classList.toggle('dark', dark); } catch (e) {}
lastWidth = W.innerWidth;
if (fsBtn) fsBtn.innerHTML = icon('expand', { size: 15 }).s;
if (oa) {
  input = oa.toolInput || {};
  if (oa.toolOutput) result = { structuredContent: oa.toolOutput };
  if (oa.theme) setTheme(oa.theme);
  if (oa.requestDisplayMode && fsBtn) fsBtn.hidden = false;
  W.addEventListener('openai:set_globals', function () { if (mcp) return; input = oa.toolInput || input; if (oa.toolOutput) result = { structuredContent: oa.toolOutput }; if (oa.theme) setTheme(oa.theme); draw(); });
}
/* The MCP Apps handshake: ui/initialize, then ui/notifications/initialized. Hosts wait for it (Cowork gives up after 10 seconds),
   so the view says it is ready even when the host refuses the request or does not answer in time. */
function initialized() {
  if (ready) return;
  ready = true;
  notify('ui/notifications/initialized', {});
  reportSize();
  setTimeout(function () { if (!result) fetchResult(false); }, 4000);
}
if (host) {
  request('ui/initialize', { appInfo: { name: 'studio-view', version: '3.0.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2026-01-26' }, 30000)
    .then(function (r) { mcp = true; context(r && r.hostContext); initialized(); }, function () { initialized(); });
  setTimeout(initialized, 5000);
} else { ready = true; draw(); }
})();
`;

/** What the view's code may use of `app`: anything else is reported before the view is saved. */
export const SDK_MEMBERS = new Set([
  'render', 'update', 'on', 'call', 'confirm', 'say', 'toast', 'refresh', 'fullscreen', 'inline', 'strip', 'onTeardown', 'html', 'fmt', 'ui', 'tone',
  'get', 'list', 'sum', 'group', 'data', 'input', 'tool', 'mode', 'full', 'dark', 'locale', 'brand', 'view', 'tools',
  'fmt.num', 'fmt.money', 'fmt.pct', 'fmt.ratio', 'fmt.compact', 'fmt.date', 'fmt.day', 'fmt.time', 'fmt.datetime', 'fmt.rel', 'fmt.count', 'fmt.list',
  'ui.icon', 'ui.pill', 'ui.kpi', 'ui.alert', 'ui.bars', 'ui.spark', 'ui.donut', 'ui.meter', 'ui.table', 'ui.steps', 'ui.timeline', 'ui.avatar', 'ui.more', 'ui.empty',
]);

/** The SDK's own words, from the server's language: buttons, notices and the chooser. */
export const SDK_KEYS = [
  'view.fullScreen', 'view.backToChat', 'view.noAnswer', 'view.requestFailed', 'view.toolProblem', 'view.cancelled', 'view.noData', 'view.cancel',
  'view.confirm', 'view.confirmWrite', 'view.more', 'view.sent', 'view.cannotShow', 'view.continue', 'view.chooseTitle', 'view.chooseHint',
  'view.chooseInChat', 'view.picked',
] as const;

/** The SDK as the model that writes a view reads it. */
export const SDK_GUIDE = `# The view SDK (window.app; your script receives it as \`app\`)
Your script runs once, in strict mode, after the SDK. It must call app.render(fn); the SDK calls fn(data, ctx) whenever the
data, the theme, the display mode or the width changes, and when you call app.update(). fn returns app.html\`…\` (a tagged
template that escapes every \${value}; arrays of app.html are joined; null, false and true print nothing). Never build HTML by
string concatenation or innerHTML: a plain string is shown as text.
- data: the tool's structured result (also app.data). ctx = {input (the tool's arguments), full (true in full screen), mode,
  dark, width, tool, locale}. app.list('path.to.list') gives an array or [].
- app.on(event, selector, (el, event) => …): delegated events (click, change, input, submit) that survive every redraw. Keep your
  own state in variables, change it in handlers, then call app.update(). Mark rows and buttons with data-* attributes
  (data-key="\${row.id}") and read el.dataset. Re-render on change or click, never on every keystroke.
- await app.call(tool, args, {confirm, ok}) → the tool's structured result. A tool that writes first opens the SDK's own
  confirmation sheet with your confirm text (one clear sentence: what will change, where) and the ok label; it resolves null when
  the person cancels. A failed call throws an Error with the tool's message: catch it and show the outcome.
- await app.confirm(text, {ok}) → true or false; after a yes, writes run without asking again for a few seconds, so a batch
  is one confirmation: if (!(await app.confirm('Write 3 notes to Orbit?', {ok: 'Write notes'}))) return; then call each.
- app.say(text): puts a message in the conversation as the person's next turn — only in a click handler (or after a call that a
  click started). Use it to hand back a decision ("Approved INV-1 and INV-2; hold INV-3 for the receipt"). Never on load.
- app.refresh(args?): runs the opening tool again (read-only tools only) and redraws; call it after writes to show the change.
- app.fullscreen() / app.inline() (only from a click); ctx.full; elements with data-sdk="more" open full screen.
- app.strip({title, sub, pill, tone}): change the strip's title, subtitle and pill (e.g. pill: '2 blocked', tone: 'bad').
- app.toast(text) for a brief notice.
- app.fmt (in the server's language and currency): num(n, dp?), money(n, {cur?, dp?, compact?}) ("£72,277.80"; pence only
  when there are pence), pct(n) (n already a percentage: 24 → "24%"), ratio(0.24) → "24%", compact(72300) → "72K",
  date(d) "17 Nov 2026", day(d) "Tue 17 Nov", time(d) "08:15", datetime(d) "17 Nov, 08:15", rel(d, from?) "in 3 hours"
  (pass from: a date in the data, since the story's dates are not today), count(n, 'invoice', 'invoices'), list(['a','b']).
  Dates show the wall-clock time written in the data.
- app.tone(text) → 'good' | 'warn' | 'bad' | '' from status words; app.sum(rows, 'field' | fn); app.group(rows, 'field' | fn)
  → [{key, rows, count}]; app.get(obj, 'a.b').
- app.ui: kpi, pill, alert, table, bars, spark, donut, meter, steps, timeline, avatar, more(n), empty(text), icon(name) — see
  the design system. Icons: check x alert info clock calendar arrow up down expand collapse user users doc box truck money cart
  store flag link search bolt shield chart mail pound lock star.
- app.brand {name, primary, accent, currency}, app.view {id, title, purpose}, app.tools [{name, title, readOnly}],
  app.mode, app.dark, app.locale.
Not available, and refused before saving: fetch or any network, eval or new Function, timers with string code, window.parent,
top, opener or frames, postMessage, innerHTML/outerHTML/insertAdjacentHTML/document.write, storage and cookies, alert/confirm/
prompt, location changes or window.open, inline on…= handlers, <script>, <style>, <link>, <iframe> or external URLs in markup.`;
