'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_RHYTHM): what the phone lobby keeps on its first screen under the pack and "Open" (C1 #7, O1 #8): one timer line and the
// pack of the day (with the group pack when My group is set). The counters the phone lobby moves below, and the Full Art counter chip. On a desktop the lobby is as it
// was (the shelf holds the pack of the day), so these blocks are phone only (cards-rhythm.css). Nothing here counts down at the player: times are plain clock times.
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { kcPath } from '@/lib/cards/kc-paths';
import { localZone } from '@/lib/cards/local-time';
import { fullArtChip, fullArtLine, localWhen, nextRows } from '@/lib/cards/rhythm-view';
import { PARIS_TZ } from '@/lib/cards/rules';

import { useCards } from './cards-provider';

import type { LobbyUpgrade } from '@/lib/kpopcards/upgrade-contract';

import '@/styles/cards/cards-rhythm.css';

/** The browser's zone after the mount (the first render is the server's, so the HTML never differs). */
export function useLocalZone(): string | null {
  const [z, setZ] = useState<string | null>(null);
  useEffect(() => { setZ(localZone()); }, []);
  return z;
}

/** The Full Art counter, in the row of counters next to the Gold one (decision 4: the counter is visible, like the Gold guarantee). */
export function RhythmFullArtChip({ up }: { up: LobbyUpgrade | undefined }): React.ReactElement | null {
  const chip = fullArtChip(up?.fullArt);
  if (!chip) return null;
  return (
    <span className="ichip fa kcu-fa" data-testid="kcu-fa-chip">
      <span className="moon fa"><svg className="gem" viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-g-L" /></svg></span>
      <span className="ct"><b className="num">{chip.big}</b><small>{chip.small}</small></span>
    </span>
  );
}

export interface RhythmTodayProps {
  line: string;
  daily: { name: string } | null;
  dailyUsed: boolean;
  up: LobbyUpgrade | undefined;
  /** The end of the stack: "Your next packs" lists the packs, so this block keeps only the timer line. */
  timerOnly?: boolean;
}

/** The first screen of the phone lobby under the pack: one timer line, the pack of the day, the group pack. */
export function RhythmToday({ line, daily, dailyUsed, up, timerOnly = false }: RhythmTodayProps): React.ReactElement {
  const router = useRouter();
  const { now } = useCards({ clock: true });
  const zone = useLocalZone() ?? PARIS_TZ;
  const g = up?.myGroup ?? null;
  return (
    <section className="kcu-today" aria-label="Today" data-testid="kcu-today">
      <p className="kcu-timer" data-testid="kcu-timer-line">{line}</p>
      {timerOnly ? null : <ul className="kcu-rows">
        {daily ? (
          <li>
            <span className="kcu-tx"><b>Pack of the day</b><small>{daily.name}</small></span>
            {dailyUsed ? <span className="kcu-done">Opened today</span> : <button type="button" className="btn-outline sm" data-testid="kcu-daily-btn" onClick={() => router.push(kcPath.open('daily'))}>Open free</button>}
          </li>
        ) : null}
        {g ? (
          <li>
            <span className="kcu-tx"><b>{g.group.name} pack</b><small>{g.packReady ? 'Free today' : now !== null ? `Next one ${localWhen(Date.parse(g.nextAt), now, zone)}` : 'Opened today'}</small></span>
            {g.packReady ? <button type="button" className="btn-outline sm" data-testid="kcu-group-btn" onClick={() => router.push(kcPath.open('group'))}>Open free</button> : <span className="kcu-done">Opened today</span>}
          </li>
        ) : null}
      </ul>}
    </section>
  );
}

/** The counters the phone lobby moves under the fold (the chips of the stage are hidden there): the Gold and Full Art guarantees as plain lines. */
export function RhythmCounters({ goldLeft, up }: { goldLeft: number | null; up: LobbyUpgrade | undefined }): React.ReactElement | null {
  const fa = fullArtLine(up?.fullArt);
  if (goldLeft === null && !fa) return null;
  return (
    <ul className="kcu-counters" aria-label="Guarantees" data-testid="kcu-counters">
      {goldLeft !== null ? <li>{goldLeft <= 1 ? 'The next pack brings a sure Gold' : `Sure Gold in ${goldLeft} packs`}</li> : null}
      {fa ? <li>{fa}</li> : null}
    </ul>
  );
}

/** "Your next packs" (spec section B, O1 #1, C1 #9): the end of the stack is an appointment. The daily pack, the group pack, the next free pack, the full stack, the bonus. */
export function RhythmNext({ up }: { up: LobbyUpgrade | undefined }): React.ReactElement | null {
  const router = useRouter();
  const { now } = useCards({ clock: true });
  const zone = useLocalZone() ?? PARIS_TZ;
  if (!up || up.next.length === 0 || now === null) return null;
  const rows = nextRows(up.next, now, zone, up.myGroup?.group.name ?? null);
  return (
    <section className="kcu-next" aria-labelledby="kcu-next-h" data-testid="kcu-next">
      <div className="sec-head"><h2 className="h2" id="kcu-next-h">Your next packs</h2><span>In your time</span></div>
      <ul className="kcu-rows">
        {rows.map((r) => (
          <li key={r.key} data-kind={r.key} className={r.ready ? 'ready' : undefined}>
            <span className="kcu-tx"><b>{r.title}</b><small>{r.when}{r.packs > 1 ? ` · ${r.packs} packs` : ''}</small></span>
            {r.href ? <button type="button" className="btn-outline sm" onClick={() => router.push(kcPath.open(r.href as 'daily' | 'group' | 'bonus'))}>Open</button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
