// The public numbers of OtakuQuiz count only released quizzes (ADSENSE-2, lib/anime/release). One place for the pages that print
// them. Nothing changes on the other builds: they have no pending quiz and keep their own numbers.
import { getSeriesDirectory } from '@/lib/anime/directory';
import { getPendingQuizzes, releasedTotal } from '@/lib/anime/release/state';
import { SITE_ID } from '@/lib/site/registry';

/** The series with at least one released quiz (the rows of /series), or null when they cannot be read. */
export async function releasedSeries(): Promise<number | null> {
  try {
    return (await getSeriesDirectory()).filter((r) => r.quizzes > 0).length;
  } catch (err) {
    console.error('[anime release] series count:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** The site numbers with the released quiz count and, on OtakuQuiz, the released series count (null: unknown, print none). */
export async function releasedStats<T extends { readonly quizzes: number; readonly groupsWithQuizzes: number }>(
  stats: T | null,
): Promise<(Omit<T, 'groupsWithQuizzes'> & { groupsWithQuizzes: number | null }) | null> {
  if (!stats || SITE_ID !== 'anime') return stats;
  const [pending, series] = await Promise.all([getPendingQuizzes(), releasedSeries()]);
  return { ...stats, quizzes: releasedTotal(pending, stats.quizzes), groupsWithQuizzes: series };
}
