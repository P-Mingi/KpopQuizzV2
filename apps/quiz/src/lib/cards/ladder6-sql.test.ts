// Bunnyverse Cards, lot CARDS-LADDER-6: proof of docs/pending-migrations/cards/143-ladder6.sql (built by ladder6-sql.ts) on PGlite, in the state production
// has (the bundle 099 to 115, 116 to 118, then the real 142). Invented subjects only. Checked: one DO block with its header and no dash; it refuses without
// 142, between 23:50 and 00:30 UTC (the clock is faked in the test), and for an age locked subject; it adds the new photos (and a fallback twin with its zoom),
// numbers the new cards at apply time (max + 1, in the order of the units, then C U R SR UR L), keeps the number of a card already numbered, builds a group Gold
// with its panorama, activates an idol with six editions, keeps every owned copy; a second run says "already applied"; a subject whose rows changed is left
// alone; a failing check rolls the whole file back; the rollback gives the state before back exactly.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { build, failsWith, prodDb, run } from './parts-fixture';
import { buildLadder6, type L6Data, type L6NewPhoto, type L6Unit } from './ladder6-sql';
import { CARDS_SQL, one, rows } from './sql-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}${String.fromCharCode(0x2026)}]`);
const U9 = '00000000-0000-4000-8000-0000000000f9';
const ADA = 'idol:l6-ada';
const BO = 'idol:l6-bo';
const GG = 'group:l6-gg';
const MINOR = 'idol:l6-minor';
const SQL142 = readFileSync(path.join(CARDS_SQL, '142-photo-data-1.sql'), 'utf8');

const STATE = `select md5(string_agg(t, E'\\n' order by t)) from (
  select 'c' || to_jsonb(c)::text as t from public.cards_catalog c union all select 'p' || to_jsonb(p)::text from public.cards_photos p
  union all select 'z' || to_jsonb(z)::text from public.cards_panoramas z union all select 'e' || to_jsonb(e)::text from public.cards_entities e
  union all select 'o' || to_jsonb(o)::text from public.cards_owned o) x`;

const sha = (s: string): string => s.split('').map((c) => c.charCodeAt(0).toString(16)).join('').padEnd(40, '0').slice(0, 40);

/** The world is built with the clock of the test at noon UTC (the bundle refuses 23:50 to 00:30 by the real clock: a night run must not fail here). */
async function world(): Promise<PGlite> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
  try {
    return await worldAt();
  } finally {
    vi.useRealTimers();
  }
}

