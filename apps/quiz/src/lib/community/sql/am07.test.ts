// AM07 (CM-DOC, lane THRESH): the moderation and detection thresholds of production are moved a little from what the public history shows. PGlite, on top of C01 to C06, AM01, AM01v,
// CM-ST01, CM-ST02 and the private AM04 and AM06 files. The SQL files are private (docs/community/sql of the main checkout, never in git): the suite is skipped when they are absent.
// No number of the new thresholds lives in this file: the private file lists them on "-- Set: name old new" lines and every probe below is built from those lines. A probe sits between
// the old and the new value. Six rules got stricter toward catching more: the probe is false before AM07, true after, false after the rollback. Three rules (the reporter account age, the
// reporter tenure, the report window) got stricter toward a harder brigade hide: the probe is true before, false after. A baseline report with nothing near a threshold hides in both states.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { nonce, seedWorld, uniqueText } from '../contract-cases';

import { SqlDriver } from './driver';
import { freshDb, one } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const DIRS = [path.join(REPO, 'docs/community/sql'), path.resolve(REPO, '../../../docs/community/sql')];
const DIR = DIRS.find((d) => ['AM07-thresholds.sql', 'AM07-thresholds.rollback.sql', 'AM06-brigade.sql', 'AM04-raid.sql', 'CM-ST01.sql', 'CM-ST02.sql'].every((f) => existsSync(path.join(d, f))));
const priv = (f: string): string => readFileSync(path.join(DIR!, f), 'utf8');

const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql', 'AM01-automod.sql', 'AM01v-validate.sql'] as const;
const T_DAY = '2026-12-14T11:00:00Z';
const DAY = 86_400_000;
// the production objects CM-ST01 reads (the same stand-in as final-verify.test.ts)
const STAND_IN = `
create table public.cards_friend_codes (code text primary key, user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours', used_at timestamptz, used_by uuid);
create table public.cards_friends (user_id uuid not null references auth.users(id) on delete cascade, friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, friend_id), check (user_id <> friend_id));
alter table public.cards_friends enable row level security;
alter table public.quizzes add column quiz_type text;
alter table public.profiles add column avatar_url text;
create table public.battles (id uuid primary key default gen_random_uuid(), challenger_hash text);
create table public.battle_results (battle_id uuid, user_id uuid, player_hash text, created_at timestamptz not null default now());
create table public.bt_runs (player_id uuid, completed boolean not null default false, rounds int not null default 0, created_at timestamptz not null default now());
create table public.dle_plays (id uuid primary key default gen_random_uuid(), user_id uuid, game_id text, play_date date, status text);
create schema storage; create table storage.buckets (id text primary key, name text, public boolean not null default false);
`;
const SETTINGS = `insert into public.cm_automod_settings (key, value) values ('night', '{"day_start": "08:00", "day_end": "24:00", "tz": "Europe/Paris"}'::jsonb), ('report_tenure_days', '7'::jsonb), ('minor_risk_reports_per_day', '3'::jsonb)
  on conflict (key) do update set value = excluded.value`;
const SIGS = [
  'public.cm_report(uuid,text,text,text,text,bigint,text,jsonb,text)', 'public.cm_filter_hit(uuid,text,text,bigint,bigint)', 'public.cm_join_core(uuid,bigint,text)', 'public.cm_redeem_join(uuid,bigint)',
  'public.cm_brigade_check(bigint,uuid,text,text,uuid[])', 'public.cm_const(text)', 'public.cm_c04_reliability(uuid)',
];

/** The "-- Set: name old new" lines of the private file. */
function sets(text: string): Record<string, { old: number; now: number }> {
  const out: Record<string, { old: number; now: number }> = {};
  for (const m of text.matchAll(/^-- Set: (\w+) (\d+) (\d+)$/gm)) out[m[1]!] = { old: Number(m[2]), now: Number(m[3]) };
  return out;
}
const SET = DIR ? sets(priv('AM07-thresholds.sql')) : {};
const mid = (k: string): number => (SET[k]!.old + SET[k]!.now) / 2;
const low = (k: string): number => Math.min(SET[k]!.old, SET[k]!.now);

