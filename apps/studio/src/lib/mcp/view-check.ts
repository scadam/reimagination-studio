/**
 * The static checks a designed view's code passes before it is run in the browser, and again whenever it is served or imported. They
 * keep the code to the view SDK and the design system: no network, no eval, no way to the host but the SDK, no raw HTML (everything
 * through app.html``, which escapes), no external resources, and at most APP_BYTES. They catch mistakes and naive misuse; the frame's
 * sandbox and content security policy (nothing from the network), and the SDK's own rules (a write only after the person confirms, a
 * message to the conversation only after a click), are what contain the code.
 */
import { Script } from 'node:vm';
import { SDK_MEMBERS } from './view-sdk';

/** The most a view's own code (script and styles) may weigh, in characters. */
export const APP_BYTES = 60_000;

/** A view's own code: its script and, optionally, styles of its own. */
export type AppCode = { js: string; css?: string };

/** The script as the page runs it: inside a function, in strict mode, where top, parent, frames, opener, self and globalThis are undefined. */
export const wrapScript = (js: string) =>
  `(function () { var top, parent, frames, opener, self, globalThis; (function (app) {\n'use strict';\n${js}\n}).call(undefined, window.app); })();`;

const KEYWORDS_BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await', 'else', 'do']);

/**
 * The script with its comments, the text of its strings and templates and its regular expressions taken out (the expressions inside
 * templates are kept), so that what the checks look for is code, not words in the view.
 */
export function codeOnly(js: string): string {
  let out = '';
  let i = 0;
  const n = js.length;
  const lastSignificant = () => {
    const t = out.trimEnd();
    if (!t) return { ch: '', word: '' };
    const word = /[A-Za-z_$][\w$]*$/.exec(t)?.[0] ?? '';
    return { ch: t[t.length - 1]!, word };
  };
  const skipString = (quote: string) => {
    i++;
    while (i < n && js[i] !== quote) { if (js[i] === '\\') i++; else if (js[i] === '\n') break; i++; }
    i++;
  };
  // A template's text is dropped and its ${…} expressions are kept, braces counted so that nested objects and templates close right.
  const template = () => {
    i++;
    out += '`';
    while (i < n && js[i] !== '`') {
      if (js[i] === '\\') { i += 2; continue; }
      if (js[i] === '$' && js[i + 1] === '{') {
        i += 2;
        out += ' ${ ';
        code(1);
        out += ' } ';
        continue;
      }
      i++;
    }
    i++;
    out += '`';
  };
  const regex = () => {
    i++;
    let inClass = false;
    while (i < n) {
      const c = js[i]!;
      if (c === '\\') { i += 2; continue; }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      else if (c === '\n') break;
      i++;
    }
    i++;
    while (i < n && /[a-z]/i.test(js[i]!)) i++;
    out += ' /re/ ';
  };
  const code = (depth: number) => {
    while (i < n) {
      const c = js[i]!;
      const next = js[i + 1];
      if (c === '/' && next === '/') { while (i < n && js[i] !== '\n') i++; continue; }
      if (c === '/' && next === '*') { const end = js.indexOf('*/', i + 2); i = end < 0 ? n : end + 2; out += ' '; continue; }
      if (c === '"' || c === "'") { skipString(c); out += "''"; continue; }
      if (c === '`') { template(); continue; }
      if (c === '/') {
        const { ch, word } = lastSignificant();
        if (!ch || '(,=:[!&|?{};+-*%~^<>'.includes(ch) || KEYWORDS_BEFORE_REGEX.has(word)) { regex(); continue; }
      }
      if (depth > 0) {
        if (c === '{') depth++;
        else if (c === '}') { depth--; if (depth === 0) { i++; return; } }
      }
      out += c;
      i++;
    }
  };
  code(0);
  return out;
}

const WINDOW_MEMBERS = new Set(['innerWidth', 'innerHeight', 'matchMedia', 'addEventListener', 'removeEventListener', 'getComputedStyle',
  'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'devicePixelRatio',
  'scrollTo', 'scrollBy', 'scrollX', 'scrollY', 'app', 'Intl', 'Math', 'Date', 'Number', 'String', 'Array', 'Object', 'JSON']);
