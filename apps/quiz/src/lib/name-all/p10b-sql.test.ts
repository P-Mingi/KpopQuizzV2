// KQ-FIX-1 P10b: proof of docs/pending-migrations/KQ-FIX-1-P10b.sql and its rollback on PGlite, on a made-up state shaped like the production read
// of 2026-12-14 (integrator): which members are active, which rows are inactive, which rows belong to the cards lot 6. The REAL cards guard
// (cards_age_day and cards_116_idols_guard, cut from docs/pending-migrations/cards/116-photos-harvest.sql) runs on the idols table, so the proof
// shows that KQ-FIX-1-P10.sql is refused on that state, that P10b is not, and that P10b never asks the guard for a row it refuses.
// No real id and no real date: ids are generated, and the only date is 1900-01-01, an obviously made-up adult date for the rows the guard allows.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const read = (f: string): string => readFileSync(path.join(REPO, 'docs/pending-migrations', f), 'utf8');
const P10 = read('KQ-FIX-1-P10.sql');
const UP = read('KQ-FIX-1-P10b.sql');
const DOWN = read('KQ-FIX-1-P10b.rollback.sql');
const HARVEST = read('cards/116-photos-harvest.sql');
const MADE_UP_ADULT = '1900-01-01';

/** The guard of the cards lot 6, as file 116 creates it (not a copy typed here: cut from the file at test time). */
function cardsGuardSql(): string {
  const cut = (start: string, end: string): string => {
    const a = HARVEST.indexOf(start);
    const b = HARVEST.indexOf(end, a);
    if (a < 0 || b < 0) throw new Error(`116-photos-harvest.sql: cannot find ${start}`);
    return HARVEST.slice(a, b + end.length);
  };
  return [
    cut('create or replace function public.cards_age_day(p_birth date)', '$f$;'),
    cut('create or replace function public.cards_116_idols_guard()', '$f$;'),
    cut('create trigger cards_116_idols_guard', ';'),
  ].join('\n');
}

const SCHEMA = `
create role anon nologin;
create role authenticated nologin;
create table public.groups (id integer primary key, slug text unique not null);
create table public.idols (
  id integer generated always as identity primary key, group_id integer not null references public.groups(id),
  name text not null, name_romanized text, name_hangul text, wikidata_qid text, active boolean not null default true,
  detached_at timestamptz, ord integer not null default 0, needs_review boolean not null default false, review_reason text,
  birth_date date, unique (group_id, name));
create table public.entity_sources (entity_type text not null, entity_id text not null, field text not null, source text not null,
  source_ref text, fetched_at timestamptz, unique (entity_type, entity_id, field, source));
create table public.cards_harvest_log (kind text not null, ref text not null, added_on date not null default current_date, primary key (kind, ref));
insert into public.groups (id, slug) values (12, 'illit'), (34, 'cortis'), (56, 'katseye'), (78, 'babymonster'), (90, 'hearts2hearts');
`;

const G = { illit: 12, cortis: 34, katseye: 56, babymonster: 78, hearts2hearts: 90 } as const;
const HELD: ReadonlyArray<[keyof typeof G, string]> = [['cortis', 'Keonho'], ['cortis', 'Seonghyeon'], ['hearts2hearts', 'A-na'], ['hearts2hearts', 'Ian'], ['hearts2hearts', 'Ye-on']];

let db: PGlite;
let notices: string[];

const idol = (gid: number, name: string, o: { active?: boolean; adult?: boolean; lot6?: boolean } = {}): string => [
  `insert into public.idols (group_id, name, active, ord, birth_date)
   values (${gid}, '${name}', ${o.active ?? true}, (select coalesce(max(ord), 0) + 1 from public.idols where group_id = ${gid}),
           ${o.adult ? `date '${MADE_UP_ADULT}'` : 'null'});`,
  o.lot6 ? `insert into public.cards_harvest_log (kind, ref) select 'idol', id::text from public.idols where group_id = ${gid} and name = '${name}';` : '',
].join('\n');

