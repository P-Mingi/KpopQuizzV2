// Bunnyverse Cards, lot PHOTO-DATA-1 of run O1: proof of docs/pending-migrations/cards/142-photo-data-1.sql and its rollback on PGlite, in the
// state production has (the bundle 099 to 115, 116, 117, 118), with the rows of 2026-12-09 that the file touches: the six photos and six numbered
// cards of idol:chaeryeong-itzy (photo 321 on BV1-0518, two rows on the stem of slot 6), the pending duo photos 1020 and 1165, a refused and an
// approved row on one stem (447 and 1393), a refused row alone on its stem, and an owned BV1-0523. Checked: the file is one DO block with its
// header and no dash; the moves of its data are the owner's rule of 119 (planSubject); it refuses between 23:50 and 00:30 UTC; it applies,
// a second run changes nothing, the rollback gives the state before back exactly; a subject changed since the check is left alone while the
// rest applies; a card of another type on photo 321 follows the standard card; a failing check rolls the whole file back.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { build, failsWith, prodDb, run } from './parts-fixture';
import { planSubject, type Rarity } from './photocheck-plan';
import { CARDS_SQL, one, rows } from './sql-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const FILE = readFileSync(path.join(CARDS_SQL, '142-photo-data-1.sql'), 'utf8');
const UNDO = readFileSync(path.join(CARDS_SQL, '142-photo-data-1.rollback.sql'), 'utf8');

const CH = 'idol:chaeryeong-itzy';
const U9 = '00000000-0000-4000-8000-0000000000e9';
const PAGE = (f: string): string => `https://commons.wikimedia.org/wiki/File:${f}`;

/** Every row of the tables 142 touches, as one fingerprint. */
const STATE = `select md5(string_agg(t, E'\\n' order by t)) from (
  select 'c' || to_jsonb(c)::text as t from public.cards_catalog c union all select 'p' || to_jsonb(p)::text from public.cards_photos p
  union all select 'e' || to_jsonb(e)::text from public.cards_entities e union all select 'o' || to_jsonb(o)::text from public.cards_owned o) x`;

interface Ph { id: number; entity: string; slot: number; status: string; w: number; h: number; page: string; stem: string | null; stage?: boolean }
const PHOTOS: Ph[] = [
  { id: 318, entity: CH, slot: 1, status: 'auto', w: 3030, h: 2160, page: PAGE('10112026_CHAERYONG_MUSINSA_BEAUTY_PHOTOCALL_5.png'), stem: 'chaeryeong-itzy-50-30' },
  { id: 319, entity: CH, slot: 2, status: 'approved', w: 1334, h: 1780, page: PAGE('Lee_Chae-Ryeong_220729.jpg'), stem: 'chaeryeong-itzy-s2-50-30', stage: true },
  { id: 320, entity: CH, slot: 3, status: 'auto', w: 1606, h: 2160, page: PAGE('10072026_CHAERYEONG_ITZY_AIRPORT_DEPARTURE_1.png'), stem: 'chaeryeong-itzy-s3-50-30' },
  { id: 321, entity: CH, slot: 4, status: 'auto', w: 1621, h: 2160, page: PAGE('18052026_ITZY_YUNA_1.png'), stem: 'chaeryeong-itzy-s4-50-30' },
  { id: 322, entity: CH, slot: 5, status: 'auto', w: 1481, h: 1964, page: PAGE('18112025_CHAERYEONG_ITZY_2.png'), stem: 'chaeryeong-itzy-s5-50-30' },
  { id: 323, entity: CH, slot: 6, status: 'rejected', w: 1361, h: 1810, page: PAGE('18112025_CHAERYEONG_ITZY_1.png'), stem: 'chaeryeong-itzy-s6-50-30' },
  { id: 1376, entity: CH, slot: 6, status: 'approved', w: 1390, h: 1791, page: PAGE('ITZY_CHAERYEONG_Photo_Call.png'), stem: 'chaeryeong-itzy-s6-50-30' },
  { id: 1020, entity: 'idol:seungkwan-seventeen', slot: 6, status: 'pending', w: 1200, h: 1800, page: PAGE('DK_SK_Serenade_1.jpg'), stem: null },
  { id: 1165, entity: 'idol:the8-seventeen', slot: 6, status: 'pending', w: 1200, h: 1800,
    page: PAGE('Yoon_Jeong-han,_Xu_Minghao_during_a_fan_signing_event_in_June_2017.png'), stem: null },
  { id: 447, entity: 'idol:gaeul-ive', slot: 2, status: 'rejected', w: 1200, h: 1800, page: PAGE('Gaeul_old.jpg'), stem: 'gaeul-ive-s2-50-30' },
  { id: 1393, entity: 'idol:gaeul-ive', slot: 2, status: 'approved', w: 1200, h: 1800, page: PAGE('Gaeul_new.jpg'), stem: 'gaeul-ive-s2-50-30' },
  { id: 999, entity: 'idol:pd-alone', slot: 1, status: 'rejected', w: 1200, h: 1800, page: PAGE('Alone.jpg'), stem: 'pd-alone-50-30' },
];
const CARDS: [number, string, string, number][] = [
  [518, 'C', 'std', 321], [519, 'U', 'stage', 319], [520, 'R', 'holo', 1376], [521, 'SR', 'era', 320], [522, 'UR', 'gold', 322], [523, 'L', 'full', 318],
  [552, 'C', 'std', 1393],
];

