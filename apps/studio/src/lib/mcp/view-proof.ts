/**
 * The proof a designed view passes before it is saved: the view's page is opened in headless Chromium inside a sandboxed frame, as Cowork
 * opens it (the same content security policy: nothing from the network), behind a host that speaks the MCP Apps bridge and answers the
 * view's tool calls from a copy of the server's data. The harness checks, in light and dark, inline and full screen:
 * - no error: no exception, no console error, nothing blocked by the policy, no failed tool call;
 * - something meaningful: text, and the figures the view says it shows, inside the first BUDGET.height pixels; no "undefined" or "NaN";
 *   the view reads its data (it changes when the result does) and copes with an empty result;
 * - it fits: at 640 and 720 pixels wide no taller than BUDGET.height, at 400 no taller than the frame Cowork gives (BUDGET.max); no
 *   horizontal overflow and no scroll bar inside it; the height it reports is its height;
 * - full screen works both ways;
 * - nothing happens without a click: no message to the conversation, no write and no change of display mode on load; every button can
 *   be clicked without an error, and a write only after the person confirms in the SDK's sheet; the main action (data-main) does what
 *   the view is for (a review commits and reports to the conversation, a choice is sent to the conversation);
 * - text contrast is at least 4.5:1 (3:1 for large text).
 * It returns the problems (to send back to the model), the screenshots (for the visual review) and the heights.
 */
import type { Browser, Frame } from 'playwright-core';
import { coworkPolicy } from '../admin/cowork-rules';
import { chromiumPath } from '../production/binaries';
import { execute, ToolError } from './executor';
import { fitForView } from './servers';
import type { Dataset, DemoTool } from './types';

/** The chat's budget: a view answers within 440 pixels at 640 wide; Cowork's inline frame is at most 720 wide and about 620 high. */
export const BUDGET = { width: 640, height: 440, max: 620, widths: [640, 720, 400] as const, full: { width: 960, height: 720 } };

/** What the harness needs: the page, the tool that opens it with its arguments, the server's tools and data, and what the view is for. */
export type ProofInput = {
  html: string;
  opener: DemoTool;
  args: Record<string, unknown>;
  tools: DemoTool[];
  data: Dataset;
  purpose: 'collect' | 'review' | 'present' | 'record';
  /** Figures and words the view says it shows at a glance. */
  expects?: string[];
  /** The write a review commits with (its main action must call it). */
  commit?: string;
  locale?: string;
};
/** A screenshot of the view: inline (light, dark) or full screen. */
export type Shot = { name: string; png: Buffer; width: number; height: number };
/** What the harness found: problems (the view must not be saved with them), notes, screenshots, heights by width and how long it took. */
export type Proof = { problems: string[]; notes: string[]; shots: Shot[]; heights: Record<string, number>; ms: number };

type CallResult = { content: { type: 'text'; text: string }[]; structuredContent?: Record<string, unknown>; isError: boolean };
type Logged = { at: number; method: string | null; id?: number | string; params?: Record<string, unknown> };
type Measure = {
  parts: string[]; height: number; overflowX: number; wide: string[]; scrollers: string[]; scrollY: number; text: string; visible: string;
  rendered: number; errors: string[]; mode: string;
};

/** The made-up origin the host page is served from inside the browser (nothing goes to the network). */
const PROOF_ORIGIN = 'https://proof.studio.invalid';

