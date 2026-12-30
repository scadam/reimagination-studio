import { defaultModel, listModels, type ModelInfo } from '../copilot/client';
import { readSettings, writeSettings } from '../data';
import { isDemo, publicOrigin } from '../env';
import { connection, expectedLogin, githubConfigured, githubToken } from '../github';
import { isLocale, type Locale } from '../i18n/locales';
import { actorOf, type User } from '../identity/session';
import type { Settings } from '../model';
import { CODES, ToolError } from './errors';
import { TERMS } from '../terms';

/**
 * Setting up Reimagination Studio from Copilot Cowork (contract 2.6.0): what the setup card shows and saves. It is the Studio's Settings
 * dialog for someone who has not opened the Studio yet: their GitHub Copilot connection, which runs the Studio's models, and their choice
 * of models, reasoning and language, read and written exactly where the Settings dialog reads and writes them.
 */

/** The reasoning a choice may name: the Settings dialog offers the first two; the others are kept when already chosen. */
export const EFFORTS = ['balanced', 'max', 'xhigh', 'high', 'medium'] as const;
type Effort = (typeof EFFORTS)[number];

/** The setup as the card shows it: the GitHub Copilot connection, the choices saved, the models offered, and whether models can run. */
export type SetupState = {
  app: 'studio-setup';
  user: { name: string; email: string };
  github: {
    /** unavailable: this Studio has no GitHub app to connect to. */
    status: 'connected' | 'not_connected' | 'unavailable';
    login?: string;
    name?: string;
    /** The person's own GitHub login, where their organisation gives managed accounts, which GitHub is asked to suggest. */
    expected_login?: string;
    wrong_account: boolean;
    /** The Studio's own page that starts connecting, behind its sign-in; it comes back to a page that sends the person back to Cowork. */
    connect_url: string;
    /** Connected, but GitHub Copilot offers the account no models (a personal account, or an expired connection), or did not answer. */
    problem?: 'no_copilot' | 'unreachable';
  };
  /** The choices as saved: null is the default (analysis, author), no separate review (reviewer), or the language not chosen yet. */
  settings: { language: Locale | null; analysis_model: string | null; author_model: string | null; reviewer_model: string | null; effort: string };
  /** The models GitHub Copilot offers this person (empty until it is connected). */
  models: { id: string; name: string }[];
  defaults: { analysis?: string; author?: string };
  /** The person has chosen their models or reasoning, in the setup card or the Studio's Settings, even if they kept the defaults. */
  models_chosen: boolean;
  /** The Studio can run models for this person. */
  ready: boolean;
  web_url: string;
};

/** The choices save_studio_setup may change: the language, the three models and the reasoning; saveSetup checks each before saving it. */
export type SetupInput = { language?: unknown; analysis_model?: unknown; author_model?: unknown; reviewer_model?: unknown; effort?: unknown };

/** Where a person starts connecting GitHub Copilot from Cowork (the setup card, or a link in the chat). */
export const connectUrl = () => `${publicOrigin()}/connect/github?from=cowork`;

/** Whether the person has chosen their models or reasoning, in the setup card or the Studio's Settings, even if they kept the defaults. */
export const modelsChosen = (s: Settings): boolean =>
  Boolean(s.modelsChosenAt) || s.analysisModel !== undefined || s.authorModel !== undefined || s.reviewerModel !== undefined || s.effort !== undefined;

/** What get_studio_status says about setting up: needed before any model runs; suggested once to someone who never chose their models. */
export function setupAdvice(connected: boolean, settings: Settings): { needed: boolean; suggested: boolean; models_chosen: boolean; next_step?: string } {
  const chosen = modelsChosen(settings);
  const needed = !connected;
  const suggested = connected && !chosen && !settings.setupCardAt;
  const next_step = needed
    ? 'Call set_up_studio: a card in the conversation lets the user connect GitHub Copilot, which runs the Studio\'s models, and choose their models, '
      + 'and sends a message when they have finished. Wait for that message before any step that runs a model.'
    : suggested
      ? 'The user has not chosen their models yet: call set_up_studio once so that they can, and carry on without waiting (the defaults run until they save).'
      : undefined;
  return { needed, suggested, models_chosen: chosen, ...(next_step ? { next_step } : {}) };
}

