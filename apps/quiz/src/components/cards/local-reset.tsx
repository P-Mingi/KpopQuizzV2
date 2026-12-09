'use client';

// KpopCards: "at 01:00, your time" for the next Paris midnight, drawn after the mount. Before it (and on the server) it draws `fallback`, so a page
// that is server-rendered (the landing's steps) says the same thing in the HTML and on its first client render.
import { nextParisMidnight } from '@/lib/cards/rules';

import { useLocalWhen } from './use-local-time';

/** "Full again at 01:00, your time." style tail: `before` + time + `after`, or `fallback` until the clock is known. */
export function LocalReset({ before, after = ', your time', fallback = '' }: { before: string; after?: string; fallback?: string }): React.ReactElement {
  // The instant is read inside the hook's effect pass: on the server and in the first render nothing is shown.
  const when = useLocalWhen(typeof window === 'undefined' ? null : nextParisMidnight(Date.now()));
  return <>{when ? `${before}${when.time}${after}` : fallback}</>;
}
