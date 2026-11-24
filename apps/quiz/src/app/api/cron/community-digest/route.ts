import { NextResponse } from 'next/server';

import { isCronAuthorized, cronForSite } from '@/lib/cron-auth';
import { siteUrl } from '@/lib/auth/site-base';
import { runDigest } from '@/lib/community/server/crons';
import { SITE } from '@/lib/site/registry';

import type { NextRequest } from 'next/server';

// COMMUNITY-1 (plan 11.10): Monday 08:17 UTC, the weekly digest of the fans who turned it on. Needs NET_COMMUNITY_EMAIL too. Kpop project only.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const skipped = cronForSite(['kpop']);
  if (skipped) return skipped;
  try {
    const origin = siteUrl(SITE.id, process.env as never, '');
    return NextResponse.json(await runDigest(new Date(), { origin, secret: process.env['REMINDER_SECRET'] }));
  } catch {
    return NextResponse.json({ ok: false, error: 'run_failed' }, { status: 500 });
  }
}
