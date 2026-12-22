// KQ1-03: the hall of fame keeps the plays without a time (or with an implausible one), after the timed plays of the same score.
// The filter on the time stays on the "fastest" figure only (lib/db/queries/plays.ts).
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: <T,>(fn: T) => fn }));
vi.mock('@/lib/db/queries/profiles', () => ({ pgList: (ids: string[]) => `(${ids.join(',')})`, teamIdsToExclude: async () => null }));
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: () => false }));
vi.mock('@/lib/blind-test-playlists', () => ({ getAdvertisablePlaylists: async () => [] }));

const state: { rows: Record<string, unknown>[]; calls: Array<[string, unknown[]]> } = { rows: [], calls: [] };
function builder(): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  for (const k of ['select', 'eq', 'or', 'gte', 'order', 'limit', 'is', 'not']) {
    q[k] = (...a: unknown[]) => { state.calls.push([k, a]); return q; };
  }
  q.then = (resolve: (v: unknown) => void) => resolve({ data: state.rows, error: null });
  return q;
}
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => ({ from: () => builder() }) }));

const { getP4HallOfFame } = await import('./queries');
const { compareHofRows, hofTime } = await import('@/lib/quiz/play-guard');

const row = (score: number, time: number | null, id: string | null = null, total = 10) =>
  ({ score, total_questions: total, time_taken_seconds: time, player_id: id, profiles: null });

beforeEach(() => { state.rows = []; state.calls = []; });

describe('hall of fame lists', () => {
  it('asks the database for no time floor', async () => {
    state.rows = [row(10, 50)];
    await getP4HallOfFame('q1', 10, false);
    expect(state.calls.some(([k, a]) => k === 'gte' && a[0] === 'time_taken_seconds')).toBe(false);
    expect(state.calls).toContainEqual(['order', ['time_taken_seconds', { ascending: true, nullsFirst: false }]]);
  });

  it('keeps a play without a time, after the timed plays of its score and below higher scores', async () => {
    state.rows = [row(9, 40), row(10, null), row(10, 70), row(10, 30)];
    const out = await getP4HallOfFame('q1', 10, false);
    expect(out.map((r) => [r.score, r.timeSeconds])).toEqual([[10, 30], [10, 70], [10, null], [9, 40]]);
  });

  it('an implausible time (under 1 second per question) keeps the play but shows no time, and does not beat a real one', async () => {
    state.rows = [row(10, 2), row(10, 25)];
    const out = await getP4HallOfFame('q1', 10, false);
    expect(out.map((r) => r.timeSeconds)).toEqual([25, null]);
  });

  it('a score list made only of plays without a time is not empty', async () => {
    state.rows = [row(8, null), row(10, null)];
    const out = await getP4HallOfFame('q1', 10, false);
    expect(out.map((r) => r.score)).toEqual([10, 8]);
  });

  it('keeps the best row of a signed-in player, and the limit', async () => {
    state.rows = [row(10, null, 'p1'), row(10, 40, 'p1'), row(7, 50, 'p2')];
    const out = await getP4HallOfFame('q1', 2, false);
    expect(out.map((r) => [r.score, r.timeSeconds])).toEqual([[10, 40], [7, 50]]);
  });
});

describe('compareHofRows and hofTime', () => {
  it('orders score desc then time asc, no time last', () => {
    const a = { score: 10, total_questions: 10, time_taken_seconds: 20 };
    const b = { score: 10, total_questions: 10, time_taken_seconds: null };
    const c = { score: 9, total_questions: 10, time_taken_seconds: 5 };
    expect([c, b, a].sort(compareHofRows)).toEqual([a, b, c]);
    expect(compareHofRows(b, { ...b })).toBe(0);
    expect(hofTime({ time_taken_seconds: 9, total_questions: 10 })).toBeNull();
    expect(hofTime({ time_taken_seconds: 10, total_questions: 10 })).toBe(10);
  });
});

describe('the fastest figure keeps its filter', () => {
  it('plays.ts still floors the fastest perfect time at one second per question', () => {
    const src = readFileSync(path.resolve(__dirname, '../../db/queries/plays.ts'), 'utf8');
    expect(src).toMatch(/\.gte\('time_taken_seconds', totalQuestions \* MIN_SECONDS_PER_QUESTION\)/);
  });
});
