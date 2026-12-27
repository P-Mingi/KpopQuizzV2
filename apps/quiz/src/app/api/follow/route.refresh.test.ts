// COUTS-1 (B2 of the 2026-12-27 security review): on kpop a follow or an unfollow remakes /u/<username> (the follower count) only when it
// changed something: a re-follow (23505) or an unfollow that deleted no row leaves the page as it is.
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ insertError: null as { code: string; message: string } | null, deleted: 1 as number | null, paths: [] as string[] }));

vi.mock('next/cache', () => ({ revalidatePath: (p: string) => { state.paths.push(p); } }));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'kpop' }));
vi.mock('@/lib/notifications', () => ({ notifyNewFollower: async () => undefined }));
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: async () => false }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
    from: (table: string) => {
      const b = {
        select: () => b,
        eq: () => b,
        maybeSingle: async () => ({ data: table === 'profiles' ? { id: 'target', username: 'me-name' } : null, error: null }),
        insert: async () => ({ error: state.insertError }),
        delete: (o?: { count?: string }) => {
          const chain = { eq: () => chain, then: (r: (v: unknown) => unknown) => r({ error: null, count: o?.count === 'exact' ? state.deleted : null }) };
          return chain;
        },
      };
      return b;
    },
  }),
}));

import { POST } from './route';

const post = (action: string): NextRequest => new NextRequest('http://x.test/api/follow', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'target', action }) });

beforeEach(() => { Object.assign(state, { insertError: null, deleted: 1, paths: [] }); });

describe('the passport refresh follows a real change only', () => {
  it('a new follow and an unfollow that deleted a row remake /u/<username>', async () => {
    await POST(post('follow'));
    await POST(post('unfollow'));
    expect(state.paths).toEqual(['/u/target', '/u/target']);
  });

  it('a re-follow and an unfollow of nobody remake nothing', async () => {
    state.insertError = { code: '23505', message: 'duplicate' };
    state.deleted = 0;
    expect((await POST(post('follow'))).status).toBe(200);
    expect((await POST(post('unfollow'))).status).toBe(200);
    expect(state.paths).toEqual([]);
  });

  it('an unknown count refreshes', async () => {
    state.deleted = null;
    await POST(post('unfollow'));
    expect(state.paths).toEqual(['/u/target']);
  });
});
