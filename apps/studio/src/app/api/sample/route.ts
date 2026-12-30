import { track } from '@/lib/analytics';
import { api } from '@/lib/http';
import { seedSample } from '@/lib/sample';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** Reset the Adventure Works sample to its original state. */
export const POST = api(async (user) => { await seedSample(user); track(user, 'sample.reset'); return { ok: true }; });
