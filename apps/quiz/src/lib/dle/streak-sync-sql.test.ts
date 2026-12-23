// STREAK-SYNC (owner decision of 2026-12-23): L58 (public.dle_my_days, public.dle_claim_device) on PGlite with the repo's dle harness (018, 019, 020).
// The clock is fixed (PGlite now() follows Date): the plays are on fixed dates and the file's 23:50 to 00:30 UTC window is tested on purpose, so this test holds
// at any hour. Proof: the grants, the Verify lines, the caller's own days only, the universe filter, the 400-day window, the claim of a device's guest plays,
// an account play never replaced, a device shared by two accounts, the errors, a second run, the window, the rollback.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { rpcAs } from './game-fixture';
import { freshDb, MIGRATIONS, one, rows } from './pglite-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const UP = 'L58-l1-dle-streak-sync.sql';
const DOWN = 'L58-l1-dle-streak-sync.rollback.sql';
const read = (f: string): string => readFileSync(path.join(MIGRATIONS, 'launch', f), 'utf8');
const NOON = new Date('2026-03-20T12:00:00Z');
const U1 = '00000000-0000-4000-8000-0000000000b1';
const U2 = '00000000-0000-4000-8000-0000000000b2';
const TOKEN = 'device-token-shared-0001';
const OTHER = 'device-token-other-00002';
const hash = (t: string): string => createHash('sha256').update(t, 'utf8').digest('hex');

interface Day { game: string; date: string; won: boolean; guesses: number }

let db: PGlite;
let n = 0;
/** One play row; `token` null gives a token nobody holds. */
async function play(game: string, date: string, status: 'won' | 'given_up' | 'playing', guesses: number, o: { user?: string; token?: string } = {}): Promise<void> {
  n += 1;
  const g = `array[${Array.from({ length: guesses }, (_, i) => `'e${i}'`).join(', ')}]::text[]`;
  await db.exec(`insert into public.dle_plays (game_id, play_date, token_hash, user_id, guesses, status, started_at, finished_at)
    values ('${game}', '${date}', '${o.token ? hash(o.token) : hash(`nobody-${n}-xxxxxxxxxxxx`)}', ${o.user ? `'${o.user}'` : 'null'}, ${guesses ? g : "'{}'"}, '${status}',
    '${date} 10:00:00+00', ${status === 'playing' ? 'null' : `'${date} 10:05:00+00'`})`);
}
const owner = (game: string, date: string, token: string): Promise<string | null> =>
  one<string | null>(db, `select user_id::text from public.dle_plays where game_id = $1 and play_date = $2 and token_hash = $3`, [game, date, hash(token)]);

async function verify(file: string): Promise<void> {
  const lines = read(file).split('\n').filter((l) => l.startsWith('-- Verify:'));
  expect(lines.length).toBeGreaterThanOrEqual(file === UP ? 7 : 2);
  for (const line of lines) {
    const m = /^-- Verify: (select .*;)   expect (.*)$/.exec(line);
    expect(m, line).not.toBeNull();
    const r = await rows<Record<string, unknown>>(db, m![1]!.replace(/;$/, ''));
    expect(String(Object.values(r[0]!)[0]), m![1]).toBe(m![2]);
  }
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  db = await freshDb();
  await db.exec(`insert into auth.users (id) values ('${U1}'), ('${U2}');
    insert into public.sites values ('anime', 'bunnyverse.org/anime', 'OtakuQuiz', 'world', 'live', 2);
    insert into public.dle_games (id, universe, entity_kind, source_view, no_repeat_days, min_pool, hint_keys, hint_after, active)
    values ('otakudle-x', 'anime', 'character', 'dle_src_anime_character', 120, 40, '{}', '{}', false);`);
  await db.exec(read(UP));
});

afterAll(async () => {
  await db.close();
  vi.useRealTimers();
});

describe('L58: the file', () => {
  it('is ONE DO block with its window guard, and its Verify lines hold', async () => {
    const code = read(UP).split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
    expect(code.startsWith('do $o1l58$')).toBe(true);
    expect(code.endsWith('end $o1l58$;')).toBe(true);
    expect(code.split('$o1l58$').length).toBe(3);
    expect(code).toContain("time '23:50'");
    expect(code).toContain("time '00:30'");
    await verify(UP);
  });

  it('a browser signed out cannot run either function; the authenticated role can', async () => {
    expect((await rpcAs(db, 'dle_my_days', { p_universe: null })).error?.message).toMatch(/permission denied/);
    expect((await rpcAs(db, 'dle_claim_device', { p_token: TOKEN })).error?.message).toMatch(/permission denied/);
    expect((await rpcAs(db, 'dle_my_days', { p_universe: null }, { sub: U1 })).error).toBeNull();
  });
});

