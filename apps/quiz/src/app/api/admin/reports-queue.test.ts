// CHANTIER-1 lot A0 (ADMIN_AUDIT F3, F4): the reports queue of /admin and the flagged / removed filters of /api/admin/quizzes are read with
// the service role, after requireAdmin. The signed-in client stands in for RLS here: it sees no report and no flagged or removed quiz, as
// the live SELECT policies do. Without the admin, both answer the admin 404 and no service-role client is made.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordingDb } from '@/lib/site/test-recorder';

import type { RecordingDb } from '@/lib/site/test-recorder';

const state = vi.hoisted(() => ({ user: null as unknown, service: null as unknown, serviceMade: 0 }));

vi.mock('next/navigation', async (orig) => ({ ...(await orig<typeof import('next/navigation')>()), notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => state.user,
  createServiceRoleClient: () => { state.serviceMade += 1; return state.service; },
}));
vi.mock('@/app/(site)/admin/admin-dashboard', () => ({ AdminDashboard: () => null }));

import AdminPage from '@/app/(site)/admin/page';
import { GET as listQuizzes } from './quizzes/route';

const REPORT = { id: 'r-1', reason: 'spam', details: null, created_at: '2026-12-01T00:00:00Z', status: 'pending', quiz_id: 'q-1', quizzes: { id: 'q-1', title: 'Reported', slug: 'reported', status: 'flagged', report_count: 3 }, profiles: { username: 'someone' } };
const QUIZ = { id: 'q-1', title: 'Hidden', slug: 'hidden', status: 'removed', quiz_type: 'multiple_choice', play_count: 0, report_count: 3, total_score_sum: 0, total_completions: 0, difficulty: 'easy', created_at: '2026-12-01T00:00:00Z', questions: [{}, {}], groups: { name: 'BTS' }, profiles: { username: 'someone' } };

const userDb = (): RecordingDb => state.user as RecordingDb;
const serviceDb = (): RecordingDb => state.service as RecordingDb;
const signIn = (id: string | null): void => { state.user = recordingDb({ reports: [], quizzes: [], profiles: [] }, {}, id); };

beforeEach(() => {
  vi.stubEnv('ADMIN_USER_IDS', 'admin-1');
  state.serviceMade = 0;
  signIn('admin-1');
  state.service = recordingDb({ reports: [REPORT], quizzes: [QUIZ] });
});
afterEach(() => { vi.unstubAllEnvs(); });

const list = (status: string): Promise<Response> => listQuizzes(new NextRequest(`http://localhost/api/admin/quizzes?status=${status}`));

describe('the admin sees what RLS hides from a signed-in user', () => {
  it('/admin: the queue and its count hold reports made by other users', async () => {
    const page = await AdminPage() as React.ReactElement<{ initialData: unknown }>;
    expect(JSON.stringify(page.props.initialData)).toContain('"report_id":"r-1"');
    expect(JSON.stringify(page.props.initialData)).toContain('"pending_reports":1');
    expect(userDb().queries.some((q) => q.table === 'reports')).toBe(false);
    expect(serviceDb().queries.map((q) => q.table)).toEqual(['reports', 'reports']);
    expect(serviceDb().calls('reports', 'eq')).toEqual([['status', 'pending'], ['status', 'pending']]);
  });

  it.each(['flagged', 'removed'])('/api/admin/quizzes?status=%s lists the hidden quizzes', async (status) => {
    const res = await list(status);
    expect(res.status).toBe(200);
    expect((await res.json() as { quizzes: Array<{ id: string }> }).quizzes.map((q) => q.id)).toEqual(['q-1']);
    expect(serviceDb().calls('quizzes', 'eq')).toContainEqual(['status', status]);
    expect(userDb().queries.some((q) => q.table === 'quizzes')).toBe(false);
  });

  it('the service role only reads here', async () => {
    await AdminPage();
    await list('removed');
    const ops = serviceDb().queries.flatMap((q) => q.ops.map(([m]) => m));
    expect(ops.filter((m) => ['insert', 'update', 'upsert', 'delete'].includes(m))).toEqual([]);
    expect(serviceDb().rpcs).toEqual([]);
  });
});

describe('without the admin: 404, and no service-role client', () => {
  it.each([['a signed-out visitor', null], ['a signed-in fan', 'fan-9']])('%s', async (_name, id) => {
    signIn(id);
    for (const status of ['all', 'flagged', 'removed']) {
      const res = await list(status);
      expect(res.status).toBe(404);
      expect(await res.text()).toBe('{"error":"Not found.","code":"not_found"}');
    }
    await expect(AdminPage()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(state.serviceMade).toBe(0);
  });
});
