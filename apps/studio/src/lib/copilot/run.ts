import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { CopilotSession, SessionConfig, Tool } from '@github/copilot-sdk';
import { z } from 'zod';
import type { User } from '../identity/session';
import { isDemo } from '../env';
import { githubToken } from '../github';
import { draining, RESTARTED } from '../jobs';
import { isLongText, refusingLongText } from '../text-fit';
import { bestEffort, conventions, copilotClient, listModels } from './client';
import { runDemo, type DemoRun } from './demo';
import { MemoryFolder, NATIVE_FILE_TOOLS } from './memfs';

/** Takes a run's short progress notes ("Thinking", "Writing SKILL.md"), which its job keeps for the person to see while it works. */
export type Progress = (note: string) => void;

/** The runtime's hosted web search: a tool of its built-in GitHub MCP server, shown to the model as `web_search`. */
export const WEB_SEARCH = 'web_search';

/**
 * Microsoft Learn's public MCP server (no sign-in): Microsoft's own documentation, searched and read by the model, so that what a run says
 * about a Microsoft product, its data and its exports (a usage report's columns, a licence's fields, a recommended practice) matches the
 * documentation. Offered only to runs that ask for it, and only its search and read tools. STUDIO_LEARN_MCP=off turns it off.
 */
export const LEARN_SERVER = 'microsoft-learn';
export const LEARN_URL = 'https://learn.microsoft.com/api/mcp';
/** The only tools of Microsoft Learn's server a run is offered: search the documentation and read one of its pages. */
export const LEARN_TOOLS = ['microsoft_docs_search', 'microsoft_docs_fetch'] as const;
/** The names the runtime gives the server's tools: `<server>-<tool>`. */
export const LEARN_TOOL_NAMES = LEARN_TOOLS.map((t) => `${LEARN_SERVER}-${t}`);
/** Whether runs may use Microsoft Learn's server: yes, unless STUDIO_LEARN_MCP=off. */
export const learnAvailable = () => process.env.STUDIO_LEARN_MCP !== 'off';

/** The runtime asks before a tool runs: the studio's own tools, the hosted web search of a research run and Microsoft Learn's tools are approved. */
function allowedRequest(request: unknown, web: boolean, learn: boolean): boolean {
  const r = request as { kind?: string; serverName?: string; toolName?: string };
  return r.kind === 'custom-tool' || (web && r.kind === 'mcp' && r.serverName === 'github-mcp-server' && r.toolName === WEB_SEARCH) || (learn && isLearnRequest(r));
}
const isLearnRequest = (r: { kind?: string; serverName?: string; toolName?: string }) =>
  r.kind === 'mcp' && r.serverName === LEARN_SERVER && (LEARN_TOOLS as readonly string[]).includes(String(r.toolName));

/** A tool's result as text: a string, or an MCP server's content blocks. */
export function resultText(result: unknown): string | undefined {
  const r = result as { content?: unknown; detailedContent?: unknown } | undefined;
  if (typeof r?.content === 'string' && r.content) return r.content;
  if (typeof r?.detailedContent === 'string' && r.detailedContent) return r.detailedContent;
  if (Array.isArray(r?.content)) {
    const text = r.content.map((c) => (typeof c === 'string' ? c : typeof (c as { text?: unknown })?.text === 'string' ? (c as { text: string }).text : '')).join('\n');
    return text || undefined;
  }
  return undefined;
}

/** One run of a model for a person: the model and effort, the system prompt and prompt, the tools it may use, and when it stops. */
export type AgentRun = {
  user: User;
  model: string;
  effort?: string;
  system: string;
  prompt: string;
  tools?: Tool[];
  /** Give the model its native file tools over an in-memory package folder. */
  folder?: { name: string; files?: Iterable<[string, string]>; guide?: Iterable<[string, string]>; folders?: string[] };
  images?: { data: string; mimeType: string; name: string }[];
  onProgress?: Progress;
  signal?: AbortSignal;
  /**
   * Abort if no event arrives for this long (default 15 minutes). A model that does not stream its reasoning is silent while it
   * thinks: a deep run that has just read its web search results can say nothing for several minutes, longer when the model
   * service is slow, so a limit of a few minutes ends runs that were working.
   */
  idleMs?: number;
  /** Return undefined when finished, or a follow-up message to send. */
  until?: (turn: number) => string | undefined | Promise<string | undefined>;
  maxTurns?: number;
  /** Build the system prompt once the in-memory folder exists (it needs the folder's absolute path). */
  prepare?: (folder: MemoryFolder) => string;
  /**
   * Give the model the hosted web search (the `web_search` tool, Bing-grounded, with the pages it cites). Only for runs
   * whose job is research; the tool is the only one the model gets beyond the ones listed in `tools`.
   */
  web?: boolean;
  /**
   * Give the model Microsoft Learn's search and read tools (Microsoft's public documentation), for a run that writes about Microsoft
   * products, their data or their recommended practice. Only for a person who asked for web research: the searches leave the Studio.
   */
  learn?: boolean;
  /** Called with the text a tool returned, so a run can see which addresses a search turned up. */
  onToolResult?: (tool: string, result: string) => void;
  /**
   * Demo mode (STUDIO_DEMO=1) only: a scripted run that calls this run's own tools with canned arguments, in place of a
   * model. A run without one is not available in demo mode.
   */
  demo?: (run: DemoRun) => Promise<void>;
};

