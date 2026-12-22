import { NextResponse } from 'next/server';

import { isCronAuthorized } from '@/lib/cron-auth';
import { runDailyThread } from '@/lib/community/server/crons';

import type { NextRequest } from 'next/server';

// COMMUNITY-1 (plan 4.4, 11.10): 00:20 UTC, after ensure-daily-quiz at 00:05. One system-labelled daily thread per open Lounge of this
// build's site. Flags off: `{ ok: true, skipped: 'disabled' }`. Each of the three sites runs its own.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse> {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    return NextResponse.json(await runDailyThread());
  } catch {
    return NextResponse.json({ ok: false, error: 'run_failed' }, { status: 500 });
  }
}
