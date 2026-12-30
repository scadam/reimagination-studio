import { NextResponse } from 'next/server';
import { readSettings, writeSettings } from '@/lib/data';
import { api, body } from '@/lib/http';
import { isLocale, LOCALE_COOKIE } from '@/lib/i18n/locales';
import type { Settings } from '@/lib/model';
import { isReleaseId } from '@/lib/whats-new';

export const dynamic = 'force-dynamic';

/**
 * PUT /api/settings: saves the person's models (analysis, author, reviewer), reasoning effort and language, and sets the language cookie.
 * Model names are pattern-checked (an invalid one clears that choice); effort and language must come from fixed lists. Any signed-in,
 * admitted person (api()), for their own settings: a service owner's stay their own in a colleague's workspace.
 */
export const PUT = api(async (user, request) => {
  const input = await body<Settings>(request);
  const current = await readSettings(user);
  const clean = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9._\-/]{1,80}$/.test(v) ? v : undefined);
  // A choice of models or reasoning, even of the defaults, means the setup card in Cowork need not suggest choosing them.
  const chose = ['analysisModel', 'authorModel', 'reviewerModel', 'effort'].some((k) => k in input);
  const next: Settings = {
    ...current,
    ...('analysisModel' in input ? { analysisModel: clean(input.analysisModel) } : {}),
    ...('authorModel' in input ? { authorModel: clean(input.authorModel) } : {}),
    ...('reviewerModel' in input ? { reviewerModel: clean(input.reviewerModel) ?? null } : {}),
    ...('effort' in input && ['balanced', 'max', 'xhigh', 'high', 'medium'].includes(String(input.effort)) ? { effort: input.effort } : {}),
    ...(isLocale(input.language) ? { language: input.language } : {}),
    ...(isReleaseId(input.whatsNewSeen) ? { whatsNewSeen: input.whatsNewSeen } : {}),
    ...(chose ? { modelsChosenAt: new Date().toISOString() } : {}),
  };
  await writeSettings(user, next);
  const response = NextResponse.json({ settings: next });
  // The cookie lets the first paint of every page, and downloads, use the language.
  if (next.language) response.cookies.set(LOCALE_COOKIE, next.language, { path: '/', maxAge: 31_536_000, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  return response;
});
