import { afterEach, describe, expect, it, vi } from 'vitest';

// COUTS-1: the guest twin of /api/debate/open. Same body as that route asked with no session, no session read, a shared cache.

const getUser = vi.fn(async () => ({ data: { user: null } }));

function mock(opts: { debate: boolean }): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-26T12:00:00Z'));
  const chain = (data: unknown): Record<string, unknown> => { const c: Record<string, unknown> = {}; c.select = () => c; c.eq = () => c; c.maybeSingle = async () => ({ data }); return c; };
  vi.doMock('@/lib/supabase/server', () => ({
    createServerClient: async () => ({ auth: { getUser }, from: () => chain(null) }),
    createPublicReadClient: () => ({ from: (t: string) => chain(t === 'daily_debates' ? (opts.debate ? { date: 'd', question_id: 'q' } : null) : { question: 'Q?', side_a: 'A', side_b: 'B' }) }),
  }));
}

afterEach(() => { vi.useRealTimers(); vi.doUnmock('@/lib/supabase/server'); vi.resetModules(); getUser.mockClear(); });

describe('GET /api/debate/open/guest', { timeout: 60_000 }, () => {
  it('answers what the session route answers a guest, without reading the session', async () => {
    mock({ debate: true });
    const guest = await (await import('./route')).GET();
    expect(getUser).not.toHaveBeenCalled();
    expect(guest.headers.get('Cache-Control')).toBe('public, s-maxage=300');
    expect(await guest.json()).toEqual(await (await (await import('../route')).GET()).json());
  });
  it('no debate yet: one minute only', async () => {
    mock({ debate: false });
    const res = await (await import('./route')).GET();
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=60');
    expect(((await res.json()) as { debate: unknown }).debate).toBeNull();
  });
});
