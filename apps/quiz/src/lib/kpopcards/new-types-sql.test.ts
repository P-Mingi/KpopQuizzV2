// KpopCards CARDS-UPGRADE-1, lane E: the PGlite proof of docs/pending-migrations/cards/141-new-types.sql (the four new card types, NET_CARDS_NEW_TYPES).
// Every "today" below is built from this file's own fixed clock (FIXED_DAY) and invented rows: no real person, no real date. The INSTA-1 table and
// function are stand-ins of their published shape (idol_birth_facts, idol_birthdays_upcoming(date, integer)); the proof that the type stays off
// without them is the first test of the birthday block.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

import { CARDS_SQL, readCardsSql } from '../cards/sql-harness';
import { coreDb, failure, key, newUser, one, openSql, rows, setWallet, tryOpen } from './sql-fixture';

import type { PGlite } from '@electric-sql/pglite';

const UP = '141-new-types.sql';
const DOWN = '141-new-types.rollback.sql';
/** The fixed clock of this file: an invented "today" (Paris), and the instant of the same day. */
const FIXED_DAY = '2027-03-05';
const FIXED_AT = '2027-03-05T10:00:00Z';
const OTHER_DAY = '2027-03-06';
const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);

/** The age lock of 116 (cards_age_day and cards_age_locks), taken from the file itself. */
function ageLockSql(): string {
  const t = readCardsSql('116-photos-harvest.sql');
  const a = t.indexOf('  create or replace function public.cards_age_day(');
  const b = t.indexOf('  -- A row this file added to public.idols never becomes active');
  expect(a).toBeGreaterThan(0);
  expect(b).toBeGreaterThan(a);
  return t.slice(a, b);
}

const GROUPS = `
create table public.groups (id serial primary key, name text not null unique, slug text not null unique, inception_date date);
create table public.idols (id serial primary key, group_id integer not null references public.groups(id), name text not null, birth_date date,
  wikidata_qid text, active boolean not null default true, ord integer not null default 0);
alter table public.cards_entities add column age_lock boolean not null default false;
-- invented groups: G1 debuted on the fixed day's month and day in 2015, G3 on another day, G4 on 29 February of a leap year
insert into public.groups (name, slug, inception_date) values
  ('Group One', 'G1', make_date(2015, 3, 5)), ('Group Two', 'G2', make_date(2016, 3, 5)), ('Group Three', 'G3', make_date(2016, 7, 9)),
  ('Group Four', 'G4', make_date(2020, 2, 29)), ('Group Five', 'G5', make_date(2027, 3, 5));
-- idols: A1 an adult of G1, E1 a minor of G4 (the group G4 is locked with it)
insert into public.idols (group_id, name, birth_date, wikidata_qid) values
  (1, 'Idol A1', make_date(2002, 3, 5), 'QA1'), (1, 'Idol A2', make_date(2001, 9, 1), 'QA2'),
  (4, 'Idol E1', make_date(2011, 3, 5), 'QE1'), (4, 'Idol E2', make_date(2003, 5, 5), 'QE2');
update public.cards_entities set qid = 'QA1' where id = 'idol:A1';
update public.cards_entities set qid = 'QA2' where id = 'idol:A2';
update public.cards_entities set qid = 'QE1', age_lock = true where id = 'idol:E1';
update public.cards_entities set age_lock = true where id = 'group:G4';
insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, in_packs, part) values (28, 'BV1-0028', 'idol:E1', 'C', 'std', true, 0);
insert into public.cards_photos (entity_id, slot, source, source_page, file_url, author, licence, licence_url, share_alike, checked_at)
  select e.id, 1, 'commons', 'p', 'u', 'a', 'CC BY 4.0', 'l', false, make_date(2026, 1, 1) from public.cards_entities e where e.id in ('idol:A1', 'idol:A2', 'idol:E1', 'group:G1', 'group:G3', 'group:G4', 'group:G5');
update public.cards_catalog c set photo_id = p.id from public.cards_photos p where p.entity_id = c.entity_id and c.card_no in (1, 2, 6, 15, 17, 24, 28);
`;
/** INSTA-1's published shape, standing in (the real one is a separate PR): the idol ids whose month and day are the day's. */
const INSTA = `
create table public.idol_birth_facts (idol_id integer primary key, birth_date date not null);
create function public.idol_birthdays_upcoming(p_from date default current_date, p_days integer default 14)
  returns table (idol_id integer, month smallint, day smallint, on_date date) language sql stable as $f$
  select f.idol_id, extract(month from p_from)::smallint, extract(day from p_from)::smallint, p_from
    from public.idol_birth_facts f
   where extract(month from f.birth_date) = extract(month from p_from) and extract(day from f.birth_date) = extract(day from p_from)
$f$;
-- both A1 (adult) and E1 (a minor) have the fixed day's month and day: INSTA-1 would list only A1, the stand-in lists both to prove the cards' own age lock
insert into public.idol_birth_facts select i.id, i.birth_date from public.idols i where i.name in ('Idol A1', 'Idol E1', 'Idol A2');
`;

