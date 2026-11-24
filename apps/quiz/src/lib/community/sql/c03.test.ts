// COMMUNITY-1 S2 (lane A): C03-posts.sql on PGlite: it applies on C01 and C02, a second run changes nothing, the rollback runs and
// refuses with rows, the Verify lines hold, and the SQL cases of plan 11.15 and 17.14 for posts, comments, hearts and polls pass.

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { CAST, doc, gifRow, nonce, seedWorld, uniqueText } from '../contract-cases';
import { CmError } from '../types';

import { SqlDriver } from './driver';
import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf, rows, sqlExists } from './harness';

import type { PGlite } from '@electric-sql/pglite';

type Driver = SqlDriver;
// Each case seeds a world with RPCs (about a hundred calls): measured 1 to 7 s on a loaded machine.
vi.setConfig({ testTimeout: 90_000, hookTimeout: 120_000 });

const BASE_FILES = ['C01-core.sql', 'C02-chat.sql', 'C06-notifications.sql'] as const;
const DAY = 86400_000;

/** C04 (cm_reports) is written by another lane: a minimal stand-in for the queue rows of holds and flags. */
const REPORTS_STAND_IN = `
create table if not exists public.cm_reports (
  id bigint generated always as identity primary key, site_id text, space_id bigint, target_type text, target_id text, target_author uuid, snapshot jsonb,
  reporter_id uuid, notifier jsonb, reason text, details text, priority smallint, status text default 'open', is_notice boolean default false,
  source text, filter_category text, ip_hash text, assigned_to uuid, resolved_by uuid, resolved_at timestamptz, action_id bigint, legal_hold boolean default false,
  created_at timestamptz default now());
`;

let db: PGlite;
beforeAll(async () => {
  db = await freshDb([...BASE_FILES, 'C03-posts.sql']);
  // C04 is written by another lane: with it the real queue table and the moderation RPCs are used, without it a stand-in table.
  if (sqlExists('C04-safety.sql') && (await failure(db, readSql('C04-safety.sql'))) === null) return;
  await db.exec(REPORTS_STAND_IN);
}, 120_000);

const fresh = async (): Promise<Driver> => {
  const d = await SqlDriver.create(db);
  await seedWorld(d);
  return d;
};
const code = async (p: Promise<unknown>): Promise<string> => {
  try { await p; } catch (e) { if (e instanceof CmError) return e.code; throw e; }
  return 'no error';
};
const post = (d: Driver, who: string, over: Record<string, unknown> = {}): Record<string, unknown> => {
  const t = uniqueText('post');
  return { p_actor: d.world.user[who], p_space: d.world.space.stay, p_flair: 'Discussion', p_title: `A fine title ${t.length}${Math.random().toString(36).slice(2, 6)}`, p_slug: `a-fine-${Math.random().toString(36).slice(2, 8)}`, p_body: doc(t), p_body_text: t, ...over };
};
const mkPost = async (d: Driver, who: string, over: Record<string, unknown> = {}): Promise<number> =>
  ((await d.call('service', 'cm_post_create', post(d, who, over))) as { post: { id: number } }).post.id;
const comment = (d: Driver, who: string, postId: number, over: Record<string, unknown> = {}): Promise<unknown> =>
  d.call('service', 'cm_comment', { p_actor: d.world.user[who], p_post: postId, p_body: uniqueText('c'), ...over });
const cid = (r: unknown): number => (r as { comment: { id: number } }).comment.id;
const LONG = Array.from({ length: 160 }, (_, i) => `word${i}`).join(' ');

