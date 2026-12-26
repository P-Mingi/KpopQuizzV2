import { NextResponse } from 'next/server';

import { UX_V1 } from '@/lib/ux-v1';
import { readCommunityLive } from '@/lib/ux-v1/p8/rail';

// GET /api/ux-v1/p8/live (COUTS-1): the activity of now and the split of today's debate, for /community. Public data, the same for everyone, no
// cookie read: the CDN keeps the answer 60 seconds (the age "Happening now" had when the page itself was made every minute), so the database is read
// at most once a minute per region and nothing is written to the ISR cache. An error is never kept.
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

export async function GET(): Promise<NextResponse> {
  if (!UX_V1) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  try {
    return NextResponse.json(await readCommunityLive(), { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=60' } });
  } catch (err) {
    console.error('[p8 live]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
