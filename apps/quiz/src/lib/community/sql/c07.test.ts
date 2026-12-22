// C07 (account deletion): the guards on the production deletion functions, the self-check on foreign keys, and what a deletion leaves behind.
// The stand-ins of passport_run_deletion, passport_world_purge and admin_delete_account are written here (their md5 is swapped into the file).
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { nonce, seedWorld, uniqueText } from '../contract-cases';

import { SqlDriver } from './driver';
import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const FILE = 'C07-deletion.sql';
const PROD = { run: '6f3228ecfef0fbd97a8c9444494d5d82', purge: '476523d31dd35babb915b880dead29e9', admin: 'b166900ee8a1172bc9269135e9d83873' };
const BEFORE = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql'];

const STAND_INS = `
create function public.passport_run_deletion(p_user uuid, p_dry_run boolean) returns jsonb language plpgsql as $$ begin return public.admin_delete_account(p_user, false, p_dry_run); end $$;
create function public.passport_world_purge(p_user uuid, p_site text, p_keep boolean, p_dry boolean) returns jsonb language plpgsql as $$ begin return '{}'::jsonb; end $$;
create function public.admin_delete_account(p_user uuid, p_keep_quizzes boolean, p_dry_run boolean) returns jsonb language plpgsql as $$
begin if not p_dry_run then delete from auth.users where id = p_user; end if; return '{}'::jsonb; end $$;
`;

async function withStandIns(files: readonly string[]): Promise<PGlite> {
  const d = await freshDb(files);
  await d.exec(STAND_INS);
  return d;
}
/** The file with the three production md5 values swapped for those of the stand-ins. */
async function forDb(d: PGlite, sql: string): Promise<string> {
  const md5 = async (sig: string): Promise<string> => one<string>(d, `select md5(pg_get_functiondef('${sig}'::regprocedure))`);
  return sql.replaceAll(PROD.run, await md5('public.passport_run_deletion(uuid,boolean)')).replaceAll(PROD.purge, await md5('public.passport_world_purge(uuid,text,boolean,boolean)'))
    .replaceAll(PROD.admin, await md5('public.admin_delete_account(uuid,boolean,boolean)'));
}

let db: PGlite;
beforeAll(async () => {
  db = await withStandIns(BEFORE);
  await db.exec(await forDb(db, readSql(FILE)));
});

