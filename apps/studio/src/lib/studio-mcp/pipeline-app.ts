import { readFileSync, statSync } from 'node:fs';
import { repoPath } from '../env';
import { CATALOGS } from '../i18n/catalogs';
import { LOCALES } from '../i18n/locales';
import { messageText, type MessageKey } from '../i18n/translate';
import type { PipelineProposal } from '../pipeline/proposal';
import { usd } from '../position/format';
import { TERMS } from '../terms';

/**
 * The pipeline proposal as an MCP App (text/html;profile=mcp-app) that Cowork opens: what Cowork would add to the CRM for a workshop (an
 * opportunity, and a milestone for each wave of the case's rollout) beside what the CRM already holds for the account, each line's state and,
 * once approved, how each write went, with the totals against the account's target and gap. Its two buttons send the seller's choice to
 * the conversation (ui/message): approve, after which Cowork writes with the connected CRM tool, or get the Excel sheet. Its style sheet
 * and script are in config/mcp/pipeline; its words, in every language the Studio speaks, come from the Studio's catalogues. Nothing is
 * loaded from the network and it calls no tools, so its resource declares no domains. Kept until a file changes.
 */
export const PIPELINE_URI = 'ui://reimagination-studio/pipeline-proposal.html';
/** The MIME type that marks the app's HTML as an MCP App. */
export const PIPELINE_MIME = 'text/html;profile=mcp-app';

/** Every message the app shows. */
export const PIPELINE_KEYS = [
  'start.title', 'start.sent', 'start.failed',
  'pipeline.title', 'pipeline.intro', 'pipeline.filled', 'pipeline.proposed', 'pipeline.existing', 'pipeline.noneExisting', 'pipeline.opportunity', 'pipeline.milestone',
  'pipeline.state.new', 'pipeline.state.update', 'pipeline.state.covered', 'pipeline.state.conflict',
  'pipeline.state.committed', 'pipeline.state.unresolved', 'pipeline.state.outstanding',
  'pipeline.total', 'pipeline.approve', 'pipeline.approvePrompt', 'pipeline.excel', 'pipeline.excelPrompt', 'pipeline.approved',
  'case.rollout.people.one', 'case.rollout.people.other', 'case.aMonthOf', 'case.milestone.target', 'case.milestone.inYear', 'case.milestone.inYearNoGap',
] as const satisfies readonly MessageKey[];

/** The messages the app words by a count: it picks the form the language uses for it (Intl.PluralRules), else the other form. */
const PIPELINE_PLURALS = ['case.rollout.people'] as const;

/**
 * The app's words by language; a language that leaves one out (English variants) has the English (UK) one. A message worded by a count
 * comes in every form its language has (Arabic: zero, one, two, few, many and other; Hebrew: one, two and other) that its catalogue holds.
 */
export function pipelineMessages(): Record<string, Record<string, string>> {
  return Object.fromEntries(LOCALES.map((l) => {
    const catalog = CATALOGS[l.code] as Record<string, string>;
    const words: Record<string, string> = Object.fromEntries(PIPELINE_KEYS.map((k) => [k, messageText(catalog, l.code, k) ?? k]));
    for (const base of PIPELINE_PLURALS) {
      for (const form of new Intl.PluralRules(l.code).resolvedOptions().pluralCategories) {
        if (catalog[`${base}.${form}`] !== undefined) words[`${base}.${form}`] = catalog[`${base}.${form}`];
      }
    }
    return [l.code, words];
  }));
}

/**
 * What the tool that opens the app returns as structured content: the proposal with each line's state against the CRM and, when this very
 * proposal was approved, its operation's state and any error; up to 20 of the account's records, by date.
 */
export function pipelineState(p: PipelineProposal) {
  const ops = new Map((p.approved?.current ? p.approved.operations : []).map((o) => [o.key, o]));
  return {
    app: 'studio-pipeline' as const,
    proposal_id: p.proposal_id, workshop_id: p.workshop_id, customer: p.customer, process: p.process, account: p.account, filled: p.rollout.filled,
    lines: p.lines.map((l) => {
      const op = ops.get(l.key);
      return {
        key: l.key, kind: l.kind, name: l.name, due: l.due, monthly: l.monthly, users: l.users, state: l.state,
        ...(op ? { done: op.state, ...(op.error ? { error: op.error } : {}) } : {}),
        ...(l.match ? { match: { name: l.match.name, ...(l.match.number ? { number: l.match.number } : {}) } } : {}),
        ...(l.why ? { why: l.why } : {}),
      };
    }),
    existing: [...p.existing].sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999')).slice(0, 20).map((e) => ({
      kind: e.kind, name: e.name, ...(e.number ? { number: e.number } : {}), ...(e.due ? { due: e.due } : {}),
      ...(e.monthly !== undefined ? { monthly: e.monthly } : {}), ...(e.status ? { status: e.status } : {}),
    })),
    totals: p.totals,
    ...(p.approved ? { approved: { proposal_id: p.approved.proposal_id, current: p.approved.current, counts: p.approved.counts } } : {}),
  };
}

