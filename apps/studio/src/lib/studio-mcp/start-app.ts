import { readFileSync, statSync } from 'node:fs';
import { repoPath } from '../env';
import { CATALOGS } from '../i18n/catalogs';
import { LOCALES } from '../i18n/locales';
import { enGB } from '../i18n/messages/en-GB';
import { messageText, type MessageKey } from '../i18n/translate';
import type { StudioStatus } from './adapter';
import { ACCOUNT_POSITION } from '../position';
import { STAGES } from '../position/format';
import type { CustomerJourney } from '../position/journey';
import type { Principal } from './types';

/**
 * The start card (contract 2.7.0): what Reimagination Studio can do, as one HTML document, an MCP App that show_studio_start opens in Copilot
 * Cowork. The two original creation choices stay compatible. Adding evidence and opening the room target existing workshops.
 * Finding an existing scenario is independent of those choices
 * and of whether their GitHub Copilot connection is set up. Its style sheet and script are in config/mcp/start; its words come from the Studio's
 * catalogues. Nothing is loaded from the network. Kept until a file changes.
 */
export const START_URI = 'ui://reimagination-studio/studio-start.html';
/** The MIME type that marks the card's HTML as an MCP App. */
export const START_MIME = 'text/html;profile=mcp-app';

/** The ways to start, in the order the card shows them: the account plan (once for each organisation), then a team's work, from its first version. */
export const START_CHOICES = ['account', 'workshop'] as const;
/** The ways this Studio offers: planning an account needs the organisation's own account-position module (lib/position). */
export const offeredChoices = () => START_CHOICES.filter((c) => ACCOUNT_POSITION || c !== 'account');

/** Every message the card shows: its own, a title, text and example for each way to start, and the name of each stage of the journey. */
export const START_KEYS = [
  'start.title', 'start.lead', 'start.intro', 'start.new', 'start.try', 'start.sent', 'start.failed', 'start.connected', 'start.notConnected', 'start.unavailable',
  'start.setUp', 'start.setUpPrompt', 'start.openStudio',
  'walkthrough.back', 'start.evidence.title', 'start.evidence.text', 'start.evidence.prompt',
  'start.meeting.title', 'start.meeting.text', 'start.meeting.prompt', 'start.byName',
  'start.useWorkIQ', 'start.context', 'start.known', 'start.choose', 'start.choosePrompt', 'start.withIQ', 'start.withoutIQ',
  'start.continue.title', 'start.continue.go', 'start.continue.prompt', 'start.continue.next', 'start.continue.briefing',
  ...START_CHOICES.flatMap((c) => [`start.${c}.title`, `start.${c}.text`, `start.${c}.prompt`] as const),
  ...STAGES.map((s) => `start.stage.${s}` as const),
] as const satisfies readonly MessageKey[];

/** The card's words by language; a language that leaves one out (English variants) has the English (UK) one. */
export function startMessages(): Record<string, Record<string, string>> {
  return Object.fromEntries(LOCALES.map((l) => {
    const catalog = CATALOGS[l.code] as Record<string, string>;
    const messages = Object.fromEntries(START_KEYS.map((k) => [k, messageText(catalog, l.code, k) ?? k]));
    const library = catalog['admin.tab.library'] ?? enGB['admin.tab.library'];
    return [l.code, {
      ...messages,
      'start.scenario.title': l.code.startsWith('en-') ? 'Find a scenario' : library,
      'start.scenario.prompt': l.code.startsWith('en-') ? 'Show me the Copilot Cowork scenario library.' : `${catalog['tools.open'] ?? enGB['tools.open']} · ${library} (Copilot Cowork)`,
    }];
  }));
}

/** Where the person left off: the newest workshop of each of their three newest organisations, with its next step. */
function resume(customers: CustomerJourney[] = []) {
  return customers.flatMap((c) => c.workshops.slice(0, 1).map((w) => ({
    customer: c.customer_name, work: w.kind === 'account' ? null : w.process, workshop_id: w.workshop_id, stage: w.current, next: w.next.say,
  }))).slice(0, 3);
}

