/*
 * The Cowork scenarios app: an MCP App (SEP-1865, io.modelcontextprotocol/ui) that Reimagination Studio serves to Copilot Cowork. It is the
 * Copilot Cowork scenario library (github.com/scadam/cowork-scenario-library, published at aka.ms/cowork-scenario-library) inside Cowork:
 * search the ready-made skills by task, role, prompt or output, filter them by industry and function, watch each skill's movie, copy the
 * prompt that starts it, download the skill, its sample files and its example output, read its "What Cowork did" page, and choose Build
 * this demo for my customer, which sends the request to the conversation for the Reimagination Studio plugin to build. Plain JavaScript,
 * no build step: the Studio inlines this file and the icons (window.__ICONS__) into one HTML document.
 *
 * Cowork's rules it keeps (learn.microsoft.com/copilot/cowork/mcp-apps-support): the ui/initialize handshake within 10 seconds; inline
 * frames up to 720 by 640 pixels and full screen on request; data pulled with tools/call (a result over 64 KiB is not pushed); links
 * opened with ui/open-link, files saved with ui/download-file only where the host offers it; no ui/update-model-context. The frame
 * loads only from the Studio's origin: posters and files come by the signed links the tools give, or through get_cowork_media where a
 * link will not load, and a movie plays from its text in a sandboxed frame of its own (srcdoc), so that it needs no frame source.
 *
 * In the chat (inline) the app is a card that fits its frame without a scroll bar: the search, the industries and the skills that fit,
 * or one skill with its poster, its prompt and what to do next. Show more opens full screen, where everything shows and scrolls; a host
 * without full screen opens the card in place instead. The frame is told the height the card needs, so a short view leaves no gap.
 */
(function () {
'use strict';
var ICONS = window.__ICONS__ || {};
var html = document.documentElement;
var app = document.getElementById('app');

/* ---------- helpers ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function icon(name) {
  return '<svg class="i' + (/^arrow/.test(name) ? ' flip' : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}
function count(n, one, many) { return Number(n).toLocaleString('en-GB') + ' ' + (n === 1 ? one : (many || one + 's')); }
function kb(bytes) { return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB'; }
var toastTimer;
function toast(text) {
  var t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3400);
}
function b64ToBytes(b64) {
  var bin = atob(b64), out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(buf) {
  var bytes = new Uint8Array(buf), out = '';
  for (var i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
/** What a skill makes, by the words of its name: a workbook, a document, a deck, a mail or the web page every run ends with. */
function outputIcon(name) {
  var n = String(name).toLowerCase();
  if (/what cowork did/.test(n)) return icon('globe');
  if (/deck|slides|presentation/.test(n)) return icon('presentation');
  if (/workbook|matrix|register|tracker|table|list|log\b|radar|map\b|overlay|schedule|reconciliation|flux|view with/.test(n)) return icon('fileSheet');
  if (/email|mail\b|messages/.test(n)) return icon('mail');
  return icon('fileText');
}

/* ---------- the host bridge (MCP Apps 2026-01-26) ---------- */
var nextId = 1, pending = {}, handlers = {}, ready = false, mode = 'inline', canFull = false, frameHeight = 620, hostCaps = {}, themed = false;
// opened: a host without full screen opened the card in place; otherwise an inline frame shows the card that fits (html.peek).
var opened = false;
function send(m) { try { window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } }
window.addEventListener('message', function (e) {
  var m = e.data;
  if (!m || m.jsonrpc !== '2.0' || e.source === window) return;
  if (m.id != null && !m.method) {
    var p = pending[m.id];
    if (!p) return;
    delete pending[m.id];
    if (m.error) p.no(new Error(m.error.message || 'The request failed.')); else p.yes(m.result);
    return;
  }
  if (m.method && m.id != null) {
    // Every request from the host is answered, so that it never waits on the app.
    if (m.method === 'ui/resource-teardown') { stopMovie(); closeLayer(); send({ jsonrpc: '2.0', id: m.id, result: {} }); }
    else if (m.method === 'ping') send({ jsonrpc: '2.0', id: m.id, result: {} });
    else send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found: ' + m.method } });
    return;
  }
  if (m.method && handlers[m.method]) handlers[m.method](m.params || {});
});
function request(method, params, wait) {
  var id = nextId++;
  send({ jsonrpc: '2.0', id: id, method: method, params: params });
  return new Promise(function (yes, no) {
    pending[id] = { yes: yes, no: no };
    setTimeout(function () { if (pending[id]) { delete pending[id]; no(new Error('Cowork did not answer in time.')); } }, wait || 60000);
  });
}
function notify(method, params) { send({ jsonrpc: '2.0', method: method, params: params }); }
function structured(r) {
  if (!r) return null;
  if (r.structuredContent) return r.structuredContent;
  try { return JSON.parse(r.content[0].text); } catch (e) { return null; }
}
function callTool(name, args) {
  return request('tools/call', { name: name, arguments: args || {} }, 90000).then(function (r) {
    var s = structured(r);
    if (r && r.isError) throw new Error((s && s.error && s.error.message) || 'Reimagination Studio could not answer.');
    return s;
  });
}
function rawTool(name, args) {
  return request('tools/call', { name: name, arguments: args || {} }, 90000).then(function (r) {
    if (r && r.isError) throw new Error('Reimagination Studio could not answer.');
    return r;
  });
}
function openLink(url) {
  return request('ui/open-link', { url: url }).then(function (r) { if (r && r.isError) throw new Error('refused'); }).catch(function () { toast('Cowork did not open the link.'); });
}
function postToChat(text) {
  // content is a list of content blocks: hosts refuse a single object
  return request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }, 30000)
    .then(function (r) { if (r && r.isError) throw new Error('refused'); });
}
function hostContext(hc) {
  if (!hc) return;
  if (hc.theme) { themed = true; html.classList.toggle('dark', hc.theme === 'dark'); }
  if (hc.locale) html.dir = /^(ar|he)(-|$)/i.test(hc.locale) ? 'rtl' : 'ltr';
  if (hc.availableDisplayModes) canFull = hc.availableDisplayModes.indexOf('fullscreen') >= 0;
  if (hc.containerDimensions && hc.containerDimensions.maxHeight) frameHeight = Math.max(320, Math.min(620, hc.containerDimensions.maxHeight));
  html.style.setProperty('--frame-h', frameHeight + 'px');
  if (hc.displayMode) setMode(hc.displayMode);
  paintChrome();
  relayout();
}
function setMode(m) {
  var next = m === 'fullscreen' ? 'fullscreen' : 'inline';
  var changed = next !== mode;
  mode = next;
  if (changed && mode === 'inline') { opened = false; scroller().scrollTop = 0; }
  html.classList.toggle('full', mode === 'fullscreen');
  peekClass();
  paintChrome();
  relayout();
  reportSize(true);
}
function requestMode(m) {
  return request('ui/request-display-mode', { mode: m }).then(function (r) { setMode((r && r.mode) || m); return mode; }, function () { return mode; });
}
function peekClass() {
  html.classList.toggle('peek', mode === 'inline' && !opened);
  html.classList.toggle('opened', mode === 'inline' && opened);
  html.classList.toggle('compact', frameHeight < 500);
}
/** Show more: full screen where the host has it, otherwise the card opens in place and scrolls. */
function showMore() {
  if (mode === 'fullscreen') return Promise.resolve();
  var inPlace = function () { if (mode !== 'fullscreen') { opened = true; peekClass(); paintChrome(); relayout(); reportSize(true); } };
  return canFull ? requestMode('fullscreen').then(inPlace) : Promise.resolve(inPlace());
}
function showLess() {
  opened = false;
  peekClass();
  paintChrome();
  scroller().scrollTop = 0;
  relayout();
}
var lastSize = 0;
/** Never ask for less than this, whatever was measured. */
var MIN_HEIGHT = 240;
/** The height the inline card needs: what its content takes, never more than the frame Cowork gives. */
function inlineHeight() {
  if (mode !== 'inline' || opened || !lib) return frameHeight;
  var page = document.getElementById('page'), more = document.getElementById('more');
  // Nothing laid out yet (a hidden frame): keep the frame's height rather than ask for none.
  if (!page || !page.offsetHeight) return frameHeight;
  var needed = page.offsetHeight + (more && !more.hidden ? more.offsetHeight : 0);
  return Math.max(MIN_HEIGHT, Math.min(frameHeight, Math.ceil(needed)));
}
function reportSize(force) {
  var height = inlineHeight();
  // The card keeps to the height it asked for, even where a host leaves the frame taller.
  if (mode === 'inline') html.style.setProperty('--card-h', height + 'px');
  if (!ready || mode !== 'inline') return;
  if (!force && height === lastSize) return;
  lastSize = height;
  notify('ui/notifications/size-changed', { height: height });
}
var layoutQueued = false;
var nextFrame = window.requestAnimationFrame ? function (f) { window.requestAnimationFrame(f); } : function (f) { setTimeout(f, 16); };
/** After a view is drawn or the frame changes: the cards that fit, the Show more strip, then the height. */
function relayout() {
  if (layoutQueued) return;
  layoutQueued = true;
  nextFrame(function () { layoutQueued = false; layoutInline(); });
}

