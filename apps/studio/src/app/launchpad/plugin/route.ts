import { readFile } from 'node:fs/promises';
import { launchpadPlugin } from '@/lib/launchpad/plugin';

export const dynamic = 'force-dynamic';

/**
 * The standalone Launchpad for Cowork plugin, available without a Studio account or connector.
 */
export async function GET() {
  const asset = launchpadPlugin();
  if (!asset) return new Response('Launchpad for Cowork is not packaged on this Studio.', { status: 404, headers: { 'cache-control': 'no-store' } });
  const bytes = await readFile(asset.path);
  return new Response(new Uint8Array(bytes), {
    headers: {
      'content-type': 'application/zip', 'content-length': String(bytes.length), 'content-disposition': `attachment; filename="${asset.file}"`,
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-launchpad-version': asset.version,
    },
  });
}
