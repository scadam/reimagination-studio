/*
 * The Reimagination Studio start card: an MCP App (SEP-1865, io.modelcontextprotocol/ui) that the Studio serves to Copilot Cowork, opened by
 * show_studio_start when someone asks what the Studio can do. First where the person left off (their three newest organisations, each with its
 * next step and a Continue button), then what they are here to do. Choosing one sends its example to the conversation (ui/message), and the
 * Reimagination Studio plugin's skills take it from there. The footer says whether their GitHub Copilot connection, which runs every
 * Studio step, is set up, with a button that asks Cowork to set it up.
 *
 * Plain JavaScript, no build step: the Studio inlines this file, its style sheet and the card's words in every language it speaks
 * (window.__START_I18N__ and window.__START_LOCALES__, from the Studio's catalogues) into one HTML document.
 *
 * Cowork's rules it keeps (learn.microsoft.com/copilot/cowork/mcp-apps-support): the ui/initialize handshake within 10 seconds; an inline card
 * of at most 620 pixels that tells the host its height, so it fits without a scroll bar; no tool calls (everything arrives with the tool's
 * result), ui/message to the conversation, and ui/open-link for the Studio, which asks the user first and may be declined.
 */
(function () {
'use strict';
var I18N = window.__START_I18N__ || {};
var LOCALES = window.__START_LOCALES__ || [{ code: 'en-GB', label: 'English (UK)' }];
var html = document.documentElement;
var app = document.getElementById('app');
var MAX_HEIGHT = 620;
var CHOICES = ['account', 'workshop'];

function svg(body) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
}
var ICONS = {
  mark: window.__STUDIO_MARK__,
  evidence: svg('<path d="M14 2H5v20h14V7zM14 2v6h5M8 12h8M8 16h5"/>'),
  meeting: svg('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="m10 7 5 3-5 3zM12 17v4M7 21h10"/>'),
  search: svg('<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>'),
  account: svg('<path d="M4 21V4"/><path d="M4 4h12l-2 4 2 4H4"/>'),
  workshop: svg('<rect x="3" y="4" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/><path d="M10 7h4.5a3 3 0 0 1 3 3v4"/><path d="m14.8 11.6 2.7 2.7 2.7-2.7"/>'),
  resume: svg('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  send: svg('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>').replace('<svg ', '<svg class="flip" '),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  ok: svg('<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>'),
  warn: svg('<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17.5v.5"/>'),
  open: svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>')
};

/* ---------- words ---------- */
var lang = 'en-GB';
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function t(key, vars) {
  var here = I18N[lang] || {}, english = I18N['en-GB'] || {};
  var m = here[key] != null ? here[key] : english[key] != null ? english[key] : key;
  return m.replace(/\{(\w+)\}/g, function (w, n) { return vars && vars[n] != null ? String(vars[n]) : ''; });
}
function matchLocale(tag) {
  if (!tag) return '';
  var want = String(tag).toLowerCase(), i;
  for (i = 0; i < LOCALES.length; i++) if (LOCALES[i].code.toLowerCase() === want) return LOCALES[i].code;
  var base = want.split('-')[0];
  for (i = 0; i < LOCALES.length; i++) if (LOCALES[i].code.toLowerCase().split('-')[0] === base) return LOCALES[i].code;
  return '';
}

/* ---------- the host bridge (MCP Apps 2026-01-26) ---------- */
var nextId = 1, pending = {}, handlers = {}, ready = false;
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
    // Every request from the host is answered, so that it never waits on the card.
    if (m.method === 'ui/resource-teardown' || m.method === 'ping') send({ jsonrpc: '2.0', id: m.id, result: {} });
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
    setTimeout(function () { if (pending[id]) { delete pending[id]; no(new Error('timeout')); } }, wait || 30000);
  });
}
function notify(method, params) { send({ jsonrpc: '2.0', method: method, params: params }); }
function structured(r) {
  if (!r) return null;
  if (r.structuredContent) return r.structuredContent;
  try { return JSON.parse(r.content[0].text); } catch (e) { return null; }
}
function postToChat(text) {
  // content is a list of content blocks: hosts refuse a single object
  return request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }, 30000);
}

/* ---------- state and drawing ---------- */
var state = null;   // what the Studio says: the person, their GitHub Copilot connection and the Studio's address
var sent = {};      // the choices already sent to the conversation
var failedText = '';
var view = '', workIQ = false, context = '';

function tile(id) {
  var done = sent[id], what = t('start.' + id + '.text');
  // The description is also the tile's tooltip: a narrow frame shows the tiles without it (html.compact) rather than scroll.
  return '<button class="tile' + (done ? ' done' : '') + '" data-act="choose" data-id="' + id + '" title="' + esc(what) + '"' + (done ? ' disabled' : '') + '>'
    + '<span class="ic">' + (done ? ICONS.check : ICONS[id]) + '</span><span class="tx"><b>' + esc(t('start.' + id + '.title')) + (done ? '' : ICONS.send) + '</b>'
    + '<span class="what">' + esc(what) + '</span>'
    + (done ? '<span class="sent">' + esc(t('start.sent')) + '</span>' : '') + '</span></button>';
}

