/**
 * Takes the pictures that the user guide and the README show (docs/images), from a Studio running on this machine with the made-up sample:
 *
 *   STUDIO_LOCAL=1 STUDIO_DEMO=1 STUDIO_DATA_DIR=<an empty folder> npm run dev
 *   npm run guide:shots                          (-- --studio http://localhost:3000 for another address, -- --only case,demo for some)
 *
 * It changes the sample only, to what a person has done by then (the goal agreed, the team's size, one skill not created yet), and makes it
 * afresh at the end. Everything is found by its role or its words, never by a styling class, so a change of style leaves it working.
 * It needs a Chromium: npx playwright-core install chromium --only-shell
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Locator, type Page } from 'playwright-core';
import type { Case, Tree, Workshop } from '../src/lib/model';
import { chromiumPath } from '../src/lib/production/binaries';
import { libraryFile } from '../src/lib/scenario-library/catalog';
import { libraryList } from '../src/lib/scenario-library/views';
import { scenariosApp } from '../src/lib/scenarios/app';
import { startApp } from '../src/lib/studio-mcp/start-app';

const OUT = path.resolve(import.meta.dirname, '..', '..', '..', 'docs', 'images');
const option = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const base = (option('--studio') ?? 'http://localhost:3000').replace(/\/+$/, '');
const only = option('--only')?.split(',');
const WIDTH = 1440, HEIGHT = 900, SCALE = 1.25;

/** The sample's piece of work the pictures show, and what a person agreed with the team for it, in the sample's own figures. */
const WORK = 'Click-and-collect order recovery';
const GOAL = {
  outcome: 'Every at-risk click-and-collect order is ready by its promised slot, and no customer has to chase us.',
  measures: [
    { name: 'At-risk orders recovered on time', today: '61%', target: '85%', by: 'June 2027' },
    { name: 'At-risk orders cancelled', today: '14%', target: 'under 7%', by: 'June 2027' },
  ],
  objective: 'Agree how an agent can help advisers recover at-risk click-and-collect orders on time.',
  agenda: [
    { minutes: 10, item: 'The goal, and how we will work' }, { minutes: 30, item: 'Walk through today’s process' },
    { minutes: 30, item: 'The new way, with an agent' }, { minutes: 20, item: 'What a pilot should prove' },
  ],
  minutes: 90, attendees: 'Customer Operations Lead, two Customer Hub advisers, IT lead',
  expect: ['Advisers phone stores to find stock', 'Several advisers chase the same bike'], signOff: true,
};

/** A call to the Studio's API: a Studio on this machine (STUDIO_LOCAL=1) asks for no sign-in. */
async function api<T>(route: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(base + route, { method, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

/** The sample made afresh: its piece of work, and the name of its process. */
async function freshSample(): Promise<{ id: string; processName: string }> {
  await api('/api/tree');
  await api('/api/tree', 'POST', { action: 'reset-sample' });
  const { tree } = await api<{ tree: Tree }>('/api/tree');
  const customers = new Set(tree.customers.filter((c) => c.sample).map((c) => c.id));
  const processes = tree.processes.filter((p) => customers.has(p.customerId));
  const work = tree.workshops.find((w) => w.name === WORK && processes.some((p) => p.id === w.processId));
  if (!work) throw new Error(`No sample workshop "${WORK}" at ${base}. Is it the Studio, run with STUDIO_LOCAL=1?`);
  return { id: work.id, processName: processes.find((p) => p.id === work.processId)!.name };
}

async function agreeGoal(id: string): Promise<void> {
  const { workshop } = await api<{ workshop: Workshop }>(`/api/workshops/${id}`, 'PATCH', { brief: GOAL });
  const c = workshop.case as Case | undefined;
  // The sample's evidence does not give the team's size, and the rollout needs it.
  if (c && c.work.people.value === null) await api(`/api/workshops/${id}`, 'PATCH', { case: { ...c, work: { ...c.work, people: { value: 6, basis: 'input' } } } });
}

/** Waits for the page's data and fonts, then a moment for anything still drawing. */
async function settle(p: Page, ms = 1500) {
  await p.waitForLoadState('networkidle').catch(() => undefined);
  await p.evaluate(async () => { await document.fonts.ready; });
  await p.waitForTimeout(ms);
}

/** Hides the development overlay, and the controls only an administrator has (the local developer is one). */
async function tidy(p: Page) {
  await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  await p.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>('a,button')) {
      const words = [el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent].map((s) => (s ?? '').trim());
      if (words.some((w) => /^(Impact and usage|Usage|Workspace)/i.test(w)) || el.getAttribute('href') === '/admin') el.style.visibility = 'hidden';
    }
  });
}

