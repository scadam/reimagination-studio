import { NextResponse } from 'next/server';
import { track } from '@/lib/analytics';
import { getWorkshop } from '@/lib/data';
import { cmrAppPackage } from '@/lib/export/cmr-app';
import { factoryPack } from '@/lib/export/factory';
import { appSkillsBundle, copilotStudioBundle, coworkPlugin, loadSkills } from '@/lib/export/plugin';
import { checkWebSelection, selectionIssues } from '@/lib/export/scenario';
import { api, attachment, BadRequest, type Params } from '@/lib/http';
import { requestLocale } from '@/lib/i18n/catalogs';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/**
 * GET /api/workshops/<id>/export?kind=…: a zip to download: plugin (the Cowork plugin of the chosen `skills`, named `name`, its version
 * raised each time), studio (for Copilot Studio), apps (the Word, Excel and PowerPoint skills), cmr-app (the app package of the planned
 * app `plan`, to build and publish on Copilot Managed Runtime) or factory (the whole workshop pack, evidence included). Any signed-in,
 * admitted person (api()), in the workspace they work in.
 */
export const GET = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const url = new URL(request.url);
  const kind = url.searchParams.get('kind');
  const ids = (url.searchParams.get('skills') ?? '').split(',').filter(Boolean);
  const workshop = await getWorkshop(user, id);
  // Labels and notes in the downloads follow the person's language; generated content keeps its own.
  const locale = requestLocale(request);
  let out: { zip: Buffer; fileName: string };
  if (kind === 'plugin') {
    const selected = await loadSkills(user, workshop, ids);
    const check = await checkWebSelection(workshop, selected);
    if (!check.passed) throw new BadRequest(check.errors.join(' '));
    out = await coworkPlugin(user, workshop, selected, { name: url.searchParams.get('name') ?? undefined, locale });
  }
  else if (kind === 'studio' || kind === 'apps') {
    const selected = await loadSkills(user, workshop, ids);
    const issues = selectionIssues(workshop, selected);
    if (issues.length) throw new BadRequest(issues.join(' '));
    out = await (kind === 'studio' ? copilotStudioBundle : appSkillsBundle)(workshop, selected, locale);
  }
  else if (kind === 'cmr-app') out = await cmrAppPackage(workshop, url.searchParams.get('plan') ?? '', locale);
  else if (kind === 'factory') out = await factoryPack(user, workshop, locale);
  else throw new BadRequest('Unknown export.');
  track(user, `export.${kind}`, { w: id, k: ids.length || undefined });
  return new NextResponse(new Uint8Array(out.zip), {
    headers: { 'content-type': 'application/zip', 'content-disposition': attachment(out.fileName), 'cache-control': 'no-store' },
  });
});
