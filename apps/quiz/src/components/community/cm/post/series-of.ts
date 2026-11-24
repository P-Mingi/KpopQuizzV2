// COMMUNITY-1, lane C (CMC). Which series a post's spoiler line talks about (R-C-1): the post's own `series_group_id` (a Lounge post) when it
// has one, else the series of the space (a series space). Pure, so the server pages and the client cards agree.
import type { GateArc } from './spoiler-gate';

export interface Series { slug: string; groupId: number; arcs: readonly GateArc[] }
/** The series of the Lounge posts of one page, by group id. */
export type SeriesMap = Readonly<Record<number, Series>>;

export function seriesFor(post: { series_group_id?: number | null }, fallback: Series | null, map?: SeriesMap): Series | null {
  const id = post.series_group_id;
  if (typeof id !== 'number') return fallback;
  if (fallback && fallback.groupId === id) return fallback;
  return map?.[id] ?? null;
}
