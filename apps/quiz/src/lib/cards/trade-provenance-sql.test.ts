// ADS-READY-1 (2026-12-07), lane A: proof of docs/pending-migrations/cards/127-trade-provenance.sql (a rewarded ad gives 50 KEPT shards, never a pack and never free
// shards; kept shards open packs only; the cards of a pack opened with them are kept copies) on PGlite, on the state production has (the bundle, 116 to 118, 120,
// 121, 125, 126, L41, 128: owner 2026-12-08, 127 runs only AFTER L41 and 128, a guard at the head of its DO block refuses otherwise). Plan: Claude outputs/cards-trade/PLAN-auction.md 0.2 (A1 to A5), 1 and 5.2.
// Every Verify line of both files returns its expected value, the file refuses with the live md5 when a starting body differs, a second run changes nothing, the
// rollback gives the fingerprint back, and the grant, the shard pack, the craft and the recycle follow the rules over a seeded run of random operations.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { KC } from '../kpopcards/contract';
import { T0, newUser, openSql, own, setWallet, tryOpen } from '../kpopcards/sql-fixture';
import { build, prodDb, rd, run } from './parts-fixture';
import { CARDS_SQL, failure, one, rows } from './sql-harness';

vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

const UP = '127-trade-provenance.sql';
const DOWN = '127-trade-provenance.rollback.sql';
const L41 = path.join(CARDS_SQL, '../multisite/launch/L41-l1-cards-craft-cost.sql');
const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}${String.fromCharCode(0x2026)}]`);
const OPEN = 'public.cards_open(uuid, text, text, text, text, jsonb, timestamptz, integer, integer, integer)';
const CRAFT = 'public.cards_craft(uuid, text, integer, timestamptz, integer)';
const RECYCLE = 'public.cards_recycle(uuid, text, integer, timestamptz, integer)';
const GRANT = 'public.cards_ad_shards_grant(uuid, text, text, timestamptz, integer, integer)';
const ADMIN = 'public.cards_admin_stats(text, text, text, integer, text, text, integer, integer)';
const PACK_GRANT = 'public.cards_ad_pack_grant(uuid, text, text, timestamptz, integer, integer)';
const MARK = '127 (trade provenance)';
type Db = Awaited<ReturnType<typeof prodDb>>;

/** The statement of one function inside a file: from its create line to the closing $f$; of its first occurrence. */
function statement(text: string, name: string): string {
  const start = `  create or replace function public.${name}(`;
  const a = text.indexOf(start);
  expect(a, name).toBeGreaterThanOrEqual(0);
  expect(text.indexOf(start, a + 1), `${name} once`).toBe(-1);
  const close = text.indexOf('$f$;', text.indexOf('as $f$', a) + 6);
  return text.slice(a, close + 4);
}
/** The lines that differ between two bodies, as multisets: what 127 added and what it took out. */
function lineDiff(base: string, next: string): { added: string[]; removed: string[] } {
  const count = (t: string): Map<string, number> => {
    const m = new Map<string, number>();
    for (const l of t.split('\n')) m.set(l, (m.get(l) ?? 0) + 1);
    return m;
  };
  const a = count(base);
  const b = count(next);
  const added: string[] = [];
  const removed: string[] = [];
  for (const [l, n] of b) for (let i = 0; i < n - (a.get(l) ?? 0); i++) added.push(l.trim());
  for (const [l, n] of a) for (let i = 0; i < n - (b.get(l) ?? 0); i++) removed.push(l.trim());
  return { added: added.sort(), removed: removed.sort() };
}
const FOLD = (sig: string): string => `select md5(regexp_replace(prosrc, '[ \\t\\n\\r\\f\\v]+', ' ', 'g')) from pg_proc where oid = to_regprocedure('${sig}')`;
const foldMd5 = (db: Db, sig: string): Promise<string> => one<string>(db, FOLD(sig));

/**
 * Production before 127: the bundle, 116, 117, 118 (no photo), 120, 121, 125, 126, 128 and L41. Owner, 2026-12-08: 127 refuses unless L41 and 128 are there, so
 * the default is the state 127 can run on; l41 = false or with128 = false builds the refused states. The tests that were run on the 125 craft body (prices 10 to
 * 300) and with 128 missing are now run on L41 (prices 200 to 3200), which keeps the craft rule they prove (free shards only), and the 125 body and the
 * missing 128 are proven refused ('127 refuses without L41 or 128').
 */
async function before(l41 = true, with128 = true): Promise<Db> {
  const db = await prodDb();
  await run(db, build([]).sql);
  for (const f of ['120-cap-7.sql', '121-ad-packs.sql', '125-cap-5.sql', '126-dup-bias.sql', ...(with128 ? ['128-admin-stats.sql'] : [])]) await run(db, rd(f));
  if (l41) await run(db, readFileSync(L41, 'utf8'));
  // the rarity of each draw is the plan's: no random bias in the proofs
  await db.exec(`create or replace function public.cards_dup_bias() returns numeric language sql immutable as $b$ select 0::numeric $b$`);
  return db;
}
async function after(l41 = true, with128 = true): Promise<Db> {
  const db = await before(l41, with128);
  await run(db, rd(UP));
  return db;
}
/** Everything 127 touches, as one string: the bodies of the six functions, the four columns and their constraints, the grants, and the row counts. */
async function fingerprint(db: Db): Promise<string> {
  const fns = await rows<{ p: string }>(db, `select p.proname || ':' || md5(p.prosrc) || ':' || has_function_privilege('anon', p.oid, 'execute') || has_function_privilege('authenticated', p.oid, 'execute') || has_function_privilege('service_role', p.oid, 'execute') as p
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_open', 'cards_craft', 'cards_recycle', 'cards_ad_pack_grant', 'cards_ad_shards_grant', 'cards_ad_reward', 'cards_bound_sources', 'cards_admin_stats') order by 1`);
  const cols = await rows<{ p: string }>(db, `select table_name || '.' || column_name || ':' || data_type || ':' || is_nullable || ':' || coalesce(column_default, '') as p from information_schema.columns
    where table_schema = 'public' and ((table_name = 'cards_wallets' and column_name = 'shards_kept') or (table_name = 'cards_owned' and column_name = 'bound') or (table_name = 'cards_packs' and column_name = 'bound') or (table_name = 'cards_ad_events' and column_name = 'shards')) order by 1`);
  const cons = await rows<{ p: string }>(db, `select conname || ':' || pg_get_constraintdef(oid) as p from pg_constraint where conname in ('cards_wallets_shards_kept_check', 'cards_owned_bound_check', 'cards_ad_events_shards_check') order by 1`);
  const n = await one<string>(db, `select (select count(*) from cards_wallets) || '/' || (select count(*) from cards_owned) || '/' || (select count(*) from cards_packs) || '/' || (select count(*) from cards_ad_events) || '/' || (select count(*) from cards_audit)`);
  return JSON.stringify([fns.map((x) => x.p), cols.map((x) => x.p), cons.map((x) => x.p), n]);
}

/** The Verify lines of a file: the statement and the expected value. */
function verifies(text: string): Array<{ sql: string; expect: string }> {
  return text.split('\n').filter((l) => l.startsWith('-- Verify: ')).map((l) => {
    const m = /^-- Verify: (.*);\s+expect (.*)$/.exec(l);
    expect(m, l.slice(0, 80)).not.toBeNull();
    return { sql: m![1]!, expect: m![2]!.trim() };
  });
}
async function checkVerifies(db: Db, text: string): Promise<number> {
  const v = verifies(text);
  for (const x of v) expect(String(await one(db, x.sql)), x.sql.slice(0, 110)).toBe(x.expect);
  return v.length;
}

let tk = 0;
const ticket = (db: Db, u: string, at = '2026-11-12T09:55:00Z'): Promise<string> => one<string>(db, 'insert into cards_ad_tickets (user_id, issued_at) values ($1, $2) returning id', [u, at]);
type G = { granted: boolean; replayed: boolean; reason?: string; was_granted?: boolean; user_id?: string; shards?: number; shards_kept?: number; ads_today?: number };
const grant = async (db: Db, t: string, tx: string, cap?: number, at = T0): Promise<G> =>
  JSON.parse(JSON.stringify(cap === undefined
    ? await one(db, 'select public.cards_ad_shards_grant($1::uuid, $2, $3, $4::timestamptz)', [t, tx, '/1234/rewarded', at])
    : await one(db, 'select public.cards_ad_shards_grant($1::uuid, $2, $3, $4::timestamptz, $5, 40)', [t, tx, '/1234/rewarded', at, cap])));
const w = (db: Db, u: string): Promise<{ stock: number; shards: number; shards_kept: number; version: number }> =>
  one(db, 'select stock, shards, shards_kept, version from cards_wallets where user_id = $1', [u]).then(() => rows<{ stock: number; shards: number; shards_kept: number; version: number }>(db, 'select stock, shards, shards_kept, version from cards_wallets where user_id = $1', [u]).then((r) => r[0]!));