async function worldAt(): Promise<PGlite> {
  const db = await prodDb();
  await run(db, build([]).sql);
  await db.exec(`insert into public.cards_entities (id, kind, name, sort_key, active, lock_reasons) values
    ('${ADA}', 'idol', 'Ada', 'zzz-l6-ada', true, '{"L": "photo"}'), ('${BO}', 'idol', 'Bo', 'zzz-l6-bo', false, '{}'),
    ('${GG}', 'group', 'GG', 'zzz-l6-gg', true, '{}'), ('${MINOR}', 'idol', 'Mi', 'zzz-l6-mi', true, '{}')`);
  await db.exec(`update public.cards_entities set age_lock = true where id = '${MINOR}'`);
  const ins = async (entity: string, slot: number, w: number, h: number, status: string, parts: number | null): Promise<number> => {
    const r = await db.query<{ id: number }>(`insert into public.cards_photos (entity_id, slot, source, source_page, file_url, author, licence, licence_url, share_alike, checked_at,
        source_width, source_height, status, quality, stage, focal_x, focal_y, event_date, parts, sha1, storage_path, file_focal_x, file_focal_y)
      values ($1, $2, 'commons', $3, 'https://upload.wikimedia.org/x.jpg', 'A', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0', false, '2026-11-17',
        $4, $5, $6, 4, false, 50, 30, $7, $8, $9, $10, 50, 30) returning id`,
    [entity, slot, `https://commons.wikimedia.org/wiki/File:${entity.replace(':', '_')}_${slot}.jpg`, w, h, status, `2025-01-${String(10 + slot)}`, parts, sha(`${entity}${slot}`),
      status === 'pending' ? null : `${entity.slice(5)}-s${slot}`]);
    return r.rows[0]!.id;
  };
  // Ada: three live photos, C and U cards in the packs, an L card numbered and out of the packs
  const a1 = await ins(ADA, 1, 1700, 2000, 'auto', null);
  const a2 = await ins(ADA, 2, 1300, 2000, 'auto', null);
  await ins(ADA, 3, 1300, 2000, 'auto', null);
  await ins(ADA, 4, 1300, 2000, 'pending', null);
  await ins(BO, 1, 1500, 2200, 'auto', null);
  const g1 = await ins(GG, 1, 3000, 1500, 'auto', 2);
  await ins(GG, 2, 4600, 1700, 'auto', 3);
  const n = async (no: number, entity: string, rarity: string, edition: string, photo: number | null, inPacks: boolean, part = 0): Promise<void> => {
    await db.query(`insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, small_2x) values ($1, $2, $3, $4, $5, $6, $7, $8, false)`,
      [no, `BV1-${String(no).padStart(4, '0')}`, entity, rarity, edition, photo, inPacks, part]);
  };
  const max = await one<number>(db, 'select coalesce(max(card_no), 0) from public.cards_catalog');
  await n(max + 1, ADA, 'C', 'std', a1, true);
  await n(max + 2, ADA, 'U', 'stage', a2, true);
  await n(max + 3, ADA, 'L', 'full', null, false);
  await n(max + 4, GG, 'C', 'std', g1, true, 1);
  await n(max + 5, GG, 'C', 'std', g1, true, 2);
  await db.exec(`insert into auth.users (id) values ('${U9}')`);
  await db.exec(`insert into public.cards_owned (user_id, card_no, copies) values ('${U9}', ${max + 3}, 2)`);
  await run(db, SQL142);
  return db;
}

