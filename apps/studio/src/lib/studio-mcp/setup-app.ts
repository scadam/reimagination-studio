import { readFileSync, statSync } from 'node:fs';
import { repoPath } from '../env';
import { CATALOGS } from '../i18n/catalogs';
import { LOCALES } from '../i18n/locales';
import { TERMS } from '../terms';
import { messageText, type MessageKey } from '../i18n/translate';

/**
 * The setup card (contract 2.6.0) as one HTML document, an MCP App (text/html;profile=mcp-app) that set_up_studio opens in Copilot Cowork:
 * its style sheet and script from config/mcp/setup, and its messages in every language the Studio speaks, taken from the Studio's own
 * catalogues (the Settings dialog's wording, and the card's). Nothing is loaded from the network: the card reaches the Studio only through
 * Cowork (tools/call), so its resource declares no content security policy domains. Kept until a file changes.
 */
export const SETUP_URI = 'ui://reimagination-studio/studio-setup.html';
/** The MIME type that marks the card's HTML as an MCP App. */
export const SETUP_MIME = 'text/html;profile=mcp-app';

/** Every message the card shows. */
export const CARD_KEYS = [
  'setup.title', 'setup.intro', 'setup.githubStep', 'setup.waiting', 'setup.checkAgain', 'setup.copyLink', 'setup.copied', 'setup.linkRefused',
  'setup.noCopilot', 'setup.unreachable', 'setup.unavailable', 'setup.modelsStep', 'setup.modelsLater', 'setup.saveContinue', 'setup.saved',
  'setup.done', 'setup.doneHint', 'setup.message', 'setup.failed', 'setup.openStudio', 'setup.tellCowork',
  'settings.language', 'settings.githubConnected', 'settings.githubNotConnected', 'settings.connectHelp', 'settings.wrongAccount',
  'settings.switchAccount', 'settings.analysis', 'settings.author', 'settings.reviewer', 'settings.reasoning', 'settings.noReview', 'settings.autoReview', 'settings.autoReviewShort',
  'settings.balanced', 'settings.max',
  'common.connect', 'common.save', 'common.edit', 'common.default', 'common.defaultModel', 'common.loading',
] as const satisfies readonly MessageKey[];

/** The card's messages by language; a language that leaves a message out (English variants) has the English (UK) one. */
export function cardMessages(): Record<string, Record<string, string>> {
  return Object.fromEntries(LOCALES.map((l) => {
    const catalog = CATALOGS[l.code] as Record<string, string>;
    return [l.code, Object.fromEntries(CARD_KEYS.map((k) => [k, messageText(catalog, l.code, k) ?? k]))];
  }));
}

/** JSON that is safe inside a script element. */
const embed = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

let cached: { key: string; html: string } | undefined;

/**
 * The card as one HTML document, with card.css, card.js and its messages inlined (a card.js holding a closing script tag is refused),
 * kept until one of the files changes.
 */
export function setupApp(): string {
  const paths = [repoPath('apps', 'studio', 'public', 'icon.svg'), repoPath('config', 'mcp', 'start', 'studio-card.css'),
    ...['card.css', 'card.js'].map((f) => repoPath('config', 'mcp', 'setup', f))];
  const key = paths.map((p) => statSync(p).mtimeMs).join(':');
  if (cached?.key === key) return cached.html;
  const [mark, base, css, js] = paths.map((p) => readFileSync(p, 'utf8'));
  if (/<\/script/i.test(js)) throw new Error('card.js must not contain a closing script tag.');
  const html = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + `<title>Set up Reimagination Studio</title><style>${(base + css).replace(/<\/style/gi, '<\\/style')}</style></head>`
    + '<body><div id="app"></div>'
    + `<script>window.__STUDIO_MARK__=${embed(mark)};window.__STUDIO_ACCOUNT_HINT__=${embed(TERMS.githubAccountHint)};window.__SETUP_I18N__=${embed(cardMessages())};window.__SETUP_LOCALES__=${embed(LOCALES.map((l) => ({ code: l.code, label: l.label })))};</script>`
    + `<script>${js}</script></body></html>`;
  cached = { key, html };
  return html;
}

/** What resources/read answers for the card. The Copy link button needs clipboardWrite; nothing else is asked of the browser. */
export function setupResource() {
  return {
    uri: SETUP_URI, mimeType: SETUP_MIME, text: setupApp(),
    _meta: { ui: { prefersBorder: false, permissions: { clipboardWrite: {} } }, 'openai/widgetPrefersBorder': false },
  };
}

/** How resources/list names the setup card. */
export const SETUP_RESOURCE = {
  uri: SETUP_URI, name: 'Set up Reimagination Studio', mimeType: SETUP_MIME,
  description: 'Connect GitHub Copilot, which runs the Studio\'s models, and choose the models, the reasoning and the language.',
};
