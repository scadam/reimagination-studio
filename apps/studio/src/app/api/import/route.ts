import { remove } from '@/lib/data';
import { api, BadRequest } from '@/lib/http';
import { publicJob, startJob } from '@/lib/jobs';
import { PACK_LIMITS } from '@/lib/share/format';
import { fillWorkshop, placeWorkshop, readPack } from '@/lib/share/import';
import { stageChunk } from '@/lib/share/staging';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Import a workshop pack, sent in parts of at most 16 MB (`?upload=<id>&part=<n>&parts=<count>`, raw bytes). The last
 * part checks the whole pack, makes the workshop in the caller's own space and starts the import as a run.
 */
export const POST = api(async (user, request) => {
  if (Number(request.headers.get('content-length') ?? 0) > PACK_LIMITS.chunk) throw new BadRequest('The pack is larger than the 200 MB import limit.');
  const url = new URL(request.url);
  const whole = stageChunk(user.partition, url.searchParams.get('upload') ?? '', Number(url.searchParams.get('part')), Number(url.searchParams.get('parts')),
    Buffer.from(await request.arrayBuffer()));
  if (!whole) return { received: true };
  const pack = await readPack(whole);
  const workshopId = await placeWorkshop(user, pack);
  try {
    const job = startJob(user, 'import', workshopId, (say) => fillWorkshop(user, workshopId, pack, say));
    return { job: publicJob(job), workshopId };
  } catch (error) {
    await remove(user, 'workshop', workshopId).catch(() => undefined);
    throw error;
  }
});
