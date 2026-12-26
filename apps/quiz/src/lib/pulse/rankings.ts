// PU-1 ter: the figures of the two other monthly reports (Fandoms, Quizzes), stored with the report and not yet shown.
// Raw values only: a quiz title is what its author typed, to be filtered and escaped where it is displayed.

import { isCategoryGroup, isHiddenGroup } from '@/lib/ux-v1/p3/model';

export const TOP_RANKING = 10;

export interface RankedPlay {
  quiz_id: string;
  quizzes: { slug: string; title: string; status?: string | null; groups: { name: string; slug: string } | null } | null;
}

export interface PulseGroupRank {
  rank: number;
  name: string;
  slug: string;
  plays: number;
  /** Rank over the whole previous month; null when the group had no quiz play then. */
  previousRank: number | null;
}

export interface PulseQuizRank {
  rank: number;
  title: string;
  slug: string;
  group: string | null;
  groupSlug: string | null;
  plays: number;
}

export interface PulseTotals {
  /** Every quiz play of the month. */
  quizPlays: number;
  /** Quiz plays about a group or an artist (General K-pop left out). */
  groupPlays: number;
}

const isRankedGroup = (slug: string): boolean => !isCategoryGroup(slug) && !isHiddenGroup(slug);

/** Every group played, most played first. */
function groupTable(plays: readonly RankedPlay[]): Array<{ name: string; slug: string; plays: number }> {
  const by = new Map<string, { name: string; slug: string; plays: number }>();
  for (const p of plays) {
    const g = p.quizzes?.groups;
    if (!g || !isRankedGroup(g.slug)) continue;
    const cur = by.get(g.slug) ?? { name: g.name, slug: g.slug, plays: 0 };
    cur.plays += 1;
    by.set(g.slug, cur);
  }
  return [...by.values()].sort((a, b) => b.plays - a.plays || a.slug.localeCompare(b.slug));
}

export function rankGroups(month: readonly RankedPlay[], previousMonth: readonly RankedPlay[]): PulseGroupRank[] {
  const before = new Map(groupTable(previousMonth).map((g, i) => [g.slug, i + 1]));
  return groupTable(month).slice(0, TOP_RANKING).map((g, i) => ({ rank: i + 1, name: g.name, slug: g.slug, plays: g.plays, previousRank: before.get(g.slug) ?? null }));
}

/** A removed, flagged or draft quiz is left out, as are the quizzes of hidden groups. */
export function rankQuizzes(month: readonly RankedPlay[]): PulseQuizRank[] {
  const by = new Map<string, Omit<PulseQuizRank, 'rank'>>();
  for (const p of month) {
    const q = p.quizzes;
    if (!q || q.status !== 'published' || (q.groups && isHiddenGroup(q.groups.slug))) continue;
    const cur = by.get(p.quiz_id) ?? { title: q.title, slug: q.slug, group: q.groups?.name ?? null, groupSlug: q.groups?.slug ?? null, plays: 0 };
    cur.plays += 1;
    by.set(p.quiz_id, cur);
  }
  return [...by.values()].sort((a, b) => b.plays - a.plays || a.slug.localeCompare(b.slug)).slice(0, TOP_RANKING).map((q, i) => ({ rank: i + 1, ...q }));
}

export function playTotals(month: readonly RankedPlay[]): PulseTotals {
  return { quizPlays: month.length, groupPlays: groupTable(month).reduce((n, g) => n + g.plays, 0) };
}
