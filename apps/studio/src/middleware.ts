import { NextResponse, type NextRequest } from 'next/server';

const MCP_PATH = /^\/mcp\/[A-Za-z0-9_-]{43,86}$/;
/**
 * Entry points that carry their own proof instead of a sign-in cookie: the Cowork connector's bearer token (checked in the route), the
 * metadata that points clients at it, a signed artifact link, and a signed link to a medium of the Cowork scenarios app or to a file of
 * the scenario library it shows (each checked in the route). None reaches data without that proof.
 */
const SELF_PROVEN = /^\/(api\/mcp|\.well-known\/oauth-protected-resource(\/.*)?|api\/artifacts\/art_[0-9a-f]{18}|api\/scenarios\/media\/(sound|stills|fonts|skills)\/[A-Za-z0-9][A-Za-z0-9._%-]{0,160}|api\/scenarios\/library\/[a-z0-9-]{1,100}\/[A-Za-z0-9._%-]{1,160})$/;
const PRINCIPAL_HEADER = 'x-ms-client-principal';

function deployed(): boolean {
  return ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST']
    .some((name) => Boolean(process.env[name]?.trim()));
}

/**
 * The coarse net: anonymous callers never reach a page or route. Admission policy
 * (tenant + verified domain) is decided in the Node runtime by requireUser().
 */
export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (pathname === '/api/health' || pathname === '/denied' || MCP_PATH.test(pathname) || SELF_PROVEN.test(pathname)) return NextResponse.next();
  // Launchpad is a standalone download. Unknown links must not take organisations to the Studio sign-in page.
  if (pathname === '/launchpad/plugin') return NextResponse.next();
  if (pathname === '/launchpad' || pathname.startsWith('/launchpad/')) return new NextResponse(null, { status: 404 });

  // Same-origin writes only (CSRF): browsers always send Origin on cross-site POSTs.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
    if (origin && host && new URL(origin).host !== host) {
      return NextResponse.json({ error: 'Cross-site request refused.' }, { status: 403 });
    }
  }

  if (!deployed()) {
    if (process.env.STUDIO_LOCAL === '1') return NextResponse.next();
    return NextResponse.json({ error: 'No sign-in front door is configured.' }, { status: 401 });
  }

  if ((request.headers.get(PRINCIPAL_HEADER)?.length ?? 0) > 0) return NextResponse.next();

  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign-in required.' }, { status: 401 });
  const login = new URL('/.auth/login/aad', request.url);
  login.searchParams.set('post_login_redirect_uri', pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

// The connector's own paths are left out of the matcher so that the body of a call (files in base64) is not buffered for the middleware.
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|api/mcp|\\.well-known/oauth-protected-resource).*)'],
};
