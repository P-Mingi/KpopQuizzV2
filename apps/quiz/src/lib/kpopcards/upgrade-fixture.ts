// KpopCards CARDS-UPGRADE-1, lane A: the database of the proofs of 131 to 138 (PGlite). It is the state production has once 127 is applied (the bundle, 116 to 118,
// 120, 121, 125, 126, L41, 128, 127: owner 2026-12-08), built ONCE per test file, dumped, and cloned for each test (a clone costs a fraction of the build).
// Test code only: nothing here touches a real database.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { PGlite } from '@electric-sql/pglite';

import { build, prodDb, rd, run } from '../cards/parts-fixture';
import { CARDS_SQL } from '../cards/sql-harness';

export const UP_FILES = ['131-zone-and-group', '132-open-upgrade', '133-craft-prices', '134-convert-once', '135-welcome-week', '136-wait-game', '137-invites', '138-collector'] as const;
export type UpFile = (typeof UP_FILES)[number];
export const L41 = path.join(CARDS_SQL, '../multisite/launch/L41-l1-cards-craft-cost.sql');
export const md5fold = (db: PGlite, sig: string): Promise<string> =>
  db.query<{ m: string }>(`select md5(regexp_replace(prosrc, '[ \\t\\n\\r\\f\\v]+', ' ', 'g')) as m from pg_proc where oid = to_regprocedure('${sig}')`).then((r) => r.rows[0]?.m ?? '');

/** Production once 127 is applied (the state the lot starts from). */
export async function build127(): Promise<PGlite> {
  const db = await prodDb();
  // the harness stand-in of auth.users has the id only; production has created_at (137 reads it): a column with a default, no existing row changes
  await db.exec(`alter table auth.users add column if not exists created_at timestamptz not null default '2026-12-10T10:00:00Z'`);
  await run(db, build([]).sql);
  for (const f of ['120-cap-7.sql', '121-ad-packs.sql', '125-cap-5.sql', '126-dup-bias.sql', '128-admin-stats.sql']) await run(db, rd(f));
  await run(db, readFileSync(L41, 'utf8'));
  await run(db, rd('127-trade-provenance.sql'));
  return db;
}

let dump: Promise<File | Blob> | null = null;
/** A fresh clone of the 127 state (the build and the dump happen once per process). */
export async function clone127(): Promise<PGlite> {
  dump ??= build127().then(async (d) => { const f = await d.dumpDataDir('none'); await d.close(); return f; });
  return PGlite.create({ loadDataDir: await dump });
}

export const sqlOf = (f: string): string => rd(f);
export async function applyUp(db: PGlite, upTo: UpFile = '138-collector', hhmm = '12:00'): Promise<void> {
  for (const f of UP_FILES) {
    await run(db, rd(`${f}.sql`), hhmm);
    if (f === upTo) break;
  }
}

/* ------------------------------------------------------------------ the world of the proofs */
export type Db = PGlite;
export const uid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const rows = async <T = Record<string, unknown>>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
export const one = async <T = unknown>(db: Db, sql: string, params: unknown[] = []): Promise<T> => {
  const r = await db.query<Record<string, T>>(sql, params);
  return Object.values(r.rows[0] ?? {})[0] as T;
};
/** A JSON answer, as plain data. */
export const js = async <T = Record<string, any>>(db: Db, sql: string, params: unknown[] = []): Promise<T> => JSON.parse(JSON.stringify(await one(db, sql, params))) as T;
/** The message of a call that must fail (the text after "cards: "), or null. */
export async function fails(db: Db, sql: string, params: unknown[] = []): Promise<string | null> {
  try {
    await db.query(sql, params);
    return null;
  } catch (e) {
    return ((e as Error).message ?? '').replace(/^.*?cards: /, '');
  }
}

export const RAR = ['C', 'U', 'R', 'SR', 'UR', 'L'] as const;
const EDITION: Record<string, string> = { C: 'std', U: 'stage', R: 'holo', SR: 'era', UR: 'gold', L: 'full' };
export interface World { groups: string[]; idols: Record<string, string[]>; card: (entity: string, rarity: string) => number; cardsOf: (entity: string) => number[]; all: number[] }

/** The catalog of the proofs: the production rows are taken out of the packs, then 3 groups of 4 idols, each entity with one card of each rarity (part 0). */
export async function world(db: Db, groups = 3): Promise<World> {
  await db.exec(`update public.cards_catalog set in_packs = false`);
  const photo = await one<number>(db, `select min(id) from public.cards_photos`);
  const ids: World['groups'] = [];
  const idols: Record<string, string[]> = {};
  const map = new Map<string, number>();
  let no = 5000;
  const addEntity = async (id: string, kind: 'group' | 'idol', name: string, group: string | null): Promise<void> => {
    await db.query(`insert into public.cards_entities (id, kind, name, group_id, sort_key) values ($1, $2, $3, $4, $5)`, [id, kind, name, group, name.toLowerCase()]);
    for (const r of RAR) {
      no += 1;
      map.set(`${id}|${r}`, no);
      await db.query(`insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part) values ($1, $2, $3, $4, $5, $6, true, 0)`,
        [no, `BV1-${String(no).padStart(4, '0')}`, id, r, EDITION[r], photo]);
    }
  };
  for (let g = 1; g <= groups; g++) {
    const gid = `group:wg${g}`;
    ids.push(gid);
    await addEntity(gid, 'group', `WG${g}`, null);
    idols[gid] = [];
    for (let k = 1; k <= 4; k++) {
      const iid = `idol:wg${g}i${k}`;
      idols[gid]!.push(iid);
      await addEntity(iid, 'idol', `Wg${g} Idol${k}`, gid);
    }
  }
  const card = (e: string, r: string): number => map.get(`${e}|${r}`)!;
  const cardsOf = (e: string): number[] => RAR.map((r) => card(e, r));
  return { groups: ids, idols, card, cardsOf, all: [...map.values()] };
}

