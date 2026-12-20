import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';

import { createPublicReadClient } from '@/lib/supabase/server';
import { pgList, teamIdsToExclude } from '@/lib/db/queries/profiles';
import { liveTotal } from '@/lib/stats/live-totals';

interface LiveStats { online: number; todayPlays: number; totalPlays: number }

// FREE-VIABILITY: this route is fetched on mount by the home/community activity
// ticker, so it ran 3 fresh `plays` head counts per JS pageview. Wrapping them in
// unstable_cache collapses every pageview inside the cache window to ONE set of reads.
//
// P7a (database report of 2026-12-20): the two totals left this cache for their own (lib/stats/live-totals.ts), counted
// again every 10 minutes at the earliest. `online`, the only figure a screen shows, keeps its 60 s.
// Same response, same exact figures.

/** Fans seen in the last 15 minutes (the figure the ticker shows). 60 s, as before. */
const getOnline = unstable_cache(
  async (): Promise<number> => {
    const supabase = createPublicReadClient();
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    // v12: an editorial account is not a fan online. Flag off: no read, same query.
    const team = await teamIdsToExclude();
    let recentQ = supabase.from('plays').select('*', { count: 'exact', head: true }).gte('created_at', fifteenMinAgo);
    if (team) recentQ = recentQ.or(`player_id.is.null,player_id.not.in.${pgList(team)}`);
    const recentRes = await recentQ;
    return Math.max(recentRes.count ?? 0, 1);
  },
  ['api:stats:live:online:v1'],
  { revalidate: 60, tags: ['plays'] },
);

async function getLiveStats(): Promise<LiveStats> {
  const [online, todayPlays, totalPlays] = await Promise.all([getOnline(), liveTotal('today'), liveTotal('total')]);
  return { online, todayPlays, totalPlays };
}

/**
 * GET /api/stats/live
 * Live social-proof counters for the home page. Counts recent and total
 * plays from the existing `plays` table.
 *
 * Fail-soft: any DB error (timeout under crawl load, RLS hiccup, NANO disk IO
 * exhaustion) returns 200 with null counts so HomeHero's useEffect catches a
 * non-OK gracefully and never blocks hydration. The route also uses the
 * cookie-free public client so it can't trip on session refresh during a
 * Supabase auth wave.
 */
export async function GET(): Promise<NextResponse> {
  try {
    const TIMEOUT_MS = 2000;
    const result = await Promise.race([
      getLiveStats(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS)),
    ]);

    if (!result) {
      console.warn('[api/stats/live] timed out - returning null counts');
      return NextResponse.json({ online: null, todayPlays: null, totalPlays: null });
    }

    return NextResponse.json(result);
  } catch (err) {
    console.warn('[api/stats/live] degraded - returning null:', (err as Error)?.message ?? err);
    return NextResponse.json({ online: null, todayPlays: null, totalPlays: null });
  }
}
