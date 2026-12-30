import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

let dir: string;
let lib: typeof import('./index');

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'studio-store-'));
  vi.stubEnv('STUDIO_DATA_DIR', dir);
  vi.stubEnv('STUDIO_STORAGE_ACCOUNT', '');
  lib = await import('./index');
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('the folder store (local mode)', () => {
  it('keeps every write when one record is written and read by several callers at the same moment', async () => {
    // Windows will not replace a file that is open for a moment, whether a reader or another writer has it.
    const key = 'u/p/busy.json';
    await lib.putJson(key, { w: -1, i: 0 });
    let writing = true;
    const readers = Array.from({ length: 3 }, async () => {
      while (writing) { await lib.getJson(key); await pause(1); }
    });
    try {
      await Promise.all(Array.from({ length: 3 }, async (_, w) => {
        for (let i = 1; i <= 15; i++) await lib.putJson(key, { w, i });
      }));
    } finally {
      writing = false;
      await Promise.all(readers);
    }
    // Each writer's last write is its fifteenth, so whichever landed last says so.
    expect(await lib.getJson(key)).toMatchObject({ i: 15 });
    expect((await readdir(path.join(dir, 'u', 'p'))).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  });

  it('lets only one of several writers that read the same version replace it', async () => {
    const key = 'u/p/cas.json';
    await lib.putJson(key, { n: 0 });
    const seen = await lib.store().read(key);
    const wrote = await Promise.all(Array.from({ length: 6 }, (_, i) => lib.store().putIf(key, Buffer.from(JSON.stringify({ n: i + 1 })), seen!.tag)));
    expect(wrote.filter(Boolean)).toHaveLength(1);
    expect(await lib.getJson<{ n: number }>(key)).toEqual({ n: wrote.indexOf(true) + 1 });
    expect(await lib.store().putIf('u/p/new.json', Buffer.from('{}'), null)).toBe(true);
    expect(await lib.store().putIf('u/p/new.json', Buffer.from('{}'), null)).toBe(false);
  });

  it('deletes a record while it is being read', async () => {
    const key = 'u/p/gone.json';
    await lib.putJson(key, { x: 1 });
    let reading = true;
    const reader = (async () => { while (reading) { await lib.getJson(key); await pause(1); } })();
    try {
      await lib.store().delete(key);
    } finally {
      reading = false;
      await reader;
    }
    expect(await lib.getJson(key)).toBeNull();
  });
});