const run = async (sql: string): Promise<void> => {
  notices = [];
  await db.exec(sql, { onNotice: (n) => notices.push(n.message ?? '') });
};
const q = async <T = Record<string, unknown>>(sql: string): Promise<T[]> => (await db.query<T>(sql)).rows;
const activeCount = async (): Promise<Record<string, number>> => {
  const r = await q<{ slug: string; n: number }>(
    `select g.slug, count(i.id) filter (where i.active and i.detached_at is null)::int as n from public.groups g left join public.idols i on i.group_id = g.id group by g.slug`);
  return Object.fromEntries(r.map((x) => [x.slug, x.n]));
};
const activeOf = async (slug: keyof typeof G, name: string): Promise<boolean | undefined> =>
  (await q<{ active: boolean }>(`select active from public.idols where group_id = ${G[slug]} and name = '${name}'`))[0]?.active;
const snapshot = async (): Promise<string> => JSON.stringify([
  await q('select id, group_id, name, active, detached_at, ord, needs_review, review_reason from public.idols order by id'),
  await q('select entity_id, field from public.entity_sources order by 1, 2'),
  await q(`select to_regclass('public.kq_fix_1_p10b_reactivated')::text as t1, to_regclass('public.kq_fix_1_p10_reactivated')::text as t2`),
]);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  db = new PGlite();
  await db.exec(SCHEMA);
  await db.exec(cardsGuardSql());
  await db.exec([
    // ILLIT: four active, no row for Moka
    ...['Yunah', 'Minju', 'Wonhee', 'Iroha'].map((n) => idol(G.illit, n)),
    // KATSEYE: five active under the full names the table holds, no row for Yoonchae
    ...['Daniela Avanzini', 'Lara Raj', 'Manon Bannerman', 'Megan Skiendiel', 'Sophia Laforteza'].map((n) => idol(G.katseye, n)),
    // BABYMONSTER: four active; Ruka and Rora inactive, adults, not lot 6; Chiquita inactive, no date, not lot 6
    ...['Pharita', 'Asa', 'Rami', 'Ahyeon'].map((n) => idol(G.babymonster, n)),
    idol(G.babymonster, 'Ruka', { active: false, adult: true }),
    idol(G.babymonster, 'Rora', { active: false, adult: true }),
    idol(G.babymonster, 'Chiquita', { active: false }),
    // CORTIS: three active; Keonho and Seonghyeon inactive, lot 6, no date (the guard refuses them)
    ...['James', 'Juhoon', 'Martin'].map((n) => idol(G.cortis, n)),
    idol(G.cortis, 'Keonho', { active: false, lot6: true }),
    idol(G.cortis, 'Seonghyeon', { active: false, lot6: true }),
    // Hearts2Hearts: three active; Carmen and Juun inactive, lot 6, adults (allowed); A-na, Ian, Ye-on inactive, lot 6, no date (refused)
    ...['Jiwoo', 'Yuha', 'Stella'].map((n) => idol(G.hearts2hearts, n)),
    idol(G.hearts2hearts, 'Carmen', { active: false, adult: true, lot6: true }),
    idol(G.hearts2hearts, 'Juun', { active: false, adult: true, lot6: true }),
    idol(G.hearts2hearts, 'A-na', { active: false, lot6: true }),
    idol(G.hearts2hearts, 'Ian', { active: false, lot6: true }),
    idol(G.hearts2hearts, 'Ye-on', { active: false, lot6: true }),
  ].join('\n'));
});
afterEach(async () => {
  await db.close();
  vi.useRealTimers();
});

describe('the state of 2026-12-14', () => {
  it('KQ-FIX-1-P10.sql is refused by the cards guard there, and changes nothing', async () => {
    const before = await snapshot();
    await expect(run(P10)).rejects.toThrow(/116-photos-harvest: this public.idols row of the cards lot 6 stays inactive/);
    expect(await snapshot()).toBe(before);
  });
});