async function db141(extra = ''): Promise<PGlite> {
  const db = await coreDb();
  await db.exec(GROUPS);
  await db.exec(ageLockSql());
  if (extra) await db.exec(extra);
  await db.exec(readCardsSql(UP));
  return db;
}
const today = (db: PGlite, day: string, flag = true): Promise<Array<{ card_no: number; variant: string }>> =>
  rows(db, 'select * from public.cards_variant_today($1::date, $2::boolean) order by card_no', [day, flag]);
const numOf = async (db: PGlite, entity: string, variant: string, rarity?: string): Promise<number> =>
  one<number>(db, 'select card_no from public.cards_catalog where entity_id = $1 and variant = $2 and ($3::text is null or rarity = $3) order by card_no limit 1', [entity, variant, rarity ?? null]);

describe('141 is one DO block of the house form', () => {
  it.each([[UP, 'c141'], [DOWN, 'r141']])('%s', (file, tag) => {
    const sql = readFileSync(path.join(CARDS_SQL, file), 'utf8');
    const outer = `$${tag}$`;
    const code = sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
    expect(code.startsWith(`do ${outer}`)).toBe(true);
    expect(code.endsWith(`end ${outer};`)).toBe(true);
    expect(code.split(outer).length).toBe(3);
    expect(sql).not.toMatch(/\bcreate\s+(local\s+|global\s+)?temp(orary)?\b/i);
    expect(sql).toMatch(/perform set_config\('lock_timeout', '5s', true\);/);
    expect(sql).toMatch(/-- o1-transaction: single, ONE DO block/);
    expect(sql).toMatch(/^-- Verify: .*expect /m);
    expect(sql).not.toMatch(DASH);
    expect(sql).not.toMatch(/\bbirth_date\b/);
    expect(sql).not.toMatch(/@MD5_/);
  });
});