describe('C03 file', () => {
  it('a second run changes nothing', async () => {
    const before = await catalogue(db);
    await apply(db, ['C03-posts.sql']);
    expect(await catalogue(db)).toBe(before);
  });

  it('the Verify lines', async () => {
    expect(await one(db, `select count(*)::int from pg_class where relname in ('cm_posts','cm_post_edits','cm_comments','cm_hearts','cm_polls','cm_poll_votes') and relkind = 'r' and relrowsecurity`)).toBe(6);
    expect(await one(db, `select count(*)::int from pg_indexes where tablename = 'cm_posts' and indexdef ilike '%using gin%'`)).toBe(1);
    expect(await one(db, `select count(*)::int from pg_constraint where conname in ('cm_comments_gif_shape','cm_comments_has_content')`)).toBe(2);
    expect(await one(db, `select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cm_post_create','cm_post_edit','cm_post_delete','cm_post_pin','cm_comment','cm_comment_edit','cm_comment_delete','cm_heart','cm_poll_vote','cm_board','cm_get_post','cm_post_comments','cm_comment_children')`)).toBe(13);
    expect(await rows(db, `select has_function_privilege('authenticated', 'public.cm_post_create(uuid,bigint,text,text,text,jsonb,text,text,jsonb,smallint,boolean,jsonb,text,text,integer)', 'execute') as w, has_function_privilege('anon', 'public.cm_board(bigint,text,text,text,text,text,integer)', 'execute') as r`)).toEqual([{ w: false, r: true }]);
    expect(await rows(db, `select count(*)::int as n from pg_proc where pronamespace = 'public'::regnamespace and proname like 'cm\\_c03\\_%' and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute'))`)).toEqual([{ n: 0 }]);
  });

  it('a GIF key outside the list is refused by the constraint (17.5)', async () => {
    const d = await fresh();
    const id = await mkPost(d, 'mira');
    const msg = await failure(db, `insert into public.cm_comments (post_id, space_id, site_id, author_id, gif) values (${id}, ${d.world.space.stay}, 'kpop', '${d.world.user.mira}', '{"p":"klipy","id":"a1","w":200,"h":200,"url":"https://x"}')`);
    expect(msg).toContain('cm_comments_gif_shape');
    expect(await failure(db, `insert into public.cm_comments (post_id, space_id, site_id, author_id, gif) values (${id}, ${d.world.space.stay}, 'kpop', '${d.world.user.mira}', '{"p":"klipy","id":"a1","w":200,"h":200}')`)).toBeNull();
    expect(await failure(db, `insert into public.cm_comments (post_id, space_id, site_id, author_id, status) values (${id}, ${d.world.space.stay}, 'kpop', '${d.world.user.mira}', 'visible')`)).toContain('cm_comments_has_content');
    expect(await failure(db, `insert into public.cm_comments (post_id, space_id, site_id, author_id, gif) values (${id}, ${d.world.space.stay}, 'kpop', '${d.world.user.mira}', '{"removed":true,"p":"klipy","id":"a1"}')`)).toBeNull();
  });

  it('the rollback refuses while rows exist, runs on an empty database, and the file applies again', async () => {
    const d = await fresh();
    await mkPost(d, 'mira');
    const refused = await failure(db, readSql(rollbackOf('C03-posts.sql')));
    expect(refused).toContain('rollback refused');
    const other = await freshDb([...BASE_FILES, 'C03-posts.sql']);
    expect(await failure(other, readSql(rollbackOf('C03-posts.sql')))).toBeNull();
    expect(await one(other, `select count(*)::int from pg_class where relname like 'cm\\_post%' or relname in ('cm_comments','cm_hearts','cm_polls')`)).toBe(0);
    expect(await one(other, `select count(*)::int from pg_proc where proname in ('cm_post_create','cm_comment','cm_board') or proname like 'cm\\_c03\\_%'`)).toBe(0);
    expect(await failure(other, readSql(rollbackOf('C03-posts.sql')))).toBeNull();
    await apply(other, ['C03-posts.sql']);
    expect(await one(other, `select count(*)::int from pg_class where relname = 'cm_posts'`)).toBe(1);
  });
});

