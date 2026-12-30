import { createHash } from 'node:crypto';
import { attachment } from '@/lib/http';
import { counted } from '@/lib/inflight';
import { libraryFile } from '@/lib/scenario-library/catalog';
import { downloadName } from '@/lib/scenario-library/files';
import { verifyLibraryLink } from '@/lib/scenario-library/links';

export const dynamic = 'force-dynamic';

/** Each file's fingerprint for the browser's cache (ETag), worked out once for each file held. */
const tags = new WeakMap<Buffer, string>();
const etagOf = (bytes: Buffer) => {
  let tag = tags.get(bytes);
  if (!tag) { tag = `"${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}"`; tags.set(bytes, tag); }
  return tag;
};

/**
 * One file of a skill in the Copilot Cowork scenario library, fetched with a signed link (skill, file, expiry, signature): the link is the
 * only authority, because the scenarios app runs in Cowork's sandboxed frame, which holds no Studio sign-in. Any origin may read it (the
 * frame's origin is opaque). The file comes from the library (lib/scenario-library/catalog.ts: memory, the store, else GitHub), with the
 * type the catalogue gives it. Only the poster shows in place. A zip, the README and the pages download under their own names: a page
 * opened from the Studio would run as the Studio (the site-wide policy in next.config replaces any policy a route sets), so a browser
 * never shows one here; the app reads a page's text and plays it in a sandboxed frame of its own, and people see the pages on the
 * library's own site. The browser keeps a file for an hour: the library can change, and a new catalogue brings new files.
 */
async function serve(request: Request, params: Promise<{ skill: string; file: string }>, head: boolean): Promise<Response> {
  const { skill: rawSkill, file: rawFile } = await params;
  const skill = decodeURIComponent(rawSkill), file = decodeURIComponent(rawFile);
  const url = new URL(request.url);
  const shared = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'x-content-type-options': 'nosniff' };
  if (!verifyLibraryLink(skill, file, Number(url.searchParams.get('exp')), url.searchParams.get('sig') ?? '')) {
    return new Response('This link has expired or is not valid.', { status: 403, headers: { ...shared, 'cache-control': 'no-store' } });
  }
  const got = await libraryFile(skill, file);
  if (!got) return new Response('Not found.', { status: 404, headers: { ...shared, 'cache-control': 'no-store' } });
  const etag = etagOf(got.bytes);
  const caching = { 'cache-control': 'private, max-age=3600', etag };
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { ...shared, ...caching } });
  // A link with a skill's earlier name serves the skill under its name now.
  const name = downloadName(got.skill.skill, file === `${skill}.zip` ? `${got.skill.skill}.zip` : file);
  const shown = file.endsWith('.png');
  return new Response(head ? null : new Uint8Array(got.bytes), {
    headers: {
      ...shared, ...caching, 'content-type': got.mime, 'content-length': String(got.bytes.length),
      'content-disposition': attachment(name, shown ? 'inline' : 'attachment'),
    },
  });
}

/**
 * GET /api/scenarios/library/<skill>/<file>?exp=…&sig=…: the library file a signed link names (the skill's poster, movie, zip, sample
 * files, example output, "What Cowork did" page or README), to any origin. No sign-in: the link's HMAC signature and expiry are the only
 * authority (see serve); a link that fails them is 403, and a file the library does not hold is 404.
 */
export function GET(request: Request, { params }: { params: Promise<{ skill: string; file: string }> }) {
  return counted(() => serve(request, params, false));
}

/** HEAD /api/scenarios/library/<skill>/<file>: the answer GET gives without its body, behind the same signed-link check. No sign-in. */
export function HEAD(request: Request, { params }: { params: Promise<{ skill: string; file: string }> }) {
  return counted(() => serve(request, params, true));
}

/** OPTIONS /api/scenarios/library/<skill>/<file>: the CORS preflight: any origin may GET or HEAD. No sign-in; it reads nothing. */
export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-allow-headers': 'if-none-match', 'access-control-max-age': '86400' },
  });
}