describe('KQ-FIX-1-P10b.sql', () => {
  it('applies: ILLIT 5, KATSEYE 6, BABYMONSTER 7, CORTIS 3, Hearts2Hearts 5', async () => {
    await run(UP);
    expect(await activeCount()).toEqual({ illit: 5, katseye: 6, babymonster: 7, cortis: 3, hearts2hearts: 5 });
    expect(notices.some((n) => /rows added 2, rows reactivated 5, members already there 19, members left alone \(several or detached rows\) 0, held for the cards guard 5, refused by the cards guard 0/.test(n))).toBe(true);
  });

  it('never writes the five held rows, and names each one', async () => {
    await run(UP);
    for (const [slug, name] of HELD) {
      expect(await activeOf(slug, name), `${slug} ${name}`).toBe(false);
      expect(notices.some((n) => n.includes(`${slug} ${name} held`)), `${slug} ${name}`).toBe(true);
    }
    const rec = await q<{ name: string }>('select name from public.kq_fix_1_p10b_reactivated order by name');
    expect(rec.map((r) => r.name)).toEqual(['Carmen', 'Chiquita', 'Juun', 'Rora', 'Ruka']);
    // the guard is still there and still refuses a held row
    await expect(db.exec(`update public.idols set active = true where group_id = ${G.cortis} and name = 'Keonho'`)).rejects.toThrow(/116-photos-harvest/);
  });

  it('inserts Moka and Yoonchae Jeung, active, needs_review, no date, two sources each', async () => {
    await run(UP);
    const added = await q<{ name: string; active: boolean; needs_review: boolean; birth_date: string | null; n: number }>(
      `select i.name, i.active, i.needs_review, i.birth_date, (select count(*)::int from public.entity_sources s where s.entity_type = 'idol' and s.entity_id = i.id::text) as n
       from public.idols i where i.review_reason like 'KQ-FIX-1-P10b:%' order by i.name`);
    expect(added).toEqual([
      { name: 'Moka', active: true, needs_review: true, birth_date: null, n: 2 },
      { name: 'Yoonchae Jeung', active: true, needs_review: true, birth_date: null, n: 2 },
    ]);
  });

  it('a lot 6 row the integrator did not list, refused by the guard, stays inactive and the rest applies', async () => {
    // Juun without a stored date: the guard refuses it, P10b says so and goes on
    await db.exec(`update public.idols set birth_date = null where group_id = ${G.hearts2hearts} and name = 'Juun'`);
    await run(UP);
    expect(await activeOf('hearts2hearts', 'Juun')).toBe(false);
    expect(await activeOf('hearts2hearts', 'Carmen')).toBe(true);
    expect(notices.some((n) => n.includes('hearts2hearts Juun kept inactive: the cards guard refused'))).toBe(true);
    expect((await q('select 1 from public.kq_fix_1_p10b_reactivated where name = $$Juun$$'))).toEqual([]);
    expect(await activeCount()).toEqual({ illit: 5, katseye: 6, babymonster: 7, cortis: 3, hearts2hearts: 4 });
  });

  it('any other error stops the whole file: nothing is written', async () => {
    await db.exec(`create function public.t_other() returns trigger language plpgsql as $f$ begin raise exception 'some other failure'; end $f$;
                   create trigger t_other before update of active on public.idols for each row when (new.name = 'Rora') execute function public.t_other();`);
    const before = await snapshot();
    await expect(run(UP)).rejects.toThrow(/some other failure/);
    expect(await snapshot()).toBe(before);
  });

  it('a second run changes nothing', async () => {
    await run(UP);
    const first = await snapshot();
    await run(UP);
    expect(await snapshot()).toBe(first);
    expect(notices.some((n) => /rows added 0, rows reactivated 0, members already there 26, .* held for the cards guard 5/.test(n))).toBe(true);
  });

  it('refuses when KQ-FIX-1-P10.sql was applied (its record table exists)', async () => {
    await db.exec('create table public.kq_fix_1_p10_reactivated (idol_id integer primary key)');
    await expect(run(UP)).rejects.toThrow(/KQ-FIX-1-P10.sql was applied/);
    expect((await q(`select to_regclass('public.kq_fix_1_p10b_reactivated')::text as t`))[0]).toEqual({ t: null });
  });

  it('holds no group id, no idol id and no date of a person', () => {
    const body = UP.slice(UP.indexOf('do $kqp10b$'));
    expect(body).not.toMatch(/group_id\s*=\s*\d/);
    expect(body).not.toMatch(/"group_id"\s*:/);
    expect(body).not.toMatch(/\bid\s*=\s*\d/);
    expect(body).not.toMatch(/date\s*'\d{4}-\d\d-\d\d'/);
    expect(body).not.toMatch(/birth_date\s*=/);
  });
});

describe('KQ-FIX-1-P10b.rollback.sql', () => {
  it('puts back exactly what P10b did, and leaves the held rows as they were', async () => {
    const before = await snapshot();
    await run(UP);
    await run(DOWN);
    expect(await snapshot()).toBe(before);
    expect(notices.some((n) => /set back to inactive 5, removed 2, kept 0/.test(n))).toBe(true);
  });
});