describe('dle_my_days', () => {
  beforeAll(async () => {
    await play('kpopdle-idol', '2026-03-18', 'won', 3, { user: U1 });
    await play('kpopdle-idol', '2026-03-19', 'given_up', 6, { user: U1 });
    await play('kpopdle-idol', '2026-03-20', 'playing', 2, { user: U1 });
    await play('otakudle-x', '2026-03-19', 'won', 1, { user: U1 });
    await play('kpopdle-idol', '2025-02-01', 'won', 2, { user: U1 }); // more than 400 days before 2026-03-20
    await play('kpopdle-idol', '2026-03-17', 'won', 4, { user: U2 });
    await play('kpopdle-idol', '2026-03-16', 'won', 5); // a guest play nobody claimed
  });

  it('gives the finished plays of the caller only, ordered, within 400 days, with no id', async () => {
    const r = await rpcAs(db, 'dle_my_days', { p_universe: null }, { sub: U1 });
    expect(r.error).toBeNull();
    expect(r.data as Day[]).toEqual([
      { game: 'kpopdle-idol', date: '2026-03-18', won: true, guesses: 3 },
      { game: 'kpopdle-idol', date: '2026-03-19', won: false, guesses: 6 },
      { game: 'otakudle-x', date: '2026-03-19', won: true, guesses: 1 },
    ]);
    expect(JSON.stringify(r.data)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it('keeps the games of one universe', async () => {
    expect(((await rpcAs(db, 'dle_my_days', { p_universe: 'anime' }, { sub: U1 })).data as Day[]).map((d) => d.game)).toEqual(['otakudle-x']);
    expect(((await rpcAs(db, 'dle_my_days', { p_universe: 'kpop' }, { sub: U1 })).data as Day[]).map((d) => d.date)).toEqual(['2026-03-18', '2026-03-19']);
    expect((await rpcAs(db, 'dle_my_days', { p_universe: null }, { sub: U2 })).data).toEqual([{ game: 'kpopdle-idol', date: '2026-03-17', won: true, guesses: 4 }]);
  });
});

describe('dle_claim_device', () => {
  beforeAll(async () => {
    // The device of TOKEN: three guest plays. U1 already has its own play of kpopdle-idol on 2026-03-12 (from another device).
    await play('kpopdle-idol', '2026-03-10', 'won', 2, { token: TOKEN });
    await play('kpopdle-idol', '2026-03-11', 'given_up', 7, { token: TOKEN });
    await play('kpopdle-idol', '2026-03-12', 'won', 9, { token: TOKEN });
    await play('kpopdle-idol', '2026-03-12', 'won', 1, { user: U1, token: OTHER });
  });

  it('refuses a signed-out caller and a bad token, and changes nothing', async () => {
    const before = await one<number>(db, `select count(*)::int from public.dle_plays where user_id is not null`);
    await db.exec('grant execute on function public.dle_claim_device(text) to anon');
    expect((await rpcAs(db, 'dle_claim_device', { p_token: TOKEN })).error?.message).toContain('dle_not_signed_in');
    await db.exec('revoke execute on function public.dle_claim_device(text) from anon');
    expect((await rpcAs(db, 'dle_claim_device', { p_token: 'short' }, { sub: U1 })).error?.message).toContain('dle_bad_token');
    expect((await rpcAs(db, 'dle_claim_device', { p_token: null }, { sub: U1 })).error?.message).toContain('dle_bad_token');
    expect(await one<number>(db, `select count(*)::int from public.dle_plays where user_id is not null`)).toBe(before);
  });

  it('gives the guest plays of the device to the account, never over a play of the account', async () => {
    const r = await rpcAs(db, 'dle_claim_device', { p_token: TOKEN }, { sub: U1 });
    expect(r.error).toBeNull();
    expect(r.data).toEqual({ claimed: 2 });
    expect(await owner('kpopdle-idol', '2026-03-10', TOKEN)).toBe(U1);
    expect(await owner('kpopdle-idol', '2026-03-11', TOKEN)).toBe(U1);
    // The account's own play of 2026-03-12 stays the account's (1 guess); the device play of that day stays a guest play.
    expect(await owner('kpopdle-idol', '2026-03-12', TOKEN)).toBeNull();
    expect(await owner('kpopdle-idol', '2026-03-12', OTHER)).toBe(U1);
    const days = (await rpcAs(db, 'dle_my_days', { p_universe: 'kpop' }, { sub: U1 })).data as Day[];
    expect(days.filter((d) => d.date === '2026-03-12')).toEqual([{ game: 'kpopdle-idol', date: '2026-03-12', won: true, guesses: 1 }]);
    expect(days.map((d) => d.date)).toEqual(['2026-03-10', '2026-03-11', '2026-03-12', '2026-03-18', '2026-03-19']);
  });

  it('a second claim gives nothing more', async () => {
    expect((await rpcAs(db, 'dle_claim_device', { p_token: TOKEN }, { sub: U1 })).data).toEqual({ claimed: 0 });
  });

  it('a device shared by two accounts: the second account gets dle_token_taken and nothing of the first one, nor of the device', async () => {
    await play('kpopdle-idol', '2026-03-13', 'won', 3, { token: TOKEN }); // a new guest play on the shared device
    const r = await rpcAs(db, 'dle_claim_device', { p_token: TOKEN }, { sub: U2 });
    expect(r.error?.message).toContain('dle_token_taken');
    expect(await owner('kpopdle-idol', '2026-03-10', TOKEN)).toBe(U1);
    expect(await owner('kpopdle-idol', '2026-03-13', TOKEN)).toBeNull();
    expect(((await rpcAs(db, 'dle_my_days', { p_universe: null }, { sub: U2 })).data as Day[]).map((d) => d.date)).toEqual(['2026-03-17']);
    // The first account still claims its device.
    expect((await rpcAs(db, 'dle_claim_device', { p_token: TOKEN }, { sub: U1 })).data).toEqual({ claimed: 1 });
  });

  it('counts each call in the rate table of the address', async () => {
    const before = await one<number>(db, `select coalesce(sum(calls), 0)::int from public.dle_rate`);
    await rpcAs(db, 'dle_my_days', { p_universe: null }, { sub: U1, ip: '203.0.113.9' });
    await rpcAs(db, 'dle_claim_device', { p_token: TOKEN }, { sub: U1, ip: '203.0.113.9' });
    expect(await one<number>(db, `select coalesce(sum(calls), 0)::int from public.dle_rate`)).toBe(before + 2);
  });
});

describe('L58: a second run, the rollback, the window', () => {
  it('a second run changes nothing', async () => {
    const plays = `select md5(string_agg(to_jsonb(p)::text, ',' order by id)) from public.dle_plays p`;
    const before = await one<string>(db, plays);
    await db.exec(read(UP));
    expect(await one<string>(db, plays)).toBe(before);
    await verify(UP);
  });

  it('the rollback drops both functions, keeps the plays, and the file applies again', async () => {
    const plays = `select md5(string_agg(to_jsonb(p)::text, ',' order by id)) from public.dle_plays p`;
    const before = await one<string>(db, plays);
    await db.exec(read(DOWN));
    await verify(DOWN);
    expect(await one<string>(db, plays)).toBe(before);
    await db.exec(read(DOWN));
    await db.exec(read(UP));
    await verify(UP);
  });

  it('both files refuse to run between 23:50 and 00:30 UTC', async () => {
    const late = await freshDb();
    try {
      vi.setSystemTime(new Date('2026-03-20T23:55:00Z'));
      await expect(late.exec(read(UP))).rejects.toThrow(/refused between 23:50 and 00:30 UTC/);
      vi.setSystemTime(new Date('2026-03-21T00:10:00Z'));
      await expect(late.exec(read(UP))).rejects.toThrow(/refused between 23:50 and 00:30 UTC/);
      await expect(late.exec(read(DOWN))).rejects.toThrow(/refused between 23:50 and 00:30 UTC/);
      vi.setSystemTime(new Date('2026-03-21T00:31:00Z'));
      await late.exec(read(UP));
      expect(await one<number>(late, `select count(*)::int from pg_proc where proname in ('dle_my_days', 'dle_claim_device')`)).toBe(2);
    } finally {
      await late.close();
    }
  });
});