/* Where the person left off: their newest organisations, each with its next step on the journey. */
function resumeRows() {
  var rows = (state && state.resume) || [];
  if (!rows.length) return '';
  return '<section class="resume"><h2 class="group">' + ICONS.resume + esc(t('start.continue.title')) + '</h2>' + rows.map(function (r, i) {
    var id = 'resume-' + i, done = sent[id], step = t('start.stage.' + r.stage), work = r.work || t('start.continue.briefing');
    return '<div class="row"><span class="who" id="' + id + '" title="' + esc(r.customer + ' · ' + work) + '"><b dir="auto">' + esc(r.customer) + '</b><span dir="auto">' + esc(work) + '</span></span>'
      + '<span class="step">' + esc(t('start.continue.next', { step: step })) + '</span>'
      + '<button class="btn' + (done || i ? '' : ' primary') + '" data-act="resume" data-i="' + i + '" aria-describedby="' + id + '"' + (done ? ' disabled' : '') + '>'
      + (done ? ICONS.check + esc(t('start.sent')) : esc(t('start.continue.go'))) + '</button></div>';
  }).join('') + '</section>';
}

function startTiles() {
  var ids = ((state && state.choices) || CHOICES.map(function (id) { return { id: id }; }))
    .map(function (c) { return c.id; }).filter(function (id) { return CHOICES.indexOf(id) >= 0; });
  return '<h2 class="group">' + esc(t('start.new')) + '</h2><div class="grid">'
    + (ids.indexOf('workshop') >= 0 ? tile('workshop') : '') + tile('evidence') + tile('meeting')
    + (ids.indexOf('account') >= 0 ? tile('account') : '') + '</div>';
}

function taskOptions() {
  var top = '<div class="subhead"><button class="btn" data-act="back">' + esc(t('walkthrough.back')) + '</button><h2>' + esc(t('start.' + view + '.title')) + '</h2></div>';
  if (view === 'workshop') return top
    + '<label class="context">' + esc(t('start.context')) + '<input id="task-context" dir="auto" maxlength="400" autocomplete="off" value="' + esc(context) + '"></label>'
    + '<label class="sources"><input type="checkbox" id="work-iq"' + (workIQ ? ' checked' : '') + '>' + esc(t('start.useWorkIQ')) + '</label>'
    + '<div class="grid"><button class="btn primary" data-act="demo" data-id="known">' + esc(t('start.known')) + '</button>'
    + '<button class="btn" data-act="demo" data-id="choose">' + esc(t('start.choose')) + '</button></div>';
  var rows = (state && state.resume) || [];
  return top + '<div class="options">' + rows.map(function (r, i) {
    if (!r.work || !r.workshop_id) return '';
    return '<button class="btn" data-act="target" data-i="' + i + '"><bdi>' + esc(r.customer) + '</bdi> · <bdi>' + esc(r.work)
      + '</bdi>' + (view === 'meeting' ? ICONS.open : ICONS.send) + '</button>';
  }).join('') + '<button class="btn" data-act="target">' + esc(t('start.byName')) + ICONS.send + '</button></div>';
}

function show(next) {
  var old = view;
  view = next;
  failedText = '';
  render();
  var focus = app.querySelector(next ? '[data-act="back"]' : '[data-id="' + old + '"]');
  if (focus) focus.focus();
}

function footer() {
  var g = state && state.github;
  if (!g) return '';
  var who = g.status === 'connected'
    ? '<p class="who ok">' + ICONS.ok + '<span>' + esc(t('start.connected', { login: g.login || '' })) + '</span></p>'
    : g.status === 'unavailable'
      ? '<p class="who warn">' + ICONS.warn + '<span>' + esc(t('start.unavailable')) + '</span></p>'
      : '<p class="who warn">' + ICONS.warn + '<span>' + esc(t('start.notConnected')) + '</span></p>';
  var acts = '<span class="acts">'
    + (g.status !== 'connected' && g.status !== 'unavailable' ? '<button class="btn primary" data-act="setup">' + esc(t('start.setUp')) + '</button>' : '')
    + (state.web_url ? '<button class="btn" data-act="studio">' + ICONS.open + esc(t('start.openStudio')) + '</button>' : '')
    + '</span>';
  return '<div class="foot">' + who + acts + '</div>';
}

function render() {
  html.lang = lang;
  // Hebrew and Arabic read right to left.
  html.dir = /^(he|ar)(-|$)/i.test(lang) ? 'rtl' : 'ltr';
  app.innerHTML = '<div class="card"><header class="welcome"><div class="bar"><span class="mark">' + ICONS.mark + '</span><h1>' + esc(t('start.title')) + '</h1>'
    + '<button class="btn" data-act="scenario"' + (sent.scenario ? ' disabled' : '') + '>'
    + (sent.scenario ? ICONS.check + esc(t('start.sent')) : ICONS.search + esc(t('start.scenario.title'))) + '</button></div>'
    + '<p class="intro">' + esc(t('start.intro')) + '</p></header>'
    + '<div class="body">' + (view ? taskOptions() : resumeRows() + startTiles())
    + (failedText ? '<p class="note err" role="alert">' + esc(t('start.failed', { text: failedText })) + '</p>' : '') + '</div>'
    + footer() + '</div>';
  layout();
}

