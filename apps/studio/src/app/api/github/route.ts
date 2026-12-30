import { publicOrigin } from '@/lib/env';
import { disconnect, startAuthorisation } from '@/lib/github';
import { api } from '@/lib/http';

export const dynamic = 'force-dynamic';

function origin(request: Request): string {
  if (process.env.STUDIO_PUBLIC_URL) return publicOrigin();
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? 'localhost:3000';
  return `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`;
}

/** Start connecting GitHub Copilot; `returnTo` (the home page or a workshop) is where the browser comes back to. */
export const POST = api(async (user, request) => {
  const body = (await request.json().catch(() => ({}))) as { returnTo?: unknown };
  return { url: await startAuthorisation(user, origin(request), body?.returnTo) };
});

/**
 * DELETE /api/github: disconnects GitHub Copilot by overwriting the sealed token, so model runs ask to connect again. Any signed-in,
 * admitted person (api()); the connection is always their own, also when a service owner works in a colleague's workspace.
 */
export const DELETE = api(async (user) => { await disconnect(user); return { ok: true }; });