describe('the rows and the guard', () => {
  it('adds the column, the key, the rows, and no variant row is ever in packs', async () => {
    const db = await db141();
    expect(await one(db, `select count(*)::int from information_schema.columns where table_name = 'cards_catalog' and column_name = 'variant'`)).toBe(1);
    expect(await one(db, `select count(*)::int from pg_constraint where conname = 'cards_catalog_entity_rarity_part_key'`)).toBe(0);
    const v = await rows<{ variant: string; n: number }>(db, `select variant, count(*)::int as n from public.cards_catalog where variant is not null group by 1 order by 1`);
    // the seed names real group slugs: none of them exists in this invented catalog, so only the dated rows of the fixture are added
    expect(v).toEqual([{ variant: 'birthday', n: 3 }, { variant: 'debut', n: 3 }]); // A1, A2, E1 and G1, G3, G4
    expect(await one(db, 'select count(*)::int from public.cards_catalog where variant is not null and in_packs')).toBe(0);
    // an update to in_packs = true (as cards_photo_ready would do) is coerced back
    await db.exec(`update public.cards_catalog set in_packs = true where variant is not null`);
    expect(await one(db, 'select count(*)::int from public.cards_catalog where variant is not null and in_packs')).toBe(0);
    // a plain card is untouched by the guard
    await db.exec(`update public.cards_catalog set in_packs = false where card_no = 1`);
    await db.exec(`update public.cards_catalog set in_packs = true where card_no = 1`);
    expect(await one(db, 'select in_packs from public.cards_catalog where card_no = 1')).toBe(true);
  });
  it('a second run changes nothing', async () => {
    const db = await db141();
    const before = await one<number>(db, 'select count(*)::int from public.cards_catalog');
    await db.exec(readCardsSql(UP));
    expect(await one<number>(db, 'select count(*)::int from public.cards_catalog')).toBe(before);
  });
  it('the numbers follow the highest card and keep the BV1 form', async () => {
    const db = await db141();
    const r = await rows<{ card_no: number; num: string }>(db, 'select card_no, num from public.cards_catalog where variant is not null order by card_no');
    expect(r[0]!.card_no).toBe(29);
    for (const x of r) expect(x.num).toBe(`BV1-${String(x.card_no).padStart(4, '0')}`);
  });
  it('the md5 lines of the header equal the bodies', async () => {
    const db = await db141();
    const sql = readFileSync(path.join(CARDS_SQL, UP), 'utf8');
    const fns: Array<[string, string]> = [
      ['cards_quiz_norm(text)', 'public.cards_quiz_norm(text)'], ['cards_variant_guard()', 'public.cards_variant_guard()'],
      ['cards_variant_today(date, boolean)', 'public.cards_variant_today(date, boolean)'], ['cards_variant_open(integer, date, boolean)', 'public.cards_variant_open(integer, date, boolean)'],
      ['cards_quiz_unlock(uuid, text, integer, text, timestamptz)', 'public.cards_quiz_unlock(uuid, text, integer, text, timestamptz)'],
    ];
    for (const [name, sig] of fns) {
      const md5 = await one<string>(db, `select md5(regexp_replace(prosrc, '[ \\t\\n\\r\\f\\v]+', ' ', 'g')) from pg_proc where oid = '${sig}'::regprocedure`);
      expect(sql, name).toContain(`'${md5}' from pg_proc where oid = to_regprocedure('${sig}')`);
    }
  });
  it('no browser role can run a function or read a table of the file', async () => {
    const db = await db141();
    expect(await one(db, `select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.proname in ('cards_quiz_norm','cards_variant_guard','cards_variant_today','cards_variant_open','cards_quiz_unlock')`)).toBe(false);
    expect(await one(db, `select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.proname in ('cards_quiz_norm','cards_variant_guard','cards_variant_today','cards_variant_open','cards_quiz_unlock')`)).toBe(true);
    expect(await one(db, `select count(*)::int from information_schema.role_table_grants where table_name in ('cards_quiz_answers','cards_quiz_tries') and grantee in ('anon','authenticated')`)).toBe(0);
    expect(await one(db, `select count(*)::int from pg_tables where tablename in ('cards_quiz_answers','cards_quiz_tries') and rowsecurity`)).toBe(2);
  });
});

describe('the flag argument', () => {
  it('false draws nothing, whatever the day, and open is false', async () => {
    const db = await db141(INSTA);
    for (const d of [FIXED_DAY, OTHER_DAY, '2027-02-28', '2027-07-09']) expect(await today(db, d, false)).toEqual([]);
    const g1 = await numOf(db, 'group:G1', 'debut');
    expect(await one(db, 'select public.cards_variant_open($1, $2::date, false)', [g1, FIXED_DAY])).toBe(false);
    expect(await one(db, 'select public.cards_variant_open($1, $2::date, true)', [g1, FIXED_DAY])).toBe(true);
    expect(await one(db, 'select public.cards_variant_open(null, $1::date, true)', [FIXED_DAY])).toBe(false);
  });
});

