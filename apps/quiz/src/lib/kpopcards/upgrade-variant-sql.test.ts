// CARDS-UPGRADE-1 lane A: 132's gate for the variant cards of lane E (141). 132 alone: nothing changes, a card that is not in packs is refused as before. 132 then 141: with
// p_new_types true the variant card of the day is drawable; false, never; not on another day (debut), never for an age-locked subject. 141 is lane E's file: its proofs run
// when it is in docs/pending-migrations/cards (the train branch), and are skipped before.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

import { CARDS_SQL } from '../cards/sql-harness';
import { applyUp, clone127, fails, key, mkUser, one, plain, setWallet, T0, world, draws, sqlOf, type Db, type World } from './upgrade-fixture';

const F141 = path.join(CARDS_SQL, '141-new-types.sql');
const HAS_141 = existsSync(F141);

const DAY = '2026-12-10';
const call = (db: Db, card: number, day: string, flag: boolean): Promise<boolean> => one<boolean>(db, `select public.cards_variant_drawable($1, $2::date, $3)`, [card, day, flag]);

/** A pack whose first card is `card` and the other four plain cards of the pool. */
const packWith = (w: World, card: number): string => {
  const p = plain(w, 0);
  return JSON.stringify([{ ...p, c: [card, ...p.c.slice(1)] }]);
};

describe('132 alone: the gate is off and nothing else changes', () => {
  let db: Db;
  let w: World;
  let off: number;
  beforeAll(async () => {
    db = await clone127();
    w = await world(db);
    await applyUp(db, '132-open-upgrade');
    // a card outside the packs (what a variant row is): the pool refuses it today
    off = w.card('idol:wg1i1', 'C');
    await db.query(`update public.cards_catalog set in_packs = false where card_no = $1`, [off]);
  });
  it('cards_variant_drawable is false for any card, day and flag while 141 is not applied', async () => {
    expect(await one(db, `select to_regprocedure('public.cards_variant_open(integer,date,boolean)') is null`)).toBe(true);
    for (const flag of [true, false]) expect(await call(db, off, DAY, flag)).toBe(false);
    expect(await one(db, `select public.cards_variant_drawable(null, $1::date, true)`, [DAY])).toBe(false);
  });
  it('a card that is not in packs is refused with pack, with the flag on or off', async () => {
    const u = await mkUser(db, 301);
    await setWallet(db, u, { stock: 3 });
    for (const newTypes of [true, false]) expect(await fails(db, `select public.cards_open($1::uuid, $2, 'stock', 'all', null, $3::jsonb, $4::timestamptz, 10, 3, 40, false, $5)`, [u, key('o'), packWith(w, off), T0, newTypes])).toMatch(/^pack$/);
  });
  it('the browser roles cannot run the helper, the service role can', async () => {
    expect(await one(db, `select has_function_privilege('anon', 'public.cards_variant_drawable(integer, date, boolean)', 'execute') or has_function_privilege('authenticated', 'public.cards_variant_drawable(integer, date, boolean)', 'execute')`)).toBe(false);
    expect(await one(db, `select has_function_privilege('service_role', 'public.cards_variant_drawable(integer, date, boolean)', 'execute')`)).toBe(true);
  });
});