/** The host: a page with the view in a sandboxed frame, answering the bridge the way Cowork does. */
const HOST = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#dfe1e6}#f{display:block;border:0;background:#fff}</style></head>
<body><iframe id="f" sandbox="allow-scripts allow-forms" title="view"></iframe><script>
(function () {
  var f = document.getElementById('f');
  var H = window.__host = { log: [], theme: 'light', mode: 'inline', height: 0, width: 640, max: 620, result: null, args: {}, tool: '', locale: 'en-GB', full: { width: 960, height: 720 } };
  function post(m) { if (f.contentWindow) f.contentWindow.postMessage(m, '*'); }
  function ctx() {
    return { theme: H.theme, displayMode: H.mode, availableDisplayModes: ['inline', 'fullscreen'], locale: H.locale, platform: 'web',
      containerDimensions: H.mode === 'inline' ? { maxWidth: 720, maxHeight: H.max } : { width: H.full.width, height: H.full.height },
      toolInfo: { tool: { name: H.tool } } };
  }
  function size() {
    if (H.mode === 'fullscreen') { f.style.width = H.full.width + 'px'; f.style.height = H.full.height + 'px'; }
    else { f.style.width = H.width + 'px'; f.style.height = (H.height > 0 ? Math.min(H.max, H.height) : 1200) + 'px'; }
  }
  window.__setMode = function (m) { H.mode = m; size(); post({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { displayMode: m, containerDimensions: ctx().containerDimensions } }); };
  window.__theme = function (t) { H.theme = t; post({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { theme: t } }); };
  window.__width = function (w) { H.width = w; size(); };
  window.__load = function (html, o) {
    H.log = []; H.args = o.args; H.result = o.result; H.tool = o.tool; H.locale = o.locale; H.theme = o.theme; H.mode = 'inline'; H.height = 0; H.width = o.width; H.max = o.max;
    size(); f.srcdoc = html;
  };
  window.addEventListener('message', function (e) {
    if (e.source !== f.contentWindow) return;
    var m = e.data; if (!m || m.jsonrpc !== '2.0') return;
    H.log.push({ at: Date.now(), method: m.method || null, id: m.id, params: m.params });
    if (!m.method) return;
    function reply(r) { post({ jsonrpc: '2.0', id: m.id, result: r }); }
    function fail(msg, code) { post({ jsonrpc: '2.0', id: m.id, error: { code: code || -32000, message: msg } }); }
    switch (m.method) {
      case 'ui/initialize': reply({ protocolVersion: '2026-01-26', hostInfo: { name: 'Studio proof', version: '1.0.0' }, hostCapabilities: { serverTools: {} }, hostContext: ctx() }); break;
      case 'ui/notifications/initialized':
        post({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: H.args } });
        if (H.result) post({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: H.result });
        break;
      case 'tools/call': window.__call(String(m.params && m.params.name), (m.params && m.params.arguments) || {}).then(reply, function (err) { fail(String(err && err.message || err)); }); break;
      case 'ui/message': reply({}); break;
      case 'ui/request-display-mode': { var next = m.params && m.params.mode === 'fullscreen' ? 'fullscreen' : 'inline'; window.__setMode(next); reply({ mode: next }); break; }
      case 'ui/notifications/size-changed': H.height = Number(m.params && m.params.height) || 0; size(); break;
      case 'ping': case 'ui/open-link': reply({}); break;
      default: if (m.id != null) fail('Method not found: ' + m.method, -32601);
    }
  });
})();
</script></body></html>`;

/*
 * What runs inside the view's frame, as plain JavaScript source: a function handed to the page would carry the helpers some
 * TypeScript transpilers add, which do not exist there.
 */
/** Measures the frame: its height, overflow, inner scroll bars, its text, the text inside the budget, and the SDK's errors. */
const MEASURE_JS = String.raw`(function (budget) {
  var de = document.documentElement, app = document.getElementById('app'), view = document.getElementById('view');
  function describe(el) {
    var cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    var t = (el.textContent || '').trim();
    return el.tagName.toLowerCase() + cls + (t ? ' "' + t.slice(0, 40) + '"' : '');
  }
  var all = view ? Array.prototype.slice.call(view.querySelectorAll('*')) : [];
  /* an element sticks out only if no ancestor inside the frame clips it (an ellipsis or a scroller is not overflow of the page) */
  function clipped(el) {
    for (var a = el.parentElement; a && a !== view; a = a.parentElement) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(a).overflowX) && a.getBoundingClientRect().right <= de.clientWidth + 1) return true;
    }
    return false;
  }
  var wide = all.filter(function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.right > de.clientWidth + 1 && !clipped(el); }).slice(0, 3).map(describe);
  var scrollers = all.filter(function (el) {
    var s = getComputedStyle(el);
    return (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 2) || (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2);
  }).slice(0, 3).map(describe);
  /* the text a person sees without scrolling: text nodes whose box ends inside the budget */
  var seen = [];
  if (view) {
    var walk = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
    for (var n = walk.nextNode(); n; n = walk.nextNode()) {
      var t = (n.textContent || '').trim();
      if (!t) continue;
      var range = document.createRange(); range.selectNodeContents(n);
      var r = range.getBoundingClientRect();
      if (r.width > 0 && r.bottom <= budget && n.parentElement && getComputedStyle(n.parentElement).visibility !== 'hidden') seen.push(t);
    }
  }
  /* the height of each top-level element of the view, so a view that is too tall knows what to trim */
  var parts = view ? Array.prototype.map.call(view.children, function (el) {
    var cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '';
    return el.tagName.toLowerCase() + cls + ' ' + Math.round(el.getBoundingClientRect().height);
  }) : [];
  return {
    parts: parts,
    height: app ? Math.ceil(app.getBoundingClientRect().height) : 0,
    overflowX: de.scrollWidth - de.clientWidth,
    scrollY: de.scrollHeight - de.clientHeight,
    wide: wide, scrollers: scrollers,
    text: view ? view.innerText : '',
    visible: seen.join(' '),
    rendered: Number(de.getAttribute('data-rendered') || 0),
    errors: (window.__viewErrors || []).slice(),
    mode: de.classList.contains('full') ? 'fullscreen' : 'inline'
  };
})`;

/** Finds text below 4.5:1 (3:1 when large) against what is behind it, the worst first. */
const CONTRAST_JS = String.raw`(function () {
  function parse(s) {
    var m = /rgba?\(([^)]+)\)/.exec(s), p;
    if (m) { p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    m = /color\(srgb ([^)]+)\)/.exec(s);
    if (m) { p = m[1].split(/[\s\/]+/).filter(Boolean).map(Number); return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }; }
    return null;
  }
  function over(top, under) { return { r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 }; }
  function lum(c) { var w = [0.2126, 0.7152, 0.0722]; return [c.r, c.g, c.b].map(function (v) { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (t, v, i) { return t + v * w[i]; }, 0); }
  function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  var page = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
  page.a = 1;
  function behind(el) {
    var layers = [];
    for (var e = el; e; e = e.parentElement) {
      var s = getComputedStyle(e);
      if (s.backgroundImage && s.backgroundImage !== 'none') return null;
      var c = parse(s.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    return layers.reverse().reduce(function (under, top) { return over(top, under); }, page);
  }
  var out = [], seen = {};
  Array.prototype.forEach.call(document.querySelectorAll('#app *'), function (el) {
    var own = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return (n.textContent || '').trim(); }).join(' ').trim();
    if (!own || el.closest('[disabled],[aria-disabled="true"],.sdk-toast,svg')) return;
    var r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || s.visibility === 'hidden') return;
    var opacity = 1;
    for (var e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
    if (opacity < 0.1) return;
    var fg = parse(s.color), bg = behind(el);
    if (!fg || !bg) return;
    var ink = over({ r: fg.r, g: fg.g, b: fg.b, a: fg.a * opacity }, bg);
    var size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700), need = large ? 3 : 4.5, value = ratio(ink, bg);
    if (value + 0.05 < need && !seen[own]) { seen[own] = 1; out.push({ text: own.slice(0, 50), ratio: Math.round(value * 100) / 100, need: need }); }
  });
  return out.sort(function (a, b) { return a.ratio - b.ratio; }).slice(0, 5);
})`;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BAD_TEXT = /\b(undefined|NaN|\[object Object\]|Invalid Date)\b/;
/** Figures compared as a person reads them: case, spaces, separators and currency symbols aside. */
const loose = (s: string) => s.toLowerCase().replace(/[\s\u00a0\u202f,.'’£$€¥₩]/g, '');

/** A result with every list emptied, for the empty-state check. */
function emptied(v: unknown): unknown {
  if (Array.isArray(v)) return [];
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, emptied(x)]));
  return v;
}
/** A result with its longest list halved, for the check that the view reads its data. */
function halved(v: Record<string, unknown>): Record<string, unknown> | null {
  let best: { path: string[]; length: number } | null = null;
  const walk = (o: unknown, path: string[]) => {
    if (Array.isArray(o)) { if (o.length >= 4 && (!best || o.length > best.length)) best = { path, length: o.length }; return; }
    if (o && typeof o === 'object' && path.length < 3) for (const [k, x] of Object.entries(o)) walk(x, [...path, k]);
  };
  walk(v, []);
  if (!best) return null;
  const out = clone(v);
  const { path } = best as { path: string[]; length: number };
  let at: Record<string, unknown> = out;
  for (const k of path.slice(0, -1)) at = at[k] as Record<string, unknown>;
  const list = at[path[path.length - 1]!] as unknown[];
  at[path[path.length - 1]!] = list.slice(0, Math.ceil(list.length / 2));
  return out;
}

/** The view's page with Cowork's content security policy for a resource that declares no domains (nothing from the network). */
export function withPolicy(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${coworkPolicy({ csp: { connectDomains: [], resourceDomains: [] } }).policy}">`;
  const at = /<head[^>]*>/i.exec(html);
  return at ? html.slice(0, at.index + at[0].length) + meta + html.slice(at.index + at[0].length) : meta + html;
}