handlers['ui/notifications/tool-input'] = function (p) { if (!started) openFrom((p && p.arguments) || {}); };
handlers['ui/notifications/tool-result'] = function (p) {
  var s = structured(p);
  if (s && s.skills && s.industries) { setLibrary(s); if (s.open && !started) openFrom(s.open); else render(); }
};
handlers['ui/notifications/host-context-changed'] = hostContext;
handlers['ui/notifications/tool-cancelled'] = function () { if (!lib) showProblem('The request was cancelled. Ask Cowork to open the scenario library again.'); };

/* ---------- the library ---------- */
var lib = null, byName = {}, indById = {}, fnById = {}, details = {}, loading = {}, movies = {}, loadingLib = null, cards = [], hay = [];
function setLibrary(c) {
  lib = c; byName = {}; indById = {}; fnById = {};
  // A large library gives its posters' links from one address, to stay within what Cowork passes to an app.
  var base = (c.library && c.library.files) || '';
  c.skills.forEach(function (s) { if (s.poster && !/^https?:/.test(s.poster)) s.poster = base + s.poster; byName[s.skill] = s; });
  c.industries.forEach(function (i) { indById[i.id] = i; });
  c.functions.forEach(function (f) { fnById[f.id] = f; });
  cards = [];
}
function ensureLibrary() {
  if (lib) return Promise.resolve(lib);
  loadingLib = loadingLib || callTool('list_cowork_scenarios', {}).then(function (c) { setLibrary(c); render(); return c; }, function (e) {
    loadingLib = null; showProblem(e.message); throw e;
  });
  return loadingLib;
}
/** A skill by its name or by the scenario_id the catalogue gives it. */
function skillCard(name) {
  if (!lib || !name) return null;
  if (byName[name]) return byName[name];
  for (var i = 0; i < lib.skills.length; i++) if (lib.skills[i].scenario_id === name) return lib.skills[i];
  return null;
}
/** A skill in full (its tasks, inputs, prompts, links and files): read once, when it is first opened. */
function loadSkill(name) {
  if (details[name]) return Promise.resolve(details[name]);
  loading[name] = loading[name] || callTool('get_cowork_scenario', { skill: name }).then(function (d) { details[name] = d; return d; }, function (e) { delete loading[name]; throw e; });
  return loading[name];
}
function industryOf(s) { return indById[s.industry] || { id: s.industry, name: s.industry, emoji: '🏢' }; }
function groupOf(s) { return fnById[s.group] || { id: s.group, name: '', emoji: '' }; }

/* ---------- where we are ---------- */
var S = { view: 'home', ind: 'all', fn: 'all', q: '', skill: null, playing: false };
var started = false, homeScroll = 0, lastCard = null;
function openFrom(a) {
  started = true;
  var view = a.view;
  if (view === 'skill' || view === 'scenario' || a.skill || a.scenario_id) { S.view = 'skill'; S.skill = a.id || a.skill || a.scenario_id; }
  else if (view === 'industry' || a.industry) { S.view = 'home'; S.ind = a.id || a.industry; }
  else if (view === 'function' || a.function) { S.view = 'home'; S.fn = a.id || a.function; }
  if (a.query) S.q = String(a.query);
  render();
}
function openSkill(name, play) {
  var s = skillCard(name);
  if (!s) return;
  if (S.view === 'home') homeScroll = scroller().scrollTop;
  lastCard = s.skill;
  stopMovie();
  S.view = 'skill'; S.skill = s.skill;
  render();
  scroller().scrollTop = 0;
  var h = document.querySelector('.skill-head h1');
  if (h && !play) h.focus({ preventScroll: true });
  if (play) startMovie();
}
function goHome() {
  stopMovie();
  S.view = 'home';
  render();
  scroller().scrollTop = homeScroll;
  var back = lastCard && document.querySelector('.card[data-k="' + lastCard + '"] h3 button');
  if (back) back.focus({ preventScroll: true });
}
function scroller() { return document.getElementById('scroll') || document.body; }

/* ---------- the frame ---------- */
function shell() {
  app.innerHTML = '<div class="app"><div class="scroll" id="scroll"><header class="topbar" id="topbar"></header><div id="page"></div></div><div class="more" id="more" hidden></div></div>';
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(document.getElementById('page'));
}
/** The bar over a full-screen view: the library's name, where we are, and the way back to the chat. */
function paintChrome() {
  var bar = document.getElementById('topbar');
  if (!bar) return;
  var s = S.view === 'skill' ? skillCard(S.skill) : null, ind = s ? industryOf(s) : null;
  bar.innerHTML = (s ? '<button class="btn ghost small" data-act="home">' + icon('arrowLeft') + 'All skills</button>' : '') +
    '<button class="brand" data-act="home" title="All the skills"><span class="mark" aria-hidden="true"></span><span class="name">Copilot Cowork scenario library</span></button>' +
    (ind ? '<span class="here" aria-hidden="true">· ' + esc(ind.emoji + ' ' + ind.name) + '</span>' : '') + '<span class="grow"></span>' +
    (opened && mode === 'inline' ? '<button class="btn small" data-act="less">' + icon('shrink') + 'Show less</button>' : '') +
    (mode === 'fullscreen' ? '<button class="btn small" data-act="mode">' + icon('shrink') + 'Back to the chat</button>' : '');
  document.querySelectorAll('[data-act="mode-open"]').forEach(function (b) { b.hidden = !(canFull && mode === 'inline'); });
}
function showProblem(text) {
  var page = document.getElementById('page');
  if (page) page.innerHTML = '<div class="wrap"><div class="problem" role="alert"><p>' + esc(text) + '</p><button class="btn small" data-act="retry">Try again</button></div></div>';
  relayout();
}
function render() {
  if (!document.querySelector('.app')) shell();
  peekClass();
  var page = document.getElementById('page');
  if (!lib) {
    page.innerHTML = '<section class="hero"><div class="wrap"><div class="eyebrow">Microsoft 365 Copilot Cowork</div><h1>Copilot Cowork scenario library</h1></div></section>' +
      '<div class="wrap"><div class="loading-grid" aria-label="Loading the library">' + '<div class="skeleton"></div>'.repeat(6) + '</div></div>';
  } else if (S.view === 'skill') {
    var found = skillCard(S.skill);
    if (!found) { S.view = 'home'; renderHome(page); toast('That skill is not in the library.'); }
    else { S.skill = found.skill; renderSkill(page); }
  } else renderHome(page);
  paintChrome();
  relayout();
}

