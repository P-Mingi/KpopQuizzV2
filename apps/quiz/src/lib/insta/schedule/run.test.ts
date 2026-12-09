// INSTA-1 lane D: the scheduler run (fake sources, in-memory insta database) and the real reads (dbSources) over an in-memory database.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/editorial/accounts', () => ({ getTeamIds: async () => new Set(['team-1']) }));

import { fakeDb } from '../fake-db';
import { makeClock, seedSlots, testDb } from '../publish/testkit';

import { runScheduler } from './run';
import { dbSources } from './sources';

import type { InstaIdeaRow } from '../rows';
import type { PlanSources, QuizPool } from './types';

const pool = (slug: string): QuizPool => ({ origin: { kind: 'trivia', id: slug }, groupSlug: slug, groupName: slug.toUpperCase(), candidates: Array.from({ length: 8 }, (_, i) => ({ text: `Q ${slug} ${i}?`, options: ['a', 'b', 'c', 'd'], answer: 'a', source: 'Wikipedia' })) });
const idea = (id: number): InstaIdeaRow => ({ id, source: 'hello82_atom', source_title: 'Headline', source_url: `https://h82.invalid/${id}`, source_date: '2026-12-10', status: 'accepted', post_id: null, created_at: '2026-12-10T00:00:00Z' });

function sources(over: Partial<PlanSources> = {}): PlanSources {
  return {
    quizPools: async () => [pool('aaa'), pool('bbb'), pool('ccc')],
    kpopdleDay: async (date) => ({ date, gameNo: 5, adult: true, hints: { generation: '4th Gen', debutYear: 2021, agency: 'Invented Records', position: null, groupSize: 5 } }),
    birthdays: async () => [{ idolId: 1, idolName: 'Idol One', groupSlug: 'aaa', groupName: 'AAA', month: 12, day: 15, onDate: '2026-12-15' }],
    topGroupSlugs: async () => ['aaa'],
    debateQuestions: async () => Array.from({ length: 10 }, (_, i) => ({ id: String(i), question: `Debate ${i}?`, a: 'A', b: 'B' })),
    acceptedIdeas: async () => [idea(1), idea(2)],
    ...over,
  };
}

let db: ReturnType<typeof testDb>;
beforeEach(() => {
  db = testDb({ insta_ideas: [{ ...idea(1), id: 1 }, { ...idea(2), id: 2 }] }, makeClock('2026-12-13T18:00:00.000Z'));
  seedSlots(db);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});

