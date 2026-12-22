// C05 (growth): the five tables and fifteen functions on top of C01 to C04. The shared contract cases of the domain (requests, applications,
// invites, cron) run through the PGlite driver; the rest checks what the cases cannot reach (retention, bands, trusted, role decay, raid guard).
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { CASES, nonce, runCase, seedWorld, uniqueText } from '../contract-cases';

import { SqlDriver } from './driver';
import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const UP_TO_C04 = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql'];
const C05 = 'C05-growth.sql';
const C06 = 'C06-notifications.sql';
const DAY = 86400_000;
let db: PGlite;

beforeAll(async () => {
  db = await freshDb([...UP_TO_C04, C05, C06]);
});

describe('C05 files', () => {
  it('a second run changes nothing (catalogue, grants, rows)', async () => {
    const before = await catalogue(db);
    const grants = await rows(db, `select p.proname, p.proacl::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cm\\_%' order by 1`);
    await apply(db, [C05]);
    expect(await catalogue(db)).toEqual(before);
    expect(await rows(db, `select p.proname, p.proacl::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cm\\_%' order by 1`)).toEqual(grants);
  });

  it('the Verify lines of the header', async () => {
    expect(await one(db, `select count(*) from pg_class where relname in ('cm_space_requests','cm_mod_applications','cm_invites','cm_stats_daily','cm_digest_sends') and relrowsecurity`)).toBe(5);
    expect(await one(db, `select count(*) from pg_indexes where indexname = 'cm_stats_daily_day_key' and indexdef like '%NULLS NOT DISTINCT%'`)).toBe(1);
    expect(await one(db, `select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_invite_create','cm_redeem_invite','cm_vote_request','cm_request_board','cm_apply','cm_apply_withdraw','cm_application_decide','cm_application_list','cm_admin_spaces','cm_site_facts','cm_stats','cm_daily','cm_daily_thread','cm_digest_batch','cm_digest_mark')`)).toBe(15);
    expect(await rows(db, `select has_function_privilege('authenticated', 'public.cm_daily(date)', 'execute') a, has_function_privilege('service_role', 'public.cm_daily(date)', 'execute') s, has_function_privilege('anon', 'public.cm_request_board(text)', 'execute') r`)).toEqual([{ a: false, s: true, r: true }]);
    expect(await one(db, `select count(*) from public.cm_space_requests`)).toBe(0);
  });

  it('the rollback refuses while rows exist, drops tables and functions, and the file applies again', async () => {
    const d = await freshDb([...UP_TO_C04, C05, C06]);
    const drv = await SqlDriver.create(d);
    await seedWorld(drv);
    await drv.call('service', 'cm_vote_request', { p_actor: drv.world.user.hanbyul, p_site: 'kpop', p_target: 'bts', p_on: true });
    expect(await failure(d, readSql(rollbackOf(C05)))).toMatch(/cm_space_requests holds rows/);
    await d.exec(`delete from public.cm_space_requests where true`);
    await d.exec(`delete from public.cm_stats_daily where true`);
    await d.exec(readSql(rollbackOf(C05)));
    expect(await one(d, `select count(*) from pg_proc where proname in ('cm_daily', 'cm_vote_request', 'cm_posters')`)).toBe(0);
    expect(await one(d, `select to_regclass('public.cm_invites') is null`)).toBe(true);
    await d.exec(readSql(rollbackOf(C05))); // a second rollback changes nothing
    await d.exec(readSql(C05));
    expect(await one(d, `select count(*) from pg_class where relname = 'cm_invites'`)).toBe(1);
  });

  it('refuses when an earlier file is missing', async () => {
    expect(await failure(await freshDb(['C01-core.sql']), readSql(C05))).toMatch(/apply C02 first|helper functions of C01/);
  });
});

describe('C05 shared contract cases through PGlite', () => {
  const ids = (p: string): typeof CASES => CASES.filter((c) => c.id.startsWith(p));
  const wanted = [...ids('requests.'), ...ids('apply.'), ...ids('cron.'), ...CASES.filter((c) => c.id === 'join.invite-only-needs-a-code'), ...CASES.filter((c) => c.id === 'cron.digest-batch-is-opt-in')];
  for (const c of new Map(wanted.map((x) => [x.id, x])).values()) {
    it(`${c.id}: ${c.title}`, async () => {
      await runCase(await SqlDriver.create(db), c);
    });
  }
});

