// CARDS-UPGRADE-1 lane A: every rollback of 131 to 138 on PGlite (contract section 4, invariant 12): apply, roll back, check the md5 of 127 and that what the file made is gone;
// apply, write a row, check the refusal (and that it names the count and changes nothing).
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

import { run } from '../cards/parts-fixture';
import { CARDS_SQL } from '../cards/sql-harness';

import { applyUp, clone127, fails, give, js, key, md5fold, mkUser, one, open, rows, setWallet, T0, UP_FILES, world, type Db } from './upgrade-fixture';

const text = (f: string): string => readFileSync(path.join(CARDS_SQL, f), 'utf8');
const OPEN10 = 'public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)';
const CRAFT = 'public.cards_craft(uuid, text, integer, timestamptz, integer)';
const WISH = 'public.cards_wish(uuid, integer, boolean, timestamptz)';
const M = { open127: '3c16d8a0b03ca9383714f53efc08110a', craft127: 'da2772fe0c9eb7ed270457bbdacf06e3', wish104: '50d2438fff746bd6f5471da003c80428', recycle127: '6f1306476880efe6e5ddbd56c668f9ec' };

/** Everything a file of the lot can change: the cards functions (definition and grants), the columns, the constraints of the cards tables, the tables. One line each. */
async function snap(db: Db): Promise<string[]> {
  const out: string[] = [];
  for (const r of await rows<{ k: string }>(db, `select 'fn ' || p.oid::regprocedure::text || ' ' || md5(pg_get_functiondef(p.oid)) || ' ' || coalesce(p.proacl::text, '') k from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cards\\_%'`)) out.push(r.k);
  for (const r of await rows<{ k: string }>(db, `select 'col ' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') k from information_schema.columns where table_schema = 'public' and table_name like 'cards\\_%'`)) out.push(r.k);
  for (const r of await rows<{ k: string }>(db, `select 'con ' || conrelid::regclass::text || ' ' || conname || ' ' || pg_get_constraintdef(oid) k from pg_constraint where conrelid::regclass::text like '%cards\\_%'`)) out.push(r.k);
  for (const r of await rows<{ k: string }>(db, `select 'tab ' || tablename || ' ' || rowsecurity k from pg_tables where schemaname = 'public' and tablename like 'cards\\_%'`)) out.push(r.k);
  return out.sort();
}
/** The lines that differ (a line in one snapshot only), short enough to read in a failure. */
function delta(a: string[], b: string[]): string[] {
  const sa = new Set(a), sb = new Set(b);
  return [...a.filter((x) => !sb.has(x)).map((x) => `- ${x.slice(0, 150)}`), ...b.filter((x) => !sa.has(x)).map((x) => `+ ${x.slice(0, 150)}`)];
}
const down = async (db: Db, f: string): Promise<string[]> => run(db, text(`${f}.rollback.sql`));