const np = (key: string, slot: number, o: Partial<L6NewPhoto> = {}): L6NewPhoto => ({
  key, slot, page: `https://commons.wikimedia.org/wiki/File:${key}.jpg`, url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${key}.jpg`, sha1: sha(key), author: 'B', author_url: null,
  licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0', share_alike: false, date: '2025-06-01', event: 'a press call', stage: false, quality: 4,
  fx: 50, fy: 30, zoom: null, width: 1400, height: 2100, parts: null, twin: false, note: 'Ladder 6 test', ...o,
});

/** The prior state of a subject, read from the database (what the export shows). */
async function prior(db: PGlite, entity: string): Promise<Pick<L6Unit, 'photos' | 'cards' | 'panos'>> {
  return {
    photos: (await rows<{ id: number; status: string; slot: number; focal_x: number; focal_y: number }>(db, 'select id, status, slot, focal_x, focal_y from public.cards_photos where entity_id = $1 order by id', [entity]))
      .map((p) => ({ id: Number(p.id), status: p.status, slot: p.slot, fx: p.focal_x, fy: p.focal_y })),
    cards: (await rows<{ card_no: number; rarity: string; part: number; photo_id: number | null; in_packs: boolean }>(db, `select card_no, rarity, part, photo_id, in_packs from public.cards_catalog where entity_id = $1 order by card_no`, [entity]))
      .map((c) => ({ no: c.card_no, rarity: c.rarity as 'C', part: c.part, photo: c.photo_id === null ? null : Number(c.photo_id), in_packs: c.in_packs })),
    panos: (await rows<{ pano_no: number; photo_id: number | null }>(db, 'select pano_no, photo_id from public.cards_panoramas where entity_id = $1 order by pano_no', [entity])).map((z) => ({ no: z.pano_no, photo: z.photo_id === null ? null : Number(z.photo_id) })),
  };
}

async function data(db: PGlite): Promise<L6Data> {
  const ada = await prior(db, ADA);
  const a = ada.photos;
  const pend = a.find((p) => p.status === 'pending')!;
  const bo = await prior(db, BO);
  const gg = await prior(db, GG);
  const units: L6Unit[] = [
    {
      entity: ADA, ...ada, lock: { old: { L: 'photo' }, new: {} }, activate: false, approve: [{ id: pend.id, note: 'Ladder 6 test: accepted' }],
      // R: a new photo, SR: the pending photo, UR: a fallback twin of slot 1 (a zoomed framing), L: the numbered card gets slot 3
      add: [np('ada-new', 5), np('ada-twin', 6, { twin: true, sha1: sha(`${ADA}1`), page: 'https://commons.wikimedia.org/wiki/File:idol_l6-ada_1.jpg', zoom: 120, fx: 50, fy: 30, width: 1700, height: 2000 })],
      editions: [{ rarity: 'R', photo: 'ada-new' }, { rarity: 'SR', photo: pend.id }, { rarity: 'UR', photo: 'ada-twin' }, { rarity: 'L', photo: a.find((p) => p.slot === 3)!.id }],
      final: ['C', 'U', 'R', 'SR', 'UR', 'L'],
    },
    {
      entity: BO, ...bo, lock: null, activate: true, approve: [],
      add: [np('bo-2', 2), np('bo-3', 3), np('bo-4', 4), np('bo-5', 5), np('bo-6', 6)],
      editions: [{ rarity: 'C', photo: bo.photos[0]!.id }, { rarity: 'U', photo: 'bo-2' }, { rarity: 'R', photo: 'bo-3' }, { rarity: 'SR', photo: 'bo-4' }, { rarity: 'UR', photo: 'bo-5' }, { rarity: 'L', photo: 'bo-6' }],
      final: ['C', 'U', 'R', 'SR', 'UR', 'L'],
    },
    {
      entity: GG, ...gg, lock: null, activate: false, approve: [], add: [],
      editions: [{ rarity: 'UR', photo: gg.photos.find((p) => p.slot === 2)!.id, parts: 3 }], final: ['C', 'UR'],
    },
  ];
  const max = await one<number>(db, 'select max(card_no) from public.cards_catalog');
  return { checked_on: '2026-12-11', export: 'test', units, expect: { units: 3, created: 5 + 3 + 0 + 0, panoramas: 1, photos: 9, approved: 1, activated: 1, kept: 1, maxCard: max + 8, maxPano: 1, inPacksAfterPublish: null } };
}

afterEach(() => vi.useRealTimers());

const SQL141 = readFileSync(path.join(CARDS_SQL, '141-new-types.sql'), 'utf8');
/** The tables 141 reads besides the cards (public.groups and public.idols of 124, the stand-ins of its own proof). */
const GROUPS = `
create table if not exists public.groups (id serial primary key, name text not null unique, slug text not null unique, inception_date date);
create table if not exists public.idols (id serial primary key, group_id integer not null references public.groups(id), name text not null, birth_date date, wikidata_qid text, active boolean not null default true, ord integer not null default 0);
insert into public.groups (name, slug, inception_date) values ('GG', 'l6-gg', make_date(2016, 3, 5));
-- a group of the seed of 141: it gives fact and quiz cards, numbered by 141 at its own apply time
insert into public.cards_entities (id, kind, name, sort_key, active) values ('group:aespa', 'group', 'aespa', 'zzz-aespa', true);
`;

describe('143-ladder6.sql on the state production has', () => {
  it('builds a file of the house form, without a dash', async () => {
    const db = await world();
    const out = buildLadder6(await data(db));
    for (const [text, tag] of [[out.sql, 'c143'], [out.rollback, 'r143']] as const) {
      const code = text.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
      expect(code.startsWith(`do $${tag}$`)).toBe(true);
      expect(code.endsWith(`end $${tag}$;`)).toBe(true);
      expect(DASH.test(text)).toBe(false);
    }
  });

  it('refuses without 142, at night and for an age locked subject', async () => {
    const db = await world();
    const d = await data(db);
    const sql = buildLadder6(d).sql;
    expect(await failsWith(db, sql, '23:55')).toMatch(/refused between 23:50 and 00:30/);
    expect(await failsWith(db, sql, '00:10')).toMatch(/refused between 23:50 and 00:30/);
    await db.exec('drop table public.cards_photodata1_log');
    expect(await failsWith(db, sql)).toMatch(/142-photo-data-1.sql is not applied/);
    await db.exec('create table public.cards_photodata1_log (id int)');
    const mi = { ...d.units[0]!, entity: MINOR };
    const notes = await run(db, buildLadder6({ ...d, units: [mi, ...d.units.slice(1)], expect: { ...d.expect, units: 3 } }).sql);
    expect(notes.join('\n')).toMatch(/left alone: the age lock/);
  });

  it('applies: numbers at apply time, keeps a number, adds the twin with its zoom, builds the group Gold, activates; a second run changes nothing; rollback restores', async () => {
    const db = await world();
    const before = await one<string>(db, STATE);
    const d = await data(db);
    const lNo = (await one<number>(db, `select card_no from public.cards_catalog where entity_id = '${ADA}' and rarity = 'L'`));
    const max0 = await one<number>(db, 'select max(card_no) from public.cards_catalog');
    const out = buildLadder6(d);
    const notes = (await run(db, out.sql)).join('\n');
    expect(notes).toMatch(/3 subjects applied, 0 already applied, 0 left alone/);
    // numbers: Ada R SR UR first, then Bo C..L, then the group Gold parts 1 to 3
    const nums = await rows<{ entity_id: string; rarity: string; part: number; card_no: number; num: string }>(db, `select entity_id, rarity, part, card_no, num from public.cards_catalog where card_no > ${max0} order by card_no`);
    expect(nums.map((r) => `${r.entity_id.replace(/^\w+:l6-/, '')}:${r.rarity}${r.part || ''}`)).toEqual(['ada:R', 'ada:SR', 'ada:UR', 'bo:C', 'bo:U', 'bo:R', 'bo:SR', 'bo:UR', 'bo:L', 'gg:UR1', 'gg:UR2', 'gg:UR3']);
    expect(nums.map((r) => r.card_no)).toEqual(Array.from({ length: 12 }, (_, i) => max0 + 1 + i));
    expect(nums[0]!.num).toBe(`BV1-${String(max0 + 1).padStart(4, '0')}`);
    // the numbered L card keeps its number, has its photo, loses its lock reason
    expect(await one<number>(db, `select card_no from public.cards_catalog where entity_id = '${ADA}' and rarity = 'L'`)).toBe(lNo);
    expect(await one<boolean>(db, `select photo_id is not null and in_packs from public.cards_catalog where card_no = ${lNo}`)).toBe(true);
    expect(await one<unknown>(db, `select lock_reasons from public.cards_entities where id = '${ADA}'`)).toEqual({});
    expect(await one<number>(db, `select copies from public.cards_owned where card_no = ${lNo}`)).toBe(2);
    // the twin: a second row of slot 1's photo, zoom 120, never the same row as the C card
    const tw = await rows<{ zoom: number; sha1: string }>(db, `select zoom, sha1 from public.cards_photos where entity_id = '${ADA}' and zoom is not null`);
    expect(tw).toHaveLength(1);
    expect(await one<number>(db, `select count(*) from public.cards_photos where entity_id = '${ADA}' and sha1 = '${tw[0]!.sha1}'`)).toBe(2);
    // new photos have no file: their cards are out of the packs until the workflow cuts them; Bo is active
    expect(await one<boolean>(db, `select in_packs from public.cards_catalog where entity_id = '${ADA}' and rarity = 'R'`)).toBe(false);
    expect(await one<boolean>(db, `select in_packs from public.cards_catalog where entity_id = '${BO}' and rarity = 'C'`)).toBe(true);
    expect(await one<boolean>(db, `select active from public.cards_entities where id = '${BO}'`)).toBe(true);
    // the group Gold: three parts and a panorama on the first one
    expect(await one<number>(db, `select count(*) from public.cards_panoramas where entity_id = '${GG}' and rarity = 'UR' and parts = 3`)).toBe(1);
    expect(await one<number>(db, `select first_card from public.cards_panoramas where entity_id = '${GG}'`)).toBe(max0 + 10);
    // the workflow cuts a new photo: the trigger of 103 puts its cards in the packs
    await db.exec(`update public.cards_photos set storage_path = 'cut-ada-new' where entity_id = '${ADA}' and source_page like '%ada-new.jpg'`);
    expect(await one<boolean>(db, `select in_packs from public.cards_catalog where entity_id = '${ADA}' and rarity = 'R'`)).toBe(true);
    // a second run says so and changes nothing
    const mid = await one<string>(db, STATE);
    expect((await run(db, out.sql)).join('\n')).toMatch(/already applied \(3 subjects\)/);
    expect(await one<string>(db, STATE)).toBe(mid);
    // the rollback gives the first state back (after undoing the cut of the test)
    await db.exec(`update public.cards_photos set storage_path = null where entity_id = '${ADA}' and source_page like '%ada-new.jpg'`);
    expect((await run(db, out.rollback)).join('\n')).toMatch(/3 subjects given back, 0 left alone/);
    expect(await one<string>(db, STATE)).toBe(before);
    expect(await one<unknown>(db, `select to_regclass('public.cards_ladder6_log')`)).toBeNull();
    expect(await one<number>(db, `select count(*) from information_schema.columns where table_name = 'cards_photos' and column_name = 'zoom'`)).toBe(0);
  });

  it('both orders with 141 give the same cards (numbers are max + 1 at apply time, a card of another type is never renumbered)', async () => {
    const shape = async (db: PGlite): Promise<string> => JSON.stringify(await rows(db, `select entity_id, rarity, part, photo_id from public.cards_catalog c where to_jsonb(c) ->> 'variant' is null and entity_id like '%l6-%' order by entity_id, rarity, part`));
    const a = await world();
    await a.exec(GROUPS);
    const dA = await data(a);
    await run(a, buildLadder6(dA).sql);
    await run(a, SQL141);
    const b = await world();
    await b.exec(GROUPS);
    const dB = await data(b);
    await run(b, SQL141);
    await run(b, buildLadder6(dB).sql);
    expect(await shape(a)).toBe(await shape(b));
    for (const db of [a, b]) expect(await one<number>(db, `select count(*) from public.cards_catalog c where to_jsonb(c) ->> 'variant' is not null`)).toBeGreaterThan(0);
    for (const db of [a, b]) {
      expect(await one<number>(db, 'select count(*) = max(card_no) and min(card_no) = 1 from public.cards_catalog')).toBe(true);
      expect(await one<number>(db, `select count(*) from public.cards_catalog c where to_jsonb(c) ->> 'variant' is not null and in_packs`)).toBe(0);
    }
    // 141 first: its cards were numbered before, so 143 numbers above them
    expect(await one<number>(b, `select min(card_no) from public.cards_catalog where entity_id = '${BO}'`)).toBeGreaterThan(await one<number>(a, `select min(card_no) from public.cards_catalog where entity_id = '${BO}'`));
  });

  it('a subject whose rows changed is left alone while the rest applies', async () => {
    const db = await world();
    const d = await data(db);
    await db.exec(`update public.cards_photos set focal_x = 40 where entity_id = '${BO}'`);
    const notes = (await run(db, buildLadder6(d).sql)).join('\n');
    expect(notes).toMatch(/idol:l6-bo left alone: photo/);
    expect(notes).toMatch(/2 subjects applied/);
  });

  it('a failing check rolls the whole file back (two cards on one framing)', async () => {
    const db = await world();
    const d = await data(db);
    // the twin with the same focal and no zoom is the same framing twice
    d.units[0]!.add[1]!.zoom = null;
    const before = await one<string>(db, STATE);
    expect(await failsWith(db, buildLadder6(d).sql)).toMatch(/same framing/);
    expect(await one<string>(db, STATE)).toBe(before);
  });

  it('the night clock is faked: the file, read by the real clock of the test, refuses at 23:55 and 00:10 and applies at noon', async () => {
    const db = await world();
    const sql = buildLadder6(await data(db)).sql;
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-12T23:55:00Z'));
      await expect(db.exec(sql)).rejects.toThrow(/refused between 23:50 and 00:30/);
      vi.setSystemTime(new Date('2026-12-13T00:10:00Z'));
      await expect(db.exec(sql)).rejects.toThrow(/refused between 23:50 and 00:30/);
      vi.setSystemTime(new Date('2026-12-13T12:00:00Z'));
      await db.exec(sql);
    } finally {
      vi.useRealTimers();
    }
    expect(await one<number>(db, 'select count(*) from public.cards_ladder6_log')).toBe(3);
    await db.close();
  });
});