describe('C05 behaviour the cases do not reach', () => {
  const U = (d: SqlDriver, k: string): string => d.world.user[k]!;

  it('cm_daily purges old chat but keeps pinned messages, wipes hidden text after the appeal window, deletes audit rows only through the purge', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const send = async (k: string): Promise<number> => ((await d.call('service', 'cm_send', { p_actor: U(d, k), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() })) as { message: { id: number } }).message.id;
    const old = await send('mira');
    const pinned = await send('lucie');
    await d.call('service', 'cm_pin', { p_actor: U(d, 'lucie'), p_message: pinned, p_on: true });
    const hidden = await send('sol');
    await d.call('service', 'cm_mod_act', { p_actor: U(d, 'lucie'), p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(hidden), p_actions: [{ action: 'hide' }], p_rule: 'R1', p_reason: 'No.' });
    await d.advance(200 * DAY);
    const day = new Date().toISOString().slice(0, 10);
    const r1 = (await d.call('service', 'cm_daily', { p_day: day })) as { purged: { hidden_text: number; messages: number } };
    expect(r1.purged.hidden_text).toBe(1);
    expect(await one(d.db, `select body from public.cm_messages where id = $1`, [hidden])).toBeNull();
    await d.advance(200 * DAY);
    const r2 = (await d.call('service', 'cm_daily', { p_day: day })) as { purged: { messages: number; actions: number } };
    expect(r2.purged.messages).toBeGreaterThan(0);
    expect(await one(d.db, `select count(*) from public.cm_messages where id = $1`, [old])).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_messages where id = $1`, [pinned])).toBe(1);
    // 400 days later every audit row is older than 24 months: the purge deletes them, and a direct delete is still refused
    await d.advance(400 * DAY);
    const r3 = (await d.call('service', 'cm_daily', { p_day: day })) as { purged: { actions: number } };
    expect(r3.purged.actions).toBeGreaterThan(0);
    await d.call('service', 'cm_pin', { p_actor: U(d, 'mingi'), p_message: pinned, p_on: false }); // a fresh audit row
    await expect(d.mutateAudit('delete')).rejects.toMatchObject({ code: 'forbidden' });
    expect(await one(d.db, `select current_setting('cm.purge', true)`)).not.toBe('on');
  });

  it('CM-1b RET: a hidden post and comment are wiped 183 days after the hide and not before, a restore clears wipe_at, an open appeal keeps message, post and comment', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const day = new Date().toISOString().slice(0, 10);
    const daily = async (): Promise<{ purged: { hidden_text: number } }> => (await d.call('service', 'cm_daily', { p_day: day })) as { purged: { hidden_text: number } };
    const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Some words.' }] }] };
    let slugN = 0;
    const post = async (k: string): Promise<number> => ((await d.call('service', 'cm_post_create', { p_actor: U(d, k), p_space: d.world.space.stay, p_flair: 'Discussion', p_title: `Title ${k} ${++slugN}`, p_slug: `ret-${slugN}`, p_body: body, p_body_text: `Some words ${slugN}.`, p_summary: 'A short summary.' })) as { post: { id: number } }).post.id;
    const comment = async (k: string, postId: number): Promise<number> => ((await d.call('service', 'cm_comment', { p_actor: U(d, k), p_post: postId, p_body: uniqueText('c') })) as { comment: { id: number } }).comment.id;
    const send = async (k: string): Promise<number> => ((await d.call('service', 'cm_send', { p_actor: U(d, k), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() })) as { message: { id: number } }).message.id;
    const act = async (type: string, id: number, action = 'hide'): Promise<{ bundle_id: number }> => (await d.call('service', 'cm_mod_act', { p_actor: U(d, 'dawoon'), p_space: d.world.space.stay, p_target_type: type, p_target_id: String(id), p_actions: [{ action }], p_rule: 'R1', p_reason: 'No.' })) as { bundle_id: number };
    const wiped = async (): Promise<Record<string, boolean>> => ({
      post: (await one(d.db, `select body_text is null and summary is null and body is null and title = '[removed]' from public.cm_posts where id = $1`, [hiddenPost])) as boolean,
      comment: (await one(d.db, `select body is null from public.cm_comments where id = $1`, [hiddenComment])) as boolean,
    });
    const host = await post('hanbyul');
    const hiddenPost = await post('mira');
    const hiddenComment = await comment('sol', host);
    const restoredPost = await post('noor');
    await act('post', hiddenPost); await act('comment', hiddenComment); await act('post', restoredPost);
    expect(await one(d.db, `select wipe_at between now() + interval '182 days' and now() + interval '184 days' from public.cm_posts where id = $1`, [hiddenPost])).toBe(true);
    expect(await one(d.db, `select wipe_at is not null from public.cm_comments where id = $1`, [hiddenComment])).toBe(true);
    await act('post', restoredPost, 'restore');
    expect(await one(d.db, `select wipe_at is null and status = 'visible' from public.cm_posts where id = $1`, [restoredPost])).toBe(true);
    // the appeal cases: yuna's message, post and comment are hidden and each one is appealed
    const yMsg = await send('yuna'); const yPost = await post('yuna'); const yCom = await comment('yuna', host);
    const appeals: Record<string, number> = {};
    for (const [type, id] of [['message', yMsg], ['post', yPost], ['comment', yCom]] as const) {
      const b = await act(type, id);
      appeals[type] = ((await d.call('service', 'cm_appeal', { p_actor: U(d, 'yuna'), p_bundle: b.bundle_id, p_body: 'Please look again.' })) as { appeal_id: number }).appeal_id;
    }
    await d.advance(182 * DAY);
    await daily();
    expect(await wiped()).toEqual({ post: false, comment: false }); // not before 183 days
    await d.advance(2 * DAY);
    await daily();
    expect(await wiped()).toEqual({ post: true, comment: true });
    expect(await one(d.db, `select status = 'visible' and title <> '[removed]' from public.cm_posts where id = $1`, [restoredPost])).toBe(true);
    // the open appeals keep the three texts
    expect(await one(d.db, `select (select body is not null from public.cm_messages where id = $1) and (select body_text is not null from public.cm_posts where id = $2) and (select body is not null from public.cm_comments where id = $3)`, [yMsg, yPost, yCom])).toBe(true);
    const before = await daily();
    expect(before.purged.hidden_text).toBe(0); // a second run changes nothing
    for (const id of Object.values(appeals)) await d.db.query(`update public.cm_appeals set status = 'upheld', decided_at = now() where id = $1`, [id]);
    expect((await daily()).purged.hidden_text).toBe(3); // decided: the next run wipes them
    expect(await one(d.db, `select (select body is null from public.cm_messages where id = $1) and (select body_text is null from public.cm_posts where id = $2) and (select body is null from public.cm_comments where id = $3)`, [yMsg, yPost, yCom])).toBe(true);
    expect((await daily()).purged.hidden_text).toBe(0);
    // a row under legal hold is kept
    const held = await comment('sol', host);
    await d.call('service', 'cm_mod_act', { p_actor: U(d, 'mingi'), p_space: d.world.space.stay, p_target_type: 'comment', p_target_id: String(held), p_actions: [{ action: 'hide' }], p_rule: 'R1', p_reason: 'No.' }); // the seats decayed by now: the owner acts
    await d.db.query(`update public.cm_comments set legal_hold = true where id = $1`, [held]);
    await d.advance(184 * DAY);
    await daily();
    expect(await one(d.db, `select body is not null from public.cm_comments where id = $1`, [held])).toBe(true);
  });

  it('CM-1b RET: the name, email and ip_hash of a public notice are cleared 365 days after it is closed, not before, not under legal hold', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const day = new Date().toISOString().slice(0, 10);
    const m = ((await d.call('service', 'cm_send', { p_actor: U(d, 'sol'), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('n'), p_nonce: nonce() })) as { message: { id: number } }).message.id;
    const notify = async (hash: string): Promise<void> => { await d.call('service', 'cm_report', { p_actor: null, p_site: 'kpop', p_target_type: 'message', p_target_id: String(m), p_reason: 'illegal', p_notifier: { name: 'A reader', email: 'reader@example.test', explanation: 'It breaks the law.', good_faith: true }, p_ip_hash: hash }); };
    await notify('a'.repeat(64)); await notify('b'.repeat(64));
    await d.db.query(`update public.cm_reports set status = 'dismissed', resolved_at = now() where is_notice`);
    await d.db.query(`update public.cm_reports set legal_hold = true where ip_hash = $1`, ['b'.repeat(64)]);
    await d.advance(364 * DAY);
    await d.call('service', 'cm_daily', { p_day: day });
    await d.advance(2 * DAY);
    const r = (await d.call('service', 'cm_daily', { p_day: day })) as { purged: { reports: number } };
    expect(r.purged.reports).toBe(1);
    expect(await one(d.db, `select notifier ? 'name' or notifier ? 'email' or ip_hash is not null from public.cm_reports where not legal_hold and is_notice`)).toBe(false);
    expect(await one(d.db, `select notifier ->> 'explanation' from public.cm_reports where not legal_hold and is_notice`)).toBe('It breaks the law.');
    expect(await one(d.db, `select notifier ? 'email' and ip_hash is not null from public.cm_reports where legal_hold and is_notice`)).toBe(true);
    expect(((await d.call('service', 'cm_daily', { p_day: day })) as { purged: { reports: number } }).purged.reports).toBe(0); // a second run changes nothing
  });

  it('cm_daily is idempotent: the day is replaced, the numbers are those of the day', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const day = new Date().toISOString().slice(0, 10);
    await d.call('service', 'cm_send', { p_actor: U(d, 'mira'), p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('m'), p_nonce: nonce() });
    const a = (await d.call('service', 'cm_daily', { p_day: day })) as { stats_rows: number };
    const snap = JSON.stringify(await rows(d.db, `select site_id, space_id, day::text, messages, posts, comments, posters, new_members from public.cm_stats_daily order by space_id`));
    const b = (await d.call('service', 'cm_daily', { p_day: day })) as { stats_rows: number };
    expect(b.stats_rows).toBe(a.stats_rows);
    expect(JSON.stringify(await rows(d.db, `select site_id, space_id, day::text, messages, posts, comments, posters, new_members from public.cm_stats_daily order by space_id`))).toEqual(snap);
    const stay = await rows<{ messages: number; posters: number }>(d.db, `select messages, posters from public.cm_stats_daily where space_id = $1 and day = $2`, [d.world.space.stay, day]);
    expect(stay[0]!.messages).toBe(1);
    expect(stay[0]!.posters).toBe(1);
  });

  it('cm_daily recomputes bands on the birthday month, sets and clears trusted, reports quiet windows, archives event rooms, reopens an abandoned seat', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const day = new Date().toISOString().slice(0, 10);
    // band: a 14 year old whose 15th birthday month has come
    await d.db.query(`update public.cm_age set birth_ym = (date_trunc('month', now()) - interval '15 years')::date where user_id = $1`, [U(d, 'kai')]);
    await d.db.query(`update public.cm_profiles set age_band = '13_14' where user_id = $1`, [U(d, 'kai')]);
    // trusted: hanbyul loses it (not enough items), noor gets it
    await d.db.query(`update public.cm_members set joined_at = now() - interval '40 days', active_days = 20, visible_messages = 150 where user_id = $1 and space_id = $2`, [U(d, 'noor'), d.world.space.stay]);
    // an event room that ended 8 days ago
    const ev = (await d.call('service', 'cm_channel_create', { p_actor: U(d, 'dawoon'), p_space: d.world.space.stay, p_kind: 'event', p_slug: 'old-event', p_name: 'Old event', p_starts_at: new Date(Date.now() - 10 * DAY).toISOString(), p_ends_at: new Date(Date.now() - 8 * DAY).toISOString() })) as { channel: { id: number } };
    // an abandoned seat: teo (probation moderator) did nothing for 61 days
    await d.db.query(`update public.cm_members set last_staff_action_at = null, last_seen_at = null, joined_at = now() - interval '61 days' where user_id = $1 and space_id = $2`, [U(d, 'teo'), d.world.space.stay]);
    const r = (await d.call('service', 'cm_daily', { p_day: day })) as { bands_changed: number; trusted_set: number; trusted_cleared: number; events_archived: number; seats_reopened: number; quiet_spaces: Array<{ space_id: number; windows: number }> };
    expect(r.bands_changed).toBeGreaterThanOrEqual(1);
    expect(await one(d.db, `select age_band from public.cm_profiles where user_id = $1`, [U(d, 'kai')])).toBe('15_17');
    expect(r.trusted_set).toBeGreaterThanOrEqual(1);
    expect(await one(d.db, `select trusted_at is not null from public.cm_members where user_id = $1 and space_id = $2`, [U(d, 'noor'), d.world.space.stay])).toBe(true);
    expect(r.trusted_cleared).toBeGreaterThanOrEqual(1); // hanbyul was set trusted by the seed, with 5 messages
    expect(await one(d.db, `select trusted_at is null from public.cm_members where user_id = $1 and space_id = $2`, [U(d, 'hanbyul'), d.world.space.stay])).toBe(true);
    expect(r.events_archived).toBe(1);
    expect(await one(d.db, `select status from public.cm_channels where id = $1`, [ev.channel.id])).toBe('archived');
    expect(r.seats_reopened).toBe(1);
    expect(await one(d.db, `select role from public.cm_members where user_id = $1 and space_id = $2`, [U(d, 'teo'), d.world.space.stay])).toBe('member');
    expect(await d.bell('teo')).toContain('cm_role');
    expect(r.quiet_spaces.map((q) => q.space_id)).toContain(d.world.space.stay); // 5 posters, under 40 items: quiet
  });

  it('cm_daily marks a post indexable only when all the conditions hold, and clears it when one stops', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const day = new Date().toISOString().slice(0, 10);
    const text = Array.from({ length: 320 }, (_, i) => `w${i}`).join(' ');
    const summary = Array.from({ length: 45 }, (_, i) => `s${i}`).join(' ');
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
    await d.db.query(`update public.cm_profiles set age_band = '18p' where user_id = $1`, [U(d, 'mira')]);
    const p = (await d.call('service', 'cm_post_create', { p_actor: U(d, 'mira'), p_space: d.world.space.stay, p_flair: 'Blog', p_title: 'A long and careful blog', p_slug: 'a-long-blog', p_body: doc, p_body_text: text, p_summary: summary, p_search_opt_in: true })) as { post: { id: number } };
    await d.call('service', 'cm_mod_act', { p_actor: U(d, 'dawoon'), p_space: d.world.space.stay, p_target_type: 'post', p_target_id: String(p.post.id), p_actions: [{ action: 'feature' }] });
    const q = (): Promise<unknown> => one(d.db, `select indexable from public.cm_posts where id = $1`, [p.post.id]);
    expect(((await d.call('service', 'cm_daily', { p_day: day })) as { indexable_changed: number[] }).indexable_changed).toEqual([]); // under 7 days
    await d.advance(8 * DAY);
    expect(((await d.call('service', 'cm_daily', { p_day: day })) as { indexable_changed: number[] }).indexable_changed).toEqual([p.post.id]);
    expect(await q()).toBe(true);
    await d.call('service', 'cm_report', { p_actor: U(d, 'noor'), p_site: 'kpop', p_target_type: 'post', p_target_id: String(p.post.id), p_reason: 'lyrics' });
    await d.call('service', 'cm_daily', { p_day: day });
    expect(await q()).toBe(false);
  });

  it('CM-1b REG1: a Team author, a spoiler post and a lyrics flag keep a post out of indexable; an eligible post stays in', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const day = new Date().toISOString().slice(0, 10);
    const text = Array.from({ length: 320 }, (_, i) => `w${i}`).join(' ');
    const summary = Array.from({ length: 45 }, (_, i) => `s${i}`).join(' ');
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
    await d.db.query(`update public.cm_profiles set age_band = '18p' where user_id = $1`, [U(d, 'mira')]);
    const p = (await d.call('service', 'cm_post_create', { p_actor: U(d, 'mira'), p_space: d.world.space.stay, p_flair: 'Blog', p_title: 'A long and careful blog', p_slug: 'a-long-blog-2', p_body: doc, p_body_text: text, p_summary: summary, p_search_opt_in: true })) as { post: { id: number } };
    await d.call('service', 'cm_mod_act', { p_actor: U(d, 'dawoon'), p_space: d.world.space.stay, p_target_type: 'post', p_target_id: String(p.post.id), p_actions: [{ action: 'feature' }] });
    const q = async (): Promise<unknown> => { await d.call('service', 'cm_daily', { p_day: day }); return one(d.db, `select indexable from public.cm_posts where id = $1`, [p.post.id]); };
    await d.advance(8 * DAY);
    expect(await q()).toBe(true); // eligible
    await d.db.query(`update public.cm_posts set site_id = 'anime', spoiler_arc_ord = 3 where id = $1`, [p.post.id]);
    expect(await q()).toBe(false); // a spoiler line in an anime space
    await d.db.query(`update public.cm_posts set site_id = 'kpop', spoiler_arc_ord = null where id = $1`, [p.post.id]);
    expect(await q()).toBe(true);
    await d.db.query(`insert into public.cm_reports (site_id, space_id, target_type, target_id, target_author, snapshot, reason, priority, status) values ('kpop', $1, 'post', $2, $3, '{}'::jsonb, 'lyrics', 3, 'actioned')`, [d.world.space.stay, String(p.post.id), U(d, 'mira')]);
    expect(await q()).toBe(false); // a lyrics flag that was upheld, no open report left
    await d.db.query(`delete from public.cm_reports where target_id = $1`, [String(p.post.id)]);
    expect(await q()).toBe(true);
    await d.db.query(`insert into public.editorial_accounts (user_id, display_name) values ($1, 'Team')`, [U(d, 'mira')]);
    expect(await q()).toBe(false); // written by a Team account
  });

  it('CM-1b: the request board counts the volunteers of a space as the opening does (probation counts, a verified two-step factor is needed)', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    const ready = async (): Promise<number> => ((await d.call('anon', 'cm_request_board', { p_site: 'kpop' })) as { rows: Array<{ group_id: number | null; moderators_ready: number }> }).rows.find((r) => r.group_id === d.world.group['stray-kids'])!.moderators_ready;
    expect(await ready()).toBe(0); // dawoon, lucie and teo (still in probation) are volunteers of the space, none has a verified factor
    await d.setTwoStep('teo', true);
    expect(await ready()).toBe(1); // a volunteer in probation counts once verified
    await d.setTwoStep('lucie', true);
    await d.setTwoStep('dawoon', true);
    expect(await ready()).toBe(3);
  });

  it('a redeemed invite that fills a space in 10 minutes raises the raid guard', async () => {
    const d = await SqlDriver.create(db);
    await seedWorld(d);
    await d.call('service', 'cm_space_set_status', { p_actor: U(d, 'mingi'), p_space: d.world.space.stay, p_status: 'open', p_access: 'invite' });
    const hash = 'ab'.repeat(32);
    await d.call('service', 'cm_invite_create', { p_actor: U(d, 'dawoon'), p_space: d.world.space.stay, p_code_hash: hash, p_max_uses: 100 });
    // the seed already joined 8 fans in the last days; make the 10 joins fall in the last 10 minutes
    await d.db.query(`update public.cm_members set joined_at = now() - interval '2 minutes' where space_id = $1 and status = 'active'`, [d.world.space.stay]);
    const r = (await d.call('service', 'cm_redeem_invite', { p_actor: U(d, 'emi'), p_code_hash: hash })) as { joined: boolean; raid_guard: boolean; effects: { alerts: Array<{ kind: string }>; room_state: unknown[] } };
    expect(r.joined).toBe(true);
    expect(r.raid_guard).toBe(true);
    expect(r.effects.alerts[0]!.kind).toBe('raid');
    expect(await one(d.db, `select slow_temp_new_only from public.cm_channels where id = $1`, [d.world.channel.stay_general])).toBe(true);
    expect(await one(d.db, `select uses from public.cm_invites where code_hash = $1`, [hash])).toBe(1);
    // an expired invite and a space ban on redemption
    await d.call('service', 'cm_invite_create', { p_actor: U(d, 'dawoon'), p_space: d.world.space.stay, p_code_hash: 'cd'.repeat(32), p_max_uses: 5, p_expires_at: new Date(Date.now() - 1000).toISOString() });
    await expect(d.call('service', 'cm_redeem_invite', { p_actor: U(d, 'rin'), p_code_hash: 'cd'.repeat(32) })).rejects.toMatchObject({ code: 'invite_invalid' });
  });
});
