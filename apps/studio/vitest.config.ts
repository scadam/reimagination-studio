import { availableParallelism } from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    include: ['src/**/*.test.ts'], environment: 'node', testTimeout: 30_000, hookTimeout: 60_000,
    // Each test file loads much of the app (the Cowork connector's suites build whole workshops), so on a many-core machine the default
    // of one worker per core starves them of memory and makes timing-sensitive tests and worker start-up time out. At most eight, and
    // never more than the machine has, so a small CI runner keeps its usual one worker per core but one.
    maxWorkers: Math.max(1, Math.min(8, availableParallelism() - 1)),
  },
});
