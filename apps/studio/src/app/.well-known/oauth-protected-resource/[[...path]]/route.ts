import { mcpConfig, resourceUrls, testKeySet } from '@/lib/studio-mcp/config';

export const dynamic = 'force-dynamic';

/**
 * OAuth protected resource metadata (RFC 9728) for the Studio's MCP endpoint: which authorisation server issues its tokens and which
 * scope to ask for. The endpoint's 401 answers point clients here. The optional path serves both the root and the endpoint's own form.
 */
export function GET(request: Request) {
  const config = mcpConfig();
  const clientId = config.client_id || testKeySet()?.clientId;
  if (!config.enabled || !clientId) return Response.json({ error: 'not_configured' }, { status: 404 });
  return Response.json({
    resource: resourceUrls(request.url).resource,
    authorization_servers: [config.authorization_server],
    scopes_supported: [`api://${clientId}/${config.scope}`],
    bearer_methods_supported: ['header'],
    resource_name: 'Reimagination Studio',
  }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
