import { isAdmin, isLibraryPromoter } from '@/lib/analytics';
import { NotFound } from '@/lib/data';
import { api, BadRequest, body, type Params } from '@/lib/http';
import { AccessError, type User } from '@/lib/identity/session';
import { publicJob } from '@/lib/jobs';
import { discardPromotion, promotionView, remakeMovie, startImprove, startPublish } from '@/lib/scenario-library/promote';
import { readPromotion } from '@/lib/scenario-library/promotions';
import { publishBlocker, PublishRefused } from '@/lib/scenario-library/publish';

export const dynamic = 'force-dynamic';

const owner = (user: User) => { if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin'); };
/** Changing a promotion is for the library's promoters, among the service owners (config/access.yaml, library_promoters). */
const promoter = (user: User) => { if (!isLibraryPromoter(user)) throw new AccessError(403, 'not-a-promoter'); };
const find = async (id: string) => {
  const p = await readPromotion(id);
  if (!p) throw new NotFound('That promotion is not there any more.');
  return p;
};

/** One promotion in full, for the service owners. */
export const GET = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  owner(user);
  return { promotion: promotionView(await find((await params).id)) };
});

/**
 * For the library's promoters: publish the promotion into the Studio's one open pull request on the library's repository, or a new one
 * when none is open (refused unless gate 1 passed, gate 2 found it safe and running on its sample files, the movie exists and the token
 * is set), make its movie again, or improve it and have it reviewed again (at most three times). Each runs as a job the page follows.
 */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  owner(user);
  promoter(user);
  const p = await find((await params).id);
  const input = await body<{ action?: unknown }>(request);
  if (input.action === 'publish') {
    const blocker = publishBlocker(p);
    if (blocker) throw new BadRequest(new PublishRefused(blocker).message);
    return { job: publicJob(startPublish(user, p)) };
  }
  if (input.action === 'movie') return { job: publicJob(await remakeMovie(user, p.id)) };
  if (input.action === 'improve') return { job: publicJob(await startImprove(user, p.id)) };
  throw new BadRequest('Say what to do: publish, movie or improve.');
});

/** Discards a promotion and its files, for the library's promoters; one still running is kept until it ends. */
export const DELETE = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  owner(user);
  promoter(user);
  await discardPromotion(user, (await params).id);
  return { ok: true };
});
