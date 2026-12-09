// INSTA-1 lane D: the daily caps and the gap between two posts of a lane (I3 6.1 step 5). Counted over what the API published (status published,
// published_via api); a post the owner marks by hand does not use the cap. UTC days.
import type { InstaCaps, Lane } from '../contract';
import type { Db } from '../store';

/** A Story needs no 3 hour gap (up to 5 a day): the scheduler spaces them by 20 minutes, the publisher keeps at least 15. */
export const STORY_MIN_GAP_MS = 15 * 60_000;

export function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export interface CapVerdict {
  ok: boolean;
  reason?: 'day_cap' | 'gap';
  publishedToday: number;
}

export async function checkCaps(db: Db, lane: Lane, caps: InstaCaps, now: Date): Promise<CapVerdict> {
  const dayStart = utcDayStart(now);
  const since = new Date(Math.min(dayStart.getTime(), now.getTime() - Math.max(caps.min_gap_hours, 1) * 3_600_000));
  const { data, error } = await db.from('insta_posts').select('id, published_at').eq('status', 'published').eq('lane', lane).eq('published_via', 'api')
    .gte('published_at', since.toISOString()).limit(200);
  if (error) throw new Error(`insta caps: ${error.message}`);
  const times = (data ?? []).map((r: { published_at: string | null }) => (r.published_at ? Date.parse(r.published_at) : NaN)).filter((t: number) => Number.isFinite(t));
  const today = times.filter((t: number) => t >= dayStart.getTime() && t < dayStart.getTime() + 86_400_000).length;
  const limit = lane === 'feed' ? caps.feed_per_day : caps.story_per_day;
  if (today >= limit) return { ok: false, reason: 'day_cap', publishedToday: today };
  const gap = lane === 'feed' ? caps.min_gap_hours * 3_600_000 : STORY_MIN_GAP_MS;
  const last = times.length > 0 ? Math.max(...times) : null;
  if (last !== null && now.getTime() - last < gap) return { ok: false, reason: 'gap', publishedToday: today };
  return { ok: true, publishedToday: today };
}
