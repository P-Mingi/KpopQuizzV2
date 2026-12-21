// The two heavy counts of /api/stats/live: plays since UTC midnight, and plays in all.
//
// P7a (database report of 2026-12-20): the exact count of the WHOLE plays table took up to 2 s and ran once a minute
// inside the route's 60 s cache, and no mounted screen shows it (the ticker reads `online` only). Each total now has its
// own cache, counted again every 10 minutes at the earliest; the figures stay exact.
//
// What a failure does, kept as it was with the 60 s cache:
//   - the figure of that response is 0, and only the figure that failed;
//   - a failed count is never kept as a figure;
//   - it is not asked again for 60 s. This memory is per server instance (the old cache was shared between instances):
//     during an outage each warm instance tries once a minute, not once per page view.
// While an older figure is still in the cache, next/cache serves it and counts again behind the response; a failure
// there keeps the older figure for the call that triggered it, then 0 for the next minute, as above.
import { unstable_cache } from 'next/cache';

import { createPublicReadClient } from '@/lib/supabase/server';

export type LiveTotal = 'today' | 'total';

/** How long a total is kept before it is counted again (seconds). */
export const LIVE_TOTALS_REVALIDATE = 600;
/** After a count failed, this instance does not ask for it again for this long (milliseconds). */
export const LIVE_TOTALS_RETRY_MS = 60_000;

const failedAt: Record<LiveTotal, number | null> = { today: null, total: null };

/** A count the database really gave. An answer with no error and no figure is a failed read too. */
const isCount = (n: number | null): n is number => typeof n === 'number' && Number.isFinite(n);

/** The exact count, or a throw (so nothing is kept) with the failure remembered. */
async function count(which: LiveTotal): Promise<number> {
  try {
    const supabase = createPublicReadClient();
    let q = supabase.from('plays').select('*', { count: 'exact', head: true });
    if (which === 'today') {
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      q = q.gte('created_at', todayStart.toISOString());
    }
    const res = await q;
    if (res.error || !isCount(res.count)) throw new Error(`[api/stats/live] the ${which} count failed`);
    return res.count;
  } catch (err) {
    failedAt[which] = Date.now();
    throw err;
  }
}

const kept: Record<LiveTotal, () => Promise<number>> = {
  today: unstable_cache(() => count('today'), ['api:stats:live:today:v1'], { revalidate: LIVE_TOTALS_REVALIDATE, tags: ['plays'] }),
  total: unstable_cache(() => count('total'), ['api:stats:live:total:v1'], { revalidate: LIVE_TOTALS_REVALIDATE, tags: ['plays'] }),
};

/** One total for this response. Never throws: 0 when its count failed, or failed less than a minute ago on this instance. */
export async function liveTotal(which: LiveTotal): Promise<number> {
  const last = failedAt[which];
  if (last !== null && Date.now() - last < LIVE_TOTALS_RETRY_MS) return 0;
  try {
    return await kept[which]();
  } catch {
    return 0;
  }
}

/** Tests only: forget the failures this instance remembers. */
export function forgetLiveTotalFailures(): void {
  failedAt.today = null;
  failedAt.total = null;
}
