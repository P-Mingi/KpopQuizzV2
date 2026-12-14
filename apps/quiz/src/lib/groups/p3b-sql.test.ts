// KQ-FIX-1 P3b: proof of docs/pending-migrations/KQ-FIX-1-P3b.sql and its rollback on PGlite. Production refused KQ-FIX-1-P3.sql on 2026-12-14
// because P3 held the group ids of o1-dev (1012, 1015, 1006), which are 1000 higher than production's. P3b finds every group by its slug, so it
// applies on the production ids the integrator read (nct 12, nct-127 34, enhypen 15, newjeans 6, g-i-dle 9) and on o1-dev's alike.
// The quiz, game and idol ids below are the ones the file itself names (given by the integrator); every other row is synthetic.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const read = (f: string): string => readFileSync(path.join(REPO, 'docs/pending-migrations', f), 'utf8');
const P3 = read('KQ-FIX-1-P3.sql');
const UP = read('KQ-FIX-1-P3b.sql');
const DOWN = read('KQ-FIX-1-P3b.rollback.sql');

const QUIZ = '554ff188-f878-4abb-aea5-6bdbd414950d';
const GAMES = { nct127: '41dbb6f1-9965-4723-a2cb-7766df05ac86', enhypen: 'ac86e1ca-6380-4492-ba0d-256f1d67134f', newjeans: 'e5f40c01-2f25-4a4c-8e0a-952631b070a8' };
const PROD = { nct: 12, 'nct-127': 34, enhypen: 15, newjeans: 6, 'g-i-dle': 9 };
const O1DEV = Object.fromEntries(Object.entries(PROD).map(([k, v]) => [k, v + 1000])) as typeof PROD;

const members = (names: string[]): string => JSON.stringify(names.map((name) => ({ name })));
const QUESTIONS = JSON.stringify([
  { question: 'Q1', options: ['a', 'b'], correct: 0 },
  { question: 'Q2', options: ['a', 'b'], correct: 1 },
  { question: 'How many members does ENHYPEN have?', options: ['5', '6', '7', '8'], correct: 2, fun_fact: 'Old fact.' },
]);

function seed(ids: typeof PROD, gidleName = '(G)I-DLE'): string {
  return `
create role anon nologin;
create role authenticated nologin;
create table public.groups (id integer primary key, slug text unique not null, name text not null);
create table public.idols (id integer primary key, group_id integer not null, name text not null, active boolean not null default true, updated_at timestamptz);
create table public.quizzes (id uuid primary key, slug text not null, questions jsonb not null);
create table public.games (id uuid primary key, slug text not null, group_id integer, game_type text not null, matchup_count integer not null,
  content jsonb not null, updated_at timestamptz);
create table public.quiz_explanations (quiz_id uuid not null, q_index integer not null, question text, answer text, explanation text, source_url text,
  status text, lot text, updated_at timestamptz, primary key (quiz_id, q_index));
create table public.quiz_bank (id uuid primary key, published_quiz_id uuid, questions jsonb not null);
insert into public.groups (id, slug, name) values
  (${ids.nct}, 'nct', 'NCT'), (${ids['nct-127']}, 'nct-127', 'NCT 127'), (${ids.enhypen}, 'enhypen', 'ENHYPEN'), (${ids.newjeans}, 'newjeans', 'NewJeans'),
  (${ids['g-i-dle']}, 'g-i-dle', '${gidleName}');
insert into public.idols (id, group_id, name, active) values (74, ${ids.nct}, 'Taeil', true), (75, ${ids.nct}, 'Doyoung', true);
insert into public.quizzes (id, slug, questions) values ('${QUIZ}', 'enhypen-debut-and-beyond-quiz', '${QUESTIONS}');
insert into public.games (id, slug, group_id, game_type, matchup_count, content, updated_at) values
  ('${GAMES.nct127}', 'name-all-nct-127', ${ids.nct}, 'name_all_members', 9, '{"members": ${members(['Taeyong', 'Taeil', 'Johnny', 'Yuta', 'Doyoung', 'Jaehyun', 'Jungwoo', 'Mark', 'Haechan'])}}', '2026-04-01T00:00:00Z'),
  ('${GAMES.enhypen}', 'name-all-enhypen', ${ids.enhypen}, 'name_all_members', 7, '{"members": ${members(['Jungwon', 'Heeseung', 'Jay', 'Jake', 'Sunghoon', 'Sunoo', 'Ni-ki'])}}', '2026-04-01T00:00:00Z'),
  ('${GAMES.newjeans}', 'name-all-newjeans', ${ids.newjeans}, 'name_all_members', 5, '{"members": ${members(['Minji', 'Hanni', 'Danielle', 'Haerin', 'Hyein'])}}', '2026-04-01T00:00:00Z');
insert into public.quiz_bank (id, published_quiz_id, questions) values ('00000000-0000-4000-8000-000000000001', '${QUIZ}', '${QUESTIONS}');
`;
}

