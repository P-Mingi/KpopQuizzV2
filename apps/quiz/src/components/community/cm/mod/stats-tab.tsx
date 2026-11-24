'use client';

// The Stats tab (plan 6.5): the exact numbers of cm_stats through a pure view model with the floors of 13.3. The floors module (lane C,
// lib/community/floors.ts) does not exist yet, and no route gives a moderator the numbers, so the tab says the plan's floor sentence
// until a request of docs/o1/requests/CMD-ui.md (U2, request 4) is answered. Lane D (CMD), U2.

import { CARD, MUTED } from './mod-ui';

export const FLOOR_SENTENCE = 'Numbers will show here when there is enough activity.';

export function StatsTab(): React.ReactElement {
  return (
    <section aria-labelledby="mod-stats-h" className={`${CARD} p-5`} data-testid="mod-stats">
      <h2 id="mod-stats-h" className="text-[18px] font-semibold">This week</h2>
      <p className={`mt-1 text-[15px] ${MUTED}`}>{FLOOR_SENTENCE}</p>
    </section>
  );
}
