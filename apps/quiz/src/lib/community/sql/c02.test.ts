// COMMUNITY-1 S2, C02-chat.sql on PGlite (lane A): applies on C01, a second run changes nothing, the rollback, and the SQL cases of plan 11.15 and 17.14
// for chat: grants, Team refusal, seq, nonce, slow mode, sanctions, history redaction, held items, the join line, topics, GIF shape and checks.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CAST, gifRow, nonce, seedWorld, uniqueText } from '../contract-cases';
import { CmError } from '../types';

import { SqlDriver } from './driver';
import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf } from './harness';

import type { CmHistory, CmMessageView } from '../contract.types';
import type { PGlite } from '@electric-sql/pglite';

// Each case seeds a world with ~150 RPC calls on a WebAssembly Postgres: measured 1 to 8 s on a loaded machine.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const FILES = ['C01-core.sql', 'C02-chat.sql', 'C06-notifications.sql'];
let db: PGlite;
let d: SqlDriver;

// C04 (reports, blocks) is another file: these tests run on C01, C02 and C06 only, so the two things C02 reaches into C04 for are stubbed here
// (cm_filter_report and the cm_blocks table). The 63 shared cases run on the real files in contract-cases.sql.test.ts.
const STUB = `
  create table if not exists public.cm_blocks (id bigint generated always as identity primary key, user_id uuid, other_id uuid, kind text not null default 'block');
  do $s$ begin
    if to_regprocedure('public.cm_filter_report(text,bigint,text,text,uuid,text,jsonb,jsonb)') is null then
      create function public.cm_filter_report(p_site text, p_space bigint, p_target_type text, p_target_id text, p_author uuid, p_category text, p_snapshot jsonb, p_fx jsonb)
        returns jsonb language plpgsql as $b$ begin
          if p_category in ('sasaeng', 'self_harm') then return public.cm_fx_add(p_fx, 'alerts', jsonb_build_object('kind', 'p0', 'space_id', p_space, 'ref', p_target_type || ':' || p_target_id)); end if;
          return p_fx; end $b$;
    end if;
  end $s$;`;

beforeAll(async () => {
  db = await freshDb(FILES);
  await db.exec(STUB);
  d = await SqlDriver.create(db);
}, 120_000);
afterAll(async () => { await db.close(); });

/** A restriction as C04 would write it: the audit row, then the sanction. */
async function sanction(by: string, user: string, kind: 'mute' | 'ban', secs: number, rule: string): Promise<number> {
  const b = await one<number>(db, `select nextval('public.cm_bundle_seq')::int`);
  const a = await one<number>(db, `select public.cm_audit_write(p_actor => $1, p_role => 'moderator', p_site => 'kpop', p_space => $2, p_action => $3, p_target_type => 'member', p_target_id => $4::text, p_target_user => ($4::text)::uuid, p_rule => $5, p_reason => 'x', p_duration_s => $6, p_bundle => $7)::int`, [U(by), d.world.space.stay, kind, U(user), rule, secs, b]);
  await db.query(`insert into public.cm_sanctions (site_id, scope, space_id, user_id, kind, starts_at, ends_at, action_id) values ('kpop', 'space', $1, $2, $3, now(), now() + make_interval(secs => $4::int), $5)`, [d.world.space.stay, U(user), kind, secs, a]);
  return b;
}
async function hide(id: number, rule: string): Promise<number> {
  const b = await one<number>(db, `select nextval('public.cm_bundle_seq')::int`);
  await db.query(`update public.cm_messages set status = 'hidden', moderation = jsonb_build_object('bundle_id', $2::int, 'rule', $3::text, 'automated', false) where id = $1`, [id, b, rule]);
  return b;
}

async function world(): Promise<SqlDriver> {
  d = await SqlDriver.create(db);
  await seedWorld(d);
  return d;
}
const U = (k: string): string => d.world.user[k]!;
const send = (who: string, ch: keyof SqlDriver['world']['channel'], extra: Record<string, unknown> = {}): Promise<unknown> =>
  d.call('service', 'cm_send', { p_actor: U(who), p_channel: d.world.channel[ch], p_kind: 'text', p_body: uniqueText(who), p_nonce: nonce(), ...extra });
