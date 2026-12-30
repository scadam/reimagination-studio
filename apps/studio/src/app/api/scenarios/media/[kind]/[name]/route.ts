import { readFile } from 'node:fs/promises';
import { attachment } from '@/lib/http';
import { mediaFile, type MediaKind } from '@/lib/scenarios/catalog';
import { verifyMediaLink } from '@/lib/scenarios/links';

export const dynamic = 'force-dynamic';

/** Media are read once and kept: 59 sound tracks, 59 stills and six fonts, about 40 MB in all. */
const cache = new Map<string, Buffer>();

/**
 * A medium of the Cowork scenarios app, fetched with a signed link (kind, file, expiry, signature): the link is the only authority, because
 * the app runs in Copilot Cowork's sandboxed frame, which holds no Studio sign-in. Any origin may read it (the frame's origin is opaque),
 * and sound tracks answer byte ranges so that a player can seek.
 */
async function serve(request: Request, params: Promise<{ kind: string; name: string }>, head: boolean): Promise<Response> {
  const { kind, name: raw } = await params;
  const name = decodeURIComponent(raw);
  const url = new URL(request.url);
  const shared = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'x-content-type-options': 'nosniff' };
  if (!verifyMediaLink(kind, name, Number(url.searchParams.get('exp')), url.searchParams.get('sig') ?? '')) {
    return new Response('This link has expired or is not valid.', { status: 403, headers: { ...shared, 'cache-control': 'no-store' } });
  }
  const file = mediaFile(kind as MediaKind, name);
  if (!file) return new Response('Not found.', { status: 404, headers: { ...shared, 'cache-control': 'no-store' } });
  const caching = { 'cache-control': 'private, max-age=43200, immutable' };
  if ('text' in file) {
    const body = Buffer.from(file.text, 'utf8');
    return new Response(head ? null : new Uint8Array(body), {
      headers: { ...shared, ...caching, 'content-type': file.mime, 'content-length': String(body.length), 'content-disposition': attachment(file.download) },
    });
  }
  let bytes = cache.get(file.path);
  if (!bytes) { bytes = await readFile(file.path); cache.set(file.path, bytes); }
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const size = bytes.length;
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...shared, 'content-range': `bytes */${size}` } });
    end = Math.min(end, size - 1);
    start = Math.max(0, start);
    const part = bytes.subarray(start, end + 1);
    return new Response(head ? null : new Uint8Array(part), {
      status: 206,
      headers: { ...shared, ...caching, 'content-type': file.mime, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(part.length) },
    });
  }
  return new Response(head ? null : new Uint8Array(bytes), {
    headers: { ...shared, ...caching, 'content-type': file.mime, 'accept-ranges': 'bytes', 'content-length': String(bytes.length) },
  });
}

/**
 * GET /api/scenarios/media/<kind>/<name>?exp=…&sig=…: the medium a signed link names, to any origin, with byte ranges. No sign-in: the
 * link's HMAC signature and expiry are the only authority (see serve).
 */
export function GET(request: Request, { params }: { params: Promise<{ kind: string; name: string }> }) {
  return serve(request, params, false);
}

/** HEAD /api/scenarios/media/<kind>/<name>: the answer GET gives without its body, behind the same signed-link check. No sign-in. */
export function HEAD(request: Request, { params }: { params: Promise<{ kind: string; name: string }> }) {
  return serve(request, params, true);
}

/**
 * OPTIONS /api/scenarios/media/<kind>/<name>: the CORS preflight: any origin may GET or HEAD with a Range header. No sign-in; it reads
 * nothing.
 */
export function OPTIONS() {
  return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-allow-headers': 'range', 'access-control-max-age': '86400' } });
}
