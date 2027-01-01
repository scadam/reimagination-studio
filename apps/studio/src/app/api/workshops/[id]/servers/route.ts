import { getWorkshop, updateWorkshop } from '@/lib/data';
import { checkFilmBrand } from '@/lib/film/render';
import { api, BadRequest, body, type Params } from '@/lib/http';
import { defaultBrand, LOGO_PATTERN } from '@/lib/mcp/apps';
import { ConfigError } from '@/lib/mcp/config';
import { connectServers, refreshServer, setServerAuth } from '@/lib/mcp/connect';
import { callConnectedTool, DEMO_DAYS, readDemoServer, revokeDemoServer, tryTool, updateDemoServer } from '@/lib/mcp/servers';

export const dynamic = 'force-dynamic';

type Action =
  // url: an https address; config: the same, or a JSON configuration (mcpServers, servers, server.json, agentConnectors).
  | { action: 'connect'; url?: string; config?: string; auth?: unknown; headers?: unknown }
  | { action: 'auth'; serverId: string; auth: unknown }
  | { action: 'refresh'; serverId: string; headers?: unknown }
  | { action: 'remove' | 'reset' | 'extend'; serverId: string }
  | { action: 'logo'; serverId: string; logo: string }
  | { action: 'try'; serverId: string; tool: string; args: Record<string, unknown> };

/** A mistake in what the person gave (the address, the JSON, the sign-in) is theirs to fix: a 400 with its message. */
async function asked<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); } catch (error) { throw error instanceof ConfigError ? new BadRequest(error.message) : error; }
}

/**
 * POST /api/workshops/<id>/servers: one action on the workshop's MCP servers (see Action): connect one (https only, private addresses
 * refused, a header for listing its tools used once and never kept), set how Cowork signs in, refresh or remove it; for a demo server,
 * reset its data, extend it, set its logo (a PNG, JPEG, WebP or SVG data URL of at most 300,000 characters) or try a tool. A connected
 * server's tool is tried here only when it needs no sign-in. Any signed-in, admitted person (api()), in the workspace they work in.
 */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const workshop = await getWorkshop(user, id);
  const a = await body<Action>(request);
  if (a.action === 'connect') {
    const servers = await asked(() => connectServers(user, id, { config: String(a.config ?? a.url ?? ''), auth: a.auth, headers: a.headers }));
    return { server: servers[0], servers };
  }
  if (a.action === 'auth') return { auth: await asked(() => setServerAuth(user, id, String(a.serverId ?? ''), a.auth)) };
  if (a.action === 'refresh') return { server: await asked(() => refreshServer(user, id, String(a.serverId ?? ''), a.headers)) };
  const server = workshop.servers.find((s) => s.id === a.serverId);
  if (!server) throw new BadRequest('Server not found.');
  if (a.action === 'remove') {
    if (server.kind === 'demo' && server.token) await revokeDemoServer(server.token);
    await updateWorkshop(user, id, (w) => { w.servers = w.servers.filter((s) => s.id !== server.id); });
    return { ok: true };
  }
  if (server.kind === 'connected' && a.action === 'try') {
    // A live system is read from here only when it needs no sign-in; anything that changes it runs in Cowork, where a person confirms it.
    if (server.auth && server.auth.type !== 'None') throw new BadRequest('Cowork signs in to this server: try its tools in Cowork.');
    try { return await callConnectedTool(server, String(a.tool), a.args && typeof a.args === 'object' ? a.args : {}); } catch (error) { throw new BadRequest((error as Error).message); }
  }
  if (server.kind !== 'demo' || !server.token) throw new BadRequest('Only demo servers support this.');
  if (a.action === 'reset') {
    await updateDemoServer(server.token, (s) => { s.data = JSON.parse(JSON.stringify(s.seed)); });
    return { ok: true };
  }
  if (a.action === 'extend') {
    const expiresAt = new Date(Date.now() + DEMO_DAYS * 86_400_000).toISOString();
    await updateDemoServer(server.token, (s) => { s.expiresAt = expiresAt; s.revoked = false; });
    await updateWorkshop(user, id, (w) => { const s = w.servers.find((x) => x.id === server.id); if (s) s.expiresAt = expiresAt; });
    return { expiresAt };
  }
  if (a.action === 'logo') {
    // The organisation's real logo for the MCP App views; an empty value removes it.
    const logo = String(a.logo ?? '');
    if (logo && (!LOGO_PATTERN.test(logo) || logo.length > 300_000)) throw new BadRequest('Use a PNG, JPEG, WebP or SVG logo under 200 KB.');
    await updateDemoServer(server.token, (s) => { s.brand = { ...defaultBrand(s), ...(s.brand ?? {}), logo: logo || undefined }; if (!logo) delete s.brand.logo; });
    // The logo is the organisation's: the film shows it, so a film drawn without it is drawn again.
    await checkFilmBrand(user, id).catch(() => undefined);
    return { ok: true };
  }
  if (a.action === 'try') {
    const demo = await readDemoServer(server.token);
    if (!demo) throw new BadRequest('This demo server no longer exists.');
    return tryTool(server.token, String(a.tool), a.args && typeof a.args === 'object' ? a.args : {});
  }
  throw new BadRequest('Unknown action.');
});
