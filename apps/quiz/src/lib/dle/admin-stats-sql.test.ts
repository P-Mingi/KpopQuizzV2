// Lane DLE4 (owner request of 2026-11-27: the daily games statistics in the admin). L43 (public.dle_admin_stats) on PGlite with the repo's dle harness: 019, 020 and L40, then seeded plays on FIXED dates
// (no clock: the dates are constants, so this test holds at any time of day). Proof: every count, the guess figures, the distribution, the signed-in split, the median time, the hints, the two-step figures of
// otakudle, the filters, the errors, the privacy of the answer, the grants, the Verify lines of the header, a second run that changes nothing, the rollback.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { rpcAs } from './game-fixture';
import { freshDb, failure, MIGRATIONS, one, rows } from './pglite-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const UP = 'L43-l1-dle-admin-stats.sql';
const DOWN = 'L43-l1-dle-admin-stats.rollback.sql';
const read = (f: string): string => readFileSync(path.join(MIGRATIONS, 'launch', f), 'utf8');
const D1 = '2026-03-10';
const D2 = '2026-03-11';
const D3 = '2026-03-12';
const U1 = '00000000-0000-4000-8000-0000000000a1';
const U2 = '00000000-0000-4000-8000-0000000000a2';
const U3 = '00000000-0000-4000-8000-0000000000a3';

interface Game {
  game: string; players: number; wins: number; give_ups: number; unfinished: number; win_rate: number | null; avg_guesses: number | null; median_guesses: number | null; first_try: number;
  dist: number[]; signed_in: number; guests: number; median_solve_seconds: number | null; hints: Hint[];
  steps?: Steps;
}
interface Hint { key: string; after: number; unlocked: number; wins: number; share: number | null }
interface Steps { players: number; anime_found: number; anime_found_rate: number | null; avg_step1: number | null; avg_step2: number | null; give_ups_step1: number; give_ups_step2: number }
interface Day {
  date: string; game: string; players: number; wins: number; give_ups: number; unfinished: number; win_rate: number; avg_guesses: number | null; median_guesses: number | null; first_try: number;
  signed_in: number; guests: number; median_solve_seconds: number | null; dist: number[]; hints: Hint[]; steps?: Steps;
}
interface Totals { players: number; wins: number; give_ups: number; unfinished: number; win_rate: number | null; signed_in: number; guests: number }
interface Answer { from: string | null; to: string | null; game: string | null; games: Game[]; days: Day[]; totals: Totals }

let db: PGlite;
let n = 0;
const arr = (ids: string[]): string => `array[${ids.map((i) => `'${i}'`).join(', ')}]::text[]`;
/** One play row. secs: the time between the first guess and the win. */
async function play(game: string, date: string, status: 'won' | 'given_up' | 'playing', guesses: string[], o: { user?: string; secs?: number } = {}): Promise<void> {
  n += 1;
  const finished = status === 'playing' ? 'null' : `'${date} 10:00:00+00'::timestamptz + interval '${o.secs ?? 5} seconds'`;
  await db.exec(`insert into public.dle_plays (game_id, play_date, token_hash, user_id, guesses, status, started_at, finished_at)
    values ('${game}', '${date}', md5('${n}a') || md5('${n}b'), ${o.user ? `'${o.user}'` : 'null'}, ${arr(guesses)}, '${status}', '${date} 10:00:00+00', ${finished})`);
}
const stats = (from: string | null, to: string | null, game: string | null = null): Promise<Answer> =>
  one<Answer>(db, 'select public.dle_admin_stats($1::date, $2::date, $3::text)', [from, to, game]);
const gameOf = (a: Answer, id: string): Game => a.games.find((g) => g.game === id)!;

async function verify(file: string): Promise<void> {
  const lines = read(file).split('\n').filter((l) => l.startsWith('-- Verify:'));
  expect(lines.length).toBeGreaterThanOrEqual(2);
  if (file === UP) expect(lines.length).toBeGreaterThanOrEqual(12);
  for (const line of lines) {
    const m = /^-- Verify: (select .*;)   expect (.*)$/.exec(line);
    expect(m, line).not.toBeNull();
    const r = await rows<Record<string, unknown>>(db, m![1]!.replace(/;$/, ''));
    expect(String(Object.values(r[0]!)[0]), m![1]).toBe(m![2]);
  }
}