let db: PGlite;
let notices: string[];
const run = async (sql: string): Promise<void> => {
  notices = [];
  await db.exec(sql, { onNotice: (n) => notices.push(n.message ?? '') });
};
const q = async <T = Record<string, unknown>>(sql: string): Promise<T[]> => (await db.query<T>(sql)).rows;
const snapshot = async (): Promise<string> => JSON.stringify([
  await q('select * from public.groups order by id'),
  await q('select id, group_id, name, active from public.idols order by id'),
  await q('select * from public.quizzes'),
  await q('select id, matchup_count, content, updated_at from public.games order by id'),
  await q('select quiz_id, q_index, answer, lot from public.quiz_explanations'),
  await q('select * from public.quiz_bank'),
  await q(`select to_regclass('public.kq_fix_1_p3b_backup')::text as t`),
]);
const expectApplied = async (): Promise<void> => {
  expect((await q<{ active: boolean }>('select active from public.idols where id = 74'))[0]).toEqual({ active: false });
  expect((await q<{ name: string }>(`select name from public.groups where slug = 'g-i-dle'`))[0]).toEqual({ name: 'i-dle' });
  expect((await q(`select questions -> 2 ->> 'correct' as c, questions -> 2 -> 'options' ->> 1 as o, questions -> 2 ->> 'fun_fact' as f from public.quizzes where id = '${QUIZ}'`))[0])
    .toEqual({ c: '1', o: '6', f: 'Heeseung left the group in March 2026.' });
  expect(await q(`select slug, matchup_count as n, jsonb_array_length(content -> 'members') as m from public.games order by slug`)).toEqual([
    { slug: 'name-all-enhypen', n: 6, m: 6 }, { slug: 'name-all-nct-127', n: 8, m: 8 }, { slug: 'name-all-newjeans', n: 4, m: 4 },
  ]);
  expect((await q(`select answer, lot from public.quiz_explanations where quiz_id = '${QUIZ}' and q_index = 2`))[0]).toEqual({ answer: '6', lot: 'KQ-FIX-1-P3b' });
  expect((await q(`select questions -> 2 ->> 'correct' as c from public.quiz_bank`))[0]).toEqual({ c: '1' });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  db = new PGlite();
});
afterEach(async () => {
  await db.close();
  vi.useRealTimers();
});

describe('KQ-FIX-1-P3.sql on the production ids', () => {
  it('is refused on the Taeil check, as production refused it, and changes nothing', async () => {
    await db.exec(seed(PROD));
    const before = await snapshot();
    await expect(run(P3)).rejects.toThrow(/idols 74 is no longer the active Taeil of group 1012/);
    expect(await snapshot()).toBe(before);
  });
});

describe('KQ-FIX-1-P3b.sql', () => {
  it('applies on the production ids', async () => {
    await db.exec(seed(PROD));
    await run(UP);
    await expectApplied();
    expect((await q<{ n: number }>('select count(*)::int as n from public.kq_fix_1_p3b_backup'))[0]).toEqual({ n: 8 });
    expect((await q('select relrowsecurity as r from pg_class where oid = $$public.kq_fix_1_p3b_backup$$::regclass'))[0]).toEqual({ r: true });
  });

  it('applies on the o1-dev ids too: no group id is written in the file', async () => {
    await db.exec(seed(O1DEV));
    await run(UP);
    await expectApplied();
    const body = UP.slice(UP.indexOf('do $kqp3b$'));
    expect(body).not.toMatch(/group_id\s*=\s*\d/);
    expect(body).not.toMatch(/"group_id"\s*:/);
  });

  it('leaves g-i-dle alone when it is already named i-dle (one backup row less)', async () => {
    await db.exec(seed(PROD, 'i-dle'));
    await run(UP);
    await expectApplied();
    expect((await q<{ n: number }>('select count(*)::int as n from public.kq_fix_1_p3b_backup'))[0]).toEqual({ n: 7 });
  });

  it('refuses a group name it does not expect, and an idol 74 outside the group nct, without writing anything', async () => {
    await db.exec(seed(PROD, 'GIDLE'));
    let before = await snapshot();
    await expect(run(UP)).rejects.toThrow(/named neither \(G\)I-DLE nor i-dle/);
    expect(await snapshot()).toBe(before);
    await db.exec(`update public.groups set name = '(G)I-DLE' where slug = 'g-i-dle'; update public.idols set group_id = ${PROD['nct-127']} where id = 74`);
    before = await snapshot();
    await expect(run(UP)).rejects.toThrow(/no longer the active Taeil of the group nct/);
    expect(await snapshot()).toBe(before);
  });

  it('refuses a second run, and a run after P3 itself', async () => {
    await db.exec(seed(PROD));
    await run(UP);
    await expect(run(UP)).rejects.toThrow(/already applied/);
    await db.exec('create table public.kq_fix_1_p3_backup (what text)');
    await expect(run(UP)).rejects.toThrow(/already applied/);
  });
});

describe('KQ-FIX-1-P3b.rollback.sql', () => {
  it('puts every row back and drops the backup', async () => {
    await db.exec(seed(PROD));
    const before = await snapshot();
    await run(UP);
    await run(DOWN);
    // the explanation row P3b created is removed (there was none before)
    expect(await snapshot()).toBe(before);
    expect(notices.some((n) => n.includes('every row is back, backup table dropped'))).toBe(true);
  });
});