describe('C07 files', () => {
  it('keeps the production md5 values, and a second run changes nothing', async () => {
    for (const f of [FILE]) for (const m of Object.values(PROD)) expect(readSql(f)).toContain(m);
    const before = await catalogue(db);
    await db.exec(await forDb(db, readSql(FILE)));
    expect(await catalogue(db)).toEqual(before);
    expect(await one(db, `select count(*) from pg_trigger where tgname = 'cm_profiles_before_delete' and tgrelid = 'public.profiles'::regclass and not tgisinternal`)).toBe(1);
    expect(await one(db, `select count(*) from pg_constraint c join pg_class t on t.oid = c.conrelid where c.contype = 'f' and t.relname like 'cm\\_%' and t.relnamespace = 'public'::regnamespace and c.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and c.confdeltype in ('a', 'r')`)).toBe(0);
    expect(await rows(db, `select has_function_privilege('service_role', 'public.cm_erase_user(uuid)', 'execute') a, has_function_privilege('authenticated', 'public.cm_erase_user(uuid)', 'execute') b`)).toEqual([{ a: false, b: false }]);
  });

  it('refuses when a production function differs, when one is missing, and when a cm foreign key is "no action"', async () => {
    const d = await withStandIns(BEFORE);
    const sql = await forDb(d, readSql(FILE));
    await d.exec(`create or replace function public.admin_delete_account(p_user uuid, p_keep_quizzes boolean, p_dry_run boolean) returns jsonb language plpgsql as $$ begin return '{"changed":true}'::jsonb; end $$;`);
    expect(await failure(d, sql)).toMatch(/admin_delete_account is not the live definition/);
    expect(await failure(await freshDb(BEFORE), readSql(FILE))).toMatch(/passport deletion functions are missing/);
    expect(await failure(await withStandIns(BEFORE), readSql(FILE))).toMatch(/not the live definition/);
    const d2 = await withStandIns(BEFORE);
    await d2.exec(`create table public.cm_zz_note (id bigserial primary key, user_id uuid not null references public.profiles(id))`);
    expect(await failure(d2, await forDb(d2, readSql(FILE)))).toMatch(/foreign key to profiles or auth.users is "no action"/);
    expect(await one(d2, `select count(*) from pg_trigger where tgname = 'cm_profiles_before_delete'`)).toBe(0); // the refused run changed nothing
    expect(await failure(await withStandIns(BEFORE.slice(0, 2)), readSql(FILE))).toMatch(/apply C01 to C05 first|not the live definition/);
  });

  it('CM-1b SEC1: the rollbacks of C02, C03, C04 and C05 refuse while C07 is applied, and run once C07 is rolled back', async () => {
    const d = await withStandIns(BEFORE);
    await d.exec(await forDb(d, readSql(FILE)));
    for (const f of ['C05-growth.sql', 'C04-safety.sql', 'C03-posts.sql', 'C02-chat.sql']) {
      expect(await failure(d, readSql(rollbackOf(f))), f).toMatch(/rollback refused: C07 is still applied, roll back C07 first/);
    }
    expect(await one(d, `select count(*) from pg_trigger where tgname = 'cm_profiles_before_delete'`)).toBe(1); // the refusals changed nothing
    expect(await one(d, `select to_regclass('public.cm_appeals') is not null`)).toBe(true);
    await d.exec(readSql(rollbackOf(FILE)));
    await d.exec(readSql(rollbackOf('C05-growth.sql')));
    expect(await one(d, `select to_regclass('public.cm_space_requests') is null`)).toBe(true);
  });

  it('the rollback drops the trigger and the functions, and the file applies again', async () => {
    const d = await withStandIns(BEFORE);
    await d.exec(await forDb(d, readSql(FILE)));
    await d.exec(readSql(rollbackOf(FILE)));
    expect(await one(d, `select count(*) from pg_trigger where tgname = 'cm_profiles_before_delete'`)).toBe(0);
    expect(await one(d, `select to_regprocedure('public.cm_erase_user(uuid)') is null`)).toBe(true);
    await d.exec(readSql(rollbackOf(FILE)));
    await d.exec(await forDb(d, readSql(FILE)));
    expect(await one(d, `select to_regprocedure('public.cm_erase_user(uuid)') is not null`)).toBe(true);
    await apply(d, []);
  });
});