/** A plain pack of the world: 4 Standard cards of different entities and a fifth that is not Standard. */
export function plain(w: World, i = 0): { c: number[]; g?: number; u?: number } {
  const ents = w.groups.flatMap((g) => [g, ...w.idols[g]!]);
  const pick = (k: number, r: string): number => w.card(ents[(i * 5 + k) % ents.length]!, r);
  return { c: [pick(0, 'C'), pick(1, 'C'), pick(2, 'C'), pick(3, 'C'), pick(4, 'U')], g: pick(5, 'R'), u: pick(6, 'UR') };
}
export const draws = (w: World, n: number, from = 0): string => JSON.stringify(Array.from({ length: n }, (_, i) => plain(w, from + i)));

export async function mkUser(db: Db, n: number, nick: string | null = `player${n}`): Promise<string> {
  const u = uid(n);
  await db.query(`insert into auth.users (id) values ($1) on conflict do nothing`, [u]);
  if (nick !== null) await db.query(`insert into public.profiles (id, username) values ($1, $2) on conflict do nothing`, [u, nick]);
  return u;
}
export const T0 = '2026-12-10T10:00:00Z';
export const plus = (iso: string, ms: number): string => new Date(new Date(iso).getTime() + ms).toISOString();
export const H = 3600_000;
export const D = 24 * H;

export interface OpenArgs { key?: string; source?: string; theme?: string | null; focus?: string | null; draws?: string; now?: string; auto?: boolean; newTypes?: boolean }
let seq = 0;
export const key = (p = 'k'): string => `${p}-${String(++seq).padStart(8, '0')}`;
export async function open(db: Db, u: string, w: World, o: OpenArgs = {}, n = 1, from = 0): Promise<any> {
  return js(db, `select public.cards_open($1::uuid, $2, $3, $4, $5, $6::jsonb, $7::timestamptz, 10, 3, 40, $8, $9)`,
    [u, o.key ?? key('open'), o.source ?? 'stock', o.theme === undefined ? 'all' : o.theme, o.focus ?? null, o.draws ?? draws(w, n, from), o.now ?? T0, o.auto ?? false, o.newTypes ?? false]);
}
export const wallet = (db: Db, u: string): Promise<{ stock: number; shards: number; shards_kept: number; packs_opened: number }> =>
  rows<{ stock: number; shards: number; shards_kept: number; packs_opened: number }>(db, `select stock, shards, shards_kept, packs_opened from public.cards_wallets where user_id = $1`, [u]).then((r) => r[0]!);
/** created_at is the age of the player: the wallet row and the auth.users row (137 reads the account) get it. */
export const setWallet = async (db: Db, u: string, f: Partial<{ stock: number; shards: number; shards_kept: number; packs_opened: number; created_at: string }>): Promise<unknown> => {
  if (f.created_at) await db.query(`update auth.users set created_at = $2::timestamptz where id = $1`, [u, f.created_at]);
  return db.query(`insert into public.cards_wallets (user_id, stock, anchor, paris_day, shards, shards_kept, packs_opened, created_at, seen_at)
            values ($1, $2, $3::timestamptz, ($3::timestamptz at time zone 'Europe/Paris')::date, $4, $5, $6, coalesce($7::timestamptz, $3::timestamptz), $3::timestamptz)
            on conflict (user_id) do update set stock = excluded.stock, shards = excluded.shards, shards_kept = excluded.shards_kept, packs_opened = excluded.packs_opened,
                                              created_at = excluded.created_at, anchor = excluded.anchor, paris_day = excluded.paris_day, seen_at = excluded.seen_at`,
    [u, f.stock ?? 5, T0, f.shards ?? 0, f.shards_kept ?? 0, f.packs_opened ?? 0, f.created_at ?? null]);
};
export const give = (db: Db, u: string, card: number, copies = 1, bound = 0, locked = false): Promise<unknown> =>
  db.query(`insert into public.cards_owned (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen, bound, locked)
            values ($1, $2, $3, $4::timestamptz, $4::timestamptz, 1, 'pack', true, $5, $6)
            on conflict (user_id, card_no) do update set copies = excluded.copies, bound = excluded.bound, locked = excluded.locked`, [u, card, copies, T0, bound, locked]);

/** The invariants 1 and 2 on every wallet and card row of the database. Returns the offending rows (none expected). */
export async function badRows(db: Db): Promise<string[]> {
  const bad: string[] = [];
  for (const r of await rows<{ user_id: string }>(db, `select user_id from public.cards_wallets where shards < 0 or shards_kept < 0 or shards_kept > shards or stock < 0 or stock > 500`)) bad.push(`wallet ${r.user_id}`);
  for (const r of await rows<{ user_id: string; card_no: number }>(db, `select user_id, card_no from public.cards_owned where copies < 1 or bound < 0 or bound > copies`)) bad.push(`card ${r.user_id}/${r.card_no}`);
  return bad;
}
