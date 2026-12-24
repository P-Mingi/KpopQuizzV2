// CM-DM02: one answer for every age. cm_dm_gate and the DM functions on PGlite (C01 to C07, AM01, AM01v, stand-ins of the KpopCards friends and of the game tables, CM-ST01, CM-DM01, then CM-DM02).
// The SQL files are private (docs/community/sql, never in git): the suite reads them from the main checkout when they are there and skips otherwise.
// Set CM_DM02_SQL_DIR to point at the folder. A run from 23:50 to 00:30 UTC puts the clock after the window for the files that carry the time guard, like the other lots.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { apply, freshDb, inGuardWindow, one, readSql, rows } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 240_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findDir(): string | null {
  const cands = [process.env.CM_DM02_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && existsSync(path.join(c, 'CM-DM02-same-answer.sql')) && existsSync(path.join(c, 'CM-DM01.sql'))) ?? null;
}
const DIR = findDir();
const read = (f: string): string => (DIR && existsSync(path.join(DIR, f)) ? readFileSync(path.join(DIR, f), 'utf8') : '');
const DM01 = read('CM-DM01.sql');
const ST01 = read('CM-ST01.sql');
const DM02 = read('CM-DM02-same-answer.sql');
const ROLLBACK = read('CM-DM02-same-answer.rollback.sql');
const FINAL_VERIFY = read('FINAL-VERIFY.sql');

/** Runs a file that carries the 23:50 to 00:30 UTC guard with the clock put just after the window when the real time is inside it. */
async function run(db: PGlite, sql: string): Promise<void> {
  if (vi.isFakeTimers() || !inGuardWindow(new Date())) { await db.exec(sql); return; }
  const at = new Date(); at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
  try { await db.exec(sql); } finally { vi.useRealTimers(); }
}
async function failure(db: PGlite, sql: string): Promise<string | null> { try { await run(db, sql); return null; } catch (e) { return (e as Error).message; } }

/** The production objects CM-ST01 and CM-DM01 read and the repo has no file for: the KpopCards friends (cards 112) and the game tables of the stickers. */
const STAND_IN = `
create table public.cards_friend_codes (code text primary key, user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours', used_at timestamptz, used_by uuid);
create table public.cards_friends (user_id uuid not null references auth.users(id) on delete cascade, friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, friend_id), check (user_id <> friend_id));
alter table public.cards_friends enable row level security;
alter table public.quizzes add column quiz_type text;
create table public.battles (id uuid primary key default gen_random_uuid(), challenger_hash text);
create table public.battle_results (battle_id uuid, user_id uuid, player_hash text, created_at timestamptz not null default now());
create table public.bt_runs (player_id uuid, completed boolean not null default false, rounds int not null default 0, created_at timestamptz not null default now());
create table public.dle_plays (id uuid primary key default gen_random_uuid(), user_id uuid, game_id text, play_date date, status text);
`;

/** The live passport deletion functions C07 leans on: stand-ins, and their md5 swapped into the file, as all-files.test.ts does. */
const PROD = { run: '6f3228ecfef0fbd97a8c9444494d5d82', purge: '476523d31dd35babb915b880dead29e9', admin: 'b166900ee8a1172bc9269135e9d83873' };
const PASSPORT_STAND_IN = `
create function public.passport_run_deletion(p_user uuid, p_dry_run boolean) returns jsonb language plpgsql as $$ begin return public.admin_delete_account(p_user, false, p_dry_run); end $$;
create function public.passport_world_purge(p_user uuid, p_site text, p_keep boolean, p_dry boolean) returns jsonb language plpgsql as $$ begin return '{}'::jsonb; end $$;
create function public.admin_delete_account(p_user uuid, p_keep_quizzes boolean, p_dry_run boolean) returns jsonb language plpgsql as $$
begin if not p_dry_run then delete from auth.users where id = p_user; end if; return '{}'::jsonb; end $$;
`;
async function c07(d: PGlite): Promise<string> {
  const md5 = async (sig: string): Promise<string> => one<string>(d, `select md5(pg_get_functiondef('${sig}'::regprocedure))`);
  return readSql('C07-deletion.sql').replaceAll(PROD.run, await md5('public.passport_run_deletion(uuid,boolean)')).replaceAll(PROD.purge, await md5('public.passport_world_purge(uuid,text,boolean,boolean)'))
    .replaceAll(PROD.admin, await md5('public.admin_delete_account(uuid,boolean,boolean)'));
}
/** C01 to C07, AM01 and AM01v, the stand-ins of the KpopCards friends and of the game tables, CM-ST01. */
async function chain(): Promise<PGlite> {
  const d = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql']);
  await d.exec(PASSPORT_STAND_IN);
  await d.exec(await c07(d));
  await apply(d, ['AM01-automod.sql', 'AM01v-validate.sql']);
  await d.exec(STAND_IN);
  await run(d, ST01);
  return d;
}

type Band = '18p' | '15_17' | '13_14';
const DM_FNS = `p.pronamespace = 'public'::regnamespace and (p.proname like 'cm\\_dm\\_%' or p.proname like 'cm\\_friend\\_%')`;

