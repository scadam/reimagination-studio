import { track } from '@/lib/analytics';
import { api, BadRequest, body } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Things that happen only in the browser (PowerPoint and image exports). */
const ALLOWED = new Set(['export.deck', 'export.diagram-pptx', 'export.diagram-png', 'export.diagram-svg']);

/** POST /api/track: records one browser-only export (ALLOWED) in the usage log; nothing else. Any signed-in, admitted person (api()). */
export const POST = api(async (user, request) => {
  const { action, workshopId } = await body<{ action?: string; workshopId?: string }>(request);
  if (!action || !ALLOWED.has(action)) throw new BadRequest('Unknown action.');
  track(user, action, { w: typeof workshopId === 'string' ? workshopId.slice(0, 40) : undefined });
  return { ok: true };
});
