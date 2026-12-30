import { approvePrimer, deletePrimer, readPrimer } from '@/lib/analysis/primer';
import { isAdmin } from '@/lib/analytics';
import { api, BadRequest, body, type Params } from '@/lib/http';
import { AccessError, actorOf } from '@/lib/identity/session';
import { NotFound } from '@/lib/data';

export const dynamic = 'force-dynamic';

const owner = (user: Parameters<typeof isAdmin>[0]) => { if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin'); };

/** One primer in full. */
export const GET = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  owner(user);
  const primer = await readPrimer((await params).id);
  if (!primer) throw new NotFound('That primer is not in the grounding library.');
  return { primer };
});

/** A service owner approves a primer (it then serves every workshop of the same kind of process) or withdraws the approval. */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  owner(user);
  const input = await body<{ approve?: unknown }>(request);
  if (typeof input.approve !== 'boolean') throw new BadRequest('Say whether to approve the primer.');
  const me = actorOf(user);
  const entry = await approvePrimer((await params).id, me.email || me.name, input.approve);
  if (!entry) throw new NotFound('That primer is not in the grounding library.');
  return { entry };
});

/** Removes a primer from the library; the workshops that used it keep their own copy. */
export const DELETE = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  owner(user);
  if (!(await deletePrimer((await params).id))) throw new NotFound('That primer is not in the grounding library.');
  return { ok: true };
});