describe.skipIf(!HAS_141)('132 then 141: the variant cards of the day', () => {
  let db: Db;
  let w: World;
  let fact: number;
  let debut: number;
  let aged: number;
  beforeAll(async () => {
    db = await clone127();
    w = await world(db);
    await applyUp(db, '132-open-upgrade');
    // the site's groups table (the fixture has it): one invented group that debuted on the fixed day in 2016
    await db.exec(`insert into public.groups (name, slug, inception_date) values ('wg1', 'wg1', '2016-12-10') on conflict (slug) do update set inception_date = '2016-12-10'`);
    await db.exec(sqlOf('141-new-types.sql'));
    // three variant rows on existing subjects (never in packs: 141's trigger forces it), one fact, one debut, one on a subject that is age-locked
    const mk = async (entity: string, rarity: string, variant: string, num: string): Promise<number> => one<number>(db,
      `insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, part, variant, in_packs)
       select (select max(card_no) + 1 from public.cards_catalog), $4, $1, $2, c.edition, 0, $3, true from public.cards_catalog c where c.entity_id = $1 and c.rarity = $2 and c.variant is null limit 1 returning card_no`, [entity, rarity, variant, num]);
    fact = await mk('idol:wg1i1', 'C', 'fact', 'BV1-9001');
    debut = await mk('group:wg1', 'UR', 'debut', 'BV1-9002');
    aged = await mk('idol:wg2i1', 'C', 'fact', 'BV1-9003');
  });
  const tryOpen = async (card: number, newTypes: boolean, now = T0): Promise<string | null> => {
    const u = await mkUser(db, 400 + Math.floor(Math.random() * 1e6));
    await setWallet(db, u, { stock: 3 });
    return fails(db, `select public.cards_open($1::uuid, $2, 'stock', 'all', null, $3::jsonb, $4::timestamptz, 10, 3, 40, false, $5)`, [u, key('v'), packWith(w, card), now, newTypes]);
  };

  it('a variant row is never in packs', async () => {
    expect(await one(db, `select count(*)::int from public.cards_catalog where variant is not null and in_packs`)).toBe(0);
  });
  it('a fact card of the day is drawable with the flag, never without it', async () => {
    expect(await call(db, fact, DAY, true)).toBe(true);
    expect(await call(db, fact, DAY, false)).toBe(false);
    expect(await tryOpen(fact, true)).toBeNull();
    expect(await tryOpen(fact, false)).toMatch(/^pack$/);
  });
  it('a card that 141 does not list is refused even with the flag (a standard card out of packs)', async () => {
    const off = w.card('idol:wg1i2', 'C');
    await db.query(`update public.cards_catalog set in_packs = false where card_no = $1`, [off]);
    expect(await call(db, off, DAY, true)).toBe(false);
    expect(await tryOpen(off, true)).toMatch(/^pack$/);
    await db.query(`update public.cards_catalog set in_packs = true where card_no = $1`, [off]);
  });
  it('a debut card is drawable on the day of the group\'s inception and on no other day', async () => {
    expect(await one(db, `select exists (select 1 from public.groups where inception_date = '2016-12-10')`)).toBe(true);
    expect(await call(db, debut, DAY, true)).toBe(true);
    expect(await call(db, debut, '2026-12-11', true)).toBe(false);
    expect(await tryOpen(debut, true, '2026-12-11T10:00:00Z')).toMatch(/^pack$/);
    expect(await tryOpen(debut, true)).toBeNull();
  });
  it('a variant of an age-locked or inactive subject is never drawable (no minor on a card)', async () => {
    await db.query(`update public.cards_entities set active = false where id = 'idol:wg2i1'`);
    expect(await call(db, aged, DAY, true)).toBe(false);
    expect(await tryOpen(aged, true)).toMatch(/^pack$/);
    await db.query(`update public.cards_entities set active = true where id = 'idol:wg2i1'`);
    await db.query(`update public.cards_entities set age_lock = true where id = 'idol:wg2i1'`);
    expect(await call(db, aged, DAY, true)).toBe(false);
    expect(await tryOpen(aged, true)).toMatch(/^pack$/);
  });
  it('a drawn variant card is added like any card and no row of the packs breaks', async () => {
    const u = await mkUser(db, 777);
    await setWallet(db, u, { stock: 3 });
    const a = await one<any>(db, `select public.cards_open($1::uuid, $2, 'stock', 'all', null, $3::jsonb, $4::timestamptz, 10, 3, 40, false, true)`, [u, key('v'), packWith(w, fact), T0]);
    expect(JSON.stringify(a)).toContain(`"n": ${fact}`.replace(' ', '').replace(': ', ':'));
    expect(await one(db, `select copies from public.cards_owned where user_id = $1 and card_no = $2`, [u, fact])).toBe(1);
    expect(draws(w, 1)).toBeTruthy();
  });
});
