// Bunnyverse Cards (run O1, 2026-12-13): 143c-photo-swap.sql, the two photos Cards publish #5 refused. Yeosang's Esquire photo was deleted from Commons as a
// copyright violation and leaves the game; Mingi's photo has a new version of the same file. The committed data of the workflow says the same as the SQL, and (when
// the export of production is under out/ladder6, git-ignored) the story replays on PGlite: 142, 143, 143b, 143c, a second run, the publish, the rollback.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { build, prodDb, run } from './parts-fixture';
import { CARDS_SQL, one, rows } from './sql-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

const sqlOf = (f: string): string => readFileSync(path.join(CARDS_SQL, f), 'utf8');
const DATA = path.resolve(__dirname, '../../../../../docs/design/cards/data');
const OUT = path.resolve(__dirname, '../../../../../out/ladder6');
const EXPORT = path.join(OUT, 'cards-live-2026-12-10.json');
const ENT = path.join(OUT, 'cards-entities-2026-12-10.json');
const have = existsSync(EXPORT) && existsSync(ENT);
const GONE = '4a73f9a057c72eff60432b80aebe0ab28266e97a';
const AIRPORT = '4e327151b8c6a6487c5882c5e1dd289e91824a03';
const MINGI_OLD = '7189791b73ae80b30e929d4f67659377bb72ff2e';
const MINGI_NEW = '40f20a403f861b65fbb33584f5bc992485930dbf';
const STATE = `select md5(string_agg(t, E'\\n' order by t)) from (
  select 'c' || to_jsonb(c)::text as t from public.cards_catalog c union all select 'p' || to_jsonb(p)::text from public.cards_photos p
  union all select 'e' || to_jsonb(e)::text from public.cards_entities e) x`;
const CARDS = `select c.card_no as n, c.rarity as r, c.in_packs as i, c.small_2x as s, p.sha1, p.slot, p.focal_x as fx, p.focal_y as fy, p.zoom from public.cards_catalog c
  left join public.cards_photos p on p.id = c.photo_id where (c.entity_id = 'idol:yeosang-ateez' and c.rarity in ('R', 'UR')) or (c.entity_id = 'idol:mingi-ateez' and c.rarity = 'SR') order by 1`;

interface Photo { page: string; slot: number; sha1: string; width: number; height: number; focal: { x: number; y: number }; zoom?: number; licence: string; author: string; date: string; url: string; status: string; age: { ok: boolean } }
const photosOf = (lot: string, slug: string): Photo[] =>
  (JSON.parse(readFileSync(path.join(DATA, lot, 'photos.json'), 'utf8')) as { subjects: Array<{ slug: string; photos: Photo[] }> }).subjects.find((s) => s.slug === slug)!.photos;

describe('143c-photo-swap.sql, the file and the data of the workflow', () => {
  it('is one DO block each way, with its Verify lines, no temp table and no dash or ellipsis', () => {
    for (const f of ['143c-photo-swap.sql', '143c-photo-swap.rollback.sql']) {
      const s = sqlOf(f);
      expect(s.match(/^do \$/gm), f).toHaveLength(1);
      expect(s.match(/^-- Verify/gm)!.length, f).toBeGreaterThan(1);
      expect(s, f).not.toMatch(/create temp|[\u2013\u2014\u2026]/i);
      expect(s, f).not.toMatch(/birth|born/i);
    }
  });
  it('the deleted photo is nowhere left to cut, and the new rows are the ones of the SQL', () => {
    expect(photosOf('lot9', 'yeosang-ateez').some((p) => p.sha1 === GONE)).toBe(false);
    expect(photosOf('lot6', 'yeosang-ateez').find((p) => p.sha1 === GONE)!.status).toBe('out');
    const y = photosOf('lot9', 'yeosang-ateez').filter((p) => p.sha1 === AIRPORT);
    expect(y.map((p) => [p.slot, p.focal.x, p.focal.y, p.zoom ?? null, p.width, p.height, p.licence, p.date, p.age.ok])).toEqual([
      [3, 80, 30, null, 1839, 2160, 'CC BY 4.0', '2025-12-12', true], [5, 70, 25, 130, 1839, 2160, 'CC BY 4.0', '2025-12-12', true]]);
    const m = photosOf('lot9', 'mingi-ateez').filter((p) => p.slot === 3);
    expect(m.map((p) => [p.sha1, p.width, p.height, p.focal.x, p.focal.y, p.zoom])).toEqual([[MINGI_NEW, 861, 1080, 44, 20, 114]]);
    const sql = sqlOf('143c-photo-swap.sql');
    for (const p of [...y, ...m]) for (const v of [p.sha1]) expect(sql).toContain(v);
    for (const v of [y[0]!.page, y[0]!.url]) expect(sql).toContain(v);
  });
  it('the new photo of Yeosang is from another day than his other live photos', () => {
    const others = [...photosOf('lot6', 'yeosang-ateez').filter((p) => p.status === 'auto' || p.status === 'approved'), ...photosOf('lot9', 'yeosang-ateez')].filter((p) => p.sha1 !== AIRPORT);
    expect(others.map((p) => p.date)).not.toContain('2025-12-12');
  });
});