/** What a run gives back: the model's text, the turns it took, the package folder it wrote in, and the model and effort it ran with. */
export type AgentResult = {
  text: string; turns: number; folder?: MemoryFolder; model: string; effort?: string;
  /** What the model searched the web for, and whether the search tool was offered at all (a `web` run only). */
  searches: string[];
  searchUnavailable: boolean;
  /** What the model searched Microsoft Learn for and the pages it read there (a `learn` run only). */
  learned: string[];
};

/** A run that failed or was stopped, with the message for the person (stopped, the model silent or unavailable, the Studio restarting). */
export class AgentError extends Error {}

/**
 * At a deploy Container Apps sends SIGTERM to every process in the old replica, not only the app, and the Copilot runtime
 * ends its sessions on it: a turn that hears nothing for this long once the replica is stopping will not finish, so it
 * ends then (the page offers to run it again) rather than at the end of the grace period.
 */
const STOPPING_QUIET_MS = 60_000;
/** A runtime that has gone never answers the session's disconnect. */
const DISCONNECT_MS = 10_000;

/** How many times a tool asks the model to write over-long text again, shorter, before it keeps the text's whole sentences instead. */
export const LONG_TEXT_TRIES = 2;

/**
 * A tool whose arguments are validated leniently; problems go back to the model to fix. Text over its limit is refused at first, so the
 * model writes it again (never cut off); `strict` tells the handler that its own length checks should refuse too.
 */