/* ---------- the library's home: search, industries, functions and the cards ---------- */
var STEPS = [
  ['Download the skill', 'Choose Skill on any card. You get one zip. Keep it zipped.'],
  ['Add it to Cowork', 'In Cowork, select Plugins in the left menu, then Add > Upload, and choose the zip. Remove any earlier version of the skill first.'],
  ['Start a new conversation', 'Skills load when a conversation starts.'],
  ['Say the skill\'s prompt', 'For example “Help me write my monthly P&L variance commentary”.'],
  ['Choose the information', 'Say “use the sample files” (every skill can create them), use Sample files, or point to your own files.'],
];
function cardHtml(s) {
  var ind = industryOf(s);
  return '<article class="card" data-k="' + esc(s.skill) + '">' +
    '<button class="poster" data-act="watch" data-k="' + esc(s.skill) + '" aria-label="Play the movie: ' + esc(s.title) + (s.movie_length ? ' (' + esc(s.movie_length) + ')' : '') + '">' +
      '<img alt="" loading="lazy" width="1280" height="720" data-k="' + esc(s.skill) + '" src="' + esc(s.poster) + '"><span class="play" aria-hidden="true"></span>' +
      (s.movie_length ? '<span class="len" aria-hidden="true">▶ ' + esc(s.movie_length) + '</span>' : '') + '</button>' +
    '<div class="body"><div class="tag">' + esc(ind.emoji + ' ' + ind.name) + '</div>' +
      '<h3><button class="title" data-act="open" title="' + esc(s.title) + '" data-k="' + esc(s.skill) + '"><span class="t">' + esc(s.title) + '</span></button></h3>' +
      '<p class="who">' + esc(s.persona) + ' · ' + esc(s.function || groupOf(s).name) + '</p>' +
      '<p class="meta" title="' + esc(ind.name + ' · ' + s.persona) + '">' + esc(ind.emoji + ' ' + s.persona) + '</p>' +
      (s.summary ? '<p class="sum">' + esc(s.summary) + '</p>' : '') +
      (s.outputs && s.outputs.length ? '<p class="gets">You get: ' + s.outputs.map(esc).join(' · ') + '</p>' : '') + '</div>' +
    '<div class="links"><button class="watch" data-act="watch" data-k="' + esc(s.skill) + '">' + icon('play') + 'Watch' + (s.movie_length ? ' <span>' + esc(s.movie_length) + '</span>' : '') + '</button>' +
      '<button data-act="get" data-key="skill" data-k="' + esc(s.skill) + '" aria-label="Download skill: ' + esc(s.title) + '">' + icon('download') + 'Skill</button>' +
      '<button data-act="get" data-key="samples" data-k="' + esc(s.skill) + '" aria-label="Download samples: ' + esc(s.title) + '">' + icon('fileSheet') + 'Samples</button>' +
      '<button class="details" data-act="open" data-k="' + esc(s.skill) + '" aria-label="Details: ' + esc(s.title) + '">Details ' + icon('arrowRight') + '</button></div></article>';
}
function renderHome(page) {
  var m = lib.meta, industries = lib.industries.filter(function (i) { return i.count > 0; });
  page.innerHTML =
    '<section class="hero"><div class="wrap"><div class="hero-top"><div class="eyebrow">Microsoft 365 Copilot Cowork</div>' +
      '<button class="btn small" data-act="mode-open" title="Opens the library in full screen">' + icon('expand') + 'Full screen</button></div>' +
      '<h1>Copilot Cowork scenario library</h1>' +
      '<p class="lead">Find a skill by task, role or industry. Watch it at work, try it on made-up sample files, then run it on your own data.</p>' +
      '<ul class="stats"><li><b>' + m.skills + '</b>skills</li><li><b>' + m.industries + '</b>industries</li><li><b>' + m.functions + '</b>functions</li><li><b>' + m.movies + '</b>movies</li></ul>' +
      '<div class="cta"><button class="btn primary" data-act="to-library">Browse the skills</button><button class="btn" data-act="to-how">How to use a skill</button>' +
        '<button class="btn" data-act="link" data-url="' + esc(lib.library.repository) + '">GitHub repository ' + icon('arrowRight') + '</button></div></div></section>' +
    '<details class="how wrap" id="how"><summary><span class="how-title">How to use a skill in Cowork</span>' +
      '<span class="how-hint">Download it · Add it in Plugins · Start a new conversation · Say its prompt · Use the sample files</span>' + icon('chevronRight') + '</summary><ol class="steps">' +
      STEPS.map(function (x) { return '<li><b>' + esc(x[0]) + '</b>' + esc(x[1]) + '</li>'; }).join('') + '</ol>' +
      '<p class="note">The run starts with a welcome card, works through four tasks, saves its files to the output folder and ends with a result card and a “What Cowork did” page. Cowork holds up to 50 custom skills.</p></details>' +
    '<section class="lib wrap" id="library" aria-labelledby="lib-h"><h2 id="lib-h">The skills</h2>' +
      '<div class="controls"><div class="row"><div class="search">' + icon('search') +
        '<input type="search" id="q" placeholder="Search tasks, roles or outputs" aria-label="Search by task, role, prompt or output" autocomplete="off" value="' + esc(S.q) + '"></div>' +
        '<select id="ind" aria-label="Filter by industry"><option value="all">All industries</option>' +
          industries.map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.name) + '</option>'; }).join('') + '</select>' +
        '<select id="fn" aria-label="Filter by business function"><option value="all">All functions</option>' +
          lib.functions.map(function (f) { return '<option value="' + esc(f.id) + '"' + (S.fn === f.id ? ' selected' : '') + '>' + esc(f.emoji + ' ' + f.name) + '</option>'; }).join('') + '</select>' +
        '<span id="count" aria-live="polite"></span></div>' +
        '<div class="chips" id="chips" role="toolbar" aria-label="Filter by industry">' + chip('all', 'All', m.skills) +
          industries.map(function (i) { return chip(i.id, i.emoji + ' ' + i.name, i.count); }).join('') + '</div></div>' +
      '<div class="grid" id="grid">' + lib.skills.map(cardHtml).join('') + '</div>' +
      '<p id="empty" hidden>No skill matches. <button class="btn small" data-act="clear">Clear filters</button></p></section>' +
    '<footer class="foot wrap"><ul>' +
      '<li><b>All sample data is made up.</b> Contoso, Fabrikam, Northwind and the other companies, and every person named, are fictional.</li>' +
      '<li><b>Review the outputs before you use them.</b> Cowork and these skills can make mistakes.</li>' +
      '<li>The movies re-create the Cowork screens from the real cards and files of the example runs, with the processing shown as a time-lapse.</li>' +
      '<li>Library version ' + esc(lib.library.version) + (lib.library.generated ? ' of ' + esc(lib.library.generated) : '') + ', from <button class="btn ghost small" data-act="link" data-url="' + esc(lib.library.gallery) + '">aka.ms/cowork-scenario-library</button>. Provided as is under the MIT licence.</li></ul></footer>';
  cards = Array.prototype.slice.call(document.querySelectorAll('#grid .card'));
  hay = lib.skills.map(function (s) {
    return [s.title, s.persona, s.function, s.summary, (s.outputs || []).join(' '), industryOf(s).name, groupOf(s).name, s.skill.replace(/-/g, ' '), s.words || ''].join(' ').toLowerCase();
  });
  wirePosters(document.getElementById('grid'));
  var q = document.getElementById('q'), fn = document.getElementById('fn');
  q.addEventListener('input', function () { S.q = q.value; apply(); });
  fn.addEventListener('change', function () { S.fn = fn.value; apply(); });
  document.getElementById('ind').addEventListener('change', function (e) { S.ind = e.target.value; apply(); });
  apply();
}
function chip(id, label, n) {
  return '<button type="button" class="chip" data-act="ind" data-ind="' + esc(id) + '" aria-pressed="' + (S.ind === id) + '">' + esc(label) + ' <span class="n">' + n + '</span></button>';
}
/** The cards the search, the industry and the function leave, and how many. */
function apply() {
  if (!lib) return;
  var words = S.q.toLowerCase().split(/\s+/).filter(Boolean), n = 0;
  lib.skills.forEach(function (s, i) {
    var ok = (S.ind === 'all' || s.industry === S.ind) && (S.fn === 'all' || s.group === S.fn) && words.every(function (w) { return hay[i].indexOf(w) >= 0; });
    cards[i].hidden = !ok;
    if (ok) n++;
  });
  var c = document.getElementById('count');
  if (c) c.textContent = n === lib.skills.length ? count(n, 'skill') : n + ' of ' + count(lib.skills.length, 'skill');
  var empty = document.getElementById('empty');
  if (empty) empty.hidden = n > 0;
  document.querySelectorAll('#chips .chip').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-ind') === S.ind)); });
  document.getElementById('ind').value = S.ind;
  relayout();
}
/** A poster that will not load from its link comes through the Studio instead, two at a time, only for the cards in view. */
var posterQueue = [], posterBusy = 0;
function wirePosters(root) {
  if (!root) return;
  root.querySelectorAll('img[data-k]').forEach(function (img) {
    if (img.complete && img.naturalWidth) img.classList.add('on');
    img.addEventListener('load', function () { img.classList.add('on'); relayout(); });
    img.addEventListener('error', function () {
      if (img.getAttribute('data-fallback')) return;
      img.setAttribute('data-fallback', '1');
      posterQueue.push(img);
      pumpPosters();
    }, { once: true });
  });
}
function pumpPosters() {
  while (posterBusy < 2 && posterQueue.length) {
    var img = posterQueue.shift();
    if (!img.isConnected) continue;
    posterBusy++;
    (function (el) {
      viaStudio('library', el.getAttribute('data-k') + '/poster.png').then(function (b64) { el.src = 'data:image/png;base64,' + b64; }, function () { /* the tile keeps its colour */ })
        .then(function () { posterBusy--; pumpPosters(); });
    })(img);
  }
}