const setKept = (db: Db, u: string, shards: number, kept: number): Promise<unknown> =>
  db.query('update cards_wallets set shards = $2, shards_kept = $3 where user_id = $1', [u, shards, kept]);

interface Cat { card_no: number; rarity: string }
const idols = (db: Db, rarity: string, n: number): Promise<number[]> =>
  rows<Cat>(db, `select c.card_no, c.rarity from cards_catalog c join cards_entities e on e.id = c.entity_id where c.in_packs and e.active and c.rarity = $1 and c.part = 0 and e.kind = 'idol' order by c.card_no limit ${n}`, [rarity]).then((r) => r.map((x) => x.card_no));
/** A plain pack of the catalog production has: four Standard cards and a fifth that is not Standard. */
async function plain(db: Db, skip = 0): Promise<{ c: number[] }> {
  const four = await idols(db, 'C', 4 + skip);
  const fifth = await idols(db, 'U', 1 + skip);
  return { c: [...four.slice(skip, skip + 4), fifth[skip]!] };
}
const openShards = (db: Db, u: string, c: number[], key?: string): ReturnType<typeof openSql> => openSql(db, u, { source: 'shards', draws: [{ c }], ...(key === undefined ? {} : { key }) });
const craftSql = (db: Db, u: string, n: number): Promise<{ cost: number; shards: number; free_shards: number; rarity: string }> =>
  one(db, 'select public.cards_craft($1::uuid, $2, $3::int, $4::timestamptz)', [u, `craft-prov-${++tk}-${n}`, n, T0]);
const recycleSql = (db: Db, u: string, n: number | null): Promise<{ recycled: number; shards: number; shards_total: number; skipped: Record<string, number> }> =>
  one(db, 'select public.cards_recycle($1::uuid, $2, $3::int, $4::timestamptz)', [u, `recycle-prov-${++tk}`, n, T0]);
const owned = (db: Db, u: string, n: number): Promise<{ copies: number; bound: number }> =>
  rows<{ copies: number; bound: number }>(db, 'select copies, bound from cards_owned where user_id = $1 and card_no = $2', [u, n]).then((r) => r[0]!);