async function code(p: Promise<unknown>): Promise<{ code: string; fields: Record<string, unknown> }> {
  try { await p; } catch (e) { if (e instanceof CmError) return { code: e.code, fields: e.fields as Record<string, unknown> }; throw e; }
  return { code: 'none', fields: {} };
}
const views = (r: unknown): CmMessageView[] => (r as CmHistory).items.filter((i): i is CmMessageView => i.kind !== 'join_line');

describe('C02 file', () => {
  it('a second run changes nothing', async () => {
    const before = await catalogue(db);
    await apply(db, ['C02-chat.sql']);
    expect(await catalogue(db)).toBe(before);
  });

  it('the Verify lines hold', async () => {
    expect(await one(db, `select count(*)::int from pg_class where relname in ('cm_messages','cm_message_edits','cm_reactions','cm_pins','cm_reads','cm_events','cm_event_reminders','cm_gif_media') and relrowsecurity`)).toBe(8);
    expect(await one(db, `select count(*)::int from pg_policies where schemaname = 'realtime' and policyname = 'cm_receive'`)).toBe(1);
    expect(await one(db, `select count(*)::int from pg_policies where schemaname = 'realtime' and policyname = 'live_rooms_receive'`)).toBe(1);
    expect(await one(db, `select data_type from information_schema.columns where table_name = 'cm_messages' and column_name = 'gif'`)).toBe('jsonb');
    expect(await one(db, `select count(*)::int from pg_constraint where conname in ('cm_messages_gif_shape','cm_messages_gif_kind','cm_messages_has_content')`)).toBe(3);
    expect(await one(db, `select count(*)::int from pg_policies where tablename = 'cm_gif_media'`)).toBe(0);
    expect(await one(db, `select has_function_privilege('anon', 'public.cm_topic_ok(text)', 'execute')`)).toBe(false);
    expect(await one(db, `select has_function_privilege('authenticated', 'public.cm_topic_ok(text)', 'execute')`)).toBe(true);
    expect(await one(db, `select has_function_privilege('authenticated', 'public.cm_send(uuid,bigint,text,uuid,text,jsonb,jsonb,bigint,text,text,jsonb)', 'execute')`)).toBe(false);
    // The train round (R-C-22, R-C-23): the cancel columns and one cm_event_upsert with 13 arguments.
    expect(await one(db, `select count(*)::int from information_schema.columns where table_name = 'cm_events' and column_name in ('cancelled_by', 'cancel_note')`)).toBe(2);
    expect(await one(db, `select count(*)::int || ',' || max(pronargs)::int from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cm_event_upsert'`)).toBe('1,13');
    expect(await one(db, `select count(*)::int from pg_constraint where conname = 'cm_events_cancel_note_len'`)).toBe(1);
  });

  it('a database that already has the first C02 (no cancel columns, the 11 argument cm_event_upsert) is upgraded in place', async () => {
    const old = await freshDb(FILES);
    await old.exec(`
      alter table public.cm_events drop constraint cm_events_cancel_note_len;
      alter table public.cm_events drop column cancelled_by, drop column cancel_note;
      drop function public.cm_event_upsert(uuid, bigint, text, text, timestamptz, timestamptz, bigint, text, bigint, text, text, boolean, text);
      create function public.cm_event_upsert(p_actor uuid, p_space bigint, p_kind text, p_title text, p_starts_at timestamptz, p_ends_at timestamptz,
        p_event bigint default null, p_body text default null, p_channel bigint default null, p_live_room_code text default null, p_status text default null) returns jsonb
        language sql as $o$ select '{}'::jsonb $o$;`);
    expect(await one(old, `select count(*)::int from pg_proc where proname = 'cm_event_upsert'`)).toBe(1);
    expect(await failure(old, readSql('C02-chat.sql'))).toBeNull();
    expect(await one(old, `select count(*)::int from information_schema.columns where table_name = 'cm_events' and column_name in ('cancelled_by', 'cancel_note')`)).toBe(2);
    expect(await one(old, `select count(*)::int || ',' || max(pronargs)::int from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cm_event_upsert'`)).toBe('1,13');
    expect(await failure(old, readSql('C02-chat.sql'))).toBeNull();
    await old.close();
  }, 120_000);

  it('the rollback is refused while rows exist, runs on an empty database, and the file applies again', async () => {
    await world();
    await send('mira', 'stay_general');
    expect(await failure(db, readSql(rollbackOf('C02-chat.sql')))).toMatch(/refused/);
    expect(await one(db, `select count(*)::int from public.cm_messages`)).toBeGreaterThan(0);
    const empty = await freshDb(FILES);
    expect(await failure(empty, readSql(rollbackOf('C02-chat.sql')))).toBeNull();
    expect(await one(empty, `select to_regclass('public.cm_messages') is null`)).toBe(true);
    expect(await one(empty, `select count(*)::int from pg_proc where proname in ('cm_send','cm_history','cm_topic_ok')`)).toBe(0);
    expect(await one(empty, `select count(*)::int from pg_policies where policyname = 'live_rooms_receive'`)).toBe(1);
    expect(await failure(empty, readSql('C02-chat.sql'))).toBeNull();
    await empty.close();
  }, 120_000);
});

