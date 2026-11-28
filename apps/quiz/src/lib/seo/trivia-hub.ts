// SEO-2B, A6-16: the words of /trivia that are not its head (the head is in app/(site)/trivia/page.tsx). Pure module.

/**
 * SEO-2B, A6-16 (rulebook 3.1): the 40 to 60 word answer block, with the two counts of the list below and their month. An empty list (a failed
 * read) says what the page is without a number.
 */
export function triviaHubAnswer(groups: number, sourced: number, asOf: Date): string {
  const month = asOf.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const lead = groups > 0
    ? `This page lists the K-pop trivia pages of ${groups} ${groups === 1 ? 'group' : 'groups'} as of ${month}. ${sourced} of them ${sourced === 1 ? 'is a sourced question bank' : 'are sourced question banks'}, where each answer links to its source, such as Wikipedia, Billboard or the group's official site.`
    : 'This page lists the K-pop trivia pages of each group. The sourced question banks link each answer to its source, such as Wikipedia, Billboard or the group\'s official site.';
  return `${lead} The other pages gather fun facts from fan-made quizzes. Read the questions and answers, then test yourself in the group quiz.`;
}
