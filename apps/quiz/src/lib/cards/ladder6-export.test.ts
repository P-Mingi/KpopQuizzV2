// Bunnyverse Cards, lot CARDS-LADDER-6: the committed docs/pending-migrations/cards/143-ladder6.sql on the rows of the export of production of 2026-12-10
// (out/ladder6, git-ignored: the test skips when the export is not there). Checked: every subject applies, the numbers are max + 1 in the order of the units, the
// checks of the file hold, a second run says "already applied", the rollback gives the export state back.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { build, prodDb, run } from './parts-fixture';
import { oddsChip } from './opening-plan-v7';
import { PITY_UR, computeOdds, cardsOfRarity, indexPool } from './rules';
import type { PoolCard } from './types';
import { CARDS_SQL, one, rows } from './sql-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

const OUT = path.resolve(__dirname, '../../../../../out/ladder6');
const EXPORT = path.join(OUT, 'cards-live-2026-12-10.json');
const ENT = path.join(OUT, 'cards-entities-2026-12-10.json');
const have = existsSync(EXPORT) && existsSync(ENT) && existsSync(path.join(CARDS_SQL, '143-ladder6.sql'));
const STATE = `select md5(string_agg(t, E'\\n' order by t)) from (
  select 'c' || to_jsonb(c)::text as t from public.cards_catalog c union all select 'p' || to_jsonb(p)::text from public.cards_photos p
  union all select 'z' || to_jsonb(z)::text from public.cards_panoramas z union all select 'e' || to_jsonb(e)::text from public.cards_entities e) x`;

async function exportDb(): Promise<PGlite> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
  try {
    const db = await prodDb();
    await run(db, build([]).sql);
    const exp = JSON.parse(readFileSync(EXPORT, 'utf8'));
    const ents = JSON.parse(readFileSync(ENT, 'utf8'));
    await db.exec('delete from public.cards_panoramas; delete from public.cards_catalog; delete from public.cards_photos; delete from public.cards_entities');
    await db.query('insert into public.cards_entities select * from jsonb_populate_recordset(null::public.cards_entities, $1::jsonb)', [JSON.stringify(ents)]);
    await db.query('insert into public.cards_photos select * from jsonb_populate_recordset(null::public.cards_photos, $1::jsonb)', [JSON.stringify(exp.photos)]);
    await db.exec(`select setval(pg_get_serial_sequence('public.cards_photos', 'id'), (select max(id) from public.cards_photos))`);
    await db.query('insert into public.cards_catalog select * from jsonb_populate_recordset(null::public.cards_catalog, $1::jsonb)', [JSON.stringify(exp.catalog)]);
    await db.query('insert into public.cards_panoramas select * from jsonb_populate_recordset(null::public.cards_panoramas, $1::jsonb)', [JSON.stringify(exp.panoramas)]);
    await db.exec('create table if not exists public.cards_photodata1_log (id int)');
    return db;
  } finally {
    vi.useRealTimers();
  }
}

