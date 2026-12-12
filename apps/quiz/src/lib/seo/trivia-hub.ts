// SEO-2B, A6-16: the words of /trivia that are not its head (the head is in app/(site)/trivia/page.tsx). Pure module.

import { atLeast } from '@/lib/stats/site-stats';

/**
 * SEO-2B, A6-16 (rulebook 3.1): the 40 to 60 word answer block, with the two counts of the list below and their month. An empty list (a failed
 * read) says what the page is without a number. Both counts go through atLeast, the shared rounding (A6-16, rulebook 4.2, check S2B-ADV-12);
 * the singular or plural form reads the raw value.
 */
export function triviaHubAnswer(groups: number, sourced: number, asOf: Date): string {
  const month = asOf.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const source = 'such as Wikipedia, Billboard or the group\'s official site';
  const close = 'Read the questions and answers, then test yourself in the group quiz.';
  if (groups <= 0) return `This page lists the K-pop trivia pages of each group. The sourced question banks link each answer to its source, ${source}. The other pages gather fun facts from fan-made quizzes. ${close}`;
  const lead = `This page lists the K-pop trivia pages of ${atLeast(groups)} ${groups === 1 ? 'group' : 'groups'} as of ${month}.`;
  // Each sentence is true of the list it reads: no "other pages" when every page is sourced, no sourced bank when none is.
  if (sourced >= groups) return `${lead} ${groups === 1 ? 'It is a sourced question bank' : 'Each one is a sourced question bank'}, where every answer links to its source, ${source}. ${close}`;
  if (sourced <= 0) return `${lead} They gather fun facts from fan-made quizzes about each group. Sourced question banks, where every answer links to its source, ${source}, are added group by group. ${close}`;
  return `${lead} ${atLeast(sourced)} of them ${sourced === 1 ? 'is a sourced question bank' : 'are sourced question banks'}, where each answer links to its source, ${source}. The other pages gather fun facts from fan-made quizzes. ${close}`;
}
