import { undoCase } from '@/lib/case/adjust';
import { api, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/workshops/<id>/case: Undo on the Case tab, bringing back the case as it was before its last change (up to ten are kept).
 * Any signed-in, admitted person (api()), in the workspace they work in.
 */
export const POST = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  const { id } = await params;
  return { undone: await undoCase(user, id) };
});
