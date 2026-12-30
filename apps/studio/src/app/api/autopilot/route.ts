import { api } from '@/lib/http';
import { pairingStatus, revokePairing, startPairing } from '@/lib/identity/autopilot';

export const dynamic = 'force-dynamic';

/**
 * GET /api/autopilot: whether Autopilot is on in this Studio (STUDIO_AUTOPILOT=on) and the signed-in person's paired Autopilot, for
 * Settings. Any signed-in, admitted person (api()), for their own pairing, also while a service owner works in a colleague's workspace.
 */
export const GET = api(async (user) => pairingStatus(user));

/**
 * POST /api/autopilot: starts pairing the signed-in person's Autopilot: a one-time code for ten minutes, which the Autopilot redeems
 * with its own token. Refused when Autopilot is off, or while an Autopilot is paired.
 */
export const POST = api(async (user) => startPairing(user));

/** DELETE /api/autopilot: unpairs the signed-in person's Autopilot and drops any unused code; its next call is refused. */
export const DELETE = api(async (user) => { await revokePairing(user); return { ok: true }; });