/* ---------- one skill ---------- */
var ADD = [
  ['Download the skill', 'Choose Download skill. You get one zip: keep it zipped.'],
  ['Add it to Cowork', 'Select Plugins in the left menu, then Add > Upload, and choose the zip. Remove any earlier version of the skill first.'],
  ['Start a new conversation', 'Skills load when a conversation starts.'],
  ['Say the prompt', 'Copy it from here, or say one of the other ways to start it.'],
  ['Use the sample files', 'Say “use the sample files” (the skill can create them), use Sample files, or point Cowork at your own files.'],
];
/** What a skill does, from its description: the part after its prompt and before the asks that start it and what it is not for. */
function doesText(d) {
  var t = String(d.description || '');
  var at = t.indexOf(': ');
  if (at > 0 && at < 200 && t.slice(0, at).toLowerCase() === String(d.prompt || d.title || '').toLowerCase()) t = t.slice(at + 2);
  t = t.split(/\s+(?:Also use when|Do NOT use|Do not use)\b/)[0].trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : d.summary || '';
}
function renderSkill(page) {
  var s = skillCard(S.skill), ind = industryOf(s), grp = groupOf(s), d = details[s.skill];
  page.innerHTML =
    '<article class="skill' + (S.playing ? ' playing' : '') + '" id="skill" aria-labelledby="skill-h">' +
      '<div class="wrap crumbs"><button class="btn ghost small" data-act="home">' + icon('arrowLeft') + 'All skills</button>' +
        '<span class="tag">' + esc(ind.emoji + ' ' + ind.name) + '</span>' +
        '<button class="btn small full-btn" data-act="mode-open" title="Opens the skill in full screen">' + icon('expand') + 'Full screen</button></div>' +
      '<header class="wrap skill-head"><div class="tag">' + esc(ind.emoji + ' ' + ind.name) + '</div>' +
        '<h1 id="skill-h" tabindex="-1">' + esc(s.title) + '</h1>' +
        '<p class="who">' + esc(s.persona) + ' · ' + esc((grp.emoji ? grp.emoji + ' ' : '') + (s.function || grp.name)) + '</p>' +
        (s.summary ? '<p class="lead">' + esc(s.summary) + '</p>' : '') + '</header>' +
      '<div class="wrap skill-top"><div class="stage"><div class="movie" id="movie">' + posterHtml(s) + '</div>' +
          '<div class="movie-bar"><span>Movie · ' + esc(s.movie_length || '') + ' · a re-creation of Cowork running the skill on its sample files</span><span class="grow"></span>' +
          '<button class="btn small" data-act="stop">' + icon('close') + 'Close the movie</button></div></div>' +
        '<aside class="side" aria-label="Use this skill">' +
          '<div class="panel prompt-panel"><p class="label">Say this in Cowork</p><div class="prompt"><q>' + esc((d && d.prompt) || s.title) + '</q>' +
            '<button class="btn small" data-act="copy" aria-label="Copy the prompt">' + icon('copy') + 'Copy</button></div>' +
            '<p class="hint">Add “with the sample files” to try it on made-up data.</p></div>' +
          (s.outputs && s.outputs.length ? '<p class="gets-line quick-gets"><b>You get:</b> ' + s.outputs.map(esc).join(' · ') + '</p>' : '') +
          '<div class="quick"><button class="btn small" data-act="play">' + icon('play') + 'Watch</button>' +
            '<button class="btn small" data-act="get" data-key="skill">' + icon('download') + 'Skill</button><button class="btn small" data-act="get" data-key="samples">' + icon('fileSheet') + 'Sample files</button>' +
            '<button class="btn small primary" data-act="build">' + icon('wand') + 'Build this demo</button></div>' +
          '<div class="panel files-panel"><p class="label">Get the skill</p><ul class="files" id="files">' + filesHtml(s, d) + '</ul></div>' +
          '<div class="panel build-panel"><h3>Build this demo for my customer</h3><p>Reimagination Studio writes the solution brief from this skill and what you know, builds the workshop, the skills and the demo servers, and brings back the deck, the demo documents and the plugin.</p>' +
            '<button class="btn primary" data-act="build">' + icon('wand') + 'Build this demo for my customer</button></div>' +
        '</aside>' +
        '<section class="section does" id="does" aria-labelledby="does-h">' + doesHtml(s, d) + '</section></div>' +
      '<div class="wrap sections" id="sections">' + sectionsHtml(s, d) + '</div>' +
    '</article>' +
    '<footer class="foot wrap"><ul><li><b>All sample data is made up.</b> Every company and person named is fictional.</li><li><b>Review the outputs before you use them.</b> Cowork and these skills can make mistakes.</li>' +
      '<li>The movie re-creates the Cowork screens from the real cards and files of the example run, with the processing shown as a time-lapse.</li></ul></footer>';
  wirePosters(page);
  if (!d) {
    var name = s.skill;
    loadSkill(name).then(function (full) {
      if (S.view !== 'skill' || S.skill !== name) return;
      var files = document.getElementById('files'), sections = document.getElementById('sections'), does = document.getElementById('does'), q = document.querySelector('.prompt q');
      if (files) files.innerHTML = filesHtml(s, full);
      if (does) does.innerHTML = doesHtml(s, full);
      if (sections) { sections.innerHTML = sectionsHtml(s, full); wirePosters(sections); }
      if (q) q.textContent = full.prompt || s.title;
      relayout();
    }, function (e) {
      if (S.view !== 'skill' || S.skill !== name) return;
      var sections = document.getElementById('sections');
      if (sections) sections.innerHTML = '<div class="problem" role="alert"><p>' + esc(e.message) + '</p><button class="btn small" data-act="retry-skill">Try again</button></div>';
    });
  }
  if (S.playing) startMovie();
}
function posterHtml(s) {
  // The library's posters carry their own "Watch" and the movie's length, so the poster needs only the play button.
  return '<button class="poster" data-act="play" aria-label="Play the movie: ' + esc(s.title) + (s.movie_length ? ' (' + esc(s.movie_length) + ')' : '') + '">' +
    '<img alt="" width="1280" height="720" data-k="' + esc(s.skill) + '" src="' + esc(s.poster) + '"><span class="play" aria-hidden="true"></span></button>';
}
var FILES = [
  ['skill', 'download', 'Download skill', 'The zip to add to Cowork'],
  ['samples', 'fileSheet', 'Sample files', 'Made-up files to try it on'],
  ['example_output', 'package', 'Example output', 'What it made from them'],
  ['what_cowork_did', 'fileText', 'What Cowork did', 'The page the run ends with'],
];
function sizeOf(d, key) {
  var f = d && d.files ? d.files.filter(function (x) { return x.artifact_id.slice(-(key.length + 2)) === '__' + key; })[0] : null;
  return f ? kb(f.bytes) : '';
}
function filesHtml(s, d) {
  return FILES.map(function (f) {
    return '<li><button class="btn" data-act="get" data-key="' + f[0] + '" title="' + esc(f[3]) + '">' + icon(f[1]) + esc(f[2]) +
      '<span class="sub">' + esc(sizeOf(d, f[0]) || f[3]) + '</span></button></li>';
  }).join('') + '<li><button class="btn" data-act="github">' + icon('globe') + 'Details on GitHub<span class="sub">' + icon('arrowRight') + '</span></button></li>';
}
/** What the skill does, with whom it is for, under the movie (full screen only): the skill's description and three facts. */
function doesHtml(s, d) {
  var ind = industryOf(s), grp = groupOf(s);
  if (!d) return '<h2 id="does-h">What it does</h2><div class="skeleton" style="height:16px;width:72%"></div><div class="skeleton" style="height:16px;width:58%;margin-top:10px"></div>';
  return '<h2 id="does-h">What it does</h2><p class="text">' + esc(doesText(d)) + '</p>' +
    '<dl class="facts"><div><dt>Who it is for</dt><dd>' + esc(d.persona) + '</dd></div>' +
      '<div><dt>Industry</dt><dd>' + esc(ind.emoji + ' ' + ind.name) + '</dd></div><div><dt>Function</dt><dd>' + esc((grp.emoji ? grp.emoji + ' ' : '') + d.function.name) + '</dd></div></dl>';
}
function sectionsHtml(s, d) {
  if (!d) {
    return '<section class="section"><h2>The four tasks</h2><div class="tasks">' + '<div class="skeleton" style="height:84px"></div>'.repeat(4) + '</div></section>';
  }
  var inputs = d.inputs || [], shown = inputs.slice(0, 8);
  return '<section class="section" aria-labelledby="tasks-h"><h2 id="tasks-h">The four tasks</h2><ol class="tasks">' +
      (d.tasks || []).map(function (t) { return '<li><span>' + esc(t) + '</span></li>'; }).join('') + '</ol>' +
      '<p class="hint">A run starts with a welcome card, shows each task as it works through it, and ends with a result card.</p></section>' +
    '<div class="two"><section class="section" aria-labelledby="give-h"><h2 id="give-h">What you give</h2><ul class="list" id="inputs">' +
        shown.map(function (x) { return '<li><span class="em">' + icon('fileText') + '</span>' + esc(x) + '</li>'; }).join('') +
        (inputs.length > shown.length ? '<li class="more-items"><button class="btn ghost small" data-act="all-inputs">+ ' + count(inputs.length - shown.length, 'more file') + '</button></li>' : '') + '</ul>' +
        '<p class="hint">Made up in the sample files; your own files when you run it for real.</p></section>' +
      '<section class="section" aria-labelledby="get-h"><h2 id="get-h">What you get</h2><ul class="list">' +
        (d.outputs || []).map(function (x) { return '<li><span class="em">' + outputIcon(x) + '</span>' + esc(x) + '</li>'; }).join('') + '</ul>' +
        '<p class="hint">Every file is saved to the output folder; nothing is sent.</p></section></div>' +
    (d.prompts && d.prompts.length ? '<section class="section" aria-labelledby="asks-h"><h2 id="asks-h">Other ways to start it</h2><ul class="asks">' +
      d.prompts.map(function (p) { return '<li>“' + esc(p) + '”</li>'; }).join('') + '</ul></section>' : '') +
    '<section class="section" aria-labelledby="add-h"><h2 id="add-h">How to add it to Cowork</h2><ol class="add-steps">' +
      ADD.map(function (x) { return '<li><b>' + esc(x[0]) + '</b>' + esc(x[1]) + '</li>'; }).join('') + '</ol></section>' +
    '<div class="build-cta"><div><h2>Build this demo for my customer</h2><p>Reimagination Studio writes the solution brief from this skill and what you know, builds the workshop, the skills and the demo servers, and brings back the deck with the demo movie built in, the demo documents and the Cowork plugin.</p></div>' +
      '<button class="btn primary" data-act="build">' + icon('wand') + 'Build this demo</button></div>' +
    relatedHtml(s);
}
/** Up to three other skills to look at: the same function in other industries first, then the same industry. */
function relatedHtml(s) {
  var pick = lib.skills.filter(function (x) { return x.skill !== s.skill && x.group === s.group && x.industry !== s.industry; })
    .concat(lib.skills.filter(function (x) { return x.skill !== s.skill && x.industry === s.industry; })).filter(function (x, i, all) { return all.indexOf(x) === i; }).slice(0, 3);
  if (!pick.length) return '';
  return '<section class="section" aria-labelledby="rel-h"><h2 id="rel-h">More like this</h2><div class="related">' + pick.map(cardHtml).join('') + '</div></section>';
}

