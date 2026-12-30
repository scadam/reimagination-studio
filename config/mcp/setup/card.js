/*
 * The Reimagination Studio setup card: an MCP App (SEP-1865, io.modelcontextprotocol/ui) that the Studio serves to Copilot Cowork, opened
 * by set_up_studio. It is the Studio's Settings dialog for someone who has not opened the Studio yet: they connect GitHub Copilot, which
 * runs the Studio's models, and choose the models, the reasoning and the language, without leaving the conversation.
 *
 * Connect opens the Studio's own connect page in the browser (behind the Studio's sign-in), then GitHub's consent, then a page that sends
 * the person back here; the card notices the connection by itself. Save writes the settings the Studio's Settings dialog writes. When the
 * card opened because the Studio could not yet run models for the person, saving also tells Cowork, as their next message, that the Studio
 * is set up, so that the run that was waiting carries on.
 *
 * Plain JavaScript, no build step: the Studio inlines this file, its style sheet and the card's messages in every language the Studio
 * speaks (window.__SETUP_I18N__ and window.__SETUP_LOCALES__, from the Studio's own catalogues) into one HTML document.
 *
 * Cowork's rules it keeps (learn.microsoft.com/copilot/cowork/mcp-apps-support): the ui/initialize handshake within 10 seconds; an inline
 * card of at most 640 pixels that tells the host its height, so it fits without a scroll bar; tools/call only to get_studio_setup and
 * save_studio_setup (both for the app only), and ui/message to the conversation; links with ui/open-link, which asks the user first and may
 * be declined, so the link can also be copied.
 */
(function () {
'use strict';
var I18N = window.__SETUP_I18N__ || {};
var LOCALES = window.__SETUP_LOCALES__ || [{ code: 'en-GB', label: 'English (UK)' }];
var html = document.documentElement;
var app = document.getElementById('app');
var MAX_HEIGHT = 640;
/** How often the card looks for the connection while the person connects in their browser, and for how long. */
var WATCH_EVERY_MS = 4000, WATCH_FOR_MS = 15 * 60 * 1000;
var FIELDS = ['language', 'analysis_model', 'author_model', 'reviewer_model', 'effort'];

function svg(body, width) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (width || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
}
var ICONS = {
  mark: window.__STUDIO_MARK__,
  github: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>',
  check: svg('<path d="M20 6 9 17l-5-5"/>', 2.6),
  open: svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
  copy: svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  refresh: svg('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>')
};

/* ---------- messages ---------- */
var lang = 'en-GB', hostLang = '';
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function message(key) {
  var here = I18N[lang] || {}, english = I18N['en-GB'] || {};
  return here[key] != null ? here[key] : english[key] != null ? english[key] : key;
}
/** A message as text, with its {placeholders} filled in. */
function t(key, vars) { return message(key).replace(/\{(\w+)\}/g, function (w, n) { return vars && vars[n] != null ? String(vars[n]) : ''; }); }
/** A message as HTML: the text escaped, its {placeholders} filled with the HTML given. */
function th(key, parts) { return esc(message(key)).replace(/\{(\w+)\}/g, function (w, n) { return parts && parts[n] != null ? parts[n] : ''; }); }
/** The Studio's language for a host locale: the same tag, else the first of the same language (fr becomes fr-FR), else none. */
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
    if (m.method === 'ui/resource-teardown' || m.method === 'ping') { stopWatching(); send({ jsonrpc: '2.0', id: m.id, result: {} }); }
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
    setTimeout(function () { if (pending[id]) { delete pending[id]; no(new Error(t('setup.failed'))); } }, wait || 60000);
  });
}
function notify(method, params) { send({ jsonrpc: '2.0', method: method, params: params }); }
function structured(r) {
  if (!r) return null;
  if (r.structuredContent) return r.structuredContent;
  try { return JSON.parse(r.content[0].text); } catch (e) { return null; }
}
function callTool(name, args) {
  return request('tools/call', { name: name, arguments: args || {} }, 45000).then(function (r) {
    var s = structured(r);
    if (r && r.isError) throw new Error((s && s.error && s.error.message) || t('setup.failed'));
    return s;
  });
}
function openLink(url) { return request('ui/open-link', { url: url }, 120000); }
function postToChat(text) {
  // content is a list of content blocks: hosts refuse a single object
  return request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }, 30000);
}

