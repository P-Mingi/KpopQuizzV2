// COUTS-1: docs/pending-migrations/couts-1/002-admin-daily-stats-counted.sql and 001-name-all-last-row.sql on PGlite, over a stand-in of
// the source tables of AD1-socle.sql (the real AD1 file is applied first). Proof: the counted function writes the same rows as the AD1
// one when it is given yesterday's real count, uses the given count instead of the plays table for those days, refuses a bad call, keeps
// the grants of AD1, the Verify lines of each header hold, a second run changes nothing, the window 23:50 to 00:30 UTC is refused, and
// each rollback undoes its file. PGlite reads the time from Date (memory: pglite-clock-follows-date), so every database is opened and
// closed under one fixed clock.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const sql = (f: string): string => readFileSync(path.join(REPO, 'docs/pending-migrations', f), 'utf8');
const AD1 = sql('admin/AD1-socle.sql');
const UP = sql('couts-1/002-admin-daily-stats-counted.sql');
const DOWN = sql('couts-1/002-admin-daily-stats-counted.rollback.sql');
const NAME_UP = sql('couts-1/001-name-all-last-row.sql');
const NAME_DOWN = sql('couts-1/001-name-all-last-row.rollback.sql');

const NOON = new Date('2026-12-20T12:00:00Z');
const TODAY = '2026-12-20';
const YESTERDAY = '2026-12-19';
const K1 = '00000000-0000-4000-8000-000000000001';
const K2 = '00000000-0000-4000-8000-000000000002';
const A1 = '00000000-0000-4000-8000-000000000003';
const GONE = '00000000-0000-4000-8000-0000000000ff';

const BASE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create table public.sites (id text primary key);
insert into public.sites values ('kpop'), ('anime');
create table public.profiles (id uuid primary key, created_at timestamptz not null default now());
create table public.quizzes (id uuid primary key, site_id text not null, status text not null, created_at timestamptz not null);
create table public.plays (id bigserial primary key, quiz_id uuid not null, created_at timestamptz not null);
create table public.bt_runs (site_id text not null, created_at timestamptz not null, completed boolean not null, is_test boolean not null, user_agent_class text not null);
create table public.dle_games (id text primary key, universe text not null);
create table public.dle_daily_stats (game_id text not null, play_date date not null, plays integer not null);
create table public.duel_votes (created_at timestamptz not null, voter_hash text not null);
create table public.cards_packs (opened_at timestamptz not null);
create table public.name_all_member_results (id bigserial primary key, group_id integer not null);
insert into public.quizzes values ('${K1}', 'kpop', 'published', '${YESTERDAY} 08:00+00'), ('${K2}', 'kpop', 'published', '${TODAY} 01:00+00'),
  ('${A1}', 'anime', 'published', '${YESTERDAY} 09:00+00');
insert into public.profiles values ('00000000-0000-4000-8000-0000000000a1', '${YESTERDAY} 10:00+00');
insert into public.dle_games values ('kpopdle', 'kpop');
insert into public.dle_daily_stats values ('kpopdle', '${YESTERDAY}', 7), ('kpopdle', '${TODAY}', 3);
insert into public.duel_votes values ('${YESTERDAY} 10:00+00', 'h1'), ('${YESTERDAY} 11:00+00', 'h1'), ('${TODAY} 02:00+00', 'h2');
insert into public.cards_packs values ('${YESTERDAY} 12:00+00');
insert into public.bt_runs values ('kpop', '${YESTERDAY} 13:00+00', true, false, 'human'), ('kpop', '${YESTERDAY} 14:00+00', false, false, 'bot');
-- Yesterday: 3 kpop, 2 anime, 1 of a quiz that is gone (the join leaves it out), and the edges of the UTC day. Today: 2 kpop.
insert into public.plays (quiz_id, created_at) values
  ('${K1}', '${YESTERDAY} 00:00:00+00'), ('${K1}', '${YESTERDAY} 12:00+00'), ('${K2}', '${YESTERDAY} 23:59:59.999+00'),
  ('${A1}', '${YESTERDAY} 05:00+00'), ('${A1}', '${YESTERDAY} 06:00+00'), ('${GONE}', '${YESTERDAY} 07:00+00'),
  ('${K1}', '2026-12-18 23:59:59.999+00'), ('${K1}', '${TODAY} 00:00:00+00'), ('${K2}', '${TODAY} 11:00+00');