describe.skipIf(!have)('143-ladder6.sql on the export of production', () => {
  it('applies to every subject, keeps the checks, is idempotent and rolls back', async () => {
    const db = await exportDb();
    const before = await one<string>(db, STATE);
    const sql = readFileSync(path.join(CARDS_SQL, '143-ladder6.sql'), 'utf8');
    const undo = readFileSync(path.join(CARDS_SQL, '143-ladder6.rollback.sql'), 'utf8');
    const maxBefore = await one<number>(db, 'select max(card_no) from public.cards_catalog');
    const notes = (await run(db, sql)).join('\n');
    expect(notes).toMatch(/0 left alone/);
    const m = /(\d+) subjects applied/.exec(notes);
    expect(Number(m![1])).toBe(Number(/-- Rows:\s+(\d+) subjects/.exec(sql)![1]));
    const created = Number(/(\d+) new cards/.exec(sql)![1]);
    expect(await one<number>(db, 'select max(card_no) from public.cards_catalog')).toBe(maxBefore + created);
    expect(await one<number>(db, 'select count(*) from public.cards_catalog')).toBe(maxBefore + created);
    // the Verify lines that count rows
    for (const q of [
      `select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where c.in_packs and p.status not in ('auto', 'approved')`,
      `select count(*) from public.cards_catalog where in_packs and photo_id is null`,
      `select count(*) from public.cards_catalog c join public.cards_photos p on p.id = c.photo_id where p.entity_id <> c.entity_id`,
      `select count(*) from public.cards_panoramas z join public.cards_catalog c on c.card_no = z.first_card where z.photo_id is distinct from c.photo_id`,
      `select count(*) from (select entity_id, sha1 from public.cards_photos where status in ('auto', 'approved') and sha1 is not null group by 1, 2 having count(*) > 2) x`,
    ]) expect(await one<number>(db, q)).toBe(0);
    expect((await run(db, sql)).join('\n')).toMatch(/already applied/);
    expect((await run(db, undo)).join('\n')).toMatch(/subjects given back/);
    expect(await one<string>(db, STATE)).toBe(before);
    const left = await rows(db, `select to_regclass('public.cards_ladder6_log') as t`);
    expect(left[0]).toEqual({ t: null });
  });

  it('D8: the odds per rarity do not move, each card of a rarity is a little rarer, the pity and the "1 in N" line stand, the total is read from the rows', async () => {
    const db = await exportDb();
    const poolOf = async (): Promise<PoolCard[]> => (await rows<{ card_no: number; kind: string; rarity: string; entity_id: string }>(db,
      `select c.card_no, e.kind, c.rarity, c.entity_id from public.cards_catalog c join public.cards_entities e on e.id = c.entity_id where c.in_packs and e.active and to_jsonb(c) ->> 'variant' is null order by c.card_no`))
      .map((r) => ({ n: r.card_no, kind: r.kind as PoolCard['kind'], rarity: r.rarity as PoolCard['rarity'], entity: r.entity_id }));
    const before = await poolOf();
    const totalBefore = await one<number>(db, 'select count(*) from public.cards_catalog');
    await run(db, readFileSync(path.join(CARDS_SQL, '143-ladder6.sql'), 'utf8'));
    // the publish workflow cuts the new photos: their cards enter the packs
    await db.exec("update public.cards_photos set storage_path = 'cut-' || id where storage_path is null and status = 'approved'");
    const after = await poolOf();
    const totalAfter = await one<number>(db, 'select count(*) from public.cards_catalog');
    expect(after.length).toBeGreaterThan(before.length);
    expect(totalAfter).toBeGreaterThan(totalBefore);
    const o0 = computeOdds(before);
    const o1 = computeOdds(after);
    // 1. the odds of each rarity read the plan's weights of the rarities present: unchanged
    if (process.env.L6_PRINT) console.info(`D8 pool ${before.length} -> ${after.length} cards in the packs, numbered ${totalBefore} -> ${totalAfter}; card odds ${JSON.stringify(o1.card)} (same before: ${JSON.stringify(o0.card) === JSON.stringify(o1.card)}); subjects idol ${JSON.stringify(Object.fromEntries(Object.entries(o0.subjects ?? {}).map(([k, v]) => [k, v.idol])))} -> ${JSON.stringify(Object.fromEntries(Object.entries(o1.subjects ?? {}).map(([k, v]) => [k, v.idol])))}; chip ${oddsChip(Math.round(o1.card.L * 10) / 10)}`);
    expect(o1.card).toEqual(o0.card);
    expect(o1.fifth).toEqual(o0.fifth);
    expect(o1.available).toEqual(o0.available);
    // 2. each card of a rarity is a little rarer: its chance is the rarity share, over the subjects of its kind, over the cards of its subject
    const chance = (pool: PoolCard[], n: number): number => {
      const o = computeOdds(pool);
      const c = pool.find((x) => x.n === n)!;
      const subjects = o.subjects?.[c.rarity][c.kind] ?? 1;
      const mine = pool.filter((x) => x.entity === c.entity && x.rarity === c.rarity).length;
      return (o.card[c.rarity] / 100) * ((o.kinds[c.rarity][c.kind] ?? 100) / 100) / subjects / mine;
    };
    for (const r of ['C', 'U', 'R', 'SR', 'UR', 'L'] as const) {
      const card = before.find((x) => x.rarity === r && x.kind === 'idol')!;
      const p0 = chance(before, card.n);
      const p1 = chance(after, card.n);
      if (process.env.L6_PRINT) console.info(`D8 ${r} card ${card.n}: ${(p0 * 100).toFixed(4)}% -> ${(p1 * 100).toFixed(4)}% (1 in ${Math.round(1 / p0)} -> 1 in ${Math.round(1 / p1)} cards of a pack)`);
      expect(p1).toBeLessThan(p0);
      expect(p1).toBeGreaterThan(p0 * 0.5);
    }
    // 3. the pity reads the constant and the presence of a Gold, not the size of the pool
    expect(PITY_UR).toBe(30);
    expect(cardsOfRarity(indexPool(after), 'UR').length).toBeGreaterThan(cardsOfRarity(indexPool(before), 'UR').length);
    // 4. the "1 in N" line reads the Full Art odds of the pool: the same words before and after
    expect(oddsChip(Math.round(o1.card.L * 10) / 10)).toBe(oddsChip(Math.round(o0.card.L * 10) / 10));
    expect(oddsChip(Math.round(o1.card.L * 10) / 10)).toMatch(/^[\d.]+% of cards · 1 in \d+$/);
  });
});