/* ---------- state ---------- */
var state = null;          // what the Studio says: the person, their GitHub Copilot connection, the models and their choices
var choice = {}, touched = {};
var firstTime = null;      // the card opened while the Studio could not run models for the person
var view = 'form';         // 'form', or 'done' once a first-time setup is saved
var note = null;           // { kind: 'ok' | 'err', text }
var busy = false, failed = false, told = true, checking = false;
var watchUntil = 0, watchTimer = 0;
var linkShown = false, linkNote = '';

function fromState(field) {
  var s = state.settings;
  if (field === 'language') return s.language || matchLocale(hostLang) || 'en-GB';
  if (field === 'analysis_model') return s.analysis_model || 'default';
  if (field === 'author_model') return s.author_model || 'default';
  if (field === 'reviewer_model') return s.reviewer_model || 'auto';
  return s.effort || 'balanced';
}
function setState(s) {
  if (!s || s.app !== 'studio-setup') return;
  var was = state;
  state = s;
  failed = false;
  if (firstTime === null) firstTime = !s.ready;
  for (var i = 0; i < FIELDS.length; i++) if (!touched[FIELDS[i]]) choice[FIELDS[i]] = fromState(FIELDS[i]);
  lang = choice.language || 'en-GB';
  if (s.ready) { stopWatching(); if (was && !was.ready) { linkShown = false; note = null; } }
  render();
}
function refresh() {
  if (checking) return;
  checking = true;
  callTool('get_studio_setup', {}).then(function (s) { checking = false; setState(s); }, function (e) {
    checking = false;
    if (!state) { failed = true; render(); return; }
    // While watching for the connection a missed look is simply tried again.
    if (!watchUntil) { note = { kind: 'err', text: e.message || t('setup.failed') }; render(); }
  });
}
function watch() {
  watchUntil = Date.now() + WATCH_FOR_MS;
  clearInterval(watchTimer);
  watchTimer = setInterval(function () {
    if (Date.now() > watchUntil) { stopWatching(); render(); return; }
    if (document.visibilityState !== 'hidden') refresh();
  }, WATCH_EVERY_MS);
}
function stopWatching() { watchUntil = 0; clearInterval(watchTimer); watchTimer = 0; }
// Back from the browser tab: look at once rather than at the next tick.
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible' && state && !state.ready && state.github.status !== 'unavailable') refresh();
});

function connectUrl() {
  var url = state.github.connect_url;
  return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'lang=' + encodeURIComponent(lang);
}
function connect() {
  note = null;
  watch();
  render();
  openLink(connectUrl()).then(function (r) {
    if (r && r.isError) { linkShown = true; linkNote = t('setup.linkRefused'); render(); }
  }, function () { linkShown = true; linkNote = t('setup.linkRefused'); render(); });
}
function selectLink() { var input = document.getElementById('link'); if (input) { input.focus(); input.select(); } }
function copyLink() {
  var shown = function (text) { linkShown = true; linkNote = text; render(); selectLink(); };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(connectUrl()).then(function () { shown(t('setup.copied')); }, function () { shown(''); });
    } else shown('');
  } catch (e) { shown(''); }
}

function dirty() {
  for (var i = 0; i < FIELDS.length; i++) if (choice[FIELDS[i]] !== fromState(FIELDS[i])) return true;
  return false;
}
function canSave() { return Boolean(state && state.ready && !busy && (firstTime || !state.models_chosen || dirty())); }
function save() {
  if (!canSave()) return;
  var args = { language: choice.language, analysis_model: choice.analysis_model, author_model: choice.author_model, reviewer_model: choice.reviewer_model };
  if (/^(balanced|max|xhigh|high|medium)$/.test(choice.effort)) args.effort = choice.effort;
  var announce = firstTime;
  busy = true;
  note = null;
  render();
  callTool('save_studio_setup', args).then(function (s) {
    busy = false;
    touched = {};
    if (announce) { view = 'done'; told = true; } else note = { kind: 'ok', text: t('setup.saved') };
    setState(s);
    if (announce) {
      postToChat(t('setup.message', { login: (s.github && s.github.login) || '' })).then(function (r) {
        if (r && r.isError) { told = false; render(); }
      }, function () { told = false; render(); });
    }
  }, function (e) { busy = false; note = { kind: 'err', text: e.message || t('setup.failed') }; render(); });
}

