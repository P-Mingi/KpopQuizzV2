// L43-seo2 (owner, 2026-12-07, SEO-2A answers point 3, option A: apps/quiz/public/idols is deleted): idols.photo_url is cleared on every row that
// names a file of that folder, by the same rule as isUnrecordedPhoto; each cleared row is backed up first in a table with RLS on, no policy and
// no grant to the browser roles; the count is read at run time (never written in the logic); a second run changes nothing; the file's own Verify
// queries give their expected values; the rollback restores exactly the backed-up rows and leaves a later change alone; then the file runs again.
// On PGlite, with stand-in tables and the Supabase roles and default grants.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it, vi } from 'vitest';

import { isUnrecordedPhoto } from '@/lib/ux-v1/a0/unrecorded-photos';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../docs/pending-migrations/multisite/launch');
const UP = readFileSync(path.join(DIR, 'L43-seo2-idols-photo-url-clear.sql'), 'utf8');
const DOWN = readFileSync(path.join(DIR, 'L43-seo2-idols-photo-url-clear.rollback.sql'), 'utf8');
const BANNED = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}${String.fromCharCode(0x2026)}]`);

/** The "-- Verify:" queries of a file, in order (the SQL between "Verify:" and the first ";"). */
function verifyQueries(sql: string): string[] {
  return [...sql.matchAll(/^-- Verify:\s+(.+?;)\s{2,}expect/gm)].map((m) => m[1] as string);
}

// photo_url values, invented except the fixture name mingi. `clear` is what isUnrecordedPhoto says; the test checks the SQL agrees on each.
const PHOTOS: readonly (string | null)[] = [
  '/idols/Mingi ATEEZ.jpg',
  '/idols/Mingi%20ATEEZ.jpg',
  '/IDOLS/Test Member Two.jpg',
  '/anime/idols/Test Member Three.jpg',
  'https://kpopquiz.org/idols/Test Member Four.jpg',
  'http://localhost:3124/idols/Test Member Five.jpg',
  '//cdn.example.org/idols/Test Member Six.jpg',
  'idols/Test Member Seven.jpg',
  './idols/Test Member Eight.jpg',
  '/./idols/Test Member Ten.jpg',
  '  /idols/Test Member Nine.jpg',
  '/group-photos/test-group.jpg',
  'https://upload.wikimedia.org/wikipedia/commons/a/a1/Mingi_2024.jpg',
  'https://example.supabase.co/storage/v1/object/public/entity-images/idols/mingi.webp',
  '/idolsx/test.jpg',
  '/my/idols/test.jpg',
  '//idols/test.jpg',
  'https://kpopquiz.org/q/test?img=/idols/test.jpg',
  '',
  null,
];

const BASE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create table public.groups (id serial primary key, name text not null);
create table public.idols (id serial primary key, group_id integer not null references public.groups(id) on delete cascade, name text not null,
  photo_url text, active boolean not null default true, updated_at timestamptz not null default '2026-11-01 00:00:00+00');
insert into public.groups (name) values ('Test Group');
`;

async function db(): Promise<PGlite> {
  const pg = new PGlite();
  await pg.exec(BASE);
  for (const [i, url] of PHOTOS.entries()) {
    await pg.query('insert into public.idols (group_id, name, photo_url) values (1, $1, $2)', [`member ${i + 1}`, url]);
  }
  return pg;
}
const photos = async (pg: PGlite) => (await pg.query<{ id: number; photo_url: string | null; updated_at: Date }>(
  'select id, photo_url, updated_at from public.idols order by id')).rows;
/** The first row of `sql` as an array (columns of the same name stay apart). */
const scalar = async (pg: PGlite, sql: string) => (await pg.query<unknown[]>(sql, [], { rowMode: 'array' })).rows[0] ?? [];
const expectedCleared = PHOTOS.filter((p) => isUnrecordedPhoto(p)).length;

