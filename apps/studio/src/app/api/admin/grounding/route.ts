import { listPrimers } from '@/lib/analysis/primer';
import { isAdmin } from '@/lib/analytics';
import { api } from '@/lib/http';
import { AccessError } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

/** The grounding library, for the service owners: every process primer the analyses wrote or reused, approved ones first. */
export const GET = api(async (user) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  return { primers: await listPrimers() };
});