/** Production with 118 applied and the rows of 2026-12-09 the file touches. */
async function world(): Promise<PGlite> {
  const db = await prodDb();
  await run(db, build([]).sql);
  const subjects = [...new Set(PHOTOS.map((p) => p.entity))];
  for (const id of subjects) {
    await db.query(`insert into public.cards_entities (id, kind, name, sort_key, active) values ($1, 'idol', $2, $3, true)
      on conflict (id) do update set active = true, lock_reasons = '{}'::jsonb`, [id, id.slice(5), `zzz-${id}`]);
  }
  await db.exec(`delete from public.cards_catalog where card_no in (${CARDS.map((c) => c[0]).join(', ')})
    or entity_id in (${subjects.map((s) => `'${s}'`).join(', ')})`);
  for (const p of PHOTOS) {
    await db.query(`insert into public.cards_photos (id, entity_id, slot, source, source_page, file_url, author, licence, licence_url, share_alike, checked_at,
        source_width, source_height, status, quality, stage, focal_x, focal_y, sha1, storage_path, file_focal_x, file_focal_y, review_note)
      values ($1, $2, $3, 'commons', $4, 'https://upload.wikimedia.org/x.jpg', 'A', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0', false, '2026-11-16',
        $5, $6, $7, 4, $8, 50, 30, lpad(to_hex($1::bigint), 40, '0'), $9, $10, $10, 'checked')`,
    [p.id, p.entity, p.slot, p.page, p.w, p.h, p.status, p.stage === true, p.stem, p.stem ? 50 : null]);
    if (p.stem) await db.query(`update public.cards_photos set file_focal_y = 30 where id = $1`, [p.id]);
  }
  for (const [no, rarity, edition, photo] of CARDS) {
    const entity = PHOTOS.find((p) => p.id === photo)!.entity;
    await db.query(`insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, small_2x)
      values ($1, $2, $3, $4, $5, $6, true, 0, false)`, [no, `BV1-${String(no).padStart(4, '0')}`, entity, rarity, edition, photo]);
  }
  await db.exec(`insert into auth.users (id) values ('${U9}')`);
  await db.exec(`insert into public.cards_owned (user_id, card_no, copies) values ('${U9}', 523, 2)`);
  return db;
}

const cardsOf = (db: PGlite): Promise<{ card_no: number; photo_id: number | null; in_packs: boolean }[]> =>
  rows(db, `select card_no, photo_id::integer as photo_id, in_packs from public.cards_catalog where card_no between 518 and 523 order by card_no`);

