import { NotFound } from '@/lib/data';
import { api, type Params } from '@/lib/http';
import { getJob, publicJob } from '@/lib/jobs';

export const dynamic = 'force-dynamic';

/**
 * GET /api/jobs/<id>: a background run's state, and its result once done; the page polls it. Any signed-in, admitted person (api()),
 * for the runs of the workspace they work in only: any other run is not found.
 */
export const GET = api<Params<{ id: string }>>(async (user, _request, { params }) => {
  const { id } = await params;
  const job = await getJob(user, id);
  if (!job) throw new NotFound('This run is no longer known (the server may have restarted).');
  return { job: publicJob(job), result: job.status === 'done' ? job.result ?? null : null };
});
