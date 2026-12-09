'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_RHYTHM): everything the rhythm adds under the stage of the lobby, in the order the phone reads it: today (one timer line and the
// packs of the day, phone only), the end of the stack ("Your next packs", "Play while you wait"), the welcome week, My group (pinned), the counters. The lobby draws
// this only when the flag is on and the player is signed in; with the flag off nothing of this file is in the page.
import { RhythmMyGroup } from './rhythm-group';
import { RhythmCounters, RhythmNext, RhythmToday } from './rhythm-today';
import { RhythmWait } from './rhythm-wait';
import { RhythmWelcome } from './rhythm-welcome';

import type { LobbyUpgrade } from '@/lib/kpopcards/upgrade-contract';

export interface RhythmBelowProps {
  up: LobbyUpgrade | undefined;
  line: string;
  daily: { name: string } | null;
  dailyUsed: boolean;
  goldLeft: number | null;
  /** The stack is empty: the end of the stack is an appointment. */
  endOfStack: boolean;
}

export function RhythmBelow({ up, line, daily, dailyUsed, goldLeft, endOfStack }: RhythmBelowProps): React.ReactElement {
  return (
    <div className="kcu-below" data-testid="kcu-below">
      <RhythmToday line={line} daily={daily} dailyUsed={dailyUsed} up={up} timerOnly={endOfStack} />
      {endOfStack ? <RhythmNext up={up} /> : null}
      {endOfStack ? <RhythmWait up={up} /> : null}
      <RhythmWelcome up={up} />
      <RhythmMyGroup up={up} />
      <RhythmCounters goldLeft={goldLeft} up={up} />
    </div>
  );
}
