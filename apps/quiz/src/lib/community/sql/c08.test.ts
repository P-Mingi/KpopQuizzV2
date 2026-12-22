// C08 (legacy import): v12 community threads and blogs become posts, their comments become comments, a second run changes nothing.
// The stand-ins of verse_threads, verse_essays and verse_discussions carry the columns of 144, 135, 133 and v12-community-posts.sql.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { seedWorld } from '../contract-cases';

import { SqlDriver } from './driver';
import { failure, freshDb, one, readSql, rollbackOf, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const FILE = 'C08-legacy-import.sql';
// AUTOMOD-1 (MOD10): C08 needs AM01 (cm_legacy_screen) and imports only what has a screen verdict, so the stand-in is screened below.
const FILES = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'AM01-automod.sql'];
/** Every legacy row of the stand-in gets the verdict pass, as the screening run would give a clean text (the older expectations below hold unchanged). */
const SCREEN_ALL_PASS = `insert into public.cm_legacy_screen (source_table, source_id, verdict) select 'verse_threads', id::text, 'pass' from public.verse_threads
  union all select 'verse_essays', id::text, 'pass' from public.verse_essays union all select 'verse_discussions', id::text, 'pass' from public.verse_discussions`;
const LEGACY = `
create table public.verse_threads (id bigserial primary key, group_id integer not null references public.groups(id), slug text not null, title text not null, created_by uuid,
  entity_type text, entity_id text, status text not null default 'visible', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), origin text, cover jsonb);
create table public.verse_essays (id serial primary key, group_id integer not null references public.groups(id), author uuid not null, title text not null, slug text,
  content jsonb not null default '{}'::jsonb, status text not null default 'draft', featured_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), origin text);
create table public.verse_discussions (id serial primary key, entity_type text not null default 'thread', entity_id text not null default '', author uuid not null, body text not null,
  parent_id integer references public.verse_discussions(id) on delete cascade, status text not null default 'visible', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), thread_id bigint);
`;
let db: PGlite;
let d: SqlDriver;

