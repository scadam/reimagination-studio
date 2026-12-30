/*
 * The Reimagination Studio pipeline proposal: an MCP App (SEP-1865, io.modelcontextprotocol/ui) that the Studio serves to Copilot Cowork.
 * It shows what Cowork would add to the CRM for one workshop (an opportunity and a milestone for each wave of the case's rollout) beside what
 * the CRM already holds for the account, each line's state, the totals against the account's target and, once approved, how each write went.
 * Nothing is written until the seller approves: the Approve button sends that to the conversation (ui/message), and Cowork then writes
 * with the CRM tool that is connected. The other button asks for the Excel sheet.
 *
 * Plain JavaScript, no build step: the Studio inlines this file, its style sheet and the card's words in every language it speaks
 * (window.__PIPELINE_I18N__ and window.__PIPELINE_LOCALES__, from the Studio's catalogues) into one HTML document.
 *
 * Cowork's rules it keeps: the ui/initialize handshake within 10 seconds; an inline card of at most 620 pixels that tells the host its
 * height; no tool calls (everything arrives with the tool's result); ui/message to the conversation.
 */
(function () {
'use strict';
var I18N = window.__PIPELINE_I18N__ || {};
var LOCALES = window.__PIPELINE_LOCALES__ || [{ code: 'en-GB', label: 'English (UK)' }];
var html = document.documentElement;
var app = document.getElementById('app');
var MAX_HEIGHT = 620;
var MARK = window.__STUDIO_MARK__;
var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

/* ---------- words and numbers ---------- */
var lang = 'en-GB';
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function t(key, vars) {
  var here = I18N[lang] || {}, english = I18N['en-GB'] || {};
  var m = here[key] != null ? here[key] : english[key] != null ? english[key] : key;
  return m.replace(/\{(\w+)\}/g, function (w, n) { return vars && vars[n] != null ? String(vars[n]) : ''; });
}
function plural(key, count, vars) {
  var form = 'other';
  try { form = new Intl.PluralRules(lang).select(count); } catch (e) { /* the language's rules are unknown: other */ }
  var here = I18N[lang] || {}, english = I18N['en-GB'] || {};
  var k = here[key + '.' + form] != null || english[key + '.' + form] != null ? key + '.' + form : key + '.other';
  var all = { count: num(count) };
  for (var n in vars || {}) all[n] = vars[n];
  return t(k, all);
}
function matchLocale(tag) {
  if (!tag) return '';
  var want = String(tag).toLowerCase(), i;
  for (i = 0; i < LOCALES.length; i++) if (LOCALES[i].code.toLowerCase() === want) return LOCALES[i].code;
  var base = want.split('-')[0];
  for (i = 0; i < LOCALES.length; i++) if (LOCALES[i].code.toLowerCase().split('-')[0] === base) return LOCALES[i].code;
  return '';
}
function num(v) { try { return new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(v); } catch (e) { return String(Math.round(v)); } }
function usd(v) {
  if (v == null || !isFinite(v)) return '—';
  try { return new Intl.NumberFormat(lang, { style: 'currency', currency: 'USD', notation: Math.abs(v) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(v) >= 10000 ? 1 : 0 }).format(v); }
  catch (e) { return '$' + Math.round(v); }
}
function pct(v) { try { return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: v < 0.1 ? 1 : 0 }).format(v); } catch (e) { return Math.round(v * 100) + '%'; } }
function date(d) {
  if (!d) return '';
  try { return new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return d; }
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
  return request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }, 30000);
}

/* ---------- state and drawing ---------- */
var state = null;   // the proposal, as the Studio sends it
var sent = {};      // the choices already sent to the conversation
var failedText = '';
var panel = 'proposed';