describe('142-photo-data-1.sql: the file', () => {
  it('is one DO block with its header, a rollback of one DO block, and no dash or ellipsis', () => {
    for (const [text, tag] of [[FILE, 'c142'], [UNDO, 'c142r']] as const) {
      expect(text.match(new RegExp(`^do \\$${tag}\\$`, 'gm'))?.length).toBe(1);
      expect(text.trimEnd().endsWith(`end $${tag}$;`)).toBe(true);
      expect(text).toMatch(/^-- o1-transaction: single, ONE DO block/m);
      expect(/[—–…]/.test(text)).toBe(false);
      expect(/\bborn\b/i.test(text)).toBe(false);
    }
    expect(FILE.match(/^-- Verify: /gm)?.length).toBeGreaterThanOrEqual(12);
    expect(FILE).toMatch(/^-- Undo: {3}142-photo-data-1\.rollback\.sql/m);
  });

  it('moves the photos of the subject by the owner rule of 119 (the best photo on the rarest edition kept, the rarest editions leave)', () => {
    const ladder: Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];
    const editions = ladder.map((rarity) => ({ rarity, cards: 1 }));
    const current = { C: 321, U: 319, R: 1376, SR: 320, UR: 322, L: 318 };
    // the order 119 and 123 gave (the best first): 318, 322, 320, 1376; 319 is the on-stage photo, wherever it ranks
    const ranked = [318, 322, 320, 1376];
    const data = JSON.parse(FILE.slice(FILE.indexOf('$pd$') + 4, FILE.lastIndexOf('$pd$'))) as { subject: { cards: { rarity: Rarity; old: number; new: number | null }[]; lock: { new: object } } };
    const want = Object.fromEntries(data.subject.cards.filter((c) => c.new !== null).map((c) => [c.rarity, c.new]));
    for (let at = 0; at <= ranked.length; at++) {
      const order = [...ranked.slice(0, at), 319, ...ranked.slice(at)];
      const plan = planSubject(editions, order.map((id) => ({ id, parts: 1, fullOk: true, stage: id === 319 })), current);
      expect(plan.assign).toEqual(want);
      expect(plan.dropped).toEqual(['L']);
      expect(plan.lock).toEqual(data.subject.lock.new);
    }
    expect(data.subject.cards.map((c) => [c.rarity, c.old])).toEqual(Object.entries(current));
  });
});