/** A model list for the card should not hold a call up: Cowork gives a tool call 30 seconds. */
const MODELS_WAIT_MS = 20_000;

async function modelsFor(user: User): Promise<{ list: ModelInfo[]; problem?: 'no_copilot' | 'unreachable' }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const list = await Promise.race([
      githubToken(user).then((token) => listModels(token)),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('GitHub Copilot did not answer in time.')), MODELS_WAIT_MS); }),
    ]);
    return list.length ? { list } : { list, problem: 'no_copilot' };
  } catch (error) {
    const message = (error as Error).message ?? '';
    return { list: [], problem: /not available to the connected GitHub account|\b40[134]\b|unauthori[sz]ed|forbidden|bad credentials/i.test(message) ? 'no_copilot' : 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The person's setup as the card shows it, with the models GitHub Copilot offers them (asked for, up to 20 seconds). With `shown`, it
 * records that the card was shown, so that it is no longer suggested; nothing else is written.
 */
export async function setupState(user: User, options: { shown?: boolean } = {}): Promise<SetupState> {
  const me = actorOf(user);
  const [conn, settings] = await Promise.all([connection(user), readSettings(user)]);
  // The first time the card is shown it is no longer suggested; nothing else is written by looking.
  if (options.shown && !settings.setupCardAt) await writeSettings(user, { ...settings, setupCardAt: new Date().toISOString() });
  const models = conn ? await modelsFor(user) : { list: [] as ModelInfo[] };
  const expected = expectedLogin(user);
  const offered = new Set(models.list.map((m) => m.id));
  // A model the account no longer offers falls back to the default when a run starts, so it shows as the default here.
  const pick = (id: string | null | undefined) => (id && offered.has(id) ? id : null);
  return {
    app: 'studio-setup',
    user: { name: me.name, email: me.email },
    github: {
      status: conn ? 'connected' : githubConfigured() || me.local || isDemo() ? 'not_connected' : 'unavailable',
      ...(conn ? { login: conn.login, name: conn.name } : {}),
      ...(expected ? { expected_login: expected } : {}),
      wrong_account: Boolean(conn && expected && !me.local && !isDemo() && conn.login.toLowerCase() !== expected),
      connect_url: connectUrl(),
      ...(models.problem ? { problem: models.problem } : {}),
    },
    settings: {
      language: settings.language ?? null,
      analysis_model: pick(settings.analysisModel),
      author_model: pick(settings.authorModel),
      // The reviewer: a model, 'none' (no separate review) or 'auto' (the default: another family reviews what Claude Opus did not write).
      reviewer_model: settings.reviewerModel === null ? 'none' : settings.reviewerModel === undefined || settings.reviewerModel === 'auto' ? 'auto' : pick(settings.reviewerModel) ?? 'auto',
      effort: settings.effort ?? 'balanced',
    },
    models: models.list.map((m) => ({ id: m.id, name: m.name })),
    defaults: { analysis: defaultModel(models.list), author: defaultModel(models.list) },
    models_chosen: modelsChosen(settings),
    ready: Boolean(conn) && models.list.length > 0 && !models.problem,
    web_url: `${publicOrigin()}/`,
  };
}

/**
 * Saves the choices given, as the Studio's Settings do: `default` for the default analysis or author model, `none` for no separate review,
 * `auto` for an automatic review (another model family reviews skills Claude Opus did not write), otherwise a model GitHub Copilot offers
 * the person. Choosing models or reasoning, even unchanged, records that they have chosen.
 */
export async function saveSetup(user: User, input: SetupInput): Promise<{ state: SetupState; saved: string[] }> {
  const current = await readSettings(user);
  const next: Settings = { ...current };
  const saved: string[] = [];
  if (input.language !== undefined) {
    if (!isLocale(input.language)) throw new ToolError(CODES.VALIDATION_FAILED, `${String(input.language)} is not a language the Studio speaks.`);
    next.language = input.language;
    saved.push('language');
  }
  const fields = (['analysis_model', 'author_model', 'reviewer_model'] as const).filter((k) => input[k] !== undefined);
  const named = fields.filter((k) => !['default', 'none', 'auto'].includes(String(input[k])));
  let offered = new Set<string>();
  if (named.length) {
    if (!(await connection(user))) {
      throw new ToolError(CODES.GITHUB_NOT_CONNECTED, 'Connect GitHub Copilot first: the models come from it.', 'Connect it in the setup card, then choose the models.');
    }
    const models = await modelsFor(user);
    if (models.problem === 'no_copilot') {
      throw new ToolError(CODES.GITHUB_TOKEN_EXPIRED, 'GitHub Copilot offers the connected account no models.', `Connect again with ${TERMS.githubAccount}.`);
    }
    if (models.problem) throw new ToolError(CODES.RATE_LIMITED, 'GitHub Copilot did not answer just now.', 'Try again in a minute.', 60);
    offered = new Set(models.list.map((m) => m.id));
  }
  for (const k of fields) {
    const value = String(input[k]);
    const kept = k === 'reviewer_model' ? ['none', 'auto'] : ['default'];
    if (!kept.includes(value) && !offered.has(value)) {
      throw new ToolError(CODES.VALIDATION_FAILED, `${value} is not a model GitHub Copilot offers you.`, `Choose ${kept.join(' or ')}, or one of the models get_studio_setup lists.`);
    }
    if (k === 'reviewer_model') next.reviewerModel = value === 'none' ? null : value;
    else if (k === 'analysis_model') next.analysisModel = value === 'default' ? undefined : value;
    else next.authorModel = value === 'default' ? undefined : value;
    saved.push(k);
  }
  if (input.effort !== undefined) {
    if (!EFFORTS.includes(input.effort as Effort)) throw new ToolError(CODES.VALIDATION_FAILED, `${String(input.effort)} is not a reasoning choice.`, 'Choose balanced or max.');
    next.effort = input.effort as Effort;
    saved.push('effort');
  }
  if (saved.some((k) => k !== 'language')) next.modelsChosenAt = new Date().toISOString();
  if (saved.length) await writeSettings(user, next);
  return { state: await setupState(user), saved };
}

/** What the model reads when the card opens: one paragraph, so that its context stays small. */
export function setupSentence(s: SetupState): string {
  const lead = 'The Reimagination Studio setup card is open in the conversation.';
  if (s.github.status === 'unavailable') {
    return `${lead} GitHub sign-in is not set up on this Studio, so it cannot run models: tell the user to ask the Studio's service owners.`;
  }
  if (!s.ready) {
    const why = s.github.status === 'connected'
      ? `GitHub Copilot is connected as ${s.github.login} but ${s.github.problem === 'unreachable' ? 'did not answer just now' : 'offers that account no models (a personal account, or an expired connection)'}`
      : 'GitHub Copilot is not connected';
    return `${lead} ${why}, so the Studio cannot run models for this person yet. Ask the user, in one line, to connect GitHub Copilot and choose their `
      + 'models in the card (Connect opens GitHub in their browser), then stop: the card sends a message when they have finished. Do not start a step '
      + 'that runs a model before it arrives; steps that run no model (finding or creating the workshop, adding evidence) can go ahead. If the user '
      + `cannot see the card, give them ${s.github.connect_url} to connect in their browser instead, and wait for them to say they have.`;
  }
  const name = (id: string | null | undefined) => (id ? s.models.find((m) => m.id === id)?.name ?? id : 'none');
  const reviewer = s.settings.reviewer_model === 'auto' ? 'automatic (a model of another family reviews skills not written by Claude Opus)'
    : s.settings.reviewer_model && s.settings.reviewer_model !== 'none' ? name(s.settings.reviewer_model) : 'none (no separate review)';
  return `${lead} GitHub Copilot is connected as ${s.github.login}. Models: analysis ${name(s.settings.analysis_model ?? s.defaults.analysis)}, `
    + `skill author ${name(s.settings.author_model ?? s.defaults.author)}, reviewer ${reviewer}, `
    + `reasoning ${s.settings.effort}${s.settings.language ? `, language ${s.settings.language}` : ''}. The user can change them in the card; nothing needs to wait for it.`;
}
