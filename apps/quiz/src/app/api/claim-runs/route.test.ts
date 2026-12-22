// UX-1 T9: GET /api/claim-runs, read only: what a claim would move for this browser (the guest passport's "On this
// device" card). The proof is the httpOnly cookie only, as for POST.
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = [string, ...unknown[]];
const state: { calls: Record<string, Call[]>; results: Record<string, { data: unknown; error: unknown }>; throws: boolean } = { calls: {}, results: {}, throws: false };

function chain(table: string): unknown {
  const calls: Call[] = (state.calls[table] ??= []);
  const c: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'is', 'in', 'order', 'limit', 'update']) {
    c[m] = (...a: unknown[]) => { calls.push([m, ...a]); return c; };
  }
  c.then = (ok: (v: unknown) => unknown) => Promise.resolve(state.results[table] ?? { data: [], error: null }).then(ok);
  return c;
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
  createServiceRoleClient: () => {
    if (state.throws) throw new Error('no db');
    return { from: (t: string) => chain(t) };
  },
}));
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: vi.fn(async () => false) }));

import { GET } from './route';

const ID = '00000000-0000-4000-8000-000000000009';
const req = (cookie?: string): NextRequest => new NextRequest('https://kpopquiz.org/api/claim-runs', { headers: cookie ? { cookie } : {} });

beforeEach(() => { state.calls = {}; state.results = {}; state.throws = false; });

describe('GET /api/claim-runs', () => {
  it('no proven browser id: the empty answer, private, and nothing is read', async () => {
    for (const r of [req(), req('nq_anon=not-a-uuid')]) {
      const res = await GET(r);
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      expect(await res.json()).toEqual({ plays: 0, more: false, best: null, recent: [] });
    }
    expect(state.calls).toEqual({});
  });

  it('reads the unowned runs of the cookie id only, then their published quizzes on this site', async () => {
    state.results.plays = { data: [
      { quiz_id: 'q1', score: 2, total_questions: 3, created_at: '2026-12-14T10:00:00Z' },
      { quiz_id: 'q2', score: 3, total_questions: 3, created_at: '2026-12-13T10:00:00Z' },
      { quiz_id: 'q1', score: 1, total_questions: 3, created_at: '2026-12-12T10:00:00Z' },
    ], error: null };
    state.results.quizzes = { data: [
      { id: 'q1', title: 'Synthetic one quiz', slug: 'synthetic-one-quiz', quiz_type: 'multiple_choice' },
      { id: 'q2', title: 'Synthetic two quiz', slug: 'synthetic-two-quiz', quiz_type: 'true_false' },
    ], error: null };
    const res = await GET(req(`nq_anon=${ID}`));
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.json()).toEqual({
      plays: 3,
      more: false,
      best: { score: 3, max: 3 },
      recent: [
        { title: 'Synthetic one quiz', slug: 'synthetic-one-quiz', score: 2, max: 3 },
        { title: 'Synthetic two quiz', slug: 'synthetic-two-quiz', score: 3, max: 3 },
      ],
    });
    expect(state.calls.plays).toEqual([
      ['select', 'quiz_id, score, total_questions, created_at'],
      ['eq', 'anon_id', ID],
      ['is', 'player_id', null],
      ['order', 'created_at', { ascending: false }],
      ['limit', 200],
    ]);
    const q = state.calls.quizzes ?? [];
    expect(q[0]).toEqual(['select', 'id, title, slug, quiz_type']);
    expect(q).toContainEqual(['eq', 'status', 'published']);
    expect(q[q.length - 1]).toEqual(['in', 'id', ['q1', 'q2']]);
    // read only: nothing is updated
    expect(Object.values(state.calls).flat().some((c) => c[0] === 'update')).toBe(false);
  });

  it('a failed read or no runs: the empty answer, never an error page', async () => {
    state.results.plays = { data: null, error: { message: 'column plays.anon_id does not exist' } };
    expect(await (await GET(req(`nq_anon=${ID}`))).json()).toEqual({ plays: 0, more: false, best: null, recent: [] });
    state.results.plays = { data: [{ quiz_id: 'q1', score: 1, total_questions: 1, created_at: 'a' }], error: null };
    state.results.quizzes = { data: null, error: { message: 'boom' } };
    expect(await (await GET(req(`nq_anon=${ID}`))).json()).toEqual({ plays: 0, more: false, best: null, recent: [] });
    state.throws = true;
    const res = await GET(req(`nq_anon=${ID}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ plays: 0, more: false, best: null, recent: [] });
  });
});
