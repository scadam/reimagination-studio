import { track } from '@/lib/analytics';
import { importSkills, SkillImportError } from '@/lib/forge/import';
import { api, BadRequest, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Skills or a plugin built with the customer in Cowork (Import from Cowork): each becomes its skill's current version. */
export const POST = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file !== 'object' || !('arrayBuffer' in file)) throw new BadRequest('No files were sent.');
  if (file.size > 25 * 1024 * 1024) throw new BadRequest(`${file.name} is larger than the 25 MB limit.`);
  try {
    const result = await importSkills(user, id, { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) });
    track(user, 'skill.import', { w: id, k: result.imported.length });
    return result;
  } catch (error) {
    if (error instanceof SkillImportError) throw new BadRequest(error.message);
    throw error;
  }
});