`;

let db: PGlite | null = null;

/** A database under a fixed clock: AD1 applied, and 002 too unless told otherwise. */
async function open(at: Date = NOON, withUp = true): Promise<PGlite> {
  vi.useFakeTimers({ toFake: ['Date'], now: at });
  db = new PGlite();
  await db.exec(BASE);
  await db.exec(AD1);
  if (withUp) await db.exec(UP);
  return db;
}

afterEach(async () => {
  // Close before the clock goes back (memory: pglite-clock-follows-date).
  if (db) await db.close();
  db = null;
  vi.useRealTimers();
});

const fails = async (d: PGlite, text: string, params: unknown[] = []): Promise<string | null> => {
  try {
    if (params.length) await d.query(text, params);
    else await d.exec(text);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};
const value = async (d: PGlite, text: string, params: unknown[] = []): Promise<unknown> => Object.values((await d.query<Record<string, unknown>>(text, params)).rows[0] ?? {})[0];
const stored = async (d: PGlite): Promise<Array<{ day: string; site_id: string; metric: string; value: number }>> =>
  (await d.query<{ day: string; site_id: string; metric: string; value: number }>(
    `select day::text as day, site_id, metric, value::int as value from public.admin_daily_stats where day >= $1::date order by 1, 2, 3`, [YESTERDAY])).rows;
const counted = (d: PGlite, given: unknown, countedTo = YESTERDAY): Promise<unknown> =>
  value(d, 'select public.admin_refresh_daily_stats_counted($1::date, $2::date, $3::date, $4::jsonb)', [YESTERDAY, TODAY, countedTo, JSON.stringify(given)]);

async function verify(d: PGlite, file: string): Promise<void> {
  const lines = file.split('\n').filter((l) => l.startsWith('-- Verify:'));
  expect(lines.length).toBeGreaterThanOrEqual(1);
  for (const line of lines) {
    const m = /^-- Verify: (select .*;)   expect (.*)$/.exec(line);
    expect(m, line).not.toBeNull();
    expect(String(await value(d, m![1]!)), line).toBe(m![2] === 't' ? 'true' : m![2]);
  }
}

describe('002: the counted nightly figures', () => {
  it('writes the same rows as AD1 when it is given the real count of yesterday', async () => {
    const d = await open();
    await d.query('select public.admin_refresh_daily_stats($1::date, $2::date)', [YESTERDAY, TODAY]);
    const byAd1 = await stored(d);
    await d.exec('truncate public.admin_daily_stats');
    expect(await counted(d, { [YESTERDAY]: { kpop: 3, anime: 2 } })).toBe(2 * (2 * 5 + 4));
    expect(await stored(d)).toEqual(byAd1);
    expect(byAd1.filter((r) => r.metric === 'quiz_plays')).toEqual([
      { day: YESTERDAY, site_id: 'anime', metric: 'quiz_plays', value: 2 }, { day: YESTERDAY, site_id: 'kpop', metric: 'quiz_plays', value: 3 },
      { day: TODAY, site_id: 'anime', metric: 'quiz_plays', value: 0 }, { day: TODAY, site_id: 'kpop', metric: 'quiz_plays', value: 2 },
    ]);
  });

  it('takes the given count for the counted days and reads plays for the other days only', async () => {
    const d = await open();
    await counted(d, { [YESTERDAY]: { kpop: 40, unknown: 5 } });
    const plays = (await stored(d)).filter((r) => r.metric === 'quiz_plays').map((r) => [r.day, r.site_id, r.value]);
    // anime is not given: 0 for that day, not its plays. A site the sites table does not hold is left out. Today still counts plays.
    expect(plays).toEqual([[YESTERDAY, 'anime', 0], [YESTERDAY, 'kpop', 40], [TODAY, 'anime', 0], [TODAY, 'kpop', 2]]);
    await counted(d, { [YESTERDAY]: { kpop: 3 }, [TODAY]: { kpop: 9 } }, TODAY);
    expect((await stored(d)).find((r) => r.day === TODAY && r.site_id === 'kpop' && r.metric === 'quiz_plays')?.value).toBe(9);
  });

  it('refuses a bad call and writes nothing', async () => {
    const d = await open();
    await d.exec('truncate public.admin_daily_stats');
    const bad: Array<[unknown, string]> = [
      [{}, 'every day'],
      [{ [TODAY]: { kpop: 1 } }, 'outside'],
      [{ [YESTERDAY]: { kpop: 1 }, '2026-12-10': { kpop: 1 } }, 'outside'],
      [{ [YESTERDAY]: 3 }, 'outside'],
      [{ nope: { kpop: 1 } }, 'outside'],
      [{ [YESTERDAY]: { kpop: -1 } }, 'whole number'],
      [{ [YESTERDAY]: { kpop: 1.5 } }, 'whole number'],
      [{ [YESTERDAY]: { kpop: '3' } }, 'whole number'],
      [[1], 'object of days'],
    ];
    for (const [given, why] of bad) expect(await fails(d, 'select public.admin_refresh_daily_stats_counted($1::date, $2::date, $3::date, $4::jsonb)', [YESTERDAY, TODAY, YESTERDAY, JSON.stringify(given)]), JSON.stringify(given)).toContain(why);
    expect(await fails(d, 'select public.admin_refresh_daily_stats_counted($1::date, $2::date, $3::date, $4::jsonb)', [YESTERDAY, TODAY, '2026-12-21', '{}'])).toContain('counted_to');
    expect(await fails(d, 'select public.admin_refresh_daily_stats_counted($1::date, $2::date, $3::date, $4::jsonb)', [TODAY, YESTERDAY, TODAY, '{}'])).toContain('93 days');
    expect(await value(d, 'select count(*)::int from public.admin_daily_stats')).toBe(0);
  });

  it('is for the service key only, its Verify lines hold, and a second run changes nothing', async () => {
    const d = await open();
    await verify(d, UP);
    expect(await fails(d, UP)).toContain('already exists');
    expect(await value(d, `select prosecdef from pg_proc where oid = to_regprocedure('public.admin_refresh_daily_stats_counted(date, date, date, jsonb)')`)).toBe(true);
  });

  it('is refused without AD1 and between 23:50 and 00:30 UTC', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOON });
    db = new PGlite();
    await db.exec(BASE);
    expect(await fails(db, UP)).toContain('AD1-socle.sql is not applied');
    await db.close();
    db = null;
    vi.useRealTimers();
    // AD1 itself is refused in that window: it is applied at noon, then the clock only moves forward.
    const late = await open(NOON, false);
    vi.setSystemTime(new Date('2026-12-20T23:55:00Z'));
    expect(await fails(late, UP)).toContain('refused between 23:50 and 00:30');
    expect(await value(late, `select to_regprocedure('public.admin_refresh_daily_stats_counted(date, date, date, jsonb)') is null`)).toBe(true);
  });

  it('the rollback drops the function only, and refuses when there is nothing to undo', async () => {
    const d = await open();
    const rows = await value(d, 'select count(*)::int from public.admin_daily_stats');
    await d.exec(DOWN);
    await verify(d, DOWN);
    expect(await value(d, 'select count(*)::int from public.admin_daily_stats')).toBe(rows);
    expect(await fails(d, DOWN)).toContain('nothing was changed');
  });
});

describe('001: the Name them all index', () => {
  it('builds the index, its Verify lines hold, a second run is refused, the rollback drops it', async () => {
    const d = await open(NOON, false);
    await d.exec(NAME_UP);
    await verify(d, NAME_UP);
    expect(await fails(d, NAME_UP)).toContain('already exists');
    await d.exec(NAME_DOWN);
    await verify(d, NAME_DOWN);
    expect(await fails(d, NAME_DOWN)).toContain('nothing was changed');
  });

  it('is refused between 23:50 and 00:30 UTC', async () => {
    const d = await open(NOON, false);
    vi.setSystemTime(new Date('2026-12-21T00:10:00Z'));
    expect(await fails(d, NAME_UP)).toContain('refused between 23:50 and 00:30');
  });
});