/**
 * What the model is told with the app open, in English: what it proposes line by line (for a client that cannot show the app), that nothing
 * is written until the user approves, and the tools for each next step.
 */
export function pipelineSentence(s: ReturnType<typeof pipelineState>): string {
  const n = (state: string) => s.lines.filter((l) => l.state === state).length;
  const lines = s.lines.slice(0, 12).map((l) => `${l.name} (${l.kind}, ${l.state}, ${l.due}, ${usd(l.monthly)} a month)`).join('; ');
  const done = s.approved?.current ? s.approved.counts : undefined;
  return `The pipeline proposal ${s.proposal_id} for ${s.customer} (${s.process}) is open in the conversation: ${n('new')} new, ${n('update')} to update, `
    + `${n('covered')} already in ${TERMS.crm} and ${n('conflict')} to check, ${usd(s.totals.monthly)} a month at full use. Lines: ${lines}. `
    + (s.filled ? 'Its rollout is the Studio\'s first fill from the case, so ask the user to check the numbers. ' : '')
    + (done ? `The user approved it already: ${done.committed} saved in ${TERMS.crm}, ${done.unresolved} not confirmed and ${done.outstanding} not saved yet. `
      + 'Call approve_pipeline_proposal again with this proposal_id and the same existing to get what is left to write (to_do). '
      : `Nothing is written to ${TERMS.crm} until the user approves: say in one line what it would add, then wait. When they approve (the app sends `
      + `"I approve pipeline proposal ${s.proposal_id}"), call approve_pipeline_proposal with this proposal_id and the same existing. `)
    + 'Write each operation in to_do with the connected CRM tool (msx-mcp or Dynamics 365 Sales), one at a time, the opportunity first, each description '
    + 'exactly as given (its reference finds the record again), and call record_pipeline_result after each write. When the user asks for the Excel sheet '
    + `(the app sends "Send me pipeline proposal ${s.proposal_id} as an Excel sheet"), or no CRM tool is connected, call record_pipeline_result with no results: it returns the sheet.`;
}

/** JSON that is safe inside a script element. */
const embed = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

let cached: { key: string; html: string } | undefined;

/**
 * The app as one HTML document, with card.css, card.js and its words inlined (a card.js holding a closing script tag is refused), kept
 * until one of the files changes.
 */
export function pipelineApp(): string {
  const paths = [repoPath('apps', 'studio', 'public', 'icon.svg'), repoPath('config', 'mcp', 'start', 'studio-card.css'),
    ...['card.css', 'card.js'].map((f) => repoPath('config', 'mcp', 'pipeline', f))];
  const key = paths.map((p) => statSync(p).mtimeMs).join(':');
  if (cached?.key === key) return cached.html;
  const [mark, base, css, js] = paths.map((p) => readFileSync(p, 'utf8'));
  if (/<\/script/i.test(js)) throw new Error('card.js must not contain a closing script tag.');
  const html = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + `<title>Pipeline for ${TERMS.crm}</title><style>${(base + css).replace(/<\/style/gi, '<\\/style')}</style></head>`
    + '<body><div id="app"></div>'
    + `<script>window.__STUDIO_MARK__=${embed(mark)};window.__STUDIO_CRM__=${embed(TERMS.crmLabel)};window.__PIPELINE_I18N__=${embed(pipelineMessages())};window.__PIPELINE_LOCALES__=${embed(LOCALES.map((l) => ({ code: l.code, label: l.label })))};</script>`
    + `<script>${js}</script></body></html>`;
  cached = { key, html };
  return html;
}

/** What resources/read answers for the app. It asks nothing of the browser. */
export function pipelineResource() {
  return { uri: PIPELINE_URI, mimeType: PIPELINE_MIME, text: pipelineApp(), _meta: { ui: { prefersBorder: false }, 'openai/widgetPrefersBorder': false } };
}

/** How resources/list names the app. */
export const PIPELINE_RESOURCE = {
  uri: PIPELINE_URI, name: `Reimagination Studio: pipeline for ${TERMS.crm}`, mimeType: PIPELINE_MIME,
  description: `The opportunity and milestones a workshop proposes for ${TERMS.crm}, beside what ${TERMS.crm} already holds for the account, for the seller to approve.`,
};
