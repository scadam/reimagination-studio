import { isAdmin } from '@/lib/analytics';
import { requireGithub } from '@/lib/github';
import { api, BadRequest, body } from '@/lib/http';
import { AccessError, actorOf } from '@/lib/identity/session';
import { checkCustomers } from '@/lib/insights/classify';
import { readPortfolio } from '@/lib/insights/portfolio';
import { decide } from '@/lib/insights/registry';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * What the owners say about organisations. `decide` marks an organisation real or made up (null takes the decision back); `check` asks a
 * model about the organisations nobody has decided on, a batch at a time, with the owner's own GitHub Copilot.
 */
export const POST = api(async (user, request) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  const input = await body<{ action?: string; keys?: unknown; kind?: unknown; again?: unknown }>(request);
  if (input.action === 'decide') {
    const keys = (Array.isArray(input.keys) ? input.keys : []).map((k) => String(k).trim().slice(0, 200)).filter(Boolean).slice(0, 20);
    if (!keys.length) throw new BadRequest('Choose an organisation.');
    if (input.kind !== null && input.kind !== 'real' && input.kind !== 'demo') throw new BadRequest('Choose real or demo.');
    const me = actorOf(user);
    for (const key of keys) await decide(key, input.kind, me.email || me.name);
    return { ok: true };
  }
  if (input.action === 'check') {
    await requireGithub(user);
    const { facts } = await readPortfolio();
    return checkCustomers(user, facts, { again: input.again === true });
  }
  throw new BadRequest('Unknown action.');
});