const DOCUMENT_REFUSED = new Set(['write', 'writeln', 'cookie', 'domain', 'defaultView', 'location', 'open', 'execCommand', 'referrer']);

/** Code that is refused anywhere in the script, with what to do instead. */
const REFUSED_CODE: [RegExp, string][] = [
  [/(?<![.\w$])eval\b/, 'eval is not allowed.'],
  [/(?<![.\w$])(new\s+)?Function\s*\(/, 'new Function is not allowed.'],
  [/(?<![.\w$])(fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|SharedWorker|Worker)\b/, 'The view has no network: everything it shows comes from the tool result or from app.call().'],
  [/(?<![.\w$])(localStorage|sessionStorage|indexedDB|caches)\b/, 'Storage is not available in the frame: keep state in variables.'],
  [/(?<![.\w$])(Reflect|require)\b(?!\s*:)/, 'Reflect and require are not available.'],
  [/(?<![.\w$])import\s*[({*\w]/, 'import is not available: use only the SDK.'],
  [/\.(innerHTML|outerHTML|insertAdjacentHTML|srcdoc|contentWindow|contentDocument|defaultView|cookie|sendBeacon|requestFullscreen|webkitRequestFullscreen)\b/, 'Draw with app.render(() => app.html`…`) and change views with app.update(); full screen is app.fullscreen().'],
  [/(?<![\w$])postMessage\b/, 'Reach the host only through the SDK (app.call, app.say, app.fullscreen).'],
  [/(?<![.\w$])(window|self|globalThis)\s*\[/, 'Do not index the window: use only the SDK and the members of window it allows (innerWidth, matchMedia, addEventListener, requestAnimationFrame, setTimeout).'],
  [/(?<![.\w$])location\s*\.\s*(href|assign|replace|reload|search|hash|pathname)\b|(?<![.\w$]|(?:const|let|var)\s+)location\s*=(?!=)|\.location\s*(=(?!=)|\.\s*(href|assign|replace|reload))/, 'The view never navigates: links and pages are not available in the frame.'],
  [/(?<![.\w$])history\s*\.\s*(pushState|replaceState|back|forward|go)\b/, 'The view never navigates: links and pages are not available in the frame.'],
  [/(?<![.\w$])(alert|confirm|prompt|print)\s*\(/, 'Native dialogs are blocked in the frame: use app.confirm() and app.toast().'],
  [/\.submit\s*\(/, 'Forms are not submitted: handle the click with app.on() and app.call().'],
];
/** Markup and text refused in the script and the styles. */
const REFUSED_TEXT: [RegExp, string][] = [
  [/<\s*\/?\s*(script|iframe|frame|object|embed|link|base|meta|style)\b/i, 'No <script>, <style>, <link>, <meta>, <base>, <iframe>, <object> or <embed> in the markup: the SDK loads the script and the styles.'],
  [/<form\b[^>]*\baction\s*=/i, 'Forms have no action: handle the click with app.on() and app.call().'],
  [/javascript\s*:|vbscript\s*:|data\s*:\s*text\/html/i, 'javascript:, vbscript: and data:text/html URLs are not allowed.'],
  [/<[a-z][^>]*\son[a-z]+\s*=/i, 'No inline on…= handlers in the markup: use app.on(event, selector, handler).'],
  [/\b(src|href|action|srcset|poster|xlink:href)\s*=\s*["']?\s*(https?:|\/\/)/i, 'Nothing loads from outside the view: no external images, links or pages.'],
  [/set(Timeout|Interval)\s*\(\s*['"`]/, 'Timers take a function, never code in a string.'],
  [/<\/script|<!--/i, 'The script must not contain "</script" or "<!--".'],
];
const REFUSED_CSS: [RegExp, string][] = [
  [/@import|url\(\s*['"]?\s*(?!data:|#)/i, 'The styles load nothing from outside: no @import and no url() other than data: images.'],
  [/expression\s*\(|behavior\s*:|-moz-binding/i, 'That CSS is not allowed.'],
  [/<\/?\s*style|<\s*script/i, 'The styles must not contain markup.'],
  [/position\s*:\s*fixed/i, 'No position:fixed: the frame is sized to the view, so fixed parts cover it or are cut off.'],
  [/\d\s*vh\b|height\s*:\s*100%/i, 'Do not size the page by the viewport (vh or height:100%): the host sizes the frame to the content.'],
];

/** The tools a script calls by name (app.call('name', …)), so the server knows a write a view calls never opens it. */
export function toolsCalled(js: string): string[] {
  return [...new Set([...js.matchAll(/\bapp\s*\.\s*call\s*\(\s*(['"`])([A-Za-z0-9_.-]{1,64})\1/g)].map((m) => m[2]!))];
}

/** What is wrong with a view's code, as sentences the model can act on (none when it may be run). */
export function appProblems(app: AppCode, tools: { name: string }[]): string[] {
  const problems: string[] = [];
  const js = String(app.js ?? '');
  const css = String(app.css ?? '');
  const say = (p: string) => { if (!problems.includes(p)) problems.push(p); };
  if (!js.trim()) return ['Write the view\'s script: it must call app.render().'];
  if (js.length + css.length > APP_BYTES) say(`The script and styles are ${js.length + css.length} characters; keep them under ${APP_BYTES}: summarise, and let the SDK's components do the work.`);
  try { new Script(wrapScript(js), { filename: 'view.js' }); }
  catch (error) { say(`The script does not parse: ${(error as Error).message}`); }
  const code = codeOnly(js);
  for (const [re, message] of REFUSED_CODE) if (re.test(code)) say(`${message} (found: ${code.match(re)![0].trim()})`);
  for (const [re, message] of REFUSED_TEXT) if (re.test(js)) say(`${message} (found: ${js.match(re)![0].slice(0, 60)})`);
  for (const [re, message] of REFUSED_CSS) if (css && re.test(css)) say(`${message} (found: ${css.match(re)![0].slice(0, 60)})`);
  if (/<\s*\/?\s*(script|style)/i.test(css)) say('The styles must not contain markup.');
  for (const m of code.matchAll(/(?<![.\w$])(window|self|globalThis)\s*\.\s*([A-Za-z_$][\w$]*)/g)) {
    if (!WINDOW_MEMBERS.has(m[2]!)) say(`window.${m[2]} is not available to a view: use only the SDK and window.innerWidth, matchMedia, addEventListener, requestAnimationFrame or setTimeout.`);
  }
  for (const m of code.matchAll(/(?<![.\w$])document\s*\.\s*([A-Za-z_$][\w$]*)/g)) {
    if (DOCUMENT_REFUSED.has(m[1]!)) say(`document.${m[1]} is not available to a view.`);
  }
  for (const m of code.matchAll(/(?<![.\w$])(?:top|parent|frames|opener)\s*\.\s*([A-Za-z_$][\w$]*)/g)) {
    say(`${m[0].replace(/\s+/g, '')} reaches outside the view: use only the SDK.`);
  }
  for (const m of code.matchAll(/(?<![.\w$])app\s*\.\s*([A-Za-z_$][\w$]*)(?:\s*\.\s*([A-Za-z_$][\w$]*))?/g)) {
    const [, member, sub] = m;
    if (!SDK_MEMBERS.has(member!)) say(`app.${member} is not part of the SDK; see the reference.`);
    else if ((member === 'fmt' || member === 'ui') && sub && !SDK_MEMBERS.has(`${member}.${sub}`)) say(`app.${member}.${sub} is not part of the SDK; see the reference.`);
  }
  if (!/(?<![.\w$])app\s*\.\s*render\s*\(/.test(code)) say('The script must call app.render(fn).');
  const names = new Set(tools.map((t) => t.name));
  for (const name of toolsCalled(js)) if (!names.has(name)) say(`app.call('${name}') names no tool of this server. Tools: ${[...names].join(', ')}.`);
  return problems;
}
