// P1b: one quiz an action changed, as the cache expiry of lib/seo/quiz-freshness.ts needs it: its slug and the slug of its
// group. Its own module, with no import: the routes and reads that only build such an entry do not load next/cache.

/**
 * One quiz of a batch: its slug and the slug of its group. `announce: false` marks a quiz whose cache this build must expire
 * (it serves the page) but whose address IndexNow must not hear from this build: the quiz belongs to another site.
 */
export interface ChangedQuiz {
  slug: string;
  groupSlug: string | null;
  announce?: boolean;
}

/**
 * A row read as `slug, groups(slug)` (PostgREST answers the join as an object or as a one-item list), as a batch entry.
 * Null when the row has no slug: nothing can be expired for it.
 */
export function changedQuizOf(row: unknown): ChangedQuiz | null {
  if (!row || typeof row !== 'object') return null;
  const { slug, groups } = row as { slug?: unknown; groups?: unknown };
  if (typeof slug !== 'string' || slug === '') return null;
  const g = Array.isArray(groups) ? groups[0] : groups;
  const groupSlug = g && typeof g === 'object' ? (g as { slug?: unknown }).slug : null;
  return { slug, groupSlug: typeof groupSlug === 'string' && groupSlug !== '' ? groupSlug : null };
}