/** Whether this Studio can prove views: a Chromium is installed and the proof is not switched off (STUDIO_VIEW_APPS=0). */
export function proofAvailable(): { ok: true } | { ok: false; reason: string } {
  if (process.env.STUDIO_VIEW_APPS === '0') return { ok: false, reason: 'Designed views are switched off on this Studio (STUDIO_VIEW_APPS=0).' };
  if (!chromiumPath()) return { ok: false, reason: 'This Studio has no Chromium to check designed views in, so views use the standard layout.' };
  return { ok: true };
}

/** A headless Chromium for proving views, closed when the work is done. */
export async function withProofBrowser<T>(work: (browser: Browser) => Promise<T>): Promise<T> {
  const executablePath = chromiumPath();
  if (!executablePath) throw new Error('No Chromium is installed on this Studio.');
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({
    executablePath, headless: true, chromiumSandbox: process.env.STUDIO_CHROMIUM_SANDBOX === '1',
    args: ['--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });
  try { return await work(browser); } finally { await browser.close().catch(() => undefined); }
}

/** Runs the whole proof of one view in its own browser context; see the file's comment for what it checks. */
export async function proveView(browser: Browser, input: ProofInput): Promise<Proof> {
  const started = Date.now();
  const problems: string[] = [];
  const notes: string[] = [];
  const shots: Shot[] = [];
  const heights: Record<string, number> = {};
  const problem = (p: string) => { if (!problems.includes(p)) problems.push(p); };
  const byName = new Map(input.tools.map((t) => [t.name, t]));
  const html = withPolicy(input.html);
  const locale = input.locale ?? 'en-GB';
  const context = await browser.newContext({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 1.5, reducedMotion: 'reduce', locale });
  try {
    // Model-written pages run here, inside the Studio: nothing they ask for leaves the browser (the host page is answered below).
    await context.route('**/*', (route) => route.abort());
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push(e.message));
    let data = clone(input.data);
    const toolErrors: string[] = [];
    const callResult = (tool: DemoTool, args: Record<string, unknown>): CallResult => {
      try {
        const shown = fitForView(execute(tool, data, args).result as Record<string, unknown>);
        return { content: [{ type: 'text', text: JSON.stringify(shown) }], structuredContent: shown, isError: false };
      } catch (error) {
        const text = error instanceof ToolError ? error.message : `The tool failed: ${(error as Error).message}`;
        return { content: [{ type: 'text', text }], isError: true };
      }
    };
    // The view's calls reach the data only through the host page, never from the view's own frame.
    await page.exposeBinding('__call', ({ frame }, name: string, args: Record<string, unknown>) => {
      if (frame !== page.mainFrame()) throw new Error('Not allowed.');
      const tool = byName.get(name);
      if (!tool) { toolErrors.push(`${name}: no such tool`); return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true }; }
      const r = callResult(tool, args);
      if (r.isError) toolErrors.push(`${name}: ${r.content[0]!.text}`);
      return r;
    });
    // The host is served from an https origin of its own, as Cowork's is: Chromium does not keep a sandboxed frame inside about:blank.
    await page.route(`${PROOF_ORIGIN}/**`, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HOST }));
    await page.goto(`${PROOF_ORIGIN}/host`, { waitUntil: 'load' });
    const frame = (): Frame => page.mainFrame().childFrames()[0]!;
    const log = () => page.evaluate(() => (window as unknown as { __host: { log: Logged[] } }).__host.log);
    const settle = async (ms = 250) => { await pause(ms); };
    const measure = async (): Promise<Measure> => frame().evaluate(`${MEASURE_JS}(${BUDGET.height})`) as Promise<Measure>;
    const contrastIssues = async () => frame().evaluate(`${CONTRAST_JS}()`) as Promise<{ text: string; ratio: number; need: number }[]>;
    const errorsSince = (n: number) => consoleErrors.slice(n);

    /** Opens the view afresh with a result (by default the opener's result on fresh data), at a width and in a theme. */
    const load = async (o: { width?: number; theme?: 'light' | 'dark'; result?: CallResult } = {}) => {
      data = clone(input.data);
      const result = o.result ?? callResult(input.opener, input.args);
      await page.evaluate(([h, opts]) => (window as unknown as { __load: (h: string, o: unknown) => void }).__load(h, opts), [html, {
        args: input.args, result, tool: input.opener.name, locale, theme: o.theme ?? 'light', width: o.width ?? BUDGET.width, max: BUDGET.max,
      }] as const);
      await page.waitForFunction(() => {
        const f = document.getElementById('f') as HTMLIFrameElement;
        return Boolean(f.contentDocument === null && (window as unknown as { __host: { height: number } }).__host.height > 0);
      }, undefined, { timeout: 10_000 }).catch(() => undefined);
      await frame().waitForFunction(() => Number(document.documentElement.getAttribute('data-rendered') || 0) > 0, undefined, { timeout: 8_000 })
        .catch(() => problem('The view drew nothing within 8 seconds of its data arriving.'));
      await settle(350);
      return result;
    };
    const shot = async (name: string, width: number, height: number) => {
      const png = await page.locator('#f').screenshot({ animations: 'disabled' });
      shots.push({ name, png, width, height });
    };

    // 1. Inline at 640, light: draws, nothing happens on load, fits, says what it shows.
    let before = consoleErrors.length;
    const opened = await load();
    let m = await measure();
    const onLoad = await log();
    if (onLoad.some((x) => x.method === 'ui/message')) problem('The view sent a message to the conversation as it opened: send messages only from a click (app.say in a click handler).');
    if (onLoad.some((x) => x.method === 'ui/request-display-mode')) problem('The view asked for full screen as it opened: open full screen only from a click.');
    for (const x of onLoad.filter((c) => c.method === 'tools/call')) {
      const name = String(x.params?.name ?? '');
      if (!byName.get(name)?.readOnly) problem(`The view called ${name}, which changes data, as it opened: write only from a click, after the person confirms.`);
    }
    if (!onLoad.some((x) => x.method === 'ui/notifications/initialized')) problem('The view did not finish the MCP Apps handshake.');
    const sizes = onLoad.filter((x) => x.method === 'ui/notifications/size-changed').map((x) => Number(x.params?.height));
    if (!sizes.length) problem('The view did not report its height (ui/notifications/size-changed).');
    else if (Math.abs(sizes[sizes.length - 1]! - m.height) > 4) problem(`The view reported a height of ${sizes[sizes.length - 1]} px but is ${m.height} px tall.`);
    for (const e of [...errorsSince(before), ...m.errors]) problem(`Error as the view opened: ${e.slice(0, 300)}`);
    if (m.text.replace(/\s+/g, ' ').trim().length < 40) problem('The view shows almost nothing: draw the answer, the key figures and the exception from the data.');
    const bad = BAD_TEXT.exec(m.text);
    if (bad) problem(`The view shows "${bad[0]}" (near "${m.text.slice(Math.max(0, bad.index - 40), bad.index + 30).replace(/\s+/g, ' ')}"): check the field names against the data.`);
    for (const e of input.expects ?? []) {
      if (e && !loose(m.visible).includes(loose(e))) problem(`"${e}" is not visible in the first ${BUDGET.height} px at ${BUDGET.width} px wide. Visible there: "${m.visible.slice(0, 400)}"`);
    }
    if (opened.isError) problem(`The opening tool failed with its example: ${opened.content[0]!.text}`);

    // 2. Widths: the budget at 640 and 720, Cowork's frame at 400; no overflow, no scroll bar.
    for (const width of BUDGET.widths) {
      await page.evaluate((w) => (window as unknown as { __width: (w: number) => void }).__width(w), width);
      await settle(300);
      m = await measure();
      heights[String(width)] = m.height;
      const limit = width >= BUDGET.width ? BUDGET.height : BUDGET.max;
      if (m.height > limit) problem(`At ${width} px wide the view is ${m.height} px tall; inline it must fit in ${limit} px with no scroll bar (${m.height - limit} px too many). Its parts: strip 36, ${m.parts.join(', ')} (plus padding and gaps). Summarise: show the answer, 3 to 5 figures, the exception and the next step inline, and put lists and details in full screen (ctx.full), with "+N more" rows (limit).`);
      if (m.overflowX > 1 || m.wide.length) problem(`At ${width} px wide the view overflows sideways (${m.wide.join('; ') || `${m.overflowX} px`}): let it wrap, use .clip for long text and fewer table columns.`);
      if (m.scrollers.length) problem(`At ${width} px wide part of the view scrolls on its own (${m.scrollers.join('; ')}): inline, nothing scrolls; summarise instead.`);
      if (m.height <= BUDGET.max && m.scrollY > 1) problem(`At ${width} px wide the frame shows a scroll bar (${m.scrollY} px more than it reports).`);
    }
    await page.evaluate((w) => (window as unknown as { __width: (w: number) => void }).__width(w), BUDGET.width);
    await settle(300);
    m = await measure();
    for (const c of await contrastIssues()) problem(`Light: "${c.text}" has a contrast of ${c.ratio}:1 against its background; it needs ${c.need}:1. Use --ink or --ink-2, or a tone colour on its own tint.`);
    await shot('inline-light', BUDGET.width, Math.min(BUDGET.max, m.height));

    // 3. Dark: readable, and the same layout.
    before = consoleErrors.length;
    await page.evaluate(() => (window as unknown as { __theme: (t: string) => void }).__theme('dark'));
    await settle(300);
    m = await measure();
    for (const e of errorsSince(before)) problem(`Error after switching to dark: ${e.slice(0, 300)}`);
    for (const c of await contrastIssues()) problem(`Dark: "${c.text}" has a contrast of ${c.ratio}:1 against its background; it needs ${c.need}:1. Use the variables, never fixed colours.`);
    await shot('inline-dark', BUDGET.width, Math.min(BUDGET.max, m.height));
    const inlineText = m.text;

    // 4. Full screen, from the view's own button, and back.
    await load();
    before = consoleErrors.length;
    const fs = frame().locator('[data-sdk="fullscreen"]');
    if (!(await fs.isVisible().catch(() => false))) problem('The full-screen button is not showing.');
    else {
      await fs.click({ timeout: 3_000 });
      await settle(450);
      m = await measure();
      if (m.mode !== 'fullscreen') problem('Full screen did not open from the strip\'s button.');
      for (const e of errorsSince(before)) problem(`Error in full screen: ${e.slice(0, 300)}`);
      if (m.overflowX > 1 || m.wide.length) problem(`In full screen the view overflows sideways (${m.wide.join('; ') || `${m.overflowX} px`}).`);
      if (m.text.replace(/\s+/g, '').length < inlineText.replace(/\s+/g, '').length * 0.9) notes.push('Full screen shows less than inline.');
      heights.full = m.height;
      await shot('full-light', BUDGET.full.width, BUDGET.full.height);
      await page.evaluate(() => (window as unknown as { __theme: (t: string) => void }).__theme('dark'));
      await settle(250);
      for (const c of await contrastIssues()) problem(`Dark, full screen: "${c.text}" has a contrast of ${c.ratio}:1; it needs ${c.need}:1.`);
      await shot('full-dark', BUDGET.full.width, BUDGET.full.height);
      await frame().locator('[data-sdk="fullscreen"]').click({ timeout: 3_000 });
      await settle(400);
      m = await measure();
      if (m.mode !== 'inline') problem('The view did not go back to the conversation from full screen.');
      else if (Math.abs(m.height - (heights[String(BUDGET.width)] ?? m.height)) > 8) problem(`Back from full screen the view is ${m.height} px tall instead of ${heights[String(BUDGET.width)]} px.`);
    }

    // 5. Every control can be used without an error, and nothing writes unless the person confirms.
    await load();
    const controls = 'button:not([data-sdk]):not([disabled]), [data-act], [role="button"], a[href], input[type="checkbox"], input[type="radio"], tr[data-key], .li[data-key]';
    const count = Math.min(12, await frame().locator(`#view :is(${controls})`).count());
    for (let i = 0; i < count; i++) {
      const target = frame().locator(`#view :is(${controls})`).nth(i);
      if (!(await target.isVisible().catch(() => false))) continue;
      const label = ((await target.innerText().catch(() => '')) || (await target.getAttribute('aria-label').catch(() => '')) || `control ${i + 1}`).trim().slice(0, 40);
      const mark = (await log()).length;
      before = consoleErrors.length;
      const errorsBefore = toolErrors.length;
      await target.click({ timeout: 2_000 }).catch(() => undefined);
      await settle(300);
      if (await frame().locator('.sdk-sheet [data-sdk="cancel"]').isVisible().catch(() => false)) {
        await frame().locator('.sdk-sheet [data-sdk="cancel"]').click({ timeout: 2_000 });
        await settle(200);
      }
      const after = (await log()).slice(mark);
      for (const x of after.filter((c) => c.method === 'tools/call')) {
        const name = String(x.params?.name ?? '');
        if (byName.get(name) && !byName.get(name)!.readOnly) problem(`Clicking "${label}" called ${name}, which changes data, although the person cancelled.`);
      }
      for (const e of errorsSince(before)) problem(`Clicking "${label}" failed: ${e.slice(0, 300)}`);
      for (const e of toolErrors.slice(errorsBefore)) problem(`Clicking "${label}" called a tool that failed: ${e.slice(0, 300)}`);
      if ((await page.evaluate(() => (window as unknown as { __host: { mode: string } }).__host.mode)) === 'fullscreen') {
        await page.evaluate(() => (window as unknown as { __setMode: (m: string) => void }).__setMode('inline'));
        await settle(250);
      }
    }

    // 6. The main action does what the view is for.
    await load();
    const main = frame().locator('#view [data-main]').first();
    if (await main.isVisible().catch(() => false)) {
      before = consoleErrors.length;
      const errorsBefore = toolErrors.length;
      const mark = (await log()).length;
      await main.click({ timeout: 3_000 });
      await settle(350);
      if (await frame().locator('.sdk-sheet [data-sdk="confirm"]').isVisible().catch(() => false)) {
        await frame().locator('.sdk-sheet [data-sdk="confirm"]').click({ timeout: 2_000 });
      }
      // The action may call several tools in turn: wait until the log is quiet.
      for (let quiet = 0, last = -1, end = Date.now() + 10_000; quiet < 3 && Date.now() < end; await settle(250)) {
        const n = (await log()).length;
        quiet = n === last ? quiet + 1 : 0; last = n;
      }
      const after = (await log()).slice(mark);
      const called = after.filter((x) => x.method === 'tools/call').map((x) => String(x.params?.name ?? ''));
      const said = after.some((x) => x.method === 'ui/message');
      for (const e of errorsSince(before)) problem(`The main action failed: ${e.slice(0, 300)}`);
      for (const e of toolErrors.slice(errorsBefore)) problem(`The main action called a tool that failed: ${e.slice(0, 300)}`);
      if (input.purpose === 'review' && input.commit && !called.includes(input.commit)) problem(`The main action (data-main) did not commit with ${input.commit} after the person confirmed.`);
      if (input.purpose === 'review' && !said) problem('After committing, the view did not report to the conversation (app.say with what was written, what failed and what was left out).');
      if (input.purpose === 'collect' && !said) problem('The main action (data-main) did not send the person\'s choice to the conversation (app.say).');
      m = await measure();
      if (m.overflowX > 1) problem('After the main action the view overflows sideways.');
    } else if (input.purpose === 'review' || input.purpose === 'collect') {
      problem(`Mark the button that ${input.purpose === 'review' ? 'commits the approved items' : 'sends the choice'} with data-main.`);
    }

    // 7. It reads its data and copes with none.
    const structured = opened.structuredContent;
    if (structured) {
      const half = halved(structured);
      if (half) {
        await load({ result: { content: [{ type: 'text', text: JSON.stringify(half) }], structuredContent: half, isError: false } });
        const changed = await measure();
        await load();
        const same = await measure();
        if (changed.text === same.text) problem('The view looks the same when its result has half the records: compute every figure and list from the data (app.data), never from the example.');
      }
      before = consoleErrors.length;
      const empty = emptied(structured) as Record<string, unknown>;
      await load({ result: { content: [{ type: 'text', text: JSON.stringify(empty) }], structuredContent: empty, isError: false } });
      m = await measure();
      for (const e of [...errorsSince(before), ...m.errors]) problem(`With an empty result the view fails: ${e.slice(0, 300)}. Show an empty state instead.`);
      const blank = BAD_TEXT.exec(m.text);
      if (blank) problem(`With an empty result the view shows "${blank[0]}": show an empty state instead.`);
    }
    return { problems, notes, shots, heights, ms: Date.now() - started };
  } finally {
    await context.close().catch(() => undefined);
  }
}