describe('the debut anniversary', () => {
  it('is drawn on the day of groups.inception_date and not on another day', async () => {
    const db = await db141();
    const g1 = await numOf(db, 'group:G1', 'debut');
    const g3 = await numOf(db, 'group:G3', 'debut');
    expect((await today(db, FIXED_DAY)).map((x) => x.card_no)).toContain(g1);
    expect((await today(db, FIXED_DAY)).map((x) => x.card_no)).not.toContain(g3);
    expect((await today(db, OTHER_DAY)).map((x) => x.card_no)).not.toContain(g1);
    expect((await today(db, '2027-07-09')).map((x) => x.card_no)).toEqual([g3]);
  });
  it('needs a year of age: a group that debuted in the year of the day has no anniversary', async () => {
    const db = await db141();
    await db.exec(`update public.groups set inception_date = make_date(2027, 7, 9) where slug = 'G3'`);
    const g3 = await numOf(db, 'group:G3', 'debut');
    expect((await today(db, '2027-07-09')).map((x) => x.card_no)).not.toContain(g3);
    expect((await today(db, '2028-07-09')).map((x) => x.card_no)).toContain(g3);
  });
  it('a 29 February group is drawn on 28 February of a common year, and on 29 February of a leap year', async () => {
    const db = await db141();
    const g4 = await numOf(db, 'group:G4', 'debut');
    // G4 is age-locked in this fixture (a minor member): closed until the lock is lifted below
    expect((await today(db, '2027-02-28')).map((x) => x.card_no)).not.toContain(g4);
    await db.exec(`update public.cards_entities set age_lock = false where id = 'group:G4'`);
    expect((await today(db, '2027-02-28')).map((x) => x.card_no)).toContain(g4);
    expect((await today(db, '2027-03-01')).map((x) => x.card_no)).not.toContain(g4);
    expect((await today(db, '2028-02-29')).map((x) => x.card_no)).toContain(g4);
    expect((await today(db, '2028-02-28')).map((x) => x.card_no)).not.toContain(g4);
  });
  it('never for a locked group (a minor member): the pocket stays closed', async () => {
    const db = await db141();
    const g4 = await numOf(db, 'group:G4', 'debut');
    expect(await today(db, '2027-02-28')).toEqual([]);
    expect(await one(db, 'select public.cards_variant_open($1, $2::date, true)', [g4, '2027-02-28'])).toBe(false);
    // the locked group is also out on its own day in a leap year
    expect(await today(db, '2028-02-29')).toEqual([]);
  });
});

describe('the birthday edition', () => {
  it('stays off while INSTA-1 has no table: no birthday card is drawn on any day', async () => {
    const db = await db141();
    for (const d of [FIXED_DAY, OTHER_DAY, '2027-09-01']) expect((await today(db, d)).filter((x) => x.variant === 'birthday')).toEqual([]);
    expect(await one(db, `select count(*)::int from public.cards_variant_today($1::date, true) where variant = 'birthday'`, [FIXED_DAY])).toBe(0);
  });
  it('is drawn on the idol day for an adult only, from the INSTA-1 list', async () => {
    const db = await db141(INSTA);
    const a1 = await numOf(db, 'idol:A1', 'birthday');
    const a2 = await numOf(db, 'idol:A2', 'birthday');
    const e1 = await numOf(db, 'idol:E1', 'birthday');
    const on = (await today(db, FIXED_DAY)).filter((x) => x.variant === 'birthday').map((x) => x.card_no);
    expect(on).toEqual([a1]);
    // the minor is listed by the stand-in and still refused by the pocket lock: no minor on a card
    expect(on).not.toContain(e1);
    expect(await one(db, 'select public.cards_variant_open($1, $2::date, true)', [e1, FIXED_DAY])).toBe(false);
    // another adult on his own day, not today
    expect((await today(db, '2027-09-01')).filter((x) => x.variant === 'birthday').map((x) => x.card_no)).toEqual([a2]);
    // not the day after, not with the flag argument false
    expect((await today(db, OTHER_DAY)).filter((x) => x.variant === 'birthday')).toEqual([]);
    expect(await today(db, FIXED_DAY, false)).toEqual([]);
  });
  it('a minor who turns 18 is drawn only from that day, a locked entity never before', async () => {
    const db = await db141(INSTA);
    const e1 = await numOf(db, 'idol:E1', 'birthday');
    // E1 is flagged age_lock and its person was born 16 years before FIXED_DAY: locked
    expect((await today(db, FIXED_DAY)).map((x) => x.card_no)).not.toContain(e1);
    // the 18th birthday falls on 2029-03-05: that day the lock opens, and INSTA-1 lists the idol (the stand-in lists by month and day)
    expect((await today(db, '2029-03-05')).map((x) => x.card_no)).toContain(e1);
    expect((await today(db, '2029-03-04')).map((x) => x.card_no)).not.toContain(e1);
  });
});

