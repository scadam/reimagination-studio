import { readUsageCounted } from '../analytics';
import type { UsageEvent } from './events';
import { readCommentary } from './commentary';
import { readPortfolio, type Facts } from './portfolio';
import { readRegistry, type Registry } from './registry';
import { buildReport } from './report';
import type { Report } from './types';

/**
 * What the Usage view is made from, read once: the log for the period and the one before it (at least 90 days, for the 7, 30 and
 * 90 day figures side by side), every workshop's digest, the owners' decisions and Copilot's last commentary. The service owners'
 * page and the Cowork connector's service-owner tools read the same.
 */
export async function readInsights(days: number, options: { fresh?: boolean } = {}): Promise<{ events: UsageEvent[]; facts: Facts[]; registry: Registry; report: Report; read: number }> {
  const [usage, portfolio, registry, commentary] = await Promise.all([readUsageCounted(Math.max(days * 2, 90)), readPortfolio(), readRegistry(options.fresh), readCommentary()]);
  const unreadable = usage.failed + portfolio.failed;
  const report = buildReport({ events: usage.events, facts: portfolio.facts, registry, now: Date.now(), days, unreadable, commentary });
  return { events: usage.events, facts: portfolio.facts, registry, report, read: portfolio.read };
}