/* ---------- drawing ---------- */
function btn(act, label, kind, icon, disabled) {
  return '<button type="button" class="btn' + (kind ? ' ' + kind : '') + '" data-act="' + act + '"' + (disabled ? ' disabled' : '') + '>' + (icon || '') + '<span>' + esc(label) + '</span></button>';
}
function nameOf(id) {
  for (var i = 0; i < state.models.length; i++) if (state.models[i].id === id) return state.models[i].name;
  return id;
}
function byDefault(id) { return id ? t('common.defaultModel', { model: nameOf(id) }) : t('common.default'); }
function effortName(e) { return e === 'max' ? t('settings.max') : e === 'balanced' ? t('settings.balanced') : e; }
function languageName(code) {
  for (var i = 0; i < LOCALES.length; i++) if (LOCALES[i].code === code) return LOCALES[i].label;
  return code;
}
function field(name, label, options, hint) {
  var id = 'f-' + name, chosen = '';
  var list = options.map(function (o) {
    if (o[0] === choice[name]) chosen = o[1];
    return '<option value="' + esc(o[0]) + '"' + (o[0] === choice[name] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
  }).join('');
  // The chosen option's whole label is the box's tooltip, for when the box is narrower than the label.
  return '<label for="' + id + '">' + esc(label) + '</label><select id="' + id + '" data-field="' + name + '" title="' + esc(chosen) + '"'
    + (hint ? ' aria-describedby="' + id + '-hint"' : '') + '>' + list + '</select>' +
    (hint ? '<p class="hint" id="' + id + '-hint">' + esc(hint) + '</p>' : '');
}
function bar() { return '<header class="bar"><span class="mark">' + ICONS.mark + '</span><h1><b>' + esc(t('setup.title')) + '</b></h1></header>'; }
function who() { return state.user.name + (state.user.email ? ' · ' + state.user.email : ''); }

function loadingView() {
  if (failed) {
    return '<div class="body"><p class="warn flat">' + esc(t('setup.failed')) + '</p><div class="actions">' + btn('retry', t('setup.checkAgain'), '', ICONS.refresh) + '</div></div>';
  }
  return '<div class="body"><div class="loading"><span class="spin"></span>' + esc(t('common.loading')) + '</div></div>';
}

function githubStep() {
  var g = state.github, connected = g.status === 'connected', ok = state.ready;
  var status = connected ? th('settings.githubConnected', { login: '<b>' + esc(g.login) + '</b>' }) : esc(t('settings.githubNotConnected'));
  var action = '';
  if (g.status === 'not_connected') action = btn('connect', t('common.connect'), 'primary', ICONS.open);
  else if (connected && (g.wrong_account || g.problem === 'no_copilot')) action = btn('connect', t('settings.switchAccount'), 'primary', ICONS.open);
  else if (connected && g.problem === 'unreachable') action = btn('check', t('setup.checkAgain'), 'primary', ICONS.refresh);
  var more = '';
  if (g.status === 'unavailable') more += '<p class="warn">' + esc(t('setup.unavailable')) + '</p>';
  if (g.status === 'not_connected' && !watchUntil) {
    var account = g.expected_login ? '— <b class="mono">' + esc(g.expected_login) + '</b>' : esc(window.__STUDIO_ACCOUNT_HINT__ || '');
    // Where the words have no place for it, the account the organisation gave the person follows them.
    more += '<p class="help">' + th('settings.connectHelp', { account: account, different: '<i>Use a different account</i>' })
      + (g.expected_login && message('settings.connectHelp').indexOf('{account}') < 0 ? ' ' + account : '') + '</p>';
  }
  if (connected && g.wrong_account) more += '<p class="warn">' + esc(t('settings.wrongAccount', { expected: g.expected_login })) + '</p>';
  if (connected && g.problem === 'no_copilot') more += '<p class="warn">' + esc(t('setup.noCopilot')) + '</p>';
  if (connected && g.problem === 'unreachable') more += '<p class="warn">' + esc(t('setup.unreachable')) + '</p>';
  if (watchUntil && !ok) {
    more += '<div class="wait"><p><span class="spin"></span><span>' + esc(t('setup.waiting')) + '</span></p>' +
      btn('check', t('setup.checkAgain'), 'plain', ICONS.refresh) + btn('copy', t('setup.copyLink'), 'plain', ICONS.copy) + '</div>';
  }
  if (linkShown && !ok) {
    more += (linkNote ? '<p class="help">' + esc(linkNote) + '</p>' : '') +
      '<div class="link"><input id="link" readonly value="' + esc(connectUrl()) + '" aria-label="' + esc(t('setup.copyLink')) + '"></div>';
  }
  return '<section class="step' + (ok ? ' ok' : '') + '"' + (ok ? '' : ' aria-current="step"') + '><div class="row"><span class="num">' + (ok ? ICONS.check : '1') + '</span>' +
    '<div class="grow"><h2>' + esc(t('setup.githubStep')) + '</h2><div class="sub">' + ICONS.github + '<span>' + status + '</span></div></div>' +
    action + '</div>' + more + '</section>';
}

function modelsStep() {
  var rows = field('language', t('settings.language'), LOCALES.map(function (l) { return [l.code, l.label]; }));
  if (state.ready) {
    var models = state.models.map(function (m) { return [m.id, m.name]; });
    rows += field('analysis_model', t('settings.analysis'), [['default', byDefault(state.defaults.analysis)]].concat(models));
    rows += field('author_model', t('settings.author'), [['default', byDefault(state.defaults.author)]].concat(models));
    rows += field('reviewer_model', t('settings.reviewer'), [['auto', t('settings.autoReviewShort')], ['none', t('settings.noReview')]].concat(models),
      choice.reviewer_model === 'auto' ? t('settings.autoReview') : '');
    var efforts = [['balanced', t('settings.balanced')], ['max', t('settings.max')]];
    if (choice.effort !== 'balanced' && choice.effort !== 'max') efforts.push([choice.effort, choice.effort]);
    rows += field('effort', t('settings.reasoning'), efforts);
  }
  return '<section class="step"' + (state.ready ? ' aria-current="step"' : '') + '><div class="row"><span class="num">2</span><h2 class="grow">' + esc(t('setup.modelsStep')) + '</h2></div>' +
    '<div class="grid">' + rows + '</div>' + (state.ready ? '' : '<p class="later">' + esc(t('setup.modelsLater')) + '</p>') + '</section>';
}

function formView() {
  var label = firstTime ? t('setup.saveContinue') : t('common.save');
  return '<div class="body">' + (state.ready ? '' : '<p class="intro">' + esc(t('setup.intro')) + '</p>') + githubStep() + modelsStep() +
    (note ? '<p class="note ' + note.kind + '" role="status">' + esc(note.text) + '</p>' : '') + '</div>' +
    '<footer class="foot"><span class="who grow" title="' + esc(who()) + '">' + esc(who()) + '</span>' +
    (state.ready ? btn('save', label, 'primary', busy ? '<span class="spin"></span>' : '', !canSave()) : '') + '</footer>';
}

function doneView() {
  var s = state.settings;
  var row = function (label, value) { return '<dt>' + esc(label) + '</dt><dd title="' + esc(value) + '">' + esc(value) + '</dd>'; };
  return '<div class="body"><div class="done" role="status"><span class="tick">' + ICONS.check + '</span><div class="grow">' +
    '<b>' + esc(t('setup.done')) + '</b><p>' + esc(told ? t('setup.doneHint') : t('setup.tellCowork')) + '</p><dl>' +
    row('GitHub Copilot', state.github.login || '') +
    row(t('settings.analysis'), s.analysis_model ? nameOf(s.analysis_model) : byDefault(state.defaults.analysis)) +
    row(t('settings.author'), s.author_model ? nameOf(s.author_model) : byDefault(state.defaults.author)) +
    row(t('settings.reviewer'), s.reviewer_model === 'auto' || !s.reviewer_model ? t('settings.autoReviewShort') : s.reviewer_model === 'none' ? t('settings.noReview') : nameOf(s.reviewer_model)) +
    row(t('settings.reasoning'), effortName(s.effort)) +
    row(t('settings.language'), languageName(s.language || lang)) +
    '</dl></div></div></div>' +
    '<footer class="foot"><span class="who grow" title="' + esc(who()) + '">' + esc(who()) + '</span>' + btn('edit', t('common.edit'), '') + btn('studio', t('setup.openStudio'), '', ICONS.open) + '</footer>';
}

function render() {
  html.lang = lang;
  // Hebrew and Arabic read right to left.
  html.dir = /^(he|ar)(-|$)/i.test(lang) ? 'rtl' : 'ltr';
  var active = document.activeElement && document.activeElement.id;
  app.innerHTML = '<div class="card">' + bar() + (state ? (view === 'done' ? doneView() : formView()) : loadingView()) + '</div>';
  if (active) { var el = document.getElementById(active); if (el && !el.disabled) el.focus(); }
  layout();
}

/* ---------- size: the frame takes the card's height, so nothing scrolls ---------- */
var lastHeight = 0;
function layout() {
  var card = app.firstElementChild;
  if (!card) return;
  var h = Math.ceil(card.getBoundingClientRect().height);
  if (!h) return;
  html.classList.toggle('tall', h > MAX_HEIGHT);
  if (!ready) return;
  var want = Math.min(MAX_HEIGHT, h);
  if (want === lastHeight) return;
  lastHeight = want;
  notify('ui/notifications/size-changed', { height: want });
}
if (window.ResizeObserver) new window.ResizeObserver(function () { layout(); }).observe(app);
window.addEventListener('resize', layout);

/* ---------- events ---------- */
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if (!b || b.disabled) return;
  switch (b.getAttribute('data-act')) {
    case 'connect': connect(); break;
    case 'check': note = null; refresh(); break;
    case 'retry': failed = false; render(); refresh(); break;
    case 'copy': copyLink(); break;
    case 'save': save(); break;
    case 'edit': view = 'form'; firstTime = false; note = null; render(); break;
    case 'studio': openLink(state.web_url).catch(function () { /* declined */ }); break;
  }
});
document.addEventListener('change', function (e) {
  var name = e.target && e.target.getAttribute && e.target.getAttribute('data-field');
  if (!name) return;
  choice[name] = e.target.value;
  touched[name] = true;
  note = null;
  if (name === 'language') lang = choice.language;
  render();
});

