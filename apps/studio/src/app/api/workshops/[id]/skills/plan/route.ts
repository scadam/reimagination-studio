import { track } from '@/lib/analytics';
import { api, BadRequest, body, type Params } from '@/lib/http';
import { PLAN_TARGETS, type PlanTarget } from '@/lib/model';
import { planAlternative, setRouting } from '@/lib/planned';

export const dynamic = 'force-dynamic';

/**
 * PATCH /api/workshops/<id>/skills/plan { id, routing }: where a planned skill runs, as the seller chose it: cowork (a Cowork skill),
 * autopilot, cmr (an app on Copilot Managed Runtime) or app (an Office app skill). Any signed-in, admitted person (api()), in the
 * workspace they work in.
 */
export const PATCH = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const b = await body<{ id?: unknown; routing?: unknown }>(request);
  if (typeof b.id !== 'string' || !PLAN_TARGETS.includes(b.routing as PlanTarget)) throw new BadRequest('Invalid request body.');
  const suggestion = await setRouting(user, id, b.id, b.routing as PlanTarget);
  track(user, 'skill.routing', { w: id, d: suggestion.routing });
  return { suggestion };
});

/**
 * POST /api/workshops/<id>/skills/plan { from, alternative }: plans another part of the work the analysis offered for a skill (the
 * alternative at that position in its list) as a new skill of the person's, below it. Any signed-in, admitted person (api()), in the
 * workspace they work in.
 */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const b = await body<{ from?: unknown; alternative?: unknown }>(request);
  if (typeof b.from !== 'string' || !Number.isInteger(b.alternative) || (b.alternative as number) < 0) throw new BadRequest('Invalid request body.');
  const suggestion = await planAlternative(user, id, b.from, b.alternative as number);
  track(user, 'skill.alternative', { w: id });
  return { suggestion };
});