/* ---------- the movie: the library's own player, from its text, in a sandboxed frame ---------- */
/** Starts the movie once its page is ready, as the gallery's ?autoplay=1 does: a page shown from its text has no address to read. */
var AUTOPLAY = '<script>(function(){var n=0,t=setInterval(function(){var b=document.body;if(b&&b.classList.contains("ready")){clearInterval(t);' +
  'var p=document.getElementById("big")||document.getElementById("pp");if(p)p.click();}else if(++n>400){clearInterval(t);}},50);})();<\/script>';
function viaStudio(kind, name) {
  var parts = [];
  function next(offset) {
    return callTool('get_cowork_media', { kind: kind, name: name, offset: offset }).then(function (r) {
      parts.push(r.data);
      return r.done ? parts.join('') : next(r.next_offset);
    });
  }
  return next(0);
}
function fetchText(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }); }
/** A page of the library (the movie, the "What Cowork did" page): from its signed link, else through the Studio. */
function pageText(name, file, url) {
  var key = name + '/' + file;
  if (movies[key]) return Promise.resolve(movies[key]);
  var got = url ? fetchText(url) : Promise.reject(new Error('no link'));
  return got.catch(function () { return viaStudio('library', key).then(function (b64) { return new TextDecoder('utf-8').decode(b64ToBytes(b64)); }); })
    .then(function (t) { movies[key] = t; return t; });
}
function withAutoplay(text) {
  var at = text.toLowerCase().lastIndexOf('</body>');
  return at >= 0 ? text.slice(0, at) + AUTOPLAY + text.slice(at) : text + AUTOPLAY;
}
var movieRun = 0;
function startMovie() {
  var s = skillCard(S.skill), box = document.getElementById('movie'), el = document.getElementById('skill');
  if (!s || !box) return;
  var run = ++movieRun, name = s.skill;
  S.playing = true;
  if (el) el.classList.add('playing');
  box.classList.add('wide');
  if (!box.querySelector('iframe')) {
    var wait = document.createElement('div');
    wait.className = 'loading'; wait.setAttribute('role', 'status'); wait.textContent = 'Loading the movie…';
    box.appendChild(wait);
  }
  relayout();
  // The signed link is the quick way: wait a little for the skill's links when they are on their way, else come through the Studio.
  var links = details[name] ? Promise.resolve(details[name]) : loading[name]
    ? Promise.race([loading[name], new Promise(function (r) { setTimeout(function () { r(null); }, 4000); })]).catch(function () { return null; })
    : Promise.resolve(null);
  links.then(function (d) { return pageText(name, 'movie.html', d && d.links ? d.links.movie : null); }).then(function (text) {
    if (run !== movieRun || S.skill !== name || !S.playing) return;
    var f = document.createElement('iframe');
    f.title = 'Movie: ' + s.title;
    // The movie's own scripts play it; the sandbox keeps them away from this app and from the Studio.
    f.setAttribute('sandbox', 'allow-scripts allow-popups');
    f.setAttribute('allow', 'autoplay; fullscreen');
    f.setAttribute('allowfullscreen', '');
    f.srcdoc = withAutoplay(text);
    box.innerHTML = '';
    box.appendChild(f);
    relayout();
  }, function () {
    if (run !== movieRun) return;
    toast('The movie could not be loaded here.');
    stopMovie();
  });
}
function stopMovie() {
  movieRun++;
  if (!S.playing) return;
  S.playing = false;
  var s = skillCard(S.skill), box = document.getElementById('movie'), el = document.getElementById('skill');
  if (el) el.classList.remove('playing');
  if (box && s) { box.classList.remove('wide'); box.innerHTML = posterHtml(s); wirePosters(box); }
  relayout();
}

