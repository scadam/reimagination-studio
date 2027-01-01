import { readFileSync, statSync } from 'node:fs';
import { scenariosDir } from './catalog';

/**
 * The Cowork scenarios app as one HTML document (an MCP App, mimeType text/html;profile=mcp-app): the Copilot Cowork scenario library in
 * Cowork, in the library's own look. Its style sheet, its icons and its script are inline, so that the document needs nothing from the
 * network but the library's files, which its tools give signed links to. Read from config/scenarios/app (app.css, icons.json, app.js) and
 * kept until a file changes. Workshop movies use a separate player.
 */
export const APP_MIME = 'text/html;profile=mcp-app';
/** The app's address, which browse_cowork_scenarios names and resources/read answers. */
export const APP_URI = 'ui://reimagination-studio/cowork-scenarios.html';
const FILES = ['app.css', 'icons.json', 'app.js'] as const;

/** JSON that is safe inside a script element. */
const embed = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

let cached: { key: string; html: string } | undefined;

/** The app as one HTML document, built from its files and kept until one changes; a script that would close its script tag is refused. */
export function scenariosApp(): string {
  const paths = FILES.map((f) => scenariosDir('app', f));
  const key = paths.map((p) => statSync(p).mtimeMs).join(':');
  if (cached?.key === key) return cached.html;
  const [appCss, icons, appJs] = paths.map((p) => readFileSync(p, 'utf8'));
  if (/<\/script/i.test(appJs)) throw new Error('app.js must not contain a closing script tag.');
  const html = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta name="color-scheme" content="light dark">'
    + `<title>Copilot Cowork scenario library</title><style>${appCss.replace(/<\/style/gi, '<\\/style')}</style></head>`
    + '<body><div id="app"></div>'
    + `<script>window.__ICONS__=${embed(JSON.parse(icons))};</script>`
    + `<script>${appJs}</script></body></html>`;
  cached = { key, html };
  return html;
}

/**
 * What resources/read answers for the app: the document, and what its frame may load. Cowork builds the frame's content security policy
 * from connectDomains and resourceDomains (the first must be declared for the second to apply), filtered against the plugin's
 * validDomains: the Studio's own origin, for the library's posters, movies and pages through their signed links. Copy needs
 * clipboardWrite.
 */
export function scenariosResource(origin: string) {
  return {
    uri: APP_URI, mimeType: APP_MIME, text: scenariosApp(),
    _meta: {
      ui: { csp: { connectDomains: [origin], resourceDomains: [origin] }, prefersBorder: true, permissions: { clipboardWrite: {} } },
      'openai/widgetPrefersBorder': true,
    },
  };
}

/** How the app is listed among the connector's resources: its URI, name, type and description. */
export const SCENARIOS_RESOURCE = {
  uri: APP_URI, name: 'Copilot Cowork scenario library', mimeType: APP_MIME,
  description: 'Browse the Copilot Cowork scenario library: ready-made Cowork skills, each with a movie of Cowork at work, sample files and an example of what it '
    + 'produces; download a skill, and start building a demo from one for an organisation.',
};
