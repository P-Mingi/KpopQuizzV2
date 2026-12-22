// KQ-FIX-1 P10 (KQ1-01): proof of docs/pending-migrations/KQ-FIX-1-P10.sql and its rollback on PGlite, on a made-up state of the five groups.
// The state has: a member whose only row is inactive (reactivated by its id), a member matched by short name (reactivated), a member with
// two inactive rows (left alone), a member whose only row is detached (left alone), absent members (inserted), a second run (no change), the
// rollback (exactly the reactivated ids go back). No real id, no date: every row below is synthetic.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const read = (f: string): string => readFileSync(path.join(REPO, 'docs/pending-migrations', f), 'utf8');
const UP = read('KQ-FIX-1-P10.sql');
const DOWN = read('KQ-FIX-1-P10.rollback.sql');
const SLUGS = ['illit', 'cortis', 'katseye', 'babymonster', 'hearts2hearts'] as const;
const FAKE_BIRTH = '1999-09-09'; // a made-up value on a row P10 must never touch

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
insert into public.groups (id, slug) values (1, 'illit'), (2, 'cortis'), (3, 'katseye'), (4, 'babymonster'), (5, 'hearts2hearts');
`;

let db: PGlite;
let notices: string[];

const idol = (gid: number, name: string, o: { active?: boolean; detached?: boolean; qid?: string; hangul?: string; birth?: string } = {}): string =>
  `insert into public.idols (group_id, name, name_hangul, wikidata_qid, active, detached_at, ord, birth_date)
   values (${gid}, '${name}', ${o.hangul ? `'${o.hangul}'` : 'null'}, ${o.qid ? `'${o.qid}'` : 'null'}, ${o.active ?? true},
           ${o.detached ? "timestamptz '2026-01-01 00:00:00+00'" : 'null'}, (select coalesce(max(ord), 0) + 1 from public.idols where group_id = ${gid}),
           ${o.birth ? `date '${o.birth}'` : 'null'});`;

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
const idOf = async (slug: string, name: string): Promise<number> =>
  (await q<{ id: number }>(`select i.id from public.idols i join public.groups g on g.id = i.group_id where g.slug = '${slug}' and i.name = '${name}'`))[0]!.id;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  db = new PGlite();
  await db.exec(SCHEMA);
  await db.exec([
    // BABYMONSTER: 6 active, Ahyeon only inactive (named by its Hangul-less row), synthetic date on it
    ...['Ruka', 'Pharita', 'Asa', 'Rami', 'Rora', 'Chiquita'].map((n) => idol(4, n)),
    idol(4, 'Ahyeon', { active: false, birth: FAKE_BIRTH }),
    // ILLIT: 3 active, Iroha twice and inactive (same Wikidata id), Wonhee absent
    ...['Yunah', 'Minju', 'Moka'].map((n) => idol(1, n)),
    idol(1, 'Iroha', { active: false }),
    idol(1, 'Iroha B', { active: false, qid: 'Q126923761' }),
    // CORTIS: James detached, the others absent
    idol(2, 'James', { active: false, detached: true }),
    // KATSEYE: 5 active, Lara inactive under a short name
    ...['Daniela', 'Manon', 'Megan', 'Sophia', 'Yoonchae'].map((n) => idol(3, n)),
    idol(3, 'Lara', { active: false }),
    // a row of another group is never touched by a match on its name
    idol(5, 'Ruka', { active: false }),
  ].join('\n'));
});
afterEach(async () => {
  await db.close();
  vi.useRealTimers();
});

describe('KQ-FIX-1-P10.sql, reactivation by id', () => {
  it('reactivates the only inactive row of a member, by id, and names it in a notice', async () => {
    const ahyeon = await idOf('babymonster', 'Ahyeon');
    const lara = await idOf('katseye', 'Lara');
    await run(UP);
    const re = await q<{ idol_id: number; slug: string; name: string }>('select idol_id, slug, name from public.kq_fix_1_p10_reactivated order by idol_id');
    expect(re.map((r) => r.idol_id).sort()).toEqual([ahyeon, lara].sort());
    expect(notices.some((n) => n.includes('reactivated idols id ' + ahyeon) && n.includes('Ahyeon'))).toBe(true);
    expect(notices.some((n) => n.includes('reactivated idols id ' + lara) && n.includes('Lara'))).toBe(true);
    const act = await activeCount();
    expect(act.babymonster).toBe(7);
    expect(act.katseye).toBe(6);
    // the row kept its own data: still one Ahyeon, nothing else written, and the made-up date was never touched
    const [row] = await q<{ n: number; needs_review: boolean; birth_date: string | null }>(
      `select count(*) over ()::int as n, needs_review, to_char(birth_date, 'YYYY-MM-DD') as birth_date from public.idols where id = ${ahyeon}`);
    expect(row).toEqual({ n: 1, needs_review: false, birth_date: FAKE_BIRTH });
  });

  it('leaves alone a member with two matching rows or a detached row, and says so', async () => {
    await run(UP);
    const iroha = await q<{ active: boolean }>(`select active from public.idols where group_id = 1 and name like 'Iroha%'`);
    expect(iroha).toEqual([{ active: false }, { active: false }]);
    const [james] = await q<{ active: boolean; detached: boolean }>(`select active, detached_at is not null as detached from public.idols where group_id = 2 and name = 'James'`);
    expect(james).toEqual({ active: false, detached: true });
    expect(await q(`select 1 from public.idols where group_id = 2 and name like 'James%' and id <> (select id from public.idols where group_id = 2 and name = 'James')`)).toEqual([]);
    expect(notices.some((n) => n.includes('illit Iroha left alone') && n.includes('2 matching rows'))).toBe(true);
    expect(notices.some((n) => n.includes('cortis James left alone'))).toBe(true);
    // the gap shows on the Verify line: ILLIT is one short, CORTIS has 4 of 5
    const act = await activeCount();
    expect(act.illit).toBe(4);
    expect(act.cortis).toBe(4);
    expect(act.hearts2hearts).toBe(8);
  });

  it('inserts absent members and never matches a row of another group', async () => {
    await run(UP);
    const [r] = await q<{ n: number }>(`select count(*)::int as n from public.idols where group_id = 4 and name = 'Ruka'`);
    expect(r!.n).toBe(1);
    // the inactive Ruka of Hearts2Hearts stays inactive: it is not that group's member
    const [h] = await q<{ active: boolean }>(`select active from public.idols where group_id = 5 and name = 'Ruka'`);
    expect(h!.active).toBe(false);
    const [c] = await q<{ n: number }>(`select count(*)::int as n from public.idols where review_reason like 'KQ-FIX-1-P10:%' and birth_date is not null`);
    expect(c!.n).toBe(0);
  });

  it('a second run changes nothing', async () => {
    await run(UP);
    const snap = async () => JSON.stringify([
      await q('select id, group_id, name, active, detached_at, ord from public.idols order by id'),
      await q('select idol_id from public.kq_fix_1_p10_reactivated order by idol_id'),
      await q('select entity_id, field from public.entity_sources order by 1, 2'),
    ]);
    const first = await snap();
    await run(UP);
    expect(await snap()).toBe(first);
    expect(notices.some((n) => /rows added 0, rows reactivated 0/.test(n))).toBe(true);
  });

  it('keeps the record table closed to the browser roles', async () => {
    await run(UP);
    const [t] = await q<{ rls: boolean; open: boolean }>(
      `select relrowsecurity as rls, has_table_privilege('anon', oid, 'select') or has_table_privilege('authenticated', oid, 'select') as open
       from pg_class where oid = 'public.kq_fix_1_p10_reactivated'::regclass`);
    expect(t).toEqual({ rls: true, open: false });
  });

  it('refuses at the daily rollover', async () => {
    vi.setSystemTime(new Date('2026-12-14T23:55:00Z'));
    await expect(db.exec(UP)).rejects.toThrow(/refused between 23:50 and 00:30/);
    expect(await q(`select to_regclass('public.kq_fix_1_p10_reactivated') as t`)).toEqual([{ t: null }]);
  });

  it('never selects a birth date in the reactivation, the header or the Read first line', () => {
    const header = UP.slice(0, UP.indexOf('do $kqp10$'));
    const readFirst = header.split('\n').find((l) => l.includes('from public.groups g join public.idols i'))!;
    expect(readFirst).toBeDefined();
    expect(readFirst).not.toMatch(/birth/i);
    expect(UP).toMatch(/set_config\('lock_timeout'/);
    expect(UP).not.toMatch(/update public\.idols set[^;]*birth/i);
    expect(UP).toContain('expect babymonster 7, cortis 5, hearts2hearts 8, illit 5, katseye 6');
  });
});

describe('KQ-FIX-1-P10.rollback.sql', () => {
  it('sets exactly the reactivated rows back to inactive, removes the inserted rows, drops the record table', async () => {
    const before = await q('select id, name, active, detached_at from public.idols order by id');
    await run(UP);
    await run(DOWN);
    expect(await q('select id, name, active, detached_at from public.idols order by id')).toEqual(before);
    expect(await q(`select to_regclass('public.kq_fix_1_p10_reactivated') as t`)).toEqual([{ t: null }]);
    expect(notices.some((n) => /set back to inactive 2, removed \d+/.test(n))).toBe(true);
    // a second rollback does nothing
    await run(DOWN);
    expect(await q('select id, name, active, detached_at from public.idols order by id')).toEqual(before);
  });
});

describe('the groups the file covers', () => {
  it('are the five of Name them all', () => {
    for (const s of SLUGS) expect(UP).toContain(`"slug":"${s}"`);
  });
});