/* ---------- files: saved through the host where it can, else opened from their signed links ---------- */
var NAMES = { skill: function (k) { return k + '.zip'; }, samples: function (k) { return k + '-sample-files.zip'; }, example_output: function (k) { return k + '-example-output.zip'; } };
function getFile(name, key) {
  var s = skillCard(name);
  if (!s) return;
  if (!details[name]) toast('Getting the ' + (key === 'skill' ? 'skill' : key === 'samples' ? 'sample files' : 'file') + '…');
  loadSkill(name).then(function (d) {
    if (key === 'what_cowork_did') return showPage(s, d);
    var url = d.links && d.links[key];
    if (!url) { toast('That file is not in the library.'); return; }
    if (!hostCaps.downloadFile) return openLink(url);
    return saveViaHost(d, key, url).catch(function () { return openLink(url); });
  }, function (e) { toast(e.message); });
}
function saveViaHost(d, key, url) {
  var file = (NAMES[key] || function (k) { return k + '-' + key; })(d.skill);
  var art = d.files ? d.files.filter(function (x) { return x.artifact_id.slice(-(key.length + 2)) === '__' + key; })[0] : null;
  toast('Getting ' + file);
  var bytes = fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(bytesToB64).catch(function () {
    // inline: true, so that the file comes whole in the answer, as the host saves it.
    if (!art) throw new Error('no artifact');
    return rawTool('get_artifact', { artifact_id: art.artifact_id, inline: true }).then(function (r) {
      var res = ((r && r.content) || []).filter(function (c) { return c.type === 'resource' && c.resource && c.resource.blob; })[0];
      if (!res) throw new Error('The file did not come inline.');
      return res.resource.blob;
    });
  });
  return bytes.then(function (blob) {
    return request('ui/download-file', { contents: [{ type: 'resource', resource: { uri: 'file:///' + encodeURIComponent(file), mimeType: art ? art.mime_type : 'application/zip', blob: blob } }] }, 30000);
  }).then(function (r) { if (r && r.isError) throw new Error('refused'); toast(file + ' is on its way to your downloads'); });
}
function copyText(text) {
  var done = function () { toast('Copied'); };
  var fallback = function () {
    var area = document.createElement('textarea');
    area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.appendChild(area); area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(area);
    if (ok) done(); else toast('Copying is not available here. Select the text instead.');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
}

/* ---------- dialogs: a page shown in place, and the build form ---------- */
var returnFocus = null;
function openLayer(inner, label) {
  closeLayer();
  returnFocus = document.activeElement;
  var layer = document.createElement('div');
  layer.className = 'layer';
  layer.innerHTML = inner;
  var box = layer.firstElementChild;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', label);
  document.body.appendChild(layer);
  return layer;
}
function closeLayer() {
  var l = document.querySelector('.layer');
  if (!l) return;
  l.parentNode.removeChild(l);
  if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}
/**
 * Where a person sees the "What Cowork did" page in the browser: on the library's own site. The Studio's signed link downloads the page
 * instead, as the Studio never shows a page of the library as itself.
 */
function pageAddress(d) { return (d.urls && d.urls.what_cowork_did) || (d.links && d.links.what_cowork_did) || ''; }
/** The "What Cowork did" page from the example run, shown here as the library shows it, with a way to open it in the browser. */
function showPage(s, d) {
  var go = function () {
    var layer = openLayer('<div class="viewer"><div class="sheet-head"><b>' + icon('fileText') + ' What Cowork did · ' + esc(s.title) + '</b>' +
      '<button class="btn small" data-act="page-browser">' + icon('arrowRight') + 'Open in the browser</button>' +
      '<button class="x" data-act="close" aria-label="Close">×</button></div><div class="loading" style="padding:30px;text-align:center;color:var(--sub)">Loading the page…</div></div>', 'What Cowork did: ' + s.title);
    layer.querySelector('[data-act="close"]').focus();
    pageText(d.skill, 'what-cowork-did.html', d.links && d.links.what_cowork_did).then(function (text) {
      var view = layer.querySelector('.viewer'), wait = layer.querySelector('.loading');
      if (!view || !layer.isConnected) return;
      var f = document.createElement('iframe');
      f.title = 'What Cowork did: ' + s.title;
      // The page needs no script: a sandbox with nothing allowed.
      f.setAttribute('sandbox', '');
      f.srcdoc = text;
      if (wait) wait.parentNode.removeChild(wait);
      view.appendChild(f);
    }, function () { closeLayer(); if (pageAddress(d)) openLink(pageAddress(d)); else toast('The page could not be loaded here.'); });
  };
  // The page needs room: it opens in full screen where the host has it.
  if (mode === 'inline' && canFull) requestMode('fullscreen').then(go); else go();
}
function openBuild() {
  var s = skillCard(S.skill);
  if (!s) return;
  // The form is taller than the card in a chat: it opens in full screen where the host has it.
  if (mode === 'inline' && canFull) { requestMode('fullscreen').then(function () { buildPanel(s); }); return; }
  buildPanel(s);
}
function buildPanel(s) {
  var layer = openLayer('<div class="sheet"><div class="sheet-head"><b>Build this demo for my customer</b><button class="x" data-act="close" aria-label="Close">×</button></div>' +
    '<div class="sheet-body" id="buildbody"><h2>' + esc(s.title) + '</h2>' +
    '<p class="lead">Reimagination Studio builds it for your customer, in your Reimagination Studio workspace:</p>' +
    '<ul class="plan"><li>A solution brief for the customer, from this skill and what you know</li>' +
      '<li>A workshop with the brief as evidence: the analysis, the case, the skills and the demo servers</li>' +
      '<li>The deck with the demo movie built in, the demo documents and the Cowork plugin, to download</li></ul>' +
    '<form class="form" id="buildform" novalidate onsubmit="return false">' +
      '<label>Customer<input type="text" name="customer" maxlength="120" autocomplete="off" placeholder="For example, Contoso Bank"></label>' +
      '<label><span>Persona to target <span class="opt">A role, not a person</span></span><input type="text" name="persona" maxlength="120" value="' + esc(s.persona) + '"></label>' +
      '<label><span>Business unit <span class="opt">Optional</span></span><input type="text" name="unit" maxlength="120" placeholder="' + esc(s.function || groupOf(s).name) + '"></label>' +
      '<label><span>What you know <span class="opt">Meetings, emails, documents, volumes, KPIs and the buyer, by role. No names or contact details.</span></span><textarea name="notes" maxlength="4000"></textarea></label>' +
      '<label>Stage<select name="stage"><option value="pre_workshop">Before meeting the customer</option><option value="post_workshop">After meeting the customer</option></select></label>' +
      '<label class="check"><input type="checkbox" name="m365"><span>Look in my mail, meetings and files for this customer</span></label>' +
      '<p class="hint" style="margin:0">Before the first meeting, use this example and synthetic data. You can attach approved documents in the chat.</p>' +
      '<p class="err" id="builderr" role="alert"></p>' +
      '<div><button class="btn primary" type="button" id="buildgo" data-act="build-send">' + icon('wand') + 'Build this demo</button></div></form></div></div>', 'Build this demo for my customer');
  // A sandboxed frame without allow-forms never submits a form, so the button and the Enter key send it themselves.
  var form = layer.querySelector('#buildform');
  form.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); submitBuild(form, s); } });
  var first = form.querySelector('input[name="customer"]');
  if (first) first.focus();
}
function buildMessage(s, f) {
  var ind = industryOf(s);
  var lines = [
    'Build a new Cowork demo from the Copilot Cowork scenario library skill “' + s.title + '” (skill: ' + s.skill + '; scenario_id: ' + s.scenario_id + '; ' + s.persona + ', ' + (s.function || groupOf(s).name) + ', ' + ind.name + ').',
    'Customer: ' + f.customer,
    'Persona to target: ' + (f.persona || s.persona),
  ];
  if (f.unit) lines.push('Business unit: ' + f.unit);
  lines.push('Stage: ' + (f.stage === 'post_workshop' ? 'after meeting the customer' : 'before meeting the customer'));
  if (f.stage === 'pre_workshop') lines.push('Use synthetic examples. Leave pilot details for discovery, not as agreed facts.');
  if (f.notes) lines.push('What I know: ' + f.notes);
  lines.push('Look in my mail, meetings and files for this customer: ' + (f.m365 ? 'yes' : 'no'));
  lines.push('Use the Reimagination Studio plugin (reimagination-studio-build-demo): call prepare_cowork_demo, write the solution brief and reuse the workshop for this work if there is one. If the task qualifies, build everything and bring back the deck with movie, sample files and plugin.');
  return lines.join('\n');
}
function submitBuild(form, s) {
  var val = function (n) { var el = form.elements[n]; return el ? String(el.value || '').trim() : ''; };
  var f = { customer: val('customer'), persona: val('persona'), unit: val('unit'), notes: val('notes'), stage: val('stage'), m365: Boolean(form.elements.m365 && form.elements.m365.checked) };
  var err = form.querySelector('#builderr'), go = form.querySelector('#buildgo');
  if (!f.customer) { err.textContent = 'Name the customer the demo is for.'; form.elements.customer.focus(); return; }
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(f.notes + ' ' + f.persona + ' ' + f.unit)) { err.textContent = 'Leave out email addresses: name roles, not people.'; return; }
  err.textContent = '';
  go.disabled = true;
  var text = buildMessage(s, f);
  postToChat(text).then(function () {
    var body = document.getElementById('buildbody');
    if (body) {
      body.innerHTML = '<div class="sent"><div class="ok" aria-hidden="true">✓</div><h2>Sent to Cowork</h2><p class="lead" style="margin:8px auto 0;max-width:460px">Cowork now builds the demo of “' + esc(s.title) + '” for ' + esc(f.customer) +
        '. Follow it in the chat: it brings back the deck with the demo movie, the demo documents and the plugin.</p>' +
        '<p style="margin-top:18px;display:flex;flex-wrap:wrap;gap:10px;justify-content:center"><button class="btn" data-act="close">Keep browsing</button>' + (mode === 'fullscreen' ? '<button class="btn primary" data-act="mode">Back to the chat</button>' : '') + '</p></div>';
      var keep = body.querySelector('[data-act="close"]');
      if (keep) keep.focus();
    }
  }, function () {
    go.disabled = false;
    form.setAttribute('data-request', text);
    err.innerHTML = 'Cowork did not take the message. Copy the request and paste it into the chat. <button class="btn small" type="button" data-act="copy-request">' + icon('copy') + 'Copy the request</button>';
  });
}

