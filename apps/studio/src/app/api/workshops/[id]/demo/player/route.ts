import path from 'node:path';
import { getWorkshop, NotFound, readTree } from '@/lib/data';
import { filmBrand } from '@/lib/film/brand';
import { variantKey } from '@/lib/film/render';
import { filmDocument, filmFonts } from '@/lib/film/page';
import { api, type Params } from '@/lib/http';
import { FILM_VISUAL, filmKey } from '@/lib/kit/basis';

export const dynamic = 'force-dynamic';

/**
 * The workshop's concept movie as one HTML document, for the Demo tab to show in a frame (srcdoc): the movie engine, the design's
 * spec and narration, and the player. Its sound, poster and fonts are read from the Studio's own routes, with the page's sign-in.
 * With ?lang=<locale>, the movie's version in that language. The movie uses the organisation's brand only when approved (lib/film/brand.ts),
 * as it is now: a poster drawn in another brand (or before the brand was known) is left out until the movie is drawn again.
 */
export const GET = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const w = await getWorkshop(user, id);
  const kit = w.demoKit;
  if (!kit) throw new NotFound('The demo has not been designed yet.');
  const lang = new URL(request.url).searchParams.get('lang');
  const version = lang && lang !== kit.locale ? kit.variants?.find((v) => v.locale === lang) : undefined;
  if (lang && lang !== kit.locale && !version) throw new NotFound('The movie has not been made yet.');
  const key = version ? variantKey(version) : filmKey(kit);
  const made = version ? version.media : kit.media;
  const media = made?.key === key ? made : undefined;
  const tree = await readTree(user);
  const customer = tree.customers.find((c) => c.id === w.customerId)?.name ?? w.context.customer;
  const brand = w.customerBrand ? await filmBrand(user, w, customer) : null;
  const poster = media?.poster && media.visual === FILM_VISUAL && (media.brand ?? '') === (brand?.key ?? '');
  const base = `/api/workshops/${encodeURIComponent(id)}/demo/media`;
  // When the media were made is in the address too: media made again under the same key (the voice added or put right) are read afresh.
  const query = `${version ? `lang=${encodeURIComponent(version.locale)}&` : ''}k=${encodeURIComponent(key)}${media?.at ? `&at=${encodeURIComponent(media.at)}` : ''}`;
  const html = filmDocument({
    mode: 'player', kit: version ? { film: version.film, narration: version.narration, locale: version.locale, title: version.title || kit.title } : kit,
    customer, sub: `${customer} · ${w.context.process}`,
    ...(media?.sound ? { sound: `${base}/sound?${query}` } : {}),
    ...(poster ? { poster: `${base}/poster?${query}` } : {}),
    fonts: filmFonts().map((f) => ({ family: f.family, weight: f.weight, style: f.style, url: `/api/film/fonts/${encodeURIComponent(path.basename(f.file))}` })),
    ...(media?.seconds ? { seconds: media.seconds } : {}),
    brand,
  });
  return { html, key, media: Boolean(media?.sound) };
});