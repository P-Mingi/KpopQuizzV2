// AM09 (lane S-APPOINT): the quiz of the day thread goes to the Lounge only, never to News. PGlite, on top of C01 to C06.
// The SQL files are private (docs/community/sql of the main checkout, never in git): the suite is skipped when they are absent.
// News is a space of kind lounge like the Lounge (5-LC01-v2). Before AM09 a closed Lounge sends the thread to News (control); after it the Lounge is chosen by its slug and a Lounge that is not open means no thread.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { seedWorld } from '../contract-cases';

import { SqlDriver } from './driver';
import { freshDb, one } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const DIRS = [path.join(REPO, 'docs/community/sql'), path.resolve(REPO, '../../../docs/community/sql')];
const DIR = DIRS.find((d) => ['AM09-daily-lounge.sql', 'AM09-daily-lounge.rollback.sql'].every((f) => existsSync(path.join(d, f))));
const priv = (f: string): string => readFileSync(path.join(DIR!, f), 'utf8');

const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql'] as const;
const SIG = 'public.cm_daily_thread(text,text,date)';
const T_DAY = '2026-12-14T11:00:00Z';
const OLD_TAG = 'One K-pop news post a day, with its sources';
const NEW_TAG = 'AI-assisted K-pop news.';

describe.skipIf(!DIR)('AM09 the daily thread goes to the Lounge only', () => {
  let db: PGlite;
  let d: SqlDriver;
  let news = 0;
  const failure = async (sql: string): Promise<string | null> => { try { await db.exec(sql); return null; } catch (e) { return (e as Error).message; } };
  const md5 = (): Promise<string> => one<string>(db, `select md5(prosrc) from pg_proc where oid = '${SIG}'::regprocedure`);
  let day = 0;
  /** One call of the daily job on a day nobody asked for yet; returns the answer and the space of the post. */
  async function thread(site = 'kpop'): Promise<{ created: boolean; post_id: number | null; slug: string | null }> {
    day += 1;
    const p_day = `2027-01-${String(day).padStart(2, '0')}`;
    const r = (await d.call('service', 'cm_daily_thread', { p_site: site, p_quiz: 'quiz-1', p_day })) as { created: boolean; post_id: number | null };
    const slug = r.post_id === null ? null : await one<string>(db, 'select s.slug from public.cm_posts p join public.cm_spaces s on s.id = p.space_id where p.id = $1', [r.post_id]);
    return { ...r, slug };
  }
  const status = (space: number, st: string): Promise<unknown> => db.query('update public.cm_spaces set status = $2 where id = $1', [space, st]);
  const tagline = (): Promise<string | null> => one<string | null>(db, `select tagline from public.cm_spaces where id = $1`, [news]);

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR]);
    d = await SqlDriver.create(db);
    await seedWorld(d);
    // News: a second space of kind lounge on the K-pop site, open, created after the Lounge (so after it in id order)
    // the same rows as 5-LC01-v2: a topic space is a row of kind lounge with a board
    news = await one<number>(db, `insert into public.cm_spaces (site_id, kind, slug, name, tagline, access, status, created_by) values ('kpop', 'lounge', 'news', 'News', $1, 'invite', 'open', $2) returning id`, [OLD_TAG, d.world.user.mingi]);
    await db.query(`insert into public.cm_channels (space_id, kind, slug, name, sort, read_role, min_write_role, status, created_by) values ($1, 'board', 'posts', 'Posts', 0, 'public', 'member', 'open', $2)`, [news, d.world.user.mingi]);
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  let before = '';
  let after = '';

  it('the file: ONE DO block, the guard, no dash or ellipsis character, the old body is the C05 text and the rollback restores it', async () => {
    const sql = priv('AM09-daily-lounge.sql');
    const rb = priv('AM09-daily-lounge.rollback.sql');
    expect(sql.match(/^do \$am09\$$/gm)?.length).toBe(1);
    expect(sql.match(/^end \$am09\$;$/gm)?.length).toBe(1);
    expect(rb.match(/^do \$am09r\$$/gm)?.length).toBe(1);
    for (const t of [sql, rb]) { expect(t).not.toMatch(/[\u2013\u2014\u2026]/); expect(t).toContain('23:50'); }
    before = await md5();
    expect(sql).toContain(before);
    expect(rb).toContain(before);
    const c05 = readFileSync(path.join(REPO, 'docs/pending-migrations/community/C05-growth.sql'), 'utf8');
    expect(rb).toContain(/create or replace function public\.cm_daily_thread[\s\S]*?\nend \$\$;/.exec(c05)![0]);
  });

  it('before AM09 (control): with the Lounge closed the thread falls to News', async () => {
    await status(d.world.space.lounge, 'closed');
    const r = await thread();
    expect([r.created, r.slug]).toEqual([true, 'news']);
    await status(d.world.space.lounge, 'open');
  });

  it('refuses between 23:50 and 00:30 UTC, file and rollback, and changes nothing', async () => {
    vi.setSystemTime(new Date('2026-12-14T23:55:00Z'));
    expect(await failure(priv('AM09-daily-lounge.sql'))).toContain('refused between 23:50 and 00:30 UTC');
    expect(await failure(priv('AM09-daily-lounge.rollback.sql'))).toContain('refused between 23:50 and 00:30 UTC');
    vi.setSystemTime(new Date(T_DAY));
    expect(await md5()).toBe(before);
    expect(await tagline()).toBe(OLD_TAG);
  });

  it('applies: every Verify line holds, the News tagline no longer promises a post a day, a second run changes nothing', async () => {
    expect(await failure(priv('AM09-daily-lounge.sql'))).toBeNull();
    for (const v of verifyLines(priv('AM09-daily-lounge.sql'))) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    after = await md5();
    expect(after).not.toBe(before);
    expect(await tagline()).toBe(NEW_TAG);
    expect(await failure(priv('AM09-daily-lounge.sql'))).toBeNull();
    expect(await md5()).toBe(after);
    const anyOpen = await one<boolean>(db, `select has_function_privilege('anon', '${SIG}'::regprocedure, 'execute') or has_function_privilege('authenticated', '${SIG}'::regprocedure, 'execute')`);
    expect(anyOpen).toBe(false);
  });

  it('News open and the Lounge closed, planned or closed again: no thread that day, nothing in News', async () => {
    const posts = (): Promise<number> => one<number>(db, `select count(*)::int from public.cm_posts where space_id = $1 and legacy_ref like 'daily:%'`, [news]);
    const inNews = await posts();
    for (const st of ['closed', 'planned', 'resting']) {
      await status(d.world.space.lounge, st);
      const r = await thread();
      expect([st, r.created, r.post_id, r.slug]).toEqual([st, false, null, null]);
    }
    expect(await posts()).toBe(inNews);
    await status(d.world.space.lounge, 'open');
  });

  it('the Lounge open: the thread is in the Lounge, never in News, even with News open; the answer is then stable for the day', async () => {
    const r = await thread();
    expect([r.created, r.slug]).toEqual([true, 'lounge']);
    const again = await d.call('service', 'cm_daily_thread', { p_site: 'kpop', p_quiz: 'quiz-1', p_day: `2027-01-${String(day).padStart(2, '0')}` }) as { created: boolean; post_id: number };
    expect([again.created, again.post_id]).toEqual([false, r.post_id]);
    expect(await one<number>(db, `select count(*)::int from public.cm_posts where space_id = $1 and legacy_ref = $2`, [d.world.space.lounge, `daily:kpop:2027-01-${String(day).padStart(2, '0')}`])).toBe(1);
  });

  it('the other sites: the Anime Lounge gets its thread, the hub gets none, a News space opened alone gets none', async () => {
    const a = await thread('anime');
    expect([a.created, a.slug]).toEqual([true, 'lounge']);
    expect((await thread('hub')).post_id).toBeNull();
    await status(d.world.space.anime, 'closed');
    expect((await thread('anime')).post_id).toBeNull();
    await status(d.world.space.anime, 'open');
  });

  it('a tagline the owner wrote since is kept by the file and by the rollback', async () => {
    await db.query(`update public.cm_spaces set tagline = 'Written by the owner.' where id = $1`, [news]);
    expect(await failure(priv('AM09-daily-lounge.sql'))).toBeNull();
    expect(await tagline()).toBe('Written by the owner.');
    expect(await failure(priv('AM09-daily-lounge.rollback.sql'))).toBeNull();
    expect(await tagline()).toBe('Written by the owner.');
    await db.query(`update public.cm_spaces set tagline = $2 where id = $1`, [news, OLD_TAG]);
    expect(await failure(priv('AM09-daily-lounge.sql'))).toBeNull();
    expect(await tagline()).toBe(NEW_TAG);
  });

  it('the rollback puts the C05 body and the old tagline back (same md5 as before), is idempotent, and the old behaviour returns', async () => {
    expect(await failure(priv('AM09-daily-lounge.rollback.sql'))).toBeNull();
    expect(await md5()).toBe(before);
    expect(await tagline()).toBe(OLD_TAG);
    for (const v of verifyLines(priv('AM09-daily-lounge.rollback.sql'))) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    expect(await failure(priv('AM09-daily-lounge.rollback.sql'))).toBeNull();
    expect(await md5()).toBe(before);
    await status(d.world.space.lounge, 'closed');
    expect((await thread()).slug).toBe('news');
    await status(d.world.space.lounge, 'open');
  });

  it('applies again after the rollback, with the same body', async () => {
    expect(await failure(priv('AM09-daily-lounge.sql'))).toBeNull();
    expect(await md5()).toBe(after);
    expect(await tagline()).toBe(NEW_TAG);
  });

  // Last on purpose: it breaks the function.
  it('it stops, and changes nothing, when cm_daily_thread is not the body of production, and so does the rollback', async () => {
    const original = await one<string>(db, `select pg_get_functiondef('${SIG}'::regprocedure)`);
    await db.exec(original.replace(/(AS \$function\$|AS \$\$)/, (m) => `${m}\n  -- altered by hand`));
    const tampered = await md5();
    expect(tampered).not.toBe(after);
    expect(await failure(priv('AM09-daily-lounge.sql'))).toContain('is not the body of production');
    expect(await md5()).toBe(tampered);
    expect(await failure(priv('AM09-daily-lounge.rollback.sql'))).toContain('neither the AM09 body nor the C05 body');
    expect(await md5()).toBe(tampered);
  });
});