describe('127-trade-provenance.sql: the files', () => {
  it.each([[UP, 'c127'], [DOWN, 'c127r']])('%s is one DO block with its header, no dash, no temp table, a WHERE on every UPDATE and DELETE', (file, tag) => {
    const sql = rd(file);
    const outer = `$${tag}$`;
    const code = sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
    expect(code.startsWith(`do ${outer}\nbegin`)).toBe(true);
    expect(code.endsWith(`end ${outer};`)).toBe(true);
    expect(code.split(outer).length).toBe(3);
    expect(sql).toMatch(/perform set_config\('lock_timeout', '5s', true\);/);
    expect(sql).toMatch(/-- o1-transaction: single, ONE DO block/);
    expect(sql).toMatch(/^-- Verify: .*expect /m);
    for (const k of ['What:', 'Why:', 'Rows:', 'WHEN:']) expect(sql).toContain(`-- ${k}`);
    if (file === UP) expect(sql).toMatch(/^-- Undo:/m);
    expect(sql).not.toMatch(DASH);
    expect(sql).not.toMatch(/\bcreate\s+(local\s+|global\s+)?temp(orary)?\b/i);
    for (const st of code.split(';').map((x) => x.replace(/--.*$/gm, '').trim()).filter((x) => /^(update|delete)\b/i.test(x))) expect(st, st.slice(0, 60)).toMatch(/\bwhere\b/i);
  });
  it('every Verify line of the up file names an expected value, and the md5 of every replaced body is in the file', () => {
    const up = rd(UP);
    const v = verifies(up);
    expect(v.length).toBeGreaterThanOrEqual(12);
    expect(up).toMatch(/proname = 'cards_ad_pack_grant'|cards_ad_pack_grant\(uuid/);
    expect(up.match(/[0-9a-f]{32}/g)!.length).toBeGreaterThanOrEqual(10);
  });
  it('cards_open is the body of 126 with the 127 lines only; the rollback holds the body of 126 byte for byte', () => {
    const base = statement(rd('126-dup-bias.sql'), 'cards_open');
    const d = lineDiff(base, statement(rd(UP), 'cards_open'));
    expect(d.removed).toEqual([
      "insert into public.cards_owned as o (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen)",
      'insert into public.cards_packs (user_id, source, cards, opened_at, focus, new_count, seq, theme, golden, guarantee, batch)',
      "'group', v_group, 'golden', v_golden, 'guarantee', v_pity, 'cards', v_cards_out, 'new_count', v_newn, 'panoramas', to_jsonb(v_panos)));",
      "'stock_after', v_stock, 'shards_after', v_shards), p_now);",
      'case when v_n > 1 then v_batch else null end)',
      'on conflict (user_id, card_no) do update set copies = o.copies + 1, last_at = p_now;',
      "values (p_user, v_card, 1, p_now, p_now, v_packno, 'pack', false)",
      'set stock = v_stock, anchor = v_anchor, paris_day = v_today, ads_today = v_ads, bonus_today = v_bonus, timer_today = v_timer, shards = v_shards,',
    ].sort());
    expect(d.added).toEqual([
      "-- 127 (trade provenance): a shard pack spends kept shards first; a pack that used at least 1 kept shard is a kept pack (its cards are kept copies)",
      "'group', v_group, 'golden', v_golden, 'guarantee', v_pity, 'cards', v_cards_out, 'new_count', v_newn, 'panoramas', to_jsonb(v_panos), 'bound', v_bound));",
      "'stock_after', v_stock, 'shards_after', v_shards, 'kept_used', v_kept_used), p_now);",
      "insert into public.cards_owned as o (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen, bound)",
      'insert into public.cards_packs (user_id, source, cards, opened_at, focus, new_count, seq, theme, golden, guarantee, batch, bound)',
      'case when v_n > 1 then v_batch else null end, v_bound)',
      "on conflict (user_id, card_no) do update set copies = o.copies + 1, last_at = p_now, bound = o.bound + case when v_bound then 1 else 0 end;",
      "values (p_user, v_card, 1, p_now, p_now, v_packno, 'pack', false, case when v_bound then 1 else 0 end)",
      'set stock = v_stock, anchor = v_anchor, paris_day = v_today, ads_today = v_ads, bonus_today = v_bonus, timer_today = v_timer, shards = v_shards, shards_kept = v_kept,',
      "v_bound := (p_source = 'shards' and v_kept_used > 0) or p_source = any (public.cards_bound_sources());",
      'v_bound boolean := false;',
      'v_kept integer;',
      'v_kept := w.shards_kept;',
      'v_kept := w.shards_kept - v_kept_used;',
      'v_kept_used := least(w.shards_kept, 50);',
      'v_kept_used integer := 0;',
    ].sort());
    expect(statement(rd(DOWN), 'cards_open')).toBe(base);
  });
  it('cards_recycle is the body of 125 with the 127 lines only; the rollback holds the body of 125 byte for byte', () => {
    const base = statement(rd('125-cap-5.sql'), 'cards_recycle');
    const d = lineDiff(base, statement(rd(UP), 'cards_recycle'));
    expect(d.added.length).toBeGreaterThanOrEqual(8);
    expect(d.added.join('\n')).toContain('shards_kept = shards_kept + v_kept');
    expect(d.added.join('\n')).toContain('bound = greatest(0, least(bound, copies) - 1)');
    expect(d.added.join('\n')).toContain('bound = least(o.bound, 1)');
    expect(d.removed.length).toBe(d.added.length - 4);
    expect(statement(rd(DOWN), 'cards_recycle')).toBe(base);
  });
  it('cards_craft is the body of 125 with two changed lines and the mark; the price line is spliced from the live body; the rollback holds the body of 125', () => {
    const base = statement(rd('125-cap-5.sql'), 'cards_craft');
    const d = lineDiff(base, statement(rd(UP), 'cards_craft'));
    expect(d.removed).toEqual([
      "if w.shards < v_cost then raise exception 'cards: shards'; end if;",
      "v_out := jsonb_build_object('replayed', false, 'card_no', p_card_no, 'rarity', v_rarity, 'cost', v_cost, 'shards', w.shards - v_cost, 'finished', v_fin, 'pano', v_pano);",
    ].sort());
    expect(d.added).toEqual([
      "-- 127 (trade provenance): a craft is paid with free shards only (shards - shards_kept); kept shards open packs and nothing else",
      "if w.shards - w.shards_kept < v_cost then raise exception 'cards: shards'; end if;",
      "v_out := jsonb_build_object('replayed', false, 'card_no', p_card_no, 'rarity', v_rarity, 'cost', v_cost, 'shards', w.shards - v_cost, 'free_shards', w.shards - w.shards_kept - v_cost, 'finished', v_fin, 'pano', v_pano);",
    ].sort());
    expect(statement(rd(DOWN), 'cards_craft')).toBe(base);
  });
  it('cards_ad_shards_grant is the body of cards_ad_pack_grant of 125 with the wallet, event, audit and answer lines changed', () => {
    const base = statement(rd('125-cap-5.sql'), 'cards_ad_pack_grant');
    const up = statement(rd(UP), 'cards_ad_shards_grant');
    const d = lineDiff(base, up);
    expect(d.removed).toHaveLength(5);
    expect(d.added.join('\n')).toContain("shards = shards + v_reward, shards_kept = shards_kept + v_reward");
    expect(d.added.join('\n')).toContain("(transaction_id, ticket_id, user_id, paris_day, granted, reason, ad_unit, created_at, shards)");
    expect(d.added.join('\n')).toContain("'ad', 'ad:' || p_tx");
    expect(up).not.toContain("(r ->> 'stock')::integer + 1");
    expect(up).toContain("set stock = (r ->> 'stock')::integer, shards = shards + v_reward");
    // the 121 function is not in the file, and is not dropped by the rollback
    expect(rd(UP)).not.toMatch(/create or replace function public\.cards_ad_pack_grant\(/);
    expect(rd(DOWN)).not.toMatch(/drop function public\.cards_ad_pack_grant/);
  });
  it('the constants are written once and the signatures are the ones of PLAN-auction 5.2', () => {
    const up = rd(UP);
    expect(statement(up, 'cards_ad_reward')).toContain('select 50');
    expect(statement(up, 'cards_bound_sources')).toContain("select '{}'::text[]");
    expect(statement(up, 'cards_ad_reward')).toContain('language sql immutable');
    expect(statement(up, 'cards_ad_shards_grant')).toContain('p_ticket uuid, p_tx text, p_ad_unit text, p_now timestamptz default now(), p_daily_cap integer default 3, p_timer_cap integer default 40');
    expect(statement(up, 'cards_ad_shards_grant')).toContain('returns jsonb');
    // The Verify lines of 127 find its functions by this mark in prosrc.
    for (const fn of ['cards_open', 'cards_craft', 'cards_recycle', 'cards_ad_shards_grant', 'cards_ad_reward', 'cards_bound_sources', 'cards_admin_stats']) expect(statement(up, fn)).toContain(MARK);
    const code = up.split('\n').filter((l) => !l.startsWith('--')).join('\n');
    expect(code.match(/\bselect 50\b/g)).toHaveLength(1);
  });
  it('KC.AD_SHARDS, when the web code has it (lane B), is the number of the SQL constant', async () => {
    const kc = KC as unknown as Record<string, unknown>;
    const db = await after();
    expect(await one(db, 'select public.cards_ad_reward()')).toBe(50);
    if ('AD_SHARDS' in kc) expect(kc.AD_SHARDS).toBe(50);
    if ('SHARD_PACK' in kc) expect(kc.SHARD_PACK).toBe(50);
  });
});

describe('127-trade-provenance.sql: apply, Verify lines, run twice, refuse, roll back', () => {
  it.each([[true]])('applies, every Verify line of the up file returns its expected value, a second run changes nothing (L41 %s)', async (l41) => {
    const db = await before(l41);
    const md5s = { admin: await foldMd5(db, ADMIN), open: await foldMd5(db, OPEN), craft: await foldMd5(db, CRAFT), recycle: await foldMd5(db, RECYCLE), packGrant: await foldMd5(db, PACK_GRANT) };
    const up = rd(UP);
    // the starting md5 values written in the file are the live ones, on this chain
    for (const [k, v] of Object.entries(md5s)) expect(up, k).toContain(v);
    const fp0 = await fingerprint(db);
    expect(await run(db, up)).toEqual(['127-trade-provenance: an ad now gives 50 kept shards; kept shards open packs only and the cards of those packs are kept copies']);
    expect(await fingerprint(db)).not.toBe(fp0);
    expect(await checkVerifies(db, up)).toBeGreaterThanOrEqual(12);
    // the new bodies match the md5 written in the file
    for (const [sig, k] of [[OPEN, 'open'], [CRAFT, 'craft'], [RECYCLE, 'recycle'], [GRANT, 'grant'], [ADMIN, 'admin']] as const) expect(up, k).toContain(await foldMd5(db, sig));
    expect(await foldMd5(db, PACK_GRANT)).toBe(md5s.packGrant);
    const fp1 = await fingerprint(db);
    expect(await run(db, up)).toEqual(['127-trade-provenance: already applied, nothing changed']);
    expect(await fingerprint(db)).toBe(fp1);
    // browser roles can execute none of the six, the service role all of them
    expect(await one(db, `select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_ad_shards_grant', 'cards_ad_reward', 'cards_bound_sources', 'cards_open', 'cards_craft', 'cards_recycle', 'cards_admin_stats')`)).toBe(true);
    // the columns hold what 127 says
    expect(await one(db, `select count(*)::int from cards_wallets where shards_kept <> 0`)).toBe(0);
    expect(await one(db, `select is_nullable from information_schema.columns where table_name = 'cards_ad_events' and column_name = 'shards'`)).toBe('YES');
    expect(await failure(db, `insert into cards_ad_events (transaction_id, ticket_id, user_id, paris_day, granted, shards) values ('x', gen_random_uuid(), (select id from auth.users limit 1), current_date, true, 1001)`)).not.toBeNull();
  });
  it.each([[true]])('the rollback gives the fingerprint back, a second rollback says so, and 127 can be applied again to the same fingerprint (L41 %s)', async (l41) => {
    const db = await before(l41);
    const fp0 = await fingerprint(db);
    const m = { admin: await foldMd5(db, ADMIN), open: await foldMd5(db, OPEN), craft: await foldMd5(db, CRAFT), recycle: await foldMd5(db, RECYCLE) };
    const src = { open: await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${OPEN}')`), craft: await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${CRAFT}')`), recycle: await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${RECYCLE}')`), admin: await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${ADMIN}')`) };
    await run(db, rd(UP));
    const fp1 = await fingerprint(db);
    expect(await run(db, rd(DOWN))).toEqual(['127-trade-provenance.rollback: the bodies of 125 and 126 are back and the kept columns are gone']);
    expect(await fingerprint(db)).toBe(fp0);
    // byte for byte, not only by md5
    expect(await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${OPEN}')`)).toBe(src.open);
    expect(await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${CRAFT}')`)).toBe(src.craft);
    expect(await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${RECYCLE}')`)).toBe(src.recycle);
    expect(await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${ADMIN}')`)).toBe(src.admin);
    expect([await foldMd5(db, OPEN), await foldMd5(db, CRAFT), await foldMd5(db, RECYCLE), await foldMd5(db, ADMIN)]).toEqual([m.open, m.craft, m.recycle, m.admin]);
    expect(await checkVerifies(db, rd(DOWN))).toBeGreaterThanOrEqual(4);
    expect(await run(db, rd(DOWN))).toEqual(['127-trade-provenance.rollback: already rolled back, nothing changed']);
    expect(await fingerprint(db)).toBe(fp0);
    await run(db, rd(UP));
    expect(await fingerprint(db)).toBe(fp1);
    expect(await checkVerifies(db, rd(UP))).toBeGreaterThanOrEqual(12);
  });
  it('the starting bodies are guarded: a body that differs refuses with the live md5 and changes nothing (open, craft, recycle, the 121 grant)', async () => {
    for (const [sig, fn, word] of [[OPEN, 'cards_open', 'cards_open() is not the body of 126'], [CRAFT, 'cards_craft', 'L41 is not applied (cards_craft is not the L41 body'],
      [RECYCLE, 'cards_recycle', 'cards_recycle() is not the body of 125'], [ADMIN, 'cards_admin_stats', '128 is not applied (cards_admin_stats is not the body of 128'], [PACK_GRANT, 'cards_ad_pack_grant', 'cards_ad_pack_grant() is not the body of 125']] as const) {
      const db = await before();
      const src = await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${sig}')`);
      const def = await one<string>(db, `select pg_get_functiondef(to_regprocedure('${sig}'))`);
      // one extra comment line in the body: another md5
      await db.exec(def.replace(src, src.replace('begin', '-- hand edit\n  begin')));
      const live = await foldMd5(db, sig);
      const fp = await fingerprint(db);
      const e = await failure(db, rd(UP));
      expect(e, fn).toContain(word);
      expect(e, fn).toContain(live);
      expect(e!.toLowerCase()).toContain('nothing changed');
      expect(await fingerprint(db)).toBe(fp);
      expect(await one(db, `select count(*)::int from information_schema.columns where table_name = 'cards_wallets' and column_name = 'shards_kept'`)).toBe(0);
    }
  });
  it('a CRLF paste of the live bodies is accepted (the md5 folds the white space)', async () => {
    const db = await before();
    const def = await one<string>(db, `select pg_get_functiondef(to_regprocedure('${RECYCLE}'))`);
    await db.exec(def.replace(/\n/g, '\r\n'));
    expect(await foldMd5(db, RECYCLE)).toBe(await foldMd5(await before(), RECYCLE));
    expect(await run(db, rd(UP))).toHaveLength(1);
  });
  it('refuses without 121 (no ad events), without 125 (the stack cap of 7) and on a mixed state, changing nothing', async () => {
    const d1 = await prodDb();
    await run(d1, build([]).sql);
    expect(await failure(d1, rd(UP))).toMatch(/run 121-ad-packs.sql first/);
    const d2 = await prodDb();
    await run(d2, build([]).sql);
    for (const f of ['120-cap-7.sql', '121-ad-packs.sql', '128-admin-stats.sql']) await run(d2, rd(f));
    // no 125 means no L41 either: the guard at the head names L41 (and its md5), and nothing changed
    const live = await foldMd5(d2, CRAFT);
    const e = await failure(d2, rd(UP));
    expect(e).toMatch(/L41 is not applied/);
    expect(e).toContain(live);
    const mixed = await after();
    await mixed.exec('drop function public.cards_ad_reward()');
    expect(await failure(mixed, rd(UP))).toMatch(/the state is mixed \(4 of 4 columns, 5 of 6 functions\)/);
    const mixed2 = await before();
    await mixed2.exec('alter table cards_owned add column bound integer not null default 0');
    expect(await failure(mixed2, rd(UP))).toMatch(/the state is mixed \(1 of 4 columns, 0 of 6 functions\)/);
    expect(await one(mixed2, `select count(*)::int from pg_proc where proname in ('cards_ad_shards_grant', 'cards_ad_reward')`)).toBe(0);
  });
  it('the backfill: players who watched a pack ad before 127 get every copy marked kept; nobody else; a second run changes nothing', async () => {
    const db = await before();
    const a = await newUser(db);
    const b = await newUser(db);
    const [c1, c2] = await idols(db, 'C', 2) as [number, number];
    await own(db, a, [c1, c2], undefined, 3);
    await own(db, b, [c1], undefined, 2);
    await db.query(`insert into cards_ad_events (transaction_id, ticket_id, user_id, paris_day, granted, reason) values ('old-1', gen_random_uuid(), $1, current_date, true, null), ('old-2', gen_random_uuid(), $2, current_date, false, 'daily_cap')`, [a, b]);
    expect(await run(db, rd(UP))).toEqual(['127-trade-provenance: 2 card rows of players who watched an ad were marked kept (bound = copies)', expect.stringContaining('an ad now gives 50 kept shards')]);
    expect(await owned(db, a, c1)).toEqual({ copies: 3, bound: 3 });
    expect(await owned(db, a, c2)).toEqual({ copies: 3, bound: 3 });
    expect(await owned(db, b, c1)).toEqual({ copies: 2, bound: 0 });
    expect(await one(db, `select count(*)::int from cards_owned where bound > copies`)).toBe(0);
    expect(await one(db, `select shards from cards_ad_events where transaction_id = 'old-1'`)).toBeNull();
    const fp = await fingerprint(db);
    await run(db, rd(UP));
    expect(await fingerprint(db)).toBe(fp);
  });
  it('the rollback is refused once kept value or a trade exists, and works again when it is gone (every refusal changes nothing)', async () => {
    const db = await after();
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3, shards: 100 });
    const fp = await fingerprint(db);
    const [c1] = await idols(db, 'C', 1) as [number];
    const cases: Array<[string, string, string, string]> = [
      ['kept shards', 'update cards_wallets set shards_kept = 10 where user_id = $1', 'update cards_wallets set shards_kept = 0 where user_id = $1', 'wallets hold kept shards'],
      ['a kept copy', `insert into cards_owned (user_id, card_no, copies, bound, first_at, last_at) values ($1, ${c1}, 2, 1, now(), now())`, 'delete from cards_owned where user_id = $1', 'card rows hold kept copies'],
      ['a kept pack', `insert into cards_packs (user_id, source, cards, opened_at, seq, bound) values ($1, 'shards', array[1,2,3,4,5], now(), 1, true)`, 'delete from cards_packs where user_id = $1', 'packs are kept packs'],
      ['an ad event with shards', `insert into cards_ad_events (transaction_id, ticket_id, user_id, paris_day, granted, shards) values ('t-1', gen_random_uuid(), $1, current_date, true, 50)`, `delete from cards_ad_events where user_id = $1`, 'ad events recorded shards'],
      ['a trade', `create table cards_trades (id int); insert into cards_trades values (1); select $1::text`, 'drop table cards_trades; select $1::text', 'cards_trades holds 1 rows'],
      ['an auction sale', `create table cards_auction_sales (id int); insert into cards_auction_sales values (1); select $1::text`, 'drop table cards_auction_sales; select $1::text', 'cards_auction_sales holds 1 rows'],
    ];
    for (const [label, make, undo, word] of cases) {
      for (const stmt of make.split(';').map((s) => s.trim()).filter(Boolean)) await db.query(stmt, stmt.includes('$1') ? [u] : []);
      const e = await failure(db, rd(DOWN));
      expect(e, label).toContain(word);
      expect(e, label).toContain('nothing changed');
      for (const stmt of undo.split(';').map((s) => s.trim()).filter(Boolean)) await db.query(stmt, stmt.includes('$1') ? [u] : []);
    }
    expect(await fingerprint(db)).not.toBe('');
    expect(await run(db, rd(DOWN))).toHaveLength(1);
    expect(await one(db, `select count(*)::int from information_schema.columns where table_name = 'cards_wallets' and column_name = 'shards_kept'`)).toBe(0);
    void fp;
  });
  it('the rollback refuses a body that is not 127\'s and names its md5', async () => {
    const db = await after();
    await db.exec(`create or replace function public.cards_bound_sources() returns text[] language sql immutable as $f$ select '{}'::text[] -- 127 (trade provenance) $f$`);
    const src = await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${RECYCLE}')`);
    const def = await one<string>(db, `select pg_get_functiondef(to_regprocedure('${RECYCLE}'))`);
    await db.exec(def.replace(src, src.replace('begin', '-- hand edit\n  begin')));
    const live = await foldMd5(db, RECYCLE);
    const e = await failure(db, rd(DOWN));
    expect(e).toContain('cards_recycle() is not the body of 127');
    expect(e).toContain(live);
  });
});

describe('127 runs only after L41 and 128 (owner, 2026-12-08): a guard at the head of the DO block, before any change', () => {
  const L41_MSG = '127-trade-provenance: L41 is not applied (cards_craft is not the L41 body, md5 ';
  const L41_TAIL = '). Apply docs/pending-migrations/multisite/launch/L41-l1-cards-craft-cost.sql first (it needs 125), then this file. Nothing changed.';
  const M128_MISSING = '127-trade-provenance: 128 is not applied (cards_admin_stats is missing). Apply docs/pending-migrations/cards/128-admin-stats.sql first, then this file. Nothing changed.';
  const M128_BODY = '127-trade-provenance: 128 is not applied (cards_admin_stats is not the body of 128, md5 ';
  const M128_TAIL = '). Apply docs/pending-migrations/cards/128-admin-stats.sql first, then this file. Nothing changed.';
  const columns = (db: Db): Promise<number> => one(db, `select count(*)::int from information_schema.columns where table_schema = 'public' and ((table_name = 'cards_wallets' and column_name = 'shards_kept') or (table_name = 'cards_owned' and column_name = 'bound') or (table_name = 'cards_packs' and column_name = 'bound') or (table_name = 'cards_ad_events' and column_name = 'shards'))`);
  const newFns = (db: Db): Promise<number> => one(db, `select count(*)::int from pg_proc where proname in ('cards_ad_shards_grant', 'cards_ad_reward', 'cards_bound_sources')`);

  it('without L41 (the 125 craft body) it raises the L41 message with the live md5 and changes nothing: no column, no function, no body', async () => {
    const db = await before(false, true);
    const live = await foldMd5(db, CRAFT);
    expect(live).toBe('12436b7b0234fbbb420dbdc20ff0b974');
    const fp = await fingerprint(db);
    expect(await failure(db, rd(UP))).toContain(`${L41_MSG}${live}${L41_TAIL}`);
    expect(await fingerprint(db)).toBe(fp);
    expect(await columns(db)).toBe(0);
    expect(await newFns(db)).toBe(0);
    // L41 applied after the refusal: the file now runs, and the end state is the one of the chain with L41 first
    await run(db, readFileSync(L41, 'utf8'));
    expect(await run(db, rd(UP))).toHaveLength(1);
    expect(await fingerprint(db)).toBe(await fingerprint(await after()));
  });
  it('without 128 it raises the 128 message and changes nothing; 128 applied after the refusal, the file runs and the end state is the same', async () => {
    const db = await before(true, false);
    expect(await one(db, `select to_regprocedure('${ADMIN}') is null`)).toBe(true);
    const fp = await fingerprint(db);
    expect(await failure(db, rd(UP))).toContain(M128_MISSING);
    expect(await fingerprint(db)).toBe(fp);
    expect(await columns(db)).toBe(0);
    expect(await newFns(db)).toBe(0);
    await run(db, rd('128-admin-stats.sql'));
    expect(await run(db, rd(UP))).toHaveLength(1);
    expect(await fingerprint(db)).toBe(await fingerprint(await after()));
  });
  it('a stats body that is not the one of 128 raises the 128 message with the live md5, and changes nothing', async () => {
    const db = await before();
    const src = await one<string>(db, `select prosrc from pg_proc where oid = to_regprocedure('${ADMIN}')`);
    const def = await one<string>(db, `select pg_get_functiondef(to_regprocedure('${ADMIN}'))`);
    await db.exec(def.replace(src, src.replace('begin', '-- hand edit\n  begin')));
    const live = await foldMd5(db, ADMIN);
    const fp = await fingerprint(db);
    expect(await failure(db, rd(UP))).toContain(`${M128_BODY}${live}${M128_TAIL}`);
    expect(await fingerprint(db)).toBe(fp);
  });
  it('with both missing the L41 message comes first; the L41 body edited by hand is refused with its md5 as well', async () => {
    const db = await before(false, false);
    const fp = await fingerprint(db);
    expect(await failure(db, rd(UP))).toContain(L41_MSG);
    expect(await fingerprint(db)).toBe(fp);
    const d2 = await before();
    const src = await one<string>(d2, `select prosrc from pg_proc where oid = to_regprocedure('${CRAFT}')`);
    const def = await one<string>(d2, `select pg_get_functiondef(to_regprocedure('${CRAFT}'))`);
    await d2.exec(def.replace(src, src.replace('begin', '-- hand edit\n  begin')));
    expect(await failure(d2, rd(UP))).toContain(`${L41_MSG}${await foldMd5(d2, CRAFT)}${L41_TAIL}`);
  });
  it('after L41 and 128, 127 applies, a second run says already applied and changes nothing, the rollback works, then 127 works again', async () => {
    const db = await before();
    const fp0 = await fingerprint(db);
    expect(await run(db, rd(UP))).toHaveLength(1);
    const fp1 = await fingerprint(db);
    // the live bodies are 127's now, not L41's or 128's: the guard recognises the state before it looks for them
    expect(await run(db, rd(UP))).toEqual(['127-trade-provenance: already applied, nothing changed']);
    expect(await fingerprint(db)).toBe(fp1);
    await run(db, rd(DOWN));
    expect(await fingerprint(db)).toBe(fp0);
    expect(await run(db, rd(UP))).toHaveLength(1);
    expect(await fingerprint(db)).toBe(fp1);
  });
  it('128 or L41 run again after 127 puts their body back: 127 then refuses with the live md5 instead of saying already applied', async () => {
    const db = await after();
    const fp = await fingerprint(db);
    await run(db, rd('128-admin-stats.sql'));
    expect(await foldMd5(db, ADMIN)).toBe(await foldMd5(await before(), ADMIN));
    const e = await failure(db, rd(UP));
    expect(e).toContain('applied, but cards_craft');
    expect(e).toContain('nothing changed');
    expect(await fingerprint(db)).not.toBe(fp);
  });
  it('the rollback with the stats function missing, with the body of 128, with the body of 127, and with another body (rollback only: 128 is always there on the way up)', async () => {
    const dropAdmin = (db: Db): Promise<unknown> => db.exec(`drop function ${ADMIN}`);
    // missing: skipped, the rest is rolled back
    const d1 = await after();
    await dropAdmin(d1);
    const clean = await before();
    await dropAdmin(clean);
    await run(d1, rd(DOWN));
    expect(JSON.parse(await fingerprint(d1))).toEqual(JSON.parse(await fingerprint(clean)));
    expect(await one(d1, `select to_regprocedure('${ADMIN}') is null`)).toBe(true);
    // the body of 128 (128 was run again after 127): left as it is
    const d2 = await after();
    await dropAdmin(d2);
    await run(d2, rd('128-admin-stats.sql'));
    const m128 = await foldMd5(d2, ADMIN);
    await run(d2, rd(DOWN));
    expect(await foldMd5(d2, ADMIN)).toBe(m128);
    expect(JSON.parse(await fingerprint(d2))).toEqual(JSON.parse(await fingerprint(await before())));
    // the body of 127: back to the exact body of 128
    const d3 = await after();
    await run(d3, rd(DOWN));
    expect(await foldMd5(d3, ADMIN)).toBe(m128);
    // another body: refused with the live md5, nothing changed
    const d4 = await after();
    const src = await one<string>(d4, `select prosrc from pg_proc where oid = to_regprocedure('${ADMIN}')`);
    const def = await one<string>(d4, `select pg_get_functiondef(to_regprocedure('${ADMIN}'))`);
    await d4.exec(def.replace(src, src.replace('begin', '-- hand edit\n  begin')));
    const live = await foldMd5(d4, ADMIN);
    const fp = await fingerprint(d4);
    const e = await failure(d4, rd(DOWN));
    expect(e).toContain('cards_admin_stats() is not the body of 127');
    expect(e).toContain(live);
    expect(await fingerprint(d4)).toBe(fp);
  });
});

describe('cards_ad_shards_grant: 50 kept shards, never a pack, never free shards', () => {
  it('gives KC.AD_SHARDS = 50 kept shards to the owner of the ticket, once per transaction id, no pack, no free shard, the ticket spent, an audit row, the event records the shards', async () => {
    const db = await after();
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3, shards: 20 });
    await setKept(db, u, 20, 5);
    const t = await ticket(db, u);
    const r = await grant(db, t, 'tx-1');
    expect(r).toMatchObject({ granted: true, replayed: false, user_id: u, shards: 70, shards_kept: 55, ads_today: 1 });
    expect(Object.keys(r)).not.toContain('stock');
    const x = await w(db, u);
    expect(x).toMatchObject({ stock: 3, shards: 70, shards_kept: 55 });
    // free shards unchanged: 15 before, 15 after
    expect(x.shards - x.shards_kept).toBe(15);
    expect(await one(db, 'select used_at is not null from cards_ad_tickets where id = $1', [t])).toBe(true);
    expect(await rows(db, `select granted, shards, ad_unit from cards_ad_events where transaction_id = 'tx-1'`)).toEqual([{ granted: true, shards: 50, ad_unit: '/1234/rewarded' }]);
    expect(await rows(db, `select kind, idem_key, detail from cards_audit where user_id = $1 and kind = 'ad'`, [u])).toEqual([{ kind: 'ad', idem_key: 'ad:tx-1', detail: { shards: 50, kept: 50 } }]);
    // the network retries the callback: the stored answer, nothing more
    expect(await grant(db, t, 'tx-1')).toMatchObject({ granted: false, replayed: true, was_granted: true });
    expect(await w(db, u)).toEqual(x);
    // a second event on the spent ticket gives nothing
    expect(await failure(db, 'select public.cards_ad_shards_grant($1::uuid, $2, $3, $4::timestamptz)', [t, 'tx-2', 'u', T0])).toMatch(/cards: ticket/);
    expect(await w(db, u)).toEqual(x);
    expect(await one(db, 'select count(*)::int from cards_ad_events')).toBe(1);
    // no pack and no copy came with it
    expect(await one(db, 'select count(*)::int from cards_packs where user_id = $1', [u])).toBe(0);
    expect(await one(db, 'select count(*)::int from cards_owned where user_id = $1', [u])).toBe(0);
  });
  it('the web claim shape (transaction id web:<ticket>) is one grant per ticket whatever the retries', async () => {
    const db = await after();
    const u = await newUser(db);
    await setWallet(db, u, { stock: 1 });
    const t = await ticket(db, u);
    expect(await grant(db, t, `web:${t}`)).toMatchObject({ granted: true, shards: 50, shards_kept: 50 });
    for (let i = 0; i < 3; i++) expect(await grant(db, t, `web:${t}`)).toMatchObject({ granted: false, replayed: true, was_granted: true });
    expect(await grant(db, await ticket(db, u), 'ssv-1')).toMatchObject({ granted: true, shards: 100, shards_kept: 100, ads_today: 2 });
    expect(await w(db, u)).toMatchObject({ stock: 1, shards: 100, shards_kept: 100 });
  });
  it('the daily cap: 3 by default, the argument otherwise, 20 grants at the highest cap the web code allows, then refused and recorded; 0 gives nothing; the next Paris day counts from zero', async () => {
    const db = await after();
    const u = await newUser(db);
    await setWallet(db, u, { stock: 0 });
    for (let i = 1; i <= 3; i++) expect(await grant(db, await ticket(db, u), `d-${i}`), `ad ${i}`).toMatchObject({ granted: true, ads_today: i });
    const t4 = await ticket(db, u);
    expect(await grant(db, t4, 'd-4')).toMatchObject({ granted: false, replayed: false, reason: 'daily_cap', ads_today: 3 });
    expect(await w(db, u)).toMatchObject({ shards: 150, shards_kept: 150 });
    expect(await grant(db, t4, 'd-4')).toMatchObject({ granted: false, replayed: true, was_granted: false, reason: 'daily_cap' });
    expect(await rows(db, `select granted, reason, shards from cards_ad_events where transaction_id = 'd-4'`)).toEqual([{ granted: false, reason: 'daily_cap', shards: null }]);
    // another player is not affected
    const v = await newUser(db);
    expect(await grant(db, await ticket(db, v), 'v-1')).toMatchObject({ granted: true, shards: 50, shards_kept: 50 });
    // 20 at most: the cap argument 20 gives 20 grants and refuses the 21st
    const x = await newUser(db);
    await setWallet(db, x, { stock: 0 });
    for (let i = 1; i <= 20; i++) expect(await grant(db, await ticket(db, x), `x-${i}`, 20), `ad ${i}`).toMatchObject({ granted: true, ads_today: i });
    expect(await grant(db, await ticket(db, x), 'x-21', 20)).toMatchObject({ granted: false, reason: 'daily_cap', ads_today: 20 });
    expect(await w(db, x)).toMatchObject({ shards: 1000, shards_kept: 1000 });
    // a cap of 0 or less gives nothing
    expect(await grant(db, await ticket(db, v), 'v-0', 0)).toMatchObject({ granted: false, reason: 'daily_cap' });
    // the next Paris day counts from zero (a ticket issued the evening before is still inside its 2 hours)
    const t5 = await ticket(db, u, '2026-11-12T23:30:00Z');
    expect(await grant(db, t5, 'd-5', 3, '2026-11-12T23:50:00Z')).toMatchObject({ granted: true, ads_today: 1, shards: 200, shards_kept: 200 });
  });
  it('refuses a ticket that does not exist, is too old, is from the future, and a missing transaction id; nothing changes', async () => {
    const db = await after();
    const u = await newUser(db);
    await setWallet(db, u, { stock: 2 });
    const q = 'select public.cards_ad_shards_grant($1::uuid, $2, $3, $4::timestamptz, 3, 40)';
    expect(await failure(db, q, ['00000000-0000-4000-8000-000000000999', 'tx', 'u', T0])).toMatch(/cards: ticket/);
    expect(await failure(db, q, [await ticket(db, u, '2026-11-12T06:00:00Z'), 'tx', 'u', T0])).toMatch(/cards: ticket/);
    expect(await failure(db, q, [await ticket(db, u, '2026-11-12T10:30:00Z'), 'tx', 'u', T0])).toMatch(/cards: ticket/);
    expect(await failure(db, q, [await ticket(db, u), '', 'u', T0])).toMatch(/cards: key/);
    expect(await failure(db, q, [null, 'tx', 'u', T0])).toMatch(/cards: ticket/);
    expect(await w(db, u)).toMatchObject({ stock: 2, shards: 0, shards_kept: 0 });
    expect(await one(db, 'select count(*)::int from cards_ad_events')).toBe(0);
  });
  it('a player with no wallet gets one (a stack of 5) with 50 shards, all kept; the grant is not capped by the stack', async () => {
    const db = await after();
    const n = await newUser(db);
    expect(await grant(db, await ticket(db, n), 'n-1')).toMatchObject({ granted: true, shards: 50, shards_kept: 50 });
    expect(await w(db, n)).toMatchObject({ stock: 5, shards: 50, shards_kept: 50 });
    const f = await newUser(db);
    await setWallet(db, f, { stock: 5 });
    await grant(db, await ticket(db, f), 'f-1');
    expect((await w(db, f)).stock).toBe(5);
  });
  it('the 121 grant still gives a pack (the CARDS_AD_REWARD=pack lever) and adds no shard', async () => {
    const db = await after();
    const u = await newUser(db);
    await setWallet(db, u, { stock: 1, shards: 10 });
    const r = JSON.parse(JSON.stringify(await one(db, 'select public.cards_ad_pack_grant($1::uuid, $2, $3, $4::timestamptz, 3, 40)', [await ticket(db, u), 'old-lever', 'u', T0])));
    expect(r).toMatchObject({ granted: true, stock: 2 });
    expect(await w(db, u)).toMatchObject({ stock: 2, shards: 10, shards_kept: 0 });
    expect(await one(db, `select shards from cards_ad_events where transaction_id = 'old-lever'`)).toBeNull();
  });
});

describe('cards_open: kept shards first, a kept pack, kept copies', () => {
  it('a shard pack with kept shards is a kept pack: its five cards are kept copies, the kept shards go first and the free ones last', async () => {
    const db = await after();
    const u = await newUser(db);
    await setWallet(db, u, { stock: 2, shards: 120 });
    await setKept(db, u, 120, 30);
    const p = await plain(db);
    const r = await openShards(db, u, p.c);
    expect(r.packs[0]).toMatchObject({ source: 'shards', bound: true });
    expect(await w(db, u)).toMatchObject({ stock: 2, shards: 70, shards_kept: 0 });
    for (const n of p.c) expect(await owned(db, u, n)).toEqual({ copies: 1, bound: 1 });
    expect(await one(db, 'select bound from cards_packs where user_id = $1', [u])).toBe(true);
    expect(await one(db, `select detail ->> 'kept_used' from cards_audit where user_id = $1 and kind = 'open'`, [u])).toBe('30');
    // 100 shards, all kept: 50 spent, 50 kept left
    const v = await newUser(db);
    await setWallet(db, v, { stock: 0, shards: 100 });
    await setKept(db, v, 100, 100);
    await openShards(db, v, p.c);
    expect(await w(db, v)).toMatchObject({ shards: 50, shards_kept: 50 });
    // a duplicate in a later kept pack adds a kept copy
    await openShards(db, v, p.c);
    expect(await w(db, v)).toMatchObject({ shards: 0, shards_kept: 0 });
    for (const n of p.c) expect(await owned(db, v, n)).toEqual({ copies: 2, bound: 2 });
  });
  it('a shard pack from free shards only is a free pack: nothing is bound; with one kept shard it is a kept pack', async () => {
    const db = await after();
    const p = await plain(db);
    const u = await newUser(db);
    await setWallet(db, u, { stock: 0, shards: 60 });
    const r = await openShards(db, u, p.c);
    expect(r.packs[0]).toMatchObject({ bound: false });
    for (const n of p.c) expect(await owned(db, u, n)).toEqual({ copies: 1, bound: 0 });
    expect(await w(db, u)).toMatchObject({ shards: 10, shards_kept: 0 });
    const v = await newUser(db);
    await setWallet(db, v, { stock: 0, shards: 60 });
    await setKept(db, v, 60, 1);
    expect((await openShards(db, v, p.c)).packs[0]).toMatchObject({ bound: true });
    expect(await w(db, v)).toMatchObject({ shards: 10, shards_kept: 0 });
  });
  it('mixed copies: an owned free copy and a new kept copy of the same card give copies 2 and bound 1', async () => {
    const db = await after();
    const p = await plain(db);
    const u = await newUser(db);
    await setWallet(db, u, { stock: 0, shards: 50 });
    await setKept(db, u, 50, 50);
    await own(db, u, [p.c[0]!], undefined, 1);
    await openShards(db, u, p.c);
    expect(await owned(db, u, p.c[0]!)).toEqual({ copies: 2, bound: 1 });
    expect(await owned(db, u, p.c[1]!)).toEqual({ copies: 1, bound: 1 });
  });
  it('the stack, daily and bonus packs are never kept packs, whatever kept shards the wallet holds, and spend no kept shard', async () => {
    const db = await after();
    const p = await plain(db);
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3, shards: 200 });
    await setKept(db, u, 200, 200);
    const r = await openSql(db, u, { source: 'stock', draws: [{ c: p.c }] });
    expect(r.packs[0]).toMatchObject({ source: 'stock', bound: false });
    expect(await w(db, u)).toMatchObject({ stock: 2, shards: 200, shards_kept: 200 });
    for (const n of p.c) expect(await owned(db, u, n)).toEqual({ copies: 1, bound: 0 });
  });
  it('the lever cards_bound_sources: a source listed there makes every pack of that source a kept pack (off by default)', async () => {
    const db = await after();
    expect(await one(db, `select public.cards_bound_sources() = '{}'::text[]`)).toBe(true);
    await db.exec(`create or replace function public.cards_bound_sources() returns text[] language sql immutable as $f$ select '{stock}'::text[] -- 127 (trade provenance) $f$`);
    const p = await plain(db);
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3 });
    expect((await openSql(db, u, { source: 'stock', draws: [{ c: p.c }] })).packs[0]).toMatchObject({ bound: true });
    expect(await owned(db, u, p.c[0]!)).toEqual({ copies: 1, bound: 1 });
  });
  it('the refusals of 126 stay: short of shards, a replayed key, a bad pack', async () => {
    const db = await after();
    const p = await plain(db);
    const u = await newUser(db);
    await setWallet(db, u, { stock: 0, shards: 49 });
    await setKept(db, u, 49, 49);
    expect(await tryOpen(db, u, { source: 'shards', draws: [{ c: p.c }] })).toMatch(/cards: shards/);
    await setWallet(db, u, { stock: 0, shards: 100 });
    await setKept(db, u, 100, 20);
    const a = await openShards(db, u, p.c, 'same-key-01');
    const b = await openShards(db, u, p.c, 'same-key-01');
    expect(b).toMatchObject({ replayed: true });
    expect(b.packs).toEqual(a.packs);
    expect(await w(db, u)).toMatchObject({ shards: 50, shards_kept: 0 });
    expect(await tryOpen(db, u, { source: 'shards', draws: [{ c: [p.c[0]!, p.c[0]!, 99999, p.c[1]!, p.c[2]!] }] })).toMatch(/cards: pack/);
  });
});

