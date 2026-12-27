import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ user: null as { id: string } | null, username: 'fan' as string | null, paths: [] as string[] }));
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => { h.paths.push(p); } }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: h.user } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { username: h.username } }) }) }) }),
  }),
}));

import { POST } from './route';

beforeEach(() => { h.paths = []; h.username = 'fan'; });

describe('POST /api/auth/refresh-passport', () => {
  it('a guest refreshes nothing', async () => {
    h.user = null;
    expect((await POST()).status).toBe(401);
    expect(h.paths).toEqual([]);
  });

  it('a fan refreshes their own page only, once a minute', async () => {
    h.user = { id: 'u1' };
    expect(await (await POST()).json()).toEqual({ refreshed: true });
    expect(await (await POST()).json()).toEqual({ refreshed: false });
    expect(h.paths).toEqual(['/u/fan']);
  });

  it('an account without a username has no page', async () => {
    h.user = { id: 'u2' };
    h.username = null;
    expect(await (await POST()).json()).toEqual({ refreshed: false });
    expect(h.paths).toEqual([]);
  });
});
