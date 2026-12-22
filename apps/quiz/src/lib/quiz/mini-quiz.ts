// KQ-FIX-1 P4: short quizzes (under 5 questions) no longer lead the lists. The audit found the "top quiz" button of a
// group hub and the first rows of /quizzes "Most played" pointing at 3-question quizzes: a fan who wanted a real test
// got three questions. Now:
//   - the hub's "Play the top quiz" goes to the most played quiz of 7 or more questions (else the most played one);
//   - /quizzes "Most played" lists the quizzes under 5 questions after the others (lib/ux-v1/p2/filters.ts);
//   - a card of a quiz under 5 questions says "Mini quiz".
// The count is quizzes.question_count, the column every card already carries. Unknown (null or 0) is never "mini".
// Pure and unit tested (mini-quiz.test.ts).

/** Under this many questions a quiz is a "Mini quiz". Same number as the thin floor of lib/seo/ugc-quality-floor.ts. */
export const MINI_QUIZ_UNDER = 5;
/** The hub's top quiz needs at least this many questions, when the group has one. */
export const HUB_TOP_MIN_QUESTIONS = 7;

/** True for a known count of 1 to 4 questions. */
export function isMiniQuiz(questionCount: number | null | undefined): boolean {
  return typeof questionCount === 'number' && Number.isFinite(questionCount) && questionCount > 0 && questionCount < MINI_QUIZ_UNDER;
}

/**
 * The hub's top quiz: the first quiz of `mostPlayed` (already ordered by plays) with HUB_TOP_MIN_QUESTIONS questions or
 * more; else the first quiz of that list; else null.
 */
export function hubTopSlug(mostPlayed: readonly { slug: string; question_count?: number | null }[]): string | null {
  const full = mostPlayed.find((q) => typeof q.question_count === 'number' && q.question_count >= HUB_TOP_MIN_QUESTIONS);
  return full?.slug ?? mostPlayed[0]?.slug ?? null;
}

/** Comparator part: 0 for a full quiz, 1 for a mini quiz, so mini quizzes sort after the others. */
export function miniRank(questionCount: number | null | undefined): 0 | 1 {
  return isMiniQuiz(questionCount) ? 1 : 0;
}
