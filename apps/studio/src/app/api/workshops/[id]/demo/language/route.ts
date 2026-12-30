import { api, type Params } from '@/lib/http';
import { removeFilmLanguage } from '@/lib/kit/language';

export const dynamic = 'force-dynamic';

/**
 * DELETE /api/workshops/<id>/demo/language?lang=<locale>: takes away the movie's version in that language, with its media. Any signed-in,
 * admitted person (api()), in the workspace they work in.
 */
export const DELETE = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const lang = new URL(request.url).searchParams.get('lang') ?? '';
  return { removed: await removeFilmLanguage(user, id, lang) };
});