beforeAll(async () => {
  db = await freshDb();
  await db.exec(read('L40-l1-dle-live-count-and-rank.sql'));
  await db.exec(`insert into auth.users (id) values ('${U1}'), ('${U2}'), ('${U3}')`);
  await db.exec(`
    insert into public.dle_games (id, universe, entity_kind, source_view, no_repeat_days, min_pool, hint_keys, hint_after, active)
    values ('otakudle', 'kpop', 'character', 'dle_src_anime_character', 120, 40, '{voice_actor_ja,initial}', '{5,10}', false);
    insert into public.dle_games (id, universe, entity_kind, source_view, epoch, no_repeat_days, min_pool, hint_keys, hint_after, active)
    values ('otakudle-one-piece', 'kpop', 'character', 'dle_src_otakudle_one_piece', '2026-01-01', 120, 40, '{devil_fruit_name,initial}', '{5,10}', true);
    insert into public.dle_entities (game_id, entity_id, name, attrs, hints, balance_key) values
      ('kpopdle-idol', 'k1', 'K One', '{}', '{"fandom":"f","initial":"i"}', null), ('kpopdle-idol', 'k2', 'K Two', '{}', '{}', null),
      ('otakudle', 'o-a1', 'A One', '{}', '{"voice_actor_ja":"v"}', 'alpha'), ('otakudle', 'o-a2', 'A Two', '{}', '{}', 'alpha'), ('otakudle', 'o-a3', 'A Three', '{}', '{}', 'alpha'),
      ('otakudle', 'o-b1', 'B One', '{}', '{}', 'beta'), ('otakudle', 'o-b2', 'B Two', '{}', '{}', 'beta'), ('otakudle', 'o-b3', 'B Three', '{}', '{}', 'beta');
    insert into public.dle_daily_stats (game_id, play_date, game_no, entity_id) values
      ('kpopdle-idol', '${D1}', 1, 'k1'), ('kpopdle-idol', '${D2}', 2, 'k1'), ('kpopdle-idol', '${D3}', 3, 'k1'),
      ('otakudle', '${D1}', 1, 'o-a1'), ('otakudle', '${D2}', 2, 'o-b1');
  `);
  // kpopdle-idol: D1 five plays, D2 three, D3 one.
  await play('kpopdle-idol', D1, 'won', ['k1'], { secs: 40 });
  await play('kpopdle-idol', D1, 'won', ['x1', 'x2', 'k1'], { user: U1, secs: 100 });
  await play('kpopdle-idol', D1, 'won', ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'k1'], { secs: 300 });
  await play('kpopdle-idol', D1, 'given_up', ['x1', 'x2', 'x3', 'x4']);
  await play('kpopdle-idol', D1, 'playing', ['x1', 'x2']);
  await play('kpopdle-idol', D2, 'won', ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9', 'x10', 'x11', 'k1'], { secs: 600 });
  await play('kpopdle-idol', D2, 'won', ['x1', 'k1'], { user: U2, secs: 20 });
  await play('kpopdle-idol', D2, 'given_up', ['x1']);
  await play('kpopdle-idol', D3, 'won', ['x1', 'x2', 'x3', 'x4', 'k1'], { secs: 60 });
  // otakudle: D1 target o-a1 (alpha), D2 target o-b1 (beta).
  await play('otakudle', D1, 'won', ['o-b1', 'o-a2', 'o-a1'], { secs: 90 });
  await play('otakudle', D1, 'won', ['o-a1'], { user: U3, secs: 10 });
  await play('otakudle', D1, 'given_up', ['o-b1', 'o-b2']);
  await play('otakudle', D1, 'given_up', ['o-b1', 'o-a2']);
  await play('otakudle', D1, 'playing', ['o-b1']);
  await play('otakudle', D1, 'won', ['o-b1', 'o-b2', 'o-b3', 'o-a2', 'o-a3', 'o-a1'], { secs: 400 });
  await play('otakudle', D2, 'won', ['o-a1', 'o-b1'], { secs: 30 });
});

