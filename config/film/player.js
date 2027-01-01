/*
 * The Studio's film player: a workshop's concept film (drawn live by the film engine, config/scenarios/app/film-engine.js) with its
 * sound track and its narration beside it, line by line, like lyrics, all in one 1920 by 1080 frame. One document serves two uses:
 *   - mode "player", in the Demo tab: the frame scaled to the tab's width, with the poster, then the film with play, pause,
 *     seek, sound and full screen below it;
 *   - mode "render", on the Studio's server: the frame alone at full size, and window.__film.renderAt(t) to draw any moment,
 *     so that every frame of the deck's MP4 is exactly what the tab shows.
 * Everything on screen is a pure function of the time, so a frame drawn twice is the same frame.
 * The document provides window.__FILM__ = { mode, spec, narration, strings, sound, poster, fonts, css, title, sub } and the engine's
 * createFilm before this script runs. A film in the organisation's brand has spec.brand (lib/film/brand.ts): the engine draws its colours and,
 * on the end card, its logo; the head here carries the logo, or the organisation's name in their colours.
 */
(function () {
  'use strict';
  var D = window.__FILM__ || {};
  var S = D.strings || {};
  var STAGE_W = 1920, END_HOLD = 0.6, LINE_EASE = 0.45;
  var render = D.mode === 'render';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ease(x) { x = clamp(x, 0, 1); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
  function clock(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  var ICON = {
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
    again: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>',
    sound: '<path d="M5 9.5h3.5L13 5.5v13l-4.5-4H5z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M5 9.5h3.5L13 5.5v13l-4.5-4H5z"/><path d="M17 9.5l4 5M21 9.5l-4 5"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  };
  function icon(name) { return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>'; }

  /* ---------- the page ---------- */
  var app = el('div', 'app ' + (render ? 'render' : 'player'));
  app.id = 'app';
  // The screen holds the frame (scaled to fit in the tab) and, in the tab, the poster and the play button over it. The poster is a
  // picture of the whole frame, so the film looks the same before and while it plays.
  var screen = el('div', 'screen');
  var frameBox = el('div', 'frame');
  var head = el('header', 'head');
  head.appendChild(el('div', 'title', D.title || ''));
  if (D.sub) head.appendChild(el('div', 'sub', D.sub));
  // A film in the organisation's brand carries their mark at the head's far end: their logo, else their name in their colours.
  var brand = (D.spec && D.spec.brand) || null;
  var brandMark = null;
  if (brand && (brand.logo || brand.colours)) {
    brandMark = el('div', 'brandmark');
    if (brand.logo) {
      var logo = el('img', 'logo');
      logo.alt = '';
      logo.addEventListener('load', function () { placeMark(); });
      logo.src = brand.logo;
      brandMark.appendChild(logo);
    } else brandMark.appendChild(el('span', 'word', brand.name || ''));
    head.appendChild(brandMark);
  }
  var main = el('div', 'main');
  var stageBox = el('div', 'stagebox');
  var stage = el('div', 'stage');
  var still = el('img', 'still');
  still.alt = '';
  if (D.poster) still.src = D.poster; else still.style.display = 'none';
  var mark = el('button', 'bigplay');
  mark.type = 'button';
  mark.innerHTML = icon('play');
  mark.setAttribute('aria-label', S.play || 'Play');
  var note = el('div', 'note');
  note.hidden = true;
  stageBox.appendChild(stage);
  var chapters = el('div', 'chapters');
  var lyrics = el('aside', 'lyrics');
  lyrics.appendChild(el('div', 'lyrichead', S.narration || 'Narration'));
  var lyricBox = el('div', 'lyricbox');
  var lyricList = el('ol', 'lines');
  lyricBox.appendChild(lyricList);
  lyrics.appendChild(lyricBox);
  var controls = el('div', 'controls');
  controls.innerHTML = '<button type="button" data-part="toggle"></button><input type="range" data-part="seek" min="0" max="1" step="0.1" value="0" aria-label="' + (S.seek || 'Position') + '"><span data-part="time">0:00</span>'
    + '<button type="button" data-part="mute"></button><button type="button" data-part="full"></button>';
  var left = el('div', 'left');
  left.appendChild(stageBox); left.appendChild(chapters);
  main.appendChild(left); main.appendChild(lyrics);
  frameBox.appendChild(head); frameBox.appendChild(main);
  screen.appendChild(frameBox);
  if (!render) { screen.appendChild(still); screen.appendChild(mark); screen.appendChild(note); }
  app.appendChild(screen);
  if (!render) app.appendChild(controls);
  document.body.appendChild(app);

  /**
   * The head's words end where the brand's mark begins (measured again once its logo or its typeface has loaded); a long title gives up a
   * little of its size to the mark rather than its last words.
   */
  function placeMark() {
    if (!brandMark) return;
    head.style.paddingInlineEnd = (56 + brandMark.offsetWidth + 40) + 'px';
    var title = head.querySelector('.title');
    title.style.fontSize = '';
    for (var size = 38; size >= 30 && title.scrollWidth > title.clientWidth; size -= 2) title.style.fontSize = size + 'px';
  }
  placeMark();
  /** The brand's pictures (its logo in the head and on the end card) decoded, so that every frame drawn shows them. */
  function pictures() {
    var all = brandMark ? [].slice.call(brandMark.querySelectorAll('img')) : [];
    if (host && host.shadowRoot) all = all.concat([].slice.call(host.shadowRoot.querySelectorAll('img')));
    return Promise.all(all.map(function (i) { return i.decode ? i.decode().catch(function () { /* drawn without it */ }) : null; }));
  }

  var lines = (D.narration || []).map(function (n) {
    var li = el('li', 'line', n.text);
    li.setAttribute('data-beat', n.beat);
    lyricList.appendChild(li);
    return { beat: n.beat, text: n.text, el: li, at: 0 };
  });
  var chapterDefs = [{ key: 'today', label: S.today || 'Today' }, { key: 'cowork', label: S.cowork || 'With Copilot Cowork' }, { key: 'result', label: S.result || 'The result' }]
    .map(function (c) {
      var e = el('div', 'chapter');
      e.innerHTML = '<span class="label"></span><span class="track"><i></i></span>';
      e.querySelector('.label').textContent = c.label;
      chapters.appendChild(e);
      return { key: c.key, el: e, fill: e.querySelector('i'), from: 0, to: 0 };
    });

  /* ---------- the film ---------- */
  var fontsReady = null;
  /**
   * The film's faces, and for Hebrew and Arabic the faces of their letters (D.scriptFonts, from the fonts installed here). Those are
   * added first, so that a face of the film's own that has a letter (Rubik's Hebrew) is the one used for it.
   */
  function loadFonts() {
    if (fontsReady) return fontsReady;
    if (!window.FontFace || !document.fonts) return (fontsReady = Promise.resolve());
    var faces = (D.scriptFonts || []).concat(D.fonts || []).map(function (f) {
      var src = f.local ? f.local.map(function (n) { return 'local("' + String(n).replace(/["\\]/g, '') + '")'; }).join(', ') : 'url(' + f.url + ')';
      var o = { weight: f.weight, style: f.style };
      if (f.range) o.unicodeRange = f.range;
      var face = new FontFace(f.family, src, o);
      return face.load().then(function () { return face; }, function () { return null; /* the device's own typeface stands in */ });
    });
    fontsReady = Promise.all(faces).then(function (loaded) { loaded.forEach(function (face) { if (face) document.fonts.add(face); }); placeMark(); });
    return fontsReady;
  }

  var runtime = null, host = null, timeline = null;
  /** The engine measures its text while it sets a film up, so the stage is built at full size, unseen, then placed. */
  function build() {
    host = el('div', 'host');
    var shadow = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = D.css || '';
    shadow.appendChild(style);
    var root = el('div');
    root.id = 'root';
    shadow.appendChild(root);
    host.style.position = 'fixed'; host.style.left = '0'; host.style.top = '0'; host.style.opacity = '0'; host.style.pointerEvents = 'none';
    document.body.appendChild(host);
    var page = {
      createElement: function () { return document.createElement('div'); },
      createRange: function () { return document.createRange(); },
      getElementById: function (id) { return shadow.getElementById(id); },
      querySelector: function (s) { return shadow.querySelector(s); },
      querySelectorAll: function (s) { return shadow.querySelectorAll(s); },
      fonts: document.fonts,
    };
    var win = { SPEC: D.spec };
    runtime = window.createFilm(page, win);
    return runtime.init().then(function (info) {
      host.style.position = ''; host.style.left = ''; host.style.top = ''; host.style.opacity = '';
      stage.appendChild(host);
      fit();
      timeline = times(info, win);
      return timeline;
    });
  }

  /** When each narration line, chapter and scene starts, from the engine's own timings. */
  function times(info, win) {
    var marks = info.marks || {}, b = win.BEATS || {}, today = win.TODAY_BEATS || {}, duration = info.duration;
    var product = marks.product || 0, result = marks.result || duration;
    var run = b.run || product + 4, done = b.done || run + 10;
    var beatAt = {
      today: 0.4, pain: today.pain || (marks.lock || 10) - 3, ask: b.type || product + 1.3, reading: run, working: run + (done - run) * 0.4,
      reply: done, output: b.open1 || done + 2.6, review: b.open2 || done + 10, decide: b.decide || result - 6, result: result + 0.4,
    };
    lines.forEach(function (l) { l.at = Math.min(beatAt[l.beat] || 0, duration - 0.5); });
    lines.sort(function (x, y) { return x.at - y.at; });
    lines.forEach(function (l) { lyricList.appendChild(l.el); });
    chapterDefs[0].from = 0; chapterDefs[0].to = marks.lock || product;
    chapterDefs[1].from = chapterDefs[0].to; chapterDefs[1].to = result;
    chapterDefs[2].from = result; chapterDefs[2].to = duration;
    return { duration: duration, marks: marks, beats: beatAt, cues: win.CUES || [], poster: result + 2.6, warn: info.warn || [] };
  }

  function fit() {
    if (!render) frameBox.style.transform = 'scale(' + ((screen.clientWidth || STAGE_W) / STAGE_W) + ')';
    if (!host) return;
    var w = stage.clientWidth || STAGE_W;
    host.style.transform = 'scale(' + (w / STAGE_W) + ')';
  }

  /** Everything on screen at one moment: the film, the narration line and the chapters. */
  var lastLine = -2;
  function draw(t) {
    if (!runtime || !timeline) return;
    runtime.render(Math.min(t, timeline.duration - END_HOLD));
    var now = -1;
    for (var i = 0; i < lines.length; i++) if (t >= lines[i].at) now = i;
    if (now !== lastLine || render) {
      lines.forEach(function (l, i) { l.el.className = 'line' + (i === now ? ' now' : i < now ? ' past' : ''); });
      lastLine = now;
    }
    // The list scrolls so that the current line sits two fifths of the way down, easing from the previous line's place.
    if (lines.length) {
      var box = lyricBox.clientHeight || 600, at = function (i) { return i < 0 ? 0 : lines[i].el.offsetTop - box * 0.4 + lines[i].el.offsetHeight / 2; };
      var from = at(now - 1), to = at(now), k = now < 0 ? 0 : ease((t - lines[now].at) / LINE_EASE);
      lyricList.style.transform = 'translateY(' + (-Math.max(0, from + (to - from) * k)) + 'px)';
    }
    chapterDefs.forEach(function (c) {
      var p = clamp((t - c.from) / Math.max(0.01, c.to - c.from), 0, 1);
      c.fill.style.width = (p * 100).toFixed(2) + '%';
      c.el.className = 'chapter' + (t >= c.from && t < c.to ? ' on' : p >= 1 ? ' done' : '');
    });
  }

  /* ---------- on the server: draw any moment ---------- */
  if (render) {
    var ready = Promise.resolve().then(loadFonts).then(build).then(function (tl) {
      return pictures().then(function () {
        placeMark();
        still.style.display = 'none'; mark.style.display = 'none';
        draw(0);
        return tl;
      });
    });
    window.__film = { ready: ready, renderAt: function (t) { draw(t); } };
    return;
  }

  /* ---------- in the tab: play it ---------- */
  var audio = new Audio();
  audio.preload = 'auto';
  var state = { phase: 'idle', playing: false, ended: false, muted: false, sound: false, time: 0, seconds: 0 };
  var anchorFilm = 0, anchorClock = 0, frameId = 0, startedOnce = false;
  var soundReady = new Promise(function (resolve) {
    if (!D.sound) { resolve(false); return; }
    var done = false;
    audio.addEventListener('loadedmetadata', function () { if (!done) { done = true; resolve(true); } }, { once: true });
    audio.addEventListener('error', function () { if (!done) { done = true; resolve(false); } }, { once: true });
    setTimeout(function () { if (!done) { done = true; resolve(audio.readyState >= 1); } }, 12000);
    audio.src = D.sound;
    audio.load();
  });
  audio.addEventListener('playing', function () { anchor(audio.currentTime); });

  function anchor(s) { anchorFilm = s; anchorClock = performance.now(); }
  function paint() {
    var live = state.phase === 'live';
    mark.style.display = !state.playing ? '' : 'none';
    mark.innerHTML = icon(state.phase === 'loading' ? 'play' : state.ended ? 'again' : 'play');
    mark.className = 'bigplay' + (state.phase === 'loading' ? ' wait' : '');
    still.style.visibility = live ? 'hidden' : '';
    note.hidden = !(state.phase === 'failed' || (live && !state.sound && D.sound));
    note.textContent = state.phase === 'failed' ? (S.failed || 'The movie could not be played here.') : (S.noSound || 'The sound could not be loaded; the movie plays without it.');
    var q = function (p) { return controls.querySelector('[data-part="' + p + '"]'); };
    q('toggle').innerHTML = icon(state.playing ? 'pause' : state.ended ? 'again' : 'play');
    q('toggle').setAttribute('aria-label', state.playing ? (S.pause || 'Pause') : (S.play || 'Play'));
    var silent = state.muted || !state.sound;
    q('mute').innerHTML = icon(silent ? 'mute' : 'sound');
    q('mute').disabled = !state.sound;
    q('mute').setAttribute('aria-label', silent ? (S.unmute || 'Sound on') : (S.mute || 'Sound off'));
    var full = Boolean(document.fullscreenElement);
    q('full').innerHTML = icon(full ? 'exit' : 'full');
    q('full').setAttribute('aria-label', full ? (S.exitFull || 'Exit full screen') : (S.full || 'Full screen'));
    var seek = q('seek');
    seek.max = String(Math.max(1, state.seconds));
    if (document.activeElement !== seek) seek.value = String(Math.min(state.time, state.seconds));
    q('time').textContent = clock(state.time) + ' / ' + clock(state.seconds || D.seconds || 0);
    controls.classList.toggle('off', !live);
  }
  function start() {
    if (state.phase === 'loading') return;
    if (state.phase === 'live') { toggle(); return; }
    state.phase = 'loading'; paint();
    Promise.all([loadFonts(), soundReady]).then(function (r) {
      return build().then(function (tl) { return { tl: tl, sound: r[1] }; });
    }).then(function (x) {
      state.phase = 'live'; state.sound = x.sound; state.seconds = x.tl.duration; state.time = 0;
      draw(0);
      play();
    }, function () { state.phase = 'failed'; paint(); });
  }
  function tick() {
    if (!state.playing) return;
    var t = anchorFilm + (performance.now() - anchorClock) / 1000;
    if (state.sound && !audio.paused && !audio.seeking && audio.readyState > 2 && Math.abs(audio.currentTime - t) > 0.12) { anchor(audio.currentTime); t = audio.currentTime; }
    if (t >= state.seconds) { audio.pause(); state.playing = false; state.ended = true; state.time = state.seconds; draw(state.seconds); paint(); return; }
    state.time = t;
    draw(t);
    paint();
    frameId = requestAnimationFrame(tick);
  }
  function play() {
    if (state.phase !== 'live' || state.playing) return;
    if (state.ended) { state.time = 0; state.ended = false; }
    anchor(state.time);
    if (state.sound) {
      try { audio.currentTime = state.time; } catch (e) { /* not seekable yet */ }
      audio.muted = state.muted;
      var p = audio.play();
      if (p && p.catch) p.catch(function () { state.muted = true; audio.muted = true; paint(); });
    }
    state.playing = true; startedOnce = true;
    paint();
    cancelAnimationFrame(frameId);
    frameId = requestAnimationFrame(tick);
  }
  function pause() {
    if (!state.playing) return;
    cancelAnimationFrame(frameId);
    audio.pause();
    state.playing = false;
    paint();
  }
  function toggle() { if (state.phase !== 'live') start(); else if (state.playing) pause(); else play(); }
  function seek(to) {
    if (state.phase !== 'live') return;
    to = clamp(to, 0, state.seconds);
    state.time = to; state.ended = false;
    anchor(to);
    if (state.sound) { try { audio.currentTime = to; } catch (e) { /* not seekable */ } }
    draw(to);
    paint();
  }

  // A click on the play button or anywhere on the film plays or pauses it; a click on a narration line goes to that line.
  screen.addEventListener('click', function (e) {
    if (lyrics.contains(e.target) && state.phase === 'live') return;
    if (state.phase === 'live') toggle(); else start();
  });
  controls.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var part = b.getAttribute('data-part');
    if (part === 'toggle') toggle();
    if (part === 'mute') { state.muted = !state.muted; audio.muted = state.muted; if (!state.muted && state.playing && audio.paused) { try { audio.currentTime = state.time; } catch (x) { /* */ } audio.play().catch(function () {}); } paint(); }
    if (part === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else if (app.requestFullscreen) app.requestFullscreen().catch(function () {}); }
  });
  controls.querySelector('[data-part="seek"]').addEventListener('input', function (e) { seek(Number(e.target.value)); });
  lyricList.addEventListener('click', function (e) {
    if (state.phase !== 'live') return;
    var li = e.target.closest('li');
    var line = lines.find(function (l) { return l.el === li; });
    if (!line) return;
    seek(line.at + 0.01);
    if (!state.playing) play();
  });
  document.addEventListener('keydown', function (e) {
    if (e.target && /input|textarea/i.test(e.target.tagName) && e.target.type !== 'range') return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
    if (e.key === 'ArrowRight') seek(state.time + 5);
    if (e.key === 'ArrowLeft') seek(state.time - 5);
    if (e.key === 'f') controls.querySelector('[data-part="full"]').click();
    if (e.key === 'm' && state.sound) controls.querySelector('[data-part="mute"]').click();
  });
  document.addEventListener('fullscreenchange', function () { app.classList.toggle('fullscreen', Boolean(document.fullscreenElement)); setTimeout(function () { fit(); if (timeline) draw(state.time); }, 60); paint(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  if (window.ResizeObserver) new ResizeObserver(function () { fit(); if (timeline) draw(state.time); }).observe(screen);
  fit();
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || e.data.film !== 'command') return;
    if (e.data.do === 'play') start();
    if (e.data.do === 'pause') pause();
  });
  // The tab sizes its frame to the player, so that the frame never scrolls: the height goes to the page whenever it changes (not in full screen).
  var sentHeight = 0;
  function sendHeight() {
    if (window.parent === window || document.fullscreenElement) return;
    var h = Math.ceil(app.getBoundingClientRect().height);
    if (h && Math.abs(h - sentHeight) > 1) { sentHeight = h; window.parent.postMessage({ film: 'size', height: h }, '*'); }
  }
  if (window.ResizeObserver) new ResizeObserver(sendHeight).observe(app);
  window.addEventListener('load', sendHeight);
  setTimeout(sendHeight, 50);
  window.__film = { state: state, start: start, pause: pause, seek: seek, draw: draw, timeline: function () { return timeline; }, started: function () { return startedOnce; } };
  paint();
})();