/** What show_studio_start returns: the card reads it; the model reads the same choices, in English. */
export function startState(p: Principal, s: Pick<StudioStatus, 'github' | 'setup' | 'web_url'>, customers?: CustomerJourney[]) {
  const en = enGB as Record<string, string>;
  return {
    app: 'studio-start' as const,
    user: { name: p.name },
    github: { status: s.github.status, ...(s.github.login ? { login: s.github.login } : {}) },
    setup_needed: s.setup.needed,
    web_url: s.web_url,
    resume: resume(customers),
    choices: offeredChoices().map((id) => ({ id, title: en[`start.${id}.title`], what: en[`start.${id}.text`], example: en[`start.${id}.prompt`] })),
  };
}

/** What the model is told with the card. */
export function startSentence(state: ReturnType<typeof startState>): string {
  const resume = state.resume.length
    ? `It first offers to pick up where they left off: ${state.resume.map((r) => `${r.customer}${r.work ? ` (${r.work})` : ''}, next "${r.next}"`).join('; ')}. `
      + 'Its Continue button sends "Continue the work for <organisation> (<work>): <step>. [<workshop ID>]": work in that workshop. '
    : '';
  return `The Reimagination Studio start card is open in the conversation. ` + resume
    + 'They can reimagine a process they know, or ask for help to choose one: their transcripts and documents become a working plugin (the plugin skill reimagination-studio-reimagine). '
    + 'Search the user’s Microsoft 365 content only when they opt in to Work IQ. '
    + `They can also ${ACCOUNT_POSITION ? 'plan an account once, ' : ''}add evidence to a specific workshop or open an existing demo for the room without rebuilding it. `
    + 'Find a scenario asks to open the Copilot Cowork scenario library (browse_cowork_scenarios); it needs no setup and starts no workshop. '
    + 'Say one line inviting them to choose or to name the process they want to change, then wait. Do not list the features or start a job. '
    + (state.setup_needed ? 'Their GitHub Copilot connection is not set up: when they pick a step that runs a model, call set_up_studio first.' : '');
}

/** JSON that is safe inside a script element. */
const embed = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

let cached: { key: string; html: string } | undefined;

/**
 * The card as one HTML document, with card.css, card.js and its words inlined (a card.js holding a closing script tag is refused), kept
 * until one of the files changes.
 */
export function startApp(): string {
  const paths = [repoPath('apps', 'studio', 'public', 'icon.svg'),
    ...['studio-card.css', 'card.css', 'card.js'].map((f) => repoPath('config', 'mcp', 'start', f))];
  const key = paths.map((p) => statSync(p).mtimeMs).join(':');
  if (cached?.key === key) return cached.html;
  const [mark, base, css, js] = paths.map((p) => readFileSync(p, 'utf8'));
  if (/<\/script/i.test(js)) throw new Error('card.js must not contain a closing script tag.');
  const html = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + `<title>Reimagination Studio</title><style>${(base + css).replace(/<\/style/gi, '<\\/style')}</style></head>`
    + '<body><div id="app"></div>'
    + `<script>window.__STUDIO_MARK__=${embed(mark)};window.__START_I18N__=${embed(startMessages())};window.__START_LOCALES__=${embed(LOCALES.map((l) => ({ code: l.code, label: l.label })))};</script>`
    + `<script>${js}</script></body></html>`;
  cached = { key, html };
  return html;
}

/** What resources/read answers for the card. It asks nothing of the browser. */
export function startResource() {
  return { uri: START_URI, mimeType: START_MIME, text: startApp(), _meta: { ui: { prefersBorder: false }, 'openai/widgetPrefersBorder': false } };
}

/** How resources/list names the start card. */
export const START_RESOURCE = {
  uri: START_URI, name: 'Reimagination Studio: what it can do', mimeType: START_MIME,
  description: 'Continue a workshop, reimagine a process, add evidence or open a live meeting. Browse examples without a build.',
};
