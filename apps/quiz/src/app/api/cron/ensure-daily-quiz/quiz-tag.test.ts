// P1b: the daily publish can CREATE the quiz of the day (a bank row becomes a quiz). A "not found" read of its page before
// that is cached under the quiz's own tag (quiz:<slug>), which the 'quizzes' tag no longer drops since P1: the cron expires
// that tag too, so the new page is not a 404 for an hour.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  rpcData: 'quiz-id-1' as unknown,
  rpcError: null as string | null,
  slugRow: { slug: 'todays-quiz' } as unknown,
  slugThrows: false,
  // the quiz already flagged for the day, as the rotation reads it (select 'id')
  flaggedId: null as string | null,
  slugReads: [] as Array<[string, unknown]>,
  tags: [] as Array<[string, unknown]>,
  paths: [] as string[],
}));

vi.mock('@/lib/cron-auth', () => ({ isCronAuthorized: () => true }));
vi.mock('@/lib/dle/maintenance', () => ({ runDleMaintenance: async () => undefined }));
vi.mock('next/cache', () => ({
  revalidateTag: (tag: string, profile: unknown) => { state.tags.push([tag, profile]); },
  revalidatePath: (p: string) => { state.paths.push(p); },
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    rpc: async () => ({ data: state.rpcData, error: state.rpcError ? { message: state.rpcError } : null }),
    from: (table: string) => {
      const b: Record<string, unknown> = {};
      let cols = '';
      b.select = (c: string) => { cols = c; return b; };
      b.eq = (k: string, v: unknown) => { if (table === 'quizzes' && cols === 'slug') state.slugReads.push([k, v]); return b; };
      b.in = async () => ({ count: null, error: null });
      b.limit = () => b;
      b.maybeSingle = async () => {
        if (table === 'quizzes' && cols === 'slug') {
          if (state.slugThrows) throw new Error('network');
          return { data: state.slugRow, error: null };
        }
        if (table === 'quizzes' && cols === 'id' && state.flaggedId) return { data: { id: state.flaggedId }, error: null };
        return { data: null, error: null };
      };
      return b;
    },
  }),
}));

async function run(fix = ''): Promise<Response> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
  vi.stubEnv('SITE_ID', '');
  vi.stubEnv('QOTD_ROTATION_FIX', fix);
  const { GET } = await import('./route');
  return GET(new NextRequest('https://example.test/api/cron/ensure-daily-quiz'));
}

beforeEach(() => {
  state.rpcData = 'quiz-id-1'; state.rpcError = null; state.slugRow = { slug: 'todays-quiz' }; state.slugThrows = false;
  state.slugReads = []; state.tags = []; state.paths = []; state.flaggedId = null;
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('daily quiz cron: the caches it expires', () => {
  it('the lists, the tag of the quiz of the day and the home, at once', async () => {
    const res = await run();
    expect(res.status).toBe(200);
    expect(state.slugReads).toEqual([['id', 'quiz-id-1']]);
    expect(state.tags).toEqual([['quizzes', { expire: 0 }], ['quiz:todays-quiz', { expire: 0 }]]);
    expect(state.paths).toEqual(['/']);
  });

  it('the tag of that quiz only', async () => {
    await run();
    expect(state.tags.map(([t]) => t).filter((t) => t.startsWith('quiz:'))).toEqual(['quiz:todays-quiz']);
  });

  it('a publish that names no quiz expires the lists and the home as before, and reads no slug', async () => {
    state.rpcData = null;
    const res = await run();
    expect(res.status).toBe(200);
    expect(state.slugReads).toEqual([]);
    expect(state.tags).toEqual([['quizzes', { expire: 0 }]]);
    expect(state.paths).toEqual(['/']);
  });

  it.each([
    ['the quiz is not found', () => { state.slugRow = null; }],
    ['the row has no slug', () => { state.slugRow = { slug: '' }; }],
    ['the read throws', () => { state.slugThrows = true; }],
  ])('when %s, the run still answers 200 and expires the lists and the home', async (_name, arrange) => {
    arrange();
    const res = await run();
    expect(res.status).toBe(200);
    expect(state.tags).toEqual([['quizzes', { expire: 0 }]]);
    expect(state.paths).toEqual(['/']);
  });

  it('a failed publish answers 500 as before and expires nothing', async () => {
    state.rpcError = 'boom';
    const res = await run();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'boom' });
    expect(state.tags).toEqual([]);
    expect(state.paths).toEqual([]);
    expect(state.slugReads).toEqual([]);
  });

  it('with the rotation switch on, the quiz the rotation names is the one expired', async () => {
    state.flaggedId = 'quiz-id-rotation';
    const res = await run('1');
    expect(res.status).toBe(200);
    expect((await res.json()).quiz_id).toBe('quiz-id-rotation');
    expect(state.slugReads).toEqual([['id', 'quiz-id-rotation']]);
    expect(state.tags).toEqual([['quizzes', { expire: 0 }], ['quiz:todays-quiz', { expire: 0 }]]);
  });

  it('the response is the one of before: no new field', async () => {
    const res = await run();
    expect(Object.keys(await res.json()).sort()).toEqual(['date', 'ok']);
  });
});
