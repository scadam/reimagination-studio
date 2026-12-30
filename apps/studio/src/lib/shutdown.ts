import { flushUsage } from './analytics';
import { drain } from './jobs';
import { flushCalls } from './mcp/hosting';
import { shared } from './shared';

/**
 * Container Apps stops a replica with SIGTERM and kills it once the termination grace period (600 s, the most it
 * allows; infra/main.bicep) runs out. A deploy does this to the old replica as soon as the new one takes the traffic,
 * so the replica stops taking runs, lets the ones in progress finish where they can within the grace period, and exits. The Dockerfile
 * sets NEXT_MANUAL_SIG_HANDLE, which stops Next.js exiting at the signal itself.
 *
 * On the Consumption plan the signal reaches every process in the container, not only this one
 * (microsoft/azure-container-apps#1635): the Copilot runtime ends its sessions, and ffmpeg and the browser stop. So only
 * requests and work in this process can finish here; model turns end once quiet (lib/copilot/run.ts), and
 * scripts/deploy.ps1 waits for runs in progress before it deploys.
 */
const DRAIN_MS = Number(process.env.STUDIO_DRAIN_MS ?? 570_000);

/**
 * Hooks SIGTERM and SIGINT, once a process (at start-up): the Studio stops taking runs, gives those in progress up to DRAIN_MS to finish,
 * writes out the usage events and demo servers' call counts it holds, and exits. A second signal exits at once.
 */
export function finishRunsOnShutdown(): void {
  const state = shared('shutdown', () => ({ hooked: false, stopping: false }));
  if (state.hooked) return;
  state.hooked = true;
  const stop = async (signal: string) => {
    // A second signal (Ctrl+C twice locally) means stop now.
    if (state.stopping) process.exit(1);
    state.stopping = true;
    console.log(`[shutdown] ${signal}: finishing runs in progress`);
    const stopped = await drain(DRAIN_MS).catch(() => 0);
    await flushUsage().catch(() => undefined);
    await flushCalls().catch(() => undefined);
    console.log(`[shutdown] done${stopped ? ` (${stopped} still running at the limit, recorded as stopped)` : ''}`);
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));
}
