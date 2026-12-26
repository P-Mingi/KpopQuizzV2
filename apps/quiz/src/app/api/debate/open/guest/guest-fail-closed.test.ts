import { afterEach, describe, expect, it, vi } from 'vitest';

// COUTS-1: the guest debate answer is kept by the edge for every guest, so a failed read of today's debate is answered "no debate"
// (as the session route answers it) with no-store: never kept, the next guest reads again.

function mock(failOn: 'daily_debates' | 'debate_questions'): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-26T12:00:00Z'));
  const chain = (t: string): Record<string, unknown> => {
    const c: Record<string, unknown> = {};
    c.select = () => c; c.eq = () => c;
    c.maybeSingle = async () => (t === failOn ? { data: null, error: { code: '57014', message: 'timeout' } } : { data: t === 'daily_debates' ? { date: 'd', question_id: 'q' } : { question: 'Q?', side_a: 'A', side_b: 'B' }, error: null });
    return c;
  };
  vi.doMock('@/lib/supabase/server', () => ({
    createServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) }, from: chain }),
    createPublicReadClient: () => ({ from: chain }),
  }));
}

afterEach(() => { vi.useRealTimers(); vi.doUnmock('@/lib/supabase/server'); vi.resetModules(); });

describe('GET /api/debate/open/guest, a failed read', { timeout: 60_000 }, () => {
  for (const table of ['daily_debates', 'debate_questions'] as const) {
    it(`${table} fails: no debate, and the edge does not keep it`, async () => {
      mock(table);
      const res = await (await import('./route')).GET();
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(await res.json()).toEqual({ signedIn: false, voted: false, debate: null });
      // The session route still answers as before: no debate, nothing thrown.
      expect(((await (await (await import('../route')).GET()).json()) as { debate: unknown }).debate).toBeNull();
    });
  }
});
