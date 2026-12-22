// DLE4: a made-up answer of dle_admin_stats (invented numbers, no player), for the tests and for the screenshots of the tab "Jeux du jour". Test code only.
import type { DleAnswer } from './admin-stats';

export const FIXTURE_DLE_ANSWER: DleAnswer = {
  from: '2026-03-04',
  to: '2026-03-10',
  game: null,
  totals: { players: 1290, wins: 934, give_ups: 217, unfinished: 139, win_rate: 72.4, signed_in: 318, guests: 972 },
  games: [
    {
      game: 'kpopdle-idol', players: 480, wins: 361, give_ups: 70, unfinished: 49, win_rate: 75.2, avg_guesses: 5.4, median_guesses: 5, first_try: 12,
      dist: [12, 20, 41, 58, 62, 50, 41, 28, 17, 32], signed_in: 140, guests: 340, median_solve_seconds: 215,
      hints: [{ key: 'fandom', after: 5, unlocked: 162, wins: 361, share: 44.9 }, { key: 'initial', after: 10, unlocked: 38, wins: 361, share: 10.5 }],
    },
    {
      game: 'otakudle', players: 520, wins: 360, give_ups: 100, unfinished: 60, win_rate: 69.2, avg_guesses: 7.9, median_guesses: 7, first_try: 3,
      dist: [3, 9, 22, 35, 48, 55, 52, 41, 30, 65], signed_in: 120, guests: 400, median_solve_seconds: 410,
      hints: [{ key: 'voice_actor_ja', after: 5, unlocked: 210, wins: 360, share: 58.3 }, { key: 'initial', after: 10, unlocked: 65, wins: 360, share: 18.1 }],
      steps: { players: 520, anime_found: 430, anime_found_rate: 82.7, avg_step1: 2.8, avg_step2: 4.6, give_ups_step1: 55, give_ups_step2: 45 },
    },
    {
      game: 'otakudle-one-piece', players: 250, wins: 184, give_ups: 40, unfinished: 26, win_rate: 73.6, avg_guesses: 6.1, median_guesses: 6, first_try: 5,
      dist: [5, 11, 25, 30, 32, 25, 20, 14, 8, 14], signed_in: 50, guests: 200, median_solve_seconds: 95,
      hints: [{ key: 'devil_fruit_name', after: 5, unlocked: 80, wins: 184, share: 43.5 }, { key: 'initial', after: 10, unlocked: 14, wins: 184, share: 7.6 }],
    },
    {
      game: 'otakudle-dragon-ball', players: 40, wins: 29, give_ups: 7, unfinished: 4, win_rate: 72.5, avg_guesses: 5.2, median_guesses: 5, first_try: 1,
      dist: [1, 2, 4, 5, 6, 4, 3, 2, 1, 1], signed_in: 8, guests: 32, median_solve_seconds: 120,
      hints: [
        { key: 'signature_technique', after: 5, unlocked: 11, wins: 29, share: 37.9 },
        { key: 'voice_actor_ja', after: 5, unlocked: 9, wins: 29, share: 31 },
        { key: 'initial', after: 10, unlocked: 2, wins: 29, share: 6.9 },
      ],
    },
  ],
  // Two days with plays in the period (the others had none): each day's buckets add up to its wins, and each figure of the days adds up to the period one of its game.
  days: [
    { date: '2026-03-10', game: 'kpopdle-idol', players: 211, wins: 158, give_ups: 31, unfinished: 22, win_rate: 74.9, avg_guesses: 5.3, median_guesses: 5, first_try: 5, signed_in: 61, guests: 150, median_solve_seconds: 205, dist: [5, 9, 18, 26, 27, 22, 18, 12, 7, 14], hints: [{ key: 'fandom', after: 5, unlocked: 70, wins: 158, share: 44.3 }, { key: 'initial', after: 10, unlocked: 16, wins: 158, share: 10.1 }] },
    { date: '2026-03-10', game: 'otakudle', players: 229, wins: 157, give_ups: 45, unfinished: 27, win_rate: 68.6, avg_guesses: 7.8, median_guesses: 7, first_try: 1, signed_in: 52, guests: 177, median_solve_seconds: 400, dist: [1, 4, 9, 15, 21, 24, 23, 18, 13, 29], hints: [{ key: 'voice_actor_ja', after: 5, unlocked: 91, wins: 157, share: 58 }, { key: 'initial', after: 10, unlocked: 28, wins: 157, share: 17.8 }], steps: { players: 229, anime_found: 193, anime_found_rate: 84.3, avg_step1: 2.7, avg_step2: 4.5, give_ups_step1: 24, give_ups_step2: 20 } },
    { date: '2026-03-10', game: 'otakudle-one-piece', players: 108, wins: 79, give_ups: 18, unfinished: 11, win_rate: 73.1, avg_guesses: 6, median_guesses: 6, first_try: 2, signed_in: 21, guests: 87, median_solve_seconds: 85, dist: [2, 4, 11, 13, 14, 11, 9, 6, 3, 6], hints: [{ key: 'devil_fruit_name', after: 5, unlocked: 34, wins: 79, share: 43 }, { key: 'initial', after: 10, unlocked: 6, wins: 79, share: 7.6 }] },
    { date: '2026-03-10', game: 'otakudle-dragon-ball', players: 11, wins: 7, give_ups: 3, unfinished: 1, win_rate: 63.6, avg_guesses: 5.1, median_guesses: 5, first_try: 0, signed_in: 2, guests: 9, median_solve_seconds: 110, dist: [0, 0, 1, 2, 2, 1, 1, 0, 0, 0], hints: [{ key: 'signature_technique', after: 5, unlocked: 2, wins: 7, share: 28.6 }, { key: 'voice_actor_ja', after: 5, unlocked: 2, wins: 7, share: 28.6 }, { key: 'initial', after: 10, unlocked: 0, wins: 7, share: 0 }] },
    { date: '2026-03-09', game: 'kpopdle-idol', players: 269, wins: 203, give_ups: 39, unfinished: 27, win_rate: 75.5, avg_guesses: 5.5, median_guesses: 5, first_try: 7, signed_in: 79, guests: 190, median_solve_seconds: 225, dist: [7, 11, 23, 32, 35, 28, 23, 16, 10, 18], hints: [{ key: 'fandom', after: 5, unlocked: 92, wins: 203, share: 45.3 }, { key: 'initial', after: 10, unlocked: 22, wins: 203, share: 10.8 }] },
    { date: '2026-03-09', game: 'otakudle', players: 291, wins: 203, give_ups: 55, unfinished: 33, win_rate: 69.8, avg_guesses: 8, median_guesses: 7, first_try: 2, signed_in: 68, guests: 223, median_solve_seconds: 420, dist: [2, 5, 13, 20, 27, 31, 29, 23, 17, 36], hints: [{ key: 'voice_actor_ja', after: 5, unlocked: 119, wins: 203, share: 58.6 }, { key: 'initial', after: 10, unlocked: 37, wins: 203, share: 18.2 }], steps: { players: 291, anime_found: 237, anime_found_rate: 81.4, avg_step1: 2.9, avg_step2: 4.7, give_ups_step1: 31, give_ups_step2: 25 } },
    { date: '2026-03-09', game: 'otakudle-one-piece', players: 142, wins: 105, give_ups: 22, unfinished: 15, win_rate: 73.9, avg_guesses: 6.2, median_guesses: 6, first_try: 3, signed_in: 29, guests: 113, median_solve_seconds: 105, dist: [3, 7, 14, 17, 18, 14, 11, 8, 5, 8], hints: [{ key: 'devil_fruit_name', after: 5, unlocked: 46, wins: 105, share: 43.8 }, { key: 'initial', after: 10, unlocked: 8, wins: 105, share: 7.6 }] },
    { date: '2026-03-09', game: 'otakudle-dragon-ball', players: 29, wins: 22, give_ups: 4, unfinished: 3, win_rate: 75.9, avg_guesses: 5.3, median_guesses: 5, first_try: 1, signed_in: 6, guests: 23, median_solve_seconds: 130, dist: [1, 2, 3, 3, 4, 3, 2, 2, 1, 1], hints: [{ key: 'signature_technique', after: 5, unlocked: 9, wins: 22, share: 40.9 }, { key: 'voice_actor_ja', after: 5, unlocked: 7, wins: 22, share: 31.8 }, { key: 'initial', after: 10, unlocked: 2, wins: 22, share: 9.1 }] },
  ],
};

/** What the database would answer for a game filter: only that game's card and day rows, and the totals of that card. The period is not cut (the invented figures cover the whole fixture range). */
export function fixtureForQuery(answer: DleAnswer, game: string | null): DleAnswer {
  if (game === null) return answer;
  const games = answer.games.filter((g) => g.game === game);
  const sum = (k: 'players' | 'wins' | 'give_ups' | 'unfinished' | 'signed_in' | 'guests'): number => games.reduce((n, g) => n + g[k], 0);
  const players = sum('players');
  const wins = sum('wins');
  return {
    ...answer,
    game,
    games,
    days: answer.days.filter((d) => d.game === game),
    totals: { players, wins, give_ups: sum('give_ups'), unfinished: sum('unfinished'), win_rate: players > 0 ? Math.round((1000 * wins) / players) / 10 : null, signed_in: sum('signed_in'), guests: sum('guests') },
  };
}
