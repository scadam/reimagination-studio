import { NextResponse } from 'next/server';
import { publicOrigin } from '@/lib/env';
import { abandonAuthorisation, completeAuthorisation, safeReturn } from '@/lib/github';
import { AccessError, requireUser } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

/** Back to the page the connection started from (the home page or a workshop, as stored with it), with the outcome. */
function back(request: Request, path: string, params: Record<string, string>): NextResponse {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? 'localhost:3000';
  const base = process.env.STUDIO_PUBLIC_URL ? publicOrigin() : `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`;
  const url = new URL(safeReturn(path), base);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return NextResponse.redirect(url);
}

/** GitHub returns here after consent. The signed-in session (not the query string) decides whose token it is. */
export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    if (url.searchParams.get('error')) {
      return back(request, await abandonAuthorisation(user).catch(() => '/'), { github: 'failed', why: url.searchParams.get('error_description') ?? 'Declined on GitHub.' });
    }
    const path = await completeAuthorisation(user, url.searchParams.get('code') ?? '', url.searchParams.get('state') ?? '');
    return back(request, path, { github: 'connected' });
  } catch (error) {
    if (error instanceof AccessError) return NextResponse.json({ error: error.message }, { status: error.status });
    return back(request, (error as { returnTo?: string }).returnTo ?? '/', { github: 'failed', why: (error as Error).message.slice(0, 200) });
  }
}