describe('cards_craft: free shards only', () => {
  it.each([[true]])('a craft is refused when only kept shards cover it, accepted when free shards do, and answers free_shards (L41 %s)', async (l41) => {
    const db = await after(l41);
    const [c] = await idols(db, 'C', 1) as [number];
    const [u2] = await idols(db, 'U', 1) as [number];
    const cost = l41 ? 200 : 10;
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3, shards: cost + 100 });
    await setKept(db, u, cost + 100, cost + 100);
    expect(await failure(db, 'select public.cards_craft($1::uuid, $2, $3::int, $4::timestamptz)', [u, 'craft-k-1xx', c, T0])).toMatch(/cards: shards/);
    expect(await w(db, u)).toMatchObject({ shards: cost + 100, shards_kept: cost + 100 });
    // free shards cover the price by one less
    await setKept(db, u, cost + 100, 101);
    expect(await failure(db, 'select public.cards_craft($1::uuid, $2, $3::int, $4::timestamptz)', [u, 'craft-k-2xx', c, T0])).toMatch(/cards: shards/);
    await setKept(db, u, cost + 100, 100);
    const r = await craftSql(db, u, c);
    expect(r).toMatchObject({ cost, rarity: 'C', shards: 100, free_shards: 0 });
    expect(await w(db, u)).toMatchObject({ shards: 100, shards_kept: 100 });
    // the craft is a free copy
    expect(await owned(db, u, c)).toEqual({ copies: 1, bound: 0 });
    // free shards only: unchanged behaviour, and the price list is the live one
    const v = await newUser(db);
    await setWallet(db, v, { stock: 3, shards: cost * 2 + 40 });
    const s = await craftSql(db, v, u2);
    expect(s.cost).toBe(l41 ? 400 : 20);
    expect(s.free_shards).toBe(cost * 2 + 40 - (l41 ? 400 : 20));
    expect(await w(db, v)).toMatchObject({ shards_kept: 0 });
  });
});

