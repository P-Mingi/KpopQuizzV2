// KpopCards CARDS-WEEK1: proofs of 129-push-zone.sql (quiet hours in the player's own zone) and 130-ranking-optout.sql ("Show me in the Everyone ranking")
// on PGlite, with their rollbacks. The files are never applied anywhere else.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

import { CARDS_SQL, SCHEMA_FILES, failure, freshCardsDb, one, readCardsSql, rows } from './sql-harness';
import { coreDb, newUser, own } from '../kpopcards/sql-fixture';

import type { PGlite } from '@electric-sql/pglite';

const md5Of = (db: PGlite, sig: string): Promise<string> =>
  one<string>(db, `select md5(regexp_replace(prosrc, '[ \\t\\n\\r\\f\\v]+', ' ', 'g')) from pg_proc where oid = to_regprocedure('${sig}')`);
const PICK = 'public.cards_push_pick(timestamptz, integer)';
const RANK = 'public.cards_ranking(uuid, text, integer)';

describe('129 and 130 files are one DO block, with Verify lines and no dash', () => {
  it.each([['129-push-zone.sql', 'c129'], ['129-push-zone.rollback.sql', 'c129r'], ['130-ranking-optout.sql', 'c130'], ['130-ranking-optout.rollback.sql', 'c130r']])('%s', (file, tag) => {
    const sql = readFileSync(path.join(CARDS_SQL, file), 'utf8');
    const outer = `$${tag}$`;
    const code = sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
    expect(code.startsWith(`do ${outer}`)).toBe(true);
    expect(code.endsWith(`end ${outer};`)).toBe(true);
    expect(code.split(outer).length).toBe(3);
    expect(sql).not.toMatch(/\bcreate\s+(local\s+|global\s+)?temp(orary)?\b/i);
    expect(sql).toMatch(/perform set_config\('lock_timeout', '5s', true\);/);
    expect(sql).toMatch(/-- o1-transaction: single, ONE DO block/);
    expect(sql).toMatch(/^-- Verify: /m);
    expect(sql).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`));
    expect(code).not.toMatch(/\b(award_xp|xp_total|streak|random\(\)|setseed)\b/i);
    expect(code).not.toMatch(/\bcards_open\b/);
  });
});

describe('129: the quiet hours and the day are the zone of the subscription', () => {
  const U1 = '11111111-1111-1111-1111-111111111111';
  const E = 'https://fcm.googleapis.com/fcm/send/1';
  const setup = async (): Promise<PGlite> => {
    const db = await freshCardsDb([...SCHEMA_FILES, '108-push.sql']);
    await db.exec(`insert into auth.users values ('${U1}')`);
    await db.query(`insert into public.cards_wallets (user_id, stock, anchor, paris_day) values ($1, 4, '2026-11-13T04:30:00Z'::timestamptz, '2026-11-13'::date)`, [U1]);
    await db.query('select public.cards_push_upsert($1, $2, $3, $4, $5::timestamptz)', [U1, E, 'p', 'a', '2026-11-13T05:00:00Z']);
    return db;
  };
  /** A pack was opened at `anchor` (stock 4): 10 minutes a pack, so three hours later the stack is full again. */
  const spent = (db: PGlite, anchor: string): Promise<unknown> => db.query('update public.cards_wallets set stock = 4, anchor = $1::timestamptz', [anchor]);
  const pick = (db: PGlite, at: string) => rows(db, 'select * from public.cards_push_pick($1::timestamptz, 100)', [at]);

  it('108 body md5 is the one the file expects, then 129 replaces it, and a second run changes nothing', async () => {
    const db = await setup();
    const before = await md5Of(db, PICK);
    const src = readCardsSql('129-push-zone.sql');
    expect(src).toContain(before);
    await db.exec(src);
    const after = await md5Of(db, PICK);
    expect(after).not.toBe(before);
    expect(src).toContain(after);
    await db.exec(src);
    expect(await md5Of(db, PICK)).toBe(after);
  });

  it('a subscription without a zone keeps Paris (08:00 to 22:00), exactly as 108', async () => {
    const db = await setup();
    await db.exec(readCardsSql('129-push-zone.sql'));
    await spent(db, '2026-11-13T03:00:00Z');
    expect(await pick(db, '2026-11-13T06:30:00Z')).toHaveLength(0); // Paris 07:30
    expect(await pick(db, '2026-11-13T07:30:00Z')).toHaveLength(1); // Paris 08:30
    await spent(db, '2026-11-13T18:00:00Z');
    expect(await pick(db, '2026-11-13T21:30:00Z')).toHaveLength(0); // Paris 22:30, and the day is already used
  });

  it('a Los Angeles player is reminded in the Los Angeles day, never in the Los Angeles night, once a day', async () => {
    const db = await setup();
    await db.exec(readCardsSql('129-push-zone.sql'));
    expect(await one(db, 'select public.cards_push_set_zone($1, $2, $3)', [U1, E, 'America/Los_Angeles'])).toBe(true);
    await spent(db, '2026-11-13T05:00:00Z');
    expect(await pick(db, '2026-11-13T09:00:00Z')).toHaveLength(0); // Paris 10:00 but Los Angeles 01:00: quiet
    await spent(db, '2026-11-13T14:00:00Z');
    expect(await pick(db, '2026-11-13T17:30:00Z')).toHaveLength(1); // Los Angeles 09:30
    expect(await one(db, 'select last_sent_day::text from public.cards_push_subs')).toBe('2026-11-13');
    await spent(db, '2026-11-13T16:00:00Z');
    expect(await pick(db, '2026-11-13T19:30:00Z')).toHaveLength(0); // same Los Angeles day: at most one
    await spent(db, '2026-11-14T14:00:00Z');
    expect(await pick(db, '2026-11-14T17:30:00Z')).toHaveLength(1); // next Los Angeles day
  });

  it('a name PostgreSQL does not know is refused, a stranger endpoint changes nothing, the browser roles cannot run it', async () => {
    const db = await setup();
    await db.exec(readCardsSql('129-push-zone.sql'));
    expect(await one(db, 'select public.cards_push_set_zone($1, $2, $3)', [U1, E, 'Mars/Olympus'])).toBe(false);
    expect(await one(db, 'select public.cards_push_set_zone($1, $2, $3)', [U1, 'https://fcm.googleapis.com/fcm/send/other', 'Asia/Tokyo'])).toBe(false);
    expect(await one(db, 'select count(*) from public.cards_push_subs where tz is not null')).toBe(0);
    expect(await one(db, "select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.proname in ('cards_push_set_zone', 'cards_push_pick')")).toBe(false);
  });

  it('the rollback puts the body of 108 back byte for byte, drops the column and the function, and is idempotent', async () => {
    const db = await setup();
    const before = await md5Of(db, PICK);
    await db.exec(readCardsSql('129-push-zone.sql'));
    await db.exec(readCardsSql('129-push-zone.rollback.sql'));
    expect(await md5Of(db, PICK)).toBe(before);
    expect(await one(db, "select count(*) from information_schema.columns where table_name = 'cards_push_subs' and column_name = 'tz'")).toBe(0);
    expect(await one(db, "select count(*) from pg_proc where proname = 'cards_push_set_zone'")).toBe(0);
    await db.exec(readCardsSql('129-push-zone.rollback.sql'));
  });

  it('refuses without 108 or with a changed cards_push_pick', async () => {
    const db = await setup();
    await db.exec(`create or replace function public.cards_push_pick(p_now timestamptz default now(), p_limit integer default 100) returns table (id uuid, user_id uuid, endpoint text) language sql as $x$ select null::uuid, null::uuid, null::text where false $x$;`);
    expect(await failure(db, 'select 1', [])).toBeNull();
    let msg: string | null = null;
    try { await db.exec(readCardsSql('129-push-zone.sql')); } catch (e) { msg = (e as Error).message; }
    expect(msg).toMatch(/not the body of 108/);
  });
});

describe('130: "Show me in the Everyone ranking"', () => {
  const PROFILES = 'create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade, username text unique not null);';
  const setup = async (): Promise<{ db: PGlite; a: string; b: string }> => {
    const db = await coreDb();
    await db.exec(PROFILES);
    await db.exec(readCardsSql('112-social.sql'));
    await db.exec(readCardsSql('113-moment.sql'));
    await db.exec(readCardsSql('124-photoless-owned.sql'));
    const a = await newUser(db);
    const b = await newUser(db);
    await db.query('insert into public.profiles values ($1, $2), ($3, $4)', [a, 'alice', b, 'bobby']);
    await own(db, a, [1, 2, 3]);
    await own(db, b, [4, 6, 7]);
    return { db, a, b };
  };
  const names = async (db: PGlite, u: string, scope: string): Promise<string[]> =>
    (await one<Array<{ nickname: string }>>(db, 'select public.cards_ranking($1::uuid, $2, 50)', [u, scope])).map((r) => r.nickname);

  it('everyone reads true by default, the 124 body md5 matches, a second run changes nothing', async () => {
    const { db, a } = await setup();
    const before = await md5Of(db, RANK);
    const src = readCardsSql('130-ranking-optout.sql');
    expect(src).toContain(before);
    await db.exec(src);
    const after = await md5Of(db, RANK);
    expect(src).toContain(after);
    await db.exec(src);
    expect(await md5Of(db, RANK)).toBe(after);
    expect(await one(db, 'select public.cards_ranking_pref_get($1::uuid)', [a])).toBe(true);
    expect((await names(db, a, 'all')).sort()).toEqual(['alice', 'bobby']);
  });

  it('a player who switches it off leaves the Everyone board but stays in the friends board, and can switch it on again', async () => {
    const { db, a, b } = await setup();
    await db.exec(readCardsSql('130-ranking-optout.sql'));
    expect(await one(db, 'select public.cards_ranking_pref_set($1::uuid, false, now())', [b])).toBe(false);
    expect(await one(db, 'select public.cards_ranking_pref_get($1::uuid)', [b])).toBe(false);
    expect(await names(db, a, 'all')).toEqual(['alice']);
    await db.exec(`insert into public.cards_friends (user_id, friend_id) values ('${a}', '${b}'), ('${b}', '${a}')`);
    expect((await names(db, a, 'friends')).sort()).toEqual(['alice', 'bobby']);
    // the 107 prefs are untouched: sound, vibration, theme keep their defaults
    expect(await one(db, "select (public.cards_prefs_get($1::uuid)) ->> 'theme'", [b])).toBe('all');
    await one(db, 'select public.cards_ranking_pref_set($1::uuid, true, now())', [b]);
    expect((await names(db, a, 'all')).sort()).toEqual(['alice', 'bobby']);
  });

  it('browser roles cannot run the new functions; a null choice is refused', async () => {
    const { db, a } = await setup();
    await db.exec(readCardsSql('130-ranking-optout.sql'));
    expect(await one(db, "select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.proname in ('cards_ranking_pref_get', 'cards_ranking_pref_set', 'cards_ranking')")).toBe(false);
    expect(await failure(db, 'select public.cards_ranking_pref_set($1::uuid, null, now())', [a])).toMatch(/cards: pref/);
  });

  it('the rollback gives the body of 124 back byte for byte, drops the column and the functions, and is idempotent', async () => {
    const { db } = await setup();
    const before = await md5Of(db, RANK);
    await db.exec(readCardsSql('130-ranking-optout.sql'));
    await db.exec(readCardsSql('130-ranking-optout.rollback.sql'));
    expect(await md5Of(db, RANK)).toBe(before);
    expect(await one(db, "select count(*) from information_schema.columns where table_name = 'cards_prefs' and column_name = 'show_in_ranking'")).toBe(0);
    expect(await one(db, "select count(*) from pg_proc where proname like 'cards_ranking_pref_%'")).toBe(0);
    await db.exec(readCardsSql('130-ranking-optout.rollback.sql'));
  });
});
