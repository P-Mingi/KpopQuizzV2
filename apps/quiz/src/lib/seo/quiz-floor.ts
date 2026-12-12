// SEO-2 A7-12: the quality floor of the quizzes of the anime site (A7-06 (a)): a quiz with fewer than QUIZ_MIN_QUESTIONS questions is noindex,follow and out of
// the sitemap. It has no switch: it applies from the merge (the written reason of the PR body, reason (c), docs/o1/requests/SEO2.md). The page metadata
// and the sitemap share this one definition and read the same count (floorQuestionCount: the length of the questions, SEO-2 R1-G7), so they cannot
// disagree. The kpopquiz.org side of the same floor (A7-06) is a separate switch, NET_UGC_FLOOR (lib/seo/ugc-quality-floor.ts), which reads the
// same count; belowQuizFloor is not read on the kpop build.

/** The number of questions under which a quiz is thin (the publish floor of lib/quiz-validation.ts is 3). */
export const QUIZ_MIN_QUESTIONS = 5;

/** True when the quiz has fewer questions than the floor. */
export function belowQuizFloor(questionCount: number): boolean {
  return questionCount < QUIZ_MIN_QUESTIONS;
}

/**
 * The question count a floor reads, the same on the page and in the sitemap: the length of the questions column, which the creator edit route keeps
 * up to date, and only without it the question_count column, which it does not (app/api/quiz/[id]/route.ts sets questions only; a quiz edited from
 * 4 to 8 questions keeps 4 there).
 */
export function floorQuestionCount(questions: unknown, countColumn: number | null): number | null {
  return Array.isArray(questions) ? questions.length : countColumn;
}
