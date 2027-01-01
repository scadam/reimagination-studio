import { api, BadRequest } from '@/lib/http';
import { customerAreas } from '@/lib/position/load';

export const dynamic = 'force-dynamic';

/**
 * Where one organisation's work is, for the home page: each team, process or function with the moment its furthest workshop is at, the next
 * step to say in Cowork and its latest monthly review; each workshop's moment; and the account plan Cowork keeps for the organisation, which
 * is not a piece of work (it comes on its own, with the date of its figures). From what the Studio holds; no model runs. The sample
 * organisation has none.
 */
export const GET = api(async (user, request) => {
  const id = new URL(request.url).searchParams.get('customer');
  if (!id) throw new BadRequest('Choose an organisation.');
  return customerAreas(user, id);
});