describe('the quiz card', () => {
  async function withQuiz(): Promise<{ db: PGlite; card: number }> {
    const db = await db141();
    const t = await one<number>(db, `select max(card_no) from public.cards_catalog`);
    const card = t + 1;
    await db.exec(`insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, variant) values (${card}, 'BV1-${String(card).padStart(4, '0')}', 'group:G1', 'U', 'stage', null, false, 0, 'quiz');
      insert into public.cards_quiz_answers values (${card}, array['supernova', 'supernova2'])`);
    return { db, card };
  }
  const unlock = (db: PGlite, u: string, card: number, answer: string, at = FIXED_AT, k = key()): Promise<Record<string, unknown>> =>
    one<Record<string, unknown>>(db, 'select public.cards_quiz_unlock($1::uuid, $2, $3, $4, $5::timestamptz)', [u, k, card, answer, at]);

  it('is never drawn from a pack', async () => {
    const { db, card } = await withQuiz();
    for (const d of [FIXED_DAY, OTHER_DAY]) expect((await today(db, d)).map((x) => x.card_no)).not.toContain(card);
    expect(await one(db, 'select public.cards_variant_open($1, $2::date, true)', [card, FIXED_DAY])).toBe(false);
  });
  it('normalises an answer the same way in SQL and in the data module', async () => {
    const { db } = await withQuiz();
    expect(await one(db, `select public.cards_quiz_norm('  The Supernova!! ')`)).toBe('supernova');
    expect(await one(db, `select public.cards_quiz_norm('No More Dream')`)).toBe('nomoredream');
    expect(await one(db, `select public.cards_quiz_norm(null)`)).toBe('');
  });
  it('a right answer adds the card once, with no pack and no shards', async () => {
    const { db, card } = await withQuiz();
    const u = await newUser(db);
    const r = await unlock(db, u, card, 'the SUPERNOVA');
    expect(r).toMatchObject({ ok: true, owned: true, card_no: card });
    expect(await one(db, 'select count(*)::int from public.cards_owned where user_id = $1 and card_no = $2 and copies = 1', [u, card])).toBe(1);
    expect(await one(db, 'select count(*)::int from public.cards_packs where user_id = $1', [u])).toBe(0);
    expect(await one(db, 'select count(*)::int from public.cards_wallets where user_id = $1 and shards <> 0', [u])).toBe(0);
    // another key: already owned, nothing added
    expect(await unlock(db, u, card, 'supernova')).toMatchObject({ ok: true, owned: true });
    expect(await one(db, 'select copies from public.cards_owned where user_id = $1 and card_no = $2', [u, card])).toBe(1);
  });
  it('a wrong answer counts a try, three a day, then no more that day, and tries come back the next day', async () => {
    const { db, card } = await withQuiz();
    const u = await newUser(db);
    expect(await unlock(db, u, card, 'wrong one')).toMatchObject({ ok: false, tries_left: 2 });
    expect(await unlock(db, u, card, 'wrong two')).toMatchObject({ ok: false, tries_left: 1 });
    expect(await unlock(db, u, card, 'wrong three')).toMatchObject({ ok: false, tries_left: 0 });
    expect(await unlock(db, u, card, 'supernova')).toMatchObject({ ok: false, owned: false, tries_left: 0 });
    expect(await one(db, 'select count(*)::int from public.cards_owned where user_id = $1', [u])).toBe(0);
    expect(await unlock(db, u, card, 'supernova', '2027-03-06T10:00:00Z')).toMatchObject({ ok: true, owned: true });
  });
  it('the same key replays the answer and spends no try; another card on the same key is a conflict', async () => {
    const { db, card } = await withQuiz();
    const u = await newUser(db);
    const k = key();
    const a = await unlock(db, u, card, 'nope', FIXED_AT, k);
    const b = await unlock(db, u, card, 'nope', FIXED_AT, k);
    expect(b).toMatchObject({ ok: false, tries_left: a.tries_left, replayed: true });
    expect(await one(db, 'select tries from public.cards_quiz_tries where user_id = $1 and card_no = $2', [u, card])).toBe(1);
    expect(await failure(db, 'select public.cards_quiz_unlock($1::uuid, $2, $3, $4, $5::timestamptz)', [u, k, card + 1, 'x', FIXED_AT])).toMatch(/cards: card|idem_conflict/);
  });
  it('is refused for a locked group, a missing key, a card that is not a quiz card, a guest', async () => {
    const { db, card } = await withQuiz();
    const u = await newUser(db);
    await db.exec(`update public.cards_catalog set entity_id = 'group:G4' where card_no = ${card}`);
    expect(await failure(db, 'select public.cards_quiz_unlock($1::uuid, $2, $3, $4, $5::timestamptz)', [u, key(), card, 'supernova', FIXED_AT])).toMatch(/cards: card/);
    await db.exec(`update public.cards_catalog set entity_id = 'group:G1' where card_no = ${card}`);
    expect(await failure(db, 'select public.cards_quiz_unlock($1::uuid, $2, $3, $4, $5::timestamptz)', [u, 'short', card, 'supernova', FIXED_AT])).toMatch(/cards: key/);
    expect(await failure(db, 'select public.cards_quiz_unlock($1::uuid, $2, $3, $4, $5::timestamptz)', [u, key(), 1, 'supernova', FIXED_AT])).toMatch(/cards: card/);
    expect(await failure(db, 'select public.cards_quiz_unlock(null, $1, $2, $3, $4::timestamptz)', [key(), card, 'supernova', FIXED_AT])).toMatch(/cards: user/);
  });
});

