'use client';

import { LOCALE_HEADER } from '@/lib/i18n/locales';
import { PACK_BYTES, PACK_CHUNK } from '@/lib/share/limits';

/** The interface language, sent with every request so errors come back in it. */
let locale = 'en-GB';
/** Sets the language sent with every request; the language provider sets it as it renders and when the person changes language. */
export const setApiLocale = (next: string) => { locale = next; };

/** A failed Studio request: the server's message, the HTTP status and any reason it gave ('github': connect GitHub Copilot first). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly reason?: string) { super(message); }
}

/**
 * Calls a Studio route from the browser and returns its JSON, sending the interface language and `json` as the body, never from the cache.
 * A failed response throws ApiError. A 401 also sends the page to sign in; a 403 with a reason other than not-an-admin, to /denied.
 */
export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const response = await fetch(path, {
    ...rest,
    headers: { ...(json !== undefined ? { 'content-type': 'application/json' } : {}), [LOCALE_HEADER]: locale, ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: 'no-store',
  });
  if (response.status === 401 && typeof window !== 'undefined') {
    window.location.href = `/.auth/login/aad?post_login_redirect_uri=${encodeURIComponent(window.location.pathname)}`;
  }
  const data = await response.json().catch(() => ({}));
  // Signed in, but not admitted (config/access.yaml): explain rather than show a failing page.
  const reason = (data as { reason?: string }).reason;
  if (response.status === 403 && reason && reason !== 'not-an-admin' && typeof window !== 'undefined' && window.location.pathname !== '/denied') {
    window.location.href = '/denied';
  }
  if (!response.ok) throw new ApiError((data as { error?: string }).error ?? `Request failed (${response.status}).`, response.status, reason);
  return data as T;
}

/** A run waiting for GitHub Copilot to be connected: it starts by itself when the person comes back to this page. */
export type PendingRun = { path: string; payload: Record<string, unknown>; at: number };
const PENDING = 'studio.pendingRun';
/** The browser event that opens the top bar's settings dialog on connecting GitHub Copilot, carrying any run to carry on with. */
export const CONNECT_EVENT = 'studio:connect-github';

/** Ask the person to connect GitHub Copilot (the top bar opens its dialog), optionally carrying on with a run after. */
export function askToConnect(payload?: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent(CONNECT_EVENT, { detail: payload ? { path: window.location.pathname, payload, at: Date.now() } satisfies PendingRun : undefined }));
}

/** Keeps the run to carry on with in this tab's session storage while the person goes to GitHub to connect, or clears it. */
export function savePendingRun(run: PendingRun | undefined) {
  if (run) sessionStorage.setItem(PENDING, JSON.stringify(run));
  else sessionStorage.removeItem(PENDING);
}

/** The run to carry on with on this page, once (only within 15 minutes of leaving for GitHub). */
export function takePendingRun(path: string): PendingRun | undefined {
  const raw = sessionStorage.getItem(PENDING);
  if (!raw) return undefined;
  sessionStorage.removeItem(PENDING);
  try {
    const run = JSON.parse(raw) as PendingRun;
    return run.path === path && Date.now() - run.at < 15 * 60_000 && run.payload && typeof run.payload === 'object' ? run : undefined;
  } catch { return undefined; }
}

/** Download a file the server sends as an attachment. With a file name the browser treats it as a download, never as a page to open. */
export function download(url: string, fileName?: string) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  if (fileName) a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Saves something made in the browser as a download with the given name, releasing its object URL a few seconds later. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** A file the Studio draws on request: fetched, so that a refusal shows as a message rather than a page, then saved with its own name. */
export async function fetchDownload(url: string): Promise<Headers> {
  const r = await fetch(url);
  if (!r.ok) {
    const data = await r.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error ?? `Request failed (${r.status}).`);
  }
  const disposition = r.headers.get('content-disposition') ?? '';
  const encoded = /filename\*=UTF-8''([^;]+)/.exec(disposition)?.[1];
  const name = (encoded ? decodeURIComponent(encoded) : /filename="([^"]+)"/.exec(disposition)?.[1]) || 'download';
  saveBlob(await r.blob(), name);
  return r.headers;
}

/** Record a browser-only action (exports) for the usage view. Never blocks or fails the action. */
export function trackUse(action: string, workshopId?: string) {
  void api('/api/track', { method: 'POST', json: { action, workshopId } }).catch(() => undefined);
}

/** A background run as the browser sees it through /api/jobs/<id>: queued, running, done or failed, with the error when it failed. */
export type JobState = { id: string; status: 'queued' | 'running' | 'done' | 'failed'; error?: string };

/** Wait for a run to finish (a deck story takes about a minute, an import usually seconds). */
export async function waitForJob(id: string, timeoutMs = 5 * 60_000): Promise<JobState> {
  let misses = 0;
  for (const end = Date.now() + timeoutMs; Date.now() < end;) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const { job } = await api<{ job: JobState }>(`/api/jobs/${id}`);
      misses = 0;
      if (job.status !== 'running' && job.status !== 'queued') return job;
    } catch (error) {
      // A blip (a deploy moving the traffic, the network) is retried; an unknown run is not.
      if ((error instanceof ApiError && error.status === 404) || ++misses >= 6) throw error;
    }
  }
  throw new Error('The run failed.');
}

/**
 * Import a workshop pack: sent in parts small enough for any request, then imported as a run.
 * Returns the new workshop's id. Errors are the server's English messages, shown in the person's language.
 */
export async function importPack(file: File): Promise<string> {
  if (file.size > PACK_BYTES) throw new Error('The pack is larger than the 200 MB import limit.');
  const upload = crypto.randomUUID().replace(/-/g, '');
  const parts = Math.max(1, Math.ceil(file.size / PACK_CHUNK));
  let last: { job?: JobState; workshopId?: string } = {};
  for (let part = 0; part < parts; part++) {
    last = await api(`/api/import?upload=${upload}&part=${part}&parts=${parts}`, {
      method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file.slice(part * PACK_CHUNK, (part + 1) * PACK_CHUNK),
    });
  }
  if (!last.job || !last.workshopId) throw new Error('The upload did not arrive in full. Try again.');
  const done = await waitForJob(last.job.id, 15 * 60_000);
  if (done.status !== 'done') throw new Error(done.error || 'The import failed.');
  return last.workshopId;
}
