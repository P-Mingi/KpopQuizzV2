// The handles of the Team accounts are never available, and the admin user edit gives none to another account.
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ current: 'fan_one', updates: [] as unknown[] }));
const table = (): Record<string, unknown> => {
  const q: Record<string, unknown> = {};
  let columns = '';
  let neq = false;
  q.select = (c: string) => { columns = c; return q; };
  q.eq = () => q;
  q.neq = () => { neq = true; return q; };
  q.maybeSingle = async () => ({ data: columns === 'username' && !neq ? { username: state.current } : null });
  q.update = (u: unknown) => { state.updates.push(u); return { eq: async () => ({ error: null }) }; };
  return q;
};
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: table }),
  createServiceRoleClient: () => ({ from: table }),
}));
// AD-1: the real gate hands back the admin (gate.user.id goes into the journal line of the admin edit).
vi.mock('@/lib/admin/guard', () => ({ requireAdmin: async () => ({ ok: true, user: { id: 'admin-test' } }), adminNotFound: () => new Response(null, { status: 404 }) }));

import { POST as edit } from '@/app/api/admin/user/[id]/edit/route';

import { GET } from './route';

const check = async (name: string): Promise<unknown> => (await GET(new NextRequest(`https://kpopquiz.org/api/auth/check-username?username=${name}`))).json();
const rename = (username: string): Promise<Response> =>
  edit(new NextRequest('https://kpopquiz.org/api/admin/user/u2/edit', { method: 'POST', body: JSON.stringify({ username }) }), { params: Promise.resolve({ id: 'u2' }) });

beforeEach(() => { state.current = 'fan_one'; state.updates = []; });

describe('oq_creator_NN', () => {
  it('is not available', async () => {
    expect(await check('oq_creator_99')).toEqual({ available: false });
    expect(await check('fan_two')).toEqual({ available: true });
    expect(await check('otakuquiz_team')).toEqual({ available: false });
  });

  it('the admin edit gives it to no other account, and keeps it on the one that holds it', async () => {
    expect((await rename('oq_creator_99')).status).toBe(400);
    expect((await rename(' OQ_Creator_99 ')).status).toBe(400);
    expect(state.updates).toEqual([]);
    state.current = 'oq_creator_14';
    expect((await rename('oq_creator_14')).status).toBe(200);
    expect(state.updates).toHaveLength(1);
    state.current = 'fan_one';
    expect((await rename(' Otakuquiz_Team ')).status).toBe(400);
    state.current = 'otakuquiz_team';
    expect((await rename('otakuquiz_team')).status).toBe(200);
  });
});
