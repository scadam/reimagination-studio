import { mkdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { CopilotClient } from '@github/copilot-sdk';
import { isDemo, isLocal } from '../env';
import { shared } from '../shared';
import { TERMS } from '../terms';

/** The path the Copilot runtime keeps a session's own state under; MemoryFolder holds it in memory, apart from the package. */
export const SESSION_STATE_PATH = '/studio-session-state';
/** The path style of the in-memory session filesystem: the server's own (Windows or POSIX). */
export const conventions = process.platform === 'win32' ? 'windows' : 'posix';

const clients = shared('copilot', () => ({ plain: undefined as Promise<CopilotClient> | undefined, files: undefined as Promise<CopilotClient> | undefined }));

function options(withFiles: boolean) {
  const local = isLocal();
  const initialCwd = path.join(tmpdir(), 'studio-v2-sessions');
  mkdirSync(initialCwd, { recursive: true });
  return {
    // Locally the developer's signed-in Copilot CLI identity is used; deployed, every
    // session carries the signed-in user's own GitHub token instead.
    mode: local ? ('copilot-cli' as const) : ('empty' as const),
    baseDirectory: local ? path.join(homedir(), '.copilot') : path.join(tmpdir(), withFiles ? 'studio-copilot-files' : 'studio-copilot'),
    useLoggedInUser: local,
    logLevel: 'error' as const,
    ...(withFiles ? { sessionFs: { initialCwd, sessionStatePath: SESSION_STATE_PATH, conventions } as const } : {}),
  };
}

async function start(withFiles: boolean): Promise<CopilotClient> {
  // Demo mode is offline and scripted, so the runtime is never needed there: reaching it is a bug to surface, not to start.
  if (isDemo()) throw new Error('The Copilot runtime does not start in demo mode.');
  // A session that carries its own GitHub token gets the built-in GitHub MCP server (which hosts the web search) only
  // when the runtime is told so; it still has to ask for it with enableConfigDiscovery, which only research runs do.
  process.env.COPILOT_ENABLE_BUILTIN_GITHUB_MCP = 'true';
  const client = new CopilotClient(options(withFiles));
  await client.start();
  return client;
}

/** One runtime for ordinary calls, one registered with the in-memory session filesystem. */
export function copilotClient(withFiles = false): Promise<CopilotClient> {
  if (withFiles) {
    clients.files ??= start(true).catch((error) => { clients.files = undefined; throw error; });
    return clients.files;
  }
  clients.plain ??= start(false).catch((error) => { clients.plain = undefined; throw error; });
  return clients.plain;
}

/** A model the person's GitHub Copilot offers: its reasoning efforts, prompt and output limits in tokens, and whether it reads images. */
export type ModelInfo = {
  id: string;
  name: string;
  efforts: string[];
  promptTokens: number;
  outputTokens: number;
  vision: boolean;
};

type RawModel = {
  id: string; name?: string; policy?: { state?: string }; supportedReasoningEfforts?: string[];
  capabilities?: { supports?: { vision?: boolean; reasoningEffort?: boolean }; limits?: { max_prompt_tokens?: number; max_output_tokens?: number } };
};

const cache = shared('models', () => new Map<string, { at: number; models: ModelInfo[] }>());

/** The one model demo mode offers: it is scripted, so nothing is asked of GitHub and no runtime is started. */
export const DEMO_MODEL: ModelInfo = { id: 'demo-model', name: 'Demo model (scripted, offline)', efforts: [], promptTokens: 1_000_000, outputTokens: 100_000, vision: false };

/**
 * The models the person's GitHub Copilot offers (locally, those of the developer's Copilot CLI sign-in), without auto or disabled ones;
 * cached for ten minutes. When the connected GitHub account has no Copilot models, the error asks for one that has them.
 */
export async function listModels(token: string | null): Promise<ModelInfo[]> {
  if (isDemo()) return [DEMO_MODEL];
  const cacheKey = token ? token.slice(-12) : 'local';
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.models;
  const client = await copilotClient();
  let raw: RawModel[];
  try {
    raw = token
      ? ((await client.rpc.models.list({ gitHubToken: token })) as { models: RawModel[] }).models
      : ((await client.listModels()) as RawModel[]);
  } catch (error) {
    const message = (error as Error).message || '';
    // An account without a Copilot plan (a personal one, say, where the organisation gives another) has no access to the models.
    if (token && /401|403|404|unauthori[sz]ed|forbidden|not found|copilot/i.test(message)) {
      throw new Error(`GitHub Copilot is not available to the connected GitHub account. In Settings, switch to ${TERMS.githubAccount} and connect again.`);
    }
    throw error;
  }
  const models = raw
    .filter((m) => m.id !== 'auto' && m.policy?.state !== 'disabled')
    .map((m) => ({
      id: m.id,
      name: m.name ?? m.id,
      efforts: m.capabilities?.supports?.reasoningEffort === false ? [] : (m.supportedReasoningEfforts ?? []),
      promptTokens: m.capabilities?.limits?.max_prompt_tokens ?? 128_000,
      outputTokens: m.capabilities?.limits?.max_output_tokens ?? 16_000,
      vision: m.capabilities?.supports?.vision ?? false,
    }));
  cache.set(cacheKey, { at: Date.now(), models });
  return models;
}

/** Preference order for defaults: strongest long-context reasoning models first. */
const PREFERRED_AUTHOR = ['claude-opus-5.5', 'claude-opus-5', 'claude-opus-4.8', 'gpt-6.1-sol', 'gpt-5.6-sol', 'claude-sonnet-5.5', 'claude-sonnet-5', 'gpt-5.5'];
const PREFERRED_REVIEWER = ['gpt-5.6-sol', 'gpt-6.1-sol', 'gpt-6-sol', 'gpt-5.5', 'claude-sonnet-5.5', 'claude-opus-5'];

/** The model when the person has chosen none: the first preferred author (or reviewer) on offer, else the one with the most context. */
export function defaultModel(models: ModelInfo[], kind: 'author' | 'reviewer' = 'author'): string | undefined {
  if (isDemo() && models.some((m) => m.id === DEMO_MODEL.id)) return DEMO_MODEL.id;
  const order = kind === 'author' ? PREFERRED_AUTHOR : PREFERRED_REVIEWER;
  for (const id of order) if (models.some((m) => m.id === id)) return id;
  return [...models].sort((a, b) => b.promptTokens - a.promptTokens)[0]?.id;
}

/** The highest reasoning effort the model supports at or below the one wanted (max, xhigh, high, medium, low); none for a model without. */
export function bestEffort(model: ModelInfo | undefined, wanted: string = 'max'): string | undefined {
  if (!model || model.efforts.length === 0) return undefined;
  const ladder = ['max', 'xhigh', 'high', 'medium', 'low'];
  for (const level of ladder.slice(ladder.indexOf(wanted) < 0 ? 0 : ladder.indexOf(wanted))) {
    if (model.efforts.includes(level)) return level;
  }
  return undefined;
}
