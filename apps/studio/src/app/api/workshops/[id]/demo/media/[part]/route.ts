import { track } from '@/lib/analytics';
import { getWorkshop, NotFound, readTree } from '@/lib/data';
import { filmPart, MIME, variantKey, variantPart, type FilmPart } from '@/lib/film/render';
import { api, attachment, type Params } from '@/lib/http';
import { bytesResponse } from '@/lib/http-bytes';
import { isLocale } from '@/lib/i18n/locales';
import type { User } from '@/lib/identity/session';
import { filmKey } from '@/lib/kit/basis';

export const dynamic = 'force-dynamic';

const PARTS: readonly FilmPart[] = ['sound', 'poster', 'video'];

/**
 * The movie's media made from the current design: the sound track and the poster the player reads, and the MP4 the deck embeds (which the
 * page downloads to draw the deck, or to save). With ?lang=<locale>, those of the movie's version in that language. Byte ranges are
 * answered, so the player can seek.
 */
async function serve(user: User, request: Request, id: string, part: string, head: boolean): Promise<Response> {
  if (!(PARTS as readonly string[]).includes(part)) throw new NotFound('Not found.');
  const url = new URL(request.url);
  const w = await getWorkshop(user, id);
  const kit = w.demoKit;
  const lang = url.searchParams.get('lang');
  // The film's own language is the main film.
  const version = lang && lang !== kit?.locale ? kit?.variants?.find((v) => v.locale === lang) : undefined;
  if (lang && lang !== kit?.locale && (!isLocale(lang) || !version)) throw new NotFound('The movie has not been made yet.');
  const media = version ? version.media : kit?.media;
  const key = version ? variantKey(version) : kit && filmKey(kit);
  if (!kit || !media || media.key !== key || (part === 'video' && !media.video)) throw new NotFound('The movie has not been made yet.');
  const bytes = version ? await variantPart(user, w, version.locale, part as FilmPart) : await filmPart(user, w, part as FilmPart);
  if (!bytes) throw new NotFound('The movie has not been made yet.');
  const headers: Record<string, string> = {
    'content-type': MIME[part as FilmPart], 'x-content-type-options': 'nosniff',
    // The key names the design and its language, so a link with it may be kept for a while; any other is read afresh.
    'cache-control': url.searchParams.get('k') === media.key ? 'private, max-age=3600' : 'no-store',
  };
  if (part === 'video' && url.searchParams.get('download') === '1') {
    const tree = await readTree(user);
    const customer = tree.customers.find((c) => c.id === w.customerId)?.name ?? w.context.customer;
    headers['content-disposition'] = attachment(version ? `${customer} - ${version.title || kit.title} (${version.locale}).mp4` : `${customer} - ${kit.title}.mp4`);
    if (!head) track(user, 'export.film', { w: id, ...(version ? { d: version.locale } : {}) });
  }
  return bytesResponse(request, bytes, headers, head);
}

/**
 * GET /api/workshops/<id>/demo/media/<part>: the movie's sound, poster or MP4, with byte ranges; ?download=1 saves the MP4 and is logged;
 * ?lang=<locale> gives those of the movie's version in that language. Any signed-in, admitted person (api()), in the workspace they work in.
 */
export const GET = api<Params<{ id: string; part: string }>>(async (user, request, { params }) => {
  const { id, part } = await params;
  return serve(user, request, id, part, false);
});

/**
 * HEAD /api/workshops/<id>/demo/media/<part>: the headers GET gives, without the body. Any signed-in, admitted person (api()), in the
 * workspace they work in.
 */
export const HEAD = api<Params<{ id: string; part: string }>>(async (user, request, { params }) => {
  const { id, part } = await params;
  return serve(user, request, id, part, true);
});