describe('before L43', () => {
  it('the function is not there, and L43 stops with its own message on a database without L40', async () => {
    expect(await one<number>(db, `select count(*)::int from pg_proc where proname = 'dle_admin_stats'`)).toBe(0);
    const old = await freshDb();
    expect(await failure(old, read(UP))).toMatch(/L43: apply L40 first/);
  });
});

describe('after L43', () => {
  beforeAll(async () => { await db.exec(read(UP)); });

  it('kpopdle-idol: every count, the guess figures, the distribution, the split, the median time and the hints, all days', async () => {
    const g = gameOf(await stats(null, null), 'kpopdle-idol');
    expect(g).toMatchObject({ players: 9, wins: 6, give_ups: 2, unfinished: 1, win_rate: 66.7, first_try: 1, avg_guesses: 5, median_guesses: 4, signed_in: 2, guests: 7, median_solve_seconds: 80 });
    // wins in 1, 3, 7, 12, 2 and 5 guesses
    expect(g.dist).toEqual([1, 1, 1, 0, 1, 0, 1, 0, 0, 1]);
    // fandom (from 5 errors): the 7 and the 12 guesses; initial (from 10 errors): the 12 guesses
    expect(g.hints).toEqual([{ key: 'fandom', after: 5, unlocked: 2, wins: 6, share: 33.3 }, { key: 'initial', after: 10, unlocked: 1, wins: 6, share: 16.7 }]);
    expect(g.steps).toBeUndefined();
  });

  it('otakudle: the counts, the hints the answer has, and the two steps (anime found, step 1 and 2 guesses, give ups by step)', async () => {
    const g = gameOf(await stats(null, null), 'otakudle');
    expect(g).toMatchObject({ players: 7, wins: 4, give_ups: 2, unfinished: 1, win_rate: 57.1, first_try: 1, signed_in: 1, guests: 6 });
    // wins in 3, 1, 6 and 2 guesses: average 3, median 2.5; seconds 90, 10, 400, 30: median 60
    expect(g.avg_guesses).toBe(3);
    expect(g.median_guesses).toBe(2.5);
    expect(g.median_solve_seconds).toBe(60);
    expect(g.dist).toEqual([1, 1, 1, 0, 0, 1, 0, 0, 0, 0]);
    // voice_actor_ja (from 5 errors): only the 6 guesses win has it and the answer of that day has it; initial: no answer has it
    expect(g.hints).toEqual([{ key: 'voice_actor_ja', after: 5, unlocked: 1, wins: 4, share: 25 }, { key: 'initial', after: 10, unlocked: 0, wins: 4, share: 0 }]);
    // found the anime: the plays 1, 2, 4, 6 of D1 and the one of D2 (5 of 7); first right guess at 2, 1, 2, 4 and 2; guesses of the series 2, 1, 1, 3 and 1
    expect(g.steps).toEqual({ players: 7, anime_found: 5, anime_found_rate: 71.4, avg_step1: 2.2, avg_step2: 1.6, give_ups_step1: 1, give_ups_step2: 1 });
  });

  it('a game that is on and has no play is there with zeros and no rate', async () => {
    const g = gameOf(await stats(null, null), 'otakudle-one-piece');
    expect(g).toMatchObject({ players: 0, wins: 0, give_ups: 0, unfinished: 0, win_rate: null, avg_guesses: null, median_guesses: null, median_solve_seconds: null, first_try: 0, signed_in: 0, guests: 0 });
    expect(g.dist).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect((await stats(null, null)).games.map((x) => x.game)).toEqual(['kpopdle-idol', 'otakudle', 'otakudle-one-piece']);
  });

  it('the totals are the sum of the games, and the days are newest first with their own counts', async () => {
    const a = await stats(null, null);
    expect(a.totals).toEqual({ players: 16, wins: 10, give_ups: 4, unfinished: 2, win_rate: 62.5, signed_in: 3, guests: 13 });
    expect(a.days.map((d) => `${d.date} ${d.game}`)).toEqual([`${D3} kpopdle-idol`, `${D2} kpopdle-idol`, `${D2} otakudle`, `${D1} kpopdle-idol`, `${D1} otakudle`]);
    expect(a.days.find((d) => d.date === D1 && d.game === 'kpopdle-idol')).toEqual({ date: D1, game: 'kpopdle-idol', players: 5, wins: 3, give_ups: 1, unfinished: 1, win_rate: 60, avg_guesses: 3.7, median_guesses: 3, first_try: 1, signed_in: 1, guests: 4, median_solve_seconds: 100, dist: [1, 0, 1, 0, 0, 0, 1, 0, 0, 0], hints: [{ key: 'fandom', after: 5, unlocked: 1, wins: 3, share: 33.3 }, { key: 'initial', after: 10, unlocked: 0, wins: 3, share: 0 }] });
    expect(a.days.find((d) => d.date === D2 && d.game === 'kpopdle-idol')).toEqual({ date: D2, game: 'kpopdle-idol', players: 3, wins: 2, give_ups: 1, unfinished: 0, win_rate: 66.7, avg_guesses: 7, median_guesses: 7, first_try: 0, signed_in: 1, guests: 2, median_solve_seconds: 310, dist: [0, 1, 0, 0, 0, 0, 0, 0, 0, 1], hints: [{ key: 'fandom', after: 5, unlocked: 1, wins: 2, share: 50 }, { key: 'initial', after: 10, unlocked: 1, wins: 2, share: 50 }] });
    expect(a.days.find((d) => d.date === D3)).toMatchObject({ players: 1, wins: 1, win_rate: 100, avg_guesses: 5, median_guesses: 5, signed_in: 0, guests: 1, median_solve_seconds: 60 });
    expect(a.days.find((d) => d.date === D2 && d.game === 'otakudle')).toMatchObject({ players: 1, wins: 1, avg_guesses: 2, median_guesses: 2, guests: 1, median_solve_seconds: 30 });
  });

  it('every day carries its own distribution, hint shares and (otakudle only) two-step figures, exact on the seeded plays', async () => {
    const a = await stats(null, null);
    const day = (d: string, g: string): Day => a.days.find((x) => x.date === d && x.game === g)!;
    // kpopdle-idol D1: wins in 1, 3 and 7 guesses; fandom (from 5 errors) opened by the 7 guesses win only; initial (from 10) by none
    expect(day(D1, 'kpopdle-idol').dist).toEqual([1, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
    expect(day(D1, 'kpopdle-idol').hints).toEqual([{ key: 'fandom', after: 5, unlocked: 1, wins: 3, share: 33.3 }, { key: 'initial', after: 10, unlocked: 0, wins: 3, share: 0 }]);
    // D2: wins in 12 and 2 guesses (the 12 guesses win opens both hints)
    expect(day(D2, 'kpopdle-idol').dist).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(day(D2, 'kpopdle-idol').hints).toEqual([{ key: 'fandom', after: 5, unlocked: 1, wins: 2, share: 50 }, { key: 'initial', after: 10, unlocked: 1, wins: 2, share: 50 }]);
    // D3: one win in 5 guesses, 4 errors: no hint
    expect(day(D3, 'kpopdle-idol').dist).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
    expect(day(D3, 'kpopdle-idol').hints).toEqual([{ key: 'fandom', after: 5, unlocked: 0, wins: 1, share: 0 }, { key: 'initial', after: 10, unlocked: 0, wins: 1, share: 0 }]);
    expect(day(D1, 'kpopdle-idol').steps).toBeUndefined();
    // otakudle D1 (target alpha, with a voice actor): wins in 3, 1 and 6 guesses; only the 6 guesses win has 5 errors
    expect(day(D1, 'otakudle').dist).toEqual([1, 0, 1, 0, 0, 1, 0, 0, 0, 0]);
    expect(day(D1, 'otakudle').hints).toEqual([{ key: 'voice_actor_ja', after: 5, unlocked: 1, wins: 3, share: 33.3 }, { key: 'initial', after: 10, unlocked: 0, wins: 3, share: 0 }]);
    // found the anime in 4 of 6 plays, first right guess at 2, 1, 2 (given up) and 4; guesses of the series 2, 1, 1 and 3; one give up before the anime, one after
    expect(day(D1, 'otakudle').steps).toEqual({ players: 6, anime_found: 4, anime_found_rate: 66.7, avg_step1: 2.3, avg_step2: 1.8, give_ups_step1: 1, give_ups_step2: 1 });
    // otakudle D2 (target beta, no hint): one win in 2 guesses, the anime found at the second guess
    expect(day(D2, 'otakudle').dist).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(day(D2, 'otakudle').hints).toEqual([{ key: 'voice_actor_ja', after: 5, unlocked: 0, wins: 1, share: 0 }, { key: 'initial', after: 10, unlocked: 0, wins: 1, share: 0 }]);
    expect(day(D2, 'otakudle').steps).toEqual({ players: 1, anime_found: 1, anime_found_rate: 100, avg_step1: 2, avg_step2: 1, give_ups_step1: 0, give_ups_step2: 0 });
    // steps on the days of otakudle only
    expect(a.days.map((d) => 'steps' in d)).toEqual(a.days.map((d) => d.game === 'otakudle'));
  });

  it('the days add up to the period: buckets to wins, then counts, buckets, hints and steps to the game figures', async () => {
    const a = await stats(null, null);
    const sum = (x: number[]): number => x.reduce((p, q) => p + q, 0);
    for (const d of a.days) {
      expect(sum(d.dist), `${d.date} ${d.game}`).toBe(d.wins);
      expect(d.wins + d.give_ups + d.unfinished).toBe(d.players);
      for (const h of d.hints) expect(h.wins).toBe(d.wins);
    }
    for (const g of a.games) {
      const days = a.days.filter((d) => d.game === g.game);
      for (const k of ['players', 'wins', 'give_ups', 'unfinished', 'first_try', 'signed_in', 'guests'] as const) expect(sum(days.map((d) => d[k])), `${g.game} ${k}`).toBe(g[k]);
      expect(g.dist.map((_, i) => sum(days.map((d) => d.dist[i]!)))).toEqual(g.dist);
      g.hints.forEach((h, i) => {
        expect(days.every((d) => d.hints[i]!.key === h.key && d.hints[i]!.after === h.after), `${g.game} ${h.key}`).toBe(true);
        expect(sum(days.map((d) => d.hints[i]!.unlocked))).toBe(h.unlocked);
      });
      if (g.steps) {
        for (const k of ['players', 'anime_found', 'give_ups_step1', 'give_ups_step2'] as const) expect(sum(days.map((d) => d.steps![k])), `${g.game} ${k}`).toBe(g.steps[k]);
      }
    }
    // a one-day window gives the day's figures, and a game filter keeps only that game's days with their detail
    const one = await stats(D1, D1, 'otakudle');
    expect(one.days).toHaveLength(1);
    expect(one.days[0]!.dist).toEqual(one.games[0]!.dist);
    expect(one.days[0]!.steps).toEqual(one.games[0]!.steps);
    expect(one.days[0]!.hints).toEqual(one.games[0]!.hints);
  });

  it('the period and the game filters (both bounds inclusive)', async () => {
    const a = await stats(D2, D3);
    expect(a.totals).toMatchObject({ players: 5, wins: 4, give_ups: 1, unfinished: 0 });
    expect(a.from).toBe(D2);
    expect(a.to).toBe(D3);
    const d1 = await stats(D1, D1);
    expect(d1.totals.players).toBe(11);
    expect(gameOf(d1, 'otakudle').players).toBe(6);
    const one1 = await stats(null, null, 'otakudle');
    expect(one1.games.map((x) => x.game)).toEqual(['otakudle']);
    expect(one1.totals.players).toBe(7);
    expect(one1.days.every((d) => d.game === 'otakudle')).toBe(true);
    const from = await stats(D3, null);
    expect(from.totals.players).toBe(1);
    const none = await stats('2026-04-01', '2026-04-02');
    expect(none.totals).toEqual({ players: 0, wins: 0, give_ups: 0, unfinished: 0, win_rate: null, signed_in: 0, guests: 0 });
    expect(none.days).toEqual([]);
    expect(none.games.map((x) => x.game)).toEqual(['otakudle-one-piece']);
  });

  it('a bad period or an unknown game is an error', async () => {
    expect(await failure(db, `select public.dle_admin_stats('${D3}'::date, '${D1}'::date, null)`)).toMatch(/from is after to/);
    expect(await failure(db, `select public.dle_admin_stats(null, null, 'nope')`)).toMatch(/unknown game nope/);
  });

  it('the answer holds no user id, token, hash or address', async () => {
    const text = JSON.stringify(await stats(null, null));
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/);
    expect(text).not.toMatch(/[0-9a-f]{32}/);
    for (const u of [U1, U2, U3]) expect(text).not.toContain(u);
    expect(Object.keys(await stats(null, null)).sort()).toEqual(['days', 'from', 'game', 'games', 'to', 'totals']);
  });

  it('the browser roles are refused and the service role is allowed', async () => {
    const anon = await rpcAs(db, 'dle_admin_stats', { p_from: null, p_to: null, p_game: null });
    expect(anon.error?.message).toMatch(/permission denied/);
    const authed = await rpcAs(db, 'dle_admin_stats', { p_from: null, p_to: null, p_game: null }, { sub: U1 });
    expect(authed.error?.message).toMatch(/permission denied/);
    await db.exec('set role service_role');
    try {
      expect((await stats(null, null)).totals.players).toBe(16);
    } finally {
      await db.exec('reset role');
    }
  });

  it('the Verify lines of the header hold', async () => {
    await verify(UP);
  });

  it('a second run changes nothing', async () => {
    const snap = async (): Promise<string> => JSON.stringify([
      await rows(db, `select proname, prosrc, proacl::text from pg_proc where proname = 'dle_admin_stats'`),
      await rows(db, 'select to_jsonb(p) as row from public.dle_plays p order by p.id'),
      await stats(null, null),
    ]);
    const first = await snap();
    await db.exec(read(UP));
    expect(await snap()).toBe(first);
  });

  it('the rollback drops the function and nothing else; its Verify lines hold; a second run changes nothing; the file applies again after it', async () => {
    const plays = await one<number>(db, 'select count(*)::int from public.dle_plays');
    await db.exec(read(DOWN));
    expect(await one<number>(db, `select count(*)::int from pg_proc where proname = 'dle_admin_stats'`)).toBe(0);
    expect(await one<number>(db, 'select count(*)::int from public.dle_plays')).toBe(plays);
    await verify(DOWN);
    await db.exec(read(DOWN));
    expect(await one<number>(db, `select count(*)::int from pg_proc where proname = 'dle_admin_stats'`)).toBe(0);
    await db.exec(read(UP));
    expect((await stats(null, null)).totals.players).toBe(16);
  });
});

describe('the files', () => {
  it.each([[UP, 'o1l43'], [DOWN, 'o1l43r']])('%s is one DO block with no temp table, no bare UPDATE or DELETE and no dash', (file, tag) => {
    const sql = read(file);
    const outer = `$${tag}$`;
    const code = sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
    expect(code.startsWith(`do ${outer}\nbegin`)).toBe(true);
    expect(code.endsWith(`end ${outer};`)).toBe(true);
    expect(code.split(outer).length).toBe(3);
    expect(sql).not.toMatch(/\bcreate\s+(local\s+|global\s+)?temp(orary)?\b/i);
    expect(sql).not.toMatch(/^set\s+(lock_timeout|client_min_messages|statement_timeout|search_path|role|session)\b/im);
    expect(sql).toMatch(/perform set_config\('lock_timeout', '5s', true\);/);
    expect(sql).toMatch(/-- o1-transaction: single, ONE DO block/);
    for (const stmt of sql.split(';')) {
      const s = stmt.replace(/--.*$/gm, '');
      expect(s, 'no UPDATE').not.toMatch(/\bupdate\s+public\./i);
      expect(s, 'no DELETE').not.toMatch(/\bdelete\s+from\b/i);
      expect(s, 'no INSERT').not.toMatch(/\binsert\s+into\b/i);
    }
    expect(sql).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`));
    for (const k of ['What', 'Why', 'Rows', 'WHEN']) expect(sql).toMatch(new RegExp(`^-- ${k}:`, 'm'));
    if (file === UP) {
      expect(sql).toMatch(/^-- Undo:/m);
      expect(sql).toMatch(/security definer/);
      expect(sql).toMatch(/set search_path = public, pg_temp/);
      expect(sql).toMatch(/revoke all on function public\.dle_admin_stats\(date, date, text\) from public, anon, authenticated;/);
      expect(sql).toMatch(/grant execute on function public\.dle_admin_stats\(date, date, text\) to service_role;/);
    }
  });
});
