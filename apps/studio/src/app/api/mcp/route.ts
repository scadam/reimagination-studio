import { counted } from '@/lib/inflight';
import { mcpReady } from '@/lib/studio-mcp/config';
import { handleMcpHttp } from '@/lib/studio-mcp/protocol';
import { mcpDeps } from '@/lib/studio-mcp/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const only = () => new Response(null, { status: 405, headers: { Allow: 'POST' } });

/**
 * The Studio's own MCP endpoint (Streamable HTTP), for Copilot Cowork and other MCP clients. The caller is a person signed in with
 * Microsoft Entra, proved by a bearer access token for the Studio app, not by a session cookie: the middleware lets this path through
 * and lib/studio-mcp/auth.ts decides.
 */
export function POST(request: Request) {
  return counted(async () => {
    const ready = mcpReady();
    if (!ready.ready) return Response.json({ error: 'not_configured', error_description: ready.reason }, { status: 503 });
    return handleMcpHttp(request, mcpDeps(request.url));
  });
}

/** GET /api/mcp: 405 (Allow: POST), as the endpoint is stateless and opens no event stream. Anyone may call it; it reads nothing. */
export const GET = only;
/** DELETE /api/mcp: 405 (Allow: POST), as there is no session to end. Anyone may call it; it reads nothing. */
export const DELETE = only;