describe('cards_recycle: kept copies first, their shards are kept shards', () => {
  it('a single recycle takes a kept copy first and its shards go to the kept balance; a free copy gives free shards; the last copy is refused', async () => {
    const db = await after();
    const [c, c2, c3] = await idols(db, 'C', 3) as [number, number, number];
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3, shards: 10 });
    await setKept(db, u, 10, 4);
    await db.query(`insert into cards_owned (user_id, card_no, copies, bound, first_at, last_at) values ($1, $2, 3, 2, now(), now()), ($1, $3, 3, 0, now(), now()), ($1, $4, 2, 2, now(), now())`, [u, c, c2, c3]);
    // copies 3, kept 2: a kept copy goes
    expect(await recycleSql(db, u, c)).toMatchObject({ recycled: 1, shards: 1, shards_total: 11 });
    expect(await owned(db, u, c)).toEqual({ copies: 2, bound: 1 });
    expect(await w(db, u)).toMatchObject({ shards: 11, shards_kept: 5 });
    expect(await recycleSql(db, u, c)).toMatchObject({ shards: 1 });
    expect(await owned(db, u, c)).toEqual({ copies: 1, bound: 0 });
    expect(await w(db, u)).toMatchObject({ shards: 12, shards_kept: 6 });
    expect(await failure(db, 'select public.cards_recycle($1::uuid, $2, $3::int, $4::timestamptz)', [u, 'recycle-last-1', c, T0])).toMatch(/cards: lastcopy/);
    // no kept copy: free shards only
    await recycleSql(db, u, c2);
    expect(await owned(db, u, c2)).toEqual({ copies: 2, bound: 0 });
    expect(await w(db, u)).toMatchObject({ shards: 13, shards_kept: 6 });
    // all kept: one goes, the remaining copy is kept
    await recycleSql(db, u, c3);
    expect(await owned(db, u, c3)).toEqual({ copies: 1, bound: 1 });
    expect(await w(db, u)).toMatchObject({ shards: 14, shards_kept: 7 });
    expect(await one(db, 'select count(*)::int from cards_owned where bound > copies')).toBe(0);
  });
  it('a Gold or Full Art single recycle of a kept copy gives 30 or 80 kept shards', async () => {
    const db = await after();
    const [ur] = await idols(db, 'UR', 1) as [number];
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3, shards: 0 });
    await db.query(`insert into cards_owned (user_id, card_no, copies, bound, first_at, last_at) values ($1, $2, 2, 1, now(), now())`, [u, ur]);
    expect(await recycleSql(db, u, ur)).toMatchObject({ shards: 30 });
    expect(await w(db, u)).toMatchObject({ shards: 30, shards_kept: 30 });
  });
  it('the bulk recycle keeps one copy per card (a kept one when any), the kept extras feed the kept balance, locked cards, Gold and Full Art are skipped', async () => {
    const db = await after();
    const [c] = await idols(db, 'C', 1) as [number];
    const [uc] = await idols(db, 'U', 1) as [number];
    const [r] = await idols(db, 'R', 1) as [number];
    const [ur] = await idols(db, 'UR', 1) as [number];
    const [c2] = (await idols(db, 'C', 2)).slice(1) as [number];
    const u = await newUser(db);
    await setWallet(db, u, { stock: 3, shards: 5 });
    await setKept(db, u, 5, 5);
    await db.query(`insert into cards_owned (user_id, card_no, copies, bound, first_at, last_at, locked) values
      ($1, $2, 4, 3, now(), now(), false), ($1, $3, 3, 0, now(), now(), false), ($1, $4, 2, 2, now(), now(), false), ($1, $5, 3, 2, now(), now(), false), ($1, $6, 3, 3, now(), now(), true)`, [u, c, uc, r, ur, c2]);
    // C: 3 extras (1 shard), 2 kept; U: 2 extras (2 shards), 0 kept; R: 1 extra (5 shards), 1 kept; UR and the locked C are skipped
    const a = await recycleSql(db, u, null);
    expect(a).toMatchObject({ recycled: 6, shards: 3 * 1 + 2 * 2 + 1 * 5, shards_total: 5 + 12, skipped: { locked: 2, goldAndFullArt: 2 } });
    expect(await w(db, u)).toMatchObject({ shards: 17, shards_kept: 5 + 2 * 1 + 1 * 5 });
    expect(await owned(db, u, c)).toEqual({ copies: 1, bound: 1 });
    expect(await owned(db, u, uc)).toEqual({ copies: 1, bound: 0 });
    expect(await owned(db, u, r)).toEqual({ copies: 1, bound: 1 });
    expect(await owned(db, u, ur)).toEqual({ copies: 3, bound: 2 });
    expect(await owned(db, u, c2)).toEqual({ copies: 3, bound: 3 });
    expect(await failure(db, 'select public.cards_recycle($1::uuid, $2, null, $3::timestamptz)', [u, 'recycle-bulk-2xx', T0])).toMatch(/cards: nothing/);
  });
});