export function structuredTool<S extends z.ZodType>(name: string, description: string, schema: S,
  handler: (value: z.output<S>, call: { strict: boolean }) => string | Promise<string>): Tool {
  let refused = 0;
  return {
    name,
    description,
    parameters: z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>,
    skipPermission: true,
    handler: async (raw: unknown) => {
      let args = raw;
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch { /* left as text */ } }
      const strict = refused < LONG_TEXT_TRIES;
      const parsed = refusingLongText(strict, () => schema.safeParse(args));
      if (!parsed.success) {
        if (parsed.error.issues.some((i) => isLongText(i.message))) refused++;
        const problems = parsed.error.issues.slice(0, 12).map((i) => `- ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
        return `Not saved. Fix these and call ${name} again:\n${problems}`;
      }
      try {
        const answer = await handler(parsed.data, { strict });
        if (answer.startsWith('Not saved') && isLongText(answer)) refused++;
        else if (!answer.startsWith('Not saved')) refused = 0;
        return answer;
      } catch (error) { return `Not saved: ${(error as Error).message}`; }
    },
  };
}

const describeTool = (name: string, args: unknown): string => {
  const a = (typeof args === 'string' ? (() => { try { return JSON.parse(args); } catch { return {}; } })() : args) as Record<string, unknown> | undefined;
  const file = typeof a?.path === 'string' ? path.basename(String(a.path)) : '';
  if (name === 'create') return `Writing ${file}`;
  if (name === 'edit' || name === 'apply_patch') return `Editing ${file || 'files'}`;
  if (name === 'view') return `Reading ${file || 'folder'}`;
  if (name === 'save_film') return 'Saving the movie';
  if (name === 'read_web_page') { try { return `Reading ${new URL(String(a?.url)).hostname}`; } catch { return 'Reading a web page'; } }
  if (name === 'web_search') { const q = String(a?.query ?? '').replace(/\s+/g, ' ').trim(); return q ? `Searching the web: ${q}` : 'Searching the web'; }
  if (name === LEARN_TOOL_NAMES[0]) { const q = String(a?.query ?? '').replace(/\s+/g, ' ').trim(); return q ? `Searching Microsoft Learn: ${q}` : 'Searching Microsoft Learn'; }
  if (name === LEARN_TOOL_NAMES[1]) { try { return `Reading Microsoft Learn: ${new URL(String(a?.url)).pathname.split('/').filter(Boolean).slice(-1)[0] ?? 'a page'}`; } catch { return 'Reading Microsoft Learn'; } }
  return name.replace(/_/g, ' ');
};

/**
 * STUDIO_DEMO_DELAY_MS (at most 30 s) makes a scripted run take that long, as a real model's run does, so that a demo or a conformance run
 * can watch jobs in progress and meet the per-person job limit. Off by default, so tests stay fast.
 */
function demoPause(signal?: AbortSignal): Promise<void> {
  const ms = Math.min(Math.max(Number(process.env.STUDIO_DEMO_DELAY_MS) || 0, 0), 30_000);
  if (!ms) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new AgentError('Stopped.')); }, { once: true });
  });
}

/**
 * Runs a model through the Copilot SDK as the person, with their own GitHub token, and returns what it wrote. The model gets only the run's
 * tools, plus the file tools over an in-memory package folder, the hosted web search or Microsoft Learn where the run asks for them.
 * It ends when stopped or after idleMs with no word from the model (a minute once the server is stopping); demo mode runs a script instead.
 */
export async function runAgent(run: AgentRun): Promise<AgentResult> {
  if (isDemo()) {
    if (!run.demo) throw new AgentError('This step is not available in demo mode.');
    if (run.signal?.aborted) throw new AgentError('Stopped.');
    await demoPause(run.signal);
    return runDemo(run, run.demo);
  }
  const started = Date.now();
  const report = run.onProgress ?? (() => undefined);
  // Every progress note also goes to the server log with the elapsed time, so slow runs can be diagnosed.
  const say: Progress = (note) => { console.log(`[agent ${run.model}] +${Math.round((Date.now() - started) / 1000)}s ${note}`); report(note); };
  const token = await githubToken(run.user);
  const models = await listModels(token);
  const info = models.find((m) => m.id === run.model);
  if (!info) throw new AgentError(`The model ${run.model} is not available to this account.`);
  const effort = bestEffort(info, run.effort ?? 'max');
  const client = await copilotClient(Boolean(run.folder));
  const tools = run.tools ?? [];
  const toolNames = tools.map((t) => t.name);
  // The hosted web search is offered to research runs only, and never alongside the package file tools.
  const web = run.web === true && !run.folder;
  // Microsoft Learn only by name, so that no other tool of any MCP server is offered with it.
  const learn = run.learn === true && learnAvailable();
  const allowed = [...toolNames, ...(web ? [WEB_SEARCH] : []), ...(learn ? LEARN_TOOL_NAMES.map((n) => `mcp:${n}`) : [])];

  let directory: string | undefined;
  let folder: MemoryFolder | undefined;
  if (run.folder) {
    directory = await mkdtemp(path.join(tmpdir(), 'studio-run-'));
    folder = new MemoryFolder(directory, run.folder.name, conventions, run.folder.files ?? []);
    folder.addFolders(run.folder.folders ?? []);
    for (const [p, body] of run.folder.guide ?? []) folder.guide.set(p, body);
  }
  // Nothing is read from the process's own folder: the run starts in an empty one of its own.
  if (web) directory = await mkdtemp(path.join(tmpdir(), 'studio-web-'));

  const system = folder && run.prepare ? run.prepare(folder) : run.system;
  const promptChars = system.length + run.prompt.length;
  const config: SessionConfig = {
    ...(token ? { gitHubToken: token } : {}),
    model: run.model,
    ...(effort ? { reasoningEffort: effort as SessionConfig['reasoningEffort'] } : {}),
    ...(promptChars > 300_000 ? { contextTier: 'long_context' as const } : {}),
    systemMessage: { mode: 'replace', content: system },
    tools,
    availableTools: [...allowed, ...(folder ? NATIVE_FILE_TOOLS.map((n) => `builtin:${n}`) : [])],
    ...(learn ? { mcpServers: { [LEARN_SERVER]: { type: 'http' as const, url: LEARN_URL, tools: [...LEARN_TOOLS], timeout: 60_000 } } } : {}),
    onPermissionRequest: folder
      ? async (request, invocation) => (learn && isLearnRequest(request as { kind?: string }) ? { kind: 'approved' as const } : folder!.onPermissionRequest(request, invocation))
      : async (request) => (allowedRequest(request, web, learn) ? { kind: 'approved' } : { kind: 'denied-no-approval-rule-and-could-not-request-from-user' }),
    streaming: true,
    infiniteSessions: { enabled: false },
    skipEmbeddingRetrieval: true,
    embeddingCacheStorage: 'in-memory',
    enableSkills: false,
    enableConfigDiscovery: web,
    enableSessionStore: false,
    enableHostGitOperations: false,
    enableFileHooks: false,
    enableOnDemandInstructionDiscovery: false,
    ...(folder ? {
      workingDirectory: directory,
      createSessionFsProvider: () => folder!.provider,
      hooks: { onPreToolUse: (input: { toolName: string; toolArgs: unknown }) => folder!.onPreToolUse(input, learn ? [...toolNames, ...LEARN_TOOL_NAMES] : toolNames) },
    } : web ? { workingDirectory: directory } : {}),
  };

  let session: CopilotSession | undefined;
  try {
    say(`Starting ${run.model}${effort ? ` · ${effort}` : ''}`);
    try {
      session = await client.createSession(config);
    } catch (error) {
      if (effort !== 'max') throw error;
      session = await client.createSession({ ...config, reasoningEffort: 'xhigh' });
    }
    const active = session;
    let text = '';
    let lastEvent = Date.now();
    let lastSaid = 0;
    let thinking = false;
    const throttle = (note: string, force = false) => {
      if (!force && Date.now() - lastSaid < 2500) return;
      lastSaid = Date.now();
      say(note);
    };
    let thinkingSince = 0;
    let drafted = 0;
    const calls = new Map<string, string>();
    const searches: string[] = [];
    const learned: string[] = [];
    let searchUnavailable = false;
    const off = active.on((event) => {
      lastEvent = Date.now();
      const e = event as { type: string; agentId?: string; data?: Record<string, unknown> };
      if (e.agentId) return;
      if (e.type === 'session.info' && web && /Unknown tool name in the tool allowlist: "web_search"/.test(String(e.data?.message ?? ''))) searchUnavailable = true;
      if (e.type === 'assistant.reasoning_delta') {
        if (!thinking) { thinking = true; thinkingSince = Date.now(); throttle('Thinking', true); }
        else if (Date.now() - thinkingSince > 60_000) throttle(`Thinking (${Math.round((Date.now() - thinkingSince) / 60_000)} min)`);
      }
      if (e.type === 'assistant.message_delta') { thinking = false; text += String(e.data?.deltaContent ?? ''); }
      if (e.type === 'assistant.tool_call_delta') {
        thinking = false;
        drafted += String(e.data?.inputDelta ?? '').length;
        if (drafted > 4000) throttle(`Drafting (${Math.round(drafted / 1000)} KB)`);
      }
      if (e.type === 'tool.execution_start') {
        thinking = false;
        drafted = 0;
        const name = String(e.data?.toolName ?? 'tool');
        calls.set(String(e.data?.toolCallId ?? ''), name);
        if (name === WEB_SEARCH) searches.push(String((e.data?.arguments as { query?: unknown } | undefined)?.query ?? '').slice(0, 300));
        if (name === LEARN_TOOL_NAMES[0] || name === LEARN_TOOL_NAMES[1]) {
          const a = (e.data?.arguments ?? {}) as { query?: unknown; url?: unknown };
          learned.push(String(a.query ?? a.url ?? '').slice(0, 300));
        }
        throttle(describeTool(name, e.data?.arguments), true);
      }
      if (e.type === 'tool.execution_complete' && run.onToolResult) {
        const name = calls.get(String(e.data?.toolCallId ?? ''));
        const result = resultText(e.data?.result);
        if (name && result) run.onToolResult(name, result);
      }
    });

    const turn = (prompt: string, attach: boolean) => new Promise<void>((resolve, reject) => {
      const idleMs = run.idleMs ?? 15 * 60_000;
      lastEvent = Date.now();
      const unsubscribe = active.on((event) => {
        const e = event as { type: string; data?: { message?: string; errorType?: string } };
        if (e.type === 'session.idle') { cleanup(); resolve(); }
        if (e.type === 'session.error') { cleanup(); reject(new AgentError(e.data?.message || 'The model session failed.')); }
      });
      const timer = setInterval(() => {
        if (run.signal?.aborted) { cleanup(); void active.abort().catch(() => undefined); reject(new AgentError('Stopped.')); }
        else if (draining() && Date.now() - lastEvent > STOPPING_QUIET_MS) { cleanup(); reject(new AgentError(RESTARTED)); }
        else if (Date.now() - lastEvent > idleMs) { cleanup(); void active.abort().catch(() => undefined); reject(new AgentError('The model stopped responding.')); }
      }, 2000);
      const cleanup = () => { clearInterval(timer); unsubscribe(); };
      active.send({
        prompt,
        ...(attach && run.images?.length ? { attachments: run.images.map((i) => ({ type: 'blob' as const, data: i.data, mimeType: i.mimeType, displayName: i.name })) } : {}),
      }).catch((error) => { cleanup(); reject(new AgentError((error as Error).message)); });
    });

    let turns = 0;
    await turn(run.prompt, true);
    turns++;
    say(`Turn ${turns} done`);
    for (let i = 0; i < (run.maxTurns ?? 3); i++) {
      const next = await run.until?.(turns);
      if (!next) break;
      say('Continuing');
      await turn(next, false);
      turns++;
      say(`Turn ${turns} done`);
    }
    off();
    return { text, turns, folder, model: run.model, effort, searches, searchUnavailable, learned };
  } finally {
    if (session) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([session.disconnect().catch(() => undefined), new Promise((resolve) => { timer = setTimeout(resolve, DISCONNECT_MS); })]);
      clearTimeout(timer);
    }
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}