describe.skipIf(!DIR)('AM07 thresholds', () => {
  let db: PGlite;
  let d: SqlDriver;
  const U = (k: string): string => d.world.user[k]!;
  const md5s = async (): Promise<string[]> => Promise.all(SIGS.map((s) => one<string>(db, `select md5(prosrc) from pg_proc where oid = '${s}'::regprocedure`)));
  const setting = (k: string): Promise<string> => one<string>(db, `select value::text from public.cm_automod_settings where key = $1`, [k]);
  const failure = async (sql: string): Promise<string | null> => { try { await db.exec(sql); return null; } catch (e) { return (e as Error).message; } };
  const svc = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T> => {
    await db.exec('set role service_role');
    try { return (await db.query<{ r: T }>(sql, p)).rows[0]!.r; } finally { await db.exec('reset role'); }
  };
  const code = async (p: Promise<unknown>): Promise<string> => {
    try { await p; } catch (e) { return (e as { code?: string }).code ?? (/^cm:([a-z0-9_]+)/.exec((e as Error).message)?.[1] ?? (e as Error).message); }
    return 'no error';
  };

  // ---- the probes: each returns true when the threshold bites
  let contactHits = -1;
  async function contact(): Promise<boolean> {
    const u = U('emi');
    await db.query('delete from public.cm_filter_hits where user_id = $1', [u]);
    await db.query(`insert into public.cm_filter_hits (user_id, category, channel_kind, at) select $1, 'contact', 'chat', now() - make_interval(hours => $2::int) from generate_series(1, 2)`, [u, mid('contact_window_hours')]);
    const res = await svc<{ flagged: boolean; hits_24h: number }>(`select public.cm_filter_hit($1, 'contact', 'chat') as r`, [u]);
    contactHits = res.hits_24h;
    return res.flagged;
  }
  const send = async (k: string): Promise<number> => {
    await d.advance(20_000);
    return ((await d.call('service', 'cm_send', { p_actor: U(k), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() })) as { message: { id: number } }).message.id;
  };
  /** Three reporters on one message of `author`; the third report is the one that can reach the weight that hides. `tune` sets what the probe changes. */
  async function reported(author: string, tune: { account?: number; tenure?: number; ageFirst?: number }, R: string[] = ['noor', 'sol', 'mira']): Promise<boolean> {
    await d.advance(10 * 60_000); // apart by more than the five minutes of the raid rule on hidden messages
    const id = await send(author);
    const base = [[60, 30], [60, 20], [60, 40]] as const; // account days, member days: far from every threshold and apart by more than the brigade test
    for (const [i, k] of R.entries()) {
      const acc = i === 2 && tune.account !== undefined ? tune.account : base[i]![0];
      const ten = i === 2 && tune.tenure !== undefined ? tune.tenure : base[i]![1];
      await db.query(`update public.profiles set created_at = now() - make_interval(secs => $2::double precision) where id = $1`, [U(k), acc * 86400]);
      await db.query(`update public.cm_members set joined_at = now() - make_interval(secs => $3::double precision) where user_id = $1 and space_id = $2`, [U(k), d.world.space.stay, ten * 86400]);
    }
    for (const [i, k] of R.entries()) {
      await d.call('service', 'cm_report', { p_actor: U(k), p_site: 'kpop', p_target_type: 'message', p_target_id: String(id), p_reason: 'insult' });
      if (i === 0 && tune.ageFirst !== undefined) await db.query(`update public.cm_reports set created_at = now() - make_interval(secs => $2::double precision) where reporter_id = $1 and target_id = $3`, [U(k), tune.ageFirst * 3600, String(id)]);
    }
    return (await one<string>(db, 'select status from public.cm_messages where id = $1', [id])) === 'hidden';
  }
  async function pause(): Promise<boolean> {
    const u = U('rin');
    await db.query(`update public.cm_profiles set reports_paused_until = null where user_id = $1`, [u]);
    const n = low('report_pause_after');
    await db.query(`delete from public.cm_reports where reporter_id = $1`, [u]);
    await db.query(`insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, reporter_id, reason, priority, status, source, created_at)
      select 'kpop', $2, 'message', 'x' || g || '-' || extract(epoch from clock_timestamp())::text, $3, $1, 'insult', 1, 'dismissed', 'fan', now() - make_interval(mins => g) from generate_series(1, $4::int) g`, [u, d.world.space.stay, U('yuna'), n]);
    await db.query('select public.cm_c04_reliability($1)', [u]);
    return (await one<unknown>(db, `select reports_paused_until is not null from public.cm_profiles where user_id = $1`, [u])) === true;
  }
  async function joins(): Promise<boolean> {
    const space = d.world.space.stay;
    const ch = d.world.channel.stay_general;
    await db.query(`update public.cm_channels set slow_temp_s = null, slow_temp_until = null where space_id = $1`, [space]);
    await db.query(`update public.cm_members set joined_at = now() - interval '2 days', status = 'active' where space_id = $1`, [space]);
    await db.query(`update public.cm_members set status = 'left', left_at = now() where space_id = $1 and user_id = $2`, [space, U('kai')]);
    const others = Math.floor(mid('raid_joins')) - 1;
    await db.query(`update public.cm_members set joined_at = now() where id in (select id from public.cm_members where space_id = $1 and status = 'active' and user_id <> $2 order by id limit $3)`, [space, U('kai'), others]);
    await db.query("select public.cm_join_core($1, $2, 'join')", [U('kai'), space]);
    const slowed = (await one<unknown>(db, `select slow_temp_until is not null from public.cm_channels where id = $1`, [ch])) === true;
    await db.query(`update public.cm_members set joined_at = now() - interval '2 days' where space_id = $1`, [space]);
    await db.query(`update public.cm_members set status = 'active', left_at = null where space_id = $1 and user_id = $2`, [space, U('kai')]);
    await db.query(`update public.cm_channels set slow_temp_s = null, slow_temp_until = null where space_id = $1`, [space]);
    return slowed;
  }
  async function burst(): Promise<boolean> {
    const ch = d.world.channel.stay_general;
    await db.query(`update public.cm_channels set slow_temp_s = null, slow_temp_until = null where id = $1`, [ch]);
    await db.query(`delete from public.cm_raid_state where channel_id = $1`, [ch]);
    await db.query(`insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, status, created_at)
      select $1, $2, 'kpop', 900000 + g + (select coalesce(max(seq), 0) from public.cm_messages where channel_id = $1), $3, 'text', 'burst ' || g, 'visible', now() - interval '3 seconds' from generate_series(1, $4::int) g`,
    [ch, d.world.space.stay, U('sol'), low('raid_messages')]);
    await db.query("select public.cm_raid_eval($1, '{}'::jsonb)", [ch]);
    const slowed = (await one<unknown>(db, `select slow_temp_until is not null from public.cm_channels where id = $1`, [ch])) === true;
    await db.query(`delete from public.cm_messages where body like 'burst %'`);
    await db.query(`update public.cm_channels set slow_temp_s = null, slow_temp_until = null where id = $1`, [ch]);
    await db.query(`delete from public.cm_raid_state where channel_id = $1`, [ch]);
    return slowed;
  }
  async function youngChat(): Promise<boolean> {
    await db.query(`update public.profiles set created_at = now() - make_interval(secs => $2::double precision) where id = $1`, [U('pablo'), mid('chat_account_minutes') * 60]);
    const c = await code(d.call('service', 'cm_send', { p_actor: U('pablo'), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('young'), p_nonce: nonce() }));
    await db.query(`update public.profiles set created_at = now() - interval '400 days' where id = $1`, [U('pablo')]);
    return c === 'account_too_new';
  }
  async function youngPost(): Promise<boolean> {
    await db.query(`update public.profiles set created_at = now() - make_interval(secs => $2::double precision) where id = $1`, [U('mira'), mid('post_hold_hours') * 3600]);
    const t = uniqueText('post');
    const r = (await d.call('service', 'cm_post_create', { p_actor: U('mira'), p_space: d.world.space.stay, p_flair: 'Discussion', p_title: `A fine title ${Math.random().toString(36).slice(2, 8)}`, p_slug: `a-fine-${Math.random().toString(36).slice(2, 8)}`,
      p_body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] }, p_body_text: t })) as { held: boolean };
    await db.query(`update public.profiles set created_at = now() - interval '400 days' where id = $1`, [U('mira')]);
    return r.held;
  }
  /** Every probe, eight days after the last stage, so no report of an earlier stage is in the days of the brigade pair test. */
  async function stage(): Promise<Record<string, boolean>> {
    await d.advance(8 * DAY);
    const burstFirst = await burst(); // first: no message of this stage is in the last 30 seconds yet
    return {
      contact: await contact(),
      baseline: await reported('sol', {}, ['yuna', 'pablo', 'kai']), // other reporters: the brigade pair history of the three below stays as it was
      account: await reported('yuna', { account: mid('report_account_days') }),
      tenure: await reported('pablo', { tenure: mid('report_tenure_days') }),
      window: await reported('hanbyul', { ageFirst: mid('report_window_hours') }),
      pause: await pause(),
      joins: await joins(),
      burst: burstFirst,
      chat: await youngChat(),
      post: await youngPost(),
    };
  }
  /** Before AM07: the three reporter probes sit between the old and the new value, so the old value counts them (a hide), the new one does not. */
  const OLD_STATE: Record<string, boolean> = { baseline: true, contact: false, account: true, tenure: true, window: true, pause: false, joins: false, burst: false, chat: false, post: false };
  const NEW_STATE: Record<string, boolean> = { baseline: true, contact: true, account: false, tenure: false, window: false, pause: true, joins: true, burst: true, chat: true, post: true };

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR]);
    d = await SqlDriver.create(db);
    await seedWorld(d);
    await db.exec(STAND_IN);
    await db.exec(priv('CM-ST01.sql'));
    await db.exec(priv('CM-ST02.sql'));
    await db.exec(priv('AM04-raid.sql'));
    await db.exec(priv('AM06-brigade.sql'));
    await db.exec(SETTINGS);
    await db.exec(`update public.cm_spaces set opened_at = now() - interval '200 days' where id = ${d.world.space.stay}`);
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  let before: string[] = [];
  let after: string[] = [];

  it('the file: Set lines for nine rules, ONE DO block, no dash or ellipsis character, the bodies it expects are the bodies of production (RUN-ORDER and FINAL-VERIFY)', async () => {
    const sql = priv('AM07-thresholds.sql');
    const rb = priv('AM07-thresholds.rollback.sql');
    expect(Object.keys(SET).sort()).toEqual(['chat_account_minutes', 'contact_window_hours', 'post_hold_hours', 'raid_joins', 'raid_messages', 'report_account_days', 'report_pause_after', 'report_tenure_days', 'report_window_hours']);
    expect(sql.match(/^do \$am07\$$/gm)?.length).toBe(1);
    expect(sql.match(/^end \$am07\$;$/gm)?.length).toBe(1);
    expect(rb.match(/^do \$am07r\$$/gm)?.length).toBe(1);
    for (const t of [sql, rb]) expect(t).not.toMatch(/[\u2013\u2014\u2026]/);
    // the old bodies of the functions FINAL-VERIFY covers are the md5 the file expects: the file would refuse otherwise (proved by the apply below)
    const fv = priv('FINAL-VERIFY.sql');
    for (const sig of ['cm_report', 'cm_filter_hit', 'cm_join_core', 'cm_redeem_join', 'cm_brigade_check']) {
      const m = new RegExp(`\\('${sig}\\([^']*', '([0-9a-f]{32})'`).exec(fv);
      expect(m, sig).not.toBeNull();
      expect(sql, sig).toContain(m![1]!);
    }
    before = await md5s();
  });

  it('before AM07 the six tightened rules do not bite and the three reporter rules still count a probe between the old and the new value (control)', async () => { expect(await stage()).toEqual(OLD_STATE); });

  it('refuses between 23:50 and 00:30 UTC, file and rollback, and changes nothing', async () => {
    vi.setSystemTime(new Date('2026-12-14T23:55:00Z'));
    expect(await failure(priv('AM07-thresholds.sql'))).toContain('refused between 23:50 and 00:30 UTC');
    expect(await failure(priv('AM07-thresholds.rollback.sql'))).toContain('refused between 23:50 and 00:30 UTC');
    vi.setSystemTime(new Date('2026-12-14T11:30:00Z'));
    expect(await md5s()).toEqual(before);
  });

  it('applies: every Verify line holds, the seven bodies are pinned, and every probe now bites', async () => {
    expect(await failure(priv('AM07-thresholds.sql'))).toBeNull();
    for (const v of verifyLines(priv('AM07-thresholds.sql'))) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    after = await md5s();
    for (const [i, m] of after.entries()) expect(m, SIGS[i]).not.toBe(before[i]);
    expect(await stage()).toEqual(NEW_STATE);
    // the P1 flag of the contact rule and the numbers it shows are one count: the returned hits, the flag, the details of the staff row
    expect(contactHits).toBe(3);
    const row = await one<number>(db, `select (snapshot ->> 'hits')::int from public.cm_reports where source = 'filter' and filter_category = 'contact' and target_id = $1 order by id desc limit 1`, [U('emi')]);
    expect(row).toBe(contactHits);
  });

  it('the cm_const mirrors say the new numbers, and the grants did not move', async () => {
    expect(await one<number>(db, `select public.cm_const('accountAgeChat')`)).toBe(SET.chat_account_minutes!.now * 60);
    expect(await one<number>(db, `select public.cm_const('holdAccountHours')`)).toBe(SET.post_hold_hours!.now);
    expect(await one<number>(db, `select public.cm_const('raid_joins')`)).toBe(SET.raid_joins!.now);
    expect(await one<number>(db, `select public.cm_const('reportPauseAfter')`)).toBe(SET.report_pause_after!.now);
    const anyOpen = await one<boolean>(db, `select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cm_report', 'cm_filter_hit', 'cm_brigade_check', 'cm_c04_reliability', 'cm_redeem_join')`);
    expect(anyOpen).toBe(false);
  });

  it('a second run changes nothing', async () => {
    expect(await failure(priv('AM07-thresholds.sql'))).toBeNull();
    expect(await md5s()).toEqual(after);
  });

  it('the rollback puts every body and setting back (same md5 as before), and is idempotent', async () => {
    expect(await failure(priv('AM07-thresholds.rollback.sql'))).toBeNull();
    expect(await md5s()).toEqual(before);
    for (const v of verifyLines(priv('AM07-thresholds.rollback.sql'))) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    expect(await failure(priv('AM07-thresholds.rollback.sql'))).toBeNull();
    expect(await md5s()).toEqual(before);
    expect(await stage()).toEqual(OLD_STATE);
  });

  it('applies again after the rollback, with the same bodies', async () => {
    expect(await failure(priv('AM07-thresholds.sql'))).toBeNull();
    expect(await md5s()).toEqual(after);
    expect(await stage()).toEqual(NEW_STATE);
  });

  it('a setting the owner changed since is kept, by the file and by the rollback', async () => {
    expect(await failure(priv('AM07-thresholds.rollback.sql'))).toBeNull();
    await db.exec(`update public.cm_automod_settings set value = '11'::jsonb where key = 'report_tenure_days'`);
    expect(await failure(priv('AM07-thresholds.sql'))).toBeNull();
    expect(await setting('report_tenure_days')).toBe('11');
    expect(await failure(priv('AM07-thresholds.rollback.sql'))).toBeNull();
    expect(await setting('report_tenure_days')).toBe('11');
    await db.exec(`update public.cm_automod_settings set value = '${SET.report_tenure_days!.old}'::jsonb where key = 'report_tenure_days'`);
  });

  // Last on purpose: it breaks the functions one after the other.
  it('it stops, and changes nothing, when ANY one of the seven functions is not the body of production', async () => {
    expect(await md5s()).toEqual(before);
    for (const [i, sig] of SIGS.entries()) {
      const name = /public\.(\w+)\(/.exec(sig)![1]!;
      const original = await one<string>(db, `select pg_get_functiondef('${sig}'::regprocedure)`);
      await db.exec(original.replace(/(AS \$function\$|AS \$\$)/, (m) => `${m}\n  -- altered by hand`));
      const tampered = await md5s();
      expect(tampered[i], sig).not.toBe(before[i]);
      const err = await failure(priv('AM07-thresholds.sql'));
      expect(err, sig).toContain(name);
      expect(err, sig).toContain('is not the body');
      expect(await md5s(), sig).toEqual(tampered);
      for (const k of ['report_account_days', 'report_tenure_days']) expect(await setting(k), sig).toBe(String(SET[k]!.old));
      const rb = await failure(priv('AM07-thresholds.rollback.sql'));
      expect(rb, sig).toContain(name);
      await db.exec(original);
      expect(await md5s(), sig).toEqual(before);
    }
  });
});
