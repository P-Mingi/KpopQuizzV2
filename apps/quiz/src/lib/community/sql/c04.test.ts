// C04 (safety): applies on C01 to C03, a second run changes nothing, the rollback, the SQL cases of plan 11.15 and 17.14 for reports,
// moderation, appeals and GIF blocks, and the shared contract cases of that domain run through the PGlite driver.
// C06 is not applied here: the test widens the notification type check itself (the md5 guards of C06 are tested in c06.test.ts).
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

import { CASES, runCase, seedWorld, nonce, uniqueText } from '../contract-cases';
import { CM_RPC_PARAMS } from '../contract.types';
import { CmError } from '../types';

import { SqlDriver } from './driver';
import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';

const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql'] as const;
const FILE = 'C04-safety.sql';
const SAFETY_TABLES = ['cm_reports', 'cm_appeals', 'cm_blocks', 'cm_filter_terms', 'cm_filter_hits', 'cm_link_allow', 'cm_gif_blocks', 'cm_rate_buckets'];
const WRITE_RPCS = ['cm_report', 'cm_filter_hit', 'cm_block', 'cm_mod_act', 'cm_mod_undo', 'cm_queue_claim', 'cm_queue', 'cm_queue_item', 'cm_appeal', 'cm_appeal_decide', 'cm_audit', 'cm_member_list',
  'cm_member_note', 'cm_staff_list', 'cm_sanction_list', 'cm_filter_upsert', 'cm_filter_list', 'cm_link_upsert', 'cm_gif_block', 'cm_gif_unblock', 'cm_gif_term_upsert', 'cm_rate_take'];

/** The type check of production before C06: the cm_* types are let in here so the notification rows of C04 can be written. */
async function build(): Promise<PGlite> {
  const db = await freshDb();
  await db.exec(`alter table public.creator_notifications drop constraint creator_notifications_type_check; drop trigger trg_gate_notification_prefs on public.creator_notifications;`);
  await apply(db, [...PRIOR, FILE]);
  return db;
}

let db: PGlite;
beforeAll(async () => { db = await build(); });

const call = async (d: SqlDriver, who: string, name: string, args: Record<string, unknown>): Promise<any> => d.call(who, name as never, args); // eslint-disable-line @typescript-eslint/no-explicit-any
const expectCode = async (p: Promise<unknown>, code: string): Promise<void> => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e, `expected cm:${code}`).toBeInstanceOf(CmError);
  expect((e as CmError).code).toBe(code);
};