type Rect = { x: number; y: number; width: number; height: number };
async function picture(p: Page, name: string, part?: Locator | Rect) {
  await tidy(p);
  const file = path.join(OUT, `${name}.png`);
  if (part && 'screenshot' in part) await part.screenshot({ path: file });
  else await p.screenshot({ path: file, ...(part ? { clip: part } : {}) });
  console.log(`  ${name}.png`);
}

/** The box of the dialog something is in: its panel, up to the overlay that covers the window. */
const dialogOf = (inside: Locator): Promise<Rect> => inside.first().evaluate((el) => {
  let e = el as HTMLElement;
  while (e.parentElement && getComputedStyle(e.parentElement).position !== 'fixed') e = e.parentElement;
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
});

/** Scrolls the panel `target` is in so that it starts `offset` pixels below the panel's top. */
async function scrollTo(target: Locator, offset: number) {
  await target.first().evaluate((el, by) => {
    let panel = el.parentElement;
    while (panel && !(/(auto|scroll)/.test(getComputedStyle(panel).overflowY) && panel.scrollHeight > panel.clientHeight)) panel = panel.parentElement;
    if (panel) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - by;
  }, offset);
  await target.page().waitForTimeout(700);
}

mkdirSync(OUT, { recursive: true });
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname)) throw new Error('Use a Studio on this machine, with a data folder of its own.');
const executablePath = chromiumPath();
const browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'msedge' }), headless: true });

/** A page, once the Studio has drawn what `ready` finds there. The development server can take a while over a page's first visit. */
async function open(to: string, ready: (p: Page) => Locator, size = { width: WIDTH, height: HEIGHT }): Promise<Page> {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: SCALE, locale: 'en-GB' });
  const p = await context.newPage();
  p.setDefaultTimeout(180_000);
  for (let attempt = 1; ; attempt++) {
    await p.goto(base + to, { waitUntil: 'networkidle', timeout: 300_000 });
    try {
      await ready(p).first().waitFor({ timeout: 120_000 });
      await settle(p);
      return p;
    } catch (error) {
      if (attempt === 3) throw error;
      console.log(`  ${to} was not drawn: loading it again`);
    }
  }
}