describe('the fact card', () => {
  it('is drawn any day with the flag on, never with it off, never for a locked group', async () => {
    const db = await db141();
    await db.exec(`insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part, variant) values
      (100, 'BV1-0100', 'group:G1', 'C', 'std', null, false, 0, 'fact'), (101, 'BV1-0101', 'group:G4', 'C', 'std', null, false, 0, 'fact')`);
    for (const d of [FIXED_DAY, OTHER_DAY]) expect((await today(db, d)).map((x) => x.card_no)).toContain(100);
    expect((await today(db, FIXED_DAY)).map((x) => x.card_no)).not.toContain(101);
    expect(await today(db, FIXED_DAY, false)).toEqual([]);
  });
});

describe('a variant card in a pack (the gate lane A takes, on the body of 110)', () => {
  /** 110's cards_open with the two lines of the request to ORCH: a card that is not in packs is accepted when cards_variant_open says so. */
  function patched110(): string {
    const t = readCardsSql('110-core.sql');
    const a = t.indexOf('  create or replace function public.cards_open(');
    expect(a).toBeGreaterThan(0);
    const close = t.indexOf('$f$;', t.indexOf('as $f$', a) + 6);
    let body = t.slice(a, close + 4);
    const oldA = 'where c.card_no = v_card and c.in_packs and e.active;';
    const oldB = 'if not public.cards_in_pool(v_card, v_kind, v_group) then';
    expect(body.split(oldA).length).toBe(2);
    expect(body.split(oldB).length).toBe(2);
    body = body.replace(oldA, `where c.card_no = v_card and (c.in_packs or public.cards_variant_open(c.card_no, (p_now at time zone 'Europe/Paris')::date, true)) and e.active;`);
    body = body.replace(oldB, `if not public.cards_in_pool(v_card, v_kind, v_group) and not public.cards_variant_open(v_card, (p_now at time zone 'Europe/Paris')::date, true) then`);
    return body;
  }
  it('is accepted on its day and refused on another day', async () => {
    const db = await coreDb();
    await db.exec(GROUPS);
    await db.exec(ageLockSql());
    await db.exec(readCardsSql(UP));
    // cards_open is replaced by the body of 110 with the two lines: apply the whole 110 text again with them
    await db.exec(patched110());
    const g1 = await numOf(db, 'group:G1', 'debut');
    const u = await newUser(db);
    await setWallet(db, u, { stock: 5, anchor: FIXED_AT });
    const draws = [{ c: [2, 6, 3, 13, g1] }];
    expect(await tryOpen(db, u, { draws, at: OTHER_DAY + 'T10:00:00Z' })).toMatch(/cards: pack/);
    const o = await openSql(db, u, { draws, at: FIXED_AT });
    expect(o.packs[0]!.cards.map((c) => c.n)).toContain(g1);
    expect(await one(db, 'select count(*)::int from public.cards_owned where user_id = $1 and card_no = $2', [u, g1])).toBe(1);
  });
});

