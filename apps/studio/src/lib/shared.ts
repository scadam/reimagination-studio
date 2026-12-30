/**
 * Process-wide singletons. Next.js can load a module once per route bundle, so state that must be shared
 * across routes (running jobs, SDK clients, write queues) lives on globalThis.
 */
export function shared<T>(key: string, init: () => T): T {
  const g = globalThis as unknown as Record<string, unknown>;
  const k = `__studio_${key}`;
  if (!(k in g)) g[k] = init();
  return g[k] as T;
}
