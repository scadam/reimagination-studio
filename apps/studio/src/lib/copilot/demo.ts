import { tmpdir } from 'node:os';
import type { Tool } from '@github/copilot-sdk';
import { conventions } from './client';
import { MemoryFolder } from './memfs';
import type { AgentResult, AgentRun, Progress } from './run';

/** What a scripted run gets in demo mode (STUDIO_DEMO=1): the run's own tools, to call as a model would. */
export type DemoRun = {
  say: Progress;
  tools: ReadonlyMap<string, Tool>;
  /** The in-memory package folder of a run that writes files; what it holds is in `folder.files`. */
  folder?: MemoryFolder;
  /** Runs the named tool's handler exactly as the model would (arguments validated, results saved) and returns its reply. */
  call(name: string, args: unknown): Promise<string>;
};

/**
 * Runs a run's script in place of a model: nothing leaves the process, no runtime starts. The service code behind the tools
 * (validation, merging, saving, checks) is the real thing; only the arguments are canned. Where the model would be asked to
 * carry on, the run has to be finished already, so a script that drifts from its tools fails loudly rather than half-saves.
 */
export async function runDemo(run: AgentRun, script: (run: DemoRun) => Promise<void>): Promise<AgentResult> {
  const say: Progress = (note) => run.onProgress?.(note);
  const tools = new Map((run.tools ?? []).map((t) => [t.name, t] as const));
  let folder: MemoryFolder | undefined;
  if (run.folder) {
    // The same folder the model would work in, but only in memory: no directory is made.
    folder = new MemoryFolder(tmpdir(), run.folder.name, conventions, run.folder.files ?? []);
    folder.addFolders(run.folder.folders ?? []);
    for (const [p, body] of run.folder.guide ?? []) folder.guide.set(p, body);
    run.prepare?.(folder);
  }
  let calls = 0;
  const call = async (name: string, args: unknown): Promise<string> => {
    const tool = tools.get(name);
    if (!tool?.handler) throw new Error(`The run offers no tool called ${name}.`);
    say(name.replace(/_/g, ' '));
    const reply = await tool.handler(args, { sessionId: 'demo', toolCallId: `demo-${++calls}`, toolName: name, arguments: args });
    const text = typeof reply === 'string' ? reply : JSON.stringify(reply);
    run.onToolResult?.(name, text);
    return text;
  };
  say(`Starting ${run.model}`);
  await script({ say, tools, folder, call });
  const next = await run.until?.(0);
  if (next) throw new Error(`The scripted run did not finish. ${next}`);
  say('Turn 1 done');
  return { text: 'Demo run.', turns: 1, folder, model: run.model, searches: [], searchUnavailable: false, learned: [] };
}
