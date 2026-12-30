import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import { repoPath } from '../env';
import { shared } from '../shared';

/**
 * One tiny key/value blob store. Keys are slash-separated; every user's records live
 * under `u/<partition>/`, so isolation is structural: a handler only ever builds keys
 * from the signed-in user's own partition.
 */
export interface Store {
  getBytes(key: string): Promise<Buffer | null>;
  putBytes(key: string, bytes: Buffer, contentType?: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Every key under a prefix (recursive). */
  list(prefix: string): Promise<string[]>;
  /** The names of the folders directly under a prefix, without listing everything beneath them. */
  children(prefix: string): Promise<string[]>;
  /** The value with a tag that changes whenever the value does (for putIf). */
  read(key: string): Promise<{ bytes: Buffer; tag: string } | null>;
  /** Write only if the value is still at `tag` (null: only if there is none yet). False if it changed meanwhile. */
  putIf(key: string, bytes: Buffer, tag: string | null, contentType?: string): Promise<boolean>;
}

const SAFE_KEY = /^[A-Za-z0-9._\-/ ()+,=@~]+$/;
/**
 * The key, when it is safe as a blob name and as a path on disk: at most 900 characters from a small safe set, with no empty, "." or
 * ".." segment; otherwise it throws. Every read, write and delete of a key passes through it (listing by prefix does not).
 */
export function assertKey(key: string): string {
  if (!key || key.length > 900 || !SAFE_KEY.test(key) || key.split('/').some((p) => p === '' || p === '.' || p === '..')) {
    throw new Error(`Unsafe storage key: ${JSON.stringify(key).slice(0, 80)}`);
  }
  return key;
}

function blobStore(account: string, containerName: string, prefix = ''): Store {
  const service = new BlobServiceClient(`https://${account}.blob.core.windows.net`, new DefaultAzureCredential());
  const container: ContainerClient = service.getContainerClient(containerName);
  let ready: Promise<unknown> | undefined;
  const ensure = () => (ready ??= container.createIfNotExists().catch((error) => { ready = undefined; throw error; }));
  const name = (key: string) => `${prefix}${assertKey(key)}`;
  /**
   * The whole value and its tag from one request, so a value replaced at the same moment is read whole, old or new. Reading the size
   * first and the bytes after (downloadToBuffer) can return the start of a longer new value cut to the old one's length.
   */
  const whole = async (key: string): Promise<{ bytes: Buffer; tag: string } | null> => {
    await ensure();
    try {
      const response = await container.getBlobClient(name(key)).download();
      const chunks: Buffer[] = [];
      for await (const chunk of response.readableStreamBody!) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
      return { bytes: Buffer.concat(chunks), tag: response.etag! };
    } catch (error) { if ((error as { statusCode?: number }).statusCode === 404) return null; throw error; }
  };
  return {
    async getBytes(key) {
      return (await whole(key))?.bytes ?? null;
    },
    async putBytes(key, bytes, contentType = 'application/octet-stream') {
      await ensure();
      await container.getBlockBlobClient(name(key)).uploadData(bytes, { blobHTTPHeaders: { blobContentType: contentType } });
    },
    async delete(key) {
      await ensure();
      await container.getBlobClient(name(key)).deleteIfExists();
    },
    async children(keyPrefix) {
      await ensure();
      const base = `${prefix}${keyPrefix}`;
      const names: string[] = [];
      for await (const item of container.listBlobsByHierarchy('/', { prefix: base })) {
        if (item.kind === 'prefix') names.push(item.name.slice(base.length).replace(/\/$/, ''));
      }
      return names;
    },
    async list(keyPrefix) {
      await ensure();
      const keys: string[] = [];
      for await (const blob of container.listBlobsFlat({ prefix: `${prefix}${keyPrefix}` })) keys.push(blob.name.slice(prefix.length));
      return keys;
    },
    read: whole,
    async putIf(key, bytes, tag, contentType = 'application/octet-stream') {
      await ensure();
      try {
        await container.getBlockBlobClient(name(key)).uploadData(bytes, {
          blobHTTPHeaders: { blobContentType: contentType },
          conditions: tag === null ? { ifNoneMatch: '*' } : { ifMatch: tag },
        });
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 412 || status === 409) return false;
        throw error;
      }
    },
  };
}

/** Windows will not replace or delete a file that something else has open for a moment (a reader, another writer, a scanner). */
const BUSY = new Set(['EPERM', 'EBUSY', 'EACCES']);
const MOVE_ATTEMPTS = 12;

async function replaceFile(temp: string, target: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(temp, target);
      return;
    } catch (error) {
      if (attempt >= MOVE_ATTEMPTS || !BUSY.has((error as NodeJS.ErrnoException).code ?? '')) {
        await rm(temp, { force: true }).catch(() => undefined);
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, Math.min(100, 5 * 2 ** attempt) + Math.random() * 10));
    }
  }
}

const turns = shared('file-store-turns', () => new Map<string, Promise<void>>());
/** One caller at a time per file in this process, so no reader of a file has it open while a writer replaces it; the retry above covers other processes. */
function turn<T>(target: string, work: () => Promise<T>): Promise<T> {
  const next = (turns.get(target) ?? Promise.resolve()).then(work);
  const settled = next.then(() => undefined, () => undefined);
  turns.set(target, settled);
  void settled.then(() => { if (turns.get(target) === settled) turns.delete(target); });
  return next;
}