describe('C04 file', () => {
  it('creates the eight tables with row level security and the seed rows', async () => {
    expect(await one(db, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname = any ($1) and relrowsecurity`, [SAFETY_TABLES])).toBe(8);
    const byCat = Object.fromEntries((await rows<{ category: string; n: number }>(db, `select category, count(*)::int n from public.cm_filter_terms group by category`)).map((r) => [r.category, r.n]));
    expect(byCat).toEqual({ contact: 36, private_life: 71, sasaeng: 45, self_harm: 45, sexual_idol: 34, spam: 7 });
    expect(await one(db, `select count(*) from public.cm_link_allow where site_id is null`)).toBe(8);
    expect(await one(db, `select has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute')`)).toBe(false);
    expect(await one(db, `select has_function_privilege('service_role', 'public.cm_mod_apply(uuid,text,text,bigint,text,text,text,uuid,text,text,boolean,integer,bigint,bigint,bigint,jsonb,jsonb)', 'execute')`)).toBe(false);
    expect(await one(db, `select pg_get_constraintdef(oid) like '%gif_block%' from pg_constraint where conname = 'cm_mod_actions_action_check'`)).toBe(true);
    expect(await one(db, `select count(*) from pg_indexes where schemaname = 'public' and indexname in ('cm_reports_one_per_reporter_idx', 'cm_appeals_bundle_user_key', 'cm_gif_blocks_gif_active_idx', 'cm_gif_blocks_term_active_idx')`)).toBe(4);
  });

  it('R-D-31: the Verify line of cm_staff_list finds the two counts in the function (expect t)', async () => {
    const line = readSql(FILE).split('\n').find((l) => l.startsWith('-- Verify:') && l.includes('cm_staff_list'));
    expect(line).toBeDefined();
    const sql = line!.replace(/^-- Verify:\s*/, '').replace(/;\s+expect t\b.*$/, '');
    expect(await one(db, sql)).toBe(true);
  });

  it('every foreign key to profiles is cascade or set null', async () => {
    const bad = await rows(db, `select conrelid::regclass::text t, conname from pg_constraint where contype = 'f' and confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and confdeltype not in ('c', 'n') and conrelid::regclass::text like 'cm\\_%'`);
    expect(bad).toEqual([]);
  });

  it('a second run changes nothing, and the files can be applied again after the rollback', async () => {
    const before = await catalogue(db);
    const seedCount = await one(db, `select count(*) from public.cm_filter_terms`);
    await apply(db, [FILE]);
    expect(await catalogue(db)).toBe(before);
    expect(await one(db, `select count(*) from public.cm_filter_terms`)).toBe(seedCount);
    expect(await one(db, `select count(*) from public.cm_link_allow`)).toBe(8);
  });

  it('refuses without C03 and the rollback refuses while a report exists, then runs', async () => {
    const fresh = await freshDb();
    expect(await failure(fresh, readSql(FILE))).toMatch(/C04: C01 is not applied/);
    const d = await build();
    const dr = await SqlDriver.create(d);
    await seedWorld(dr);
    const msg = await call(dr, 'service', 'cm_send', { p_actor: dr.world.user.yuna, p_channel: dr.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('rb'), p_nonce: nonce() });
    await call(dr, 'service', 'cm_report', { p_actor: dr.world.user.noor, p_site: 'kpop', p_target_type: 'message', p_target_id: String(msg.message.id), p_reason: 'spam' });
    expect(await failure(d, readSql(rollbackOf(FILE)))).toMatch(/C04 rollback refused: cm_reports holds 1 rows/);
    await d.exec(`select set_config('cm.purge', 'on', true); delete from public.cm_reports where true;`);
    expect(await failure(d, readSql(rollbackOf(FILE)))).toBeNull();
    expect(await one(d, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname = any ($1)`, [SAFETY_TABLES])).toBe(0);
    expect(await one(d, `select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_mod_act', 'cm_report', 'cm_mod_apply')`)).toBe(0);
    expect(await failure(d, readSql(rollbackOf(FILE)))).toBeNull(); // idempotent
    await apply(d, [FILE]);
    expect(await one(d, `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname = any ($1) and relrowsecurity`, [SAFETY_TABLES])).toBe(8);
  });
});

describe('C04 SQL cases (plan 11.15)', () => {
  it('Team accounts are refused by every C04 write RPC; anon and authenticated cannot execute them; cm_mod_apply is executable by nobody', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const team = d.world.user.team;
    for (const rpc of WRITE_RPCS) {
      const wanted = new Set<string>(CM_RPC_PARAMS[rpc as keyof typeof CM_RPC_PARAMS] as readonly string[]);
      const all: Record<string, unknown> = { p_actor: team, p_reason: 'spam', p_site: 'kpop', p_target_type: 'member', p_target_id: d.world.user.sol, p_actions: [], p_report_ids: [], p_key: 'k', p_bundle: 1, p_body: 'x', p_gif_id: 'a', p_provider: 'fixture', p_rule: 'R1', p_term: 't', p_on: true, p_bucket: 'gif_search', p_window_s: 60, p_max: 3, p_category: 'contact', p_channel_kind: 'chat', p_other: d.world.user.sol, p_kind: 'mute', p_space: d.world.space.stay, p_user: d.world.user.sol, p_block: 1, p_domain: 'x.org', p_lang: 'en', p_action: 'block', p_appeal: 1, p_outcome: 'upheld', p_note: 'x' };
      await expectCode(d.call('service', rpc as never, Object.fromEntries(Object.entries(all).filter(([k]) => wanted.has(k)))), 'team_account');
    }
    for (const who of ['anon', 'hanbyul']) {
      for (const rpc of ['cm_report', 'cm_mod_act', 'cm_appeal', 'cm_gif_block', 'cm_queue', 'cm_audit']) {
        const wanted2 = new Set<string>(CM_RPC_PARAMS[rpc as keyof typeof CM_RPC_PARAMS] as readonly string[]);
        const bag: Record<string, unknown> = { p_actor: d.world.user.hanbyul, p_reason: 'spam', p_site: 'kpop', p_target_type: 'member', p_target_id: d.world.user.sol, p_actions: [], p_bundle: 1, p_body: 'x', p_gif_id: 'a', p_provider: 'fixture', p_rule: 'R1' };
        await expectCode(d.call(who, rpc as never, Object.fromEntries(Object.entries(bag).filter(([k]) => wanted2.has(k)))), 'permission_denied');
      }
    }
    await expectCode(d.call('anon', 'cm_my_notice', { p_id: 1 }), 'permission_denied');
    const e = await d.db.exec(`set role service_role; select public.cm_mod_apply(null, 'system', 'kpop', null, 'warn', 'member', 'x', null, null, null, false, null, null, null, 1, '{}'::jsonb, '{}'::jsonb)`).then(() => null, (x: unknown) => x as Error);
    await d.db.exec('reset role');
    expect(e?.message ?? '').toMatch(/permission denied/);
  });

  it('a probation moderator cannot ban, a moderator cannot sanction a moderator, the audit log refuses UPDATE and DELETE', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    const act = (who: string, target: string, actions: unknown[]): Promise<unknown> => call(d, 'service', 'cm_mod_act', { p_actor: U[who], p_space: d.world.space.stay, p_target_type: 'member', p_target_id: U[target], p_actions: actions, p_rule: 'R5', p_reason: 'Fan wars.' });
    await expectCode(act('teo', 'yuna', [{ action: 'ban', duration_s: 604800 }]), 'forbidden');
    await expectCode(act('lucie', 'teo', [{ action: 'warn' }]), 'target_protected');
    await expectCode(act('lucie', 'mingi', [{ action: 'warn' }]), 'target_protected');
    await expectCode(act('lucie', 'hanbyul', [{ action: 'ban' }]), 'forbidden');
    const ok = await act('dawoon', 'noor', [{ action: 'ban' }]) as { notify_email: boolean };
    expect(ok.notify_email).toBe(true);
    await expect(d.mutateAudit('update')).rejects.toBeInstanceOf(CmError);
    await expect(d.mutateAudit('delete')).rejects.toBeInstanceOf(CmError);
  });

  it('one report per reporter, auto-hide at 3 reporters and at 1 trusted reporter for sasaeng', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    const send = async (k: string): Promise<number> => (await call(d, 'service', 'cm_send', { p_actor: U[k], p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() })).message.id;
    const report = (k: string, id: number, reason: string): Promise<any> => call(d, 'service', 'cm_report', { p_actor: U[k], p_site: 'kpop', p_target_type: 'message', p_target_id: String(id), p_reason: reason }); // eslint-disable-line @typescript-eslint/no-explicit-any
    const m = await send('yuna');
    expect((await report('noor', m, 'insult')).hidden).toBe(false);
    await expectCode(report('noor', m, 'spam'), 'already_reported');
    expect((await report('sol', m, 'insult')).hidden).toBe(false);
    const r3 = await report('mira', m, 'insult');
    expect(r3.hidden).toBe(true);
    expect(r3.effects.removed[0].status).toBe('hidden');
    expect(await one(d.db, `select status from public.cm_messages where id = $1`, [m])).toBe('hidden');
    await d.advance(20_000);
    const s = await send('yuna');
    expect((await report('hanbyul', s, 'sasaeng')).hidden).toBe(true); // hanbyul is trusted
    await d.advance(20_000);
    const t = await send('yuna');
    expect((await report('sol', t, 'sasaeng')).hidden).toBe(false);
    expect((await report('noor', t, 'sasaeng')).hidden).toBe(true); // 2 members
    await expectCode(call(d, 'service', 'cm_report', { p_actor: U.sol, p_site: 'kpop', p_target_type: 'message', p_target_id: String(m), p_reason: 'nope' }), 'reason_invalid');
  });

  it('a grouped decision is one bundle and one notice; undo retracts it; the appeal goes to someone who did not decide; a reversal restores and lifts', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    const m = (await call(d, 'service', 'cm_send', { p_actor: U.yuna, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('grp'), p_nonce: nonce() })).message.id;
    const act = await call(d, 'service', 'cm_mod_act', { p_actor: U.lucie, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(m), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R2', p_reason: 'Your message spread a dating rumour about a member.' });
    expect(act.action_ids.length).toBe(2);
    expect(act.notice_id).toBe(act.bundle_id);
    expect(await one(d.db, `select count(distinct bundle_id) from public.cm_mod_actions where id = any ($1)`, [act.action_ids])).toBe(1);
    expect(await d.bell('yuna')).toEqual(['cm_mod']);
    const notice = await call(d, 'yuna', 'cm_my_notice', { p_id: act.bundle_id });
    expect(notice.what.map((w: { action: string }) => w.action)).toEqual(['hide', 'mute']);
    expect(JSON.stringify(notice)).not.toContain('lucie');
    await expectCode(call(d, 'sol', 'cm_my_notice', { p_id: act.bundle_id }), 'not_your_notice');
    const ap = await call(d, 'service', 'cm_appeal', { p_actor: U.yuna, p_bundle: act.bundle_id, p_body: 'Please look again.' });
    expect(ap.assigned_to).toBe(U.dawoon); // not lucie (the decider), not teo (probation)
    await expectCode(call(d, 'service', 'cm_appeal', { p_actor: U.yuna, p_bundle: act.bundle_id, p_body: 'again' }), 'appeal_exists');
    await expectCode(call(d, 'service', 'cm_appeal_decide', { p_actor: U.lucie, p_appeal: ap.appeal_id, p_outcome: 'reversed', p_note: 'x' }), 'forbidden');
    await expectCode(call(d, 'service', 'cm_appeal_decide', { p_actor: U.teo, p_appeal: ap.appeal_id, p_outcome: 'reversed', p_note: 'x' }), 'forbidden');
    const dec = await call(d, 'service', 'cm_appeal_decide', { p_actor: U.dawoon, p_appeal: ap.appeal_id, p_outcome: 'reversed', p_note: 'We looked again.' });
    expect(dec.restored.sort()).toEqual(['restore', 'unmute']);
    expect(await one(d.db, `select status from public.cm_messages where id = $1`, [m])).toBe('visible');
    expect(await one(d.db, `select count(*) from public.cm_sanctions where user_id = $1 and lifted_at is null`, [U.yuna])).toBe(0);
    const n2 = await call(d, 'yuna', 'cm_my_notice', { p_id: act.bundle_id });
    expect([n2.appeal.state, n2.lifted]).toEqual(['reversed', true]);
    // undo within 10 s retracts the notice
    await d.advance(30_000);
    const m2 = (await call(d, 'service', 'cm_send', { p_actor: U.sol, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('undo'), p_nonce: nonce() })).message.id;
    const a2 = await call(d, 'service', 'cm_mod_act', { p_actor: U.lucie, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(m2), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' });
    await expectCode(call(d, 'service', 'cm_mod_undo', { p_actor: U.dawoon, p_bundle: a2.bundle_id }), 'not_found');
    await call(d, 'service', 'cm_mod_undo', { p_actor: U.lucie, p_bundle: a2.bundle_id });
    await expectCode(call(d, 'sol', 'cm_my_notice', { p_id: a2.bundle_id }), 'not_your_notice');
    expect(await d.bell('sol')).toEqual([]);
    expect(await one(d.db, `select status from public.cm_messages where id = $1`, [m2])).toBe('visible');
    await d.advance(12_000);
    const a3 = await call(d, 'service', 'cm_mod_act', { p_actor: U.lucie, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(m2), p_actions: [{ action: 'hide' }], p_rule: 'R5', p_reason: 'Fan wars.' });
    await d.advance(12_000);
    await expectCode(call(d, 'service', 'cm_mod_undo', { p_actor: U.lucie, p_bundle: a3.bundle_id }), 'undo_expired');
  });

  it('CM-1b MOD3: an appeal against a decision of the owner is decided by the owner and says so; one against a moderator keeps the another-moderator rule', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    // (a) the owner took the decision: the owner decides the appeal, the mention is stored with it and read in the notice
    const m1 = (await call(d, 'service', 'cm_send', { p_actor: U.yuna, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('own'), p_nonce: nonce() })).message.id;
    const a1 = await call(d, 'service', 'cm_mod_act', { p_actor: U.mingi, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(m1), p_actions: [{ action: 'hide' }], p_rule: 'R2', p_reason: 'Rumour about a member.' });
    expect((await call(d, 'yuna', 'cm_my_notice', { p_id: a1.bundle_id })).appeal.owner_decision).toBe(true);
    const ap1 = await call(d, 'service', 'cm_appeal', { p_actor: U.yuna, p_bundle: a1.bundle_id, p_body: 'Please look again.' });
    expect(ap1.assigned_to).toBe(U.mingi);
    expect(await one(d.db, `select owner_decision from public.cm_appeals where id = $1`, [ap1.appeal_id])).toBe(true);
    await expectCode(call(d, 'service', 'cm_appeal_decide', { p_actor: U.lucie, p_appeal: ap1.appeal_id, p_outcome: 'reversed', p_note: 'x' }), 'forbidden');
    const dec1 = await call(d, 'service', 'cm_appeal_decide', { p_actor: U.mingi, p_appeal: ap1.appeal_id, p_outcome: 'reversed', p_note: 'Looked again.' });
    expect(dec1.status).toBe('reversed');
    expect(await one(d.db, `select status from public.cm_messages where id = $1`, [m1])).toBe('visible');
    const n1 = await call(d, 'yuna', 'cm_my_notice', { p_id: a1.bundle_id });
    expect([n1.appeal.state, n1.appeal.owner_decision]).toEqual(['reversed', true]);
    // (b) a moderator took the decision: the same moderator is still refused and the mention is false
    await d.advance(30_000);
    const m2 = (await call(d, 'service', 'cm_send', { p_actor: U.sol, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('mod'), p_nonce: nonce() })).message.id;
    const a2 = await call(d, 'service', 'cm_mod_act', { p_actor: U.lucie, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(m2), p_actions: [{ action: 'hide' }], p_rule: 'R5', p_reason: 'Fan wars.' });
    expect((await call(d, 'sol', 'cm_my_notice', { p_id: a2.bundle_id })).appeal.owner_decision).toBe(false);
    const ap2 = await call(d, 'service', 'cm_appeal', { p_actor: U.sol, p_bundle: a2.bundle_id, p_body: 'Please look again.' });
    expect(await one(d.db, `select owner_decision from public.cm_appeals where id = $1`, [ap2.appeal_id])).toBe(false);
    await expectCode(call(d, 'service', 'cm_appeal_decide', { p_actor: U.lucie, p_appeal: ap2.appeal_id, p_outcome: 'upheld', p_note: 'x' }), 'forbidden');
    const dec2 = await call(d, 'service', 'cm_appeal_decide', { p_actor: U.dawoon, p_appeal: ap2.appeal_id, p_outcome: 'upheld', p_note: 'Kept.' });
    expect(dec2.status).toBe('upheld');
    expect((await call(d, 'sol', 'cm_my_notice', { p_id: a2.bundle_id })).appeal.owner_decision).toBe(false);
  });

  it('a GIF block tombstones a message, a comment and a post block, makes one notice per author and returns places = 3 (17.5)', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    await call(d, 'service', 'cm_gif_media_upsert', { p_rows: [{ provider: 'fixture', gif_id: 'a1', title: 'Happy dance', tags: [], rating: 'g', w: 480, h: 270, thumb_url: 'https://media.fixture.test/a/t.webp', thumb_loop_url: 'https://media.fixture.test/a/t.mp4', still_url: 'https://media.fixture.test/a/s.webp', loop_url: 'https://media.fixture.test/a/l.mp4', webm_url: null, resolved_at: new Date().toISOString() }] });
    await call(d, 'service', 'cm_send', { p_actor: U.mira, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: 'one', p_nonce: nonce(), p_gif: { p: 'fixture', id: 'a1' } });
    const t = uniqueText('post');
    const post = await call(d, 'service', 'cm_post_create', { p_actor: U.sol, p_space: d.world.space.stay, p_flair: 'Discussion', p_title: 'A fine title here', p_slug: 'a-fine-title-here', p_body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }, { type: 'gif', attrs: { p: 'fixture', id: 'a1', w: 480, h: 270 } }] }, p_body_text: t });
    await call(d, 'service', 'cm_comment', { p_actor: U.yuna, p_post: post.post.id, p_body: 'c', p_gif: { p: 'fixture', id: 'a1' } });
    await expectCode(call(d, 'service', 'cm_gif_block', { p_actor: U.teo, p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'No.' }), 'forbidden');
    await expectCode(call(d, 'service', 'cm_gif_block', { p_actor: U.lucie, p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: '' }), 'reason_required');
    const blk = await call(d, 'service', 'cm_gif_block', { p_actor: U.lucie, p_provider: 'fixture', p_gif_id: 'a1', p_rule: 'R4', p_reason: 'Not fine for 15 year olds.' });
    expect([blk.places, blk.authors]).toEqual([3, 3]);
    expect(await one(d.db, `select count(*) from public.cm_messages where gif ->> 'id' = 'a1' and not (gif ? 'removed')`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_comments where gif ->> 'id' = 'a1' and not (gif ? 'removed')`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_posts where jsonb_path_exists(body, '$.content[*] ? (@.type == "gif" && !exists(@.attrs.removed))')`)).toBe(0);
    for (const k of ['mira', 'sol', 'yuna']) expect((await d.bell(k)).filter((x) => x === 'cm_mod'), k).toHaveLength(1);
    expect(await one(d.db, `select count(distinct bundle_id) from public.cm_mod_actions where action = 'gif_block'`)).toBe(3);
    expect(await one(d.db, `select has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute')`)).toBe(false);
    await expectCode(call(d, 'service', 'cm_gif_unblock', { p_actor: U.lucie, p_block: blk.block_id }), 'forbidden');
    await call(d, 'service', 'cm_gif_unblock', { p_actor: U.mingi, p_block: blk.block_id });
    expect((await call(d, 'service', 'cm_gif_blocklist', {})).ids).toEqual([]);
  });

  it('the append-only audit log, the grants of the notice reads and the public form', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const U = d.world.user;
    const notice = await call(d, 'service', 'cm_report', { p_actor: null, p_site: 'kpop', p_target_type: 'url', p_target_id: 'https://kpopquiz.org/community/stray-kids/p/1-x', p_reason: 'illegal', p_notifier: { explanation: 'It breaks the law.', good_faith: true }, p_ip_hash: 'f'.repeat(64) });
    expect(notice.report_id).toBeGreaterThan(0);
    expect(await one(d.db, `select priority from public.cm_reports where id = $1`, [notice.report_id])).toBe(1);
    expect(await one(d.db, `select is_notice and source = 'notice' from public.cm_reports where id = $1`, [notice.report_id])).toBe(true);
    await expectCode(call(d, 'service', 'cm_report', { p_actor: null, p_site: 'kpop', p_target_type: 'url', p_target_id: 'x', p_reason: 'illegal', p_notifier: { explanation: 'e', good_faith: true } }), 'body_invalid');
    const q = await call(d, 'service', 'cm_queue', { p_actor: U.mingi, p_site: 'kpop' });
    expect(q.items.find((i: { target: { type: string } }) => i.target.type === 'url')).toMatchObject({ priority: 1, source: 'reports' });
    const mine = await call(d, 'noor', 'cm_my_reports', {});
    expect(mine.total).toBe(0);
    await call(d, 'service', 'cm_block', { p_actor: U.mira, p_other: U.sol, p_kind: 'mute', p_on: true });
    await call(d, 'service', 'cm_block', { p_actor: U.mira, p_other: U.sol, p_kind: 'block', p_on: true });
    expect((await call(d, 'mira', 'cm_my_blocks', {})).blocks.map((b: { kind: string }) => b.kind)).toEqual(['block']);
    expect(await one(d.db, `select count(*) from public.cm_blocks`)).toBe(1);
    // browser roles read their own appeals and blocks only through RLS, never the reports or the audit
    await d.db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${U.mira}', false);`);
    expect(await failure(d.db, `select * from public.cm_reports`)).toMatch(/permission denied/);
    expect(await one(d.db, `select count(*) from public.cm_blocks`)).toBe(1);
    expect(await failure(d.db, `insert into public.cm_blocks (user_id, other_id, kind) values ('${U.mira}', '${U.noor}', 'mute')`)).toMatch(/permission denied/);
    await d.db.exec('reset role');
  });
});

// The shared contract cases of this domain, through the SQL (the whole list runs in sql-cases.test.ts once every file exists).
const MINE = /^(mod\.|appeals\.|reports\.|blocks\.|notice\.|filter\.|staff\.|gifs\.(block|search|edit))/;
describe('C04 shared contract cases through the SQL', () => {
  for (const c of CASES.filter((x) => MINE.test(x.id))) {
    it(`${c.id}: ${c.title}`, async () => {
      const d = await SqlDriver.create(db);
      await runCase(d, c);
    });
  }
});

void rows;
