import { defaultBrand, normalizeView } from '../mcp/apps';
import { readDemoServer } from '../mcp/servers';
import type { DemoServer } from '../mcp/types';
import type { Workshop } from '../model';
import type { ServerDetail } from './slides';

// What the deck shows of the workshop's demo servers, read on the server. The browser gets the same from the server's API route.

/** One demo server as the deck shows it: its brand, and the purpose, words and blocks of each MCP App view. */
export function demoDetail(demo: Pick<DemoServer, 'name' | 'system' | 'brand' | 'views'>): ServerDetail {
  return {
    brand: demo.brand ?? defaultBrand(demo),
    views: (demo.views ?? []).map((v) => {
      const n = normalizeView(v);
      return { id: n.id, purpose: n.purpose, title: n.title, subtitle: n.subtitle, moment: n.moment, skill: n.skill, tools: n.tools, blocks: n.blocks.map((b) => b.kind) };
    }),
  };
}

/** The detail of every demo server of the workshop, by the server's id in the workshop, in the order the workshop lists them. */
export async function serverDetails(workshop: Workshop): Promise<Map<string, ServerDetail>> {
  const demos = workshop.servers.filter((s) => s.kind === 'demo' && s.token);
  const read = await Promise.all(demos.map((s) => readDemoServer(s.token!).catch(() => null)));
  const details = new Map<string, ServerDetail>();
  demos.forEach((s, i) => { const demo = read[i]; if (demo) details.set(s.id, demoDetail(demo)); });
  return details;
}
