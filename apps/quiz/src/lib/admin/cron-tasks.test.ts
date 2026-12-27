// AD-1: the two tasks hooked into existing crons do nothing without the SQL, and a lift never undoes a later ban.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const changed = vi.fn();
const logged = vi.fn();
vi.mock('@/lib/seo/quiz-freshness', () => ({ onQuizzesChanged: (...a: unknown[]) => changed(...a) }));
vi.mock('@/lib/admin/journal', () => ({ logAdminAction: (...a: unknown[]) => logged(...a) }));

import { liftExpiredSuspensions, refreshDailyStats } from './cron-tasks';

import type { SupabaseClient } from '@supabase/supabase-js';

interface Call { table: string; op: string; args: unknown[] }

function fake(answers: (table: string, op: string) => unknown): { db: SupabaseClient; calls: Call[] } {
  const calls: Call[] = [];
  const from = (table: string): unknown => {
    let op = 'select';
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'update', 'eq', 'is', 'not', 'lte', 'in', 'limit', 'maybeSingle']) {
      q[m] = (...args: unknown[]) => {
        if (m === 'update') op = 'update';
        calls.push({ table, op: m, args });
        return q;
      };
    }
    q['then'] = (ok: (v: unknown) => unknown) => Promise.resolve(answers(table, op)).then(ok);
    return q;
  };
  const auth = { admin: { updateUserById: async (id: string, p: { ban_duration: string }) => { calls.push({ table: 'auth', op: 'ban', args: [id, p.ban_duration] }); return { error: null }; } } };
  return { db: { from, auth } as unknown as SupabaseClient, calls };
}

const DUE = { id: 7, user_id: 'u', created_by: 'a', starts_at: '2026-12-01T00:00:00Z', removed_quiz_ids: ['q1'] };
const NOW = new Date('2026-12-25T10:00:00Z');

beforeEach(() => { changed.mockReset(); logged.mockReset(); });

describe('refreshDailyStats', () => {
  it('asks for yesterday and today (UTC), and says so when the function is not there', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: 'PGRST202' } });
    const db = { rpc } as unknown as SupabaseClient;
    expect(await refreshDailyStats(db, NOW)).toBe('done');
    expect(rpc).toHaveBeenCalledWith('admin_refresh_daily_stats', { p_from: '2026-12-24', p_to: '2026-12-25' });
    expect(await refreshDailyStats(db, NOW)).toBe('not_applied');
  });
});

describe('liftExpiredSuspensions', () => {
  it('does nothing without the table', async () => {
    const { db, calls } = fake(() => ({ data: null, error: { code: '42P01' } }));
    expect(await liftExpiredSuspensions(db, NOW)).toBe('not_applied');
    expect(calls.some((c) => c.op === 'update')).toBe(false);
  });

  it('unblocks, publishes back the removed quizzes and closes the line', async () => {
    const { db, calls } = fake((t, op) => ({
      error: null,
      data: t === 'account_suspensions' && op === 'select' ? [DUE] : t === 'profiles' ? { banned_at: null } : [{ slug: 's', site_id: 'kpop', groups: null }],
    }));
    expect(await liftExpiredSuspensions(db, NOW)).toBe('done');
    // The exact start only: an older permanent ban and a later one both stay.
    expect(calls).toContainEqual({ table: 'profiles', op: 'eq', args: ['banned_at', DUE.starts_at] });
    expect(calls).toContainEqual({ table: 'quizzes', op: 'in', args: ['id', ['q1']] });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(calls).toContainEqual({ table: 'auth', op: 'ban', args: ['u', 'none'] });
    expect(logged).toHaveBeenCalledWith('a', { action: 'suspension.expired', type: 'user', id: 'u' });
  });

  it('keeps the quizzes removed when the account was banned again since', async () => {
    const { db, calls } = fake((t, op) => ({
      error: null,
      data: t === 'account_suspensions' && op === 'select' ? [DUE] : t === 'profiles' ? { banned_at: '2026-12-20T00:00:00Z' } : [],
    }));
    await liftExpiredSuspensions(db, NOW);
    expect(calls.some((c) => c.table === 'quizzes')).toBe(false);
    expect(calls.some((c) => c.table === 'auth')).toBe(false);
  });

  it('leaves the line open when a step fails', async () => {
    const { db, calls } = fake((t, op) => (t === 'profiles' ? { data: null, error: { code: 'X' } } : { data: op === 'select' ? [DUE] : null, error: null }));
    expect(await liftExpiredSuspensions(db, NOW)).toBe('failed');
    expect(calls.some((c) => c.table === 'account_suspensions' && c.op === 'update')).toBe(false);
  });
});