function hostContext(hc) {
  if (!hc) return;
  if (hc.theme) html.classList.toggle('dark', hc.theme === 'dark');
  if (hc.locale) {
    hostLang = hc.locale;
    // The person's saved language wins; otherwise Cowork's.
    if (!touched.language && (!state || !state.settings.language)) {
      lang = matchLocale(hostLang) || lang;
      if (state) choice.language = lang;
    }
  }
  render();
}
handlers['ui/notifications/host-context-changed'] = hostContext;
handlers['ui/notifications/tool-result'] = function (p) { setState(structured(p)); };
handlers['ui/notifications/tool-cancelled'] = function () { if (!state) refresh(); };

/* ---------- start: the MCP Apps handshake (Cowork replaces an app that has not finished it within 10 seconds) ---------- */
function initialized() {
  if (ready) return;
  ready = true;
  notify('ui/notifications/initialized', {});
  layout();
  // The setup normally arrives with the tool's result; if it does not (an error, or the card opened again later), it is fetched.
  setTimeout(function () { if (!state) refresh(); }, 1500);
}
render();
request('ui/initialize', { appInfo: { name: 'studio-setup', version: '1.0.0' }, appCapabilities: { availableDisplayModes: ['inline'] }, protocolVersion: '2026-01-26' }, 30000)
  .then(function (r) { hostContext(r && r.hostContext); initialized(); }, function () { initialized(); });
setTimeout(initialized, 5000);
window.__setupCard = { get state() { return state; }, get choice() { return choice; }, refresh: refresh };
})();
