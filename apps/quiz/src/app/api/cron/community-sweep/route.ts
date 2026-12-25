import { NextResponse } from 'next/server';

import { isCronAuthorized, cronForSite } from '@/lib/cron-auth';
import { runSweep } from '@/lib/community/server/crons';
import { runCoverSweep } from '@/lib/community/server/covers';
import { liftExpiredSuspensions } from '@/lib/admin/cron-tasks';

import type { NextRequest } from 'next/server';

// CM-2 (AM04): hourly, `cm_automod_sweep`: a held message of priority P2 or P3 that nobody read in 24 hours expires (never published). Flags off: disabled.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const skipped = cronForSite(['kpop']);
  if (skipped) return skipped;
  // AD-1: suspensions past their end are lifted first; it never changes the answer of the sweep.
  await liftExpiredSuspensions();
  try {
    const out = await runSweep();
    // CM-5: expired and refused cover photos leave the storage (the same hour, never a reason to fail the sweep above).
    if ('skipped' in out) return NextResponse.json(out); // flag off: exactly the old answer
    const covers = await runCoverSweep().catch(() => ({ ok: false }));
    return NextResponse.json({ ...out, covers });
  } catch {
    return NextResponse.json({ ok: false, error: 'run_failed' }, { status: 500 });
  }
}