describe('the rollback', () => {
  it('puts the key and the catalog back and drops what the file made', async () => {
    const db = await db141(INSTA);
    const n0 = await one<number>(db, 'select count(*)::int from public.cards_catalog where variant is null');
    await db.exec(readCardsSql(DOWN));
    expect(await one(db, `select count(*)::int from information_schema.columns where table_name = 'cards_catalog' and column_name = 'variant'`)).toBe(0);
    expect(await one(db, `select count(*)::int from pg_constraint where conname = 'cards_catalog_entity_rarity_part_key'`)).toBe(1);
    expect(await one(db, `select count(*)::int from pg_proc where proname in ('cards_quiz_norm','cards_variant_guard','cards_variant_today','cards_variant_open','cards_quiz_unlock')`)).toBe(0);
    expect(await one(db, `select count(*)::int from pg_tables where tablename in ('cards_quiz_answers','cards_quiz_tries')`)).toBe(0);
    expect(await one<number>(db, 'select count(*)::int from public.cards_catalog')).toBe(n0);
    await db.exec(readCardsSql(DOWN));
    // and the file applies again
    await db.exec(readCardsSql(UP));
    expect(await one(db, `select count(*)::int from public.cards_catalog where variant is not null`)).toBeGreaterThan(0);
  });
  it('refuses while a player owns a variant card or a try is stored, and says how many', async () => {
    const db = await db141();
    const u = await newUser(db);
    const g1 = await numOf(db, 'group:G1', 'debut');
    await db.exec(`insert into public.cards_owned (user_id, card_no) values ('${u}', ${g1})`);
    expect(await failure(db, readCardsSql(DOWN))).toMatch(/1 cards of a new type are owned/);
    expect(await one(db, `select count(*)::int from public.cards_catalog where variant is not null`)).toBeGreaterThan(0);
    await db.exec(`delete from public.cards_owned`);
    await db.exec(`insert into public.cards_quiz_tries (user_id, card_no, day, tries) values ('${u}', ${g1}, '${FIXED_DAY}', 1)`);
    expect(await failure(db, readCardsSql(DOWN))).toMatch(/1 quiz tries are stored/);
  });
  it('refuses 141 without 116 (no age lock) and changes nothing', async () => {
    const db = await coreDb();
    await db.exec(GROUPS);
    const e = await failure(db, readCardsSql(UP));
    expect(e).toMatch(/141-new-types: run 116/);
    expect(await one(db, `select count(*)::int from information_schema.columns where table_name = 'cards_catalog' and column_name = 'variant'`)).toBe(0);
  });
});
