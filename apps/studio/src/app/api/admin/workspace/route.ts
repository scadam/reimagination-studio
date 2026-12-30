import { NextResponse } from 'next/server';
import { isAdmin, track } from '@/lib/analytics';
import { findPerson, WORKSPACE_COOKIE, workspaceUser } from '@/lib/identity/directory';
import { PARTITION } from '@/lib/identity/people';
import { api, BadRequest, body } from '@/lib/http';
import { AccessError, actorOf } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

const cookie = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' };
/** A working session in a colleague's workspace lasts a working day; the owner can go back to their own at any time. */
const MAX_AGE = 12 * 60 * 60;

function own(signedInElsewhere: boolean, me: Parameters<typeof track>[0]) {
  const out = NextResponse.json({ ok: true, workspace: null });
  out.cookies.set(WORKSPACE_COOKIE, '', { ...cookie, maxAge: 0 });
  if (signedInElsewhere) track(me, 'admin.workspace', { d: 'own' });
  return out;
}

/**
 * A service owner opens a colleague's workspace (or goes back to their own, with their own partition or none). Every page then
 * works in that workspace until they go back; each switch is recorded in the usage log, against the owner and the workspace.
 */
export const PUT = api(async (user, request) => {
  if (!isAdmin(user)) throw new AccessError(403, 'not-an-admin');
  const me = actorOf(user);
  const input = await body<{ partition?: unknown }>(request);
  const wanted = typeof input.partition === 'string' ? input.partition.trim().toLowerCase() : '';
  if (!wanted || wanted === me.partition) return own(Boolean(user.actor), me);
  if (!PARTITION.test(wanted)) throw new BadRequest('Choose a workspace from the list.');
  const person = await findPerson(wanted);
  if (!person) throw new BadRequest('That workspace was not found. Refresh the list and choose again.');
  const out = NextResponse.json({ ok: true, workspace: { partition: person.partition, name: person.name, email: person.email } });
  out.cookies.set(WORKSPACE_COOKIE, person.partition, { ...cookie, maxAge: MAX_AGE });
  track(workspaceUser(person, me), 'admin.workspace', { d: person.name || person.email || 'unnamed workspace' });
  return out;
});

/** Back to the service owner's own workspace. */
export const DELETE = api(async (user) => own(Boolean(user.actor), actorOf(user)));
