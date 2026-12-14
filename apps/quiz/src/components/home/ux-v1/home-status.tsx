'use client';

import { useEffect, useState } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { streakView } from '@/lib/ux-v1/a0/streak';

import { countdownClock, localResetLabel, todayLabel } from './home-clock';
import { useTodayPlayed } from './use-today-played';

import type { TodayGame } from './today-state';

/**
 * The status line of the kpopquiz.org home header (desktop, 761px and up; mockup section 4.4 A): the streak pill, the progress of today's
 * games and the countdown to the next ones. The server renders the first-visit state, which is also what a crawler reads: "Play today to start a
 * streak", "0 of N played today", "New games every day at 00:00 UTC". After mount the island swaps the countdown in (hh:mm:ss, tabular digits,
 * the width of 8 characters reserved, so the line never moves) and, for an account with a live streak of 2 days or more, the pill (the Passport's
 * profiles.daily_streak through useUxMe: no new key, nothing for a guest).
 */
export function HomeStatus({ games }: { games: TodayGame[] }): React.ReactElement {
  const me = useUxMe();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const view = me?.profile ? streakView(me.profile.daily_streak, me.profile.last_daily_date) : null;
  const days = view && view.days >= 2 ? view.days : 0;
  const total = games.length;
  const played = useTodayPlayed(games).length;
  return (
    <div className="kqh-status">
      <span className={`kqh-streak${days ? ' is-on' : ''}`}><Icon name="flame" />{days ? `${days}-day streak` : 'Play today to start a streak'}</span>
      <p className="kqh-prog">
        <span className="kqh-dots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < played ? 'is-on' : ''} />)}</span>
        <span className="ux-num">{played} of {total} played today</span>
      </p>
      <p className="kqh-reset ux-num">
        {now === null
          ? 'New games every day at 00:00 UTC'
          : <>New games in <b>{countdownClock(now)}</b> ({localResetLabel(now)} your time)</>}
      </p>
    </div>
  );
}

/** "Today" on the server, the fan's local date ("Mon, Dec 14") once mounted. */
export function LocalDate(): React.ReactElement {
  const [label, setLabel] = useState('Today');
  useEffect(() => { setLabel(todayLabel(Date.now())); }, []);
  return <>{label}</>;
}
