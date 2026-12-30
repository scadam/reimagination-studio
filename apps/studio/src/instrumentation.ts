/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // The test signing keys never run beside real data: a start with them in production is refused here, before any request.
    const { assertTestKeysAllowed, mcpReady } = await import('./lib/studio-mcp/config');
    assertTestKeysAllowed();
    const { finishRunsOnShutdown } = await import('./lib/shutdown');
    finishRunsOnShutdown();
    // With the Cowork connector switched on, the scenario library is prepared now, so that the first call to find_scenarios finds it ready.
    if (mcpReady().ready) (await import('./lib/studio-mcp/library')).warmLibrary();
  }
}
