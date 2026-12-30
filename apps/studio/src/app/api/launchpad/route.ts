import { readFile } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { track } from '@/lib/analytics';
import { NotFound } from '@/lib/data';
import { api, attachment } from '@/lib/http';
import { launchpadPlugin } from '@/lib/launchpad/plugin';

export const dynamic = 'force-dynamic';

/**
 * Launchpad for Cowork from a workshop's Downloads tab, for an account team to give the customer's people: the same released zip that
 * /launchpad/plugin offers to anyone (lib/launchpad/plugin.ts), here only to admitted people, and each download is counted.
 */
export const GET = api(async (user) => {
  const lp = launchpadPlugin();
  if (!lp) throw new NotFound('Launchpad for Cowork is not part of this build.');
  const zip = await readFile(lp.path);
  track(user, 'launchpad.download', { d: lp.version });
  return new NextResponse(new Uint8Array(zip), {
    headers: { 'content-type': 'application/zip', 'content-disposition': attachment(lp.file), 'cache-control': 'no-store' },
  });
});