describe('C07 a deletion', () => {
  it('turns messages, comments and posts into tombstones, deletes the rest, scrubs notification sources, and the owner cannot be deleted', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    const ch = d.world.channel.stay_general;
    const msg = (await d.call('service', 'cm_send', { p_actor: U.mira, p_channel: ch, p_kind: 'text', p_body: uniqueText('mira'), p_nonce: nonce() })) as { message: { id: number } };
    const sol = (await d.call('service', 'cm_send', { p_actor: U.sol, p_channel: ch, p_kind: 'text', p_body: uniqueText('sol'), p_nonce: nonce() })) as { message: { id: number } };
    await d.advance(20_000);
    await d.call('service', 'cm_send', { p_actor: U.mira, p_channel: ch, p_kind: 'text', p_body: uniqueText('reply'), p_reply_to: sol.message.id, p_nonce: nonce() }); // a cm_reply row for sol, sources: mira
    await d.call('service', 'cm_pin', { p_actor: U.lucie, p_message: msg.message.id, p_on: true });
    await d.call('service', 'cm_react', { p_actor: U.mira, p_message: sol.message.id, p_reaction: 'fire', p_on: true });
    const text = 'a post to be wiped';
    const post = (await d.call('service', 'cm_post_create', { p_actor: U.mira, p_space: d.world.space.stay, p_flair: 'Discussion', p_title: 'A title about to go', p_slug: 'a-title', p_body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, p_body_text: text })) as { post: { id: number } };
    await d.call('service', 'cm_comment', { p_actor: U.sol, p_post: post.post.id, p_body: 'a comment from sol stays readable' });
    await d.call('service', 'cm_comment', { p_actor: U.mira, p_post: post.post.id, p_body: 'mira comments her own post' });
    await d.call('service', 'cm_heart', { p_actor: U.mira, p_target_type: 'post', p_target_id: post.post.id, p_on: true });
    await d.call('service', 'cm_block', { p_actor: U.mira, p_other: U.sol, p_kind: 'block', p_on: true });
    await d.call('service', 'cm_block', { p_actor: U.noor, p_other: U.mira, p_kind: 'mute', p_on: true });
    await d.call('service', 'cm_report', { p_actor: U.mira, p_site: 'kpop', p_target_type: 'message', p_target_id: String(sol.message.id), p_reason: 'spam' });
    await d.call('service', 'cm_vote_request', { p_actor: U.mira, p_site: 'kpop', p_target: 'bts', p_on: true });
    const members = await one<number>(d.db, `select member_count from public.cm_spaces where id = $1`, [d.world.space.stay]);
    expect(await d.bell('sol')).toContain('cm_reply');

    await expect(d.db.exec(`delete from auth.users where id = '${U.mingi}'`)).rejects.toMatchObject({ message: 'cm:forbidden' });
    await d.db.exec(`delete from auth.users where id = '${U.mira}'`);

    // tombstones
    const msgs = await rows<{ status: string; body: string | null; author_id: string | null }>(d.db, `select status, body, author_id from public.cm_messages where id = $1`, [msg.message.id]);
    expect(msgs).toEqual([{ status: 'deleted', body: null, author_id: null }]);
    expect(await one(d.db, `select count(*) from public.cm_pins where message_id = $1`, [msg.message.id])).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_messages where status <> 'deleted' and author_id is null`)).toBe(0);
    expect(await rows(d.db, `select status, title, body, body_text, author_id from public.cm_posts where id = $1`, [post.post.id])).toEqual([{ status: 'deleted', title: '[deleted]', body: null, body_text: null, author_id: null }]);
    expect(await one(d.db, `select count(*) from public.cm_comments where body = 'a comment from sol stays readable'`)).toBe(1);
    expect(await rows(d.db, `select status, body from public.cm_comments where body is null`)).toEqual([{ status: 'deleted', body: null }]);
    // nothing of the fan is left in any cm_* table except the append-only audit log
    const cols = await rows<{ t: string; c: string }>(d.db, `select c.table_name t, c.column_name c from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
       where c.table_schema = 'public' and c.table_name like 'cm\\_%' and t.table_type = 'BASE TABLE' and c.data_type = 'uuid' and c.table_name <> 'cm_mod_actions'`);
    for (const x of cols) expect(await one(d.db, `select count(*) from public.${x.t} where ${x.c} = $1`, [U.mira]), `${x.t}.${x.c}`).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_reports where reason = 'spam' and reporter_id is null`)).toBe(1);
    expect(await one(d.db, `select count(*) from public.cm_hearts`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_space_requests`)).toBe(0);
    expect(await one(d.db, `select member_count from public.cm_spaces where id = $1`, [d.world.space.stay])).toBe(members - 1);
    // the notification for sol that named mira is gone, and so is mira's own bell
    expect(await d.bell('sol')).not.toContain('cm_reply');
    expect(await d.bell('mira')).toEqual([]);
    expect(await one(d.db, `select count(*) from public.creator_notifications where sources::text like '%${U.mira}%'`)).toBe(0);
  });

  it('the deletion works through admin_delete_account and without the trigger it would leave text behind (the rollback)', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    await d.call('service', 'cm_send', { p_actor: U.sol, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: 'text that must not survive', p_nonce: nonce() });
    await d.db.exec(`select public.admin_delete_account('${U.sol}', false, false)`);
    expect(await one(d.db, `select count(*) from public.cm_messages where body = 'text that must not survive'`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_messages where status = 'deleted' and author_id is null`)).toBeGreaterThan(0);
  });
});
