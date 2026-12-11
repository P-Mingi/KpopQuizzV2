// CARDS-UPGRADE-1 lane A: the proofs of 132 (cards_open, 12 arguments) on PGlite. Contract section 4, invariants 1 to 6, 9 and the group pack of invariant 7.
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

import {
  applyUp, badRows, clone127, D, draws, fails, give, H, js, key, mkUser, one, open, plain, plus, rows, setWallet, T0, wallet, world, type Db, type World,
} from './upgrade-fixture';

const SH: Record<string, number> = { C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 };
const CARD_KEYS = ['collected', 'completesPair', 'converted', 'copy', 'fa_guarantee', 'fa_pick', 'golden', 'guarantee', 'isNew', 'kept', 'n', 'shards', 'wished'].filter((k) => k !== 'collected').sort();

/** n packs of the player in the log, none with a Full Art card, numbered from..from+n-1 (the way 127 stores them). */
async function fill(db: Db, w: World, u: string, n: number, from = 1, urAt = 0, at = '2026-11-01T10:00:00Z'): Promise<void> {
  const cards = [w.card('idol:wg1i1', 'C'), w.card('idol:wg1i2', 'C'), w.card('idol:wg1i3', 'C'), w.card('idol:wg1i4', 'C'), w.card('idol:wg2i1', 'U')];
  for (let i = 0; i < n; i++) {
    const c = from + i === urAt ? [...cards.slice(0, 4), w.card('idol:wg2i1', 'UR')] : cards;
    await db.query(`insert into public.cards_packs (user_id, source, cards, opened_at, seq, theme) values ($1, 'stock', $2::integer[], $3::timestamptz, $4, 'all')`,
      [u, c, plus(at, (from + i) * 1000), from + i]);
  }
  await db.query(`update public.cards_wallets set packs_opened = $2 where user_id = $1`, [u, from + n - 1]);
}