/* ---------- the card in the chat: what fits, and the strip that opens the rest ---------- */
function layoutInline() {
  peekClass();
  var more = document.getElementById('more');
  if (!more) return;
  var peek = html.classList.contains('peek');
  var label = '', hint = '';
  if (lib && S.view === 'home') {
    var cut = fitCards(peek);
    if (peek && cut) {
      var ind = S.ind !== 'all' ? indById[S.ind] : null, visible = cards.filter(function (c) { return !c.hidden; }).length;
      label = 'Show all ' + count(visible, 'skill') + (ind ? ' in ' + ind.name : S.q.trim() || S.fn !== 'all' ? ' found' : '');
      hint = canFull ? 'Opens the library in full screen' : 'Opens the whole library here';
    }
  } else if (lib && S.view === 'skill' && peek) {
    label = 'Show more';
    hint = 'What it does, the four tasks, what you give and get, and how to add it to Cowork';
  }
  var inner = label ? '<button data-act="more"><span>' + esc(label) + '</span><span class="hint">' + esc(hint) + '</span>' + icon('chevronRight') + '</button>' : '';
  if (more.innerHTML !== inner) more.innerHTML = inner;
  more.hidden = !label;
  var movie = document.getElementById('movie');
  if (movie) {
    // Leave space for the actions below the 16:9 poster, including when a long title wraps.
    var room = frameHeight - more.offsetHeight - document.getElementById('page').offsetHeight + movie.offsetHeight;
    movie.style.maxWidth = peek && movie.offsetHeight ? Math.max(80, room - 2) * 16 / 9 + 'px' : '';
  }
  reportSize();
}
/** In the chat, the rows of cards that fit above the strip; the rest wait for Show more. Returns whether any card was left out. */
function fitCards(peek) {
  var grid = document.getElementById('grid');
  if (!grid) return false;
  var shown = cards.filter(function (c) { return !c.hidden; });
  shown.forEach(function (c) { c.style.display = ''; });
  if (!peek || !shown.length) return false;
  // Reserve one line for Show all and the grid's bottom margin. Measure the rows before hiding any of them.
  var room = frameHeight - 42 - grid.getBoundingClientRect().top - 12, first = shown[0].offsetTop;
  var cut = shown.filter(function (c) { return c.offsetTop !== first && c.offsetTop - first + c.offsetHeight > room; });
  cut.forEach(function (c) { c.style.display = 'none'; });
  return cut.length > 0;
}

