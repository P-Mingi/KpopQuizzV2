// The old ban and unban routes also block and open the sign-in (Auth ban_duration); their answers and journal lines are unchanged.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

import { memoryDb, type Faults, type Tables } from '@/lib/admin/queue-test-db';

const state = vi.hoisted(() => ({ db: null as unknown, journal: [] as unknown[] }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => state.db }));
vi.mock('@/lib/admin/guard', () => ({ adminNotFound: () => new NextResponse(null, { status: 404 }), requireAdmin: async () => ({ ok: true, user: { id: 'admin' } }) }));
vi.mock('@/lib/admin/journal', () => ({ journaled: (res: unknown, adminId: string, entry: unknown) => { state.journal.push([adminId, entry]); return res; } }));
vi.mock('@/lib/admin/account-quizzes', () => ({ quizzesOfAccount: async () => [] }));
vi.mock('@/lib/seo/quiz-freshness', () => ({ onQuizzesChanged: () => undefined }));

const seed = (open: boolean): Tables => ({
  profiles: [{ id: 'u', banned_at: null }],
  quizzes: [],
  account_suspensions: [{ id: 's', user_id: 'u', lifted_at: open ? null : '2026-01-01T00:00:00Z' }],
});

async function call(which: 'ban' | 'unban', tables: Tables, faults: Faults = {}) {
  const made = memoryDb(tables, faults);
  state.db = made.db;
  const { POST } = which === 'ban' ? await import('./[id]/ban/route') : await import('./[id]/unban/route');
  const res = await POST(new NextRequest(`https://x.test/api/admin/user/u/${which}`, { method: 'POST' }), { params: Promise.resolve({ id: 'u' }) });
  return { ...made, status: res.status, body: await res.json() };
}

beforeEach(() => { state.journal = []; });

describe('old ban and unban routes', () => {
  it('ban: no end on the sign-in', async () => {
    const r = await call('ban', seed(false));
    expect(r.bans).toEqual([['u', '876000h']]);
    expect([r.status, r.body]).toEqual([200, { success: true }]);
    expect(state.journal).toEqual([['admin', { action: 'user.ban', type: 'user', id: 'u' }]]);
  });

  it('unban: opens the sign-in when no suspension is open', async () => {
    const r = await call('unban', seed(false));
    expect(r.bans).toEqual([['u', 'none']]);
    expect([r.status, r.body]).toEqual([200, { success: true }]);
    expect(state.journal).toEqual([['admin', { action: 'user.unban', type: 'user', id: 'u' }]]);
  });

  it('unban: an open suspension keeps the sign-in blocked', async () => {
    const r = await call('unban', seed(true));
    expect(r.bans).toEqual([]);
    expect(r.status).toBe(200);
  });

  it('unban: with no suspension table at all, the sign-in opens', async () => {
    const { account_suspensions: _, ...rest } = seed(false);
    expect((await call('unban', rest)).bans).toEqual([['u', 'none']]);
  });

  it('a refusal of Auth changes neither the answer nor the journal', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await call('ban', seed(false), { auth: true });
    expect([r.status, r.body]).toEqual([200, { success: true }]);
    expect(state.journal).toHaveLength(1);
    expect(said).toHaveBeenCalledWith('admin ban: the sign-in could not be blocked');
    said.mockRestore();
  });

  it('a failed profile write leaves the sign-in alone', async () => {
    for (const which of ['ban', 'unban'] as const) {
      const r = await call(which, seed(false), { update: (t) => t === 'profiles' });
      expect([r.status, r.bans]).toEqual([500, []]);
    }
  });
});
