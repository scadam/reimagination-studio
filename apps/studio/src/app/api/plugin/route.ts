import { NextResponse } from 'next/server';
import { track } from '@/lib/analytics';
import { NotFound } from '@/lib/data';
import { api, attachment } from '@/lib/http';
import { offeredPlugin } from '@/lib/plugin-offer';

export const dynamic = 'force-dynamic';

/**
 * The Reimagination Studio plugin for Cowork, to download and install by hand (see lib/plugin-offer.ts). Only admitted people can
 * fetch it, like everything else the studio serves; the download is counted so the owners can see how many people took it.
 */
export const GET = api(async (user) => {
  const plugin = await offeredPlugin();
  if (!plugin) throw new NotFound('This Studio is not connected to Copilot Cowork yet, so it has no plugin to offer.');
  const zip = await plugin.read();
  track(user, 'plugin.download', { d: plugin.version });
  return new NextResponse(new Uint8Array(zip), {
    headers: { 'content-type': 'application/zip', 'content-disposition': attachment(plugin.file), 'cache-control': 'no-store' },
  });
});