describe('C03 posts', () => {
  it('flair, title, Meta, Blog length, summary, spoiler arc and cover are checked in the fake store order', async () => {
    const d = await fresh();
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_flair: 'Nonsense' })))).toBe('flair_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_title: 'short' })))).toBe('title_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_flair: 'Meta' })))).toBe('forbidden');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_flair: 'Blog' })))).toBe('blog_too_short');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_slug: 'Bad Slug' })))).toBe('body_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_summary: 'x'.repeat(601) })))).toBe('too_long');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_spoiler_arc_ord: 3 })))).toBe('spoiler_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_cover: { kind: 'library', photo_id: 0 } })))).toBe('cover_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'rin')))).toBe('not_member');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mingi', { p_space: d.world.space.hub })))).toBe('space_not_open');
    const ok = (await d.call('service', 'cm_post_create', post(d, 'mira', { p_flair: 'Blog', p_body: doc(LONG), p_body_text: LONG, p_cover: { kind: 'generated' } }))) as { held: boolean; post: { status: string; flair: string; hearted: boolean; author: { handle: string } } };
    expect([ok.held, ok.post.status, ok.post.flair, ok.post.hearted, ok.post.author.handle]).toEqual([false, 'visible', 'Blog', false, 'mira_reads']);
    const staffMeta = (await d.call('service', 'cm_post_create', post(d, 'lucie', { p_flair: 'Meta' }))) as { post: { flair: string } };
    expect(staffMeta.post.flair).toBe('Meta');
  });

  it('the daily cap is 3 for a member and staff have none', async () => {
    const d = await fresh();
    for (let i = 0; i < 3; i++) await mkPost(d, 'mira');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira')))).toBe('rate_limited');
    for (let i = 0; i < 5; i++) await mkPost(d, 'lucie');
  });

  it('a post of a young account or of a fan with no play is held, for its author only, and queued', async () => {
    const d = await fresh();
    await d.setAccountAge('noor', 3600_000);
    const r = (await d.call('service', 'cm_post_create', post(d, 'noor'))) as { held: boolean; post: { id: number; status: string; held_for_viewer: boolean } };
    expect([r.held, r.post.status, r.post.held_for_viewer]).toEqual([true, 'held', true]);
    const q = await rows<{ reason: string; priority: number; source: string; filter_category: string | null; target_id: string }>(db, 'select reason, priority, source, filter_category, target_id from public.cm_reports');
    expect(q).toEqual([{ reason: 'other', priority: 2, source: 'filter', filter_category: null, target_id: String(r.post.id) }]);
    const anon = (await d.call('anon', 'cm_board', { p_space: d.world.space.stay })) as { posts: Array<{ id: number }> };
    expect(anon.posts.some((p) => p.id === r.post.id)).toBe(false);
    const own = (await d.call('noor', 'cm_board', { p_space: d.world.space.stay })) as { posts: Array<{ id: number; held_for_viewer: boolean }> };
    expect(own.posts.find((p) => p.id === r.post.id)?.held_for_viewer).toBe(true);
    const other = (await d.call('mira', 'cm_board', { p_space: d.world.space.stay })) as { posts: Array<{ id: number }> };
    expect(other.posts.some((p) => p.id === r.post.id)).toBe(false);
    expect(await d.call('anon', 'cm_get_post', { p_post: r.post.id })).toBeNull();
    expect(await d.call('mira', 'cm_get_post', { p_post: r.post.id })).toBeNull();
    expect(((await d.call('noor', 'cm_get_post', { p_post: r.post.id })) as { id: number }).id).toBe(r.post.id);
    // a filter hold makes a queue row with its category; a flag does too
    await d.call('service', 'cm_post_create', post(d, 'sol', { p_hold: 'sasaeng' }));
    await d.call('service', 'cm_post_create', post(d, 'yuna', { p_flag: 'lyrics' }));
    const cats = await rows<{ filter_category: string; priority: number }>(db, 'select filter_category, priority from public.cm_reports where filter_category is not null order by id');
    expect(cats).toEqual([{ filter_category: 'sasaeng', priority: 0 }, { filter_category: 'lyrics', priority: 3 }]);
  });

  it('a GIF block: 3 at most, the size of the media row, no extra attribute, a new member is locked', async () => {
    const d = await fresh();
    await d.call('service', 'cm_gif_media_upsert', { p_rows: ['a1', 'a2', 'a3', 'a4'].map((id) => gifRow(id, { resolved_at: new Date().toISOString() })) });
    const gif = (id: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({ p: 'fixture', id, w: 480, h: 270, ...over });
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_body: doc('four', ['a1', 'a2', 'a3', 'a4'].map((i) => gif(i))) })))).toBe('gif_limit');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_body: doc('size', [gif('a1', { w: 100, h: 100 })]) })))).toBe('gif_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_body: doc('url', [gif('a1', { src: 'https://x' })]) })))).toBe('gif_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_body: { type: 'doc', content: [{ type: 'bullet_list', content: [{ type: 'gif', attrs: gif('a1') }] }] } })))).toBe('body_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_body: { type: 'nope' } })))).toBe('body_invalid');
    const ok = await d.call('service', 'cm_post_create', post(d, 'mira', { p_body: doc('three', ['a1', 'a2', 'a3'].map((i) => gif(i))) }));
    expect(ok).toBeTruthy();
    expect(await one(db, `select sent_count::int from public.cm_gif_media where gif_id = 'a1'`)).toBe(1);
    await d.call('service', 'cm_onboard', { p_actor: d.world.user.jae, p_birth_ym: CAST.jae!.born, p_rules_version: 1 });
    await d.stamp('jae', 'kpop');
    await d.call('service', 'cm_join', { p_actor: d.world.user.jae, p_space: d.world.space.stay });
    expect(await code(d.call('service', 'cm_post_create', post(d, 'jae', { p_body: doc('new', [gif('a1')]) })))).toBe('gif_locked');
  });

  it('edit keeps the history, delete leaves a tombstone, pin stops at 3 and needs a moderator', async () => {
    const d = await fresh();
    const id = await mkPost(d, 'mira');
    expect(await code(d.call('service', 'cm_post_edit', { p_actor: d.world.user.sol, p_post: id, p_title: 'Another title', p_body: doc('x'), p_body_text: 'x' }))).toBe('not_author');
    const e = (await d.call('service', 'cm_post_edit', { p_actor: d.world.user.mira, p_post: id, p_title: 'An edited title', p_body: doc('new text'), p_body_text: 'new text', p_search_opt_in: true })) as { post: { title: string; edited_at: string | null; search_opt_in: boolean } };
    expect([e.post.title, e.post.edited_at !== null, e.post.search_opt_in]).toEqual(['An edited title', true, true]);
    expect(await one(db, `select count(*)::int from public.cm_post_edits where post_id = ${id}`)).toBe(1);
    expect(await code(d.call('service', 'cm_post_pin', { p_actor: d.world.user.mira, p_post: id, p_on: true }))).toBe('forbidden');
    const ids = [id, await mkPost(d, 'lucie'), await mkPost(d, 'lucie'), await mkPost(d, 'lucie')];
    for (const p of ids.slice(0, 3)) await d.call('service', 'cm_post_pin', { p_actor: d.world.user.lucie, p_post: p, p_on: true });
    expect(await code(d.call('service', 'cm_post_pin', { p_actor: d.world.user.lucie, p_post: ids[3], p_on: true }))).toBe('limit_reached');
    const list = (await d.call('anon', 'cm_board', { p_space: d.world.space.stay })) as { posts: Array<{ id: number; pinned: boolean }> };
    expect(list.posts.slice(0, 3).every((p) => p.pinned)).toBe(true);
    expect(await code(d.call('service', 'cm_post_delete', { p_actor: d.world.user.sol, p_post: id }))).toBe('not_author');
    await d.call('service', 'cm_post_delete', { p_actor: d.world.user.mira, p_post: id });
    const gone = (await d.call('anon', 'cm_get_post', { p_post: id })) as { status: string; body: unknown; title: string };
    expect([gone.status, gone.body, gone.title]).toEqual(['deleted', null, '']);
    expect(await code(d.call('service', 'cm_post_delete', { p_actor: d.world.user.mira, p_post: id }))).toBe('not_found');
  });

  it('board sorts, filters, searches and pages with a cursor', async () => {
    const d = await fresh();
    const a = await mkPost(d, 'lucie', { p_title: 'Alpha title here', p_body_text: 'findme words' });
    await d.advance(2000);
    const b = await mkPost(d, 'lucie', { p_flair: 'Question', p_title: 'Bravo title here' });
    await d.advance(2000);
    const c = await mkPost(d, 'lucie', { p_title: 'Charlie title here' });
    await d.call('service', 'cm_heart', { p_actor: d.world.user.mira, p_target_type: 'post', p_target_id: a, p_on: true });
    const ids = async (args: Record<string, unknown>): Promise<number[]> => ((await d.call('anon', 'cm_board', { p_space: d.world.space.stay, ...args })) as { posts: Array<{ id: number }> }).posts.map((p) => p.id);
    expect(await ids({})).toEqual([c, b, a]);
    expect(await ids({ p_sort: 'top', p_window: 'week' })).toEqual([a, c, b]);
    expect(await ids({ p_sort: 'hot' })).toEqual([a, c, b]);
    expect(await ids({ p_flair: 'Question' })).toEqual([b]);
    expect(await ids({ p_q: 'FINDME' })).toEqual([a]);
    const p1 = (await d.call('anon', 'cm_board', { p_space: d.world.space.stay, p_limit: 2 })) as { posts: unknown[]; next_cursor: string | null };
    expect([p1.posts.length, p1.next_cursor]).toEqual([2, '2']);
    const p2 = (await d.call('anon', 'cm_board', { p_space: d.world.space.stay, p_limit: 2, p_cursor: '2' })) as { posts: unknown[]; next_cursor: string | null };
    expect([p2.posts.length, p2.next_cursor]).toEqual([1, null]);
    expect(await code(d.call('anon', 'cm_board', { p_space: 99999 }))).toBe('space_not_found');
  });
});