describe('the scheduler', () => {
  it('fills the next week with drafts only, links the ideas to their drafts, and logs counts', async () => {
    const r = await runScheduler({ db: db.client, sources: sources(), now: db.clock.now, runId: 'r1' });
    const posts = db.tables.insta_posts!;
    expect(r.created).toBe(posts.length);
    expect(r.weekStart).toBe('2026-12-14T00:00:00.000Z');
    expect(posts.every((p) => p.status === 'draft')).toBe(true);
    expect(posts.every((p) => p.approved_at === null && p.claim_token === null)).toBe(true);
    const byType = (t: string) => posts.filter((p) => p.post_type === t).length;
    expect(byType('quiz')).toBe(3);
    expect(byType('kpopdle')).toBe(8);
    expect(byType('debate')).toBe(7);
    expect(byType('birthday')).toBe(2);
    expect(byType('article') + byType('explainer')).toBe(2);
    expect(db.tables.insta_ideas!.map((i) => [i.id, i.status, i.post_id !== null])).toEqual([[1, 'accepted', true], [2, 'accepted', true]]);
    const log = db.tables.insta_log!.at(-1)!;
    expect(log).toMatchObject({ kind: 'plan', outcome: 'ok' });
    expect(JSON.stringify(log.detail)).not.toMatch(/Idol One|AAA/);
  });

  it('a second run, and two runs at once, create nothing twice', async () => {
    const run = () => runScheduler({ db: db.client, sources: sources(), now: db.clock.now, runId: 'r' });
    const first = await run();
    const n = db.tables.insta_posts!.length;
    const second = await run();
    expect(second.created).toBe(0);
    // the second plan has less to draw from (facts and debates already in the queue are not reused), so it proposes fewer posts, all already there
    expect(second.already).toBeGreaterThan(0);
    expect(second.already).toBeLessThanOrEqual(first.created);
    await Promise.all([run(), run(), run()]);
    expect(db.tables.insta_posts!.length).toBe(n);
    expect(new Set(db.tables.insta_posts!.map((p) => p.dedupe_key)).size).toBe(n);
  });

  it('never writes outside insta_posts, insta_ideas and insta_log, never calls a Meta function', async () => {
    await runScheduler({ db: db.client, sources: sources(), now: db.clock.now, runId: 'r' });
    expect([...new Set(db.writes.map((w) => w.table))].sort()).toEqual(['insta_ideas', 'insta_log', 'insta_posts']);
    expect(db.rpcs).toEqual([]);
  });

  it('skips the Kpopdle reads when no slot is Kpopdle', async () => {
    db.tables.insta_slots = (db.tables.insta_slots ?? []).filter((s) => s.post_type !== 'kpopdle');
    const kpopdleDay = vi.fn(async () => null);
    await runScheduler({ db: db.client, sources: sources({ kpopdleDay }), now: db.clock.now, runId: 'r' });
    expect(kpopdleDay).not.toHaveBeenCalled();
  });

  it('a read that fails stops the run before any write', async () => {
    await expect(runScheduler({ db: db.client, sources: sources({ debateQuestions: async () => { throw new Error('read failed'); } }), now: db.clock.now, runId: 'r' })).rejects.toThrow('read failed');
    expect(db.tables.insta_posts).toEqual([]);
  });
});