describe('lot9/photos.json, read by the publish workflow', () => {
  const DATA = path.resolve(__dirname, '../../../../../docs/design/cards/data');
  const sql = readFileSync(path.join(CARDS_SQL, '143-ladder6.sql'), 'utf8');
  const data = JSON.parse(/\$l6\$([\s\S]*)\$l6\$/.exec(sql)![1]!) as { units: Array<{ entity: string; add: Array<{ page: string; slot: number; fx: number; fy: number; zoom: number | null; sha1: string; twin: boolean }> }> };
  const lot9 = JSON.parse(readFileSync(path.join(DATA, 'lot9/photos.json'), 'utf8')) as { subjects: Array<{ slug: string; photos: Array<{ page: string; slot: number; focal: { x: number; y: number }; zoom?: number; sha1: string; url: string; age: { ok: boolean } }> }> };
  // 143c-photo-swap.sql (2026-12-13) replaced two of these rows and added one: photo-swap-143c.test.ts checks those three against their SQL.
  const SWAPPED = new Set(['idol:yeosang-ateez 5', 'idol:mingi-ateez 3']);
  it('holds every new photo and every fallback row of 143, with its slot, focal point and zoom, so the workflow finds its original by source page', () => {
    for (const u of data.units) {
      const s = lot9.subjects.find((x) => `idol:${x.slug}` === u.entity || `group:${x.slug}` === u.entity);
      if (u.add.length === 0) continue;
      expect(s, u.entity).toBeDefined();
      for (const a of u.add) {
        if (SWAPPED.has(`${u.entity} ${a.slot}`)) continue;
        const p = s!.photos.find((x) => x.slot === a.slot);
        expect(p, `${u.entity} slot ${a.slot}`).toBeDefined();
        expect(p!.page).toBe(a.page);
        expect(p!.sha1).toBe(a.sha1);
        expect(p!.focal).toEqual({ x: a.fx, y: a.fy });
        expect(p!.zoom ?? null).toBe(a.zoom);
        expect(p!.age.ok).toBe(true);
        expect(p!.url).toMatch(/^https:\/\/upload\.wikimedia\.org\//);
      }
    }
    expect(lot9.subjects.reduce((n, s) => n + s.photos.length, 0)).toBe(data.units.reduce((n, u) => n + u.add.length, 0) + 1);
  });
  it('the files of a fallback row have their own stem (the zoom is in it) and the cleanup keeps it', async () => {
    const { stemOf, planRemovals } = await import('../../../scripts/cards/card-files.mjs');
    const tw = data.units.flatMap((u) => u.add.filter((a) => a.zoom !== null).map((a) => ({ slug: u.entity.split(':')[1]!, a })))[0]!;
    const zStem = stemOf(tw.slug, tw.a.slot, tw.a.fx, tw.a.fy, tw.a.zoom);
    expect(zStem).toMatch(/-z\d{3}$/);
    const current = new Map([[tw.slug, [{ slot: tw.a.slot, group: false, fx: tw.a.fx, fy: tw.a.fy, zoom: tw.a.zoom }]]]);
    const r = planRemovals([`${zStem}-1x.webp`, `${zStem}-2x.webp`, `${stemOf(tw.slug, tw.a.slot, tw.a.fx, tw.a.fy)}-1x.webp`], { known: [tw.slug], current });
    expect(r.keep).toEqual([`${zStem}-1x.webp`, `${zStem}-2x.webp`]);
    expect(r.remove).toHaveLength(1);
  });
});
