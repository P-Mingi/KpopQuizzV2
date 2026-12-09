// CARDS-UPGRADE-1 lane A: the proofs of 131, 133, 134, 135, 136 and 138 on PGlite (132 and 137 have their own files: upgrade-open-sql.test.ts, upgrade-invites-sql.test.ts).
// The database is production as of 127 (upgrade-fixture.ts), then the files of the lot in their apply order. Contract section 4, invariants 1, 2, 3, 4, 7 and 9.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

import { CARDS_SQL } from '../cards/sql-harness';
import { run } from '../cards/parts-fixture';

import {
  applyUp, badRows, clone127, D, fails, give, H, js, key, mkUser, one, plus, rows, setWallet, T0, UP_FILES, wallet, world, type Db, type World,
} from './upgrade-fixture';

const BANNED = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}\\u{1F300}-\\u{1FAFF}]`, 'u');
const text = (f: string): string => readFileSync(path.join(CARDS_SQL, f), 'utf8');

/** The Verify lines of a file: the statement and the expected value. */
function verifies(t: string): Array<{ sql: string; expect: string }> {
  return t.split('\n').filter((l) => l.startsWith('-- Verify: ')).map((l) => {
    const m = /^-- Verify: (.*);\s+expect (.*)$/.exec(l);
    expect(m, l.slice(0, 90)).not.toBeNull();
    return { sql: m![1]!, expect: m![2]!.trim() };
  });
}
const norm = (v: unknown): string => (v === true ? 't' : v === false ? 'f' : String(v));

describe('the files of 131 to 138: form, Verify lines, second run', () => {
  const all = [...UP_FILES.flatMap((f) => [`${f}.sql`, `${f}.rollback.sql`])];
  it.each(all)('%s has the form of the lot', (f) => {
    const t = text(f);
    const n = f.slice(0, 3);
    const rollback = f.includes('rollback');
    expect(t.split('\n')[0]).toMatch(new RegExp(`^-- ${f.replace('.sql', '')}\\.?`));
    expect((t.match(/^do \$c\d+r?\$$/gm) ?? []).length, 'one DO block').toBe(1);
    expect(t).toMatch(new RegExp(`^end \\$c${n}r?\\$;$`, 'm'));
    expect(t).toContain("perform set_config('lock_timeout', '5s', true);");
    expect(t).toContain("notify pgrst, 'reload schema';");
    expect(t).not.toMatch(/create (temp|temporary) table/i);
    expect(t).toContain('-- o1-transaction: single, ONE DO block');
    expect(t).toMatch(rollback ? /already rolled back/ : /already applied/);
    expect(t, 'no em dash, en dash, ellipsis or emoji').not.toMatch(BANNED);
    expect(t).not.toMatch(/\bbirth/i);
    const v = verifies(t);
    expect(v.length, 'Verify lines').toBeGreaterThan(1);
    if (!rollback) {
      expect(t).toMatch(/revoke all on function [^\n]+ from public, anon, authenticated;/);
      expect(t).toMatch(/grant execute on function [^\n]+ to service_role;/);
      expect(t).not.toMatch(/grant [^\n]* to (anon|authenticated)/i);
    }
  });

  it('every Verify line of the files returns its expected value on a fresh database, in apply order; a second run changes nothing', async () => {
    const db = await clone127();
    const seen: string[] = [];
    for (const f of UP_FILES) {
      await run(db, text(`${f}.sql`));
      for (const v of verifies(text(`${f}.sql`))) {
        if (v.expect.startsWith('@@')) continue;
        expect(norm(await one(db, v.sql)), `${f}: ${v.sql.slice(0, 120)}`).toBe(v.expect);
        seen.push(f);
      }
    }
    expect(new Set(seen).size).toBe(UP_FILES.length);
    const snap = async (): Promise<string> => JSON.stringify([
      await rows(db, `select proname, md5(pg_get_functiondef(oid)) m, proacl::text a from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cards\\_%' order by 1, 2`),
      await rows(db, `select table_name, column_name, data_type from information_schema.columns where table_schema = 'public' and table_name like 'cards\\_%' order by 1, 2`),
      await rows(db, `select conname, pg_get_constraintdef(oid) d from pg_constraint where conrelid::regclass::text like '%cards\\_%' order by 1`),
    ]);
    const before = await snap();
    for (const f of UP_FILES) {
      const notices = await run(db, text(`${f}.sql`));
      expect(notices.join(' '), f).toMatch(/already applied/);
    }
    expect(await snap()).toBe(before);
    await db.close();
  });

  it('a body that is not the expected one stops 132, 133 and 138 with their own name and changes nothing', async () => {
    const db = await clone127();
    await run(db, text('131-zone-and-group.sql'));
    await db.exec(`create or replace function public.cards_craft(p_user uuid, p_key text, p_card_no integer, p_now timestamptz default now(), p_timer_cap integer default 40)
                   returns jsonb language plpgsql security definer set search_path = public as $f$ begin return null; end $f$;`);
    const m = await fails(db, text('133-craft-prices.sql'));
    expect(m).toMatch(/133-craft-prices: cards_craft is not the body of 127/);
    expect(await one(db, `select to_regprocedure('public.cards_craft_price(text)') is null`)).toBe(true);
    await db.exec(`create or replace function public.cards_wish(p_user uuid, p_card_no integer, p_on boolean, p_now timestamptz default now())
                   returns jsonb language plpgsql security definer set search_path = public as $f$ begin return null; end $f$;`);
    await run(db, text('132-open-upgrade.sql'));
    await db.exec(`create or replace function public.cards_craft(p_user uuid, p_key text, p_card_no integer, p_now timestamptz default now(), p_timer_cap integer default 40)
                   returns jsonb language plpgsql security definer set search_path = public as $f$ begin return 1; end $f$;`);
    await db.exec(`create or replace function public.cards_craft(p_user uuid, p_key text, p_card_no integer, p_now timestamptz default now(), p_timer_cap integer default 40) returns jsonb language plpgsql security definer set search_path = public as $f$ begin return 2; end $f$`);
    expect(await fails(db, text('138-collector.sql'))).toMatch(/138-collector: run 133-craft-prices.sql first/);
    await db.close();
    const db2 = await clone127();
    await run(db2, text('131-zone-and-group.sql'));
    await db2.exec(`create or replace function public.cards_open(p_user uuid, p_key text, p_source text, p_theme text, p_focus text, p_draws jsonb, p_now timestamptz default now(),
                      p_ads_limit integer default 10, p_bonus_cap integer default 3, p_timer_cap integer default 40) returns jsonb language plpgsql as $f$ begin return null; end $f$;`);
    expect(await fails(db2, text('132-open-upgrade.sql'))).toMatch(/132-open-upgrade: cards_open is not the body of 127/);
    expect(await one(db2, `select to_regprocedure('public.cards_fa_count(uuid)') is null`)).toBe(true);
    await db2.close();
  });

  it('the order is enforced: each file names what to apply first', async () => {
    const db = await clone127();
    expect(await fails(db, text('132-open-upgrade.sql'))).toMatch(/132-open-upgrade: run 131-zone-and-group.sql first/);
    expect(await fails(db, text('135-welcome-week.sql'))).toMatch(/135-welcome-week: run 131-zone-and-group.sql first/);
    expect(await fails(db, text('136-wait-game.sql'))).toMatch(/136-wait-game: run 131-zone-and-group.sql first/);
    expect(await fails(db, text('137-invites.sql'))).toMatch(/137-invites: run 131-zone-and-group.sql first/);
    await run(db, text('131-zone-and-group.sql'));
    expect(await fails(db, text('134-convert-once.sql'))).toMatch(/134-convert-once: run 132-open-upgrade.sql first/);
    expect(await fails(db, text('138-collector.sql'))).toMatch(/138-collector: run 133-craft-prices.sql first/);
    await db.close();
  });
});