var lastHeight = 0, measuring = false;
/**
 * The card's height, told to the host. A card that would be taller than 620 pixels (a narrow frame, or a language with longer words) is
 * drawn compact first: each way to start without its description (the tile's tooltip keeps it).
 * Only a frame too narrow even for that lets the card scroll.
 */
function layout() {
  if (measuring) return;
  measuring = true;
  try {
    html.classList.remove('compact', 'tall');
    var h = Math.ceil(app.getBoundingClientRect().height);
    if (!h) return;
    if (h > MAX_HEIGHT) {
      html.classList.add('compact');
      h = Math.ceil(app.getBoundingClientRect().height);
    }
    html.classList.toggle('tall', h > MAX_HEIGHT);
    if (!ready) return;
    var want = Math.min(MAX_HEIGHT, h);
    if (want === lastHeight) return;
    lastHeight = want;
    notify('ui/notifications/size-changed', { height: want });
  } finally { measuring = false; }
}
if (window.ResizeObserver) new window.ResizeObserver(function () { layout(); }).observe(app);
window.addEventListener('resize', layout);

/* ---------- events ---------- */
function say(text, id) {
  failedText = '';
  if (id) { sent[id] = true; render(); }
  function failed() { if (id) delete sent[id]; failedText = text; render(); }
  postToChat(text).then(function (r) { if (r && r.isError) failed(); }, failed);
}
document.addEventListener('input', function (e) {
  if (e.target.id === 'task-context') context = e.target.value;
});
document.addEventListener('change', function (e) {
  if (e.target.id === 'work-iq') workIQ = e.target.checked;
});
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if (!b || b.disabled) return;
  var act = b.getAttribute('data-act');
  if (act === 'choose') {
    var id = b.getAttribute('data-id');
    if (id === 'account') say(t('start.account.prompt'), id);
    else show(id);
  }
  else if (act === 'back') { workIQ = false; context = ''; show(''); }
  else if (act === 'demo') {
    var prompt = t(b.getAttribute('data-id') === 'known' ? 'start.workshop.prompt' : 'start.choosePrompt');
    show('');
    say(prompt + (context.trim() ? '\n' + context.trim() + '\n' : ' ') + t(workIQ ? 'start.withIQ' : 'start.withoutIQ'), 'workshop');
    workIQ = false; context = '';
  }
  else if (act === 'target') {
    var row = b.hasAttribute('data-i') && state.resume[Number(b.getAttribute('data-i'))];
    if (row && view === 'meeting' && state.web_url) {
      var url = new URL('/w/' + encodeURIComponent(row.workshop_id) + '?tab=demo', state.web_url).href;
      function declined() { failedText = url; render(); }
      request('ui/open-link', { url: url }, 120000).then(function (r) { if (r && r.isError) declined(); }, declined);
      return;
    }
    var task = view;
    show('');
    say(t('start.' + task + '.prompt') + (row ? ' [' + row.workshop_id + ']' : ''), task);
  }
  else if (act === 'scenario') { view = ''; workIQ = false; context = ''; say(t('start.scenario.prompt'), 'scenario'); }
  else if (act === 'resume') {
    var i = Number(b.getAttribute('data-i')), r = state && state.resume && state.resume[i];
    // The workshop's ID goes with the words, so the plugin continues that workshop and no other (an organisation can have several).
    if (r) say(t('start.continue.prompt', { customer: r.customer, work: r.work || t('start.continue.briefing'), step: t('start.stage.' + r.stage) })
      + (r.workshop_id ? ' [' + r.workshop_id + ']' : ''), 'resume-' + i);
  }
  else if (act === 'setup') say(t('start.setUpPrompt'));
  else if (act === 'studio' && state && state.web_url) request('ui/open-link', { url: state.web_url }, 120000).catch(function () { /* declined */ });
});

function hostContext(hc) {
  if (!hc) return;
  if (hc.theme) html.classList.toggle('dark', hc.theme === 'dark');
  if (hc.locale) lang = matchLocale(hc.locale) || lang;
  render();
}
handlers['ui/notifications/host-context-changed'] = hostContext;
handlers['ui/notifications/tool-result'] = function (p) {
  var s = structured(p);
  if (s && s.app === 'studio-start') { state = s; sent = {}; view = ''; workIQ = false; context = ''; failedText = ''; render(); }
};

/* ---------- start: the MCP Apps handshake (Cowork replaces an app that has not finished it within 10 seconds) ---------- */
function initialized() {
  if (ready) return;
  ready = true;
  notify('ui/notifications/initialized', {});
  layout();
}
render();
request('ui/initialize', { appInfo: { name: 'studio-start', version: '1.0.0' }, appCapabilities: { availableDisplayModes: ['inline'] }, protocolVersion: '2026-01-26' }, 30000)
  .then(function (r) { hostContext(r && r.hostContext); initialized(); }, function () { initialized(); });
setTimeout(initialized, 5000);
window.__startCard = { get state() { return state; }, get sent() { return sent; } };
})();
