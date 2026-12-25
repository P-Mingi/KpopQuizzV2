// ADSENSE-2 A1 and A2 on PGlite: the SQL file (apply, Verify lines, a second run, rollback), the rights, and the function of
// the releases: 5 a day, 90 minutes, one per series, pause, never twice.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { checkVerify } from '@/lib/daily-bank/verify-lines';
import { freshDb, MIGRATIONS, one, rows } from '@/lib/dle/pglite-harness';

import { dueSlot, parisTime, slotMinutes } from './slots';

import type { PGlite } from '@electric-sql/pglite';

const read = (f: string): string => readFileSync(path.join(MIGRATIONS, '..', 'adsense-2', f), 'utf8');
const UP = read('01-anime-quiz-release.sql');
const DOWN = read('01-anime-quiz-release.rollback.sql');
const KEPT = [...UP.slice(UP.indexOf('q.slug = any (array[')).split(']')[0]!.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]!);

/** 20 series: each has 2 kept quizzes and 4 others of the Team; series 1 also has a quiz of a member. */
async function setup(): Promise<PGlite> {
  const db = await freshDb([]);
  await db.exec(`
    create table public.profiles (id uuid primary key default gen_random_uuid(), username text not null);
    create table public.quizzes (id uuid primary key default gen_random_uuid(), slug text not null unique, group_id integer references public.groups(id),
      creator_id uuid references public.profiles(id), status text not null default 'published', site_id text not null default 'anime');
    insert into public.profiles (username) values ('oq_creator_01'), ('mina');
    insert into public.groups (name, slug) select 'S' || n, 's' || n from generate_series(1, 20) n;
  `);
  const team = await one<string>(db, `select id from public.profiles where username = 'oq_creator_01'`);
  const member = await one<string>(db, `select id from public.profiles where username = 'mina'`);
  for (const [i, slug] of KEPT.entries()) await db.query('insert into public.quizzes (slug, group_id, creator_id) values ($1, $2, $3)', [slug, (i % 20) + 1, team]);
  for (let g = 1; g <= 20; g++) for (let n = 0; n < 4; n++) await db.query('insert into public.quizzes (slug, group_id, creator_id) values ($1, $2, $3)', [`p-${g}-${n}`, g, team]);
  await db.query(`insert into public.quizzes (slug, group_id, creator_id) values ('by-a-member', 1, $1)`, [member]);
  return db;
}

const next = async (db: PGlite, slot: string, now: string): Promise<string | null> =>
  (await rows<{ quiz_slug: string }>(db, 'select * from public.anime_release_next($1, $2)', [slot, now]))[0]?.quiz_slug ?? null;

let db: PGlite;
beforeAll(async () => { db = await setup(); }, 60_000);