describe('the functions of 131 to 138 (production as of 127, then the lot)', () => {
  let db: Db;
  let w: World;
  beforeAll(async () => {
    db = await clone127();
    w = await world(db);
    await applyUp(db);
  });

  describe('131: the zone', () => {
    it('Paris until a zone is set; a zone is a name PostgreSQL knows; one change in 20 hours (invariant 7)', async () => {
      const u = await mkUser(db, 1);
      expect(await one(db, `select public.cards_tz_of($1)`, [u])).toBe('Europe/Paris');
      expect(await fails(db, `select public.cards_tz_set($1, 'Mars/Base', $2)`, [u, T0])).toBe('zone');
      expect(await fails(db, `select public.cards_tz_set($1, null, $2)`, [u, T0])).toBe('zone');
      expect(await fails(db, `select public.cards_tz_set($1, $2, $3)`, [u, 'x'.repeat(65), T0])).toBe('zone');
      const a = await js(db, `select public.cards_tz_set($1, 'Asia/Seoul', $2)`, [u, T0]);
      expect(a).toMatchObject({ zone: 'Asia/Seoul', changed: true });
      expect(new Date(a.next_change_at).getTime()).toBe(new Date(T0).getTime() + 20 * H);
      expect(await one(db, `select public.cards_tz_of($1)`, [u])).toBe('Asia/Seoul');
      const same = await js(db, `select public.cards_tz_set($1, 'Asia/Seoul', $2)`, [u, plus(T0, H)]);
      expect(same).toMatchObject({ zone: 'Asia/Seoul', changed: false, next_change_at: null });
      const early = await js(db, `select public.cards_tz_set($1, 'America/New_York', $2)`, [u, plus(T0, 19 * H)]);
      expect(early).toMatchObject({ zone: 'Asia/Seoul', changed: false });
      expect(new Date(early.next_change_at).getTime()).toBe(new Date(T0).getTime() + 20 * H);
      const late = await js(db, `select public.cards_tz_set($1, 'America/New_York', $2)`, [u, plus(T0, 20 * H)]);
      expect(late).toMatchObject({ zone: 'America/New_York', changed: true });
    });

    it('the local day follows the zone', async () => {
      const u = await mkUser(db, 2);
      const t = '2026-12-10T16:30:00Z';
      expect(String(await one(db, `select public.cards_local_day($1, $2::timestamptz)::text`, [u, t]))).toBe('2026-12-10');
      await db.query(`select public.cards_tz_set($1, 'Asia/Seoul', $2)`, [u, T0]);
      expect(String(await one(db, `select public.cards_local_day($1, $2::timestamptz)::text`, [u, t]))).toBe('2026-12-11');
    });
  });

  describe('131: My group and the starter goal', () => {
    it('the options are the active groups with at least 10 cards in packs, never a soloist, by name', async () => {
      const opts = await js<any[]>(db, `select public.cards_group_options()`);
      expect(opts.map((o) => o.id)).toEqual(['group:wg1', 'group:wg2', 'group:wg3']);
      expect(opts[0]).toEqual({ id: 'group:wg1', slug: 'wg1', name: 'WG1', cards: 30, members: 4 });
      await db.exec(`insert into public.cards_entities (id, kind, name, sort_key) values ('group:tiny', 'group', 'Tiny', 'tiny'), ('idol:solo', 'idol', 'Solo', 'solo');
                     insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, in_packs, part) select 9000 + g, 'BV1-' || (9000 + g), 'idol:solo', 'C', 'std', true, 0 from generate_series(1, 1) g`);
      expect((await js<any[]>(db, `select public.cards_group_options()`)).map((o) => o.id)).not.toContain('group:tiny');
      expect((await js<any[]>(db, `select public.cards_group_options()`)).map((o) => o.id)).not.toContain('idol:solo');
      await db.exec(`update public.cards_entities set active = false where id = 'group:wg3'`);
      expect((await js<any[]>(db, `select public.cards_group_options()`)).map((o) => o.id)).toEqual(['group:wg1', 'group:wg2']);
      await db.exec(`update public.cards_entities set active = true where id = 'group:wg3'`);
    });

    it('the first choice is free, a change waits 7 days, the same group again is no error, an unknown one is refused', async () => {
      const u = await mkUser(db, 3);
      const none = await js(db, `select public.cards_my_group_get($1, $2)`, [u, T0]);
      expect(none).toMatchObject({ group: null, set_at: null, change_from: null, pack_ready: false, zone: 'Europe/Paris', starter: null });
      expect(await fails(db, `select public.cards_my_group_set($1, 'group:nope', $2)`, [u, T0])).toBe('group_unknown');
      expect(await fails(db, `select public.cards_my_group_set($1, 'idol:wg1i1', $2)`, [u, T0])).toBe('group_unknown');
      expect(await fails(db, `select public.cards_my_group_set($1, null, $2)`, [u, T0])).toBe('group_unknown');
      const a = await js(db, `select public.cards_my_group_set($1, 'group:wg1', $2)`, [u, T0]);
      expect(a.group).toEqual({ id: 'group:wg1', slug: 'wg1', name: 'WG1' });
      expect(a.pack_ready).toBe(true);
      expect(new Date(a.change_from).getTime()).toBe(new Date(T0).getTime() + 7 * D);
      expect(a.starter).toMatchObject({ owned: 0, total: 5, done: false, claimed: false, reward_packs: 2 });
      expect(await fails(db, `select public.cards_my_group_set($1, 'group:wg2', $2)`, [u, plus(T0, 6 * D)])).toBe('group_locked');
      const same = await js(db, `select public.cards_my_group_set($1, 'group:wg1', $2)`, [u, plus(T0, 6 * D)]);
      expect(same.group.id).toBe('group:wg1');
      expect(new Date(same.set_at).toISOString()).toBe(new Date(T0).toISOString());
      const b = await js(db, `select public.cards_my_group_set($1, 'group:wg2', $2)`, [u, plus(T0, 7 * D)]);
      expect(b.group.id).toBe('group:wg2');
      expect(b.change_from).not.toBeNull();
    });

    it('pack_ready and next_at follow the zone', async () => {
      const u = await mkUser(db, 4);
      await db.query(`select public.cards_tz_set($1, 'Asia/Seoul', $2)`, [u, T0]);
      const g = await js(db, `select public.cards_my_group_set($1, 'group:wg1', $2)`, [u, '2026-12-10T16:30:00Z']);
      expect(g.zone).toBe('Asia/Seoul');
      // 2026-12-10T16:30Z is 01:30 on the 11th in Seoul: the next local midnight is the 12th 00:00 Seoul = the 11th 15:00 UTC
      expect(new Date(g.next_at).toISOString()).toBe('2026-12-11T15:00:00.000Z');
    });

    it('the starter goal: members first, the group last; the claim pays 2 packs once (invariant 9)', async () => {
      const u = await mkUser(db, 5);
      await db.query(`select public.cards_my_group_set($1, 'group:wg1', $2)`, [u, T0]);
      expect(await fails(db, `select public.cards_starter_claim($1, $2, $3)`, [u, key('st'), T0])).toBe('starter_not_done');
      expect(await fails(db, `select public.cards_starter_claim($1, 'short', $2)`, [u, T0])).toBe('key');
      const members = w.idols['group:wg1']!;
      for (const m of members) await give(db, u, w.card(m, 'C'));
      const mid = await js(db, `select public.cards_starter_goal($1, 'group:wg1')`, [u]);
      expect(mid).toMatchObject({ owned: 4, total: 5, done: false, claimed: false, missing: [w.card('group:wg1', 'C')] });
      await give(db, u, w.card('group:wg1', 'C'));
      const k = key('st');
      const before = await wallet(db, u).catch(() => null);
      const a = await js(db, `select public.cards_starter_claim($1, $2, $3)`, [u, k, T0]);
      expect(a).toMatchObject({ packs: 2, replayed: false });
      const w1 = await wallet(db, u);
      expect(w1.stock).toBe((before?.stock ?? 5) + 2);
      const rep = await js(db, `select public.cards_starter_claim($1, $2, $3)`, [u, k, plus(T0, H)]);
      expect(rep).toMatchObject({ packs: 2, replayed: true, stock_after: a.stock_after });
      expect((await wallet(db, u)).stock).toBe(w1.stock);
      expect(await fails(db, `select public.cards_starter_claim($1, $2, $3)`, [u, key('st'), T0])).toBe('starter_not_done');
      expect(await fails(db, `select public.cards_craft($1, $2, $3, $4)`, [u, k, w.card('group:wg2', 'C'), T0])).toBe('idem_conflict');
      expect((await js(db, `select public.cards_my_group_get($1, $2)`, [u, T0])).starter).toMatchObject({ done: true, claimed: true });
      expect(await rows(db, `select kind from public.cards_audit where user_id = $1 and idem_key = $2`, [u, k])).toEqual([{ kind: 'claim' }]);
    });

    it('a player without a group cannot claim', async () => {
      const u = await mkUser(db, 6);
      expect(await fails(db, `select public.cards_starter_claim($1, $2, $3)`, [u, key('st'), T0])).toBe('group_none');
    });
  });

  describe('133: the craft prices (invariant 4)', () => {
    it('the prices, in the function and in a craft; Full Art is craftable; a card out of the packs is not', async () => {
      const price = await one<string>(db, `select public.cards_craft_price('C') || ',' || public.cards_craft_price('U') || ',' || public.cards_craft_price('R') || ',' || public.cards_craft_price('SR') || ',' || public.cards_craft_price('UR') || ',' || public.cards_craft_price('L')`);
      expect(price).toBe('100,150,300,600,1500,6400');
      expect(await one(db, `select public.cards_craft_price('X') is null`)).toBe(true);
      const u = await mkUser(db, 10);
      await setWallet(db, u, { shards: 10_000 });
      const out: Record<string, any> = {};
      for (const [r, cost] of [['C', 100], ['U', 150], ['R', 300], ['SR', 600], ['UR', 1500], ['L', 6400]] as const) {
        const c = await js(db, `select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg1i1', r), T0]);
        out[r] = c;
        expect(c).toMatchObject({ cost, rarity: r, replayed: false });
      }
      expect((await wallet(db, u)).shards).toBe(10_000 - (100 + 150 + 300 + 600 + 1500 + 6400));
      expect(await fails(db, `select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg1i1', 'C'), T0])).toBe('owned');
      await db.exec(`update public.cards_catalog set in_packs = false where card_no = ${w.card('idol:wg1i2', 'C')}`);
      expect(await fails(db, `select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg1i2', 'C'), T0])).toBe('card');
      await db.exec(`update public.cards_catalog set in_packs = true where card_no = ${w.card('idol:wg1i2', 'C')}`);
      expect(await badRows(db)).toEqual([]);
    });

    it('kept shards never craft, at every price, Full Art included', async () => {
      const u = await mkUser(db, 11);
      for (const [r, cost] of [['C', 100], ['U', 150], ['R', 300], ['SR', 600], ['UR', 1500], ['L', 6400]] as const) {
        // all the shards are kept: nothing can be crafted, even with far more than the price
        await setWallet(db, u, { shards: cost * 3, shards_kept: cost * 3 });
        expect(await fails(db, `select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg2i1', r), T0]), r).toBe('shards');
        // one free shard short of the price
        await setWallet(db, u, { shards: cost * 3, shards_kept: cost * 3 - (cost - 1) });
        expect(await fails(db, `select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg2i1', r), T0]), `${r} one short`).toBe('shards');
        // exactly the price in free shards
        await setWallet(db, u, { shards: cost * 3, shards_kept: cost * 3 - cost });
        const c = await js(db, `select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg2i1', r), T0]);
        expect(c).toMatchObject({ cost: cost, shards: cost * 2, free_shards: 0 });
        expect((await wallet(db, u)).shards_kept).toBe(cost * 3 - cost);
        await db.query(`delete from public.cards_owned where user_id = $1`, [u]);
        await db.query(`delete from public.cards_crafts where user_id = $1`, [u]);
      }
      expect(await badRows(db)).toEqual([]);
    });
  });
});

const SH: Record<string, number> = { C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 };

describe('134 to 138 (production as of 127, then the lot)', () => {
  let db: Db;
  let w: World;
  beforeAll(async () => {
    db = await clone127();
    w = await world(db, 4);
    await applyUp(db);
  });

  describe('134: the one-time conversion (invariants 1, 2, 3, 9)', () => {
    it('the preview lists the extras of the unlocked cards, counts the locked ones apart, and splits the kept copies as a recycle does', async () => {
      const u = await mkUser(db, 20);
      const c = w.card('idol:wg1i1', 'C'), r = w.card('idol:wg1i2', 'R'), l = w.card('idol:wg1i3', 'L'), lk = w.card('idol:wg1i4', 'SR');
      await give(db, u, c, 3, 2); // 2 extras, 1 of them a kept copy (kept copies go first)
      await give(db, u, r, 2, 0);
      await give(db, u, l, 2, 0);
      await give(db, u, lk, 4, 0, true); // locked: 3 extras that stay
      await give(db, u, w.card('idol:wg2i1', 'U'), 1); // no extra
      const p = await js(db, `select public.cards_convert_preview($1)`, [u]);
      expect(p.lines.map((x: any) => [x.n, x.extras, x.kept, x.shards, x.kept_shards])).toEqual([
        [c, 2, 1, 2 * SH.C!, 1 * SH.C!], [r, 1, 0, SH.R!, 0], [l, 1, 0, SH.L!, 0],
      ].sort((a, b) => (a[0] as number) - (b[0] as number)));
      expect(p).toMatchObject({ copies: 4, shards: 2 * SH.C! + SH.R! + SH.L!, kept_shards: SH.C!, locked: 3, done: false });
      expect(p.lines[0].edition).toBeTruthy();
    });

    it('converts the listed cards only, leaves each at 1 copy, never touches a locked card, pays like a recycle, once per player', async () => {
      const u = await mkUser(db, 21);
      const c = w.card('idol:wg1i1', 'C'), r = w.card('idol:wg1i2', 'R'), l = w.card('idol:wg1i3', 'L'), lk = w.card('idol:wg1i4', 'SR'), left = w.card('idol:wg2i2', 'U');
      await give(db, u, c, 3, 2);
      await give(db, u, r, 2);
      await give(db, u, l, 2);
      await give(db, u, lk, 4, 0, true);
      await give(db, u, left, 5);
      await setWallet(db, u, { shards: 10, shards_kept: 4 });
      const k = key('cv');
      const a = await js(db, `select public.cards_convert($1, $2, $3::integer[], $4)`, [u, k, [c, r, lk], T0]);
      // c: 2 extras (1 kept), r: 1 extra, the locked card is left alone even though it was listed; l and `left` were not listed
      expect(a).toMatchObject({ converted: 3, shards: 2 * SH.C! + SH.R!, kept_shards: SH.C!, replayed: false, shards_after: 10 + 2 * SH.C! + SH.R!, kept_after: 4 + SH.C! });
      const got = await rows<{ card_no: number; copies: number; bound: number }>(db, `select card_no, copies, bound from public.cards_owned where user_id = $1 order by card_no`, [u]);
      const by = Object.fromEntries(got.map((x) => [x.card_no, x]));
      expect(by[c]).toMatchObject({ copies: 1, bound: 1 });
      expect(by[r]).toMatchObject({ copies: 1 });
      expect(by[lk]).toMatchObject({ copies: 4 });
      expect(by[l]).toMatchObject({ copies: 2 });
      expect(by[left]).toMatchObject({ copies: 5 });
      expect(await wallet(db, u)).toMatchObject({ shards: 10 + 2 * SH.C! + SH.R!, shards_kept: 4 + SH.C! });
      expect(await rows(db, `select copies, shards, shards_kept from public.cards_convert_log where user_id = $1`, [u])).toEqual([{ copies: 3, shards: 2 * SH.C! + SH.R!, shards_kept: SH.C! }]);
      expect(await rows(db, `select kind from public.cards_audit where user_id = $1 and idem_key = $2`, [u, k])).toEqual([{ kind: 'convert' }]);
      // the same key replays, spends nothing
      const rep = await js(db, `select public.cards_convert($1, $2, $3::integer[], $4)`, [u, k, [c, r, lk], plus(T0, H)]);
      expect(rep).toMatchObject({ converted: 3, replayed: true });
      expect(await wallet(db, u)).toMatchObject({ shards: 10 + 2 * SH.C! + SH.R! });
      // the same key on another operation
      expect(await fails(db, `select public.cards_recycle($1, $2, $3, $4)`, [u, k, left, T0])).toBe('idem_conflict');
      // another call, another key: done already
      expect(await fails(db, `select public.cards_convert($1, $2, $3::integer[], $4)`, [u, key('cv'), [l, left], T0])).toBe('nothing_to_convert');
      expect((await js(db, `select public.cards_convert_preview($1)`, [u])).done).toBe(true);
      // the extras that were left out can be recycled as today
      expect(await js(db, `select public.cards_recycle($1, $2, $3, $4)`, [u, key('rc'), left, T0])).toMatchObject({ recycled: 1, shards: SH.U! });
      expect(await badRows(db)).toEqual([]);
    });

    it('nothing to convert: an empty list, a null list, only locked cards, cards with no extra', async () => {
      const u = await mkUser(db, 22);
      await give(db, u, w.card('idol:wg1i1', 'C'), 1);
      await give(db, u, w.card('idol:wg1i2', 'C'), 3, 0, true);
      for (const list of [[], null, [w.card('idol:wg1i1', 'C')], [w.card('idol:wg1i2', 'C')], [w.card('idol:wg3i1', 'C')]]) {
        expect(await fails(db, `select public.cards_convert($1, $2, $3::integer[], $4)`, [u, key('cv'), list, T0])).toBe('nothing_to_convert');
      }
      expect(await fails(db, `select public.cards_convert($1, 'short', $2::integer[], $3)`, [u, [1], T0])).toBe('key');
      expect(await one(db, `select count(*) from public.cards_convert_log where user_id = $1`, [u])).toBe(0);
    });
  });

  describe('135: the welcome week (invariants 7 and 9)', () => {
    const GIFTS = [[2, 0], [2, 0], [0, 50], [3, 0], [0, 100], [3, 0], [5, 100]];
    it('seven gifts, one per local day, in order; packs to the stack, shards free; never consecutive days required', async () => {
      const u = await mkUser(db, 30);
      const g0 = await js(db, `select public.cards_welcome_get($1, $2)`, [u, T0]);
      expect(g0).toMatchObject({ claimed: 0, ready_now: true, next_at: null, done: false });
      expect(g0.days.map((d: any) => [d.day, d.packs, d.shards, d.claimed_at])).toEqual(GIFTS.map((g, i) => [i + 1, g[0], g[1], null]));
      let stock = 5;
      let shards = 0;
      for (let i = 0; i < 7; i++) {
        // gaps of 1 to 4 days: no streak is needed
        const at = plus(T0, [0, 1, 3, 4, 8, 9, 20][i]! * D);
        const k = key('wl');
        const a = await js(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, k, at]);
        stock = Math.min(500, stock + GIFTS[i]![0]!);
        shards += GIFTS[i]![1]!;
        expect(a, `gift ${i + 1}`).toMatchObject({ day: i + 1, packs: GIFTS[i]![0], shards: GIFTS[i]![1], replayed: false, stock_after: stock, shards_after: shards });
        const rep = await js(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, k, plus(at, H)]);
        expect(rep).toMatchObject({ day: i + 1, replayed: true });
        if (i < 6) expect(await fails(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, key('wl'), plus(at, H)]), `same day ${i + 1}`).toBe('welcome_today');
      }
      expect(await wallet(db, u)).toMatchObject({ stock, shards, shards_kept: 0 });
      expect(await fails(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, key('wl'), plus(T0, 60 * D)])).toBe('welcome_done');
      expect(await js(db, `select public.cards_welcome_get($1, $2)`, [u, plus(T0, 60 * D)])).toMatchObject({ claimed: 7, ready_now: false, done: true });
      expect(await one(db, `select count(*) from public.cards_welcome where user_id = $1`, [u])).toBe(7);
      expect(await badRows(db)).toEqual([]);
    });

    it('the local day is the player\'s: a zone that keeps the same day blocks the gift, a zone on the next day allows it', async () => {
      const u = await mkUser(db, 31);
      await js(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, key('wl'), T0]); // Paris: 2026-12-10 11:00
      await db.query(`select public.cards_tz_set($1, 'America/New_York', $2)`, [u, T0]); // 05:00 on the 10th: same local day
      expect(await fails(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, key('wl'), plus(T0, H)])).toBe('welcome_today');
      const g = await js(db, `select public.cards_welcome_get($1, $2)`, [u, plus(T0, H)]);
      expect(g).toMatchObject({ claimed: 1, ready_now: false });
      expect(new Date(g.next_at).toISOString()).toBe('2026-12-11T05:00:00.000Z'); // the next midnight in New York
      await js(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, key('wl'), plus(T0, 20 * H)]); // the 11th in New York
      expect(await one(db, `select count(*) from public.cards_welcome where user_id = $1`, [u])).toBe(2);
    });

    it('another operation on the same key is refused; a bad key is refused', async () => {
      const u = await mkUser(db, 32);
      const k = key('wl');
      await js(db, `select public.cards_welcome_claim($1, $2, $3)`, [u, k, T0]);
      expect(await fails(db, `select public.cards_convert($1, $2, $3::integer[], $4)`, [u, k, [1], T0])).toBe('idem_conflict');
      expect(await fails(db, `select public.cards_welcome_claim($1, 'abc', $2)`, [u, T0])).toBe('key');
    });
  });

  describe('136: play while you wait (invariants 7 and 9)', () => {
    const own = async (u: string): Promise<void> => {
      for (const e of w.idols['group:wg1']!) await give(db, u, w.card(e, 'C'));
    };
    it('three rounds a local day, the options hold the answer once, the answer is not sent before the answer', async () => {
      const u = await mkUser(db, 40);
      expect(await fails(db, `select public.cards_wait_start($1, $2, $3)`, [u, key('wt'), T0])).toBe('wait_none');
      await own(u);
      const started: any[] = [];
      for (let i = 0; i < 3; i++) {
        const k = key('wt');
        const s = await js(db, `select public.cards_wait_start($1, $2, $3)`, [u, k, plus(T0, i * 1000)]);
        started.push(s);
        expect(s.left).toBe(2 - i);
        expect(s.options).toHaveLength(4);
        expect(new Set(s.options.map((o: any) => o.id)).size).toBe(4);
        expect(Object.keys(s).sort()).toEqual(['card_no', 'ends_at', 'id', 'left', 'options', 'replayed']);
        expect(new Date(s.ends_at).getTime()).toBe(new Date(T0).getTime() + i * 1000 + 10_000);
        const row = (await rows<{ answer: string; card_no: number }>(db, `select answer, card_no from public.cards_wait_rounds where id = $1`, [s.id]))[0]!;
        expect(s.options.map((o: any) => o.id)).toContain(row.answer);
        expect(await one(db, `select entity_id from public.cards_catalog where card_no = $1`, [row.card_no])).toBe(row.answer);
        expect(await one(db, `select count(*) from public.cards_owned where user_id = $1 and card_no = $2`, [u, row.card_no])).toBe(1);
        const rep = await js(db, `select public.cards_wait_start($1, $2, $3)`, [u, k, plus(T0, 5000)]);
        expect(rep).toMatchObject({ id: s.id, replayed: true });
      }
      expect(await fails(db, `select public.cards_wait_start($1, $2, $3)`, [u, key('wt'), plus(T0, 9000)])).toBe('wait_limit');
      expect(await one(db, `select count(*) from public.cards_wait_rounds where user_id = $1`, [u])).toBe(3);
      // the next local day gives three more
      await js(db, `select public.cards_wait_start($1, $2, $3)`, [u, key('wt'), plus(T0, D)]);
    });

    it('a right answer in time gives 5 free shards once; late, wrong, unknown and repeated answers give none', async () => {
      const u = await mkUser(db, 41);
      const other = await mkUser(db, 42);
      await own(u);
      await setWallet(db, u, { shards: 7, shards_kept: 3 });
      const ans = async (id: string, pick: string, at: string, who = u): Promise<any> => js(db, `select public.cards_wait_answer($1, $2, $3, $4)`, [who, id, pick, at]);
      const round = async (at: string): Promise<{ id: string; answer: string; wrong: string; ends: string }> => {
        const s = await js(db, `select public.cards_wait_start($1, $2, $3)`, [u, key('wt'), at]);
        const row = (await rows<{ answer: string }>(db, `select answer from public.cards_wait_rounds where id = $1`, [s.id]))[0]!;
        return { id: s.id, answer: row.answer, wrong: s.options.find((o: any) => o.id !== row.answer).id, ends: s.ends_at };
      };
      // right and in time
      let r = await round(T0);
      expect(await fails(db, `select public.cards_wait_answer($1, $2, $3, $4)`, [other, r.id, r.answer, T0])).toBe('wait_unknown');
      expect(await fails(db, `select public.cards_wait_answer($1, gen_random_uuid(), $2, $3)`, [u, r.answer, T0])).toBe('wait_unknown');
      let a = await ans(r.id, r.answer, plus(T0, 4000));
      expect(a).toMatchObject({ won: true, late: false, shards: 5, left: 2, shards_after: 12 });
      expect(a.answer.id).toBe(r.answer);
      expect(await wallet(db, u)).toMatchObject({ shards: 12, shards_kept: 3 });
      // review R2-6: a network retry of the same answer gets the same result back (replayed), nothing is credited twice
      const retry = await ans(r.id, r.answer, plus(T0, 5000));
      expect(retry).toMatchObject({ won: true, late: false, shards: 5, left: 2, shards_after: 12, replayed: true });
      expect(retry.answer.id).toBe(r.answer);
      expect((await wallet(db, u)).shards).toBe(12);
      // another answer on the finished round stays refused, and so does the right one after a wrong one
      expect(await fails(db, `select public.cards_wait_answer($1, $2, $3, $4)`, [u, r.id, r.wrong, plus(T0, 5000)])).toBe('wait_done');
      expect((await wallet(db, u)).shards).toBe(12);
      // wrong
      r = await round(plus(T0, 20_000));
      a = await ans(r.id, r.wrong, plus(T0, 21_000));
      expect(a).toMatchObject({ won: false, late: false, shards: 0, shards_after: 12 });
      expect(await ans(r.id, r.wrong, plus(T0, 22_000))).toMatchObject({ won: false, shards: 0, replayed: true });
      expect(await fails(db, `select public.cards_wait_answer($1, $2, $3, $4)`, [u, r.id, r.answer, plus(T0, 22_000)])).toBe('wait_done');
      // a pick that is no option, and a null pick
      r = await round(plus(T0, 40_000));
      a = await ans(r.id, 'idol:nobody', plus(T0, 41_000));
      expect(a).toMatchObject({ won: false, shards: 0 });
      expect(a.answer.id).toBe(r.answer);
      // late: the window is 10 s plus 2 s of grace
      await db.query(`delete from public.cards_wait_rounds where user_id = $1`, [u]);
      r = await round(plus(T0, D));
      expect(await ans(r.id, r.answer, plus(T0, D + 12_000))).toMatchObject({ won: true, late: false });
      r = await round(plus(T0, D + 20_000));
      expect(await ans(r.id, r.answer, plus(T0, D + 20_000 + 12_001))).toMatchObject({ won: false, late: true, shards: 0 });
      expect((await wallet(db, u)).shards).toBe(12 + 5);
      expect(await badRows(db)).toEqual([]);
    });

    it('the other options come from the Kpopdle entities of the same gender or group first, then from the catalog; never the answer twice', async () => {
      await db.exec(`create table if not exists public.dle_entities (game_id text not null, entity_id text not null, name text not null, attrs jsonb not null default '{}')`);
      await db.exec(`delete from public.dle_entities`);
      const u = await mkUser(db, 43);
      await give(db, u, w.card('idol:wg2i1', 'C'));
      // the Kpopdle game knows the answer (a girl of WG2) and 5 other idols of the catalog: 2 girls, 3 boys
      const girls = ['idol:wg2i1', 'idol:wg2i2', 'idol:wg2i3'];
      const boys = ['idol:wg3i1', 'idol:wg3i2', 'idol:wg3i3'];
      const name = async (id: string): Promise<string> => one<string>(db, `select name from public.cards_entities where id = $1`, [id]);
      for (const g of girls) await db.query(`insert into public.dle_entities (game_id, entity_id, name, attrs) values ('kpopdle-idol', $1, $2, $3::jsonb)`, [g, await name(g), JSON.stringify({ gender: { v: 'female' }, group: { v: ['WG2'] } })]);
      for (const b of boys) await db.query(`insert into public.dle_entities (game_id, entity_id, name, attrs) values ('kpopdle-idol', $1, $2, $3::jsonb)`, [b, await name(b), JSON.stringify({ gender: { v: 'male' }, group: { v: ['WG3'] } })]);
      const s = await js(db, `select public.cards_wait_start($1, $2, $3)`, [u, key('wt'), T0]);
      const ids = s.options.map((o: any) => o.id).sort();
      expect(ids).toContain('idol:wg2i1');
      expect(ids).toContain('idol:wg2i2');
      expect(ids).toContain('idol:wg2i3');
      expect(new Set(ids).size).toBe(4);
      expect(ids.filter((x: string) => !girls.includes(x))).toHaveLength(1); // the 2 other girls of the game, then the catalog fills the third option
      expect(s.options.every((o: any) => typeof o.name === 'string' && o.name.length > 0)).toBe(true);
      await db.exec(`drop table public.dle_entities`);
    });
  });

  describe('136 review R3-6: a locked pocket never shows as a wrong answer', () => {
    it('an age-locked idol of the Kpopdle game is never an option, not even when the game has no other idol to give', async () => {
      await db.exec(`create table if not exists public.dle_entities (game_id text not null, entity_id text not null, name text not null, attrs jsonb not null default '{}')`);
      await db.exec(`delete from public.dle_entities`);
      const u = await mkUser(db, 44);
      await give(db, u, w.card('idol:wg2i1', 'C'));
      const name = async (id: string): Promise<string> => one<string>(db, `select name from public.cards_entities where id = $1`, [id]);
      // the answer, the locked idol and two others, all of one gender: without the lock the game gives exactly these three as options
      for (const g of ['idol:wg2i1', 'idol:wg2i2', 'idol:wg2i3', 'idol:wg2i4']) await db.query(`insert into public.dle_entities (game_id, entity_id, name, attrs) values ('kpopdle-idol', $1, $2, $3::jsonb)`, [g, await name(g), JSON.stringify({ gender: { v: 'female' }, group: { v: ['WG2'] } })]);
      await db.exec(`update public.cards_entities set age_lock = true where id = 'idol:wg2i2'`);
      for (let i = 0; i < 6; i++) {
        const s = await js(db, `select public.cards_wait_start($1, $2, $3)`, [u, key('wt'), plus(T0, i * D)]);
        expect(s.options).toHaveLength(4);
        expect(s.options.map((o: any) => o.id)).not.toContain('idol:wg2i2');
      }
      await db.exec(`update public.cards_entities set age_lock = false where id = 'idol:wg2i2'`);
      await db.exec(`drop table public.dle_entities`);
    });
  });

  describe('138: the wishlist of 100, the toploaders, the starred panoramas', () => {
    it('the wishlist holds 100 cards, in the order they were wished, with their craft price', async () => {
      const u = await mkUser(db, 50);
      const cards = w.all.slice(0, 101);
      for (let i = 0; i < 100; i++) await db.query(`select public.cards_wish($1, $2, true, $3)`, [u, cards[i], plus(T0, i * 1000)]);
      expect(await fails(db, `select public.cards_wish($1, $2, true, $3)`, [u, cards[100], T0])).toBe('wish_limit');
      expect(await js(db, `select public.cards_wish($1, $2, true, $3)`, [u, cards[3], T0])).toMatchObject({ on: true, count: 100 }); // already there: no error
      expect(await js(db, `select public.cards_wish($1, $2, false, $3)`, [u, cards[5], T0])).toMatchObject({ on: false, count: 99 });
      expect(await js(db, `select public.cards_wish($1, $2, true, $3)`, [u, cards[100], plus(T0, 200_000)])).toMatchObject({ on: true, count: 100 });
      const wl = await js<any[]>(db, `select public.cards_wishlist($1)`, [u]);
      expect(wl).toHaveLength(100);
      expect(wl[0]).toEqual({ card_no: cards[0], in_packs: true, price: 100 });
      expect(wl[wl.length - 1].card_no).toBe(cards[100]);
      const rar = await one<string>(db, `select rarity from public.cards_catalog where card_no = $1`, [cards[4]]);
      expect(wl.find((x) => x.card_no === cards[4]).price).toBe({ C: 100, U: 150, R: 300, SR: 600, UR: 1500, L: 6400 }[rar]);
      await db.query(`update public.cards_catalog set in_packs = false where card_no = $1`, [cards[2]]);
      expect((await js<any[]>(db, `select public.cards_wishlist($1)`, [u])).find((x) => x.card_no === cards[2])).toEqual({ card_no: cards[2], in_packs: false, price: null });
      await db.query(`update public.cards_catalog set in_packs = true where card_no = $1`, [cards[2]]);
      expect(await js(db, `select public.cards_wishlist($1)`, [await mkUser(db, 51)])).toEqual([]);
    });

    it('toploaders: 0 to 3 distinct owned cards, kept in order', async () => {
      const u = await mkUser(db, 52);
      const [a, b, c, d] = [w.card('idol:wg1i1', 'L'), w.card('idol:wg1i2', 'UR'), w.card('idol:wg1i3', 'SR'), w.card('idol:wg1i4', 'R')];
      for (const x of [a, b, c]) await give(db, u, x);
      expect(await js(db, `select public.cards_toploaders_get($1)`, [u])).toEqual([]);
      expect(await js(db, `select public.cards_toploaders_set($1, $2::integer[])`, [u, [b, a, c]])).toEqual([b, a, c]);
      expect(await js(db, `select public.cards_toploaders_set($1, $2::integer[])`, [u, [c]])).toEqual([c]);
      expect(await js(db, `select public.cards_toploaders_get($1)`, [u])).toEqual([c]);
      expect(await fails(db, `select public.cards_toploaders_set($1, $2::integer[])`, [u, [a, b, c, d]])).toBe('pack');
      expect(await fails(db, `select public.cards_toploaders_set($1, $2::integer[])`, [u, [a, a]])).toBe('pack');
      expect(await fails(db, `select public.cards_toploaders_set($1, $2::integer[])`, [u, [a, d]])).toBe('not_owned');
      expect(await js(db, `select public.cards_toploaders_get($1)`, [u])).toEqual([c]); // a refused call changes nothing
      expect(await js(db, `select public.cards_toploaders_set($1, $2::integer[])`, [u, []])).toEqual([]);
      expect(await js(db, `select public.cards_toploaders_set($1, null)`, [u])).toEqual([]);
    });

    it('starred panoramas: only owned ones, counted', async () => {
      const u = await mkUser(db, 53);
      const e = 'idol:wg1i1';
      await db.exec(`insert into public.cards_panoramas (pano_no, num, entity_id, rarity, edition, parts, first_card) values (901, 'P-0901', '${e}', 'C', 'std', 2, ${w.card(e, 'C')}), (902, 'P-0902', '${e}', 'U', 'stage', 2, ${w.card(e, 'U')})`);
      expect(await fails(db, `select public.cards_pano_star($1, 901, true)`, [u])).toBe('not_owned');
      await db.query(`insert into public.cards_panoramas_owned (user_id, pano_no, source) values ($1, 901, 'pack'), ($1, 902, 'pack')`, [u]);
      expect(await js(db, `select public.cards_pano_star($1, 901, true)`, [u])).toEqual({ p: 901, on: true, starred: 1 });
      expect(await js(db, `select public.cards_pano_star($1, 902, true)`, [u])).toEqual({ p: 902, on: true, starred: 2 });
      expect(await js(db, `select public.cards_pano_star($1, 901, false)`, [u])).toEqual({ p: 901, on: false, starred: 1 });
      expect(await one(db, `select starred from public.cards_panoramas_owned where user_id = $1 and pano_no = 901`, [u])).toBe(false);
      expect(await fails(db, `select public.cards_pano_star($1, 999, true)`, [u])).toBe('not_owned');
    });
  });

  it('no function of 131 to 138 writes cards_packs but cards_open (invariant 10), and none touches XP, level, streak or badge', async () => {
    const fns = await rows<{ proname: string; src: string }>(db, `select proname, prosrc as src from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('cards_credit','cards_tz_of','cards_local_day','cards_tz_set','cards_group_options','cards_my_group_get','cards_my_group_set','cards_focus_used_local','cards_starter_goal','cards_starter_claim',
                      'cards_craft_price','cards_convert_preview','cards_convert','cards_welcome_get','cards_welcome_claim','cards_wait_start','cards_wait_answer',
                      'cards_invite_get','cards_invite_set','cards_invite_peek','cards_invite_accept','cards_invite_settle','cards_wishlist','cards_toploaders_get','cards_toploaders_set','cards_pano_star',
                      'cards_copy_shards','cards_is_variant','cards_fa_count','cards_fa_pick')`);
    expect(fns).toHaveLength(30);
    for (const f of fns) {
      expect(f.src, f.proname).not.toMatch(/\b(insert\s+into|update|delete\s+from)\s+public\.cards_packs\b/i);
      expect(f.src, f.proname).not.toMatch(/\b(xp|level|streak|badge)s?\b\s*(=|:=)/i);
      expect(f.src, f.proname).not.toMatch(/public\.(profiles|user_xp|badges|streaks)\b[^;]*\b(update|insert)\b|\b(update|insert\s+into)\s+public\.(profiles|user_xp|badges|streaks)\b/i);
    }
    const open = await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer, boolean, boolean)')`);
    expect(open).toMatch(/insert into public\.cards_packs/);
  });
});