/** One of the Studio's cards, in a page that answers it as Copilot Cowork does. */
async function card(name: string, html: string, o: { result?: Record<string, unknown>; input?: unknown; tools?: Record<string, unknown>; ready: string }) {
  const embed = (v: unknown) => JSON.stringify(v ?? null).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const context = { theme: 'light', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'], locale: 'en-GB', containerDimensions: { maxHeight: 640, maxWidth: 720 } };
  const page = await browser.newPage({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 2 });
  await page.route(`${ORIGIN}/api/scenarios/library/**`, async (route) => {
    const [skill, file] = new URL(route.request().url()).pathname.split('/').slice(-2).map(decodeURIComponent);
    const found = await libraryFile(skill, file);
    await (found ? route.fulfill({ status: 200, contentType: found.mime, body: found.bytes }) : route.fulfill({ status: 404 }));
  });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}iframe{border:0;display:block;width:720px;height:620px}</style></head>
<body><iframe id="f"></iframe><script>
const H = ${embed({ context, result: o.result && wrap(o.result), input: o.input, tools: o.tools })}, f = document.getElementById('f');
const send = (method, params) => f.contentWindow.postMessage({ jsonrpc: '2.0', method, params }, '*');
addEventListener('message', (e) => {
  const m = e.data;
  if (e.source !== f.contentWindow || !m || m.jsonrpc !== '2.0') return;
  const reply = (result) => f.contentWindow.postMessage({ jsonrpc: '2.0', id: m.id, result }, '*');
  if (m.method === 'ui/initialize') reply({ protocolVersion: '2026-01-26', hostInfo: { name: 'guide', version: '1.0.0' }, hostCapabilities: { openLinks: {}, serverTools: {} }, hostContext: H.context });
  else if (m.method === 'ui/notifications/initialized') { if (H.input) send('ui/notifications/tool-input', H.input); if (H.result) send('ui/notifications/tool-result', H.result); }
  else if (m.method === 'ui/notifications/size-changed') f.style.height = m.params.height + 'px';
  else if (m.method === 'tools/call') reply((H.tools || {})[m.params.name] || { content: [], isError: true });
  else if (m.id != null) reply({});
});
f.srcdoc = ${embed(html)};
</script></body></html>`);
  await page.frameLocator('#f').locator(o.ready).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  await page.locator('#f').screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`  ${name}.png`);
  await page.close();
}
const ORIGIN = 'https://studio.example';
const wrap = (s: Record<string, unknown>) => ({ content: [{ type: 'text', text: JSON.stringify(s) }], structuredContent: s });

let { id, processName } = await freshSample();
const tab = (name: string) => `/w/${id}?tab=${name}`;

/** Every picture, in an order that leaves the sample as each of them needs it. */
const pictures: [string[], () => Promise<void>][] = [
  [['discover'], async () => {
    const p = await open('/?view=discover', (q) => q.getByRole('button', { name: /Financial services/ }));
    await picture(p, 'discover');
  }],
  [['home'], async () => {
    const p = await open('/?view=customers', (q) => q.getByRole('link', { name: WORK, exact: true }));
    await p.getByText(processName, { exact: true }).first().click();
    await settle(p);
    await picture(p, 'home');
  }],
  // The demo as the sample brings it: agreeing the goal, below, puts it out of date.
  [['demo', 'walkthrough'], async () => {
    const p = await open(tab('demo'), (q) => q.getByRole('region', { name: 'The story in one minute' }));
    await picture(p, 'demo');
    if (process.env.STUDIO_DEMO === '0') return;
    await p.getByRole('button', { name: 'Present the walkthrough', exact: true }).click();
    const scene = p.getByRole('dialog');
    await scene.getByRole('heading').first().waitFor({ timeout: 420_000 });
    for (let i = 0; i < 3; i++) await scene.getByRole('button', { name: 'Next', exact: true }).click();
    await settle(p);
    await picture(p, 'walkthrough');
  }],
  [['downloads'], async () => {
    const p = await open(tab('downloads'), (q) => q.getByRole('region', { name: 'For you', exact: true }));
    await picture(p, 'downloads');
  }],
  [['goal'], async () => {
    await agreeGoal(id);
    const p = await open(tab('goal'), (q) => q.getByText(/^Confirmed on /));
    await picture(p, 'goal');
  }],
  [['evidence', 'settings'], async () => {
    const p = await open(tab('evidence'), (q) => q.getByRole('heading', { name: 'Open questions', exact: true }));
    await picture(p, 'evidence');
    await p.getByRole('button', { name: 'Settings', exact: true }).click();
    const heading = p.getByRole('heading', { name: 'Settings', exact: true });
    await heading.waitFor();
    await settle(p);
    await picture(p, 'settings', await dialogOf(heading));
  }],
  [['today'], async () => {
    const p = await open(tab('today'), (q) => q.locator('[aria-roledescription="node"]'));
    await picture(p, 'today');
  }],
  [['new-way', 'people-checks', 'case', 'case-map'], async () => {
    await agreeGoal(id);
    const p = await open(tab('design'), (q) => q.locator('[aria-roledescription="node"]'));
    await p.getByRole('button', { name: 'Diagnosis', pressed: true }).click();
    await settle(p, 800);
    await p.getByRole('button', { name: /fit view/i }).click();
    await settle(p);
    await picture(p, 'new-way');
    await p.getByRole('tab', { name: 'Case', exact: true }).click();
    await p.getByRole('img', { name: /Cost and benefit each month for 24 months/ }).waitFor();
    await settle(p);
    await picture(p, 'case');
    await p.setViewportSize({ width: 1100, height: 1040 });
    await p.getByRole('button', { name: 'How it is worked out', exact: true }).click();
    await settle(p);
    await picture(p, 'case-map', p.locator('.surface').filter({ has: p.getByRole('heading', { name: 'Value map', exact: true }) }));
    await p.getByRole('tab', { name: 'People and checks', exact: true }).click();
    await settle(p);
    await picture(p, 'people-checks', p.getByRole('region', { name: 'People and checks', exact: true }));
  }],
  [['skill', 'connections', 'demo-system'], async () => {
    const p = await open(tab('build'), (q) => q.getByText('SKILL.md', { exact: true }));
    await picture(p, 'skill');
    await p.getByRole('tab', { name: 'Connections', exact: true }).click();
    await p.getByText('What your skills connect to', { exact: true }).waitFor();
    const advanced = p.getByRole('button', { name: /^Advanced/ });
    await settle(p);
    await picture(p, 'connections');
    await advanced.click();
    await settle(p);
    await scrollTo(advanced, 30);
    await p.getByRole('button', { name: 'Open', exact: true }).first().click();
    await p.getByRole('button', { name: /^Views · / }).click();
    await p.locator('iframe').first().waitFor();
    await settle(p, 5000);
    await picture(p, 'demo-system');
  }],
  // Last, a skill not created yet: its files are deleted and its plan stays, as when a person deletes a skill to make it again.
  [['skill-plan'], async () => {
    const { workshop } = await api<{ workshop: Workshop }>(`/api/workshops/${id}`);
    const made = workshop.skills.at(-1);
    const plan = workshop.suggestions.find((x) => x.id === made?.suggestionId);
    if (!made || !plan) throw new Error('The sample has no skill made from its plan.');
    await api(`/api/workshops/${id}/skills/${made.id}`, 'DELETE');
    const p = await open(tab('build'), (q) => q.getByText(plan.title, { exact: true }));
    await p.getByText(plan.title, { exact: true }).first().click();
    await settle(p);
    await picture(p, 'skill-plan');
  }],
  [['cowork-start'], () => card('cowork-start', startApp(), {
    ready: '[data-act="resume"]',
    result: {
      app: 'studio-start', user: { name: 'Alex Wilber' }, github: { status: 'connected', login: 'alexw-contoso' }, setup_needed: false, web_url: `${ORIGIN}/`,
      resume: [
        { customer: 'Contoso Finance', work: 'Supplier invoice exceptions', workshop_id: 'w_Contoso00001', stage: 'demo', next: 'Reimagine supplier invoice exceptions for Contoso Finance' },
        { customer: 'Adventure Works', work: 'Click-and-collect promise', workshop_id: 'w_Adventure0002', stage: 'workshop_1', next: 'Add the evidence from Workshop 1 for Adventure Works' },
        { customer: 'Woodgrove Bank', work: 'Supplier onboarding', workshop_id: 'w_Woodgrove0003', stage: 'workshop_2', next: 'Add the real examples from Workshop 2 for Woodgrove Bank' },
      ],
      choices: [{ id: 'workshop' }],
    },
  })],
  [['cowork-scenarios'], async () => card('cowork-scenarios', scenariosApp(), {
    ready: '.card img', input: { arguments: { industry: 'financial-services' } },
    tools: { list_cowork_scenarios: wrap((await libraryList(ORIGIN)) as unknown as Record<string, unknown>) },
  })],
];

try {
  for (const [names, take] of pictures) {
    if (only && !names.some((n) => only.includes(n))) continue;
    await take();
    await Promise.all(browser.contexts().map((c) => c.close()));
    if (names.includes('downloads')) ({ id, processName } = await freshSample());
  }
} finally {
  await browser.close();
  await freshSample().catch((e) => console.log(`  the sample was not made afresh: ${(e as Error).message}`));
}
console.log(`written to ${OUT}`);
