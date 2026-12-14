// Bunnyverse Cards, lot CARDS-LADDER-6: 143b-ladder6.sql, the two subjects 143 left alone. The committed file is what its generator writes, its two units are the
// units of 143 but for the two photos 142 refused, and (when the export of production is under out/ladder6, git-ignored) the whole story replays on PGlite:
// export, 142, 143 (two subjects left alone, 173 cards), 143b (the 5 cards), a second run, and the rollbacks.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { build, prodDb, run } from './parts-fixture';
import { buildLadder6b, LADDER6B, LADDER6B_MAX_BEFORE, ladder6bUnits, unitsOf143 } from './ladder6b-sql';
import { CARDS_SQL, one, rows } from './sql-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

const sqlOf = (f: string): string => readFileSync(path.join(CARDS_SQL, f), 'utf8');
const OUT = path.resolve(__dirname, '../../../../../out/ladder6');
const EXPORT = path.join(OUT, 'cards-live-2026-12-10.json');
const ENT = path.join(OUT, 'cards-entities-2026-12-10.json');
const have = existsSync(EXPORT) && existsSync(ENT);
const STATE = `select md5(string_agg(t, E'\\n' order by t)) from (
  select 'c' || to_jsonb(c)::text as t from public.cards_catalog c union all select 'p' || to_jsonb(p)::text from public.cards_photos p
  union all select 'z' || to_jsonb(z)::text from public.cards_panoramas z union all select 'e' || to_jsonb(e)::text from public.cards_entities e
  union all select 'l' || l.entity_id from public.cards_ladder6_log l) x`;
const PEOPLE = LADDER6B.map((x) => x.entity);

describe('143b-ladder6.sql, the file', () => {
  it('is what the generator writes from the committed 143, rollback included', () => {
    const out = buildLadder6b(sqlOf('143-ladder6.sql'));
    expect(out.sql).toBe(sqlOf('143b-ladder6.sql'));
    expect(out.rollback).toBe(sqlOf('143b-ladder6.rollback.sql'));
    expect(out.sql).not.toMatch(/[\u2013\u2014\u2026]/);
    expect(out.rollback).not.toMatch(/[\u2013\u2014\u2026]/);
  });
  it('holds the two units of 143 word for word, but for the photos 142 refused; no plan uses them', () => {
    const before = unitsOf143(sqlOf('143-ladder6.sql'));
    const after = ladder6bUnits(sqlOf('143-ladder6.sql'));
    expect(after.map((u) => u.entity)).toEqual(PEOPLE);
    for (const { entity, refused } of LADDER6B) {
      const a = before.find((u) => u.entity === entity)!;
      const b = after.find((u) => u.entity === entity)!;
      expect({ ...b, photos: null }).toEqual({ ...a, photos: null });
      expect(b.photos.filter((p, i) => p.status !== a.photos[i]!.status)).toEqual([expect.objectContaining({ id: refused, status: 'rejected' })]);
      expect(b.add.map((x) => x.sha1).length).toBeGreaterThan(0);
    }
  });
  it('gives no new photo of the day of another photo of the subject (a second framing is the same photo)', () => {
    for (const u of ladder6bUnits(sqlOf('143-ladder6.sql'))) {
      const fresh = u.add.filter((a) => !a.twin);
      const days = u.add.filter((a) => a.twin).map((a) => a.date);
      for (const f of fresh) expect(days).not.toContain(f.date);
    }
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

describe.skipIf(!have)('142, 143 then 143b on the export of production', () => {
  it('143 leaves exactly the two subjects alone because of 142; 143b gives their 5 cards; a second run changes nothing; both rollbacks hold', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
    try {
      const db = await liveDb();
      await run(db, sqlOf('142-photo-data-1.sql'));
      const start = await one<number>(db, 'select max(card_no) from public.cards_catalog');
      const n143 = (await run(db, sqlOf('143-ladder6.sql'))).join('\n');
      // the state the owner verified on 2026-12-12
      expect(n143).toMatch(/109 subjects applied, 0 already applied, 2 left alone/);
      for (const { entity, refused } of LADDER6B) expect(n143).toContain(`${entity} left alone: photo ${refused} changed since the export`);
      expect(await one<number>(db, 'select max(card_no) from public.cards_catalog')).toBe(LADDER6B_MAX_BEFORE);
      expect(LADDER6B_MAX_BEFORE - start).toBe(173);
      expect(await one<number>(db, 'select count(*) from public.cards_photos where zoom is not null')).toBe(107);
      const after143 = await one<string>(db, STATE);

      expect((await run(db, sqlOf('143b-ladder6.sql'))).join('\n')).toMatch(/143b-ladder6: 2 subjects applied, 0 already applied, 0 left alone/);
      expect(await rows(db, `select entity_id, string_agg(rarity, ' ' order by card_no) as r, min(card_no) as lo, max(card_no) as hi from public.cards_catalog where card_no > ${LADDER6B_MAX_BEFORE} group by 1 order by 1`))
        .toEqual([{ entity_id: 'idol:seungkwan-seventeen', r: 'UR L', lo: 1437, hi: 1438 }, { entity_id: 'idol:the8-seventeen', r: 'SR UR L', lo: 1439, hi: 1441 }]);
      for (const e of PEOPLE) {
        expect(await one<number>(db, `select count(distinct rarity) from public.cards_catalog where entity_id = '${e}' and photo_id is not null`)).toBe(6);
        expect(await one<number>(db, `select count(*) from (select photo_id from public.cards_catalog where entity_id = '${e}' group by 1 having count(*) > 1) x`)).toBe(0);
      }
      expect(await one<number>(db, 'select count(*) from public.cards_ladder6_log')).toBe(111);
      // the cards enter the packs once the publish workflow has cut the files, not before
      expect(await one<number>(db, `select count(*) from public.cards_catalog where card_no > ${LADDER6B_MAX_BEFORE} and in_packs`)).toBe(0);
      const done = await one<string>(db, STATE);
      expect((await run(db, sqlOf('143b-ladder6.sql'))).join('\n')).toMatch(/143b-ladder6: already applied/);
      expect(await one<string>(db, STATE)).toBe(done);

      expect((await run(db, sqlOf('143b-ladder6.rollback.sql'))).join('\n')).toMatch(/2 subjects given back, 0 left alone/);
      expect(await one<string>(db, STATE)).toBe(after143);
      await run(db, sqlOf('143b-ladder6.sql'));
      await db.exec(`update public.cards_photos set storage_path = 'cut-' || id where storage_path is null and status = 'approved'`);
      expect(await one<number>(db, `select count(*) from public.cards_catalog where card_no > ${LADDER6B_MAX_BEFORE} and in_packs`)).toBe(5);
      await db.close();
    } finally { vi.useRealTimers(); }
  });
});
