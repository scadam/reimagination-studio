import { NextResponse } from 'next/server';
import { track } from '@/lib/analytics';
import { getWorkshop } from '@/lib/data';
import { addAssets, deleteSkill, editSkillFile, restoreVersion, skillFiles } from '@/lib/forge';
import { assetBytes, decodeAsset, isBinary } from '@/lib/forge/assets';
import { checkSkill } from '@/lib/forge/check';
import { api, attachment, BadRequest, body, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * The skill package. Binary assets come back as placeholders (path, size, type) so the package opens quickly;
 * `?file=<path>` returns one file's bytes for a preview or download.
 */
export const GET = api<Params<{ id: string; sid: string }>>(async (user, request, { params }) => {
  const { id, sid } = await params;
  const workshop = await getWorkshop(user, id);
  const { ref, files, report } = await skillFiles(user, workshop, sid);
  const url = new URL(request.url);
  const wanted = url.searchParams.get('file');
  if (wanted) {
    const file = files.find((f) => f.path === wanted);
    if (!file) throw new BadRequest('No such file.');
    const { bytes, mime } = isBinary(file.body) ? decodeAsset(file.body) : { bytes: Buffer.from(file.body, 'utf8'), mime: 'text/plain; charset=utf-8' };
    return new NextResponse(new Uint8Array(bytes), { headers: { 'content-type': mime, 'cache-control': 'private, max-age=300', 'content-disposition': attachment(wanted.split('/').pop() || 'file', url.searchParams.get('download') ? 'attachment' : 'inline') } });
  }
  return {
    skill: ref,
    files: files.map((f) => (isBinary(f.body) ? { path: f.path, body: '', binary: true, size: assetBytes(f.body), mime: decodeAsset(f.body.slice(0, 200)).mime } : f)),
    report: report ?? (await checkSkill(new Map(files.map((f) => [f.path, f.body])))),
  };
});

type Action = { action: 'save'; path: string; body: string } | { action: 'delete-file'; path: string } | { action: 'restore'; version: number };

/**
 * POST /api/workshops/<id>/skills/<sid>: changes the skill's files, saved as a new version. A form adds assets (images, Office or PDF
 * templates, fonts or text, never .css or .js, at most 5 MB each); JSON saves a file (its text at most 4 × 1024 × 1024 characters),
 * deletes one (never SKILL.md) or restores an earlier version. Any signed-in, admitted person (api()), in the workspace they work in.
 */
export const POST = api<Params<{ id: string; sid: string }>>(async (user, request, { params }) => {
  const { id, sid } = await params;
  if ((request.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
    const form = await request.formData().catch(() => null);
    const uploads = form ? form.getAll('files').filter((f): f is File => typeof f === 'object' && 'arrayBuffer' in f) : [];
    if (!uploads.length) throw new BadRequest('No files were sent.');
    const result = await addAssets(user, id, sid, await Promise.all(uploads.map(async (f) => ({ name: f.name, bytes: Buffer.from(await f.arrayBuffer()) }))));
    track(user, 'skill.assets', { w: id, k: uploads.length });
    return result;
  }
  const a = await body<Action>(request);
  if (a.action === 'save') {
    if (typeof a.body !== 'string' || a.body.length > 4 * 1024 * 1024) throw new BadRequest('Invalid file.');
    return { skill: await editSkillFile(user, id, sid, String(a.path), a.body) };
  }
  if (a.action === 'delete-file') return { skill: await editSkillFile(user, id, sid, String(a.path), null) };
  if (a.action === 'restore') return { skill: await restoreVersion(user, id, sid, Number(a.version)) };
  throw new BadRequest('Unknown action.');
});

/**
 * DELETE /api/workshops/<id>/skills/<sid>: deletes the skill with every version of its files. Any signed-in, admitted person (api()), in
 * the workspace they work in.
 */
export const DELETE = api<Params<{ id: string; sid: string }>>(async (user, _request, { params }) => {
  const { id, sid } = await params;
  await deleteSkill(user, id, sid);
  return { ok: true };
});