describe('C03 polls', () => {
  const closes = (d: Driver, days: number): string => new Date(d.now() + days * DAY).toISOString();

  it('polls are for trusted members, are checked, and show results from 5 votes', async () => {
    const d = await fresh();
    expect(await code(d.call('service', 'cm_post_create', post(d, 'mira', { p_poll: { options: ['A', 'B'], closes_at: closes(d, 2) } })))).toBe('poll_locked');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'hanbyul', { p_poll: { options: ['A'], closes_at: closes(d, 2) } })))).toBe('poll_invalid');
    expect(await code(d.call('service', 'cm_post_create', post(d, 'hanbyul', { p_poll: { options: ['A', 'B'], closes_at: closes(d, 9) } })))).toBe('poll_invalid');
    const p = (await d.call('service', 'cm_post_create', post(d, 'hanbyul', { p_poll: { options: ['Era one', 'Era two'], closes_at: closes(d, 2) } }))) as { post: { poll: { id: number } } };
    const pid = p.post.poll.id;
    expect(await code(d.call('service', 'cm_post_create', post(d, 'hanbyul', { p_poll: { options: ['A', 'B'], closes_at: closes(d, 2) } })))).toBe('rate_limited');
    const vote = (who: string, o: number): Promise<unknown> => d.call('service', 'cm_poll_vote', { p_actor: d.world.user[who], p_poll: pid, p_option_id: o });
    const first = (await vote('mira', 1)) as { poll: { voted: boolean; results: unknown } };
    expect([first.poll.voted, first.poll.results]).toEqual([true, null]);
    expect(await code(vote('mira', 2))).toBe('already_voted');
    expect(await code(vote('sol', 9))).toBe('option_invalid');
    expect(await code(vote('rin', 1))).toBe('not_member');
    for (const k of ['sol', 'yuna', 'noor']) await vote(k, 1);
    const last = (await vote('pablo', 1)) as { poll: { total_votes: number; results: Array<{ id: number; votes: number; percent: number }> } };
    expect([last.poll.total_votes, last.poll.results[0]]).toEqual([5, { id: 1, votes: 5, percent: 100 }]);
    const guest = (await d.call('anon', 'cm_get_post', { p_post: (p.post as unknown as { id: number }).id })) as { poll: { results: unknown; voted: boolean } };
    expect([guest.poll.voted, guest.poll.results]).toEqual([false, null]);
    await d.advance(3 * DAY);
    expect(await code(vote('kai', 1))).toBe('poll_closed');
    const closed = (await d.call('anon', 'cm_get_post', { p_post: (p.post as unknown as { id: number }).id })) as { poll: { closed: boolean; results: unknown[] } };
    expect([closed.poll.closed, closed.poll.results.length]).toEqual([true, 2]);
  });
});

