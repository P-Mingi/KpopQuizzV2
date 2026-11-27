// SEO-2 A7-12: the quality floor of the quizzes of the anime site (A7-06 (a)): a quiz with fewer than QUIZ_MIN_QUESTIONS questions is noindex,follow and out of
// the sitemap. The page metadata and the sitemap share this one definition so they cannot disagree. The kpopquiz.org side of the same floor (A7-06) is a
// separate lot and a separate switch: nothing here is read on the kpop build.

/** The number of questions under which a quiz is thin (the publish floor of lib/quiz-validation.ts is 3). */
export const QUIZ_MIN_QUESTIONS = 5;

/** True when the quiz has fewer questions than the floor. */
export function belowQuizFloor(questionCount: number): boolean {
  return questionCount < QUIZ_MIN_QUESTIONS;
}