describe('142-photo-data-1.sql on PGlite', () => {
  it('refuses between 23:50 and 00:30 UTC and changes nothing', async () => {
    const db = await world();
    const before = await one<string>(db, STATE);
    for (const t of ['23:55', '00:10']) expect(await failsWith(db, FILE, t)).toMatch(/refused between 23:50 and 00:30 UTC/);
    expect(await one<string>(db, STATE)).toBe(before);
    await db.close();
  });

  it('applies, changes nothing on a second run, and the rollback gives the state before back exactly', async () => {
    const db = await world();
    const before = await one<string>(db, STATE);
    const notices = await run(db, FILE);
    expect(notices.join('\n')).toMatch(/idol:chaeryeong-itzy: applied; cards with a new photo 4, out of the packs 1, cards of another type moved 0/);
    expect(notices.join('\n')).toMatch(/photos refused 3, photos that are not live and gave up their stem 4, already applied 0, left alone 0/);
    expect(await cardsOf(db)).toEqual([
      { card_no: 518, photo_id: 1376, in_packs: true }, { card_no: 519, photo_id: 319, in_packs: true }, { card_no: 520, photo_id: 320, in_packs: true },
      { card_no: 521, photo_id: 322, in_packs: true }, { card_no: 522, photo_id: 318, in_packs: true }, { card_no: 523, photo_id: null, in_packs: false },
    ]);
    expect(await one(db, `select lock_reasons from public.cards_entities where id = '${CH}'`)).toEqual({ L: 'photo' });
    expect(await rows(db, `select id::integer as id, status from public.cards_photos where id in (321, 1020, 1165) order by id`))
      .toEqual([{ id: 321, status: 'rejected' }, { id: 1020, status: 'rejected' }, { id: 1165, status: 'rejected' }]);
    expect(await one(db, `select review_note from public.cards_photos where id = 321`)).toMatch(/^PHOTO-DATA-1 2026-12-09 \(file 142\), replaced: /);
    // only a live photo names a stem; the live rows keep theirs
    expect(await one(db, `select count(*)::integer from public.cards_photos where status not in ('auto', 'approved') and (storage_path is not null or file_focal_x is not null)`)).toBe(0);
    expect(await one(db, `select count(*)::integer from (select storage_path from public.cards_photos where storage_path is not null group by 1 having count(*) > 1) x`)).toBe(0);
    expect(await one(db, `select storage_path from public.cards_photos where id = 1393`)).toBe('gaeul-ive-s2-50-30');
    expect(await one(db, `select storage_path from public.cards_photos where id = 1376`)).toBe('chaeryeong-itzy-s6-50-30');
    // the owned copy stays; the log holds every changed row, unreadable by the browser roles
    expect(await one(db, `select copies::integer from public.cards_owned where user_id = '${U9}' and card_no = 523`)).toBe(2);
    expect(await rows(db, `select kind, count(*)::integer as n from public.cards_photodata1_log group by kind order by kind`))
      .toEqual([{ kind: 'card', n: 5 }, { kind: 'photo', n: 6 }, { kind: 'subject', n: 1 }]);
    expect(await one(db, `select count(*)::integer from public.cards_photodata1_log where new is null`)).toBe(0);
    expect(await rows(db, `select relrowsecurity as rls, has_table_privilege('anon', 'public.cards_photodata1_log', 'select') as anon,
      has_table_privilege('authenticated', 'public.cards_photodata1_log', 'select') as auth from pg_class where oid = 'public.cards_photodata1_log'::regclass`))
      .toEqual([{ rls: true, anon: false, auth: false }]);
    // a second run
    const after = await one<string>(db, STATE);
    const again = await run(db, FILE);
    expect(again.join('\n')).toMatch(/idol:chaeryeong-itzy: already applied/);
    expect(again.join('\n')).toMatch(/photos refused 0, photos that are not live and gave up their stem 0, already applied 3, left alone 0/);
    expect(await one<string>(db, STATE)).toBe(after);
    // the rollback, twice
    expect((await run(db, UNDO)).join('\n')).toMatch(/12 rows given back; cards_photodata1_log dropped/);
    expect(await one<string>(db, STATE)).toBe(before);
    expect(await one(db, `select to_regclass('public.cards_photodata1_log')`)).toBeNull();
    expect((await run(db, UNDO)).join('\n')).toMatch(/nothing to undo/);
    expect(await one<string>(db, STATE)).toBe(before);
    await db.close();
  });

  it('leaves the subject alone when one of its rows changed since the check, and still applies the rest', async () => {
    const db = await world();
    await db.exec(`update public.cards_catalog set photo_id = 320 where card_no = 520`);
    const notices = (await run(db, FILE)).join('\n');
    expect(notices).toMatch(/idol:chaeryeong-itzy left alone: BV1-0520 changed since the check of 2026-12-09/);
    expect(notices).toMatch(/photos refused 2, photos that are not live and gave up their stem 3/);
    expect(await one(db, `select status from public.cards_photos where id = 321`)).toBe('auto');
    expect(await one(db, `select photo_id::integer from public.cards_catalog where card_no = 518`)).toBe(321);
    expect(await one(db, `select lock_reasons from public.cards_entities where id = '${CH}'`)).toEqual({});
    expect(await one(db, `select count(*)::integer from public.cards_photodata1_log where kind <> 'photo'`)).toBe(0);
    await db.close();
  });

  it('gives a card of another type on photo 321 the new photo of the standard card, and the rollback gives 321 back', async () => {
    const db = await world();
    // what 141 does: a variant column, the unique key with it, and a birthday card that reuses the photo of the standard card
    await db.exec(`alter table public.cards_catalog add column variant text;
      alter table public.cards_catalog drop constraint if exists cards_catalog_entity_rarity_part_key;
      alter table public.cards_catalog drop constraint if exists cards_catalog_entity_rarity_key;
      insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, small_2x, variant)
        values (1300, 'BV1-1300', '${CH}', 'R', 'holo', 321, false, 0, false, 'birthday')`);
    const before = await one<string>(db, STATE);
    expect((await run(db, FILE)).join('\n')).toMatch(/cards of another type moved 1/);
    expect(await rows(db, `select photo_id::integer as photo_id, in_packs from public.cards_catalog where card_no = 1300`)).toEqual([{ photo_id: 1376, in_packs: false }]);
    expect(await one(db, `select count(*)::integer from public.cards_catalog where photo_id = 321`)).toBe(0);
    await run(db, UNDO);
    expect(await one<string>(db, STATE)).toBe(before);
    await db.close();
  });

  it('rolls the whole file back when a check after the writes fails', async () => {
    const db = await world();
    // a card in the packs with no photo (a refused photo would be taken out of the packs by cards_photos_ready when part C clears its stem):
    // the check refuses the file, nothing is changed
    await db.exec(`insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, small_2x)
      values (1301, 'BV1-1301', 'idol:pd-alone', 'C', 'std', null, true, 0, false)`);
    const before = await one<string>(db, STATE);
    expect(await failsWith(db, FILE)).toMatch(/a card in the packs has no photo or a photo that is not live \(nothing is changed\)/);
    expect(await one<string>(db, STATE)).toBe(before);
    expect(await one(db, `select to_regclass('public.cards_photodata1_log')`)).toBeNull();
    await db.close();
  });
});