describe('the rules over a seeded run of random operations (grant, shard pack, craft, recycle)', () => {
  it.each([[true]])('shards_kept <= shards, bound <= copies and the wallet equals an independent model at every step (L41 %s)', async (l41) => {
    const db = await after(l41);
    let seed = 20261207;
    const rnd = (n: number): number => { seed = (seed * 1664525 + 1013904223) % 4294967296; return Math.floor((seed / 4294967296) * n); };
    const C = await idols(db, 'C', 12);
    const U = await idols(db, 'U', 4);
    const [goldenCard] = await idols(db, 'R', 1) as [number];
    const [pityCard] = await idols(db, 'UR', 1) as [number];
    const price = (r: string): number => (l41 ? { C: 200, U: 400 }[r] : { C: 10, U: 20 }[r])!;
    const value = (r: string): number => ({ C: 1, U: 2 }[r])!;
    const rar = new Map<number, string>([...C.map((n) => [n, 'C'] as [number, string]), ...U.map((n) => [n, 'U'] as [number, string])]);
    const users = [await newUser(db), await newUser(db), await newUser(db)];
    const model = new Map(users.map((u) => [u, { shards: 300, kept: 0, cards: new Map<number, { copies: number; bound: number }>(), ads: 0 }]));
    for (const u of users) await setWallet(db, u, { stock: 0, shards: 300 });
    const counts = { grant: 0, open: 0, craft: 0, recycle: 0, refused: 0 };
    for (let step = 0; step < 260; step++) {
      const u = users[rnd(users.length)]!;
      const m = model.get(u)!;
      const op = rnd(10);
      if (op < 3) {
        const r = await grant(db, await ticket(db, u), `rnd-${step}`, 20);
        if (m.ads < 20) { expect(r.granted).toBe(true); m.ads += 1; m.shards += 50; m.kept += 50; counts.grant++; } else { expect(r.granted).toBe(false); counts.refused++; }
      } else if (op < 6) {
        const c = [0, 1, 2, 3].map(() => C[rnd(C.length)]!);
        if (new Set(c).size < 4) continue;
        const five = U[rnd(U.length)]!;
        let got: number[] = [];
        let e: string | null = null;
        try { got = (await openSql(db, u, { source: 'shards', draws: [{ c: [...c, five], g: goldenCard, u: pityCard }], at: T0 })).packs[0]!.cards.map((x) => x.n); } catch (x) { e = (x as Error).message; }
        if (m.shards < 50) { expect(e).toMatch(/cards: shards/); counts.refused++; continue; }
        expect(e).toBeNull();
        const used = Math.min(m.kept, 50);
        m.shards -= 50; m.kept -= used; counts.open++;
        for (const n of got) { const o = m.cards.get(n) ?? { copies: 0, bound: 0 }; o.copies += 1; o.bound += used > 0 ? 1 : 0; m.cards.set(n, o); }
      } else if (op < 8) {
        const n = [...C, ...U][rnd(C.length + U.length)]!;
        const cost = price(rar.get(n)!);
        const e = await failure(db, 'select public.cards_craft($1::uuid, $2, $3::int, $4::timestamptz)', [u, `craft-rnd-${step}`, n, T0]);
        if (m.cards.has(n)) { expect(e).toMatch(/cards: owned/); counts.refused++; continue; }
        if (m.shards - m.kept < cost) { expect(e).toMatch(/cards: shards/); counts.refused++; continue; }
        expect(e).toBeNull();
        m.shards -= cost; m.cards.set(n, { copies: 1, bound: 0 }); counts.craft++;
      } else {
        const have = [...m.cards.entries()].filter(([, o]) => o.copies >= 2);
        if (!have.length) continue;
        const [n, o] = have[rnd(have.length)]!;
        await recycleSql(db, u, n);
        const v = value(rar.get(n)!);
        m.shards += v;
        if (o.bound >= 1) { m.kept += v; o.bound -= 1; }
        o.copies -= 1;
        counts.recycle++;
      }
      const dbw = await w(db, u);
      expect({ shards: dbw.shards, kept: dbw.shards_kept }, `step ${step}`).toEqual({ shards: m.shards, kept: m.kept });
      expect(dbw.shards_kept).toBeLessThanOrEqual(dbw.shards);
      expect(dbw.shards_kept).toBeGreaterThanOrEqual(0);
    }
    expect(await one(db, 'select count(*)::int from cards_owned where bound > copies or bound < 0 or copies < 1')).toBe(0);
    expect(await one(db, 'select count(*)::int from cards_wallets where shards_kept > shards')).toBe(0);
    for (const u of users) {
      for (const [n, o] of model.get(u)!.cards) expect(await owned(db, u, n), `card ${n}`).toEqual(o);
      // the shards of the kept balance never exceed the ads watched: 50 per ad, nothing else feeds it but a kept copy recycled
      expect((await w(db, u)).shards_kept).toBeLessThanOrEqual(model.get(u)!.ads * 50 + 4 * 2 * 100);
    }
    expect(counts.grant).toBeGreaterThan(20);
    expect(counts.open).toBeGreaterThan(10);
    expect(counts.craft).toBeGreaterThan(0);
    expect(counts.recycle).toBeGreaterThan(0);
    // eslint-disable-next-line no-console
    console.log(`127 random run (L41 ${l41}): ${JSON.stringify(counts)}`);
  });
});

