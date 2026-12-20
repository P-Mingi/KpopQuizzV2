// CHANTIER-1 lot L1: the play route grants perfect_score, hard_mode and viral_hit with the service role. The player's own client never writes
// user_badges, so the route does not depend on a public INSERT right on that table.
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ writes: [] as Array<{ who: string; badge: string; user: string }> }));

function db(who: 'player' | 'service') {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'player-1' } } }) },
    rpc: async (fn: string) => (fn === 'record_play' ? { data: [{ play_id: 'play-1', percentile: 80 }], error: null } : { data: 3040, error: null }),
    from(table: string) {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'gte', 'is', 'limit', 'update']) q[m] = () => q;
      q.upsert = (row: { badge_id: string; user_id: string }) => { if (table === 'user_badges') state.writes.push({ who, badge: row.badge_id, user: row.user_id }); return q; };
      q.single = async () => ({ data: { id: 'quiz-1', difficulty: 'hard', creator_id: 'creator-1', play_count: 999, title: 'Quiz' }, error: null });
      q.then = (ok: (v: unknown) => unknown) => ok({ data: [], error: null, count: 10 });
      return q;
    },
  };
}

vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'kpop' }));
vi.mock('@/lib/ux-v12', () => ({ isUxV12: () => false }));
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => db('player'), createServiceRoleClient: () => db('service') }));
vi.mock('@/lib/notifications', () => ({ notifyMilestone: async () => {} }));
vi.mock('@/lib/badges/award', () => ({ checkTierBadges: async () => [] }));
vi.mock('@/lib/quiz/time-stats', () => ({ timeSample: () => null, recordTimeSample: async () => {} }));

import { POST } from './route';

beforeEach(() => { state.writes = []; });

describe('badges of a finished quiz', () => {
  it('a perfect score on a hard quiz at its 1000th play: the three badges, all through the service role', async () => {
    const res = await POST(
      new NextRequest('https://kpopquiz.org/api/quiz/quiz-1/play', { method: 'POST', body: JSON.stringify({ score: 10, total_questions: 10 }) }),
      { params: Promise.resolve({ id: 'quiz-1' }) },
    );
    expect(res.status).toBe(200);
    expect(state.writes).toEqual([
      { who: 'service', badge: 'perfect_score', user: 'player-1' },
      { who: 'service', badge: 'hard_mode', user: 'player-1' },
      { who: 'service', badge: 'viral_hit', user: 'creator-1' },
    ]);
  });
});