async function liveDb(): Promise<PGlite> {
  const db = await prodDb();
  await run(db, build([]).sql);
  const exp = JSON.parse(readFileSync(EXPORT, 'utf8'));
  await db.exec('delete from public.cards_panoramas; delete from public.cards_catalog; delete from public.cards_photos; delete from public.cards_entities');
  const put = (t: string, v: unknown) => db.query(`insert into public.${t} select * from jsonb_populate_recordset(null::public.${t}, $1::jsonb)`, [JSON.stringify(v)]);
  await put('cards_entities', JSON.parse(readFileSync(ENT, 'utf8')));
  await put('cards_photos', exp.photos);
  await db.exec(`select setval(pg_get_serial_sequence('public.cards_photos', 'id'), (select max(id) from public.cards_photos))`);
  await put('cards_catalog', exp.catalog);
  await put('cards_panoramas', exp.panoramas);
  return db;
}

describe.skipIf(!have)('143c on the export of production, after 142, 143 and 143b', () => {
  it('swaps the photos, waits for the files, runs once, and its rollback never brings the deleted photo back', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T12:00:00Z'));
    try {
      const db = await liveDb();
      await expect(run(db, sqlOf('143c-photo-swap.sql'))).rejects.toThrow(/143-ladder6\.sql is not applied/);
      for (const f of ['142-photo-data-1.sql', '143-ladder6.sql', '143b-ladder6.sql']) await run(db, sqlOf(f));
      // Cards publish #5: every file cut but the three failures
      await db.exec(`update public.cards_photos set storage_path = 'cut-' || id where storage_path is null and status in ('auto', 'approved') and not (sha1 in ('${GONE}', '${MINGI_OLD}') and zoom is not null)`);
      expect(await rows(db, CARDS)).toEqual([
        expect.objectContaining({ n: 126, r: 'SR', i: false, sha1: MINGI_OLD }), expect.objectContaining({ n: 142, r: 'R', i: true, sha1: GONE }), expect.objectContaining({ n: 1309, r: 'UR', i: false, sha1: GONE })]);
      const total = await one<number>(db, 'select count(*) from public.cards_catalog');
      const others = await one<string>(db, `select md5(string_agg(to_jsonb(c)::text, '|' order by c.card_no)) from public.cards_catalog c where c.card_no not in (126, 142, 1309)`);

      expect((await run(db, sqlOf('143c-photo-swap.sql'))).join('\n')).toMatch(/3 cards wait for Cards publish/);
      const after = [
        { n: 126, r: 'SR', i: false, s: true, sha1: MINGI_NEW, slot: 3, fx: 44, fy: 20, zoom: 114 },
        { n: 142, r: 'R', i: false, s: false, sha1: AIRPORT, slot: 3, fx: 80, fy: 30, zoom: null },
        { n: 1309, r: 'UR', i: false, s: false, sha1: AIRPORT, slot: 5, fx: 70, fy: 25, zoom: 130 }];
      expect(await rows(db, CARDS)).toEqual(after);
      expect(await one<number>(db, 'select count(*) from public.cards_catalog')).toBe(total);
      expect(await one<string>(db, `select md5(string_agg(to_jsonb(c)::text, '|' order by c.card_no)) from public.cards_catalog c where c.card_no not in (126, 142, 1309)`)).toBe(others);
      expect(await one<number>(db, `select count(*) from public.cards_photos where sha1 = '${GONE}' and status in ('auto', 'approved')`)).toBe(0);
      const done = await one<string>(db, STATE);
      expect((await run(db, sqlOf('143c-photo-swap.sql'))).join('\n')).toMatch(/already applied/);
      expect(await one<string>(db, STATE)).toBe(done);

      // the publish sets the files: the three cards enter the packs
      await db.exec(`update public.cards_photos set storage_path = 'cut-' || id where storage_path is null and status = 'approved'`);
      expect((await rows<{ i: boolean }>(db, CARDS)).map((x) => x.i)).toEqual([true, true, true]);

      await run(db, sqlOf('143c-photo-swap.rollback.sql'));
      expect(await rows(db, CARDS)).toEqual([
        expect.objectContaining({ n: 126, i: false, sha1: MINGI_OLD }), expect.objectContaining({ n: 142, i: false, sha1: null }), expect.objectContaining({ n: 1309, i: false, sha1: null })]);
      expect(await one<number>(db, `select count(*) from public.cards_photos where sha1 = '${GONE}' and status in ('auto', 'approved')`)).toBe(0);
      expect((await run(db, sqlOf('143c-photo-swap.rollback.sql'))).join('\n')).toMatch(/nothing to undo/);
      await db.close();
    } finally { vi.useRealTimers(); }
  });
});