describe.skipIf(!DIR)('CM-DM02 same answer', () => {
  let db: PGlite;
  let n = 0;
  const uid = (): string => `30000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const names = new Map<string, string>();
  const q = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, p)).rows;
  const nameOf = (id: string): string => names.get(id) ?? id;

  async function user(handle: string, band: Band = '18p', o: { banned?: boolean; onboarded?: boolean; team?: boolean } = {}): Promise<string> {
    const u = uid(); names.set(u, handle);
    await q('insert into auth.users (id) values ($1)', [u]);
    await q(`insert into public.profiles (id, username, display_name, created_at, banned_at) values ($1, $2, $2, now() - interval '400 days', $3)`, [u, handle, o.banned ? new Date().toISOString() : null]);
    await q(`insert into public.cm_profiles (user_id, age_band, rules_version, rules_accepted_at, onboarded_at) values ($1, $2, 1, now(), $3)`, [u, band, o.onboarded === false ? null : new Date(Date.now() - 100 * 86400000).toISOString()]);
    if (o.team) await q(`insert into public.editorial_accounts (user_id, display_name, beat) values ($1, $2, $2)`, [u, handle]);
    return u;
  }

  /** What a route gets back: the JSON, or the error as cm:<code> with its detail. */
  async function safe(sql: string, p: unknown[]): Promise<unknown> {
    try { return (await q<{ r: unknown }>(sql, p))[0]?.r ?? null; } catch (e) { const x = e as { message?: string; detail?: string }; let detail: unknown = null; try { detail = x.detail ? JSON.parse(x.detail) : null; } catch { detail = x.detail ?? null; }
      return { error: x.message, detail }; }
  }
  const asUser = async (u: string | null): Promise<void> => { await q(`select set_config('request.jwt.claim.sub', $1, false)`, [u ?? '']); };
  /** A read of the browser (auth.uid() is the viewer). */
  async function read1(u: string, sql: string, p: unknown[] = []): Promise<unknown> { await asUser(u); try { return await safe(sql, p); } finally { await asUser(null); } }
  const inbox = (u: string, box = 'main'): Promise<unknown> => read1(u, `select public.cm_dm_inbox($1) as r`, [box]);
  const history = (u: string, thread: number | string): Promise<unknown> => read1(u, `select public.cm_dm_history($1::bigint) as r`, [thread]);
  const state = (u: string, other: string): Promise<unknown> => read1(u, `select public.cm_dm_state($1::uuid) as r`, [other]);
  const unread = (u: string): Promise<unknown> => read1(u, `select public.cm_dm_unread() as r`);
  const friends = (u: string): Promise<unknown> => read1(u, `select public.cm_friend_list() as r`);
  const gate = async (a: string, b: string): Promise<string> => (await q<{ r: string }>(`select public.cm_dm_gate($1, $2) as r`, [a, b]))[0]!.r;

  let seq = 0;
  const nonce = (): string => `40000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
  const send = (a: string, to: string, body: string | null, o: { kind?: string; nonce?: string; sticker?: string; hold?: string; flag?: string; reply?: number } = {}): Promise<unknown> =>
    safe(`select public.cm_dm_send($1::uuid, $2::uuid, $3::text, $4::uuid, $5::text, $6::text, null::jsonb, $7::bigint, $8::text, $9::text) as r`,
      [a, to, o.kind ?? 'text', o.nonce ?? nonce(), body, o.sticker ?? null, o.reply ?? null, o.hold ?? null, o.flag ?? null]);
  const unsend = (a: string, msg: number): Promise<unknown> => safe(`select public.cm_dm_unsend($1::uuid, $2::bigint) as r`, [a, msg]);
  const answer = (a: string, thread: number, ans: string): Promise<unknown> => safe(`select public.cm_dm_request_answer($1::uuid, $2::bigint, $3::text) as r`, [a, thread, ans]);
  const typing = (a: string, thread: number): Promise<unknown> => safe(`select public.cm_dm_typing($1::uuid, $2::bigint) as r`, [a, thread]);
  const react = (a: string, msg: number, on = true): Promise<unknown> => safe(`select public.cm_dm_react($1::uuid, $2::bigint, 'love', $3::boolean) as r`, [a, msg, on]);
  const search = (a: string, term: string): Promise<unknown> => safe(`select public.cm_dm_search($1::uuid, $2::text) as r`, [a, term]);
  const friendRequest = (a: string, to: string): Promise<unknown> => safe(`select public.cm_friend_request($1::uuid, $2::uuid) as r`, [a, to]);
  const friendAnswer = (a: string, from: string, ok: boolean): Promise<unknown> => safe(`select public.cm_friend_answer($1::uuid, $2::uuid, $3::boolean) as r`, [a, from, ok]);
  const readTo = (a: string, thread: number, seqn: number): Promise<unknown> => safe(`select public.cm_dm_read($1::uuid, $2::bigint, $3::bigint) as r`, [a, thread, seqn]);
  const report = (a: string, msg: number): Promise<unknown> => safe(`select public.cm_dm_report($1::uuid, $2::bigint, 'insult') as r`, [a, msg]);
  const setPrefs = (a: string, o: { requests?: boolean }): Promise<unknown> => safe(`select public.cm_dm_set_prefs($1::uuid, $2::boolean) as r`, [a, o.requests ?? null]);
  const block = (a: string, other: string): Promise<unknown> => safe(`select public.cm_block($1::uuid, $2::uuid, 'block', true) as r`, [a, other]);
  /** Two people who are friends because an accepted friend request says so (consent). */
  async function befriend(a: string, b: string): Promise<void> {
    expect(await friendRequest(a, b)).toMatchObject({ ok: true });
    expect(await friendAnswer(b, a, true)).toMatchObject({ ok: true, friend: true });
  }
  /** A friendship the way a reusable invite link makes it: both rows, nothing else. */
  async function linkFriends(a: string, b: string): Promise<void> {
    await q('insert into public.cards_friends (user_id, friend_id) values ($1, $2), ($2, $1)', [a, b]);
  }
  /** A friendship made by a one-time code. */
  async function codeFriends(a: string, b: string): Promise<void> {
    await q('insert into public.cards_friends (user_id, friend_id) values ($1, $2), ($2, $1)', [a, b]);
    await q(`insert into public.cards_friend_codes (code, user_id, used_at, used_by) values ($1, $2, now(), $3)`, [`C${String(++seq).padStart(7, '0')}`, a, b]);
  }
  /** Moves the messages of an author into the past (the windows of the rate limits read the clock). */
  const rewind = (author: string, seconds: number): Promise<unknown> => q(`update public.cm_dm_messages set created_at = created_at - make_interval(secs => $2) where author_id = $1`, [author, seconds]);

  async function threadsOf(a: string): Promise<Array<{ id: number; ghost: boolean; user_low: string | null; user_high: string | null; ghost_to: string | null; status: string }>> {
    return await q(`select id::int, ghost, user_low, user_high, ghost_to, status from public.cm_dm_threads where user_low = $1 or user_high = $1 or ghost_to = $1 order by id`, [a]);
  }
  const msgId = (r: unknown): number => ((r as { message: { id: number } }).message.id);
  const thId = (r: unknown): number => ((r as { thread_id: number }).thread_id);

  /** The state of the catalogue the DM files touch: the functions with their definition, the columns, indexes, constraints and triggers of the DM tables. */
  async function catalogue(): Promise<string> {
    const x = async (sql: string): Promise<string> => (await rows<Record<string, unknown>>(db, sql)).map((r) => Object.values(r).join('|')).join('\n');
    return [
      await x(`select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || md5(pg_get_functiondef(p.oid)) || has_function_privilege('anon', p.oid, 'execute') || has_function_privilege('authenticated', p.oid, 'execute') || has_function_privilege('service_role', p.oid, 'execute') from pg_proc p where ${DM_FNS} order by 1`),
      await x(`select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull::text || ':' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') from pg_attribute a join pg_class c on c.oid = a.attrelid left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where c.relnamespace = 'public'::regnamespace and (c.relname like 'cm\\_dm\\_%' or c.relname = 'cm_friend_requests') and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped order by 1`),
      await x(`select indexdef from pg_indexes where schemaname = 'public' and (tablename like 'cm\\_dm\\_%' or tablename = 'cm_friend_requests') order by 1`),
      await x(`select conrelid::regclass::text || ':' || conname || ':' || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace and (conrelid::regclass::text like 'cm\\_dm\\_%') order by 1`),
      await x(`select tgrelid::regclass::text || ':' || tgname from pg_trigger where not tgisinternal and (tgrelid::regclass::text like 'cm\\_dm\\_%' or tgname like 'cm\\_dm\\_%') order by 1`),
    ].join('\n--\n');
  }
  const prosrcMd5 = async (): Promise<Record<string, string>> => Object.fromEntries((await q<{ proname: string; m: string }>(`select p.proname, md5(p.prosrc) as m from pg_proc p where ${DM_FNS}`)).map((r) => [r.proname, r.m]));

  let dm01Catalogue = '';
  let dm01Src: Record<string, string> = {};
  const adults: Record<string, string> = {};
  let owner = '';

  beforeAll(async () => {
    db = await chain();
    expect(await failure(db, DM01)).toBeNull();
    dm01Catalogue = await catalogue();
    dm01Src = await prosrcMd5();
    owner = await user('owner_x', '18p');
    await q(`insert into public.cm_staff (user_id, role, granted_at) values ($1, 'owner', now())`, [owner]);
    await q(`insert into public.cm_spaces (site_id, kind, slug, name, status) values ('kpop', 'lounge', 'dm02-lounge', 'dm02-lounge', 'open')`);
    adults.owner = owner;
  });

  it('CM-DM01 as it is in production: the md5 of the ten functions are those of FINAL-VERIFY, and the leak is there', async () => {
    if (FINAL_VERIFY) {
      for (const fn of ['cm_dm_gate', 'cm_dm_send', 'cm_dm_request_answer', 'cm_dm_typing', 'cm_dm_react', 'cm_dm_search', 'cm_dm_inbox', 'cm_dm_history', 'cm_dm_state', 'cm_friend_answer']) {
        const m = new RegExp(`\\('${fn}\\([^']*\\)', '([0-9a-f]{32})'`).exec(FINAL_VERIFY);
        expect(m, fn).not.toBeNull();
        expect(dm01Src[fn], fn).toBe(m![1]);
      }
    }
    const a = await user('lk_a', '18p'); const b = await user('lk_b', '18p'); const m = await user('lk_m', '15_17');
    expect(await gate(a, b)).toBe('request');
    expect(await gate(a, m)).toBe('cannot_message');
    expect(await send(a, m, 'Hello there, how are you today')).toMatchObject({ error: 'cm:cannot_message' });
  });

  it('applies CM-DM02 and refuses without CM-DM01 or with a CM-DM01 function changed by hand', async () => {
    const bare = await freshDb(['C01-core.sql']);
    expect(await failure(bare, DM02)).toMatch(/CM-DM01 is not applied/);
    await db.exec(`create or replace function public.cm_dm_gate(p_actor uuid, p_to uuid) returns text language sql as $$ select 'request'::text $$`);
    expect(await failure(db, DM02)).toMatch(/cm_dm_gate is not the one of CM-DM01/);
    await run(db, DM01);
    expect(await catalogue()).toBe(dm01Catalogue);
    expect(await failure(db, DM02)).toBeNull();
    expect(await catalogue()).not.toBe(dm01Catalogue);
  });

  // ---- the same answer -------------------------------------------------------------------------------------------------------------------------------------------------

  type PairKind = 'aa' | 'am' | 'ma' | 'mm';
  const BANDS: Record<PairKind, [Band, Band]> = { aa: ['18p', '18p'], am: ['18p', '15_17'], ma: ['15_17', '18p'], mm: ['15_17', '15_17'] };
  const REAL: PairKind[] = ['aa', 'mm'];
  const GHOST: PairKind[] = ['am', 'ma'];

  /** Turns ids and times into tokens so that two runs of the same story on different people can be compared with toEqual. */
  class Norm {
    private maps = new Map<string, Map<unknown, number>>();
    constructor(private who: Record<string, string>) {}
    private ord(k: string, v: unknown): string { let m = this.maps.get(k); if (!m) { m = new Map(); this.maps.set(k, m); } if (!m.has(v)) m.set(v, m.size + 1); return `#${k}${m.get(v)}`; }
    walk(v: unknown, key = ''): unknown {
      if (Array.isArray(v)) return v.map((x) => this.walk(x, key));
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, this.walk(x, k)]));
      if (typeof v === 'string') {
        if (this.who[v]) return this.who[v];
        { const mm = /^(dm_message|dm_thread):(\d+)$/.exec(v); if (mm) return `${mm[1]}:${this.ord(mm[1]!, Number(mm[2]))}`; }
        if (/^\d{4}-\d\d-\d\dT/.test(v)) return 'T';
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-/.test(v)) return key === 'client_nonce' ? 'N' : 'UUID';
        return v;
      }
      if (typeof v === 'number' && ['id', 'thread_id', 'message_id', 'report_id', 'next_cursor'].includes(key)) return this.ord(key === 'id' ? 'm' : key, v);
      return v;
    }
  }
  /** The effects of an answer, cut in two: what is addressed to somebody (dm), and the rest. */
  const withoutDm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(withoutDm);
    if (v && typeof v === 'object') {
      const o = { ...(v as Record<string, unknown>) };
      if (o.effects && typeof o.effects === 'object') { const e = { ...(o.effects as Record<string, unknown>) }; delete e.dm; o.effects = e; }
      return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, withoutDm(x)]));
    }
    return v;
  };

  interface Story { s: string; r: string; steps: Record<string, unknown> }
  const stories = new Map<PairKind, Story>();

  async function story(kind: PairKind, tag: string): Promise<Story> {
    const [sb, rb] = BANDS[kind];
    const s = await user(`snd_${tag}`, sb); const r = await user(`rcv_${tag}`, rb);
    const steps: Record<string, unknown> = {};
    steps.state_before = await state(s, r);
    const first = await send(s, r, 'Hi! I loved your quiz about the new album, want to play together?', { nonce: nonce() });
    steps.send = first;
    steps.retry = await send(s, r, 'Hi! I loved your quiz about the new album, want to play together?', { nonce: (await q<{ client_nonce: string }>('select client_nonce from public.cm_dm_messages where author_id = $1', [s]))[0]!.client_nonce });
    steps.resend = await send(s, r, 'Second message while the first one waits');
    steps.sticker_after = await send(s, r, null, { kind: 'sticker', sticker: 'love' });
    const th = thId(first); const mid = msgId(first);
    steps.inbox_main = await inbox(s); steps.inbox_requests = await inbox(s, 'requests');
    steps.history = await history(s, th); steps.state = await state(s, r); steps.unread = await unread(s);
    steps.search = await search(s, `rcv_${tag}`);
    steps.typing = await typing(s, th); steps.react = await react(s, mid); steps.accept_own = await answer(s, th, 'accept');
    steps.read = await readTo(s, th, 1);
    steps.friend_request = await friendRequest(s, r); steps.friend_request_again = await friendRequest(s, r);
    steps.friend_list = await friends(s); steps.friend_list_recipient = await friends(r);
    steps.inbox_reload = await inbox(s); steps.history_reload = await history(s, th);
    steps.cancel = await unsend(s, mid);
    steps.cancel_again = await unsend(s, mid);
    steps.history_after_cancel = await history(s, th); steps.inbox_after_cancel = await inbox(s); steps.state_after_cancel = await state(s, r);
    steps.new_request_after_cancel = await send(s, r, 'Trying again after the cancel');
    return { s, r, steps };
  }
  function normalised(st: Story, kind: PairKind): Record<string, unknown> {
    const nm = new Norm({ [st.s]: 'S', [st.r]: 'R', [nameOf(st.s)]: 'S', [nameOf(st.r)]: 'R' });
    void kind;
    return nm.walk(st.steps) as Record<string, unknown>;
  }

  it('the gate answers the same for the four pairs: request, never an answer that depends on an age band', async () => {
    for (const kind of ['aa', 'am', 'ma', 'mm'] as PairKind[]) {
      const a = await user(`gt_a_${kind}`, BANDS[kind][0]); const b = await user(`gt_b_${kind}`, BANDS[kind][1]);
      expect(await gate(a, b), kind).toBe('request');
      expect(await gate(b, a), kind).toBe('request');
    }
    const src = (await q<{ prosrc: string }>(`select prosrc from pg_proc where proname = 'cm_dm_gate'`))[0]!.prosrc;
    expect(src).not.toMatch(/cm_dm_cross|15_17|18p|friend_agreed/);
    const body = (await q<{ prosrc: string }>(`select prosrc from pg_proc where proname = 'cm_dm_friend_ok'`))[0]!.prosrc;
    expect(body).not.toMatch(/15_17|18p/);
  });

  it('send, resend, inbox, history, state, typing, react, accept, friend request, cancel: the four pairs answer the same, whole JSON compared', async () => {
    for (const kind of ['aa', 'am', 'ma', 'mm'] as PairKind[]) stories.set(kind, await story(kind, kind));
    const norm = Object.fromEntries([...stories].map(([k, st]) => [k, normalised(st, k)])) as Record<PairKind, Record<string, unknown>>;
    // the answers of a request are the answers of a request: a first look at the story
    expect(norm.aa.send).toMatchObject({ created: true, held: false, request: true, new_thread: true });
    expect(norm.aa.resend).toMatchObject({ error: 'cm:request_pending' });
    expect(norm.aa.sticker_after).toMatchObject({ error: 'cm:request_pending' });
    expect(norm.aa.react).toMatchObject({ error: 'cm:action_invalid' });
    expect(norm.aa.accept_own).toMatchObject({ error: 'cm:action_invalid' });
    // the whole JSON of every step, effects included, between the two real ones and between the two ghosts
    expect(norm.mm).toEqual(norm.aa);
    expect(norm.ma).toEqual(norm.am);
    // and between a real one and a ghost, the effects addressed to somebody left aside
    for (const k of GHOST) expect(withoutDm(norm[k])).toEqual(withoutDm(norm.aa));
    // what differs is only what is addressed to the other person: a request goes to them, a ghost goes nowhere
    for (const k of REAL) {
      const st = stories.get(k)!;
      const fx = (stories.get(k)!.steps.send as { effects: { dm: Array<{ user_id: string; event: string }> } }).effects;
      expect(fx.dm.map((e) => [e.user_id, e.event]), k).toEqual([[st.r, 'dm_request']]);
    }
    for (const k of GHOST) {
      expect((stories.get(k)!.steps.send as { effects: unknown }).effects, k).toEqual({});
      expect((stories.get(k)!.steps.cancel as { effects: unknown }).effects, k).toEqual({});
      expect((stories.get(k)!.steps.retry as { effects: unknown }).effects, k).toEqual({});
    }
    // the friend request is delivered the same way to the four
    for (const k of ['aa', 'am', 'ma', 'mm'] as PairKind[]) {
      const st = stories.get(k)!;
      expect((st.steps.friend_request as { effects: { dm: Array<{ user_id: string }> } }).effects.dm.map((e) => e.user_id), k).toEqual([st.r]);
    }
  });

  it('a friend with consent is the control: another answer, an open conversation', async () => {
    const a = await user('ctl_a', '18p'); const m = await user('ctl_m', '15_17');
    await befriend(a, m);
    expect(await gate(a, m)).toBe('friend'); expect(await gate(m, a)).toBe('friend');
    const r = await send(a, m, 'Hello friend, ready for the quiz tonight?') as { request: boolean; effects: { dm: Array<{ event: string; user_id: string }> } };
    expect(r.request).toBe(false);
    expect(r.effects.dm).toEqual([expect.objectContaining({ user_id: m, event: 'dm' })]);
    const norm = (s: Story) => new Norm({ [s.s]: 'S', [s.r]: 'R' }).walk(s.steps.send);
    expect(new Norm({ [a]: 'S', [m]: 'R' }).walk(r)).not.toEqual(norm(stories.get('am')!));
    expect(await inbox(m)).toMatchObject({ threads: [expect.objectContaining({ pending: false })] });
  });

  // ---- the other person sees nothing ------------------------------------------------------------------------------------------------------------------------------------

  /** Everything the browser can read about a person, in one object: before and after somebody writes to them, it must be the same when the words went to a ghost. */
  async function viewOf(r: string, s: string): Promise<unknown> {
    return {
      inbox: await inbox(r), requests: await inbox(r, 'requests'), unread: await unread(r), state: await state(r, s), friends: await friends(r), search: await search(r, nameOf(s)),
      exportOf: await safe(`select public.cm_dm_export($1::uuid) as r`, [r]), gate: await gate(r, s),
      members: await q(`select thread_id::int, user_id from public.cm_dm_members where user_id = $1 order by 1`, [r]),
      threads: await q(`select id::int from public.cm_dm_threads where user_low = $1 or user_high = $1 order by 1`, [r]),
      notifications: await q(`select count(*)::int as n from public.creator_notifications where user_id = $1`, [r]),
      realtime: await q(`select count(*)::int as n from realtime.messages`),
    };
  }
  /** Every call the other person could make with the ids of a ghost: the answer must be the one of an id that does not exist. */
  async function probes(r: string, th: number, mid: number): Promise<unknown> {
    return {
      history: await history(r, th), typing: await typing(r, th), react: await react(r, mid), unreact: await react(r, mid, false), answer: await answer(r, th, 'accept'), answerDelete: await answer(r, th, 'delete'),
      report: await report(r, mid), read: await readTo(r, th, 1), unsend: await unsend(r, mid),
      threadSet: await safe(`select public.cm_dm_thread_set($1::uuid, $2::bigint, true, true) as r`, [r, th]),
    };
  }

  it('the person a ghost is sent to sees nothing of it: no inbox line, no counter, no state, no search, no export, no notification, no broadcast, and every id answers as if it did not exist', async () => {
    for (const kind of GHOST) {
      const [sb, rb] = BANDS[kind];
      const s = await user(`inv_s_${kind}`, sb); const r = await user(`inv_r_${kind}`, rb); const peer = await user(`inv_p_${kind}`, rb);
      expect(await send(peer, r, 'A real request from a person of my own age band')).toMatchObject({ created: true });
      const before = await viewOf(r, s);
      const sent = await send(s, r, 'This is a message the other person must never see') as { thread_id: number; message: { id: number } };
      expect(sent).toMatchObject({ created: true, request: true, effects: {} });
      expect(await viewOf(r, s), kind).toEqual(before);
      // the ghost is there for its sender
      expect(await inbox(s)).toMatchObject({ threads: [expect.objectContaining({ thread_id: sent.thread_id, pending: true })] });
      // an id of a ghost and an id that does not exist give the same answers
      const ghost = await probes(r, sent.thread_id, sent.message.id);
      const none = await probes(r, 987654, 987654);
      expect(ghost, kind).toEqual(none);
      expect(JSON.stringify(ghost)).toContain('cm:not_found');
      // still the same after all those calls
      expect(await viewOf(r, s), kind).toEqual(before);
      // the rows: one thread with one member, no id of the target in a user column
      const t = (await threadsOf(s)).filter((x) => x.id === sent.thread_id)[0]!;
      expect(t).toMatchObject({ ghost: true, user_low: s, user_high: null, ghost_to: r, status: 'request' });
      expect(await q('select user_id from public.cm_dm_members where thread_id = $1', [sent.thread_id])).toEqual([{ user_id: s }]);
    }
  });

  it('a ghost has no second member by construction: the database refuses it', async () => {
    const s = await user('gd_s', '18p'); const r = await user('gd_r', '15_17');
    const sent = await send(s, r, 'Ghost to be guarded by the constraints') as { thread_id: number };
    await expect(db.query('insert into public.cm_dm_members (thread_id, user_id) values ($1, $2)', [sent.thread_id, r])).rejects.toThrow(/no member but its sender/);
    await expect(db.query('update public.cm_dm_threads set user_high = $2 where id = $1', [sent.thread_id, r])).rejects.toThrow(/cm_dm_threads_ghost_check|violates check/);
    await expect(db.query('update public.cm_dm_threads set status = $2 where id = $1', [sent.thread_id, 'open'])).rejects.toThrow(/cm_dm_threads_ghost_check|violates check/);
    await expect(db.query(`insert into public.cm_dm_threads (user_low, user_high, status, requested_by, ghost, ghost_to) values ($1, null, 'request', $1, true, $2)`, [s, r])).rejects.toThrow(/cm_dm_threads_ghost_key|duplicate key/);
  });

  it('two crossed ghosts stay two conversations, and a reply opens nothing', async () => {
    const a = await user('cx_a', '18p'); const m = await user('cx_m', '15_17');
    const g1 = await send(a, m, 'First, from the adult to the younger one') as { thread_id: number };
    const g2 = await send(m, a, 'And the younger one writes to the adult') as { thread_id: number; request: boolean };
    expect(g2.request).toBe(true);
    expect(g1.thread_id).not.toBe(g2.thread_id);
    const ts = await q<{ id: number; ghost: boolean; status: string; requested_by: string }>(`select id::int, ghost, status, requested_by from public.cm_dm_threads where ghost_to in ($1, $2) order by id`, [a, m]);
    expect(ts).toEqual([{ id: g1.thread_id, ghost: true, status: 'request', requested_by: a }, { id: g2.thread_id, ghost: true, status: 'request', requested_by: m }]);
    expect(await q('select thread_id::int, user_id from public.cm_dm_members where thread_id in ($1, $2) order by 1', [g1.thread_id, g2.thread_id])).toEqual([{ thread_id: g1.thread_id, user_id: a }, { thread_id: g2.thread_id, user_id: m }]);
    // each one sees only theirs, as a pending request they sent; nothing in the box of requests received
    for (const [u, th, other] of [[a, g1.thread_id, m], [m, g2.thread_id, a]] as const) {
      expect(await inbox(u)).toMatchObject({ threads: [expect.objectContaining({ thread_id: th, pending: true, with: expect.objectContaining({ id: other }) })] });
      expect(await inbox(u, 'requests')).toMatchObject({ threads: [] });
      expect(await unread(u)).toEqual({ messages: 0, requests: 0, friend_requests: 0 });
    }
    expect(await history(a, g2.thread_id)).toMatchObject({ error: 'cm:not_found' });
    expect(await history(m, g1.thread_id)).toMatchObject({ error: 'cm:not_found' });
    expect(await send(m, a, 'A second one before any answer')).toMatchObject({ error: 'cm:request_pending' });
    // for the same two bands as friends of nobody, the real request of today opens when the other one writes back (the control of the story above)
    for (const kind of REAL) {
      const x = await user(`cx_x_${kind}`, BANDS[kind][0]); const y = await user(`cx_y_${kind}`, BANDS[kind][1]);
      const first = await send(x, y, 'A request between two of the same age band') as { thread_id: number };
      const back = await send(y, x, 'And the answer, which accepts it') as { thread_id: number; request: boolean; effects: { dm: Array<{ user_id: string; event: string }> } };
      expect(back.thread_id).toBe(first.thread_id); expect(back.request).toBe(false);
      expect(back.effects.dm).toEqual([expect.objectContaining({ user_id: x, event: 'dm' })]);
      expect(await inbox(x)).toMatchObject({ threads: [expect.objectContaining({ pending: false, unread: 1 })] });
    }
  });

  it('friends with consent: the ghosts of the pair become the conversation, in time order, and the younger one sees none of what came before', async () => {
    const a = await user('fo_a', '18p'); const m = await user('fo_m', '15_17');
    const g1 = await send(a, m, 'Adult first message, never delivered') as { thread_id: number; message: { id: number } };
    await rewind(a, 120);
    const g2 = await send(m, a, 'Younger one writes to the adult as well') as { thread_id: number; message: { id: number } };
    await rewind(m, 60);
    expect(await friendRequest(a, m)).toMatchObject({ ok: true, friend: false });
    // not friends yet: the younger one's box has nothing
    expect(await inbox(m)).toMatchObject({ threads: [expect.objectContaining({ thread_id: g2.thread_id })] });
    expect(await friendAnswer(m, a, true)).toMatchObject({ ok: true, friend: true });
    const ts = await q<{ id: number; ghost: boolean; status: string; user_low: string; user_high: string; last_seq: number }>('select id::int, ghost, status, user_low, user_high, last_seq::int from public.cm_dm_threads where id in ($1, $2) or user_low in ($3, $4) order by id', [g1.thread_id, g2.thread_id, a, m]);
    expect(ts).toHaveLength(1);
    expect(ts[0]).toMatchObject({ id: g1.thread_id, ghost: false, status: 'open', last_seq: 2 });
    expect(new Set([ts[0]!.user_low, ts[0]!.user_high])).toEqual(new Set([a, m]));
    const order = await q<{ id: number; seq: number; author_id: string }>('select id::int, seq::int, author_id from public.cm_dm_messages where thread_id = $1 order by seq', [g1.thread_id]);
    expect(order).toEqual([{ id: g1.message.id, seq: 1, author_id: a }, { id: g2.message.id, seq: 2, author_id: m }]);
    // the adult finds everything, the younger one nothing of the past
    expect((await history(a, g1.thread_id) as { messages: unknown[]; status: string }).messages).toHaveLength(2);
    expect(await history(a, g1.thread_id)).toMatchObject({ status: 'open', friend: true });
    expect(await history(m, g1.thread_id)).toMatchObject({ messages: [], status: 'open', friend: true });
    expect(await unread(a)).toMatchObject({ messages: 1 });
    expect(await unread(m)).toMatchObject({ messages: 0 });
    expect(await inbox(m)).toMatchObject({ threads: [] });
    // from now on it is a conversation
    const next = await send(a, m, 'Now you can read me') as { request: boolean; message: { seq: number } };
    expect(next).toMatchObject({ request: false, message: { seq: 3 } });
    expect(await history(m, g1.thread_id)).toMatchObject({ messages: [expect.objectContaining({ seq: 3, body: 'Now you can read me' })] });
    expect(await unread(m)).toMatchObject({ messages: 1 });
    expect(await q('select count(*)::int as n from public.cm_dm_threads where ghost and (user_low in ($1, $2) or ghost_to in ($1, $2))', [a, m])).toEqual([{ n: 0 }]);
  });

  it('friends with a one-time code: the conversation opens at the next send of either one; an invite link alone is not consent', async () => {
    const a = await user('fc_a', '18p'); const m = await user('fc_m', '15_17');
    const g = await send(a, m, 'Before the code, never delivered') as { thread_id: number };
    await codeFriends(a, m);
    expect(await gate(a, m)).toBe('friend'); expect(await gate(m, a)).toBe('friend');
    expect(await inbox(m)).toMatchObject({ threads: [] });
    const r = await send(m, a, 'I used your code, it is me') as { thread_id: number; request: boolean; message: { seq: number } };
    expect(r).toMatchObject({ thread_id: g.thread_id, request: false, message: { seq: 2 } });
    expect(await history(m, g.thread_id)).toMatchObject({ messages: [expect.objectContaining({ seq: 2 })] });
    expect((await history(a, g.thread_id) as { messages: unknown[] }).messages).toHaveLength(2);
    // an invite link alone: a friend list entry, the gate says request, the ghost stays a ghost, for the four pairs
    for (const kind of ['aa', 'am', 'ma', 'mm'] as PairKind[]) {
      const x = await user(`fl_x_${kind}`, BANDS[kind][0]); const y = await user(`fl_y_${kind}`, BANDS[kind][1]);
      await linkFriends(x, y);
      expect(await gate(x, y), kind).toBe('request'); expect(await gate(y, x), kind).toBe('request');
      expect(await state(x, y), kind).toMatchObject({ can: 'request', friend: true });
      const sent = await send(x, y, 'We are on each other friend list through a link') as { request: boolean };
      expect(sent.request, kind).toBe(true);
    }
  });

  // ---- the rules of the gate, the same at every age ---------------------------------------------------------------------------------------------------------------------

  /** What the gate says in eleven situations, for one pair of bands: the same list is expected for the four. */
  async function gateMatrix(kind: PairKind): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    const mk = async (tag: string, rb: Band = BANDS[kind][1], o: { banned?: boolean; onboarded?: boolean; team?: boolean } = {}) => ({ a: await user(`gm_a_${kind}_${tag}`, BANDS[kind][0]), b: await user(`gm_b_${kind}_${tag}`, rb, o) });
    let p = await mk('plain'); out.plain = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('blocked'); await block(p.a, p.b); out.blocked = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('banned', BANDS[kind][1], { banned: true }); out.banned = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('team', BANDS[kind][1], { team: true }); out.team = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('fresh', BANDS[kind][1], { onboarded: false }); out.notOnboarded = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('young', '13_14'); out.under15 = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('off'); await setPrefs(p.b, { requests: false }); out.requestsOff = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('offfriend'); await setPrefs(p.b, { requests: false }); await befriend(p.a, p.b); out.requestsOffFriend = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('link'); await linkFriends(p.a, p.b); out.link = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('code'); await codeFriends(p.a, p.b); out.code = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('answered'); await befriend(p.a, p.b); out.accepted = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    await safe(`select public.cm_friend_remove($1::uuid, $2::uuid) as r`, [p.a, p.b]); out.unfriended = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    p = await mk('declined'); await friendRequest(p.a, p.b); await friendAnswer(p.b, p.a, false); out.declined = `${await gate(p.a, p.b)}/${await gate(p.b, p.a)}`;
    return out;
  }

  it('every situation of the gate gives one answer for the four pairs of bands', async () => {
    const m = { aa: await gateMatrix('aa'), am: await gateMatrix('am'), ma: await gateMatrix('ma'), mm: await gateMatrix('mm') };
    expect(m.aa).toEqual({
      plain: 'request/request', blocked: 'blocked/cannot_message', banned: 'cannot_message/cannot_message', team: 'cannot_message/cannot_message', notOnboarded: 'cannot_message/cannot_message',
      under15: 'cannot_message/cannot_message', requestsOff: 'cannot_message/request', requestsOffFriend: 'friend/friend', link: 'request/request', code: 'friend/friend', accepted: 'friend/friend',
      unfriended: 'request/request', declined: 'request/request',
    });
    expect(m.am).toEqual(m.aa); expect(m.ma).toEqual(m.aa); expect(m.mm).toEqual(m.aa);
  });

  it('the message requests setting is read before anything about the age: the same refusal for the four, in both directions', async () => {
    for (const kind of ['aa', 'am', 'ma', 'mm'] as PairKind[]) {
      const s = await user(`rq_s_${kind}`, BANDS[kind][0]); const r = await user(`rq_r_${kind}`, BANDS[kind][1]);
      await setPrefs(r, { requests: false });
      expect(await send(s, r, 'Can I send you a request, please?'), kind).toMatchObject({ error: 'cm:cannot_message', detail: {} });
      expect(await state(s, r), kind).toMatchObject({ can: 'cannot_message' });
      expect(await history(s, 1234567)).toMatchObject({ error: 'cm:not_found' });
    }
  });

  it('the limits are those of a request, ghost or not: the cap per day counts both, the rate windows and the duplicate rule see both', async () => {
    // 10 requests a day for a member, ghosts and real ones together, then the same refusal wherever the 11th goes
    const refusals: unknown[] = [];
    for (const [tag, pattern] of [['mix', ['aa', 'am', 'aa', 'am', 'am', 'aa', 'am', 'aa', 'am', 'am']], ['real', Array(10).fill('aa')], ['ghost', Array(10).fill('am')]] as const) {
      const s = await user(`cap_s_${tag}`, '18p');
      for (const [i, k] of pattern.entries()) {
        const r = await user(`cap_r_${tag}_${i}`, BANDS[k as PairKind][1]);
        const ok = await send(s, r, `Request number ${i + 1} with its own words ${tag}`);
        expect(ok, `${tag} ${i}`).toMatchObject({ created: true, request: true });
        await rewind(s, 3600 * (i % 2 === 0 ? 0.01 : 0.02) + 40);
      }
      for (const k of ['aa', 'am'] as PairKind[]) {
        const r = await user(`cap_x_${tag}_${k}`, BANDS[k][1]);
        refusals.push(await send(s, r, `The eleventh request of ${tag}`));
      }
    }
    for (const x of refusals) expect(x).toEqual({ error: 'cm:rate_limited', detail: { reason: 'requests', retry_after: 86400 } });
    // the window of 15 seconds: a second message at once, to a ghost then to a real one and the other way round
    for (const [first, second] of [['am', 'aa'], ['aa', 'am'], ['aa', 'aa'], ['am', 'am']] as Array<[PairKind, PairKind]>) {
      const s = await user(`win_s_${first}_${second}`, '18p');
      expect(await send(s, await user(`win_a_${first}_${second}`, BANDS[first][1]), 'The first one of the window')).toMatchObject({ created: true });
      const r = await send(s, await user(`win_b_${first}_${second}`, BANDS[second][1]), 'The second one of the window') as { error: string; detail: unknown };
      expect(r.error).toBe('cm:rate_limited');
      expect(r.detail).toEqual({ retry_after: expect.any(Number) });
    }
    // the same words to a third stranger in a day, counted over ghosts and real requests
    for (const order of [['aa', 'am', 'am'], ['am', 'am', 'aa'], ['aa', 'aa', 'am']] as PairKind[][]) {
      const s = await user(`dup_s_${order.join('')}`, '18p');
      for (const [i, k] of order.entries()) {
        const r = await user(`dup_r_${order.join('')}_${i}`, BANDS[k][1]);
        const res = await send(s, r, 'Hello, I like your quiz scores a lot');
        if (i < 2) expect(res).toMatchObject({ created: true }); else expect(res).toMatchObject({ error: 'cm:duplicate' });
        await rewind(s, 40);
      }
    }
  });

  it('stickers: never in a request, ghost or not; allowed between friends and once a request is accepted', async () => {
    for (const kind of ['aa', 'am', 'ma', 'mm'] as PairKind[]) {
      const s = await user(`st_s_${kind}`, BANDS[kind][0]); const r = await user(`st_r_${kind}`, BANDS[kind][1]);
      expect(await send(s, r, null, { kind: 'sticker', sticker: 'love' }), kind).toEqual({ error: 'cm:forbidden', detail: { reason: 'request_text_only' } });
      expect(await q('select count(*)::int as n from public.cm_dm_threads where user_low = $1 or ghost_to = $2', [s, r]), `${kind} nothing left behind`).toEqual([{ n: 0 }]);
    }
    // accepted request (same band): the answer may carry a sticker
    for (const kind of REAL) {
      const x = await user(`st_x_${kind}`, BANDS[kind][0]); const y = await user(`st_y_${kind}`, BANDS[kind][1]);
      await send(x, y, 'A request first, in words only please');
      expect(await send(y, x, null, { kind: 'sticker', sticker: 'love' }), kind).toMatchObject({ request: false });
    }
    // friends with consent, whatever the bands
    for (const kind of ['aa', 'am', 'ma', 'mm'] as PairKind[]) {
      const x = await user(`st_fx_${kind}`, BANDS[kind][0]); const y = await user(`st_fy_${kind}`, BANDS[kind][1]);
      await befriend(x, y);
      expect(await send(x, y, null, { kind: 'sticker', sticker: 'love' }), kind).toMatchObject({ request: false, message: expect.objectContaining({ kind: 'sticker', sticker: 'love' }) });
    }
  });

  it('search finds the same people for an adult and for a 15 to 17 account: the age band of the other one is not a filter', async () => {
    const adultNames = ['srch_a1', 'srch_a2']; const minorNames = ['srch_m1', 'srch_m2'];
    for (const h of adultNames) await user(h, '18p');
    for (const h of minorNames) await user(h, '15_17');
    await user('srch_young', '13_14');
    const handles = async (u: string): Promise<string[]> => ((await search(u, 'srch_')) as { members: Array<{ handle: string }> }).members.map((m) => m.handle).sort();
    const adult = await user('srch_x_adult', '18p'); const minor = await user('srch_x_minor', '15_17');
    const expected = [...adultNames, ...minorNames, 'srch_x_adult', 'srch_x_minor'].sort();
    expect(await handles(adult)).toEqual(expected.filter((h) => h !== 'srch_x_adult'));
    expect(await handles(minor)).toEqual(expected.filter((h) => h !== 'srch_x_minor'));
  });

  // ---- the filter, the alert, the console, the moderators ----------------------------------------------------------------------------------------------------------------

  it('the filter and the P0 alert run on a ghost as on a request, and the console is told the words were not delivered', async () => {
    const reports = async (mid: number): Promise<Array<{ snapshot: Record<string, unknown>; priority: number; source: string; target_author: string; legal_hold: boolean }>> =>
      await q(`select snapshot, priority, source, target_author, legal_hold from public.cm_reports where target_type = 'dm_message' and target_id = $1 order by id`, [String(mid)]);
    const out: Record<string, { held: unknown; flagged: unknown; heldRows: unknown; flaggedRows: unknown }> = {};
    for (const kind of ['aa', 'am'] as PairKind[]) {
      const s = await user(`fl_s_${kind}`, '18p'); const r = await user(`fl_r_${kind}`, BANDS[kind][1]); const r2 = await user(`fl_r2_${kind}`, BANDS[kind][1]);
      const held = await send(s, r, 'Please send me your phone number now', { hold: 'grooming' }) as { held: boolean; message: { id: number; status: string }; effects: Record<string, unknown> };
      await rewind(s, 60);
      const flagged = await send(s, r2, 'Come to my place after the concert', { flag: 'contact' }) as { held: boolean; message: { id: number; status: string }; effects: { dm?: Array<{ user_id: string }> } & Record<string, unknown> };
      expect(held).toMatchObject({ held: true, message: { status: 'held' } });
      expect(flagged).toMatchObject({ held: false, message: { status: 'visible' } });
      expect(JSON.stringify(held.effects)).toContain('p0');
      const norm = new Norm({ [s]: 'S', [r]: 'R', [r2]: 'R' });
      out[kind] = {
        held: norm.walk(held), flagged: norm.walk(flagged),
        heldRows: norm.walk(await reports(held.message.id)), flaggedRows: norm.walk(await reports(flagged.message.id)),
      };
      const delivered = kind === 'aa';
      expect((await reports(held.message.id))[0]!.snapshot.delivered, kind).toBe(delivered);
      expect((await reports(flagged.message.id))[0]!.snapshot.delivered, kind).toBe(delivered);
      expect((await reports(held.message.id))[0]).toMatchObject({ priority: 0, source: 'filter', target_author: s, legal_hold: true });
      expect(await q('select legal_hold from public.cm_dm_messages where id = $1', [held.message.id])).toEqual([{ legal_hold: true }]);
      // the other one sees neither
      expect(await unread(r)).toEqual({ messages: 0, requests: 0, friend_requests: 0 });
      expect(await inbox(r, 'requests')).toMatchObject({ threads: [] });
      // the console reads it in the item of the queue
      const items = (await safe(`select public.cm_queue($1::uuid, null, null, 'all', null, 100) as r`, [owner]) as { items: Array<{ key: string; target: { type: string; id: string } }> }).items;
      const item = items.find((i) => i.target.id === String(held.message.id) && i.target.type === 'dm_message');
      expect(item, kind).toBeDefined();
      const full = await safe(`select public.cm_queue_item($1::uuid, $2::text) as r`, [owner, item!.key]) as { snapshot: Record<string, unknown> };
      expect(full.snapshot, kind).toMatchObject({ kind: 'dm_message', delivered, request: true });
    }
    // the same alert, the same rows, the same answer: only delivered differs, and the effect addressed to the other one (the flagged request is delivered to a real recipient)
    const strip = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (k, v) => (k === 'delivered' ? undefined : v)));
    expect(strip(out.am!.held)).toEqual(strip(out.aa!.held));
    expect(strip(out.am!.heldRows)).toEqual(strip(out.aa!.heldRows));
    expect(strip(withoutDm(out.am!.flagged))).toEqual(strip(withoutDm(out.aa!.flagged)));
    expect(strip(out.am!.flaggedRows)).toEqual(strip(out.aa!.flaggedRows));
    expect((out.aa!.flagged as { effects: { dm: unknown[] } }).effects.dm).toHaveLength(1);
    expect((out.am!.flagged as { effects: Record<string, unknown> }).effects.dm).toBeUndefined();
  });

  it('a moderator acts on a ghost message and nobody but its author is told; approving a held one delivers nothing', async () => {
    for (const kind of ['aa', 'am'] as PairKind[]) {
      const s = await user(`mo_s_${kind}`, '18p'); const r = await user(`mo_r_${kind}`, BANDS[kind][1]); const r2 = await user(`mo_r2_${kind}`, BANDS[kind][1]);
      const flagged = await send(s, r, 'This looks like a bad request to me', { flag: 'abuse' }) as { message: { id: number } };
      const hide = await safe(`select public.cm_dm_mod_act($1::uuid, $2::bigint, 'hide', 'R1', 'Insulting words') as r`, [owner, flagged.message.id]) as { effects: { dm?: Array<{ user_id: string; event: string }> } };
      const users = (hide.effects.dm ?? []).map((e) => e.user_id).sort();
      expect(users, kind).toEqual(kind === 'aa' ? [r, s].sort() : [s]);
      expect(await history(s, thId(flagged ?? { thread_id: 0 }) || 0)).toBeDefined();
      await rewind(s, 60);
      const held = await send(s, r2, 'Something that the filter held back', { hold: 'spam' }) as { message: { id: number }; thread_id: number };
      const ok = await safe(`select public.cm_dm_mod_act($1::uuid, $2::bigint, 'approve') as r`, [owner, held.message.id]) as { effects: { dm?: Array<{ user_id: string }> } };
      expect((ok.effects.dm ?? []).map((e) => e.user_id), kind).toEqual(kind === 'aa' ? [r2] : []);
      expect(await q('select status from public.cm_dm_messages where id = $1', [held.message.id])).toEqual([{ status: 'visible' }]);
      // the ghost stays a ghost after the approval: nothing arrives for the other one
      if (kind === 'am') {
        expect(await unread(r2)).toEqual({ messages: 0, requests: 0, friend_requests: 0 });
        expect(await q('select count(*)::int as n from public.cm_dm_members where user_id = $1', [r2])).toEqual([{ n: 0 }]);
      } else {
        expect(await unread(r2)).toMatchObject({ requests: 1 });
      }
    }
  });

  // ---- 90 days, deletion of an account ----------------------------------------------------------------------------------------------------------------------------------

  it('the purge reaches a ghost as it reaches a request: 30 days unanswered, 90 days of messages, longer under a legal hold', async () => {
    const mk = async (kind: PairKind, tag: string) => {
      const s = await user(`pg_s_${tag}_${kind}`, '18p'); const r = await user(`pg_r_${tag}_${kind}`, BANDS[kind][1]);
      const sent = await send(s, r, `A request to be purged later ${tag}`) as { thread_id: number; message: { id: number } };
      return { s, r, ...sent };
    };
    const old = { aa: await mk('aa', 'old'), am: await mk('am', 'old') };
    const kept = { aa: await mk('aa', 'hold'), am: await mk('am', 'hold') };
    const fresh = { aa: await mk('aa', 'new'), am: await mk('am', 'new') };
    for (const x of [...Object.values(old), ...Object.values(kept)]) {
      await q(`update public.cm_dm_messages set created_at = now() - interval '45 days' where thread_id = $1`, [x.thread_id]);
      await q(`update public.cm_dm_threads set created_at = now() - interval '45 days' where id = $1`, [x.thread_id]);
    }
    for (const x of Object.values(kept)) await q('update public.cm_dm_messages set legal_hold = true where thread_id = $1', [x.thread_id]);
    await safe('select public.cm_dm_purge() as r', []);
    const alive = async (th: number): Promise<number> => (await q<{ n: number }>('select count(*)::int as n from public.cm_dm_threads where id = $1', [th]))[0]!.n;
    for (const k of ['aa', 'am'] as const) {
      expect(await alive(old[k].thread_id), `old ${k}`).toBe(0);
      expect(await alive(kept[k].thread_id), `held ${k}`).toBe(1);
      expect(await alive(fresh[k].thread_id), `fresh ${k}`).toBe(1);
    }
    // the 90 day rule on the messages of a thread that stays alive
    for (const k of ['aa', 'am'] as const) await q(`update public.cm_dm_messages set created_at = now() - interval '100 days', legal_hold = false where thread_id = $1`, [fresh[k].thread_id]);
    await safe('select public.cm_dm_purge() as r', []);
    for (const k of ['aa', 'am'] as const) expect((await q<{ n: number }>('select count(*)::int as n from public.cm_dm_messages where thread_id = $1', [fresh[k].thread_id]))[0]!.n, `90 days ${k}`).toBe(0);
  });

  it('deleting an account takes its ghosts with it; deleting the target leaves the sender the same list as for a request to a deleted account', async () => {
    const mk = async (kind: PairKind, tag: string) => {
      const s = await user(`dl_s_${tag}_${kind}`, '18p'); const r = await user(`dl_r_${tag}_${kind}`, BANDS[kind][1]);
      const sent = await send(s, r, `Words of a person who will be gone ${tag}`) as { thread_id: number };
      return { s, r, th: sent.thread_id };
    };
    // the sender goes
    for (const kind of ['aa', 'am'] as PairKind[]) {
      const x = await mk(kind, 'snd');
      await q('delete from public.profiles where id = $1', [x.s]);
      expect(await q('select count(*)::int as n from public.cm_dm_threads where id = $1', [x.th]), kind).toEqual([{ n: kind === 'am' ? 0 : 1 }]);
      expect(await q('select count(*)::int as n from public.cm_dm_messages where thread_id = $1 and body is not null', [x.th]), kind).toEqual([{ n: 0 }]);
    }
    // the target goes: what the sender reads is the same for a ghost and for a request
    const seen: Record<string, unknown> = {};
    for (const kind of ['aa', 'am'] as PairKind[]) {
      const x = await mk(kind, 'rcv');
      await q('delete from public.profiles where id = $1', [x.r]);
      const nm = new Norm({ [x.s]: 'S' });
      seen[kind] = nm.walk({ inbox: await inbox(x.s), history: await history(x.s, x.th), state: await state(x.s, x.r) });
      expect(await q('select ghost_to from public.cm_dm_threads where id = $1', [x.th]), kind).toEqual([{ ghost_to: null }]);
    }
    expect(seen.am).toEqual(seen.aa);
  });

  // ---- two accounts that stopped being friends --------------------------------------------------------------------------------------------------------------------------

  it('two accounts of two bands that stopped being friends: the old conversation is frozen without a word, new words are a ghost', async () => {
    const a = await user('zz_a', '18p'); const m = await user('zz_m', '15_17');
    await befriend(a, m);
    const first = await send(a, m, 'We are friends and we talk') as { thread_id: number; message: { id: number } };
    await send(m, a, 'Yes we do, it is nice here');
    await safe(`select public.cm_friend_remove($1::uuid, $2::uuid) as r`, [m, a]);
    expect(await gate(a, m)).toBe('request');
    // typing and a reaction are dropped without a different answer; nothing goes to the other one
    expect(await typing(a, first.thread_id)).toEqual({ effects: {} });
    const rx = await react(a, first.message.id) as { message: { reactions: unknown[] }; effects: unknown };
    expect(rx.effects).toEqual({}); expect(rx.message.reactions).toEqual([]);
    expect(await q('select count(*)::int as n from public.cm_dm_reactions where message_id = $1', [first.message.id])).toEqual([{ n: 0 }]);
    await rewind(a, 60); await rewind(m, 60);
    // new words do not go into the open conversation: they are a ghost of the sender
    const again = await send(a, m, 'Are you there? I still want to talk') as { thread_id: number; request: boolean; effects: unknown; new_thread: boolean };
    expect(again).toMatchObject({ request: true, effects: {}, new_thread: true });
    expect(again.thread_id).not.toBe(first.thread_id);
    expect((await q<{ last_seq: number }>('select last_seq::int from public.cm_dm_threads where id = $1', [first.thread_id]))[0]!.last_seq).toBe(2);
    expect((await unread(m) as { messages: number }).messages).toBe(0);
    // two people of the same band who stopped being friends keep their conversation (as with CM-DM01)
    const x = await user('zz_x', '18p'); const y = await user('zz_y', '18p');
    await befriend(x, y);
    const conv = await send(x, y, 'Same band, friends first') as { thread_id: number };
    await send(y, x, 'I answer, we talk');
    await safe(`select public.cm_friend_remove($1::uuid, $2::uuid) as r`, [x, y]);
    expect(await send(x, y, 'Still in the same conversation')).toMatchObject({ thread_id: conv.thread_id, request: false });
  });

  it('a request that was sent between two accounts of one band cannot be accepted once their bands differ: the neutral code, nothing opens', async () => {
    const a = await user('dr_a', '15_17'); const b = await user('dr_b', '15_17');
    const sent = await send(a, b, 'A request while we were the same age band') as { thread_id: number };
    await q(`update public.cm_profiles set age_band = '18p' where user_id = $1`, [b]);
    expect(await answer(b, sent.thread_id, 'accept')).toEqual({ error: 'cm:cannot_message', detail: {} });
    expect(await q('select status from public.cm_dm_threads where id = $1', [sent.thread_id])).toEqual([{ status: 'request' }]);
    // the one who turned 18 writes back: a ghost, the request is not opened
    expect(await send(b, a, 'Hello, I am writing back')).toMatchObject({ request: true, effects: {}, new_thread: true });
    expect(await q('select status from public.cm_dm_threads where id = $1', [sent.thread_id])).toEqual([{ status: 'request' }]);
  });

  // ---- rights ----------------------------------------------------------------------------------------------------------------------------------------------------------

  it('rights: the new functions are internal, the others keep the grants of CM-DM01', async () => {
    const g = await q<{ proname: string; a: boolean; n: boolean; s: boolean }>(`select p.proname, has_function_privilege('authenticated', p.oid, 'execute') as a, has_function_privilege('anon', p.oid, 'execute') as n, has_function_privilege('service_role', p.oid, 'execute') as s from pg_proc p where ${DM_FNS} order by 1`);
    expect(g).toHaveLength(36);
    for (const x of g) {
      const reader = ['cm_dm_inbox', 'cm_dm_history', 'cm_dm_unread', 'cm_dm_state', 'cm_friend_list'].includes(x.proname);
      const internal = ['cm_dm_card_ok', 'cm_dm_band', 'cm_friend_is', 'cm_friend_agreed', 'cm_dm_gate', 'cm_dm_pre', 'cm_dm_thread_of', 'cm_dm_msg_out', 'cm_dm_profiles_before_delete', 'cm_dm_restored',
        'cm_dm_friend_ok', 'cm_dm_cross', 'cm_dm_other', 'cm_dm_members_ghost_guard', 'cm_dm_ghost_adopt'].includes(x.proname);
      expect([x.a, x.n, x.s], x.proname).toEqual([reader, false, !internal]);
    }
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      try {
        for (const call of [`select public.cm_dm_ghost_adopt('${owner}', '${owner}')`, `select public.cm_dm_cross('${owner}', '${owner}')`, `select public.cm_dm_friend_ok('${owner}', '${owner}')`, `select public.cm_dm_gate('${owner}', '${owner}')`,
                            `select public.cm_dm_send('${owner}', '${owner}', 'text', '${nonce()}', 'x', null, null, null, null, null, 'kpop')`]) {
          await expect(db.query(call), `${role} ${call}`).rejects.toThrow(/permission denied/);
        }
        await expect(db.query('select * from public.cm_dm_threads limit 1'), role).rejects.toThrow(/permission denied/);
      } finally { await db.exec('reset role'); }
    }
    await db.exec('set role service_role');
    try { expect((await db.query(`select public.cm_dm_send('${owner}', '${owner}', 'text', '${nonce()}', 'x') as r`)).rows.length).toBe(0 + 1); } catch (e) { expect((e as Error).message).toMatch(/cm:/); } finally { await db.exec('reset role'); }
  });

  // ---- the files themselves: Verify lines, time guard, re-apply, rollback ------------------------------------------------------------------------------------------------

  it('the Verify lines of CM-DM02 give what they expect', async () => {
    const lines = verifyLines(DM02);
    expect(lines.length).toBeGreaterThanOrEqual(8);
    for (const l of lines) expect(await evalVerify(db, l), l.sql).toBe(l.expect);
  });

  it('both files refuse to run from 23:50 to 00:30 UTC', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      for (const at of ['2026-12-24T23:55:00Z', '2026-12-25T00:10:00Z', '2026-12-24T23:50:00Z', '2026-12-25T00:29:00Z']) {
        vi.setSystemTime(new Date(at));
        expect(await failure(db, DM02), at).toMatch(/CM-DM02: refused between 23:50 and 00:30 UTC/);
        expect(await failure(db, ROLLBACK), at).toMatch(/CM-DM02 rollback: refused between 23:50 and 00:30 UTC/);
      }
      vi.setSystemTime(new Date('2026-12-25T00:31:00Z'));
      expect(await failure(db, DM02)).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('applying CM-DM02 again changes nothing: same catalogue, same function texts, same rows', async () => {
    const before = { c: await catalogue(), s: await prosrcMd5(), t: await q('select count(*)::int as n from public.cm_dm_threads') , m: await q('select count(*)::int as n from public.cm_dm_messages') };
    expect(await failure(db, DM02)).toBeNull();
    expect({ c: await catalogue(), s: await prosrcMd5(), t: await q('select count(*)::int as n from public.cm_dm_threads'), m: await q('select count(*)::int as n from public.cm_dm_messages') }).toEqual(before);
  });

  it('the rollback gives CM-DM01 back exactly, refuses while a ghost is there, and a second run and a new apply change nothing more', async () => {
    const afterDm02 = { c: await catalogue(), s: await prosrcMd5() };
    expect((await q<{ n: number }>('select count(*)::int as n from public.cm_dm_threads where ghost'))[0]!.n).toBeGreaterThan(0);
    expect(await failure(db, ROLLBACK)).toMatch(/ghost conversation\(s\) exist; set v_drop_ghosts/);
    expect(await catalogue()).toBe(afterDm02.c);
    expect(ROLLBACK).toMatch(/v_drop_ghosts constant boolean := false;/);
    const withFlag = ROLLBACK.replace('v_drop_ghosts constant boolean := false;', 'v_drop_ghosts constant boolean := true;');
    expect(withFlag).not.toBe(ROLLBACK);
    expect(await failure(db, withFlag)).toBeNull();
    expect(await catalogue()).toBe(dm01Catalogue);
    expect(await prosrcMd5()).toEqual(dm01Src);
    expect(await q(`select count(*)::int as n from information_schema.columns where table_name = 'cm_dm_threads' and column_name in ('ghost', 'ghost_to')`)).toEqual([{ n: 0 }]);
    // behaviour of CM-DM01 is back, to the word
    const a = await user('rb_a', '18p'); const m = await user('rb_m', '15_17'); const b = await user('rb_b', '18p');
    expect(await gate(a, m)).toBe('cannot_message'); expect(await gate(a, b)).toBe('request');
    expect(await send(a, m, 'Hello there, are you around today')).toMatchObject({ error: 'cm:cannot_message' });
    // a second run, with or without the flag, changes nothing
    expect(await failure(db, ROLLBACK)).toBeNull(); expect(await failure(db, withFlag)).toBeNull();
    expect(await catalogue()).toBe(dm01Catalogue); expect(await prosrcMd5()).toEqual(dm01Src);
    for (const l of verifyLines(ROLLBACK)) expect(await evalVerify(db, l), l.sql).toBe(l.expect);
    // and CM-DM02 again lands on the same state as the first time
    expect(await failure(db, DM02)).toBeNull();
    expect(await catalogue()).toBe(afterDm02.c); expect(await prosrcMd5()).toEqual(afterDm02.s);
    expect(await gate(a, m)).toBe('request');
  });

  it('the files carry no dash, no personal path and no secret', () => {
    for (const [name, text] of [['CM-DM02', DM02], ['rollback', ROLLBACK]] as const) {
      expect(text, name).not.toMatch(/[\u2013\u2014]/);
      expect(text, name).not.toMatch(/\/Users\/|@[a-z0-9-]+\.(com|org|net)\b/i);
      expect(text.length, name).toBeGreaterThan(1000);
    }
  });
});
