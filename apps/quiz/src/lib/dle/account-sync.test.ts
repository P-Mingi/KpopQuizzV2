// STREAK-SYNC (owner decision of 2026-12-23): the browser side of the sync (account-sync.ts and the union of local.ts), on PGlite with L58 and on a Map for the
// storage. Fixed clock (PGlite now() follows Date). Proof: the union on screen (device days kept, account days added, the streak recomputed on it), the claim of
// the device once per account, a device shared by two accounts, signed out, and the fall back to the device with no error when L58 is not applied or the network fails.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { accountKey, syncAccount } from './account-sync';
import { rpcAs } from './game-fixture';
import { exportData, gameStats, getToken, readDeviceHistory, readHistory, recordPlay, universeStreak } from './local';
import { freshDb, MIGRATIONS, one } from './pglite-harness';

import type { DleRpc } from './client';
import type { KeyStore } from './local';
import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const NOON = new Date('2026-03-20T12:00:00Z');
const TODAY = '2026-03-20';
const U1 = '00000000-0000-4000-8000-0000000000c1';
const U2 = '00000000-0000-4000-8000-0000000000c2';
const G = 'kpopdle-idol';

function mapStore(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}
const rpcFor = (db: PGlite, sub: string | undefined): DleRpc => (fn, args) => rpcAs(db, fn, args, sub ? { sub } : {});

let db: PGlite;
let bare: PGlite;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  db = await freshDb();
  bare = await freshDb(); // no L58: the functions do not exist yet
  await db.exec(readFileSync(path.join(MIGRATIONS, 'launch', 'L58-l1-dle-streak-sync.sql'), 'utf8'));
  await db.exec(`insert into auth.users (id) values ('${U1}'), ('${U2}')`);
  // U1 played 2026-03-17 and 2026-03-18 on another device (account plays).
  for (const [d, k] of [['2026-03-17', 'a'], ['2026-03-18', 'b']] as const) {
    await db.exec(`insert into public.dle_plays (game_id, play_date, token_hash, user_id, guesses, status, started_at, finished_at)
      values ('${G}', '${d}', md5('${k}1') || md5('${k}2'), '${U1}', array['x','y']::text[], 'won', '${d} 10:00+00', '${d} 10:01+00')`);
  }
});

afterAll(async () => {
  await db.close();
  await bare.close();
  vi.useRealTimers();
});

describe('the union on screen', () => {
  it('signed in: the account days join the device days, the device writes stay on the device, the streak runs over the union', async () => {
    const store = mapStore();
    recordPlay(store, G, '2026-03-19', { won: true, guesses: 4 });
    recordPlay(store, G, TODAY, { won: false, guesses: 9 });
    expect(universeStreak(readHistory(store), [G], TODAY)).toBe(2);
    expect(await syncAccount(rpcFor(db, U1), store, U1)).toBe('synced');
    expect(Object.keys(readHistory(store)[G]!).sort()).toEqual(['2026-03-17', '2026-03-18', '2026-03-19', TODAY]);
    expect(universeStreak(readHistory(store), [G], TODAY)).toBe(4);
    expect(gameStats(readHistory(store), G, TODAY)).toMatchObject({ plays: 4, wins: 3, streak: 4, bestStreak: 4 });
    // The device's own history (export, transfer) is unchanged: only its plays.
    expect(Object.keys(readDeviceHistory(store)[G]!).sort()).toEqual(['2026-03-19', TODAY]);
    expect(Object.keys((JSON.parse(exportData(store)) as { history: Record<string, object> }).history[G]!)).toHaveLength(2);
  });

  it('on a day both have, the device play stays', async () => {
    const store = mapStore();
    recordPlay(store, G, '2026-03-18', { won: false, guesses: 7 });
    await syncAccount(rpcFor(db, U1), store, U1);
    expect(readHistory(store)[G]!['2026-03-18']).toEqual({ won: false, guesses: 7 });
  });

  it('signed out: the account days leave the screen, the device days stay', async () => {
    const store = mapStore();
    recordPlay(store, G, TODAY, { won: true, guesses: 1 });
    await syncAccount(rpcFor(db, U1), store, U1);
    expect(Object.keys(readHistory(store)[G]!)).toHaveLength(3);
    expect(await syncAccount(rpcFor(db, undefined), store, null)).toBe('signed_out');
    expect(Object.keys(readHistory(store)[G]!)).toEqual([TODAY]);
  });
});

