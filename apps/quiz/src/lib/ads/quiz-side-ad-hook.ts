// ADS-READY-1 part B: the two calls the quiz run makes (a quiz started, a quiz finished). With NEXT_PUBLIC_NET_QUIZ_SIDE_AD unset the constant below is false at
// build time, so the controller is never imported and the next build holds none of the test's code. Every call is fire and forget: it can never break a quiz.
export const SIDE_AD_BUILT = process.env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD === '1' || process.env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD === 'true';

/** A classic or relaxed run just started on /q/[slug] (the moment of analytics.gameStart). */
export function sideAdStart(quizId: string, mode: string): void {
  if (!SIDE_AD_BUILT) return;
  void import('./quiz-side-ad-client').then((m) => m.sideAdController().start({ quizId, mode })).catch(() => undefined);
}

/** A run just finished (the moment of analytics.gameComplete). */
export function sideAdComplete(quizId: string, mode: string): void {
  if (!SIDE_AD_BUILT || (mode !== 'classic' && mode !== 'relaxed')) return;
  void import('./quiz-side-ad-client').then((m) => m.sideAdController().complete({ quizId })).catch(() => undefined);
}
