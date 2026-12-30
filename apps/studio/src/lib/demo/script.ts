import type { DemoRun } from '../copilot/demo';

/** Calls a save tool and insists that it saved: any other reply means the script has drifted from the tool, which is a bug to catch. */
export async function saved(run: DemoRun, name: string, args: unknown): Promise<string> {
  const reply = await run.call(name, args);
  if (!/^Saved/.test(reply)) throw new Error(`The scripted run could not save with ${name}: ${reply.slice(0, 600)}`);
  return reply;
}
