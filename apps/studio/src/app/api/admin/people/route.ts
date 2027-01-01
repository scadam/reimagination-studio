import { isAdmin, track } from '@/lib/analytics';
import { directory } from '@/lib/identity/directory';
import { api } from '@/lib/http';
import { AccessError, actorOf } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

/**
 * Everyone with a workspace in the Studio, for the service owners' workspace switch on the home screen: name, email, when they were
 * last seen, and how many workshops they hold for real organisations. Service owners only.
 */
export const GET = api(async (user, request) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  const fresh = new URL(request.url).searchParams.get('fresh') === '1';
  const me = actorOf(user);
  const people = await directory(fresh);
  if (fresh) track(me, 'admin.people', { k: people.length });
  return {
    me: me.partition,
    current: user.actor ? user.partition : null,
    people: people.map((p) => ({
      partition: p.partition, name: p.name, email: p.email, lastSeen: p.lastSeen ?? null, workshops: p.workshops, customers: p.customers,
    })),
  };
});
