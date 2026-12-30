import { isAdmin } from '@/lib/analytics';
import { NotFound } from '@/lib/data';
import { api, attachment, type Params } from '@/lib/http';
import { AccessError } from '@/lib/identity/session';
import { promotionPackage } from '@/lib/scenario-library/promote';
import { fileMime, getPromotionFile, readPromotion } from '@/lib/scenario-library/promotions';

export const dynamic = 'force-dynamic';

/** Files kept for the Studio's own use (the package as text, the deny-list), which are never served. */
const INTERNAL = new Set(['skill-files.json', 'deny.json']);
/**
 * A page made from a model's words runs apart from the Studio: in a sandbox of its own origin, with its own scripts and styles only
 * and nothing fetched, so it can never act as the person who opened it.
 */
const SANDBOX = "sandbox allow-scripts allow-popups; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; frame-src data: blob: about:";

/**
 * One file of a promotion, for the service owners: the movie and the "What Cowork did" page to open, the poster to show, and the
 * zips and the README to download; "package" is everything in one zip with the catalogue entry.
 */
export const GET = api<Params<{ id: string; file: string }>>(async (user, _request, { params }) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  const { id, file } = await params;
  const p = await readPromotion(id);
  if (!p) throw new NotFound('That promotion is not there any more.');
  if (file === 'package') {
    const pkg = await promotionPackage(p);
    return new Response(new Uint8Array(pkg.bytes), { headers: { 'content-type': 'application/zip', 'content-disposition': attachment(pkg.name), 'cache-control': 'no-store' } });
  }
  if (INTERNAL.has(file) || !p.files.includes(file)) throw new NotFound('That file is not part of the promotion.');
  const bytes = await getPromotionFile(id, file);
  if (!bytes) throw new NotFound('That file is not part of the promotion.');
  const page = file.endsWith('.html');
  const inline = page || file.endsWith('.png');
  return new Response(new Uint8Array(bytes), {
    headers: {
      'content-type': fileMime(file), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
      'content-disposition': attachment(file, inline ? 'inline' : 'attachment'),
      ...(page ? { 'content-security-policy': SANDBOX } : {}),
    },
  });
});
