import { NextResponse } from 'next/server';
import { publicOrigin } from '@/lib/env';
import { safeReturn, startAuthorisation } from '@/lib/github';
import { isLocale } from '@/lib/i18n/locales';
import { AccessError, requireUser } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

function origin(request: Request): string {
  if (process.env.STUDIO_PUBLIC_URL) return publicOrigin();
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? 'localhost:3000';
  return `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`;
}

/**
 * A link that starts connecting GitHub Copilot, for the Cowork connector to hand to a person whose model tools need it. The page is
 * behind the sign-in like every page; GitHub shows its account picker. The person comes back to the home page or, when the link came from
 * Cowork (`from=cowork`, as the setup card's does), to a page in their language (`lang`) that sends them back to Cowork.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const lang = query.get('lang');
  const back = query.get('from') === 'cowork' ? safeReturn(isLocale(lang) ? `/connected?lang=${lang}` : '/connected') : '/';
  try {
    return NextResponse.redirect(await startAuthorisation(await requireUser(), origin(request), back));
  } catch (error) {
    if (error instanceof AccessError) return NextResponse.json({ error: error.message, reason: error.reason }, { status: error.status });
    const url = new URL(back, origin(request));
    url.searchParams.set('github', 'failed');
    url.searchParams.set('why', (error as Error).message.slice(0, 200));
    return NextResponse.redirect(url);
  }
}