function line(l) {
  var shown = l.done || l.state;
  var meta = [t(l.kind === 'opportunity' ? 'pipeline.opportunity' : 'pipeline.milestone'), date(l.due), plural('case.rollout.people', l.users), t('case.aMonthOf', { amount: usd(l.monthly) })];
  var why = l.done === 'unresolved' && l.error ? l.error : l.why;
  var attention = shown === 'conflict' || shown === 'unresolved';
  return '<li class="' + (l.kind === 'milestone' ? 'child' : '') + (attention ? ' attention' : '') + '"><span class="chip ' + esc(shown) + '">' + esc(t('pipeline.state.' + shown)) + '</span>'
    + '<span class="tx"><b>' + esc(l.name) + '</b><span class="meta">' + esc(meta.join(' · ')) + '</span>'
    + (l.match ? '<span class="meta">' + esc([window.__STUDIO_CRM__ || 'CRM', l.match.number, l.match.name].filter(Boolean).join(' · ')) + '</span>' : '')
    + (why ? '<span class="why">' + esc(why) + '</span>' : '') + '</span></li>';
}

function existingList() {
  var rows = (state && state.existing) || [];
  if (!rows.length) return '<p class="none">' + esc(t('pipeline.noneExisting')) + '</p>';
  return '<ul tabindex="0" aria-labelledby="existing">' + rows.map(function (e) {
    var meta = [e.number, date(e.due), e.monthly != null ? t('case.aMonthOf', { amount: usd(e.monthly) }) : '', e.status].filter(Boolean);
    return '<li><span class="tx"><b>' + esc(e.name) + '</b><span class="meta">' + esc(meta.join(' · ')) + '</span></span></li>';
  }).join('') + '</ul>';
}

function totals() {
  var s = state.totals || {};
  var out = '<p>' + esc(t('pipeline.total', { amount: usd(s.monthly), year: usd(s.first_year) })) + '</p>';
  if (s.target != null && s.gap != null) {
    out += '<p>' + esc(t('case.milestone.target', { year: s.fiscal_year || '', target: usd(s.target), gap: usd(s.gap) })) + '</p>';
    if (s.in_year != null) {
      var share = s.share_of_gap != null ? Math.max(0, Math.min(1, s.share_of_gap)) : null;
      var words = share != null ? t('case.milestone.inYear', { amount: usd(s.in_year), year: s.fiscal_year || '', share: pct(s.share_of_gap) }) : t('case.milestone.inYearNoGap', { amount: usd(s.in_year), year: s.fiscal_year || '' });
      if (share != null) out += '<div class="meter" role="img" aria-label="' + esc(words) + '"><span style="width:' + (share * 100).toFixed(1) + '%"></span></div>';
      out += '<p>' + esc(words) + '</p>';
    }
  }
  return '<div class="totals">' + out + '</div>';
}

function body() {
  if (!state) return '<p class="intro">' + esc(t('pipeline.intro')) + '</p>';
  var a = state.approved;
  var done = a && a.current ? a.counts : null;
  var lines = state.lines || [], existing = state.existing || [];
  function heading(key, count) {
    return esc(t('pipeline.' + key)) + ' <span>' + num(count) + '</span>';
  }
  function toggle(key, count) {
    return '<button data-act="panel" data-panel="' + key + '" aria-controls="' + key + '-panel" aria-pressed="' + (panel === key) + '">' + heading(key, count) + '</button>';
  }
  return '<p class="who"><b>' + esc(state.account && state.account.name || state.customer) + '</b> <span>· ' + esc(state.process) + '</span></p>'
    + (done ? '<p class="note ' + (done.unresolved || done.outstanding ? 'warn' : 'ok') + '" role="status">' + esc(t('pipeline.approved', { done: num(done.committed), total: num(done.committed + done.unresolved + done.outstanding) })) + '</p>'
      : '<p class="intro">' + esc(t('pipeline.intro')) + '</p>')
    + (state.filled && !done ? '<p class="note warn">' + esc(t('pipeline.filled')) + '</p>' : '')
    + totals()
    + '<div class="switcher">' + toggle('proposed', lines.length) + toggle('existing', existing.length) + '</div>'
    + '<div class="cols" data-show="' + panel + '"><section id="proposed-panel"><h2 id="proposed">' + heading('proposed', lines.length) + '</h2>'
    + '<ul tabindex="0" aria-labelledby="proposed">' + lines.map(line).join('') + '</ul></section>'
    + '<section id="existing-panel"><h2 id="existing">' + heading('existing', existing.length) + '</h2>' + existingList() + '</section></div>'
    + (failedText ? '<p class="note err" role="alert">' + esc(t('start.failed', { text: failedText })) + '</p>' : '');
}

