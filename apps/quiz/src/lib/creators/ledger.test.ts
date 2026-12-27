// COUTS-1: the board counted a day at a time gives exactly the numbers of countPlays over every play, and reads only the open day each hour.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeRest, fakeCache } from '@/test-support/fake-rest';

import { countPlays, monthStart } from './board';

import type { PlayRow, QuizRow } from './board';

const h = vi.hoisted(() => ({ rest: null as unknown as { client: unknown } }));
vi.mock('next/cache', async () => (await import('@/test-support/fake-rest')).fakeCache);
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => h.rest.client, createServiceRoleClient: () => h.rest.client }));

const { countDays, readPeriods } = await import('./ledger');

let seed = 11;
const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (n: number): number => Math.floor(rnd() * n);
const END = Date.parse('2026-12-26T16:42:00Z');
const quizzes = new Map<string, QuizRow>(Array.from({ length: 30 }, (_, i) => [`q${i}`, { id: `q${i}`, creator_id: i === 29 ? null : `u${i % 9}`, group_id: 1, title: 't', slug: `s${i}`, created_at: '2026-01-01T00:00:00Z' }]));
// q30 to q34 are not published. Players: 14 accounts (some are creators), 40 browsers, some with no id at all. Many repeats on a day.
const plays: PlayRow[] = Array.from({ length: 8000 }, (_, i) => {
  const kind = pick(10);
  return {
    id: `p${i}`, quiz_id: `q${pick(35)}`, player_id: kind < 5 ? `u${pick(14)}` : null, anon_id: kind >= 5 && kind < 9 ? `a${pick(40)}` : null,
    created_at: new Date(END - pick(100 * 24 * 60) * 60_000).toISOString(),
  };
});
const TEAM = 'u3,u12';
const team = new Set(TEAM.split(','));
const excluded = new Set([...team, 'u5']);
const obj = (m: ReadonlyMap<string, number>): Record<string, number> => Object.fromEntries([...m].filter(([, n]) => n > 0));

let rest: FakeRest;
const at = (now: number): FakeRest => new FakeRest({ plays: plays.filter((p) => Date.parse(p.created_at) <= now) as never });
beforeEach(() => { fakeCache.clear(); h.rest = rest = at(END); });

async function board(now: number, known: ReadonlyMap<string, QuizRow> = quizzes) {
  const periods = await readPeriods(known, TEAM, now);
  const first = monthStart(new Date(now)).slice(0, 10);
  return { all: countDays(periods.map((p) => p.period), quizzes, excluded), month: countDays(periods.filter((p) => p.day !== null && p.day >= first).map((p) => p.period), quizzes, excluded) };
}

describe('the creators board by day', () => {
  for (const when of ['2026-12-26T16:42:00Z', '2026-12-01T00:05:00Z', '2026-12-01T00:20:00Z', '2026-12-02T00:10:00Z', '2026-11-30T23:59:00Z']) {
    it(`all time and month are those of countPlays at ${when}`, async () => {
      const now = Date.parse(when);
      h.rest = rest = at(now);
      const rows = rest.tables.plays as unknown as PlayRow[];
      const { all, month } = await board(now);
      const wantAll = countPlays(rows, quizzes, excluded, undefined, team);
      const wantMonth = countPlays(rows, quizzes, excluded, monthStart(new Date(now)), team);
      expect(obj(all.byCreator)).toEqual(obj(wantAll.byCreator));
      expect(obj(all.byQuiz)).toEqual(obj(wantAll.byQuiz));
      expect(obj(month.byCreator)).toEqual(obj(wantMonth.byCreator));
      expect(obj(month.byQuiz)).toEqual(obj(wantMonth.byQuiz));
    });
  }

  it('a quiz published after its plays were kept: its creator still does not count for themselves', async () => {
    const early = new Map([...quizzes].filter(([id]) => id !== 'q1' && id !== 'q4'));
    await board(END, early);
    const { all } = await board(END);
    expect(obj(all.byCreator)).toEqual(obj(countPlays(plays, quizzes, excluded, undefined, team).byCreator));
  });

  it('an hour later only the open day is read, with no exact count of the table', async () => {
    await board(END);
    expect(rest.requests.some((r) => r.head)).toBe(false);
    rest.requests = [];
    const { all } = await board(END + 3_600_000);
    expect(rest.requests).toHaveLength(1);
    expect(rest.requests[0]!.rows).toBeLessThan(120);
    expect(obj(all.byCreator)).toEqual(obj(countPlays(plays, quizzes, excluded, undefined, team).byCreator));
  });

  it('a failed read throws and is not kept', async () => {
    rest.fails = () => true;
    await expect(board(END)).rejects.toThrow('timeout');
    rest.fails = () => false;
    expect(obj((await board(END)).all.byCreator)).toEqual(obj(countPlays(plays, quizzes, excluded, undefined, team).byCreator));
  });
});