function fileStore(dir: string): Store {
  // Keys are hashed into file names on disk only for the reserved Windows characters; keep it readable otherwise.
  const file = (key: string) => path.join(dir, ...assertKey(key).split('/'));
  // The unqueued reads and writes below run only inside a caller's turn.
  const readFileOrNull = async (target: string) => {
    try { return await readFile(target); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  };
  const writeFileAtomically = async (target: string, bytes: Buffer) => {
    await mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.${createHash('sha1').update(String(Math.random())).digest('hex').slice(0, 8)}.tmp`;
    await writeFile(temp, bytes);
    await replaceFile(temp, target);
  };
  const getBytes = async (key: string) => { const target = file(key); return turn(target, () => readFileOrNull(target)); };
  const putBytes = async (key: string, bytes: Buffer) => { const target = file(key); await turn(target, () => writeFileAtomically(target, bytes)); };
  const tagOf = (bytes: Buffer) => createHash('sha1').update(bytes).digest('hex');
  return {
    getBytes,
    putBytes,
    async read(key) {
      const bytes = await getBytes(key);
      return bytes ? { bytes, tag: tagOf(bytes) } : null;
    },
    // One process on one disk (local mode): the check and the write share a turn.
    async putIf(key, bytes, tag) {
      const target = file(key);
      return turn(target, async () => {
        const current = await readFileOrNull(target);
        if ((current ? tagOf(current) : null) !== tag) return false;
        await writeFileAtomically(target, bytes);
        return true;
      });
    },
    async delete(key) { const target = file(key); await turn(target, () => rm(target, { force: true, maxRetries: MOVE_ATTEMPTS, retryDelay: 10 })); },
    async children(prefix) {
      const base = path.join(dir, ...prefix.split('/').filter(Boolean));
      try { return (await readdir(base, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name); }
      catch { return []; }
    },
    async list(prefix) {
      const base = path.join(dir, ...prefix.split('/').filter(Boolean));
      const out: string[] = [];
      const walk = async (at: string, rel: string) => {
        let entries;
        try { entries = await readdir(at, { withFileTypes: true }); } catch { return; }
        for (const entry of entries) {
          if (entry.name.endsWith('.tmp')) continue;
          const next = rel ? `${rel}/${entry.name}` : entry.name;
          if (entry.isDirectory()) await walk(path.join(at, entry.name), next);
          else out.push(next);
        }
      };
      const root = prefix.split('/').filter(Boolean).join('/');
      await walk(base, root);
      return out.filter((key) => key.startsWith(prefix));
    },
  };
}

let current: Store | undefined;
/** Blob storage when deployed (container `studio`, every key under the `v2/` prefix); a folder on disk locally. */
export function store(): Store {
  if (current) return current;
  const account = process.env.STUDIO_STORAGE_ACCOUNT?.trim();
  current = account
    ? blobStore(account, process.env.STUDIO_CONTAINER?.trim() || 'studio', process.env.STUDIO_KEY_PREFIX ?? 'v2/')
    : fileStore(process.env.STUDIO_DATA_DIR?.trim() || repoPath('apps', 'studio', '.data'));
  return current;
}

/** A JSON record by its key, or null when there is none. */
export async function getJson<T>(key: string): Promise<T | null> {
  const bytes = await store().getBytes(key);
  return bytes ? (JSON.parse(bytes.toString('utf8')) as T) : null;
}

/** Writes a JSON record under its key, replacing what was there; rewriteJson is for a record others may change at the same time. */
export async function putJson(key: string, value: unknown): Promise<void> {
  await store().putBytes(key, Buffer.from(JSON.stringify(value), 'utf8'), 'application/json');
}

/** The error when a record kept changing under rewriteJson for six tries in a row. */
export const SAVE_CONFLICT = 'Someone else saved this at the same moment. Try again.';

/**
 * Read, change and write one JSON record without losing anyone else's change. The write lands only if the record is
 * unchanged since it was read; otherwise the change is applied again to the newer record. Within one process
 * writes to a key already queue up (lib/data.ts serialise), so this is for other processes: during a deploy the old
 * replica finishes its runs while the new one serves the same people. `missing` gives the value to start from when
 * there is none, or throws.
 */
export async function rewriteJson<V, T>(key: string, missing: () => V, change: (value: V) => T | Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const current = await store().read(key);
    const value = current ? (JSON.parse(current.bytes.toString('utf8')) as V) : missing();
    const result = await change(value);
    if (await store().putIf(key, Buffer.from(JSON.stringify(value), 'utf8'), current?.tag ?? null, 'application/json')) return result;
    if (attempt >= 6) throw new Error(SAVE_CONFLICT);
    await new Promise((resolve) => setTimeout(resolve, 25 + Math.random() * 100 * attempt));
  }
}

/** Deletes every record under a prefix and returns how many there were. */
export async function deletePrefix(prefix: string): Promise<number> {
  const keys = await store().list(prefix);
  await Promise.all(keys.map((key) => store().delete(key)));
  return keys.length;
}
