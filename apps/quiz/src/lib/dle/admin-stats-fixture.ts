// DLE4: a made-up answer of dle_admin_stats (invented numbers, no player), for the tests and for the screenshots of the tab "Jeux du jour". Test code only.
import type { DleAnswer } from './admin-stats';

export const FIXTURE_DLE_ANSWER: DleAnswer = {
  from: '2026-03-04',
  to: '2026-03-10',
  game: null,
  totals: { players: 1250, wins: 905, give_ups: 210, unfinished: 135, win_rate: 72.4, signed_in: 310, guests: 940 },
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
      game: 'otakudle-dragon-ball', players: 0, wins: 0, give_ups: 0, unfinished: 0, win_rate: null, avg_guesses: null, median_guesses: null, first_try: 0,
      dist: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], signed_in: 0, guests: 0, median_solve_seconds: null,
      hints: [{ key: 'initial', after: 10, unlocked: 0, wins: 0, share: null }],
    },
  ],
  days: [
    { date: '2026-03-10', game: 'kpopdle-idol', players: 70, wins: 52, give_ups: 10, unfinished: 8, win_rate: 74.3, avg_guesses: 5.2, first_try: 2 },
    { date: '2026-03-10', game: 'otakudle', players: 75, wins: 50, give_ups: 15, unfinished: 10, win_rate: 66.7, avg_guesses: 8, first_try: 0 },
    { date: '2026-03-10', game: 'otakudle-one-piece', players: 36, wins: 27, give_ups: 5, unfinished: 4, win_rate: 75, avg_guesses: 6, first_try: 1 },
    { date: '2026-03-09', game: 'kpopdle-idol', players: 66, wins: 50, give_ups: 9, unfinished: 7, win_rate: 75.8, avg_guesses: 5.5, first_try: 1 },
    { date: '2026-03-09', game: 'otakudle', players: 74, wins: 51, give_ups: 14, unfinished: 9, win_rate: 68.9, avg_guesses: 7.8, first_try: 1 },
  ],
};
