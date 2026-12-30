import { isAdmin } from '@/lib/analytics';
import { api } from '@/lib/http';
import { AccessError } from '@/lib/identity/session';
import { readInsights } from '@/lib/insights/load';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** What the service owners see (platform_admins in config/access.yaml): usage, and the real work behind it. */
export const GET = api(async (user, request) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  const params = new URL(request.url).searchParams;
  const days = Math.min(90, Math.max(1, Number(params.get('days')) || 30));
  const started = Date.now();
  const { events, facts, report, read } = await readInsights(days, { fresh: params.get('fresh') === '1' });
  const unreadable = report.data.unreadable ?? 0;
  console.log(`[admin] ${days} days: ${events.length} events, ${facts.length} workshops (${read} read)${unreadable ? `, ${unreadable} reads failed` : ''} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return report;
});