describe('C03 comments and hearts', () => {
  it('3 visible levels, a reply to level 3 attaches to level 3, notifications once each (correction 8)', async () => {
    const d = await fresh();
    const pid = await mkPost(d, 'mira');
    const c1 = cid(await comment(d, 'sol', pid, { p_body: 'level one' }));
    const c2 = cid(await comment(d, 'yuna', pid, { p_parent: c1, p_body: 'level two' }));
    const c3 = cid(await comment(d, 'noor', pid, { p_parent: c2, p_body: 'level three' }));
    const c4r = (await comment(d, 'pablo', pid, { p_parent: c3, p_body: 'replying to noor' })) as { comment: { depth: number; parent_id: number; reply_to: { handle: string } }; post_comment_count: number; effects: { pings: Array<{ type: string }> } };
    expect([c4r.comment.depth, c4r.comment.parent_id, c4r.comment.reply_to.handle, c4r.post_comment_count, c4r.effects.pings.map((x) => x.type)]).toEqual([2, c2, 'noor_once', 4, ['cm_reply']]);
    expect(await d.bell('mira')).toEqual(['cm_comment']);
    expect(await d.bell('sol')).toEqual(['cm_reply']);
    expect(await d.bell('noor')).toEqual(['cm_reply']);
    const tree = (await d.call('anon', 'cm_post_comments', { p_post: pid })) as { total: number; comments: Array<{ id: number; children: Array<{ children: Array<{ depth: number }> }> }> };
    expect([tree.total, tree.comments.length, tree.comments[0]!.children[0]!.children.map((x) => x.depth)]).toEqual([4, 1, [2, 2]]);
    expect(await code(comment(d, 'rin', pid))).toBe('not_member');
    expect(await code(comment(d, 'sol', pid, { p_parent: 99999 }))).toBe('reply_invalid');
    expect(await code(comment(d, 'sol', pid, { p_body: ' ' }))).toBe('body_invalid');
    expect(await code(comment(d, 'sol', pid, { p_body: 'x'.repeat(2001) }))).toBe('too_long');
  });

  it('mentions notify once, never the actor; more than the tier allows is refused', async () => {
    const d = await fresh();
    const pid = await mkPost(d, 'mira');
    const m = (k: string, i: number): { user_id: string; handle: string; start: number; end: number } => ({ user_id: d.world.user[k]!, handle: k, start: i, end: i + 1 });
    const r = (await comment(d, 'sol', pid, { p_entities: { mentions: [m('hanbyul', 0), m('sol', 1)], spoilers: [], links: [] } })) as { effects: { pings: Array<{ type: string; user_id: string }> } };
    expect(r.effects.pings.map((x) => x.type).sort()).toEqual(['cm_comment', 'cm_mention']);
    expect(await code(comment(d, 'yuna', pid, { p_entities: { mentions: ['hanbyul', 'sol', 'noor', 'mira'].map(m), spoilers: [], links: [] } }))).toBe('mention_limit');
  });

  it('edit within an hour, delete leaves a tombstone, a locked or hidden target is refused', async () => {
    const d = await fresh();
    const pid = await mkPost(d, 'mira');
    const c = cid(await comment(d, 'sol', pid, { p_body: 'first' }));
    expect(await code(d.call('service', 'cm_comment_edit', { p_actor: d.world.user.yuna, p_comment: c, p_body: 'x' }))).toBe('not_author');
    const e = (await d.call('service', 'cm_comment_edit', { p_actor: d.world.user.sol, p_comment: c, p_body: 'edited' })) as { comment: { body: string; edited_at: string | null } };
    expect([e.comment.body, e.comment.edited_at !== null]).toEqual(['edited', true]);
    await d.advance(61 * 60_000);
    expect(await code(d.call('service', 'cm_comment_edit', { p_actor: d.world.user.sol, p_comment: c, p_body: 'late' }))).toBe('edit_window');
    await d.call('service', 'cm_comment_delete', { p_actor: d.world.user.sol, p_comment: c });
    const t = (await d.call('anon', 'cm_post_comments', { p_post: pid })) as { comments: Array<{ status: string; body: string | null; author: unknown }>; total: number };
    expect([t.comments[0]!.status, t.comments[0]!.body, t.comments[0]!.author, t.total]).toEqual(['deleted', null, null, 0]);
    expect(await code(d.call('service', 'cm_comment_delete', { p_actor: d.world.user.sol, p_comment: c }))).toBe('not_found');
    await db.exec(`update public.cm_posts set locked_at = now() where id = ${pid}`);
    expect(await code(comment(d, 'yuna', pid))).toBe('post_locked');
  });

  it('a held comment is its author\'s alone and sends no notification', async () => {
    const d = await fresh();
    const pid = await mkPost(d, 'mira');
    const h = (await comment(d, 'sol', pid, { p_body: 'held one', p_hold: 'private_life' })) as { held: boolean; comment: { id: number; status: string } };
    expect([h.held, h.comment.status]).toEqual([true, 'held']);
    const seen = async (who: string): Promise<number> => ((await d.call(who, 'cm_post_comments', { p_post: pid })) as { comments: unknown[] }).comments.length;
    expect([await seen('sol'), await seen('yuna')]).toEqual([1, 0]);
    expect(await d.bell('mira')).toEqual([]);
    expect(((await d.call('anon', 'cm_get_post', { p_post: pid })) as { comment_count: number }).comment_count).toBe(0);
  });

  it('hearts: one per fan, counts follow, the hot score follows, a stranger cannot heart', async () => {
    const d = await fresh();
    const pid = await mkPost(d, 'mira');
    const c = cid(await comment(d, 'sol', pid, { p_body: 'first' }));
    const heart = (who: string, type: string, id: number, on = true): Promise<unknown> => d.call('service', 'cm_heart', { p_actor: d.world.user[who], p_target_type: type, p_target_id: id, p_on: on });
    expect(((await heart('yuna', 'post', pid)) as { count: number }).count).toBe(1);
    expect(((await heart('yuna', 'post', pid)) as { count: number }).count).toBe(1);
    expect(((await heart('noor', 'comment', c)) as { count: number }).count).toBe(1);
    expect(await code(heart('rin', 'post', pid))).toBe('not_member');
    expect(await code(heart('yuna', 'post', 99999))).toBe('not_found');
    const hot = await one<number>(db, `select hot_score from public.cm_posts where id = ${pid}`);
    expect(hot).toBeGreaterThan(2.9);
    expect(((await heart('yuna', 'post', pid, false)) as { count: number; hearted: boolean }).count).toBe(0);
    const card = (await d.call('yuna', 'cm_get_post', { p_post: pid })) as { hearted: boolean; heart_count: number };
    expect([card.hearted, card.heart_count]).toEqual([false, 0]);
    expect(await one(db, `select count(*)::int from public.cm_hearts where user_id = '${d.world.user.yuna}'`)).toBe(0);
  });

  it('children beyond the 3 inline ones come from cm_comment_children', async () => {
    const d = await fresh();
    const pid = await mkPost(d, 'mira');
    const top = cid(await comment(d, 'sol', pid, { p_body: 'top' }));
    for (let i = 0; i < 5; i++) { await comment(d, 'lucie', pid, { p_parent: top, p_body: uniqueText('kid') }); await d.advance(1000); }
    const tree = (await d.call('anon', 'cm_post_comments', { p_post: pid })) as { comments: Array<{ children: unknown[]; more_children: number }> };
    expect([tree.comments[0]!.children.length, tree.comments[0]!.more_children]).toEqual([3, 2]);
    const more = (await d.call('anon', 'cm_comment_children', { p_parent: top })) as { comments: unknown[]; next_cursor: string | null };
    expect([more.comments.length, more.next_cursor]).toEqual([2, null]);
    const page = (await d.call('anon', 'cm_comment_children', { p_parent: top, p_cursor: '0', p_limit: 2 })) as { comments: unknown[]; next_cursor: string | null };
    expect([page.comments.length, page.next_cursor]).toEqual([2, '2']);
  });
});

