/** Tests for lib/mcp/view-check: what a designed view's code may and may not do before it is run. */
import { describe, expect, it } from 'vitest';
import { renderApp, renderView, type AppView } from './apps';
import { EXAMPLES } from './view-author';
import { appProblems, APP_BYTES, codeOnly, toolsCalled } from './view-check';
import type { DemoServer, DemoTool } from './types';

const tools = [{ name: 'list_orders' }, { name: 'add_note' }, { name: 'release_payment' }];
const ok = 'app.render((data) => app.html`<div class="answer">${data.items.length} orders</div>`);';
const problems = (js: string, css?: string) => appProblems({ js, ...(css ? { css } : {}) }, tools).join('\n');

describe('the static checks of a designed view', () => {
  it('accept the examples the model is shown, and plain views', () => {
    expect(appProblems({ js: EXAMPLES }, tools)).toEqual([]);
    expect(appProblems({ js: ok, css: '.x{color:var(--brand-ink)}' }, tools)).toEqual([]);
  });

  it('refuse the network, eval, raw HTML and anything that reaches the host', () => {
    expect(problems(`${ok} fetch('/x');`)).toMatch(/no network/);
    expect(problems(`${ok} eval('1');`)).toMatch(/eval is not allowed/);
    expect(problems(`${ok} const f = new Function('return 1');`)).toMatch(/new Function/);
    expect(problems(`${ok} document.body.innerHTML = '<b>x</b>';`)).toMatch(/app\.render/);
    expect(problems(`${ok} window.parent.postMessage({}, '*');`)).toMatch(/window\.parent is not available|postMessage/);
    expect(problems(`${ok} top.postMessage({}, '*');`)).toMatch(/reaches outside the view/);
    expect(problems(`${ok} window['par' + 'ent'];`)).toMatch(/Do not index the window/);
    expect(problems(`${ok} localStorage.setItem('a', 1);`)).toMatch(/Storage is not available/);
    expect(problems(`${ok} setTimeout('app.say(1)', 10);`)).toMatch(/Timers take a function/);
    expect(problems(`${ok} location.href = 'https://example.com';`)).toMatch(/never navigates/);
    expect(problems(`${ok} alert('hi');`)).toMatch(/Native dialogs/);
  });

  it('refuse markup that runs or loads anything', () => {
    expect(problems('app.render(() => app.html`<button onclick="go()">Go</button>`);')).toMatch(/inline on…= handlers/);
    expect(problems('app.render(() => app.html`<script>1</script>`);')).toMatch(/No <script>/);
    expect(problems('app.render(() => app.html`<img src="https://example.com/x.png">`);')).toMatch(/Nothing loads from outside/);
    expect(problems('app.render(() => app.html`<a href="javascript:go()">x</a>`);')).toMatch(/javascript:/);
    expect(problems(ok, '.x{background:url(https://example.com/a.png)}')).toMatch(/load nothing from outside/);
    expect(problems(ok, '.bar{position:fixed;top:0}')).toMatch(/position:fixed/);
    expect(problems(ok, '.page{min-height:100vh}')).toMatch(/viewport/);
  });

  it('know the SDK and the server\'s tools, and need render()', () => {
    expect(problems(`${ok} app.dance();`)).toMatch(/app\.dance is not part of the SDK/);
    expect(problems(`${ok} app.fmt.euros(1);`)).toMatch(/app\.fmt\.euros is not part of the SDK/);
    expect(problems(`${ok} app.call('delete_everything', {});`)).toMatch(/names no tool of this server/);
    expect(problems('const x = 1;')).toMatch(/must call app\.render/);
    expect(problems('app.render((d) => {')).toMatch(/does not parse/);
    expect(problems(`${ok} /*${'x'.repeat(APP_BYTES)}*/`)).toMatch(/keep them under/);
    expect(toolsCalled(`app.call('add_note', {}); app.call("list_orders"); app.call(name);`)).toEqual(['add_note', 'list_orders']);
  });

  it('read code, not words: names and text in the view are not mistaken for what they say', () => {
    const words = `const top = rows => rows.slice(0, 3); const location = 'Bath'; const box = { top: 1 };
      app.render((data) => app.html\`<p>Fetch the parent order from the top shelf in \${location}; eval, alert and fetch are words here.</p><i>\${top(data.items).length} \${box.top}</i>\`);`;
    expect(appProblems({ js: words }, tools)).toEqual([]);
    // What is inside a template's expressions is code.
    expect(codeOnly('app.html`<b>${window.parent.postMessage(1)}</b> parent`')).toContain('window.parent.postMessage');
    expect(codeOnly("const s = 'window.parent'; // top.postMessage\nconst r = /eval/;")).not.toMatch(/parent|eval|top/);
  });
});

describe('serving a designed view', () => {
  const tool = (name: string, readOnly = true): DemoTool => ({ name, description: '', readOnly, example: {}, inputSchema: { type: 'object', properties: {} }, op: { kind: 'search', collection: 'orders' } });
  const server = { name: 'Orbit (demo)', system: 'Orbit OMS', tools: [tool('list_orders'), tool('add_note', false)] } as unknown as DemoServer;
  const view: AppView = { id: 'v', title: 'Orders', purpose: 'present', tools: ['list_orders'], blocks: [{ kind: 'table', path: 'items', columns: [{ field: 'order_id', label: 'Order' }] }] };

  it('serves its app while the code passes the checks, and its blocks when it does not', () => {
    const good = renderView(server, { ...view, app: { js: ok, calls: [], at: '' } });
    expect(good).toContain('id="sdk-title"');
    expect(good).not.toContain('"blocks":[');
    const bad = renderView(server, { ...view, app: { js: `${ok} fetch('/x');`, calls: [], at: '' } });
    expect(bad).not.toContain('id="sdk-title"');
    expect(bad).toContain('"blocks":[{"kind":"table"');
  });

  it('keeps the organisation header, logo, tagline and colours in both authored and standard views', () => {
    const brand = { name: 'Adventure Works', primary: '#1F4E79', accent: '#F2A900', logoText: 'AW', logo: 'data:image/png;base64,AAAA', header: 'solid', tagline: 'Service desk', font: 'serif' } as const;
    for (const page of [renderView({ ...server, brand }, view), renderApp({ ...server, brand }, view, { js: ok })]) {
      expect(page).toMatch(/<header class="(?:bar|strip) hdr-solid">/);
      expect(page).toContain(`src="${brand.logo}"`);
      expect(page).toContain('Service desk');
      expect(page).toMatch(/--brand:#1f4e79;--accent:#f2a900/);
      expect(page).toMatch(/--(?:display|head):Georgia/);
    }
  });

  it('assembles one self-contained page: the design system, the brand, the SDK, then the view\'s code in strict mode', () => {
    const html = renderApp({ ...server, brand: { name: 'Adventure Works', primary: '#1F4E79', accent: '#F2A900', logoText: 'AW' } } as DemoServer, view, { js: ok, css: '.x{color:var(--ink)}' });
    expect(html).toMatch(/--brand:#1f4e79/);
    expect(html).toContain('"add_note":{"readOnly":false,"title":"add note"}');
    expect(html.indexOf('window.app')).toBeGreaterThan(html.indexOf('(function () {\n\'use strict\';\nvar W = window'));
    expect(html).toContain("'use strict';\n" + ok);
    expect(html).not.toMatch(/<(link|iframe)|https?:\/\//);
  });
});
