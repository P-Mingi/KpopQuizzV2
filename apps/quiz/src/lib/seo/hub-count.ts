// SEO-2 S5 and R1-G3 (rulebook 4.1 and 4.2, one value per page): the quiz count of a kpopquiz.org group, the one every surface of the group prints.
// It is the published quizzes the hub lists (the length of getHubQuizzes, the cached read the hub page builds its list, its facts line, its FAQ
// and its numberOfItems from), never groups.quiz_count: that counter counts every insert, drafts and removed quizzes included
// (supabase/migrations/002_functions.sql), so on many groups it is higher than the list. Read by the hub head (title, meta description,
// og:description: app/(site)/[slug]/page.tsx), the fan facts /{group}-trivia page and the share card /api/og/group/{slug}.

import { getHubQuizzes } from '@/lib/ux-v1/p3/data';

/** The published quizzes the hub of this group lists, or null when the read fails (the caller then prints no count, or falls back as it documents). */
export function hubPublishedCount(groupId: number): Promise<number | null> {
  return getHubQuizzes(groupId, 'hub').then((list) => list.length, () => null);
}
