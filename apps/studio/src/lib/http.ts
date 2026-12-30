import { NextResponse } from 'next/server';
import { touch } from './analytics';
import { NotFound } from './data';
import { GithubRequired } from './github';
import { requestLocale, tFor } from './i18n/catalogs';
import { actingAs } from './identity/directory';
import { localizeError } from './i18n/messages';
import { AccessError, requireUser, type User } from './identity/session';
import { counted } from './inflight';
import { Busy } from './jobs';

/** A request a route refuses as malformed: api() answers it with 400 and its message. */
export class BadRequest extends Error {}

/**
 * Every API route: resolve the admitted user, run, map failures to plain messages in the person's language. A service owner who chose a
 * colleague's workspace on the home screen works in it: the route gets the colleague's workspace with the owner as its actor.
 */
export function api<C = unknown>(work: (user: User, request: Request, context: C) => Promise<unknown>) {
  return (request: Request, context: C) => counted(async () => {
    try {
      const user = await actingAs(await requireUser(), request.headers.get('cookie'));
      touch(user);
      const result = await work(user, request, context);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (error) {
      const say = (message: string) => localizeError(message, tFor(requestLocale(request)));
      if (error instanceof AccessError) return NextResponse.json({ error: say(error.message), reason: error.reason }, { status: error.status });
      if (error instanceof NotFound) return NextResponse.json({ error: say(error.message) }, { status: 404 });
      // Not failures: the page asks the person to connect GitHub Copilot, or to wait for a run to finish.
      if (error instanceof GithubRequired) return NextResponse.json({ error: say(error.message), reason: 'github' }, { status: 428 });
      if (error instanceof Busy) return NextResponse.json({ error: say(error.message), reason: 'busy' }, { status: 429 });
      const message = (error as Error).message || 'Something went wrong.';
      const status = error instanceof BadRequest || /required|not allowed|limit|invalid|unsupported|connect github/i.test(message) ? 400 : 500;
      if (status === 500) console.error('[api]', request.method, new URL(request.url).pathname, message);
      return NextResponse.json({ error: say(message) }, { status });
    }
  });
}

/** The request's JSON body, typed as the route asks but not checked; a body that does not parse is a BadRequest. */
export async function body<T = Record<string, unknown>>(request: Request): Promise<T> {
  try { return (await request.json()) as T; } catch { throw new BadRequest('Invalid request body.'); }
}

/** The context Next.js gives a dynamic route's handler: its path segments, as a promise. */
export type Params<T extends Record<string, string>> = { params: Promise<T> };

/** A Content-Disposition value that keeps a file name in any script (RFC 6266), with an ASCII fallback. */
export function attachment(fileName: string, disposition: 'attachment' | 'inline' = 'attachment'): string {
  const ascii = fileName.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '').trim() || 'download';
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
