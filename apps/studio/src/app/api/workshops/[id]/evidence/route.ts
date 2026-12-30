/** A workshop's evidence: uploading files to it and removing one. */
import { track } from '@/lib/analytics';
import { getWorkshop } from '@/lib/data';
import { addEvidence, removeEvidence } from '@/lib/evidence';
import { api, BadRequest, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/workshops/<id>/evidence: adds the files of a form (field `files`) to the evidence, reading their text and pictures; at most
 * 25 MB a file and 150 MB a workshop. Any signed-in, admitted person (api()), in the workspace they work in.
 */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  await getWorkshop(user, id);
  const form = await request.formData().catch((error) => { console.error('[upload] formData failed:', (error as Error).message); return null; });
  if (!form) throw new BadRequest('Upload files as a form.');
  const files = form.getAll('files').filter((f): f is File => typeof f === 'object' && 'arrayBuffer' in f);
  if (!files.length) throw new BadRequest('No files were sent.');
  const added = [];
  for (const file of files) {
    if (file.size > 25 * 1024 * 1024) throw new BadRequest(`${file.name} is larger than the 25 MB limit.`);
    added.push(await addEvidence(user, id, file.name, Buffer.from(await file.arrayBuffer())));
  }
  track(user, 'evidence.upload', { w: id, k: files.length, d: [...new Set(files.map((f) => f.name.split('.').pop()?.toLowerCase() ?? ''))].join(',') });
  return { added };
});

/**
 * DELETE /api/workshops/<id>/evidence?eid=<evidence id>: removes one file and everything read from it, and takes it off the skills
 * described with it. Any signed-in, admitted person (api()), in the workspace they work in.
 */
export const DELETE = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const evidenceId = new URL(request.url).searchParams.get('eid') ?? '';
  if (!evidenceId) throw new BadRequest('Which file?');
  await removeEvidence(user, id, evidenceId);
  return { ok: true };
});
