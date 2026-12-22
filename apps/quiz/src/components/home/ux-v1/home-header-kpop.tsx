import { HomeStatus, LocalDate } from './islands';

import type { TodayGame } from './today-state';

/**
 * The header of the kpopquiz.org home (UX-2 section A, mockup FINAL-accueil.html 4.4 A and 4.5): an eyebrow (desktop), the one H1 "Play today's
 * K-pop quiz" (it keeps "K-pop quiz", the head term), a sub line and, from 761px, the status line of the day. Server component; the eyebrow date
 * and the status line are client islands that start from the first-visit text. `games` are the daily games the page offers (the quiz of the day, the song test, Kpopdle), for the count of the status line.
 */
const COUNT_WORD = ['', 'One', 'Two', 'Three'] as const;

/** "Three free games": the count is the games this render offers (the Kpopdle flag, a quiz of the day), never a typed number. */
export function gamesPhrase(n: number, adjective: 'free' | 'new'): string {
  const word = COUNT_WORD[n];
  if (!word) return `${adjective === 'free' ? 'Free' : 'New'} games`;
  return `${word} ${adjective} ${n === 1 ? 'game' : 'games'}`;
}

export function KpopHomeHeader({ games }: { games: TodayGame[] }): React.ReactElement {
  return (
    <header className="kqh-hero">
      <div className="kqh-hero-t">
        <p className="kqh-eye"><i aria-hidden="true" /><span><LocalDate /> · Free, no account needed</span></p>
        <h1 tabIndex={-1}>Play today&apos;s <em>K-pop quiz</em></h1>
        <p className="kqh-sub">
          <span className="kqh-sub-m">{`${gamesPhrase(games.length, 'free')} every day, no account needed.`}</span>
          <span className="kqh-sub-d">{`How well do you know your faves? ${gamesPhrase(games.length, 'new')} every day, the same for every fan.`}</span>
        </p>
      </div>
      <HomeStatus games={games} />
    </header>
  );
}
