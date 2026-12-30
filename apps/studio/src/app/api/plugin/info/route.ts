import { api } from '@/lib/http';
import { launchpadPlugin } from '@/lib/launchpad/plugin';
import { offeredPlugin } from '@/lib/plugin-offer';

export const dynamic = 'force-dynamic';

/** Which version of the Cowork plugin the studio offers, and of Launchpad for Cowork, so the pages can say so (nothing when this build has none). */
export const GET = api(async () => {
  const plugin = await offeredPlugin();
  const launchpad = launchpadPlugin();
  return {
    plugin: plugin ? { version: plugin.version, file: plugin.file, bytes: plugin.bytes } : null,
    launchpad: launchpad ? { version: launchpad.version, file: launchpad.file, bytes: launchpad.bytes } : null,
  };
});