describe('dbSources (the real reads, over an in-memory database)', () => {
  const read = (tables: Record<string, Array<Record<string, unknown>>>, rpc: Record<string, (a: Record<string, unknown>) => unknown> = {}) => {
    const f = fakeDb(tables);
    Object.assign(f.rpcResult, rpc);
    return dbSources(f.client, () => new Date('2026-12-13T18:00:00Z'));
  };
  // 2026-12-16 is bank day (epoch 2026-12-01 -> day 16)
  const kpopdleTables = (birth: string | null) => ({
    dle_games: [{ id: 'kpopdle-idol', epoch: '2026-12-01', active: true }],
    dle_schedule: [{ game_id: 'kpopdle-idol', bank_day: 16, entity_id: '42' }],
    dle_entities: [{ game_id: 'kpopdle-idol', entity_id: '42', attrs: { generation: { v: 4 }, debut: { v: 2021 }, agency: { v: ['Invented Records'], p: ['x'] }, birth: { v: 2001 } } }],
    idols: [
      { id: 42, name: 'Invented Idol', group_id: 7, positions: ['Main Vocalist', 'Center'], birth_date: birth, active: true, needs_review: false },
      { id: 43, name: 'Other', group_id: 7, positions: [], birth_date: '1995-01-01', active: true, needs_review: false },
      { id: 44, name: 'Third', group_id: 7, positions: [], birth_date: '1996-01-01', active: true, needs_review: false },
    ],
  });

  it('Kpopdle: the five hints, the game number, and an adult flag; the name, the id and the date stay inside', async () => {
    const day = await read(kpopdleTables('2001-05-05')).kpopdleDay('2026-12-16');
    expect(day).toEqual({ date: '2026-12-16', gameNo: 16, adult: true, hints: { generation: '4th Gen', debutYear: 2021, agency: 'Invented Records', position: 'Main Vocalist', groupSize: 3 } });
    expect(JSON.stringify(day)).not.toMatch(/Invented Idol|2001|42/);
  });

  it('Kpopdle: an idol who turns 18 after the day, or with no date, is not an adult (no post); a game that is off gives null', async () => {
    expect((await read(kpopdleTables('2008-12-17')).kpopdleDay('2026-12-16'))!.adult).toBe(false);
    expect((await read(kpopdleTables('2008-12-16')).kpopdleDay('2026-12-16'))!.adult).toBe(true);
    expect((await read(kpopdleTables(null)).kpopdleDay('2026-12-16'))!.adult).toBeNull();
    expect(await read({ ...kpopdleTables('2001-05-05'), dle_games: [{ id: 'kpopdle-idol', epoch: '2026-12-01', active: false }] }).kpopdleDay('2026-12-16')).toBeNull();
    expect(await read({ ...kpopdleTables('2001-05-05'), dle_schedule: [] }).kpopdleDay('2026-12-16')).toBeNull();
  });

  it('birthdays: only what idol_birthdays_upcoming returns, joined to the roster, active idols only', async () => {
    const s = read(
      { idols: [{ id: 1, name: 'One', group_id: 7, active: true }, { id: 2, name: 'Two', group_id: 7, active: false }], groups: [{ id: 7, slug: 'invented', name: 'INVENTED' }] },
      { idol_birthdays_upcoming: () => [{ idol_id: 1, month: 12, day: 15, on_date: '2026-12-15' }, { idol_id: 2, month: 12, day: 16, on_date: '2026-12-16' }] },
    );
    expect(await s.birthdays('2026-12-14', 7)).toEqual([{ idolId: 1, idolName: 'One', groupSlug: 'invented', groupName: 'INVENTED', month: 12, day: 15, onDate: '2026-12-15' }]);
  });

  it('top groups: the sum of play counts of published quizzes, most played first', async () => {
    const s = read({
      quizzes: [{ id: 1, status: 'published', group_id: 1, play_count: 10 }, { id: 2, status: 'published', group_id: 2, play_count: 500 }, { id: 3, status: 'published', group_id: 1, play_count: 300 }, { id: 4, status: 'draft', group_id: 3, play_count: 9999 }],
      groups: [{ id: 1, slug: 'one', name: 'ONE' }, { id: 2, slug: 'two', name: 'TWO' }, { id: 3, slug: 'three', name: 'THREE' }],
    });
    expect(await s.topGroupSlugs(30)).toEqual(['two', 'one']);
    expect(await s.topGroupSlugs(1)).toEqual(['two']);
  });

  it('quiz pools: the verified trivia files plus the published English quizzes of the Team accounts, multiple choice only', async () => {
    const s = read({
      quizzes: [{ id: 'q1', title: 'Team Quiz', group_id: 1, creator_id: 'team-1', status: 'published', language: 'en', play_count: 5,
        questions: Array.from({ length: 5 }, (_, i) => ({ question: `T${i}?`, options: ['a', 'b', 'c', 'd'], correct: 1 })) },
      { id: 'q2', title: 'Fan Quiz', group_id: 1, creator_id: 'fan-1', status: 'published', language: 'en', play_count: 5, questions: Array.from({ length: 5 }, (_, i) => ({ question: `F${i}?`, options: ['a', 'b', 'c', 'd'], correct: 1 })) }],
      groups: [{ id: 1, slug: 'one', name: 'ONE' }],
    });
    const pools = await s.quizPools();
    expect(pools.some((p) => p.origin.kind === 'trivia')).toBe(true);
    const teams = pools.filter((p) => p.origin.kind === 'team_quiz');
    expect(teams.map((p) => p.origin.id)).toEqual(['q1']);
  });

  it('debates and accepted ideas', async () => {
    const s = read({
      debate_questions: [{ id: 'd1', question: 'Which?', side_a: 'A', side_b: 'B' }],
      insta_ideas: [{ ...idea(1), id: 1 }, { ...idea(2), id: 2, post_id: 9 }, { ...idea(3), id: 3, status: 'new' }],
    });
    expect(await s.debateQuestions()).toEqual([{ id: 'd1', question: 'Which?', a: 'A', b: 'B' }]);
    expect((await s.acceptedIdeas()).map((i) => i.id)).toEqual([1]);
  });
});
