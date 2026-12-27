// AD-3: periods against the period before, "non mesuré" instead of a partial total, today apart, the drop rule, the CSV.
import { describe, expect, it, vi } from 'vitest';

import { computeStats, GAMES, loadPanelStats, loadStats, statsCsv } from './stats';

import type { StatRow } from './daily-report';
import type { SupabaseClient } from '@supabase/supabase-js';

const panel = vi.hoisted(() => ({ cached: [] as { keys: string[]; options: unknown }[], asked: [] as string[], tables: [] as string[] }));
vi.mock('next/cache', () => ({
  unstable_cache: (fn: (from: string) => unknown, keys: string[], options: unknown) => {
    panel.cached.push({ keys, options });
    return (from: string) => { panel.asked.push(from); return fn(from); };
  },
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      panel.tables.push(table);
      const q = { select: () => q, gte: () => q, order: () => q, range: async () => ({ data: [], error: null }) };
      return q;
    },
  }),
}));

const NOW = new Date('2026-12-26T12:00:00Z');
const dayAt = (back: number): string => new Date(NOW.getTime() - back * 86_400_000).toISOString().slice(0, 10);

function rows(value: (back: number, metric: string, site: string) => number, days = 60): StatRow[] {
  return Array.from({ length: days }, (_, back) => back).flatMap((back) => GAMES.flatMap((g) => (g.sites ?? ['all']).map((site) => ({
    day: dayAt(back), site_id: site, metric: g.metric, value: value(back, g.metric, site), computed_at: '2026-12-26T04:15:00Z',
  }))));
}
const quiz = (s: ReturnType<typeof computeStats>) => s.games.find((g) => g.game.key === 'quiz')!;

describe('computeStats', () => {
  it('compares the period with the one before and leaves today out of the totals', () => {
    const data = rows((back, metric, site) => (metric !== 'quiz_plays' || site !== 'kpop' ? 0 : back === 0 ? 999 : back <= 7 ? 100 : 50));
    const s = computeStats(data, { days: 7, site: null, now: NOW });
    expect(quiz(s)).toMatchObject({ total: 700, before: 350, change: 100, today: 999 });
    expect(quiz(s).points).toHaveLength(8);
    expect(quiz(s).points[7]!.day).toBe('2026-12-26');
  });

  it('is "non mesuré" when a day of the period has no row or an early one', () => {
    const data = rows(() => 1).filter((r) => !(r.day === dayAt(3) && r.metric === 'quiz_plays' && r.site_id === 'anime'));
    const s = computeStats(data, { days: 7, site: null, now: NOW });
    expect(quiz(s).total).toBeNull();
    expect(quiz(s).before).toBe(21);
    expect(quiz(s).change).toBeNull();
    expect(quiz(computeStats(data, { days: 7, site: 'kpop', now: NOW })).total).toBe(7);
    const early = rows(() => 1).map((r) => (r.day === dayAt(1) ? { ...r, computed_at: `${r.day}T23:00:00Z` } : r));
    expect(quiz(computeStats(early, { days: 7, site: null, now: NOW })).total).toBeNull();
  });

  it('keeps one site to its figures, averages the daily voters and leaves signups to the network', () => {
    const data = rows(() => 10);
    const anime = computeStats(data, { days: 7, site: 'anime', now: NOW });
    expect(anime.games.map((g) => g.game.key)).not.toContain('duels');
    expect(anime.games.map((g) => g.game.key)).toContain('quiz');
    expect(computeStats(data, { days: 28, site: null, now: NOW }).games.find((g) => g.game.key === 'votants')!.total).toBe(10);
  });

  it('flags yesterday against the same weekday: more than 30 % from at least 100', () => {
    const data = rows((back, metric, site) => (metric === 'duel_votes' && site === 'kpop' ? (back === 1 ? 490 : 2000) : back === 1 ? 1 : 99));
    expect(computeStats(data, { days: 7, site: null, now: NOW }).drops).toEqual([{ label: 'Votes de duels', now: 490, before: 2000, site: 'kpop' }]);
  });

  it('writes a CSV of days and numbers, today marked partial', () => {
    const s = { state: 'ok' as const, ...computeStats(rows(() => 1).filter((r) => r.day !== dayAt(2)), { days: 7, site: null, now: NOW }) };
    const lines = statsCsv(s).split('\n');
    expect(lines).toHaveLength(9);
    expect(lines[0]!.startsWith('jour (UTC);Parties de quiz')).toBe(true);
    expect(lines.at(-1)).toContain('2026-12-26 (partiel)');
    expect(lines[6]).toContain('non mesuré');
  });

  it('says when the table is not there, without inventing a figure', async () => {
    const q = { select: () => q, gte: () => q, order: () => q, range: async () => ({ data: null, error: { message: 'relation "public.admin_daily_stats" does not exist' } }) };
    const s = await loadStats({ from: () => q } as unknown as SupabaseClient, { days: 7, site: null, now: NOW });
    expect(s.state).toBe('missing');
    expect(s.games.every((g) => g.total === null)).toBe(true);
  });
});

describe('loadPanelStats', () => {
  it('reads the daily table only, through a five minute cache, one window for both periods and every site', async () => {
    await loadPanelStats({ days: 7, site: null, now: NOW });
    await loadPanelStats({ days: 28, site: 'anime', now: NOW });
    expect(panel.cached).toEqual([{ keys: ['admin:daily-stats:v1'], options: { revalidate: 300, tags: ['admin-stats'] } }]);
    expect(panel.asked).toEqual([dayAt(56), dayAt(56)]);
    expect(new Set(panel.tables)).toEqual(new Set(['admin_daily_stats']));
  });
});
