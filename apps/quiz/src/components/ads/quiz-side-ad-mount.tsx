'use client';

// ADS-READY-1 part B: mounted by the quiz run. Renders nothing until the controller says this quiz owns the ad rail (the 2nd quiz of the visit, the ad arm)
// AND the run has left the page before Start (so the rail never shows in the 720 px page column), then loads the rail. Flag off at build: never rendered by
// the run, and the rail code is not in the build.
import { Suspense, lazy, useEffect, useSyncExternalStore } from 'react';

import { clearRail, getRail, subscribeRail } from '@/lib/ads/quiz-side-ad-store';

import type { RailPhase } from '@/lib/ads/quiz-side-ad';

// Read here as a literal (not imported) so the build folds it and drops the import() below when the flag is unset.
const BUILT = process.env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD === '1' || process.env.NEXT_PUBLIC_NET_QUIZ_SIDE_AD === 'true';
const Rail = BUILT ? lazy(() => import('./quiz-side-rail')) : null;
const none = (): null => null;

export function QuizSideAdMount({ quizId, phase }: { quizId: string; phase: RailPhase }): React.ReactElement | null {
  const rail = useSyncExternalStore(subscribeRail, getRail, none);
  // The page leaves (client navigation, Back): the rail it owned goes with it, so a later visit to this quiz (resume, daily, challenge, Back) never finds it.
  useEffect(() => () => { clearRail(quizId); }, [quizId]);
  // Nothing on the intro page (the 720 px page column, and after Quit or Play again): the rail belongs to a running quiz.
  if (!Rail || !rail || rail.quizId !== quizId || phase === 'intro') return null;
  return <Suspense fallback={null}><Rail region={rail.region} phase={phase} /></Suspense>;
}