describe('the rollbacks of 131 to 138 (invariant 12)', () => {
  it('apply all, roll back in reverse order: the 127 bodies come back byte for byte and everything the lot made is gone', async () => {
    const db = await clone127();
    const before = await snap(db);
    await applyUp(db);
    expect(delta(before, await snap(db)).length).toBeGreaterThan(0);
    expect(await md5fold(db, OPEN10)).toBe('');
    for (const f of [...UP_FILES].reverse()) {
      const n = await down(db, f);
      expect(n.join(' '), f).toMatch(/is undone|again|rolled back/);
    }
    expect(await md5fold(db, OPEN10)).toBe(M.open127);
    expect(await md5fold(db, CRAFT)).toBe(M.craft127);
    expect(await md5fold(db, WISH)).toBe(M.wish104);
    expect(await md5fold(db, 'public.cards_recycle(uuid, text, integer, timestamptz, integer)')).toBe(M.recycle127);
    expect(delta(before, await snap(db))).toEqual([]);
    // a second rollback of every file changes nothing and says so
    for (const f of [...UP_FILES].reverse()) expect((await down(db, f)).join(' '), f).toMatch(/already rolled back/);
    expect(delta(before, await snap(db))).toEqual([]);
    // and the lot applies again after a rollback
    await applyUp(db);
    expect(await one(db, `select to_regprocedure('public.cards_welcome_claim(uuid, text, timestamptz)') is not null`)).toBe(true);
    await db.close();
  });

  it('each rollback alone, right after its file: the md5 of the previous body comes back, what the file made is gone', async () => {
    const db = await clone127();
    await applyUp(db, '131-zone-and-group');
    for (const f of UP_FILES.slice(1)) {
      const start = await snap(db);
      await run(db, text(`${f}.sql`));
      expect(delta(start, await snap(db)).length, f).toBeGreaterThan(0);
      await down(db, f);
      expect(delta(start, await snap(db)), f).toEqual([]);
      await run(db, text(`${f}.sql`)); // and forward again for the next file
    }
    await db.close();
  });

  it('refuses when player data would be lost: it names the count and changes nothing', async () => {
    const db = await clone127();
    const w = await world(db);
    await applyUp(db);
    const u = await mkUser(db, 1);
    const sameAfterRefusal = async (f: string, re: RegExp): Promise<void> => {
      const s = await snap(db);
      const rows0 = JSON.stringify(await rows(db, `select (select count(*) from public.cards_my_group), (select count(*) from public.cards_welcome), (select count(*) from public.cards_wait_rounds), (select count(*) from public.cards_invites), (select count(*) from public.cards_toploaders), (select count(*) from public.cards_convert_log)`));
      const m = await fails(db, text(`${f}.rollback.sql`));
      expect(m, f).toMatch(re);
      expect(delta(s, await snap(db)), f).toEqual([]);
      expect(JSON.stringify(await rows(db, `select (select count(*) from public.cards_my_group), (select count(*) from public.cards_welcome), (select count(*) from public.cards_wait_rounds), (select count(*) from public.cards_invites), (select count(*) from public.cards_toploaders), (select count(*) from public.cards_convert_log)`))).toBe(rows0);
    };
    // 138: a toploader and a starred panorama
    await give(db, u, w.card('idol:wg1i1', 'C'));
    await db.query(`select public.cards_toploaders_set($1, $2::integer[])`, [u, [w.card('idol:wg1i1', 'C')]]);
    await sameAfterRefusal('138-collector', /138-collector.rollback: refused, it would lose player data \(1 toploader cards, 0 starred panoramas\)/);
    await db.query(`delete from public.cards_toploaders`);
    await db.exec(`insert into public.cards_panoramas (pano_no, num, entity_id, rarity, edition, parts, first_card) values (901, 'P-0901', 'idol:wg1i1', 'C', 'std', 2, ${w.card('idol:wg1i1', 'C')})`);
    await db.query(`insert into public.cards_panoramas_owned (user_id, pano_no, source) values ($1, 901, 'pack')`, [u]);
    await db.query(`select public.cards_pano_star($1, 901, true)`, [u]);
    await sameAfterRefusal('138-collector', /\(0 toploader cards, 1 starred panoramas\)/);
    // 137: a link
    await db.query(`select public.cards_invite_set($1, 'new', 'ABCD1234', $2)`, [u, T0]);
    await sameAfterRefusal('137-invites', /137-invites.rollback: refused, 1 links were made and 0 players were invited/);
    // 136: a round
    await give(db, u, w.card('idol:wg1i2', 'C'));
    await js(db, `select public.cards_wait_start($1, $2, $3)`, [u, key('wt'), T0]);
    await sameAfterRefusal('136-wait-game', /136-wait-game.rollback: refused, 1 rounds were started/);
    // 135: a gift
    await js(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, key('wl'), T0]);
    await sameAfterRefusal('135-welcome-week', /135-welcome-week.rollback: refused, 1 welcome gifts were taken/);
    // 134: a conversion
    await give(db, u, w.card('idol:wg1i3', 'C'), 3);
    await js(db, `select public.cards_convert($1, $2, $3::integer[], $4)`, [u, key('cv'), [w.card('idol:wg1i3', 'C')], T0]);
    await sameAfterRefusal('134-convert-once', /134-convert-once.rollback: refused, 1 players converted their copies/);
    // 133: a Full Art craft
    await setWallet(db, u, { shards: 10_000 });
    await js(db, `select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg1i4', 'L'), T0]);
    await sameAfterRefusal('133-craft-prices', /133-craft-prices.rollback: refused, 1 Full Art cards were crafted/);
    // 132 is refused while 134 is applied; 131 while 132 and 135 are
    await sameAfterRefusal('132-open-upgrade', /132-open-upgrade.rollback: 134-convert-once is still applied/);
    await sameAfterRefusal('131-zone-and-group', /131-zone-and-group.rollback: 132-open-upgrade is still applied/);
    await db.close();
  });

  it('the 131 rollback is also refused while 135, 136 or 137 is applied without 132 (review R2-3: 136 uses cards_credit and cards_local_day)', async () => {
    for (const f of ['135-welcome-week', '136-wait-game', '137-invites']) {
      const db = await clone127();
      await run(db, text('131-zone-and-group.sql'));
      await run(db, text(`${f}.sql`));
      expect(await fails(db, text('131-zone-and-group.rollback.sql')), f).toMatch(/131-zone-and-group.rollback: 135-welcome-week, 136-wait-game or 137-invites is still applied/);
      expect(await one(db, `select to_regprocedure('public.cards_credit(uuid, integer, integer, timestamptz, integer)') is not null`), f).toBe(true);
      expect(await one(db, `select to_regprocedure('public.cards_local_day(uuid, timestamptz)') is not null`), f).toBe(true);
      await db.close();
    }
  });

  it('the 133 rollback is refused while 138 is applied (review R2-4: cards_wishlist calls cards_craft_price), and works once 138 is rolled back', async () => {
    const db = await clone127();
    await applyUp(db);
    expect(await fails(db, text('133-craft-prices.rollback.sql'))).toMatch(/133-craft-prices.rollback: 138-collector is still applied/);
    expect(await one(db, `select to_regprocedure('public.cards_craft_price(text)') is not null`)).toBe(true);
    for (const f of ['138-collector', '137-invites', '136-wait-game', '135-welcome-week', '134-convert-once']) await down(db, f);
    expect((await down(db, '133-craft-prices')).join(' ')).toMatch(/is undone|again|rolled back/);
    expect(await one(db, `select to_regprocedure('public.cards_craft_price(text)') is null`)).toBe(true);
    await db.close();
  });

  it('the 131 rollback drops a stored zone with a notice (a preference), and refuses a chosen group and a starter claim; the 132 rollback is refused over a foreign body', async () => {
    const db = await clone127();
    await world(db);
    await applyUp(db, '131-zone-and-group');
    const u = await mkUser(db, 1);
    await db.query(`select public.cards_tz_set($1, 'Asia/Seoul', $2)`, [u, T0]);
    // review R2-5: a zone alone does not stop the rollback; the notice says how many are dropped
    await db.query(`select public.cards_my_group_set($1, 'group:wg1', $2)`, [u, T0]);
    expect(await fails(db, text('131-zone-and-group.rollback.sql'))).toMatch(/refused, it would lose player data \(1 groups chosen, 0 starter claims\), nothing changed/);
    expect(await one(db, `select count(*) from public.cards_prefs where tz is not null`)).toBeGreaterThan(0);
    await db.query(`delete from public.cards_my_group`);
    const notes = await down(db, '131-zone-and-group');
    expect(notes.join(' | ')).toMatch(/1 stored time zones are dropped/);
    expect(await one(db, `select count(*) from information_schema.columns where table_name = 'cards_prefs' and column_name = 'tz'`)).toBe(0);
    await applyUp(db, '132-open-upgrade');
    await db.exec(`create or replace function public.cards_open(p_user uuid, p_key text, p_source text, p_theme text, p_focus text, p_draws jsonb, p_now timestamptz default now(),
                   p_ads_limit integer default 10, p_bonus_cap integer default 3, p_timer_cap integer default 40, p_auto boolean default false, p_new_types boolean default false)
                   returns jsonb language plpgsql as $f$ begin return null; end $f$`);
    expect(await fails(db, text('132-open-upgrade.rollback.sql'))).toMatch(/132-open-upgrade.rollback: the 12-argument cards_open is not the body of 132/);
    void open;
    await db.close();
  });
});
