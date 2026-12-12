// CARDS-UPGRADE-1 lane A: the proofs of 137 (the reusable invite link and its reward) on PGlite. Contract section 4, invariants 1, 8, 9.
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

import { applyUp, badRows, clone127, D, fails, give, H, js, key, mkUser, one, open, plus, rows, setWallet, T0, uid, wallet, world, type Db, type World } from './upgrade-fixture';

const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{8}$/;
const code = (n: number): string => `ABCD${String(n).padStart(4, '0')}`.replace(/[ILOU]/g, 'X');

describe('137: invites', () => {
  let db: Db;
  let w: World;
  beforeAll(async () => {
    db = await clone127();
    w = await world(db);
    await applyUp(db);
  });
  const mk = async (inviter: string, c: string, at = T0): Promise<any> => js(db, `select public.cards_invite_set($1, 'new', $2, $3)`, [inviter, c, at]);
  const accept = (u: string, c: string, at = T0, k = key('iv')): Promise<any> => js(db, `select public.cards_invite_accept($1, $2, $3, $4)`, [u, k, c, at]);

  it('one active link per player; a new one revokes the old; 3 new links a Paris day; the code has the friend code alphabet', async () => {
    const u = await mkUser(db, 200);
    expect(await js(db, `select public.cards_invite_get($1)`, [u])).toEqual({ link: null, rewarded: 0, reward_cap: 10, reward_packs: 1, friends: 0, friend_cap: 100 });
    const a = await mk(u, code(1));
    expect(a.link).toMatchObject({ code: code(1), uses: 0, cap: 50 });
    expect(code(1)).toMatch(CODE_RE);
    const b = await mk(u, code(2), plus(T0, H));
    expect(b.link.code).toBe(code(2));
    expect(await rows(db, `select code, revoked_at is not null as revoked from public.cards_invites where user_id = $1 order by code`, [u])).toEqual([{ code: code(1), revoked: true }, { code: code(2), revoked: false }]);
    await mk(u, code(3), plus(T0, 2 * H));
    expect(await fails(db, `select public.cards_invite_set($1, 'new', $2, $3)`, [u, code(4), plus(T0, 3 * H)])).toBe('invite_new_limit');
    // the next Paris day: allowed again
    expect((await mk(u, code(4), plus(T0, D))).link.code).toBe(code(4));
    expect(await one(db, `select count(*) from public.cards_invites where user_id = $1 and revoked_at is null`, [u])).toBe(1);
    // the unique index forbids a second active link
    await expect(db.query(`insert into public.cards_invites (code, user_id, created_at) values ($1, $2, $3)`, [code(9), u, T0])).rejects.toThrow(/cards_invites_active_idx/);
    // a bad code, a bad action, a code already used
    expect(await fails(db, `select public.cards_invite_set($1, 'new', 'abc', $2)`, [u, plus(T0, 2 * D)])).toBe('pack');
    expect(await fails(db, `select public.cards_invite_set($1, 'new', 'ABCDEFGI', $2)`, [u, plus(T0, 2 * D)])).toBe('pack'); // I is not in the alphabet
    expect(await fails(db, `select public.cards_invite_set($1, 'burn', null, $2)`, [u, T0])).toBe('pack');
    expect(await fails(db, `select public.cards_invite_set($1, 'new', $2, $3)`, [u, code(1), plus(T0, 2 * D)])).toBe('pack');
    const r = await js(db, `select public.cards_invite_set($1, 'revoke', null, $2)`, [u, plus(T0, 2 * D)]);
    expect(r.link).toBeNull();
    // a player without a nickname cannot make a link
    const nn = await mkUser(db, 201, null);
    expect(await fails(db, `select public.cards_invite_set($1, 'new', $2, $3)`, [nn, code(5), T0])).toBe('no_nickname');
  });

  it('the peek never raises: valid, revoked, full, unknown; it shows the nickname and up to 3 cards of a valid link only', async () => {
    const u = await mkUser(db, 202, 'peeker');
    for (const c of [w.card('idol:wg1i1', 'L'), w.card('idol:wg1i2', 'UR'), w.card('idol:wg1i3', 'C'), w.card('idol:wg1i4', 'C')]) await give(db, u, c);
    await mk(u, code(10));
    const ok = await js(db, `select public.cards_invite_peek($1)`, [code(10).toLowerCase()]);
    expect(ok).toMatchObject({ code: code(10), valid: true, nickname: 'peeker' });
    expect(ok.cards).toHaveLength(3);
    expect(ok.cards.slice(0, 2)).toEqual([w.card('idol:wg1i1', 'L'), w.card('idol:wg1i2', 'UR')]);
    expect(await js(db, `select public.cards_invite_peek('ZZZZZZZZ')`)).toEqual({ code: 'ZZZZZZZZ', valid: false, nickname: null, cards: [] });
    expect(await js(db, `select public.cards_invite_peek(null)`)).toMatchObject({ valid: false, nickname: null });
    await db.query(`update public.cards_invites set uses = 50 where code = $1`, [code(10)]);
    expect(await js(db, `select public.cards_invite_peek($1)`, [code(10)])).toMatchObject({ valid: false, nickname: null, cards: [] });
    await db.query(`update public.cards_invites set uses = 3 where code = $1`, [code(10)]);
    await js(db, `select public.cards_invite_set($1, 'revoke', null, $2)`, [u, T0]);
    expect(await js(db, `select public.cards_invite_peek($1)`, [code(10)])).toMatchObject({ valid: false, nickname: null });
  });

  it('accepting makes the friendship both ways and counts a use; the errors are the contract\'s', async () => {
    const inviter = await mkUser(db, 210, 'inviter210');
    const a = await mkUser(db, 211);
    await mk(inviter, code(20));
    const r = await accept(a, code(20));
    expect(r).toMatchObject({ friend: 'inviter210', already: false, replayed: false });
    expect(await rows(db, `select user_id, friend_id from public.cards_friends where user_id in ($1, $2) order by user_id`, [inviter, a])).toEqual([
      { user_id: inviter, friend_id: a }, { user_id: a, friend_id: inviter }]);
    expect((await js(db, `select public.cards_invite_get($1)`, [inviter])).link.uses).toBe(1);
    expect((await js(db, `select public.cards_invite_get($1)`, [inviter])).friends).toBe(1);
    // already friends: no error, no second use
    const again = await accept(a, code(20));
    expect(again).toMatchObject({ already: true, reward: 'none' });
    expect((await js(db, `select public.cards_invite_get($1)`, [inviter])).link.uses).toBe(1);
    expect(await fails(db, `select public.cards_invite_accept($1, $2, $3, $4)`, [inviter, key('iv'), code(20), T0])).toBe('self');
    expect(await fails(db, `select public.cards_invite_accept($1, $2, 'ZZZZZZZZ', $3)`, [a, key('iv'), T0])).toBe('invite_invalid');
    expect(await fails(db, `select public.cards_invite_accept($1, 'abc', $2, $3)`, [a, code(20), T0])).toBe('key');
    const nn = await mkUser(db, 212, null);
    expect(await fails(db, `select public.cards_invite_accept($1, $2, $3, $4)`, [nn, key('iv'), code(20), T0])).toBe('no_nickname');
    await js(db, `select public.cards_invite_set($1, 'revoke', null, $2)`, [inviter, T0]);
    const b = await mkUser(db, 213);
    expect(await fails(db, `select public.cards_invite_accept($1, $2, $3, $4)`, [b, key('iv'), code(20), T0])).toBe('invite_revoked');
    // the link is full at 50 uses
    await mk(inviter, code(21), plus(T0, H));
    await db.query(`update public.cards_invites set uses = 50 where code = $1`, [code(21)]);
    expect(await fails(db, `select public.cards_invite_accept($1, $2, $3, $4)`, [b, key('iv'), code(21), T0])).toBe('invite_full');
    expect(await badRows(db)).toEqual([]);
  });

  it('the friend limit of 100 holds for both players', async () => {
    const inviter = await mkUser(db, 220);
    const a = await mkUser(db, 221);
    await mk(inviter, code(30));
    for (let i = 0; i < 100; i++) {
      const f = await mkUser(db, 5000 + i);
      await db.query(`insert into public.cards_friends (user_id, friend_id, created_at) values ($1, $2, $3)`, [a, f, T0]);
    }
    expect(await fails(db, `select public.cards_invite_accept($1, $2, $3, $4)`, [a, key('iv'), code(30), T0])).toBe('friend_limit');
    expect(await one(db, `select count(*) from public.cards_friends where user_id = $1`, [a])).toBe(100);
  });

  describe('the reward (invariant 8)', () => {
    it('a new player who has not opened a pack: pending, then paid once after the first open, a pack in both stacks', async () => {
      const inviter = await mkUser(db, 230);
      const a = await mkUser(db, 231);
      await setWallet(db, inviter, { stock: 3 });
      await mk(inviter, code(40));
      const r = await accept(a, code(40));
      expect(r.reward).toBe('pending');
      expect(await rows(db, `select reward, paid_at from public.cards_invite_uses where invited = $1`, [a])).toEqual([{ reward: 'pending', paid_at: null }]);
      expect((await wallet(db, a)).stock).toBe(5);
      expect(await js(db, `select public.cards_invite_settle($1, $2)`, [a, T0])).toEqual({ paid: false }); // no pack opened yet
      await open(db, a, w, {}, 1);
      expect((await wallet(db, a)).stock).toBe(4);
      expect(await js(db, `select public.cards_invite_settle($1, $2)`, [a, plus(T0, 1000)])).toEqual({ paid: true });
      expect((await wallet(db, a)).stock).toBe(5);
      expect((await wallet(db, inviter)).stock).toBe(4);
      expect(await js(db, `select public.cards_invite_settle($1, $2)`, [a, plus(T0, 2000)])).toEqual({ paid: false }); // paid once
      expect((await wallet(db, inviter)).stock).toBe(4);
      expect((await rows<{ reward: string; paid_at: string }>(db, `select reward, paid_at from public.cards_invite_uses where invited = $1`, [a]))[0]).toMatchObject({ reward: 'paid' });
      expect((await js(db, `select public.cards_invite_get($1)`, [inviter])).rewarded).toBe(1);
      expect(await js(db, `select public.cards_invite_settle($1, $2)`, [await mkUser(db, 232), T0])).toEqual({ paid: false });
    });

    it('a new player who already opened a pack is paid at once', async () => {
      const inviter = await mkUser(db, 240);
      const a = await mkUser(db, 241);
      await setWallet(db, inviter, { stock: 3 });
      await setWallet(db, a, { stock: 2, packs_opened: 1, created_at: plus(T0, -H) });
      await mk(inviter, code(41));
      expect((await accept(a, code(41))).reward).toBe('paid');
      expect(await wallet(db, a)).toMatchObject({ stock: 3 });
      expect(await wallet(db, inviter)).toMatchObject({ stock: 4 });
    });

    it('an old account makes the friendship only; so does a second link of a player who was invited already', async () => {
      const inviter = await mkUser(db, 250);
      const other = await mkUser(db, 251);
      const old = await mkUser(db, 252);
      await setWallet(db, old, { stock: 2, created_at: plus(T0, -3 * D) });
      await mk(inviter, code(42));
      expect((await accept(old, code(42))).reward).toBe('none');
      expect(await wallet(db, old)).toMatchObject({ stock: 2 });
      expect(await one(db, `select count(*) from public.cards_friends where user_id = $1`, [old])).toBe(1);
      // the new player invited twice
      const fresh = await mkUser(db, 253);
      await mk(inviter, code(43), plus(T0, H));
      expect((await accept(fresh, code(43))).reward).toBe('pending');
      await mk(other, code(44));
      expect((await accept(fresh, code(44))).reward).toBe('none');
      expect(await one(db, `select count(*) from public.cards_invite_uses where invited = $1`, [fresh])).toBe(1);
      expect(await one(db, `select count(*) from public.cards_friends where user_id = $1`, [fresh])).toBe(2);
    });

    it('review R2-7: the age of the player is the age of the ACCOUNT, not of the wallet that accepting creates', async () => {
    const inviter = await mkUser(db, 280);
    await mk(inviter, code(70));
    // an old account that never had a wallet: accepting creates the wallet now, the account is 3 days old: friendship only
    const old = await mkUser(db, 281);
    await db.query(`update auth.users set created_at = $2::timestamptz where id = $1`, [old, plus(T0, -3 * D)]);
    expect(await one(db, `select count(*) from public.cards_wallets where user_id = $1`, [old])).toBe(0);
    expect((await accept(old, code(70))).reward).toBe('none');
    expect(await one(db, `select count(*) from public.cards_friends where user_id = $1`, [old])).toBe(1);
    expect(await one(db, `select count(*) from public.cards_invite_uses where invited = $1 and reward = 'none'`, [old])).toBe(1);
    // a new account without a wallet is still a new player (pending until the first pack)
    const fresh = await mkUser(db, 282);
    await db.query(`update auth.users set created_at = $2::timestamptz where id = $1`, [fresh, plus(T0, -H)]);
    expect((await accept(fresh, code(70))).reward).toBe('pending');
    // the 48 hour edge
    const edge = await mkUser(db, 283);
    await db.query(`update auth.users set created_at = $2::timestamptz where id = $1`, [edge, plus(T0, -48 * H - 1000)]);
    expect((await accept(edge, code(70))).reward).toBe('none');
  });

  it('an inviter is rewarded 10 times at most (paid and pending count); the 11th link use still makes the friendship', async () => {
      const inviter = await mkUser(db, 260);
      await mk(inviter, code(50));
      const got: string[] = [];
      for (let i = 0; i < 14; i++) {
        const f = await mkUser(db, 6000 + i);
        got.push((await accept(f, code(50), plus(T0, i * 1000))).reward);
      }
      expect(got.filter((x) => x === 'pending')).toHaveLength(10);
      expect(got.filter((x) => x === 'none')).toHaveLength(4);
      expect(await one(db, `select count(*) from public.cards_friends where user_id = $1`, [inviter])).toBe(14);
      expect((await js(db, `select public.cards_invite_get($1)`, [inviter])).link.uses).toBe(14);
      // settle them all: the inviter gets 10 packs, never 11
      const before = (await wallet(db, inviter)).stock;
      for (let i = 0; i < 14; i++) {
        const f = uid(6000 + i);
        await setWallet(db, f, { stock: 5, packs_opened: 1, created_at: plus(T0, 0) });
        await db.query(`select public.cards_invite_settle($1, $2)`, [f, plus(T0, H)]);
      }
      expect((await wallet(db, inviter)).stock).toBe(Math.min(500, before + 10));
      expect(await one(db, `select count(*) from public.cards_invite_uses where inviter = $1 and reward = 'paid' and paid_at is not null`, [inviter])).toBe(10);
      expect(await badRows(db)).toEqual([]);
    });
  });

  it('the same key replays the answer and rewards nothing twice; another operation on the key is refused (invariant 9)', async () => {
    const inviter = await mkUser(db, 270);
    const a = await mkUser(db, 271);
    await mk(inviter, code(60));
    const k = key('iv');
    const r = await accept(a, code(60), T0, k);
    const rep = await accept(a, code(60), plus(T0, H), k);
    expect(rep).toMatchObject({ friend: r.friend, reward: r.reward, replayed: true });
    expect((await js(db, `select public.cards_invite_get($1)`, [inviter])).link.uses).toBe(1);
    expect(await fails(db, `select public.cards_welcome_claim($1, $2, $3)`, [a, k, T0])).toBe('idem_conflict');
    // a replay still answers when the link was revoked since
    await js(db, `select public.cards_invite_set($1, 'revoke', null, $2)`, [inviter, plus(T0, 2 * H)]);
    expect(await accept(a, code(60), plus(T0, 3 * H), k)).toMatchObject({ replayed: true });
  });
});
