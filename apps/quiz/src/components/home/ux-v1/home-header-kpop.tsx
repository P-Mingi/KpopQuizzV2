import { HomeStatus, LocalDate } from './islands';

import type { TodayGame } from './today-state';

/**
 * The header of the kpopquiz.org home (UX-2 section A, mockup FINAL-accueil.html 4.4 A and 4.5): an eyebrow (desktop), the one H1 "Play today's
 * K-pop quiz" (it keeps "K-pop quiz", the head term), a sub line and, from 761px, the status line of the day. Server component; the eyebrow date
 * and the status line are client islands that start from the first-visit text. `games` are the daily games the page offers (the quiz of the day, the song test, Kpopdle), for the count of the status line.
 */
export function KpopHomeHeader({ games }: { games: TodayGame[] }): React.ReactElement {
  return (
    <header className="kqh-hero">
      <div className="kqh-hero-t">
        <p className="kqh-eye"><i aria-hidden="true" /><span><LocalDate /> · Free, no account needed</span></p>
        <h1 tabIndex={-1}>Play today&apos;s <em>K-pop quiz</em></h1>
        <p className="kqh-sub">
          <span className="kqh-sub-m">Three free games every day, no account needed.</span>
          <span className="kqh-sub-d">How well do you know your faves? Three new games every day, the same for every fan.</span>
        </p>
      </div>
      <HomeStatus games={games} />
    </header>
  );
}
