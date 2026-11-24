'use client';

// The Stats tab (plan 6.5, 13.3): the space's own daily numbers (`cm_stats`) through `statsView` of lib/community/floors.ts. Under the floors it
// says the plan's sentence and shows no number. Lane D (CMD), U2.

import { useEffect, useState } from 'react';

import { statsView } from '@/lib/community/floors';
import type { StatsRowIn } from '@/lib/community/floors';

import { CARD, defaultApi, MUTED } from './mod-ui';

import type { ModApi } from './mod-ui';

export { STATS_FLOOR_SENTENCE as FLOOR_SENTENCE } from '@/lib/community/floors';

export interface StatsTabProps {
  spaceId?: number | undefined;
  memberCount?: number | undefined;
  postedToday?: number | undefined;
  lastMessageAt?: string | null | undefined;
  /** Rows the server page already read (tests, board states). */
  initial?: readonly StatsRowIn[] | undefined;
  api?: Pick<ModApi, 'spaceStats'> | undefined;
  nowMs?: number | undefined;
}

export function StatsTab({ spaceId, memberCount = 0, postedToday = 0, lastMessageAt = null, initial, api = defaultApi, nowMs }: StatsTabProps): React.ReactElement {
  const [rows, setRows] = useState<readonly StatsRowIn[]>(initial ?? []);
  useEffect(() => {
    if (initial || !spaceId) return;
    let live = true;
    void api.spaceStats(spaceId).then((r) => {
      // A moderator the RPC refuses (space admins and above read it) keeps the plan sentence.
      if (live && r.ok) setRows(r.data.rows);
    });
    return () => { live = false; };
  }, [api, initial, spaceId]);
  const v = statsView({ rows, memberCount, postedToday, lastMessageAt, nowMs: nowMs ?? Date.now() });
  return (
    <section aria-labelledby="mod-stats-h" className={`${CARD} p-5`} data-testid="mod-stats">
      <h2 id="mod-stats-h" className="text-[18px] font-semibold">This week</h2>
      {v.shown ? (
        <>
          <p className={`mt-1 text-[15px] ${MUTED}`}>{v.members}{v.postedToday ? ` · ${v.postedToday}` : ''}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {v.week.map((w) => <div key={w.label}><dt className={`text-[13px] ${MUTED}`}>{w.label}</dt><dd className="text-[20px] font-semibold">{w.value}</dd></div>)}
          </dl>
          {v.quiet ? <p className={`mt-2 text-[14px] ${MUTED}`}>{v.quiet}</p> : null}
        </>
      ) : (
        <p className={`mt-1 text-[15px] ${MUTED}`}>{v.sentence}</p>
      )}
    </section>
  );
}
