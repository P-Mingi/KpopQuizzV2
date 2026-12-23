import { NextResponse } from 'next/server';

import { isCronAuthorized, cronForSite } from '@/lib/cron-auth';
import { runSweep } from '@/lib/community/server/crons';

import type { NextRequest } from 'next/server';

// CM-2 (AM04): hourly, `cm_automod_sweep`: a held message of priority P2 or P3 that nobody read in 24 hours expires (never published). Flags off: disabled.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const skipped = cronForSite(['kpop']);
  if (skipped) return skipped;
  try {
    return NextResponse.json(await runSweep());
  } catch {
    return NextResponse.json({ ok: false, error: 'run_failed' }, { status: 500 });
  }
}