async function seedLegacy(): Promise<void> {
  const U = d.world.user;
  const G = d.world.group;
  await d.db.exec(LEGACY);
  const t = async (group: number, title: string, by: string | null, status = 'visible', origin: string | null = 'community'): Promise<number> =>
    one<number>(d.db, `insert into public.verse_threads (group_id, slug, title, created_by, status, origin, created_at) values ($1, lower(replace($2, ' ', '-')) , $2, $3, $4, $5, now() - interval '30 days') returning id`, [group, title, by, status, origin]);
  const disc = async (thread: number, by: string, body: string, parent: number | null, status = 'visible'): Promise<number> =>
    one<number>(d.db, `insert into public.verse_discussions (entity_type, entity_id, thread_id, author, body, parent_id, status, created_at) values ('thread', $1::text, $6::bigint, $2, $3, $4, $5, now() - interval '20 days') returning id`, [String(thread), by, body, parent, status, thread]);
  const t1 = await t(G['stray-kids'], 'Why this era is the best', U.mira!);
  const first = await disc(t1, U.mira!, 'First line of the thread\nSecond line', null);
  const c1 = await disc(t1, U.sol!, 'sol answers the first comment', first);
  const c2 = await disc(t1, U.yuna!, 'yuna answers sol', c1);
  const c3 = await disc(t1, U.noor!, 'noor answers yuna', c2);
  await disc(t1, U.pablo!, 'pablo answers noor (level four)', c3);
  await disc(t1, U.kai!, 'a hidden one', null, 'hidden');
  await t(G['stray-kids'], 'Hidden thread', U.mira!, 'hidden');
  await t(G['stray-kids'], 'Not from the community', U.mira!, 'visible', null);
  await t(G.bts, 'Hi', U.sol!); // no BTS space: the Lounge; title padded
  await t(G['stray-kids'], 'x'.repeat(150), '99999999-0000-4000-8000-000000000099'); // a deleted author, a long title
  await t(G['stray-kids'], 'Thread by the Team', U.team!); // security review F9: a Team author, a platform-banned author and an under-15 author are not imported
  await t(G['stray-kids'], 'Thread by a banned one', U.banned!);
  await t(G['stray-kids'], 'Thread by a child', U.bean!);
  const e = await one<number>(d.db, `insert into public.verse_essays (group_id, author, title, slug, content, status, origin, featured_at, created_at) values ($1, $2, 'A blog about the stage', 'a-blog', $3::jsonb, 'featured', 'community', now(), now() - interval '10 days') returning id`,
    [G['stray-kids'], U.mira, JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Five words in the blog' }] }] })]);
  await d.db.query(`insert into public.verse_discussions (entity_type, entity_id, author, body, status) values ('essay', $1, $2, 'comment on the blog', 'visible')`, [String(e), U.sol]);
  await d.db.query(`insert into public.verse_essays (group_id, author, title, content, status, origin) values ($1, $2, 'A draft blog', '{}', 'draft', 'community')`, [G['stray-kids'], U.mira]);
  await d.db.query(`insert into public.verse_essays (group_id, author, title, content, status, origin) values ($1, $2, 'An anime blog here', '{"type":"doc","content":[]}', 'featured', 'community')`, [G['anime-mix'], U.emi]);
}

beforeAll(async () => {
  db = await freshDb(FILES);
  d = await SqlDriver.create(db);
  await seedWorld(d);
  await seedLegacy();
  await d.db.exec(SCREEN_ALL_PASS);
  await d.call('service', 'cm_daily_thread', { p_site: 'kpop', p_quiz: 'q1', p_day: '2026-11-24' });
  await d.db.exec(`update public.cm_spaces set status = 'closed' where id = ${d.world.space.anime}`); // the anime blog has nowhere to go
});

describe('C08 legacy import (every row screened pass)', () => {
  it('imports the eligible threads and blogs with their comments; a second run changes nothing', async () => {
    const legacyBefore = JSON.stringify(await rows(d.db, `select * from public.verse_threads order by id`)) + JSON.stringify(await rows(d.db, `select * from public.verse_discussions order by id`));
    await d.db.exec(readSql(FILE));
    const posts = await rows<{ legacy_ref: string; flair: string; title: string; space_id: number; author_id: string | null; status: string; comment_count: number; word_count: number }>(d.db,
      `select legacy_ref, flair, title, space_id, author_id, status, comment_count, word_count from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%' order by id`);
    expect(posts.length).toBe(4); // 3 threads (the stay one, the bts one that goes to the Lounge, the long-title one) and 1 blog; the anime blog is skipped, the hidden thread, the draft and the plain thread are never eligible
    expect(posts.filter((p) => p.flair === 'Blog').length).toBe(1);
    const T = d.world.space;
    const bts = posts.find((p) => p.title === 'Hi (fan post)')!;
    expect(bts.space_id).toBe(T.lounge); // no BTS space: the Lounge
    expect(posts.find((p) => p.title.length === 120)).toBeTruthy();
    expect(posts.find((p) => p.title.length === 120)!.author_id).toBeNull();
    const first = posts.find((p) => p.title === 'Why this era is the best')!;
    expect([first.space_id, first.flair, first.status, first.comment_count]).toEqual([T.stay, 'Discussion', 'visible', 4]);
    // the first comment of the author is the text, the others are comments, with the 3 visible levels
    expect(await one(d.db, `select body_text from public.cm_posts where title = 'Why this era is the best'`)).toBe('First line of the thread\nSecond line');
    const cm = await rows<{ body: string; depth: number; parent: string | null }>(d.db, `select c.body, c.depth, (select p.body from public.cm_comments p where p.id = c.parent_id) as parent from public.cm_comments c join public.cm_posts p on p.id = c.post_id where p.legacy_ref like 'thread:%' order by c.id`);
    expect(cm).toEqual([
      { body: 'sol answers the first comment', depth: 0, parent: null },
      { body: 'yuna answers sol', depth: 1, parent: 'sol answers the first comment' },
      { body: 'noor answers yuna', depth: 2, parent: 'yuna answers sol' },
      { body: 'pablo answers noor (level four)', depth: 2, parent: 'yuna answers sol' }]);
    expect(await one(d.db, `select count(*) from public.cm_comments where body = 'comment on the blog'`)).toBe(1);
    expect(await one(d.db, `select (body -> 'content' -> 0 -> 'content' -> 0 ->> 'text') from public.cm_posts where flair = 'Blog' and legacy_ref like 'blog:%'`)).toBe('Five words in the blog');
    expect(await one(d.db, `select word_count from public.cm_posts where flair = 'Blog' and legacy_ref like 'blog:%'`)).toBe(5);
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'daily:%'`)).toBe(1);
    const snap = JSON.stringify(await rows(d.db, `select id, legacy_ref, comment_count from public.cm_posts order by id`)) + await one(d.db, `select count(*) from public.cm_comments`);
    await d.db.exec(readSql(FILE));
    expect(JSON.stringify(await rows(d.db, `select id, legacy_ref, comment_count from public.cm_posts order by id`)) + await one(d.db, `select count(*) from public.cm_comments`)).toEqual(snap);
    expect(JSON.stringify(await rows(d.db, `select * from public.verse_threads order by id`)) + JSON.stringify(await rows(d.db, `select * from public.verse_discussions order by id`))).toEqual(legacyBefore);
    // the dry-run number of the header against what was imported (minus the skipped one)
    const eligible = await one<number>(d.db, `select (select count(*) from public.verse_threads where origin = 'community' and status = 'visible') + (select count(*) from public.verse_essays where origin = 'community' and status = 'featured')`);
    expect(eligible).toBe(8); // 4 imported + 1 skipped (the anime blog) + 3 refused authors (Team, banned, under 15)
  });

  it('the rollback deletes exactly the imported posts', async () => {
    await d.db.exec(readSql(rollbackOf(FILE)));
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%'`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'daily:%'`)).toBe(1);
    expect(await one(d.db, `select count(*) from public.cm_comments`)).toBe(0);
    await d.db.exec(readSql(rollbackOf(FILE)));
    await d.db.exec(readSql(FILE));
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%'`)).toBe(4);
  });

  it('refuses without the legacy tables, the origin columns, or a space', async () => {
    expect(await failure(await freshDb(FILES), readSql(FILE))).toMatch(/v12 community tables are missing/);
    const d2 = await freshDb(FILES);
    await d2.exec(LEGACY);
    expect(await failure(d2, readSql(FILE))).toMatch(/no space exists yet/);
    const d3 = await freshDb(FILES);
    await d3.exec(LEGACY.replaceAll(', origin text', '').replace(', cover jsonb', ''));
    expect(await failure(d3, readSql(FILE))).toMatch(/origin is missing/);
  });

  it('skips the threads of a Team, a platform-banned and an under-15 author', async () => {
    await d.db.exec(readSql(FILE));
    for (const title of ['Thread by the Team', 'Thread by a banned one', 'Thread by a child']) {
      expect(await one(d.db, `select count(*) from public.cm_posts where title like $1`, [`${title}%`]), title).toBe(0);
    }
  });
});