/* ---------- what a click does ---------- */
document.addEventListener('click', function (e) {
  var t = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!t) { if (e.target.classList && e.target.classList.contains('layer')) closeLayer(); return; }
  var act = t.getAttribute('data-act'), k = t.getAttribute('data-k');
  switch (act) {
    case 'home': closeLayer(); if (S.view !== 'home') goHome(); else scroller().scrollTop = 0; break;
    case 'open': openSkill(k, false); break;
    case 'watch': openSkill(k, true); break;
    case 'play': startMovie(); break;
    case 'stop': stopMovie(); break;
    case 'ind': S.ind = t.getAttribute('data-ind') || 'all'; apply(); break;
    case 'clear':
      S.q = document.getElementById('q').value = '';
      S.fn = document.getElementById('fn').value = 'all'; S.ind = 'all';
      apply(); document.getElementById('q').focus(); break;
    case 'get': getFile(k || S.skill, t.getAttribute('data-key') || 'skill'); break;
    case 'github': var gs = details[S.skill]; var gu = gs && gs.urls && gs.urls.folder; if (gu) openLink(gu); else loadSkill(S.skill).then(function (d) { if (d.urls && d.urls.folder) openLink(d.urls.folder); }); break;
    case 'copy': var cs = details[S.skill] || skillCard(S.skill); if (cs) copyText(cs.prompt || cs.title); break;
    case 'all-inputs': var list = document.getElementById('inputs'), di = details[S.skill];
      if (list && di) list.innerHTML = di.inputs.map(function (x) { return '<li><span class="em">' + icon('fileText') + '</span>' + esc(x) + '</li>'; }).join(''); relayout(); break;
    case 'build': openBuild(); break;
    case 'build-send': var bf = document.getElementById('buildform'), bs = skillCard(S.skill); if (bf && bs && !t.disabled) submitBuild(bf, bs); break;
    case 'copy-request': var form = document.getElementById('buildform'); if (form) copyText(form.getAttribute('data-request') || ''); break;
    case 'page-browser': var ps = details[S.skill]; if (ps && pageAddress(ps)) openLink(pageAddress(ps)); break;
    case 'close': closeLayer(); break;
    case 'mode': closeLayer(); requestMode(mode === 'fullscreen' ? 'inline' : 'fullscreen'); break;
    case 'mode-open': requestMode('fullscreen'); break;
    case 'more': showMore(); break;
    case 'less': showLess(); break;
    case 'link': var url = t.getAttribute('data-url'); if (url) openLink(url); break;
    case 'to-library': var libEl = document.getElementById('library'); if (libEl) libEl.scrollIntoView({ block: 'start' }); break;
    case 'to-how': var howEl = document.getElementById('how'); if (howEl) { howEl.open = true; howEl.scrollIntoView({ block: 'start' }); } break;
    case 'retry': loadingLib = null; ensureLibrary().catch(function () {}); break;
    case 'retry-skill': render(); break;
  }
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (document.querySelector('.layer')) { closeLayer(); e.preventDefault(); }
});
if (window.matchMedia) {
  var dark = window.matchMedia('(prefers-color-scheme: dark)');
  // Until the host says which theme it shows, the app follows the device.
  html.classList.toggle('dark', dark.matches);
  if (dark.addEventListener) dark.addEventListener('change', function () { if (!themed) html.classList.toggle('dark', dark.matches); });
}
window.addEventListener('resize', relayout);

/* ---------- start: the MCP Apps handshake (Cowork replaces an app that has not finished it within 10 seconds) ---------- */
function initialized() {
  if (ready) return;
  ready = true;
  notify('ui/notifications/initialized', {});
  reportSize(true);
  // The library normally arrives with the tool's result; if it does not (or the app was opened again later), it is fetched.
  setTimeout(function () { if (!lib) ensureLibrary().catch(function () {}); }, 1200);
}
html.style.setProperty('--frame-h', frameHeight + 'px');
peekClass();
render();
request('ui/initialize', { appInfo: { name: 'cowork-scenarios', version: '2.0.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2026-01-26' }, 30000)
  .then(function (r) { hostCaps = (r && r.hostCapabilities) || {}; hostContext(r && r.hostContext); initialized(); }, function () { initialized(); });
setTimeout(initialized, 5000);
window.__scenariosApp = { state: S, get library() { return lib; }, open: openSkill, home: goHome };
})();