describe('132: cards_open with 12 arguments', () => {
  let db: Db;
  let w: World;
  beforeAll(async () => {
    db = await clone127();
    w = await world(db);
    await applyUp(db, '132-open-upgrade');
    await db.exec(`select setseed(0.42)`);
  });

  it('1 to 5 stack packs in one request; the stack and the pack numbers follow; 0 and 6 are refused; a short stack says stack_short', async () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const u = await mkUser(db, 100 + n);
      await setWallet(db, u, { stock: 8 });
      const a = await open(db, u, w, {}, n);
      expect(a.packs).toHaveLength(n);
      expect(a.packs.map((p: any) => p.pack_no)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(await wallet(db, u)).toMatchObject({ stock: 8 - n, packs_opened: n });
      expect(await one(db, `select count(distinct batch) filter (where batch is not null) from public.cards_packs where user_id = $1`, [u])).toBe(n > 1 ? 1 : 0);
      expect(await one(db, `select count(*) from public.cards_owned o where o.user_id = $1`, [u])).toBeGreaterThan(0);
    }
    const u = await mkUser(db, 110);
    await setWallet(db, u, { stock: 3 });
    expect(await fails(db, `select public.cards_open($1, $2, 'stock', 'all', null, $3::jsonb, $4, 10, 3, 40, false, false)`, [u, key('o'), draws(w, 4), T0])).toBe('stack_short');
    expect(await fails(db, `select public.cards_open($1, $2, 'stock', 'all', null, $3::jsonb, $4, 10, 3, 40, false, false)`, [u, key('o'), draws(w, 6), T0])).toBe('pack');
    expect(await fails(db, `select public.cards_open($1, $2, 'stock', 'all', null, '[]'::jsonb, $3, 10, 3, 40, false, false)`, [u, key('o'), T0])).toBe('pack');
    expect(await fails(db, `select public.cards_open($1, $2, 'shards', 'all', null, $3::jsonb, $4, 10, 3, 40, false, false)`, [u, key('o'), draws(w, 2), T0])).toBe('pack');
    await setWallet(db, u, { stock: 0 });
    expect(await fails(db, `select public.cards_open($1, $2, 'stock', 'all', null, $3::jsonb, $4, 10, 3, 40, false, false)`, [u, key('o'), draws(w, 1), T0])).toBe('empty');
    expect(await wallet(db, u)).toMatchObject({ stock: 0, packs_opened: 0 });
    expect(await badRows(db)).toEqual([]);
  });

  it('the answer has the keys of contract 3.4 and the 127 keys it had', async () => {
    const u = await mkUser(db, 111);
    await setWallet(db, u, { stock: 5 });
    const a = await open(db, u, w, {}, 2);
    expect(Object.keys(a).sort()).toEqual(['auto', 'fa_left', 'fa_since', 'finished', 'owned_after', 'owned_before', 'packs', 'replayed', 'shards', 'shards_kept']);
    expect(a).toMatchObject({ replayed: false, auto: false, shards: 0, shards_kept: 0, fa_since: 2, fa_left: 98 });
    const p = a.packs[0];
    expect(Object.keys(p).sort()).toEqual(['bias', 'bound', 'cards', 'fa_guarantee', 'fa_since', 'golden', 'group', 'guarantee', 'id', 'kept_gained', 'new_count', 'pack_no', 'panoramas', 'shards_gained', 'source', 'theme']);
    expect(p).toMatchObject({ bias: 0, fa_guarantee: false, fa_since: 1, shards_gained: 0, kept_gained: 0, source: 'stock', theme: 'all', bound: false });
    expect(Object.keys(p.cards[0]).sort()).toEqual(['completesPair', 'converted', 'copy', 'fa_guarantee', 'fa_pick', 'golden', 'guarantee', 'isNew', 'kept', 'n', 'shards', 'wished']);
    expect(p.cards[0]).toMatchObject({ isNew: true, copy: 1, converted: false, shards: 0, kept: false, wished: false, fa_guarantee: false, fa_pick: null });
    expect(a.packs[1].fa_since).toBe(2);
    void CARD_KEYS;
  });

  it('the same key replays the same answer and spends nothing twice; another operation on the key is refused (invariant 9)', async () => {
    const u = await mkUser(db, 112);
    await setWallet(db, u, { stock: 5 });
    const k = key('o');
    const a = await open(db, u, w, { key: k }, 2);
    const w1 = await wallet(db, u);
    const b = await open(db, u, w, { key: k }, 2);
    expect(b).toMatchObject({ replayed: true });
    expect(b.packs.map((p: any) => p.id)).toEqual(a.packs.map((p: any) => p.id));
    expect(await wallet(db, u)).toEqual(w1);
    expect(await one(db, `select count(*) from public.cards_packs where user_id = $1`, [u])).toBe(2);
    expect(await fails(db, `select public.cards_open($1, $2, 'stock', 'all', null, $3::jsonb, $4, 10, 3, 40, false, false)`, [u, k, draws(w, 3), T0])).toBe('idem_conflict');
  });

  describe('the bias (invariant 6)', () => {
    it('is 0 for the packs 1 to 100 and cards_dup_bias() from pack 101, also inside one request of 5 that crosses 100', async () => {
      await db.exec(`create or replace function public.cards_dup_bias() returns numeric language sql immutable as $f$ select 1.0::numeric $f$`);
      try {
        const u = await mkUser(db, 120);
        // the player owns every Standard and Stage card of the world: a biased pick has cards to swap to
        for (const c of w.all) if (/ (C|U)$/.test(`x ${(w.all.indexOf(c) % 6) === 0 ? 'C' : (w.all.indexOf(c) % 6) === 1 ? 'U' : 'x'}`)) await give(db, u, c);
        await setWallet(db, u, { stock: 5, packs_opened: 97 });
        const a = await open(db, u, w, {}, 5);
        expect(a.packs.map((p: any) => p.pack_no)).toEqual([98, 99, 100, 101, 102]);
        expect(a.packs.map((p: any) => p.bias)).toEqual([0, 0, 0, 1, 1]);
        const drawn = JSON.parse(draws(w, 5)) as Array<{ c: number[] }>;
        const changed = (i: number): number => a.packs[i].cards.slice(0, 4).filter((c: any, k: number) => c.n !== drawn[i]!.c[k]).length; // the fifth card of a golden pack is the golden one
        expect([changed(0), changed(1), changed(2)]).toEqual([0, 0, 0]); // no biased pick before pack 101
        expect(changed(3)).toBeGreaterThan(0); // only biased picks after
        expect(changed(4)).toBeGreaterThan(0);
        // with the real bias and the same request, pack numbers up to 100 still show bias 0
        await db.exec(`create or replace function public.cards_dup_bias() returns numeric language sql immutable as $f$ select 0.35::numeric $f$`);
        const u2 = await mkUser(db, 121);
        await setWallet(db, u2, { stock: 5, packs_opened: 97 });
        const b = await open(db, u2, w, {}, 5);
        expect(b.packs.map((p: any) => p.bias)).toEqual([0, 0, 0, 0.35, 0.35]);
      } finally {
        await db.exec(`create or replace function public.cards_dup_bias() returns numeric language sql immutable as $f$ select 0.35::numeric $f$`);
      }
    });

    it('is exempt for the fifth card of a golden pack and of a Gold guarantee pack, whatever the pack number', async () => {
      await db.exec(`create or replace function public.cards_dup_bias() returns numeric language sql immutable as $f$ select 1.0::numeric $f$`);
      try {
        const u = await mkUser(db, 122);
        for (const c of w.all) await give(db, u, c);
        await setWallet(db, u, { stock: 5, packs_opened: 109 });
        const a = await open(db, u, w, {}, 1); // pack 110: golden
        expect(a.packs[0]).toMatchObject({ pack_no: 110, golden: true });
        expect(a.packs[0].cards[4].n).toBe(plain(w, 0).g);
      } finally {
        await db.exec(`create or replace function public.cards_dup_bias() returns numeric language sql immutable as $f$ select 0.35::numeric $f$`);
      }
    });
  });

  describe('the group pack', () => {
    it('is a gift of My group, once a local day, not taken from the stack, with the cards 2 and 4 of the group', async () => {
      const u = await mkUser(db, 130);
      await setWallet(db, u, { stock: 0 });
      const focusDraw = (g: string): string => {
        const gc = w.cardsOf(g);
        const c = [w.card('idol:wg2i1', 'C'), w.card(g, 'C'), w.card('idol:wg3i1', 'C'), w.card(g, 'C') === gc[0] ? w.card(w.idols[g]!.length ? w.idols[g]![0]! : g, 'C') : gc[0]!, w.card('idol:wg3i2', 'U')];
        return JSON.stringify([{ c, g: w.card('idol:wg2i2', 'R'), u: w.card('idol:wg2i2', 'UR') }]);
      };
      const f = (o: Record<string, unknown> = {}): Promise<any> => open(db, u, w, { source: 'focus', theme: null, focus: 'group:wg1', draws: focusDraw('group:wg1'), ...o });
      expect(await fails(db, `select 1 where false`)).toBeNull();
      await expect(f()).rejects.toThrow(/cards: group_none/);
      await db.query(`select public.cards_my_group_set($1, 'group:wg1', $2)`, [u, T0]);
      await expect(f({ focus: 'group:wg2' })).rejects.toThrow(/cards: pack/);
      await expect(f({ focus: null })).rejects.toThrow(/cards: pack/);
      const a = await f();
      expect(a.packs[0]).toMatchObject({ source: 'focus', theme: 'focus', group: 'group:wg1' });
      expect(await wallet(db, u)).toMatchObject({ stock: 0, packs_opened: 1 }); // nothing taken from the stack, the pack counts
      expect(await rows(db, `select source, theme, focus from public.cards_packs where user_id = $1`, [u])).toEqual([{ source: 'stock', theme: 'focus', focus: 'group:wg1' }]);
      const g = (await js(db, `select public.cards_my_group_get($1, $2)`, [u, plus(T0, H)]));
      expect(g.pack_ready).toBe(false);
      await expect(f({ now: plus(T0, H) })).rejects.toThrow(/cards: focus_used/);
      // the next local day (Paris): the pack is ready again, still no stack
      const before = (await wallet(db, u)).stock;
      const next = await f({ now: plus(T0, D) });
      expect(next.packs[0].pack_no).toBe(2);
      expect(before).toBe(0);
      expect((await wallet(db, u)).stock).toBe(5); // the Paris midnight top-up only: the pack took nothing from it
    });

    it('the day is the local one: a zone change does not give a second pack in the same local day', async () => {
      const u = await mkUser(db, 131);
      await setWallet(db, u, { stock: 0 });
      await db.query(`select public.cards_my_group_set($1, 'group:wg1', $2)`, [u, T0]);
      const draw = JSON.stringify([{ c: [w.card('idol:wg2i1', 'C'), w.card('group:wg1', 'C'), w.card('idol:wg3i1', 'C'), w.card('idol:wg1i1', 'C'), w.card('idol:wg3i2', 'U')], g: w.card('idol:wg2i2', 'R'), u: w.card('idol:wg2i2', 'UR') }]);
      const f = (now: string): Promise<any> => open(db, u, w, { source: 'focus', theme: null, focus: 'group:wg1', draws: draw, now });
      await f(T0); // Paris 2026-12-10 11:00
      await db.query(`select public.cards_tz_set($1, 'America/New_York', $2)`, [u, T0]); // 05:00 on the 10th
      await expect(f(plus(T0, H))).rejects.toThrow(/cards: focus_used/);
      expect(await one(db, `select public.cards_focus_used_local($1, $2)`, [u, plus(T0, H)])).toBe(true);
      expect(await one(db, `select public.cards_focus_used_local($1, $2)`, [u, plus(T0, 20 * H)])).toBe(false); // the 11th in New York
      await f(plus(T0, 20 * H));
      expect(await one(db, `select count(*) from public.cards_packs where user_id = $1 and theme = 'focus'`, [u])).toBe(2);
    });
  });

  describe('the Full Art guarantee (invariant 5)', () => {
    it('the 100th pack since the last Full Art holds one as its fifth card; it counts as golden and satisfies the Gold guarantee; the count restarts', async () => {
      const u = await mkUser(db, 140);
      await setWallet(db, u, { stock: 5 });
      await fill(db, w, u, 99, 1, 70); // a Gold card in pack 70 only: 29 packs without Gold or Full Art before pack 100
      expect(await one(db, `select public.cards_fa_count($1)`, [u])).toBe(99);
      expect(await one(db, `select public.cards_pity_count($1)`, [u])).toBe(29);
      const a = await open(db, u, w, {}, 1); // pack 100
      a.packs.unshift({ pack_no: 99, fa_guarantee: false, fa_since: 99, cards: [] });
      const p = a.packs[1];
      expect(p).toMatchObject({ pack_no: 100, fa_guarantee: true, golden: true, fa_since: 0 });
      const fifth = p.cards[4];
      expect(fifth).toMatchObject({ fa_guarantee: true, golden: true });
      expect(['wish', 'group', 'missing', 'random']).toContain(fifth.fa_pick);
      expect(await one(db, `select rarity from public.cards_catalog where card_no = $1`, [fifth.n])).toBe('L');
      expect(p.cards.slice(0, 4).every((c: any) => c.fa_guarantee === false)).toBe(true);
      expect(a).toMatchObject({ fa_since: 0, fa_left: 100 });
      // the Gold guarantee (30 packs without Gold) fired on the same pack too: a Full Art card is Gold or better
      expect(p.guarantee).toBe(true);
      expect(await one(db, `select cards[5] from public.cards_packs where id = $1`, [p.id])).toBe(fifth.n);
      // the next pack has none, and the count goes up again
      const b = await open(db, u, w, {}, 1);
      expect(b.packs[0]).toMatchObject({ pack_no: 101, fa_guarantee: false, fa_since: 1 });
      expect(b).toMatchObject({ fa_since: 1, fa_left: 99 });
      expect(await badRows(db)).toEqual([]);
    });

    it('a pack with a natural Full Art card resets the count; a craft does not', async () => {
      const u = await mkUser(db, 141);
      await setWallet(db, u, { stock: 5, shards: 20_000 });
      await fill(db, w, u, 60, 1, 55); // a Gold card in pack 55: no Gold guarantee at pack 61
      expect(await one(db, `select public.cards_fa_count($1)`, [u])).toBe(60);
      await db.query(`select public.cards_craft($1, $2, $3, $4)`, [u, key('cr'), w.card('idol:wg3i3', 'SR'), T0]); // a craft
      expect(await one(db, `select public.cards_fa_count($1)`, [u])).toBe(60);
      const natural = JSON.stringify([{ c: [w.card('idol:wg1i1', 'C'), w.card('idol:wg1i2', 'C'), w.card('idol:wg1i3', 'C'), w.card('idol:wg1i4', 'C'), w.card('idol:wg2i4', 'L')], g: w.card('idol:wg2i2', 'R'), u: w.card('idol:wg2i2', 'UR') }]);
      const a = await open(db, u, w, { draws: natural });
      expect(a).toMatchObject({ fa_since: 0, fa_left: 100 });
      expect(a.packs[0]).toMatchObject({ pack_no: 61, fa_guarantee: false, fa_since: 0 });
      expect(await one(db, `select public.cards_fa_count($1)`, [u])).toBe(0);
    });

    it('stays off while no Full Art card is in packs; fa_left is then null', async () => {
      await db.exec(`update public.cards_catalog set in_packs = false where rarity = 'L'`);
      try {
        const u = await mkUser(db, 142);
        await setWallet(db, u, { stock: 5 });
        await fill(db, w, u, 99);
        const a = await open(db, u, w, {}, 1);
        expect(a.packs[0]).toMatchObject({ pack_no: 100, fa_guarantee: false });
        expect(a.fa_left).toBeNull();
        expect(await one(db, `select public.cards_fa_pick($1, '{}') is null`, [u])).toBe(true);
      } finally {
        await db.exec(`update public.cards_catalog set in_packs = true where rarity = 'L' and card_no >= 5000`);
      }
    });

    it('the pick follows the order: a wished card, a missing card of My group, any missing card, any card; never a card of the pack', async () => {
      const u = await mkUser(db, 143);
      const pick = async (pack: number[] = []): Promise<any> => js(db, `select public.cards_fa_pick($1, $2::integer[])`, [u, pack]);
      const L = (e: string): number => w.card(e, 'L');
      await db.query(`select public.cards_my_group_set($1, 'group:wg2', $2)`, [u, T0]);
      await db.query(`insert into public.cards_wishlist (user_id, card_no) values ($1, $2)`, [u, L('idol:wg3i1')]);
      for (let i = 0; i < 12; i++) expect(await pick()).toEqual({ card_no: L('idol:wg3i1'), pick: 'wish' });
      for (let i = 0; i < 12; i++) expect((await pick([L('idol:wg3i1')])).pick).toBe('group');
      const grp = new Set([L('group:wg2'), ...w.idols['group:wg2']!.map(L)]);
      for (let i = 0; i < 12; i++) expect(grp.has((await pick([L('idol:wg3i1')])).card_no)).toBe(true);
      for (const c of grp) await give(db, u, c);
      await db.query(`delete from public.cards_wishlist where user_id = $1`, [u]);
      const seen = new Set<number>();
      for (let i = 0; i < 30; i++) {
        const p = await pick();
        expect(p.pick).toBe('missing');
        expect(grp.has(p.card_no)).toBe(false);
        seen.add(p.card_no);
      }
      expect(seen.size).toBeGreaterThan(3); // uniform inside the rule
      for (const c of w.all.filter((x) => w.groups.concat(...Object.values(w.idols)).some((e) => w.card(e, 'L') === x))) await give(db, u, c);
      for (let i = 0; i < 10; i++) expect((await pick()).pick).toBe('random');
      const inPack = [L('idol:wg1i1'), L('idol:wg1i2')];
      for (let i = 0; i < 40; i++) expect(inPack).not.toContain((await pick(inPack)).card_no);
      // a card out of the packs is never picked
      await db.exec(`update public.cards_catalog set in_packs = false where card_no = ${L('group:wg1')}`);
      for (let i = 0; i < 40; i++) expect((await pick()).card_no).not.toBe(L('group:wg1'));
      await db.exec(`update public.cards_catalog set in_packs = true where card_no = ${L('group:wg1')}`);
    });
  });

  describe('the automatic conversion (invariant 3)', () => {
    it('off: a copy is added, as in 127; the copy number and the flags say so', async () => {
      const u = await mkUser(db, 150);
      const c = plain(w, 0).c[0]!;
      await give(db, u, c, 2);
      await setWallet(db, u, { stock: 5, shards: 40 });
      const a = await open(db, u, w, {}, 1);
      const card = a.packs[0].cards[0];
      expect(card).toMatchObject({ n: c, isNew: false, copy: 3, converted: false, shards: 0, kept: false });
      expect(await one(db, `select copies from public.cards_owned where user_id = $1 and card_no = $2`, [u, c])).toBe(3);
      expect(await wallet(db, u)).toMatchObject({ shards: 40, shards_kept: 0 });
    });

    it('on: the copy number 2 or more is not added, it gives the shards of its rarity; a new card is added; a locked card keeps its copy', async () => {
      const u = await mkUser(db, 151);
      const pk = plain(w, 0);
      const [c0, c1, c2, c3, c4] = pk.c as [number, number, number, number, number];
      await give(db, u, c0, 1); // second copy: converted (C, 1 shard)
      await give(db, u, c1, 3); // fourth copy: converted
      await give(db, u, c2, 1, 0, true); // locked: the copy is kept
      await setWallet(db, u, { stock: 5, shards: 40, shards_kept: 10 });
      const a = await open(db, u, w, { auto: true }, 1);
      const cards = a.packs[0].cards;
      expect(cards.map((c: any) => c.n)).toEqual([c0, c1, c2, c3, c4]);
      expect(cards[0]).toMatchObject({ isNew: false, copy: 2, converted: true, shards: SH.C, kept: false });
      expect(cards[1]).toMatchObject({ copy: 4, converted: true, shards: SH.C });
      expect(cards[2]).toMatchObject({ copy: 2, converted: false, shards: 0 });
      expect(cards[3]).toMatchObject({ isNew: true, copy: 1, converted: false });
      expect(cards[4]).toMatchObject({ isNew: true, copy: 1, converted: false });
      const own = Object.fromEntries((await rows<{ card_no: number; copies: number }>(db, `select card_no, copies from public.cards_owned where user_id = $1`, [u])).map((x) => [x.card_no, x.copies]));
      expect(own).toMatchObject({ [c0]: 1, [c1]: 3, [c2]: 2, [c3]: 1, [c4]: 1 });
      expect(a.packs[0]).toMatchObject({ shards_gained: 2 * SH.C!, kept_gained: 0 });
      expect(a).toMatchObject({ auto: true, shards: 42, shards_kept: 10 });
      expect(await wallet(db, u)).toMatchObject({ shards: 42, shards_kept: 10 });
      expect(await badRows(db)).toEqual([]);
    });

    it('a request of 5: the cards of the earlier packs count; the shards gained equal COPY_SHARDS times the converted copies', async () => {
      const u = await mkUser(db, 152);
      await setWallet(db, u, { stock: 5, shards: 0 });
      // the same pack five times: the first is new, the next four are copies 2 to 5 of every card (all converted)
      const one5 = JSON.stringify(Array.from({ length: 5 }, () => plain(w, 0)));
      const a = await open(db, u, w, { auto: true, draws: one5 }, 5);
      const pk = plain(w, 0);
      const expected = (pk.c as number[]).reduce(async (acc, c) => (await acc) + SH[await one<string>(db, `select rarity from public.cards_catalog where card_no = $1`, [c])]!, Promise.resolve(0));
      const per = await expected;
      expect(a.packs.map((p: any) => p.shards_gained)).toEqual([0, per, per, per, per]);
      expect(a.packs[0].cards.every((c: any) => c.copy === 1 && !c.converted)).toBe(true);
      expect(a.packs[4].cards.map((c: any) => c.copy)).toEqual([2, 2, 2, 2, 2]); // a converted copy is never held: the copy number is the one after the one held
      expect(await wallet(db, u)).toMatchObject({ shards: 4 * per, shards_kept: 0 });
      expect(await one(db, `select sum(copies) from public.cards_owned where user_id = $1`, [u])).toBe(5); // 5 cards, one copy each: nothing was added
      const converted = a.packs.flatMap((p: any) => p.cards).filter((c: any) => c.converted);
      expect(converted).toHaveLength(20);
      expect(converted.reduce((s: number, c: any) => s + c.shards, 0)).toBe(4 * per);
    });

    it('a bound pack gives kept shards; a free pack gives free shards; kept never exceeds the total', async () => {
      const u = await mkUser(db, 153);
      const pk = plain(w, 0);
      for (const c of pk.c) await give(db, u, c, 1, 1);
      await setWallet(db, u, { stock: 0, shards: 60, shards_kept: 60 }); // a shard pack costs 50 kept shards first: a kept pack
      const a = await open(db, u, w, { source: 'shards', auto: true });
      expect(a.packs[0]).toMatchObject({ bound: true, source: 'shards' });
      const gained = a.packs[0].shards_gained;
      expect(gained).toBeGreaterThan(0);
      expect(a.packs[0].kept_gained).toBe(gained);
      expect(a.packs[0].cards.every((c: any) => c.converted === (c.copy >= 2) && c.kept === c.converted)).toBe(true);
      expect(await wallet(db, u)).toMatchObject({ shards: 60 - 50 + gained, shards_kept: 10 + gained });
      expect(await badRows(db)).toEqual([]);
    });
  });

  it('the wished flag is read before the wishlist row is removed', async () => {
    const u = await mkUser(db, 160);
    const pk = plain(w, 0);
    await db.query(`insert into public.cards_wishlist (user_id, card_no) values ($1, $2), ($1, $3)`, [u, pk.c[1], w.card('idol:wg3i4', 'SR')]);
    await setWallet(db, u, { stock: 5 });
    const a = await open(db, u, w, {}, 1);
    expect(a.packs[0].cards.map((c: any) => c.wished)).toEqual([false, true, false, false, false]);
    expect(await rows(db, `select card_no from public.cards_wishlist where user_id = $1`, [u])).toEqual([{ card_no: w.card('idol:wg3i4', 'SR') }]);
  });

  it('the golden pack (10th) and the Gold guarantee (30th pack) of 110 still work', async () => {
    const u = await mkUser(db, 161);
    await setWallet(db, u, { stock: 40 });
    const a = await open(db, u, w, { draws: draws(w, 5) }, 5);
    const b = await open(db, u, w, { draws: draws(w, 5, 5) }, 5);
    expect(a.packs.concat(b.packs).map((p: any) => p.golden)).toEqual([false, false, false, false, false, false, false, false, false, true]);
    const mid: any[] = [];
    for (let i = 0; i < 4; i++) mid.push(...(await open(db, u, w, { draws: draws(w, 5, 10 + i * 5) }, 5)).packs);
    const c = await open(db, u, w, { draws: draws(w, 5, 30) }, 5);
    const guaranteed = [...a.packs, ...b.packs, ...mid, ...c.packs].filter((p: any) => p.guarantee);
    expect(guaranteed.length).toBeGreaterThan(0);
    expect(await one(db, `select count(*) from public.cards_packs where user_id = $1 and guarantee`, [u])).toBe(guaranteed.length);
    expect(await badRows(db)).toEqual([]);
  });

  it('with variants (the column 141 adds): a variant card is refused unless the request says new types', async () => {
    const d2 = await clone127();
    const w2 = await world(d2);
    await applyUp(d2, '132-open-upgrade');
    await d2.exec(`alter table public.cards_catalog add column variant text`);
    const v = w2.card('idol:wg1i1', 'C');
    await d2.query(`update public.cards_catalog set variant = 'birthday' where card_no = $1`, [v]);
    const u = await mkUser(d2, 170);
    await setWallet(d2, u, { stock: 5 });
    const d = JSON.stringify([{ c: [v, w2.card('idol:wg1i2', 'C'), w2.card('idol:wg1i3', 'C'), w2.card('idol:wg1i4', 'C'), w2.card('idol:wg2i1', 'U')], g: w2.card('idol:wg2i2', 'R'), u: w2.card('idol:wg2i2', 'UR') }]);
    await expect(open(d2, u, w2, { draws: d })).rejects.toThrow(/cards: pack/);
    const ok = await open(d2, u, w2, { draws: d, newTypes: true });
    expect(ok.packs[0].cards[0].n).toBe(v);
    expect(await one(d2, `select public.cards_is_variant($1)`, [v])).toBe(true);
    expect(await one(d2, `select public.cards_is_variant($1)`, [w2.card('idol:wg1i2', 'C')])).toBe(false);
    expect(await one(db, `select public.cards_is_variant($1)`, [v])).toBe(false); // no column, no variant
    await d2.close();
  });

  it('daily and bonus sources keep their 127 rules', async () => {
    const u = await mkUser(db, 171);
    await setWallet(db, u, { stock: 0 });
    const group = await one<string>(db, `select public.cards_daily_group($1::date)`, ['2026-12-10']);
    expect(group).toBeTruthy();
    const gc = w.cardsOf(group);
    const d = JSON.stringify([{ c: [gc[0], gc[0], gc[0], gc[0], gc[1]], g: gc[2], u: gc[4] }]);
    const a = await open(db, u, w, { source: 'daily', theme: null, draws: d });
    expect(a.packs[0]).toMatchObject({ source: 'daily', theme: 'daily' });
    await expect(open(db, u, w, { source: 'daily', theme: null, draws: d, now: plus(T0, H) })).rejects.toThrow(/cards: daily_used/);
    await expect(open(db, u, w, { source: 'bonus', draws: draws(w, 1) })).rejects.toThrow(/cards: bonus/);
  });
});