describe('the claim of the device', () => {
  it('gives the device guest plays to the account once; the next syncs do not claim again', async () => {
    const store = mapStore();
    const token = getToken(store);
    await db.exec(`insert into public.dle_plays (game_id, play_date, token_hash, user_id, guesses, status, started_at, finished_at)
      values ('${G}', '2026-03-15', encode(sha256(convert_to('${token}', 'UTF8')), 'hex'), null, array['x']::text[], 'won', '2026-03-15 10:00+00', '2026-03-15 10:01+00')`);
    const calls: string[] = [];
    const rpc: DleRpc = (fn, args) => { calls.push(fn); return rpcAs(db, fn, args, { sub: U2 }); };
    expect(await syncAccount(rpc, store, U2)).toBe('synced');
    expect(await one<string>(db, `select user_id::text from public.dle_plays where play_date = '2026-03-15' and game_id = '${G}' and user_id is not null`)).toBe(U2);
    expect(Object.keys(readHistory(store)[G]!)).toContain('2026-03-15');
    await syncAccount(rpc, store, U2);
    expect(calls).toEqual(['dle_claim_device', 'dle_my_days', 'dle_my_days']);
  });

  it('a device shared by two accounts: the second account claims nothing, sees only its own days, and never retries the claim', async () => {
    const store = mapStore();
    const token = getToken(store);
    await db.exec(`insert into public.dle_plays (game_id, play_date, token_hash, user_id, guesses, status, started_at, finished_at)
      values ('${G}', '2026-03-14', encode(sha256(convert_to('${token}', 'UTF8')), 'hex'), '${U1}', array['x']::text[], 'won', '2026-03-14 10:00+00', '2026-03-14 10:01+00')`);
    const calls: string[] = [];
    const rpc: DleRpc = (fn, args) => { calls.push(fn); return rpcAs(db, fn, args, { sub: U2 }); };
    expect(await syncAccount(rpc, store, U2)).toBe('synced');
    expect(Object.keys(readHistory(store)[G] ?? {})).not.toContain('2026-03-14');
    expect(Object.keys(readHistory(store)[G] ?? {})).not.toContain('2026-03-17');
    await syncAccount(rpc, store, U2);
    expect(calls.filter((c) => c === 'dle_claim_device')).toHaveLength(1);
    // Then U1 signs in on that device: the claim runs for U1, and U2's days leave the screen.
    const u2Days = Object.keys(readHistory(store)[G] ?? {});
    await syncAccount(rpcFor(db, U1), store, U1);
    const shown = Object.keys(readHistory(store)[G] ?? {});
    expect(shown).toEqual(expect.arrayContaining(['2026-03-14', '2026-03-17', '2026-03-18']));
    expect(u2Days).toEqual(['2026-03-15']);
    expect(shown).not.toContain('2026-03-15');
  });
});

describe('what the device keeps of the account', () => {
  it('never the account id: a sha256 of it, and nothing at all after sign-out', async () => {
    const store = mapStore();
    await syncAccount(rpcFor(db, U1), store, U1);
    const all = [...store.map.values()].join('\n');
    expect(all).not.toContain(U1);
    expect(all).toContain(await accountKey(U1));
    expect(await accountKey(U1)).toMatch(/^[0-9a-f]{64}$/);
    await syncAccount(rpcFor(db, undefined), store, null);
    expect([...store.map.keys()].sort()).toEqual(['dle:v1:token']);
  });

  it('a guest play made after sign-out is claimed when the same account signs in again', async () => {
    const store = mapStore();
    const token = getToken(store);
    const calls: string[] = [];
    const rpc: DleRpc = (fn, args) => { calls.push(fn); return rpcAs(db, fn, args, { sub: U1 }); };
    await syncAccount(rpc, store, U1);
    await syncAccount(rpcFor(db, undefined), store, null);
    await db.exec(`insert into public.dle_plays (game_id, play_date, token_hash, user_id, guesses, status, started_at, finished_at)
      values ('${G}', '2026-03-11', encode(sha256(convert_to('${token}', 'UTF8')), 'hex'), null, array['x']::text[], 'won', '2026-03-11 10:00+00', '2026-03-11 10:01+00')`);
    await syncAccount(rpc, store, U1);
    expect(calls.filter((c) => c === 'dle_claim_device')).toHaveLength(2);
    expect(await one<string>(db, `select user_id::text from public.dle_plays where play_date = '2026-03-11' and game_id = '${G}'`)).toBe(U1);
    expect(Object.keys(readHistory(store)[G]!)).toContain('2026-03-11');
  });
});

describe('the fall back to the device', () => {
  it('L58 not applied: no error, no throw, the device days only, and the claim is tried again later', async () => {
    const store = mapStore();
    recordPlay(store, G, TODAY, { won: true, guesses: 2 });
    const calls: string[] = [];
    const rpc: DleRpc = (fn, args) => { calls.push(fn); return rpcAs(bare, fn, args, { sub: U1 }); };
    expect(await syncAccount(rpc, store, U1)).toBe('device_only');
    expect(readHistory(store)).toEqual({ [G]: { [TODAY]: { won: true, guesses: 2 } } });
    await syncAccount(rpc, store, U1);
    expect(calls.filter((c) => c === 'dle_claim_device')).toHaveLength(2);
  });

  it('a network failure (the rpc throws): no throw; the same account keeps its last read, another account never sees it', async () => {
    const store = mapStore();
    recordPlay(store, G, TODAY, { won: true, guesses: 2 });
    await syncAccount(rpcFor(db, U1), store, U1);
    const failing: DleRpc = () => Promise.reject(new Error('fetch failed'));
    const before = readHistory(store);
    expect(Object.keys(before[G]!)).toEqual(expect.arrayContaining(['2026-03-17', '2026-03-18', TODAY]));
    expect(await syncAccount(failing, store, U1)).toBe('device_only');
    expect(readHistory(store)).toEqual(before);
    expect(await syncAccount(failing, store, U2)).toBe('device_only');
    expect(readHistory(store)).toEqual({ [G]: { [TODAY]: { won: true, guesses: 2 } } });
  });

  it('a storage that throws: still no throw', async () => {
    const broken: KeyStore = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }, removeItem: () => { throw new Error('denied'); } };
    await expect(syncAccount(rpcFor(db, U1), broken, U1)).resolves.toBe('synced');
    await expect(syncAccount(rpcFor(db, U1), broken, null)).resolves.toBe('signed_out');
    expect(readHistory(broken)).toEqual({});
  });
});
