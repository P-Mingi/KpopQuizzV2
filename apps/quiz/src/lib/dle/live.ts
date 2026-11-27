// Lane DLE2-A: the live numbers of a daily game page (the plays of the day in the meta line, the rank of a win), from L40 (dle_day.players_today, dle_plays.solve_rank). Pure, no I/O.
// Owner rule of 2026-11-27: the numbers show from the 1st player (the floor of 10 of 2026-11-25 is gone). A missing number (L40 not applied yet) is hidden, and a shown number is always a real one.
import { formatCount } from './copy';

import type { DleLocale } from './types';

/** From this many players the count and the rank show. */
export const LIVE_FLOOR = 1;
/** The count of the meta line is read again this often while the tab is visible. */
export const LIVE_REFRESH_MS = 60_000;

/** The players of the day when they may be shown, else null (absent, not a number, or under the floor). */
export function shownPlayers(n: unknown): number | null {
  return typeof n === 'number' && Number.isFinite(n) && n >= LIVE_FLOOR ? Math.floor(n) : null;
}

/** The rank when it may be shown: a whole number from 1 up to the players of the day, and the players pass the floor. */
export function shownRank(rank: unknown, players: unknown): number | null {
  const p = shownPlayers(players);
  if (p === null || typeof rank !== 'number' || !Number.isInteger(rank) || rank < 1 || rank > p) return null;
  return rank;
}

/** 1er, 2e, 3e in French; 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st in English. */
export function ordinal(n: number, locale: DleLocale): string {
  if (locale === 'fr') return n === 1 ? '1er' : `${n}e`;
  const r100 = n % 100;
  if (r100 >= 11 && r100 <= 13) return `${n}th`;
  const r = n % 10;
  return `${n}${r === 1 ? 'st' : r === 2 ? 'nd' : r === 3 ? 'rd' : 'th'}`;
}

export interface LiveCopy {
  /** "1 234 joueurs aujourd’hui" */
  readonly playersToday: (n: number) => string;
  /** "prochain dans", before the clock */
  readonly nextShort: string;
  /** "Hier : ", before the name of yesterday's answer */
  readonly yesterdayShort: string;
  /** From the rank of the win (solve_rank), the finders before the player: "3 joueurs ont trouvé Mikasa avant toi aujourd’hui". */
  readonly rankLine: (name: string, rank: number) => string;
  /** "sur 1 234 joueurs" */
  readonly outOf: (n: number) => string;
}

const WORDS: Readonly<Record<DleLocale, LiveCopy>> = {
  en: {
    playersToday: (n) => `${formatCount(n, 'en')}\u00A0${n === 1 ? 'player' : 'players'} today`,
    nextShort: 'next in',
    yesterdayShort: 'Yesterday: ',
    rankLine: (name, rank) => {
      const k = rank - 1;
      if (k <= 0) return `You are the first to find ${name} today`;
      return k === 1 ? `1\u00A0player found ${name} before you today` : `${formatCount(k, 'en')}\u00A0players found ${name} before you today`;
    },
    outOf: (n) => `out\u00A0of\u00A0${formatCount(n, 'en')}\u00A0${n === 1 ? 'player' : 'players'}`,
  },
  fr: {
    playersToday: (n) => `${formatCount(n, 'fr')}\u00A0${n === 1 ? 'joueur' : 'joueurs'} aujourd’hui`,
    nextShort: 'prochain dans',
    yesterdayShort: 'Hier : ',
    rankLine: (name, rank) => {
      const k = rank - 1;
      if (k <= 0) return `Tu es le premier à trouver ${name} aujourd’hui`;
      return k === 1 ? `1\u00A0joueur a trouvé ${name} avant toi aujourd’hui` : `${formatCount(k, 'fr')}\u00A0joueurs ont trouvé ${name} avant toi aujourd’hui`;
    },
    outOf: (n) => `sur\u00A0${formatCount(n, 'fr')}\u00A0${n === 1 ? 'joueur' : 'joueurs'}`,
  },
};

export const liveCopy = (locale: DleLocale): LiveCopy => WORDS[locale];
