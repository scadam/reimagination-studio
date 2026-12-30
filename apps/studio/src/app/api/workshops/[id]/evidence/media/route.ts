/** A workshop's recordings: audio and video sent in parts, then turned into text as a run. */
import { track } from '@/lib/analytics';
import { readSettings } from '@/lib/data';
import { MediaRefused, receiveMedia } from '@/lib/evidence';
import { requestLocale } from '@/lib/i18n/catalogs';
import { api, BadRequest, type Params } from '@/lib/http';
import { publicJob } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const number = (value: string | null) => (value === null ? undefined : Number(value));

/**
 * POST /api/workshops/<id>/evidence/media?name=<file name>&size=<bytes>: the first part of a recording (raw bytes, at most 16 MB), answered
 * with its upload ID; then ?upload=<id>&part=<n> for each part after it, in order. The last part starts a run ('media') that adds the
 * recording's transcript to the evidence, in the person's language first (lib/evidence.ts receiveMedia; limits in MEDIA_LIMITS). Each part
 * is small enough for the middleware's body buffer and for the front door's time limit on a request. Any signed-in, admitted person
 * (api()), in the workspace they work in, one recording at a time.
 */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const q = new URL(request.url).searchParams;
  // The languages to listen for are settled with the first part.
  const locale = q.has('upload') ? requestLocale(request) : (await readSettings(user)).language ?? requestLocale(request);
  try {
    const answer = await receiveMedia(user, id, {
      upload: q.get('upload') ?? undefined, part: number(q.get('part')) ?? 0, name: q.get('name') ?? undefined, size: number(q.get('size')),
      length: number(request.headers.get('content-length')) ?? null, body: request.body,
    }, locale);
    if (!('job' in answer)) return answer;
    track(user, 'evidence.upload', { w: id, k: 1, d: answer.job.target?.split('.').pop()?.toLowerCase() ?? '' });
    return { job: publicJob(answer.job) };
  } catch (error) {
    if (error instanceof MediaRefused) throw new BadRequest(error.message);
    throw error;
  }
});