describe('C08 legacy import with the screen (AUTOMOD-1 MOD10)', () => {
  const screen = (table: string, id: number | string, verdict: string, category: string | null = null): Promise<unknown> =>
    d.db.query(`insert into public.cm_legacy_screen (source_table, source_id, verdict, category) values ($1, $2, $3, $4) on conflict (source_table, source_id) do update set verdict = excluded.verdict, category = excluded.category`, [table, String(id), verdict, category]);
  const idOf = (table: string, col: string, val: string): Promise<number> => one<number>(d.db, `select id from public.${table} where ${col} = $1`, [val]);
  const discOf = (body: string): Promise<number> => idOf('verse_discussions', 'body', body);
  const post = (ref: string): Promise<Array<Record<string, unknown>>> => rows(d.db, `select status, comment_count from public.cm_posts where legacy_ref = $1`, [ref]);
  const queue = (type: string, id: number | string): Promise<Array<Record<string, unknown>>> => rows(d.db, `select reason, priority, legal_hold, source, filter_category, status from public.cm_reports where target_type = $1 and target_id = $2`, [type, String(id)]);
  let t1 = 0; let hi = 0; let long = 0; let blog = 0; let t3 = 0; let t4 = 0;

  beforeAll(async () => {
    db = await freshDb(FILES);
    d = await SqlDriver.create(db);
    await seedWorld(d);
    await seedLegacy();
    const U = d.world.user;
    const G = d.world.group;
    // two more threads: a first comment that blocks under a passing thread row, and a thread that holds as a P0 grooming text
    t3 = await one<number>(d.db, `insert into public.verse_threads (group_id, slug, title, created_by, status, origin) values ($1, 'worse-first', 'Worse first comment', $2, 'visible', 'community') returning id`, [G['stray-kids'], U.mira]);
    await d.db.query(`insert into public.verse_discussions (entity_type, entity_id, thread_id, author, body) values ('thread', ($1::bigint)::text, $1::bigint, $2, 'a first comment that blocks')`, [String(t3), U.mira]);
    t4 = await one<number>(d.db, `insert into public.verse_threads (group_id, slug, title, created_by, status, origin) values ($1, 'grooming-thread', 'A grooming thread', $2, 'visible', 'community') returning id`, [G['stray-kids'], U.sol]);
    t1 = await idOf('verse_threads', 'title', 'Why this era is the best');
    hi = await idOf('verse_threads', 'title', 'Hi');
    long = await one<number>(d.db, `select id from public.verse_threads where char_length(title) = 150`);
    blog = await idOf('verse_essays', 'title', 'A blog about the stage');
    await d.db.exec(SCREEN_ALL_PASS);
    await d.call('service', 'cm_daily_thread', { p_site: 'kpop', p_quiz: 'q1', p_day: '2026-11-24' });
    await d.db.exec(`update public.cm_spaces set status = 'closed' where id = ${d.world.space.anime}`);
    // the verdicts
    await screen('verse_discussions', await discOf('yuna answers sol'), 'hold', 'grooming'); // held, P0, legal hold
    await screen('verse_discussions', await discOf('noor answers yuna'), 'flag', null); // held, no category: reason other, priority 2
    await screen('verse_discussions', await discOf('pablo answers noor (level four)'), 'block'); // not imported
    await screen('verse_threads', hi, 'hold', 'doxxing'); // the post is held, private_life, priority 1
    await d.db.query(`delete from public.cm_legacy_screen where source_table = 'verse_threads' and source_id = $1`, [String(long)]); // never screened: not imported
    await screen('verse_discussions', await discOf('comment on the blog'), 'block'); // the blog is imported without it
    await screen('verse_discussions', await discOf('a first comment that blocks'), 'block'); // the thread row passes, its text blocks: the worse wins
    await screen('verse_threads', t4, 'hold', 'grooming');
    await d.db.exec(readSql(FILE));
  });

  it('a pass is visible, a hold or a flag is held with a queue row, a block and an unscreened row are not imported', async () => {
    expect(await post(`thread:${t1}`)).toEqual([{ status: 'visible', comment_count: 1 }]); // only sol's comment is visible: yuna and noor are held, pablo is not imported
    expect(await post(`thread:${hi}`)).toEqual([{ status: 'held', comment_count: 0 }]);
    expect(await post(`thread:${long}`)).toEqual([]); // no verdict: fail closed
    expect(await post(`thread:${t3}`)).toEqual([]); // the first comment blocks
    expect(await post(`thread:${t4}`)).toEqual([{ status: 'held', comment_count: 0 }]);
    expect(await post(`blog:${blog}`)).toEqual([{ status: 'visible', comment_count: 0 }]);
    expect(await one(d.db, `select count(*) from public.cm_comments where body = 'comment on the blog'`)).toBe(0);
  });

  it('the comments follow their verdicts and the held ones are counted for nobody', async () => {
    const st = await rows<{ body: string; status: string }>(d.db, `select c.body, c.status from public.cm_comments c join public.cm_posts p on p.id = c.post_id where p.legacy_ref = $1 order by c.id`, [`thread:${t1}`]);
    expect(st).toEqual([{ body: 'sol answers the first comment', status: 'visible' }, { body: 'yuna answers sol', status: 'held' }, { body: 'noor answers yuna', status: 'held' }]);
    expect(await one(d.db, `select count(*) from public.cm_comments where body = 'pablo answers noor (level four)'`)).toBe(0);
  });

  it('every held text has one queue row: category mapped, an unmapped one is reason other priority 2, a P0 is under legal hold', async () => {
    const pid = (ref: string): Promise<number> => one<number>(d.db, `select id from public.cm_posts where legacy_ref = $1`, [ref]);
    const cid = (body: string): Promise<number> => one<number>(d.db, `select id from public.cm_comments where body = $1`, [body]);
    expect(await queue('post', await pid(`thread:${hi}`))).toEqual([{ reason: 'private_life', priority: 1, legal_hold: false, source: 'filter', filter_category: 'doxxing', status: 'open' }]);
    expect(await queue('post', await pid(`thread:${t4}`))).toEqual([{ reason: 'minor_risk', priority: 0, legal_hold: true, source: 'filter', filter_category: 'grooming', status: 'open' }]);
    expect(await queue('comment', await cid('yuna answers sol'))).toEqual([{ reason: 'minor_risk', priority: 0, legal_hold: true, source: 'filter', filter_category: 'grooming', status: 'open' }]);
    expect(await queue('comment', await cid('noor answers yuna'))).toEqual([{ reason: 'other', priority: 2, legal_hold: false, source: 'filter', filter_category: null, status: 'open' }]);
    expect(await queue('comment', await cid('sol answers the first comment'))).toEqual([]);
    expect(await queue('post', await pid(`thread:${t1}`))).toEqual([]);
    expect(await one(d.db, `select count(*) from public.cm_reports where source = 'filter'`)).toBe(4);
  });

  it('a held post is not in the visible list of its board, and the notice counts what was left out', async () => {
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'thread:%' and status = 'held'`)).toBe(2);
    expect(await one(d.db, `select count(*) from public.cm_posts p join public.cm_legacy_screen s on s.source_table = 'verse_threads' and 'thread:' || s.source_id = p.legacy_ref where s.verdict = 'block'`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_posts p join public.cm_legacy_screen s on s.source_table = 'verse_threads' and 'thread:' || s.source_id = p.legacy_ref where p.status = 'visible' and s.verdict <> 'pass'`)).toBe(0);
  });

  it('a second run changes nothing, and the rollback removes the posts, the comments and their queue rows, but refuses a queue row under legal hold only if one is left behind', async () => {
    const snap = JSON.stringify(await rows(d.db, `select id, legacy_ref, status, comment_count from public.cm_posts order by id`)) + (await one(d.db, `select count(*) from public.cm_comments`)) + (await one(d.db, `select count(*) from public.cm_reports`));
    await d.db.exec(readSql(FILE));
    expect(JSON.stringify(await rows(d.db, `select id, legacy_ref, status, comment_count from public.cm_posts order by id`)) + (await one(d.db, `select count(*) from public.cm_comments`)) + (await one(d.db, `select count(*) from public.cm_reports`))).toBe(snap);
    expect(await failure(d.db, readSql(rollbackOf(FILE)))).toMatch(/C08 rollback refused: a queue row of an imported text is under legal hold/);
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%'`)).toBeGreaterThan(0); // the refused rollback deleted nothing
    await d.db.exec(`update public.cm_reports set legal_hold = false where source = 'filter'`);
    await d.db.exec(readSql(rollbackOf(FILE)));
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%'`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_reports where source = 'filter'`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_comments`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'daily:%'`)).toBe(1);
  });

  it('an empty screen imports nothing, and a file run without AM01 is refused', async () => {
    const d2 = await freshDb(FILES);
    const dr = await SqlDriver.create(d2);
    await seedWorld(dr);
    d = dr; db = d2;
    await seedLegacy();
    await d.db.exec(readSql(FILE));
    expect(await one(d.db, `select count(*) from public.cm_posts where legacy_ref like 'thread:%' or legacy_ref like 'blog:%'`)).toBe(0);
    expect(await one(d.db, `select count(*) from public.cm_comments`)).toBe(0);
    const d3 = await freshDb(FILES.slice(0, 6));
    const d4 = await SqlDriver.create(d3);
    await seedWorld(d4);
    await d3.exec(LEGACY);
    expect(await failure(d3, readSql(FILE))).toMatch(/C08: apply AM01 first/);
  });
});
