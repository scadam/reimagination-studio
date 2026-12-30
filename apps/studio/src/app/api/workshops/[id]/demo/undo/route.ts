import { api, type Params } from '@/lib/http';
import { undoFilmEdit } from '@/lib/kit/customise';

export const dynamic = 'force-dynamic';

/** Brings back the movie as it was before the last change asked of it, with the media made for it then. */
export const POST = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  const { id } = await params;
  return { undone: await undoFilmEdit(user, id) };
});