describe('C02 SQL cases', () => {
  it('anon and authenticated cannot execute a write RPC; guests cannot read; the owner and a Team account are checked by the preamble', async () => {
    await world();
    for (const who of ['anon', 'hanbyul'] as const) {
      expect((await code(d.call(who, 'cm_send', { p_actor: U('hanbyul'), p_channel: d.world.channel.stay_general, p_kind: 'text', p_nonce: nonce(), p_body: 'x' }))).code).toBe('permission_denied');
      expect((await code(d.call(who, 'cm_react', { p_actor: U('hanbyul'), p_message: 1, p_reaction: 'fire', p_on: true }))).code).toBe('permission_denied');
      expect((await code(d.call(who, 'cm_pin', { p_actor: U('lucie'), p_message: 1, p_on: true }))).code).toBe('permission_denied');
      expect((await code(d.call(who, 'cm_gif_media_upsert', { p_rows: [] }))).code).toBe('permission_denied');
    }
    expect((await code(d.call('anon', 'cm_history', { p_channel: d.world.channel.stay_general }))).code).toBe('permission_denied');
    expect((await code(d.call('service', 'cm_history', { p_channel: d.world.channel.stay_general }))).code).toBe('unauthorized');
  });

  it('every C02 write RPC refuses a Team account', async () => {
    await world();
    const t = U('team');
    const calls: Array<[string, Record<string, unknown>]> = [
      ['cm_send', { p_actor: t, p_channel: d.world.channel.stay_general, p_kind: 'text', p_nonce: nonce(), p_body: 'x' }],
      ['cm_edit_message', { p_actor: t, p_message: 1, p_body: 'x' }],
      ['cm_delete_message', { p_actor: t, p_message: 1 }],
      ['cm_react', { p_actor: t, p_message: 1, p_reaction: 'fire', p_on: true }],
      ['cm_pin', { p_actor: t, p_message: 1, p_on: true }],
      ['cm_event_upsert', { p_actor: t, p_space: d.world.space.stay, p_kind: 'other', p_title: 't', p_starts_at: '2030-01-01T00:00:00Z', p_ends_at: '2030-01-02T00:00:00Z' }],
      ['cm_event_remind', { p_actor: t, p_event: 1, p_on: true }],
      ['cm_gif_gate', { p_actor: t, p_space: d.world.space.stay }],
    ];
    for (const [name, args] of calls) expect((await code(d.call('service', name as never, args))).code, name).toBe('team_account');
  });

  it('seq is strictly increasing and the same nonce returns the stored row', async () => {
    await world();
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) { const r = (await send('mira', 'stay_general')) as { message: { seq: number } }; ids.push(r.message.seq); await d.advance(3_000); }
    for (let i = 1; i < ids.length; i++) expect(ids[i]).toBe(ids[i - 1]! + 1);
    const n = nonce();
    const a = (await send('hanbyul', 'stay_general', { p_nonce: n })) as { message: { id: number }; created: boolean };
    const b = (await send('hanbyul', 'stay_general', { p_nonce: n, p_body: 'a retry' })) as { message: { id: number }; created: boolean };
    expect([a.created, b.created, b.message.id]).toEqual([true, false, a.message.id]);
  });

  it('slow mode answers retry_after; staff are exempt', async () => {
    await world();
    await d.call('service', 'cm_channel_update', { p_actor: U('dawoon'), p_channel: d.world.channel.stay_general, p_patch: { slow_mode_s: 30 } });
    await send('mira', 'stay_general');
    await d.advance(12_000);
    const e = await code(send('mira', 'stay_general'));
    expect(e.code).toBe('slow_mode');
    expect(e.fields.retry_after).toBe(18);
    await send('lucie', 'stay_general');
    expect((await code(send('lucie', 'stay_general'))).code).toBe('none');
  });

  it('a muted fan reads but cannot send; a banned fan cannot read', async () => {
    await world();
    const m = (await send('yuna', 'stay_general')) as { message: { id: number } };
    await hide(m.message.id, 'R2');
    const bundle = await sanction('lucie', 'yuna', 'mute', 86400, 'R2');
    const e = await code(send('yuna', 'stay_general'));
    expect([e.code, e.fields.rule, e.fields.notice]).toEqual(['muted', 'R2', bundle]);
    expect(views(await d.call('yuna', 'cm_history', { p_channel: d.world.channel.stay_general })).length).toBeGreaterThan(0);
    await sanction('dawoon', 'yuna', 'ban', 604800, 'R5');
    expect((await code(send('yuna', 'stay_general'))).code).toBe('space_banned');
    expect((await code(d.call('yuna', 'cm_history', { p_channel: d.world.channel.stay_general }))).code).toBe('not_member');
  });

  it('a non-member gets nothing from cm_history; hidden and deleted rows are tombstones; a held row is the author\'s alone', async () => {
    await world();
    expect((await code(d.call('rin', 'cm_history', { p_channel: d.world.channel.stay_general }))).code).toBe('not_member');
    const a = (await send('sol', 'stay_general')) as { message: { id: number } };
    const h = (await send('mira', 'stay_general', { p_hold: 'sasaeng' })) as { message: { id: number }; held: boolean; effects: { alerts?: Array<{ kind: string }> } };
    expect(h.held).toBe(true);
    await hide(a.message.id, 'R1');
    const seen = views(await d.call('hanbyul', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 }));
    const t = seen.find((m) => m.id === a.message.id)!;
    expect([t.status, t.body, t.author, t.gif]).toEqual(['hidden', null, null, null]);
    expect(seen.some((m) => m.id === h.message.id)).toBe(false);
    const own = views(await d.call('mira', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 }));
    expect(own.find((m) => m.id === h.message.id)?.status).toBe('held');
    const author = views(await d.call('sol', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 })).find((m) => m.id === a.message.id)!;
    expect([author.rule, author.notice_id]).toEqual(['R1', expect.any(Number)]);
    await d.call('service', 'cm_delete_message', { p_actor: U('mira'), p_message: h.message.id });
    expect(((await d.call('mira', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 })) as CmHistory).items.find((m) => (m as CmMessageView).id === h.message.id)).toMatchObject({ status: 'deleted', body: null });
  });

  it('correction 7: one join line a day from 3 joiners, 3 handles, off with the setting, never a fan who blocked the reader', async () => {
    await world();
    const first = (await d.call('hanbyul', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 })) as CmHistory;
    const lines = first.items.filter((i) => i.kind === 'join_line') as Array<{ handles: string[]; more: number; count: number; after_seq: number }>;
    expect(lines.length).toBe(1);
    expect(lines[0]!.handles.length).toBe(3);
    expect(lines[0]!.more).toBe(lines[0]!.count - 3);
    expect(first.items[0]!.kind).toBe('join_line');
    await db.query(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'block')`, [U('sol'), U('hanbyul')]);
    const second = (await d.call('hanbyul', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 })) as CmHistory;
    expect(JSON.stringify(second.items.find((i) => i.kind === 'join_line'))).not.toContain('sol_moa');
    await d.call('service', 'cm_space_update', { p_actor: U('dawoon'), p_space: d.world.space.stay, p_patch: { join_notices: false } });
    expect(((await d.call('hanbyul', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 })) as CmHistory).items.some((i) => i.kind === 'join_line')).toBe(false);
    expect(((await d.call('hanbyul', 'cm_history', { p_channel: d.world.channel.lounge_general, p_limit: 100 })) as CmHistory).items.filter((i) => i.kind === 'join_line').length).toBe(1);
  });

  it('cm_topic_ok: a member room and an own topic are true, everything else false', async () => {
    await world();
    const ok = async (who: string, topic: string): Promise<boolean> => (await d.call(who, 'cm_topic_ok', { p_topic: topic })) as boolean;
    expect(await ok('hanbyul', `cm:c:${d.world.channel.stay_general}`)).toBe(true);
    expect(await ok('rin', `cm:c:${d.world.channel.stay_general}`)).toBe(false);
    expect(await ok('hanbyul', `cm:c:${d.world.channel.lounge_mods}`)).toBe(false);
    expect(await ok('lucie', `cm:c:${d.world.channel.lounge_mods}`)).toBe(true);
    expect(await ok('hanbyul', `cm:c:${d.world.channel.stay_board}`)).toBe(false);
    expect(await ok('hanbyul', `cm:u:${U('hanbyul')}`)).toBe(true);
    expect(await ok('hanbyul', `cm:u:${U('sol')}`)).toBe(false);
    expect(await ok('hanbyul', 'live:ABCD')).toBe(false);
    expect(await ok('hanbyul', 'cm:c:1; drop table x')).toBe(false);
    expect(await ok('hanbyul', `cm:c:999999`)).toBe(false);
  });

  it('the policy cm_receive lets a member read a broadcast of the room, not another room', async () => {
    await world();
    await db.exec(`reset role`);
    await db.query(`insert into realtime.messages (topic, extension, payload) values ($1, 'broadcast', '{}'), ($2, 'broadcast', '{}')`, [`cm:c:${d.world.channel.stay_general}`, `cm:c:${d.world.channel.lounge_mods}`]);
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U('hanbyul')]);
    await db.query(`select set_config('realtime.topic', $1, false)`, [`cm:c:${d.world.channel.stay_general}`]);
    await db.exec('set role authenticated');
    const a = await one(db, `select count(*)::int from realtime.messages`);
    await db.exec('reset role');
    await db.query(`select set_config('realtime.topic', $1, false)`, [`cm:c:${d.world.channel.lounge_mods}`]);
    await db.exec('set role authenticated');
    const b = await one(db, `select count(*)::int from realtime.messages`);
    await db.exec('reset role');
    await db.query(`select set_config('realtime.topic', '', false)`);
    // realtime.topic() is the topic of the subscription, the policy is evaluated once for it
    expect(a).toBe(2);
    expect(b).toBe(0);
  });

  it('GIF: the shape constraint refuses a url key; a new member, a mod room, the cap and a duplicate are refused', async () => {
    await world();
    const bad = await failure(db, `insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, gif) select id, space_id, 'kpop', 9999, null, 'text', '{"p":"klipy","id":"a1","w":200,"h":200,"url":"https://x"}'::jsonb from public.cm_channels limit 1`);
    expect(bad).toMatch(/cm_messages_gif_shape/);
    const bad2 = await failure(db, `insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, gif) select id, space_id, 'kpop', 9998, null, 'quiz_card', 'x', '{"p":"klipy","id":"a1","w":200,"h":200}'::jsonb from public.cm_channels limit 1`);
    expect(bad2).toMatch(/cm_messages_gif_kind/);
    const bad3 = await failure(db, `insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind) select id, space_id, 'kpop', 9997, null, 'text' from public.cm_channels limit 1`);
    expect(bad3).toMatch(/cm_messages_has_content/);
    expect(await failure(db, `insert into public.cm_messages (channel_id, space_id, site_id, seq, kind, gif) select id, space_id, 'kpop', 9996, 'text', '{"removed":true,"p":"fixture","id":"a1"}'::jsonb from public.cm_channels limit 1`)).toBeNull();
    for (const id of ['a1', 'a2']) await d.call('service', 'cm_gif_media_upsert', { p_rows: [gifRow(id, { resolved_at: new Date().toISOString() })] });
    expect((await code(d.call('service', 'cm_gif_media_upsert', { p_rows: [gifRow('x1', { still_url: 'http://a.test/x' })] }))).code).toBe('gif_invalid');
    expect((await code(d.call('service', 'cm_gif_media_upsert', { p_rows: [gifRow('x1', { still_url: 'https://10.0.0.1/x' })] }))).code).toBe('gif_invalid');
    const gif = (id: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ p_body: null, p_gif: { p: 'fixture', id, ...extra } });
    expect((await code(send('mira', 'stay_general', gif('nope')))).code).toBe('gif_invalid');
    expect((await code(send('mira', 'stay_general', gif('a1', { url: 'https://x' })))).code).toBe('gif_invalid');
    const sent = (await send('mira', 'stay_general', gif('a1', { alt: 'Happy dance' }))) as { message: { gif: Record<string, unknown> } };
    expect(sent.message.gif).toEqual({ p: 'fixture', id: 'a1', w: 480, h: 270, alt: 'Happy dance' });
    expect((await code(send('mira', 'stay_general', gif('a1')))).code).toBe('duplicate');
    const rate = await code(send('mira', 'stay_general', gif('a2')));
    expect(rate.code).toBe('gif_rate');
    expect(rate.fields.retry_after).toBeGreaterThan(20);
    expect((await code(send('lucie', 'lounge_mods', gif('a2')))).code).toBe('gif_not_here');
    await d.call('service', 'cm_onboard', { p_actor: U('jae'), p_birth_ym: CAST.jae!.born, p_rules_version: 1 });
    await d.stamp('jae', 'kpop');
    await d.call('service', 'cm_join', { p_actor: U('jae'), p_space: d.world.space.stay });
    const locked = await code(send('jae', 'stay_general', gif('a2')));
    expect([locked.code, locked.fields.reason]).toEqual(['gif_locked', 'new_member']);
  });

  it('events: staff schedule, members remind, the list shows them; reactions and pins keep their limits', async () => {
    await world();
    const at = (ms: number): string => new Date(Date.now() + ms).toISOString();
    expect((await code(d.call('service', 'cm_event_upsert', { p_actor: U('hanbyul'), p_space: d.world.space.stay, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: at(3600_000), p_ends_at: at(7200_000) }))).code).toBe('forbidden');
    const e = (await d.call('service', 'cm_event_upsert', { p_actor: U('lucie'), p_space: d.world.space.stay, p_kind: 'office_hours', p_title: 'Office hours', p_starts_at: at(3600_000), p_ends_at: at(7200_000) })) as { event: { id: number } };
    await d.call('service', 'cm_event_remind', { p_actor: U('mira'), p_event: e.event.id, p_on: true });
    expect((await code(d.call('service', 'cm_event_remind', { p_actor: U('rin'), p_event: e.event.id, p_on: true }))).code).toBe('not_member');
    const list = (await d.call('mira', 'cm_list_events', { p_space: d.world.space.stay })) as { events: Array<{ reminded: boolean; reminder_count: number; live: boolean }> };
    expect([list.events[0]?.reminded, list.events[0]?.reminder_count, list.events[0]?.live]).toEqual([true, 1, false]);
    const m = (await send('mira', 'stay_general')) as { message: { id: number } };
    await d.call('service', 'cm_react', { p_actor: U('sol'), p_message: m.message.id, p_reaction: 'fire', p_on: true });
    const r = (await d.call('service', 'cm_react', { p_actor: U('yuna'), p_message: m.message.id, p_reaction: 'fire', p_on: true })) as { counts: Record<string, number> };
    expect(r.counts).toEqual({ fire: 2 });
    expect((await code(d.call('service', 'cm_pin', { p_actor: U('hanbyul'), p_message: m.message.id, p_on: true }))).code).toBe('forbidden');
  });
});
