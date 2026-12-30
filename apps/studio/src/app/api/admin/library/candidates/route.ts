import { isAdmin } from '@/lib/analytics';
import { api } from '@/lib/http';
import { AccessError } from '@/lib/identity/session';
import { harvest } from '@/lib/scenario-library/harvest';

export const dynamic = 'force-dynamic';

/**
 * For the service owners: what to promote next. Every Cowork skill forged in any workspace, grouped with the skills alike and weighed for
 * the scenario library out of 100 (real customer evidence 40, built and used with the customer 25, original 20, asked for again 10, ready
 * 5), best first, each with who forged it, how real it looks, the reasons and the closest library skill; the sample's skills once, marked
 * as the sample (lib/scenario-library/harvest.ts).
 */
export const GET = api(async (user) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  return await harvest(user);
});
