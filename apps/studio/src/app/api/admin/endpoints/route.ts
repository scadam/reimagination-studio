import { callEndpoint, endpointInfo, reachEndpoint } from '@/lib/admin/endpoints';
import { isAdmin } from '@/lib/analytics';
import { api, BadRequest, body } from '@/lib/http';
import { AccessError } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

/** For service owners: the Studio connector, with the tools and examples for the MCP tester. */
export const GET = api(async (user, request) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  return endpointInfo(user, request.url);
});

/**
 * For service owners: test the Studio connector with a JSON-RPC message, batch or raw text, or check its public address.
 */
export const POST = api(async (user, request) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  const input = await body<{ endpoint?: unknown; action?: unknown; message?: unknown; raw?: unknown }>(request);
  if (input.endpoint !== 'studio') throw new BadRequest('Unknown endpoint.');
  if (input.action === 'reach') return reachEndpoint(request.url);
  return callEndpoint(user, input, request.url);
});
