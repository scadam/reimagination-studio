import { NextResponse } from 'next/server';
import { getWorkshop, NotFound } from '@/lib/data';
import { connectorEntry } from '@/lib/export/plugin';
import { api, BadRequest, type Params } from '@/lib/http';
import { appName, readConnectedApp, readDemoServer, recentCalls } from '@/lib/mcp/servers';
import { choiceOptions } from '@/lib/mcp/ask';
import { defaultBrand, normalizeView, renderView } from '@/lib/mcp/apps';
import type { DemoServer, DemoTool } from '@/lib/mcp/types';
import type { ServerTool } from '@/lib/model';

export const dynamic = 'force-dynamic';

/** A tool's form as Cowork would show it now: the message filled from the example and the options read from the data. */
function formPreview(t: DemoTool, demo: DemoServer) {
  if (!t.ask?.fields.length) return undefined;
  const example = t.example ?? {};
  return {
    message: t.ask.message.replace(/\{(\w+)\}/g, (_, k: string) => (example[k] !== undefined && typeof example[k] !== 'object' ? String(example[k]) : '…')),
    setup: t.readOnly,
    fields: t.ask.fields.map((f) => ({
      arg: f.arg, title: f.title, type: f.type, required: Boolean(f.required || f.choices),
      ...(f.choices ? { options: choiceOptions(f.choices, demo.data) } : f.options?.length ? { options: f.options.map((o) => ({ value: o, label: o })) } : {}),
    })),
  };
}

function csv(rows: Record<string, unknown>[]): string {
  const fields = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [fields.join(','), ...rows.map((r) => fields.map((f) => cell(r[f])).join(','))].join('\n');
}

/**
 * GET /api/workshops/<id>/servers/<sid>: one MCP server, for the Tools tab. A connected server: its tools, apps and connector entry, or
 * with ?app= one of its apps, read live and only from a server that needs no sign-in. A demo server: its tools, data, recent calls, brand
 * and views, or with ?view= one view as sandboxed HTML, or with ?collection=&format=csv a collection as CSV. Any signed-in, admitted
 * person (api()), in the workspace they work in.
 */
export const GET = api<Params<{ id: string; sid: string }>>(async (user, request, { params }) => {
  const { id, sid } = await params;
  const workshop = await getWorkshop(user, id);
  const ref = workshop.servers.find((s) => s.id === sid);
  if (!ref) throw new NotFound('Server not found.');
  if (ref.kind === 'connected') {
    // One of its apps, for the preview: read live from a server that needs no sign-in, as Cowork reads it.
    const app = new URL(request.url).searchParams.get('app');
    if (app) {
      if (ref.auth && ref.auth.type !== 'None') throw new BadRequest('Cowork signs in to this server, so its apps open in Cowork.');
      try { return { app: await readConnectedApp(ref, app) }; } catch (error) { throw new BadRequest((error as Error).message); }
    }
    // A live system: its tools as last listed, its apps, and the connector entry the Cowork plugin carries for it.
    const tools: ServerTool[] = ref.tools ?? ref.toolNames.map((name) => ({ name, description: '' }));
    const uris = [...new Set(tools.map((t) => t.app).filter((u): u is string => Boolean(u)))];
    return {
      server: { ...ref, token: undefined },
      connected: {
        name: ref.name, system: ref.system, url: ref.url, auth: ref.auth ?? { type: 'None' },
        tools: tools.map((t) => ({ name: t.name, description: t.description, readOnly: t.readOnly === true, inputSchema: t.inputSchema ?? {}, ...(t.app ? { app: t.app } : {}) })),
        apps: uris.map((uri) => ref.apps?.find((a) => a.uri === uri) ?? { uri, name: appName(uri) }),
        connector: connectorEntry(ref, workshop.locale),
      },
    };
  }
  if (ref.kind !== 'demo' || !ref.token) return { server: { ...ref, token: undefined } };
  const demo = await readDemoServer(ref.token);
  if (!demo) throw new NotFound('This demo server no longer exists.');
  const url = new URL(request.url);
  const viewId = url.searchParams.get('view');
  if (viewId) {
    const view = demo.views?.find((v) => v.id === viewId);
    if (!view) throw new NotFound('Unknown view.');
    // Opened directly, the view still runs in an opaque origin, never as the studio.
    return new NextResponse(renderView(demo, view), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': 'sandbox allow-scripts allow-forms' } });
  }
  const collection = url.searchParams.get('collection');
  if (collection && url.searchParams.get('format') === 'csv') {
    const rows = demo.data[collection];
    if (!rows) throw new NotFound('Unknown collection.');
    return new NextResponse(csv(rows), {
      headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${collection}.csv"` },
    });
  }
  return {
    server: { ...ref, token: undefined },
    demo: {
      name: demo.name, system: demo.system, description: demo.description, expiresAt: demo.expiresAt, calls: demo.calls,
      tools: demo.tools.map((t) => ({ name: t.name, title: t.title, description: t.description, readOnly: t.readOnly, inputSchema: t.inputSchema, example: t.example, ask: t.ask, form: formPreview(t, demo) })),
      collections: Object.entries(demo.data).map(([name, rows]) => ({ name, count: rows.length, fields: Object.keys(rows[0] ?? {}), rows: rows.slice(0, 50) })),
      recent: recentCalls(ref.token),
      brand: demo.brand ?? defaultBrand(demo),
      views: (demo.views ?? []).map((v) => {
        const n = normalizeView(v);
        return {
          id: n.id, purpose: n.purpose, title: n.title, subtitle: n.subtitle, moment: n.moment, skill: n.skill, tools: n.tools, blocks: n.blocks.map((b) => b.kind),
          look: v.app ? 'app' : 'blocks', ...(!v.app && v.fallback ? { note: v.fallback } : {}), ...(v.app?.review ? { verdict: v.app.review.verdict } : {}),
        };
      }),
    },
  };
});