function footer() {
  if (!state) return '';
  var a = state.approved, approved = a && a.current;
  var toDo = (state.lines || []).some(function (l) { return l.state === 'new' || l.state === 'update'; });
  var acts = '';
  if (!approved && toDo) {
    acts += '<button class="btn primary" data-act="approve"' + (sent.approve ? ' disabled' : '') + '>'
      + (sent.approve ? CHECK + esc(t('start.sent')) : esc(t('pipeline.approve'))) + '</button>';
  }
  acts += '<button class="btn' + (acts ? '' : ' primary') + '" data-act="excel"' + (sent.excel ? ' disabled' : '') + '>' + (sent.excel ? CHECK + esc(t('start.sent')) : esc(t('pipeline.excel'))) + '</button>';
  return '<div class="foot">' + acts + '</div>';
}

function render() {
  html.lang = lang;
  // Hebrew and Arabic read right to left.
  html.dir = /^(he|ar)(-|$)/i.test(lang) ? 'rtl' : 'ltr';
  app.innerHTML = '<div class="card"><header class="bar"><span class="mark">' + MARK + '</span><h1>' + esc(t('pipeline.title')) + '</h1>'
    + '<span class="lead">' + esc(t('start.title')) + '</span></header>'
    + '<div class="body">' + body() + '</div>' + footer() + '</div>';
  layout();
}

var lastHeight = 0, measuring = false;
/** The card's height, told to the host: at most 620 pixels, the lists scrolling inside; only a frame too narrow for that lets it scroll. */
function layout() {
  if (measuring) return;
  measuring = true;
  try {
    html.classList.remove('tall');
    var h = Math.ceil(app.getBoundingClientRect().height);
    if (!h) return;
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
  sent[id] = true;
  render();
  function failed() { delete sent[id]; failedText = text; render(); }
  postToChat(text).then(function (r) { if (r && r.isError) failed(); }, failed);
}
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if (!b || b.disabled || !state) return;
  var act = b.getAttribute('data-act');
  if (act === 'panel') {
    panel = b.getAttribute('data-panel') === 'existing' ? 'existing' : 'proposed';
    app.querySelector('.cols').setAttribute('data-show', panel);
    app.querySelectorAll('[data-panel]').forEach(function (el) { el.setAttribute('aria-pressed', String(el === b)); });
    layout();
    return;
  }
  // The proposal's ID goes with the words, so Cowork approves exactly what the seller saw.
  if (act === 'approve') say(t('pipeline.approvePrompt', { id: state.proposal_id }) + ' [' + state.workshop_id + ']', 'approve');
  else if (act === 'excel') say(t('pipeline.excelPrompt', { id: state.proposal_id }) + ' [' + state.workshop_id + ']', 'excel');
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
  if (s && s.app === 'studio-pipeline') { state = s; sent = {}; panel = 'proposed'; failedText = ''; render(); }
};

/* ---------- start: the MCP Apps handshake (Cowork replaces an app that has not finished it within 10 seconds) ---------- */
function initialized() {
  if (ready) return;
  ready = true;
  notify('ui/notifications/initialized', {});
  layout();
}
render();
request('ui/initialize', { appInfo: { name: 'studio-pipeline', version: '1.0.0' }, appCapabilities: { availableDisplayModes: ['inline'] }, protocolVersion: '2026-01-26' }, 30000)
  .then(function (r) { hostContext(r && r.hostContext); initialized(); }, function () { initialized(); });
setTimeout(initialized, 5000);
window.__pipelineCard = { get state() { return state; }, get sent() { return sent; } };
})();
