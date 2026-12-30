import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** GET /api/health: the liveness and readiness probe, answering status and version only. Anyone may call it; it reads nothing. */
export function GET() {
  return NextResponse.json({ status: 'ok', version: '2' });
}
