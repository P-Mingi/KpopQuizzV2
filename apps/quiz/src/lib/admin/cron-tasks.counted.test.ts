// COUTS-1: the nightly admin figures take yesterday's plays from the count the popular windows keep for that day, and fall back to the
// AD-1 function (which counts plays itself) whenever that cannot be used: the SQL of docs/pending-migrations/couts-1/002 not applied, the
// count not made, the day not over.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dayCounts = vi.fn();
vi.mock('@/lib/plays/window-counts', () => ({ closedDayCounts: (...a: unknown[]) => dayCounts(...a) }));
vi.mock('@/lib/admin/journal', () => ({ logAdminAction: vi.fn() }));

import { closedDayPlaysBySite, refreshDailyStats } from './cron-tasks';

import type { SupabaseClient } from '@supabase/supabase-js';

const NOW = new Date('2026-12-25T04:15:00Z');
const YESTERDAY_MS = Date.parse('2026-12-24T00:00:00Z');
const OLD = ['admin_refresh_daily_stats', { p_from: '2026-12-24', p_to: '2026-12-25' }];
const COUNTED = (plays: Record<string, number>): unknown[] => ['admin_refresh_daily_stats_counted', { p_from: '2026-12-24', p_to: '2026-12-25', p_counted_to: '2026-12-24', p_quiz_plays: { '2026-12-24': plays } }];

beforeEach(() => { dayCounts.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => undefined); });

describe('refreshDailyStats, counted', () => {
  it('gives yesterday its kept count and does not run the full function', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const closed = vi.fn().mockResolvedValue({ kpop: 12, anime: 3 });
    expect(await refreshDailyStats({ rpc } as unknown as SupabaseClient, NOW, closed)).toBe('done');
    expect(closed).toHaveBeenCalledWith(expect.anything(), YESTERDAY_MS, NOW.getTime());
    expect(rpc.mock.calls).toEqual([COUNTED({ kpop: 12, anime: 3 })]);
  });

  it('runs the AD-1 function when the counted one is not applied, when it fails, when the count fails or the day is not over', async () => {
    const cases: Array<[() => Promise<unknown>, { error: unknown } | null]> = [
      [async () => ({ kpop: 1 }), { error: { code: 'PGRST202' } }],
      [async () => ({ kpop: 1 }), { error: { code: '57014' } }],
      [async () => { throw new Error('down'); }, null],
      [async () => null, null],
    ];
    for (const [count, first] of cases) {
      const rpc = vi.fn();
      if (first) rpc.mockResolvedValueOnce(first);
      rpc.mockResolvedValue({ error: null });
      expect(await refreshDailyStats({ rpc } as unknown as SupabaseClient, NOW, count as never)).toBe('done');
      expect(rpc.mock.calls.at(-1)).toEqual(OLD);
      expect(rpc).toHaveBeenCalledTimes(first ? 2 : 1);
    }
  });

  it('still says not_applied when AD-1 itself is missing', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { code: 'PGRST202' } });
    expect(await refreshDailyStats({ rpc } as unknown as SupabaseClient, NOW, async () => ({ kpop: 1 }))).toBe('not_applied');
  });
});

describe('closedDayPlaysBySite', () => {
  const quizzesDb = (rows: Array<{ id: string; site_id: string }>, error: unknown = null): { db: SupabaseClient; asked: string[][] } => {
    const asked: string[][] = [];
    const db = { from: () => ({ select: () => ({ in: async (_c: string, ids: string[]) => { asked.push(ids); return { data: rows.filter((r) => ids.includes(r.id)), error }; } }) }) };
    return { db: db as unknown as SupabaseClient, asked };
  };

  it('sums the hours of each quiz per site, and leaves out a quiz that is gone', async () => {
    dayCounts.mockResolvedValue({ q1: [0, 2, 13, 1], q2: [5, 4], q3: [1, 1], gone: [2, 7] });
    const { db, asked } = quizzesDb([{ id: 'q1', site_id: 'kpop' }, { id: 'q2', site_id: 'kpop' }, { id: 'q3', site_id: 'anime' }]);
    expect(await closedDayPlaysBySite(db, YESTERDAY_MS, NOW.getTime())).toEqual({ kpop: 7, anime: 1 });
    expect(dayCounts).toHaveBeenCalledWith(YESTERDAY_MS);
    expect(asked).toEqual([['q1', 'q2', 'q3', 'gone']]);
  });

  it('asks for the quizzes 200 at a time', async () => {
    dayCounts.mockResolvedValue(Object.fromEntries(Array.from({ length: 450 }, (_, i) => [`q${i}`, [0, 1]])));
    const { db, asked } = quizzesDb(Array.from({ length: 450 }, (_, i) => ({ id: `q${i}`, site_id: 'kpop' })));
    expect(await closedDayPlaysBySite(db, YESTERDAY_MS, NOW.getTime())).toEqual({ kpop: 450 });
    expect(asked.map((a) => a.length)).toEqual([200, 200, 50]);
  });

  it('gives nothing for a day that is not over (15 minutes past midnight), and throws on a failed read', async () => {
    const { db } = quizzesDb([]);
    expect(await closedDayPlaysBySite(db, YESTERDAY_MS, Date.parse('2026-12-25T00:10:00Z'))).toBeNull();
    expect(dayCounts).not.toHaveBeenCalled();
    dayCounts.mockResolvedValue({ q1: [0, 1] });
    await expect(closedDayPlaysBySite(quizzesDb([], { code: '57014' }).db, YESTERDAY_MS, NOW.getTime())).rejects.toThrow('57014');
    dayCounts.mockRejectedValue(new Error('down'));
    await expect(closedDayPlaysBySite(db, YESTERDAY_MS, NOW.getTime())).rejects.toThrow('down');
  });
});