describe('C03 grants and the preamble', () => {
  // The minimal arguments of each write RPC (the preamble and the grant come before any other check).
  const WRITES: Array<[string, Record<string, unknown>]> = [
    ['cm_post_create', { p_space: 1, p_flair: 'Discussion', p_title: 'A fine title', p_slug: 'a-fine-title', p_body: { type: 'doc', content: [] }, p_body_text: 'x' }],
    ['cm_post_edit', { p_post: 1, p_title: 'A fine title', p_body: { type: 'doc', content: [] }, p_body_text: 'x' }],
    ['cm_post_delete', { p_post: 1 }], ['cm_post_pin', { p_post: 1, p_on: true }], ['cm_comment', { p_post: 1 }], ['cm_comment_edit', { p_comment: 1, p_body: 'x' }],
    ['cm_comment_delete', { p_comment: 1 }], ['cm_heart', { p_target_type: 'post', p_target_id: 1, p_on: true }], ['cm_poll_vote', { p_poll: 1, p_option_id: 1 }],
  ];

  it('each Team account is refused by every write RPC', async () => {
    const d = await fresh();
    for (const [name, args] of WRITES) {
      expect(await code(d.call('service', name as never, { p_actor: d.world.user.team, ...args })), name).toBe('team_account');
    }
  });

  it('anon and authenticated cannot execute a write RPC, but read RPCs answer them', async () => {
    const d = await fresh();
    const id = await mkPost(d, 'mira');
    for (const who of ['anon', 'mira']) {
      for (const [name, args] of WRITES) expect(await code(d.call(who, name as never, { p_actor: d.world.user.mira, ...args })), `${who} ${name}`).toBe('permission_denied');
    }
    expect(await code(d.call('anon', 'cm_get_post', { p_post: id }))).toBe('no error');
    expect(await code(d.call('mira', 'cm_board', { p_space: d.world.space.stay }))).toBe('no error');
    expect(await code(d.call('service', 'cm_board', { p_space: d.world.space.stay }))).toBe('no error');
  });

  it('a muted fan cannot post, comment or heart (needs C04 for the mute)', async () => {
    if (!(await one<boolean>(db, `select to_regproc('public.cm_mod_act') is not null`))) return;
    const d = await fresh();
    const pid = await mkPost(d, 'lucie');
    await d.call('service', 'cm_mod_act', { p_actor: d.world.user.lucie, p_space: d.world.space.stay, p_target_type: 'member', p_target_id: d.world.user.sol, p_actions: [{ action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' });
    expect(await code(d.call('service', 'cm_post_create', post(d, 'sol')))).toBe('muted');
    expect(await code(comment(d, 'sol', pid))).toBe('muted');
    expect(await code(d.call('service', 'cm_heart', { p_actor: d.world.user.sol, p_target_type: 'post', p_target_id: pid, p_on: true }))).toBe('muted');
    expect(nonce()).toBeTruthy();
  });
});