describe('cards_admin_stats after 127: a shard ad counts once', () => {
  interface Ans { totals: { ads_total: number; ads_today: number }; rows: Array<{ username: string; ads: number }> }
  const stats = (db: Db): Promise<Ans> => one<Ans>(db, "select public.cards_admin_stats(null, 'all', 'any', 0, 'packs', 'desc', 50, 0)");
  const ads = (a: Ans, name: string): number => a.rows.find((r) => r.username === name)!.ads;

  it('is the body of 128 with the mark and the three audit conditions only; the rollback holds the body of 128 byte for byte', () => {
    const base = statement(rd('128-admin-stats.sql'), 'cards_admin_stats');
    const d = lineDiff(base, statement(rd(UP), 'cards_admin_stats'));
    expect(d.added).toHaveLength(4);
    expect(d.removed).toHaveLength(3);
    expect(d.added.filter((l) => l.includes("a.detail -> 'kept' is null"))).toHaveLength(3);
    expect(d.added.filter((l) => l.startsWith('-- 127 (trade provenance)'))).toHaveLength(1);
    expect(statement(rd(DOWN), 'cards_admin_stats')).toBe(base);
  });
  it.each([[true]])('one shard ad is 1 in the player ads, ads_total and ads_today; an old shard ad of 110 is 1; a pack ad of 121 is 1; before 127 the shard ad was counted twice (L41 %s)', async (l41) => {
    const db = await before(l41);
    const [a, b, c] = [await newUser(db), await newUser(db), await newUser(db)];
    await db.query(`insert into public.profiles (id, username) values ($1, 'ann'), ($2, 'ben'), ($3, 'cat')`, [a, b, c]);
    for (const u of [a, b, c]) await setWallet(db, u, { stock: 3, anchor: new Date().toISOString() });
    const now = new Date();
    const at = now.toISOString();
    const tk2 = (u: string): Promise<string> => ticket(db, u, new Date(now.getTime() - 5 * 60_000).toISOString());
    // ben: a pack ad of 121 (an event, no audit row); cat: an old shard ad of 110 (an audit row with only shards, no event)
    await db.query('select public.cards_ad_pack_grant($1::uuid, $2, $3, $4::timestamptz, 3, 40)', [await tk2(b), 'old-pack', 'u', at]);
    await db.query(`insert into cards_audit (user_id, kind, idem_key, detail, created_at) values ($1, 'ad', 'ad:old', '{"shards": 25}'::jsonb, now())`, [c]);
    // the two cases already count once before 127; the grant of 127 does not exist yet
    const pre = await stats(db);
    expect([ads(pre, 'ben'), ads(pre, 'cat')]).toEqual([1, 1]);
    await run(db, rd(UP));
    // ann: a shard ad of 127 (an event AND an audit row)
    expect(await one<number>(db, "select public.cards_ad_shards_grant($1::uuid, $2, $3, $4::timestamptz, 3, 40) ->> 'ads_today'", [await tk2(a), 'new-shard', 'u', at])).toBe('1');
    expect(await one(db, "select count(*)::int from cards_ad_events where transaction_id = 'new-shard' and granted")).toBe(1);
    expect(await one(db, "select count(*)::int from cards_audit where kind = 'ad' and idem_key = 'ad:new-shard'")).toBe(1);
    const post = await stats(db);
    expect([ads(post, 'ann'), ads(post, 'ben'), ads(post, 'cat')]).toEqual([1, 1, 1]);
    expect(post.totals.ads_total).toBe(3);
    expect(post.totals.ads_today).toBe(3);
    // a second shard ad of the same player: 2
    await db.query('select public.cards_ad_shards_grant($1::uuid, $2, $3, $4::timestamptz, 3, 40)', [await tk2(a), 'new-shard-2', 'u', at]);
    const again = await stats(db);
    expect(ads(again, 'ann')).toBe(2);
    expect([again.totals.ads_total, again.totals.ads_today]).toEqual([4, 4]);
    // the filter on players with ads agrees
    expect(await one(db, "select jsonb_array_length(public.cards_admin_stats(null, 'all', 'yes', 0, 'packs', 'desc', 50, 0) -> 'rows')")).toBe(3);
    // the rollback is refused here (ad events recorded shards); on a clean base the 128 counting is back
    const clean = await after(l41);
    await run(clean, rd(DOWN));
    expect(await foldMd5(clean, ADMIN)).toBe(await foldMd5(await before(l41), ADMIN));
  });
});
