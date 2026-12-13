// AUTOMOD-1 (lane CMA): AM02-terms.sql and its rollback. The committed files must equal what am02-seed.ts writes for the DEFAULT_FILTER_ROWS of this tree;
// AM02_WRITE=1 rewrites them (see the header of AM02-terms.sql). PGlite then applies C01 to C06, AM01 and AM02 and compares the table with the lists.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_FILTER_ROWS } from '../filters/defaults';

import { am02RollbackSql, am02Sql, seedRows, starterRows } from './am02-seed';
import { apply, catalogue, failure, freshDb, one, readSql, rollbackOf, rows } from './harness';
import { evalVerify, verifyLines } from './verify-lines';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

const DIR = resolve(__dirname, '../../../../../../docs/pending-migrations/community');
const FILE = 'AM02-terms.sql';
const ROLLBACK = 'AM02-terms.rollback.sql';
const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql', 'AM01-automod.sql'] as const;

const seed = seedRows(DEFAULT_FILTER_ROWS);
const starter = starterRows(readFileSync(resolve(DIR, 'C04-safety.sql'), 'utf8'));
const wanted = { [FILE]: am02Sql(seed, starter), [ROLLBACK]: am02RollbackSql(starter) };

if (process.env.AM02_WRITE === '1') for (const [f, text] of Object.entries(wanted)) writeFileSync(resolve(DIR, f), text);

type T = { term: string; lang: string; category: string; action: string; near_name: boolean; mode: string; note: string | null; created_by: string | null };
const table = (db: Parameters<typeof rows>[0]): Promise<T[]> => rows<T>(db, `select term, lang, category, action, near_name, mode, note, created_by from public.cm_filter_terms order by category, term`);
const key = (r: { term: string; category: string }): string => `${r.category}\u0000${r.term}`;

describe('AM02 generator', () => {
  it('the committed files are what the generator writes (AM02_WRITE=1 rewrites them)', () => {
    for (const [f, text] of Object.entries(wanted)) expect(readFileSync(resolve(DIR, f), 'utf8') === text, `${f} is out of date: run ${'AM02_WRITE=1 vitest run src/lib/community/sql/am02.test.ts'}`).toBe(true);
  });

  it('normalises terms and languages, and refuses what the table cannot hold', () => {
    const base = { category: 'spam', action: 'flag', nearName: false } as const;
    expect(seedRows([{ ...base, term: '  Ｘ  Reader ', lang: 'EN' }])).toEqual([{ term: 'x reader', lang: 'en', category: 'spam', action: 'flag', near_name: false, mode: 'on', note: null }]);
    expect(seedRows([{ ...base, term: 'hotel', lang: 'EN' }, { ...base, term: 'HOTEL', lang: 'FR' }])).toHaveLength(1); // same term and category, same values: the first language wins
    expect(() => seedRows([{ ...base, term: 'a', lang: 'EN' }, { ...base, term: 'a', lang: 'EN', action: 'block' }])).toThrow(/listed twice/);
    expect(() => seedRows([{ ...base, term: 'a', lang: 'all' }])).toThrow(/language/);
    expect(() => seedRows([{ ...base, term: 'a', lang: 'EN', category: 'nonsense' as never }])).toThrow(/category/);
    expect(() => seedRows([{ ...base, term: 'a$j$b', lang: 'EN' }])).toThrow(/dollar/);
    expect(() => seedRows([{ ...base, term: '   ', lang: 'EN' }])).toThrow(/empty/);
    expect(seedRows([{ ...base, term: 'a', lang: 'EN', mode: 'shadow' }])[0]!.mode).toBe('shadow');
  });

  it('reads the 238 starter rows of C04', () => {
    expect(starter.length).toBe(238);
    expect(new Set(starter.map(key)).size).toBe(238);
  });

  it('the files have the shape the owner pastes: one DO block, Verify lines with expect, no em dash', () => {
    for (const [f, text] of Object.entries(wanted)) {
      expect(text.match(/^do \$am02r?\$$/gm)?.length, f).toBe(1);
      expect(text, f).not.toMatch(/[\u2013\u2014\u2026\u201c\u201d\u2018\u2019]/);
      expect(text, f).toContain('-- o1-transaction: single, ONE DO block');
      expect(verifyLines(text).length, f).toBeGreaterThanOrEqual(2);
    }
    expect(wanted[FILE]).toContain('AM02_WRITE=1');
  });
});

