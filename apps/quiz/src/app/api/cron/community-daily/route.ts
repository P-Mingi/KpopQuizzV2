import { NextResponse } from 'next/server';

import { isCronAuthorized, cronForSite } from '@/lib/cron-auth';
import { runDaily } from '@/lib/community/server/crons';

import type { NextRequest } from 'next/server';

// COMMUNITY-1 (plan 11.10): 03:35 UTC, `cm_daily` for the whole network (one run, on the kpopquiz.org project). Flags off: disabled.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const skipped = cronForSite(['kpop']);
  if (skipped) return skipped;
  try {
    return NextResponse.json(await runDaily());
  } catch {
    return NextResponse.json({ ok: false, error: 'run_failed' }, { status: 500 });
  }
}