describe('L43-seo2: idols.photo_url naming a /idols/ file is cleared, with a backup', () => {
  it('has no banned character, one DO block, no temp table, a WHERE on every update and delete, Verify lines, and no row count in its logic', () => {
    for (const f of [UP, DOWN]) {
      expect(BANNED.test(f)).toBe(false);
      expect(f.match(/^do \$/gm)?.length).toBe(1);
      expect(f).not.toMatch(/temp(orary)? table/i);
      for (const u of f.match(/^\s*(update|delete from) public\.[a-z0-9_]+[\s\S]*?;/gm) ?? []) expect(u).toMatch(/\bwhere\b/);
    }
    expect(verifyQueries(UP).length).toBe(6);
    expect(verifyQueries(DOWN).length).toBe(2);
    const logic = UP.split('\n').filter((l) => !l.startsWith('--')).join('\n');
    expect(logic).not.toMatch(/\b118\b/);
  });

  it('clears exactly the rows isUnrecordedPhoto flags (realistic and edge forms), backs each up first, and touches no other column', async () => {
    expect(expectedCleared).toBe(11);
    const pg = await db();
    const before = await photos(pg);
    await pg.exec(UP);
    const after = await photos(pg);
    for (const [i, row] of after.entries()) {
      const was = before[i]!;
      expect(row.photo_url, `row ${i + 1}: ${String(was.photo_url)}`).toBe(isUnrecordedPhoto(was.photo_url) ? null : was.photo_url);
      expect(row.updated_at).toEqual(was.updated_at);
    }
    const backup = (await pg.query<{ idol_id: number; old_photo_url: string }>('select idol_id, old_photo_url from public.o1_l43_idols_photo_url order by idol_id')).rows;
    expect(backup).toEqual(before.filter((r) => isUnrecordedPhoto(r.photo_url)).map((r) => ({ idol_id: r.id, old_photo_url: r.photo_url })));
  });

  it("runs twice with the same result, and the file's own Verify queries give their expected values", async () => {
    const pg = await db();
    const [first, ...after] = verifyQueries(UP);
    expect(await scalar(pg, first!)).toEqual([expectedCleared]);
    await pg.exec(UP);
    const once = await photos(pg);
    await pg.exec(UP);
    expect(await photos(pg)).toEqual(once);
    expect(await scalar(pg, first!)).toEqual([0]);
    expect(await scalar(pg, after[0]!)).toEqual([expectedCleared]);
    expect(await scalar(pg, after[1]!)).toEqual([0]);
    expect(await scalar(pg, after[2]!)).toEqual([true]);
    expect(await scalar(pg, after[3]!)).toEqual([0]);
    expect(await scalar(pg, after[4]!)).toEqual([false, false, true]);
  });

  it('a row set back to a /idols/ path after a run is cleared again and keeps its first backup value', async () => {
    const pg = await db();
    await pg.exec(UP);
    await pg.exec("update public.idols set photo_url = '/idols/Again.jpg' where name = 'member 1'");
    await pg.exec(UP);
    expect((await pg.query("select photo_url from public.idols where name = 'member 1'")).rows).toEqual([{ photo_url: null }]);
    expect((await pg.query("select b.old_photo_url from public.o1_l43_idols_photo_url b join public.idols i on i.id = b.idol_id where i.name = 'member 1'")).rows)
      .toEqual([{ old_photo_url: '/idols/Mingi ATEEZ.jpg' }]);
  });

  it('the rollback restores exactly the backed-up rows, leaves a later photo alone and keeps its backup row, then the file runs again', async () => {
    const pg = await db();
    const before = await photos(pg);
    await pg.exec(UP);
    await pg.exec("update public.idols set photo_url = 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Test_Member_Two.jpg' where name = 'member 3'");
    await pg.exec(DOWN);
    const restored = await photos(pg);
    expect(restored.map((r) => r.photo_url)).toEqual(before.map((r) => (r.id === 3 ? 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Test_Member_Two.jpg' : r.photo_url)));
    expect((await pg.query('select idol_id from public.o1_l43_idols_photo_url')).rows).toEqual([{ idol_id: 3 }]);
    const [, check] = verifyQueries(DOWN);
    expect(await scalar(pg, check!)).toEqual([expectedCleared - 1]);
    await pg.exec(DOWN);
    expect(await photos(pg)).toEqual(restored);

    // The file runs again after its rollback: the same rows are cleared and backed up.
    await pg.exec(UP);
    expect((await photos(pg)).filter((r) => r.photo_url === null).length).toBe(expectedCleared - 1 + PHOTOS.filter((p) => p === null).length);
    expect((await pg.query<{ n: number }>('select count(*)::int as n from public.o1_l43_idols_photo_url')).rows[0]?.n).toBe(expectedCleared);
  });

  it('a full rollback drops the backup table', async () => {
    const pg = await db();
    const before = await photos(pg);
    await pg.exec(UP);
    await pg.exec(DOWN);
    expect(await photos(pg)).toEqual(before);
    const [gone] = verifyQueries(DOWN);
    expect(await scalar(pg, gone!)).toEqual([null]);
    await pg.exec(DOWN);
    expect(await photos(pg)).toEqual(before);
  });
});
