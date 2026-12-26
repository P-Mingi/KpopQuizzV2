import { NextResponse } from 'next/server';

import { publicUntilMidnight } from '@/lib/http/until-midnight';
import { readOpenDebate } from '@/lib/result-debate/open';
import { SITE } from '@/lib/site/registry';

// GET /api/debate/open/guest -> what GET /api/debate/open answers a visitor with no session: the same for every guest, so the
// edge keeps it (5 minutes, 1 minute while there is no debate, never past midnight UTC). It reads no cookie. COUTS-1.
// A failed read answers what the session route answers then (no debate), but with no-store: the edge never keeps a failure.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  if (SITE.id !== 'kpop') return NextResponse.json({ signedIn: false, voted: false, debate: null }, { headers: publicUntilMidnight(60) });
  try {
    const debate = await readOpenDebate(new Date().toISOString().slice(0, 10), true);
    return NextResponse.json({ signedIn: false, voted: false, debate }, { headers: publicUntilMidnight(debate ? 300 : 60) });
  } catch {
    return NextResponse.json({ signedIn: false, voted: false, debate: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