describe('the SQL file', () => {
  it('is one do block with no temp table and no long dash', () => {
    for (const sql of [UP, DOWN]) {
      const code = sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
      expect(code.match(/\bdo \$[a-z]+\$/g)).toHaveLength(1);
      expect(code.startsWith('do $')).toBe(true);
      expect(code).not.toMatch(/temp(orary)?\s+table/i);
      expect(sql).not.toMatch(/[\u2013\u2014]/);
    }
    expect(new Set(KEPT).size).toBe(40);
  });

  it('applies: 40 released, the other Team quizzes pending, the member untouched, Verify lines, a second run', async () => {
    await db.exec(UP);
    await checkVerify(db, UP, 'release up', 4);
    expect(await one(db, `select count(*)::int from public.anime_quiz_release where released_at is null`)).toBe(80);
    expect(await one(db, `select count(*)::int from public.anime_quiz_release r join public.quizzes q on q.id = r.quiz_id where q.slug = 'by-a-member'`)).toBe(0);
    await db.exec(UP);
    await checkVerify(db, UP, 'release up again', 4);
    expect(await one(db, `select count(*)::int from public.anime_quiz_release`)).toBe(120);
  });

  it('the public reads the released rows only, writes nothing and cannot call the function', async () => {
    await db.exec('set role anon');
    expect(await one(db, `select count(*)::int from public.anime_quiz_release`)).toBe(40);
    await expect(db.exec(`update public.anime_quiz_release set released_at = now()`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`select * from public.anime_release_next(now(), now())`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`select * from public.anime_release_settings`)).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
  });

  it('nothing ready: nothing is released', async () => {
    expect(await next(db, '2027-01-05T09:00:00Z', '2027-01-05T09:00:10Z')).toBeNull();
  });

  it('releases once per slot, at least 90 minutes apart, one per series, 5 a day, and never twice', async () => {
    await db.exec(`update public.anime_quiz_release set ready = true where released_at is null`);
    const first = await next(db, '2027-01-05T07:00:00Z', '2027-01-05T07:00:10Z');
    expect(first).toMatch(/^p-/);
    expect(await next(db, '2027-01-05T07:00:00Z', '2027-01-05T07:00:10Z')).toBeNull(); // the same run again
    expect(await next(db, '2027-01-05T07:00:00Z', '2027-01-05T09:00:00Z')).toBeNull(); // the slot is used
    expect(await next(db, '2027-01-05T08:00:00Z', '2027-01-05T08:00:00Z')).toBeNull(); // 60 minutes later
    for (const at of ['09:00', '11:00', '13:00', '15:00']) expect(await next(db, `2027-01-05T${at}:00Z`, `2027-01-05T${at}:05Z`)).toMatch(/^p-/);
    expect(await next(db, '2027-01-05T18:00:00Z', '2027-01-05T18:00:05Z')).toBeNull(); // the sixth of the day
    expect(await one(db, `select count(distinct q.group_id)::int from public.anime_quiz_release r join public.quizzes q on q.id = r.quiz_id where r.origin = 'cron'`)).toBe(5);
    expect(await next(db, '2027-01-06T07:00:00Z', '2027-01-06T07:00:05Z')).toMatch(/^p-/); // the next day
  });

  it('one series per day holds with a single ready series', async () => {
    await db.exec(`update public.anime_quiz_release set ready = false where released_at is null`);
    await db.exec(`update public.anime_quiz_release r set ready = true from public.quizzes q where q.id = r.quiz_id and q.group_id = 7 and r.released_at is null`);
    expect(await next(db, '2027-01-08T07:00:00Z', '2027-01-08T07:00:05Z')).toMatch(/^p-7-/);
    expect(await next(db, '2027-01-08T12:00:00Z', '2027-01-08T12:00:05Z')).toBeNull();
  });

  it('the pause switch stops it, and a removed quiz is never released', async () => {
    await db.exec(`update public.anime_release_settings set paused = true`);
    expect(await next(db, '2027-01-09T07:00:00Z', '2027-01-09T07:00:05Z')).toBeNull();
    await db.exec(`update public.anime_release_settings set paused = false; update public.quizzes set status = 'removed' where group_id = 7`);
    expect(await next(db, '2027-01-09T07:00:00Z', '2027-01-09T07:00:05Z')).toBeNull();
  });

  it('rollback drops it all and is idempotent', async () => {
    await db.exec(DOWN);
    await checkVerify(db, DOWN, 'release down', 2);
    await db.exec(DOWN);
    await checkVerify(db, DOWN, 'release down again', 2);
  });

  it('refuses when the 40 kept quizzes are not all there, and applies nothing', async () => {
    const bare = await setup();
    await bare.query('delete from public.quizzes where slug = $1', [KEPT[0]]);
    await expect(bare.exec(UP)).rejects.toThrow(/39 of the 40/);
    expect(await one(bare, `select to_regclass('public.anime_quiz_release') is null`)).toBe(true);
  }, 60_000);
});

describe('the slots', () => {
  const days = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2027, 0, 1) + i * 86_400_000).toISOString().slice(0, 10));
  it('5 a day, 08:00 to 22:00 Paris, quarter hours, 90 minutes apart or more, stable and different', () => {
    for (const day of days) {
      const slots = slotMinutes(day);
      expect(slots).toHaveLength(5);
      expect(slots).toEqual(slotMinutes(day));
      expect(slots[0]).toBeGreaterThanOrEqual(8 * 60);
      expect(slots[4]).toBeLessThan(22 * 60);
      expect(slots.every((m, i) => m % 15 === 0 && (i === 0 || m - slots[i - 1]! >= 90))).toBe(true);
    }
    expect(new Set(days.map((d) => slotMinutes(d).join())).size).toBeGreaterThan(390);
  });

  it('a cron every 15 minutes finds exactly the 5 slots, winter and summer', () => {
    for (const day of ['2027-01-15', '2027-03-28', '2027-07-15', '2027-10-31']) {
      const found = new Set<number>();
      for (let at = Date.parse(`${day}T00:00:00Z`) - 3 * 3_600_000; at < Date.parse(`${day}T23:59:00Z`); at += 15 * 60_000) {
        const slot = dueSlot(at + 4_000);
        if (slot !== null && parisTime(at).day === day) found.add(slot);
      }
      expect([...found].map((s) => parisTime(s).minutes)).toEqual(slotMinutes(day));
    }
    expect(dueSlot(Date.parse('2027-01-15T06:30:00Z'))).toBeNull(); // 07:30 Paris
    expect(dueSlot(Date.parse('2027-01-15T21:00:00Z'))).toBeNull(); // 22:00 Paris
  });
});
