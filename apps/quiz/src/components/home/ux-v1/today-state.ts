// UX-2 B: which of today's three games this browser has played, from keys that already exist (lib/daily-played.ts) plus one new key for Kpopdle.
// Client only. The day is the UTC day, the same midnight as the games' rotation. Nothing here is sent to a server.

export type TodayGame = 'quiz' | 'song' | 'idol';

/** The three games in the order the page offers them: the hero is the first one not played yet. */
export const TODAY_ORDER: readonly TodayGame[] = ['quiz', 'song', 'idol'];

/** localStorage keys: the quiz and the song test are the games' own (daily-played.ts, kq_daily_<kind>_played = the UTC day); Kpopdle counts from the click (owner, 2026-12-14). */
export const TODAY_KEYS: Readonly<Record<TodayGame, string>> = {
  quiz: 'kq_daily_quiz_played',
  song: 'kq_daily_blindtest_played',
  idol: 'kq_daily_idol_open',
};

export const TODAY_EVENT = 'kq:today-changed';

export const utcToday = (now: number = Date.now()): string => new Date(now).toISOString().slice(0, 10);

/** The games played today on this device, in page order. Empty in private mode or when storage is blocked. */
export function readPlayedToday(games: readonly TodayGame[] = TODAY_ORDER, now: number = Date.now()): TodayGame[] {
  const day = utcToday(now);
  try {
    return games.filter((g) => window.localStorage.getItem(TODAY_KEYS[g]) === day);
  } catch {
    return [];
  }
}

/** The first game not played yet, or null when all are. */
export function heroOf(games: readonly TodayGame[], played: readonly TodayGame[]): TodayGame | null {
  return games.find((g) => !played.includes(g)) ?? null;
}

/** The fan opened Kpopdle: it counts as played from the click. */
export function markIdolOpened(now: number = Date.now()): void {
  try {
    window.localStorage.setItem(TODAY_KEYS.idol, utcToday(now));
    window.dispatchEvent(new Event(TODAY_EVENT));
  } catch {
    // storage blocked: the card just stays unplayed
  }
}
