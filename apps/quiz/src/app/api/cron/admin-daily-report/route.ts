// AD-7 bis: 07:12 UTC, the morning report on Discord (lib/admin/daily-report.ts). The work runs on the kpopquiz project only.
import { NextResponse } from 'next/server';

import { runDailyReport } from '@/lib/admin/daily-report';
import { cronForSite, isCronAuthorized } from '@/lib/cron-auth';
import { createServiceRoleClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<Response> {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const skipped = cronForSite(['kpop']);
  if (skipped) return skipped;
  const outcome = await runDailyReport(createServiceRoleClient());
  return NextResponse.json({ ok: outcome !== 'failed' && outcome !== 'unavailable', outcome });
}