describe('AM02 on PGlite', () => {
  it('after C04 and AM01 the table holds the starter rows; AM02 brings it to DEFAULT_FILTER_ROWS, every Verify line holds, a second run changes nothing', async () => {
    const db = await freshDb([...PRIOR]);
    expect(await one(db, `select count(*) from public.cm_filter_terms`)).toBe(238);
    await apply(db, [FILE]);
    const got = await table(db);
    expect(got.map(({ term, lang, category, action, near_name, mode, note }) => ({ term, lang, category, action, near_name, mode, note })).sort((a, b) => (key(a) < key(b) ? -1 : 1)))
      .toEqual([...seed].sort((a, b) => (key(a) < key(b) ? -1 : 1)));
    expect(got.every((r) => r.created_by === null)).toBe(true);
    for (const v of verifyLines(readSql(FILE))) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    const cat = await catalogue(db);
    const before = await db.query(`select xmin::text, term from public.cm_filter_terms order by term, category`);
    await apply(db, [FILE]);
    expect(await catalogue(db)).toBe(cat);
    expect((await db.query(`select xmin::text, term from public.cm_filter_terms order by term, category`)).rows).toEqual(before.rows); // not one row was rewritten
    expect(await one(db, `select count(*) from public.cm_automod_settings where key = 'am02_terms_seed'`)).toBe(1);
  });

  it('refuses without AM01', async () => {
    expect(await failure(await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql']), readSql(FILE))).toMatch(/AM02: AM01 is not applied/);
  });

  it('updates a changed row, deletes a removed row, and never touches a row the owner owns', async () => {
    const db = await freshDb([...PRIOR]);
    const uid = '00000000-0000-4000-8000-0000000000d1';
    await db.exec(`insert into auth.users (id) values ('${uid}'); insert into public.profiles (id, username) values ('${uid}', 'am_owner');`);
    const some = starter.find((s) => seed.some((r) => key(r) === key(s)))!;
    const gone = starter.find((s) => !seed.some((r) => key(r) === key(s)));
    // a starter row the owner edited in the console (created_by set) keeps its owner values
    await db.exec(`update public.cm_filter_terms set action = 'flag', note = 'owner edit', created_by = '${uid}' where term = '${some.term.replaceAll("'", "''")}' and category = '${some.category}'`);
    // a row the lists no longer hold, born from C04, goes away; a row of the owner with a term outside the lists stays
    await db.exec(`insert into public.cm_filter_terms (term, lang, category, action, created_by) values ('owner only term', 'en', 'abuse', 'hold', '${uid}')`);
    await db.exec(`insert into public.cm_filter_terms (term, lang, category, action, mode) values ('stale seed term', 'en', 'abuse', 'hold', 'shadow')`);
    // a seed row whose values drifted is put back
    const drift = seed.find((r) => key(r) !== key(some) && starter.some((s) => key(s) === key(r)))!;
    await db.exec(`update public.cm_filter_terms set action = 'care', near_name = ${!drift.near_name}, mode = 'off' where term = '${drift.term.replaceAll("'", "''")}' and category = '${drift.category}'`);
    await apply(db, [FILE]);
    const got = new Map((await table(db)).map((r) => [key(r), r]));
    expect(got.get(key(some))).toMatchObject({ action: 'flag', note: 'owner edit', created_by: uid });
    expect(got.get(key({ term: 'owner only term', category: 'abuse' }))).toMatchObject({ created_by: uid });
    expect(got.has(key({ term: 'stale seed term', category: 'abuse' }))).toBe(true); // never seeded by AM02 or C04: a hand insert with no author stays, as it is not ours to delete
    expect(got.get(key(drift))).toMatchObject({ action: drift.action, near_name: drift.near_name, mode: drift.mode });
    if (gone) expect(got.has(key(gone))).toBe(false);
    // a term removed from the lists on a later run: simulate by planting it in the marker's keys
    await db.exec(`update public.cm_automod_settings set value = jsonb_set(value, '{keys}', (value -> 'keys') || '[["planted term", "spam"]]'::jsonb) where key = 'am02_terms_seed'`);
    await db.exec(`insert into public.cm_filter_terms (term, lang, category, action) values ('planted term', 'en', 'spam', 'flag')`);
    await apply(db, [FILE]);
    expect((await table(db)).some((r) => r.term === 'planted term')).toBe(false);
    expect((await table(db)).some((r) => r.term === 'owner only term')).toBe(true);
  });

  it('the rollback restores the C04 starter rows, removes the marker and the seeded rows, keeps the owner rows, and runs twice', async () => {
    const base = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql']);
    const baseRows = await rows(base, `select term, lang, category, action, near_name from public.cm_filter_terms order by category, term`);
    const db = await freshDb([...PRIOR]);
    const uid = '00000000-0000-4000-8000-0000000000d2';
    await db.exec(`insert into auth.users (id) values ('${uid}'); insert into public.profiles (id, username) values ('${uid}', 'am_owner2');`);
    await db.exec(`insert into public.cm_filter_terms (term, lang, category, action, created_by) values ('owner only term', 'en', 'abuse', 'hold', '${uid}')`);
    await apply(db, [FILE]);
    expect(await one(db, `select count(*) from public.cm_filter_terms`)).toBeGreaterThan(238);
    const rb = readSql(ROLLBACK);
    for (const v of verifyLines(rb)) expect(await evalVerify(db, v), `${v.sql} (before)`).not.toBe(v.expect);
    await db.exec(rb);
    const after = await table(db);
    expect(after.filter((r) => r.created_by === null).map(({ mode, note, created_by: _c, ...r }) => { expect(mode).toBe('on'); expect(note).toBeNull(); return r; })).toEqual(baseRows);
    expect(after.filter((r) => r.created_by !== null).map((r) => r.term)).toEqual(['owner only term']);
    expect(await one(db, `select count(*) from public.cm_automod_settings where key = 'am02_terms_seed'`)).toBe(0);
    for (const v of verifyLines(rb)) expect(await evalVerify(db, v), v.sql).toBe(v.expect);
    const cat = await catalogue(db);
    await db.exec(rb);
    expect(await catalogue(db)).toBe(cat);
    await apply(db, [FILE]); // and AM02 applies again
    expect(await one(db, `select count(*) from public.cm_automod_settings where key = 'am02_terms_seed'`)).toBe(1);
  });

  it('AM01 rollback is refused while AM02 is applied, and runs once AM02 is rolled back', async () => {
    const db = await freshDb([...PRIOR, FILE]);
    const am01rb = readSql(rollbackOf('AM01-automod.sql'));
    expect(await failure(db, am01rb)).toMatch(/AM01 rollback refused: AM02 is still applied, roll back AM02 first/);
    await db.exec(readSql(ROLLBACK));
    expect(await failure(db, am01rb)).toBeNull();
  });
});
