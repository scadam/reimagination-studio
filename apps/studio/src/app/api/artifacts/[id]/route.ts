import { attachment } from '@/lib/http';
import { counted } from '@/lib/inflight';
import { packagedArtifact } from '@/lib/scenarios/packaged';
import { artifactBytes, findStored } from '@/lib/studio-mcp/artifacts';
import { verifyLink } from '@/lib/studio-mcp/links';

export const dynamic = 'force-dynamic';

/**
 * A file the Cowork connector produced, fetched with a signed link (artifact, owner's partition, expiry, signature). The link is the only
 * authority and works for fifteen minutes; no sign-in is needed, because the client that follows it holds no session.
 */
export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return counted(async () => {
    const { id } = await params;
    const url = new URL(request.url);
    const partition = url.searchParams.get('p') ?? '';
    if (!verifyLink(partition, id, Number(url.searchParams.get('exp')), url.searchParams.get('sig') ?? '')) {
      return new Response('This link has expired or is not valid.', { status: 403, headers: { 'cache-control': 'no-store' } });
    }
    const meta = await findStored({ partition }, id);
    const bytes = meta ? await artifactBytes({ partition }, meta) : null;
    // A packaged skill of the scenario library: the Studio's own file, linked for the library.
    const packaged = !meta && partition === 'library' ? packagedArtifact(id) : null;
    if (packaged) {
      // Its demo and its "What Cowork did" page can be viewed in the browser (view=1): in a sandbox of their own, so that nothing in them
      // runs as the Studio.
      const view = url.searchParams.get('view') === '1' && packaged.info.mime_type === 'text/html';
      return new Response(new Uint8Array(packaged.bytes), {
        headers: {
          'content-type': view ? 'text/html; charset=utf-8' : packaged.info.mime_type,
          'content-disposition': view ? `inline; filename="${packaged.info.file_name.replace(/[^\w .-]/g, '_')}"` : attachment(packaged.info.file_name),
          'content-length': String(packaged.bytes.length), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
          ...(view ? { 'content-security-policy': 'sandbox allow-scripts allow-popups; frame-ancestors \'none\'' } : {}),
        },
      });
    }
    if (!meta || !bytes) return new Response('Not found.', { status: 404, headers: { 'cache-control': 'no-store' } });
    return new Response(new Uint8Array(bytes), {
      headers: {
        'content-type': meta.mime_type, 'content-disposition': attachment(meta.file_name), 'content-length': String(bytes.length),
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
      },
    });
  });
}
