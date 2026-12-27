// P1b: the four admin actions that change the status of a quiz expire the cache of the quizzes they change, and of no other.
// Since P1 the row of a quiz is cached under its own tag (quiz:<slug>): the 'quizzes' tag no longer drops it, so an action
// that expires nothing leaves a removed quiz served, or a restored quiz a 404, until the cache entry is an hour old.
//
// The database is a small in-memory one that filters and updates for real, so each test reads which rows the route changed.
// It also reads the select string like PostgREST: an unknown column or relation is an error, and a row carries only what
// was asked. So a route that asks for the wrong columns fails here, not in production.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stubAuth } from '@/lib/admin/test-support';

type QuizRow = { id: string; slug: string; status: string; creator_id: string; site_id: string; groups: { slug: string } | null };

const state = vi.hoisted(() => ({
  quizzes: [] as Array<Record<string, unknown>>,
  // fail[`${table}:${kind}`] = the message of the error that query answers (kind: read or write)
  fail: {} as Record<string, string>,
  log: [] as string[],
  // pages asked with a range and no order: PostgREST gives no stable order then, so pages can overlap or miss rows
  unordered: 0,
  db: null as unknown,
  tags: [] as string[],
  paths: [] as string[],
  after: [] as Array<() => Promise<void>>,
  pinged: [] as string[][],
}));

vi.mock('next/cache', () => ({
  revalidateTag: (tag: string) => { state.tags.push(tag); },
  revalidatePath: (p: string) => { state.paths.push(p); },
}));
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => Promise<void>) => { state.after.push(fn); } }));
vi.mock('@/lib/indexnow', () => ({ pingIndexNow: async (urls: string[]) => { state.pinged.push(urls); return { submitted: urls.length, batches: 1 }; } }));
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => state.db, createServiceRoleClient: () => state.db }));

import { POST as removeQuiz } from './quiz/[id]/remove/route';
import { POST as restoreQuiz } from './quiz/[id]/restore/route';
import { POST as banUser } from './user/[id]/ban/route';
import { POST as unbanUser } from './user/[id]/unban/route';

/** The relations a quiz row can embed, as the schema has them (quizzes.group_id -> groups). */
const RELATIONS: Record<string, string[]> = { groups: ['slug', 'name', 'id'] };

/** One row cut to a PostgREST select string, or the error PostgREST answers for a column or relation it does not know. */
function project(row: Record<string, unknown>, columns: string): { row: Record<string, unknown> } | { error: string } {
  const out: Record<string, unknown> = {};
  for (const part of columns.split(/,(?![^(]*\))/).map((p) => p.trim())) {
    const embed = /^(\w+)\(([^)]*)\)$/.exec(part);
    if (embed) {
      const [, relation, inner] = embed as unknown as [string, string, string];
      const known = RELATIONS[relation];
      if (!known) return { error: `Could not find a relationship between 'quizzes' and '${relation}' in the schema cache` };
      const wanted = inner.split(',').map((c) => c.trim());
      const unknown = wanted.find((c) => !known.includes(c));
      if (unknown) return { error: `column ${relation}.${unknown} does not exist` };
      const value = row[relation] as Record<string, unknown> | null;
      out[relation] = value ? Object.fromEntries(wanted.map((c) => [c, value[c]])) : null;
    } else if (part in row && !(part in RELATIONS)) out[part] = row[part];
    else return { error: `column quizzes.${part} does not exist` };
  }
  return { row: out };
}

/** A PostgREST-like builder over state.quizzes: eq filters, update writes, select returns, order sorts, range pages. */
function memoryDb(): unknown {
  return {
    auth: stubAuth(() => ({ user: { id: 'admin-1' } })),
    from(table: string) {
      const eqs: Array<[string, unknown]> = [];
      let payload: Record<string, unknown> | null = null;
      let returning: string | null = null;
      let single = false;
      let range: [number, number] | null = null;
      let orderBy: string | null = null;
      const run = (): { data: unknown; error: { message: string } | null } => {
        const kind = payload ? 'write' : 'read';
        state.log.push(`${table}:${kind}`);
        const failure = state.fail[`${table}:${kind}`];
        if (failure) return { data: null, error: { message: failure } };
        if (table !== 'quizzes') return { data: null, error: null };
        let rows = state.quizzes.filter((r) => eqs.every(([k, v]) => r[k] === v));
        if (payload) for (const r of rows) Object.assign(r, payload);
        if (payload && returning === null) return { data: null, error: null };
        if (range && !orderBy) state.unordered += 1;
        if (orderBy) rows = [...rows].sort((a, b) => String(a[orderBy!]).localeCompare(String(b[orderBy!])));
        if (range) rows = rows.slice(range[0], range[1] + 1);
        const out: Array<Record<string, unknown>> = [];
        for (const r of rows) {
          const cut = project(r, returning ?? '*');
          if ('error' in cut) return { data: null, error: { message: cut.error } };
          out.push(cut.row);
        }
        return { data: single ? out[0] ?? null : out, error: null };
      };
      const b: Record<string, unknown> = {
        update: (p: Record<string, unknown>) => { payload = p; return b; },
        select: (columns: string) => { returning = columns; return b; },
        eq: (k: string, v: unknown) => { eqs.push([k, v]); return b; },
        order: (k: string) => { orderBy = k; return b; },
        range: (from: number, to: number) => { range = [from, to]; return b; },
        maybeSingle: () => { single = true; return b; },
        then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
      };
      return b;
    },
  };
}

const quiz = (id: string, status: string, creator: string, group: string | null = 'bts', site = 'kpop'): QuizRow =>
  ({ id, slug: `quiz-${id}`, status, creator_id: creator, site_id: site, groups: group ? { slug: group } : null });
const statusOf = (id: string): unknown => state.quizzes.find((r) => r.id === id)?.status;
const quizTags = (): string[] => state.tags.filter((t) => t.startsWith('quiz:')).sort();
const post = (path: string): NextRequest => new NextRequest(`http://localhost${path}`, { method: 'POST', body: '{}' });
const ctx = (id: string): { params: Promise<{ id: string }> } => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  delete process.env.SITE_SCOPE;
  vi.stubEnv('ADMIN_USER_IDS', 'admin-1');
  state.quizzes = [quiz('a', 'published', 'fan-1'), quiz('b', 'published', 'fan-2', 'twice')];
  state.fail = {}; state.log = []; state.unordered = 0; state.tags = []; state.paths = []; state.after = []; state.pinged = [];
  state.db = memoryDb();
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('admin: remove a quiz', () => {
  it('removing quiz A expires quiz:A and not quiz:B', async () => {
    const res = await removeQuiz(post('/api/admin/quiz/a/remove'), ctx('a'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(statusOf('a')).toBe('removed');
    expect(statusOf('b')).toBe('published');
    expect(state.tags).toContain('quiz:quiz-a');
    expect(state.tags).not.toContain('quiz:quiz-b');
    expect(quizTags()).toEqual(['quiz:quiz-a']);
  });

  it('the lists, the counts, the quiz page, its hub, /new, the home and the sitemap are refreshed, and IndexNow hears of it', async () => {
    await removeQuiz(post('/api/admin/quiz/a/remove'), ctx('a'));
    expect(state.tags).toEqual(['quizzes', 'quiz:quiz-a', 'groups', 'group-quizzes:bts']);
    expect(state.paths).toEqual(['/q/quiz-a', '/bts-quiz', '/new', '/', '/sitemap.xml']);
    expect(state.pinged).toEqual([]);
    await state.after[0]!();
    expect(state.pinged).toEqual([['/q/quiz-a', '/bts-quiz', '/new']]);
  });

  it('an id that names no quiz answers as before and expires nothing', async () => {
    const res = await removeQuiz(post('/api/admin/quiz/zz/remove'), ctx('zz'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(state.tags).toEqual([]);
    expect(state.paths).toEqual([]);
    expect(state.after).toEqual([]);
  });

  it('a failed update answers 500 as before and expires nothing', async () => {
    state.fail['quizzes:write'] = 'boom';
    const res = await removeQuiz(post('/api/admin/quiz/a/remove'), ctx('a'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to remove quiz' });
    expect(state.tags).toEqual([]);
  });

  it('the pending reports of the quiz are still resolved', async () => {
    await removeQuiz(post('/api/admin/quiz/a/remove'), ctx('a'));
    expect(state.log).toEqual(['quizzes:write', 'reports:write']);
  });

  it('a quiz with no group still expires its own tag and page', async () => {
    state.quizzes = [quiz('a', 'published', 'fan-1', null)];
    await removeQuiz(post('/api/admin/quiz/a/remove'), ctx('a'));
    expect(quizTags()).toEqual(['quiz:quiz-a']);
    expect(state.paths).toEqual(['/q/quiz-a', '/new', '/', '/sitemap.xml']);
  });
});

describe('admin: restore a quiz', () => {
  beforeEach(() => { state.quizzes = [quiz('a', 'removed', 'fan-1'), quiz('b', 'removed', 'fan-2', 'twice')]; });

  it('restoring quiz A expires quiz:A, so a cached "not found" goes, and not quiz:B', async () => {
    const res = await restoreQuiz(post('/api/admin/quiz/a/restore'), ctx('a'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(statusOf('a')).toBe('published');
    expect(statusOf('b')).toBe('removed');
    expect(state.tags).toEqual(['quizzes', 'quiz:quiz-a', 'groups', 'group-quizzes:bts']);
    expect(state.paths).toEqual(['/q/quiz-a', '/bts-quiz', '/new', '/', '/sitemap.xml']);
  });

  it('a failed update answers 500 as before and expires nothing', async () => {
    state.fail['quizzes:write'] = 'boom';
    const res = await restoreQuiz(post('/api/admin/quiz/a/restore'), ctx('a'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to restore quiz' });
    expect(state.tags).toEqual([]);
  });

  it('an id that names no quiz expires nothing', async () => {
    const res = await restoreQuiz(post('/api/admin/quiz/zz/restore'), ctx('zz'));
    expect(res.status).toBe(200);
    expect(state.tags).toEqual([]);
  });
});

describe('admin: ban an account', () => {
  beforeEach(() => {
    state.quizzes = [
      quiz('a', 'published', 'fan-1'), quiz('b', 'published', 'fan-1', 'twice'), quiz('c', 'draft', 'fan-1'),
      quiz('d', 'published', 'fan-2'), quiz('e', 'removed', 'fan-1'),
    ];
  });

  it('every published quiz of the account is expired, and no quiz of another account', async () => {
    const res = await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(['a', 'b', 'c', 'e'].map(statusOf)).toEqual(['removed', 'removed', 'removed', 'removed']);
    expect(statusOf('d')).toBe('published');
    expect(quizTags()).toEqual(['quiz:quiz-a', 'quiz:quiz-b']);
    expect(state.tags).not.toContain('quiz:quiz-d');
  });

  it('the shared work is done once: lists, counts, one IndexNow request', async () => {
    await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(state.tags.filter((t) => t === 'quizzes')).toHaveLength(1);
    expect(state.tags.filter((t) => t === 'groups')).toHaveLength(1);
    expect(state.paths).toEqual(['/q/quiz-a', '/bts-quiz', '/new', '/q/quiz-b', '/twice-quiz', '/', '/sitemap.xml']);
    expect(state.after).toHaveLength(1);
    await state.after[0]!();
    expect(state.pinged).toEqual([['/q/quiz-a', '/bts-quiz', '/new', '/q/quiz-b', '/twice-quiz']]);
  });

  it('an account with more quizzes than one page of the database: every one is expired', async () => {
    state.quizzes = Array.from({ length: 2300 }, (_, i) => quiz(String(i).padStart(5, '0'), 'published', 'fan-1'));
    await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(quizTags()).toHaveLength(2300);
    expect(state.log.filter((l) => l === 'quizzes:read')).toHaveLength(3);
    expect(state.unordered).toBe(0);
    expect(state.quizzes.every((r) => r.status === 'removed')).toBe(true);
  });

  it('an account with one published quiz: that quiz is expired', async () => {
    state.quizzes = [quiz('a', 'published', 'fan-1'), quiz('d', 'published', 'fan-2')];
    await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(statusOf('a')).toBe('removed');
    expect(state.tags).toEqual(['quizzes', 'quiz:quiz-a', 'groups', 'group-quizzes:bts']);
    expect(state.paths).toEqual(['/q/quiz-a', '/bts-quiz', '/new', '/', '/sitemap.xml']);
  });

  it('an account with no published quiz expires nothing', async () => {
    state.quizzes = [quiz('c', 'draft', 'fan-1'), quiz('d', 'published', 'fan-2')];
    const res = await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(res.status).toBe(200);
    expect(state.tags).toEqual([]);
    expect(state.after).toEqual([]);
  });

  it('a failed read of the quizzes does not stop the ban: the quizzes are removed, nothing is expired', async () => {
    state.fail['quizzes:read'] = 'boom';
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(statusOf('a')).toBe('removed');
    expect(state.tags).toEqual([]);
  });

  it('a failed update of the quizzes: the answer is the one of before, nothing is expired and IndexNow hears nothing', async () => {
    state.fail['quizzes:write'] = 'boom';
    const res = await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(statusOf('a')).toBe('published');
    expect(state.tags).toEqual([]);
    expect(state.paths).toEqual([]);
    expect(state.after).toEqual([]);
  });

  it('with the site scope on, the quizzes of the account on another site are removed as before and none of their addresses is expired here', async () => {
    vi.stubEnv('SITE_SCOPE', '1');
    state.quizzes.push(quiz('z', 'published', 'fan-1', 'naruto', 'anime'));
    await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(statusOf('z')).toBe('removed');
    expect(quizTags()).toEqual(['quiz:quiz-a', 'quiz:quiz-b']);
    expect(state.paths).not.toContain('/q/quiz-z');
    expect(state.paths).not.toContain('/naruto-quiz');
    await state.after[0]!();
    expect(state.pinged.flat()).not.toContain('/q/quiz-z');
  });

  it('with the site scope off, the build serves every quiz: every quiz it removed is expired, and IndexNow hears of this site only', async () => {
    state.quizzes.push(quiz('z', 'published', 'fan-1', 'naruto', 'anime'));
    await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(quizTags()).toEqual(['quiz:quiz-a', 'quiz:quiz-b', 'quiz:quiz-z']);
    expect(state.paths).toContain('/q/quiz-z');
    await state.after[0]!();
    expect(state.pinged).toEqual([['/q/quiz-a', '/bts-quiz', '/new', '/q/quiz-b', '/twice-quiz']]);
  });

  it('an account whose only published quiz is on another site (scope off): it is expired and IndexNow hears nothing', async () => {
    state.quizzes = [quiz('z', 'published', 'fan-1', 'naruto', 'anime'), quiz('d', 'published', 'fan-2')];
    await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(quizTags()).toEqual(['quiz:quiz-z']);
    expect(state.after).toEqual([]);
  });

  it('a failed ban answers 500 as before: no quiz is read, removed or expired', async () => {
    state.fail['profiles:write'] = 'boom';
    const res = await banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to ban user' });
    expect(state.log).toEqual(['profiles:write']);
    expect(statusOf('a')).toBe('published');
    expect(state.tags).toEqual([]);
  });
});

describe('admin: restore an account', () => {
  beforeEach(() => {
    state.quizzes = [
      quiz('a', 'removed', 'fan-1'), quiz('b', 'removed', 'fan-1', 'twice'), quiz('c', 'draft', 'fan-1'),
      quiz('d', 'removed', 'fan-2'), quiz('e', 'published', 'fan-1'),
    ];
  });

  it('every quiz the action publishes again is expired, and no other', async () => {
    const res = await unbanUser(post('/api/admin/user/fan-1/unban'), ctx('fan-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(['a', 'b', 'c', 'd', 'e'].map(statusOf)).toEqual(['published', 'published', 'draft', 'removed', 'published']);
    expect(quizTags()).toEqual(['quiz:quiz-a', 'quiz:quiz-b']);
    expect(state.tags.filter((t) => t === 'quizzes')).toHaveLength(1);
    expect(state.tags.filter((t) => t === 'groups')).toHaveLength(1);
  });

  it('a failed update of the quizzes: the answer is the one of before, nothing is expired and IndexNow hears nothing', async () => {
    state.fail['quizzes:write'] = 'boom';
    const res = await unbanUser(post('/api/admin/user/fan-1/unban'), ctx('fan-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(statusOf('a')).toBe('removed');
    expect(state.tags).toEqual([]);
    expect(state.paths).toEqual([]);
    expect(state.after).toEqual([]);
  });

  it('with the site scope on, the quizzes of the account on another site come back as before and none of their addresses is expired here', async () => {
    vi.stubEnv('SITE_SCOPE', '1');
    state.quizzes.push(quiz('z', 'removed', 'fan-1', 'naruto', 'anime'));
    await unbanUser(post('/api/admin/user/fan-1/unban'), ctx('fan-1'));
    expect(statusOf('z')).toBe('published');
    expect(quizTags()).toEqual(['quiz:quiz-a', 'quiz:quiz-b']);
    expect(state.paths).not.toContain('/q/quiz-z');
  });

  it('with the site scope off, every quiz it publishes again is expired, and IndexNow hears of this site only', async () => {
    state.quizzes.push(quiz('z', 'removed', 'fan-1', 'naruto', 'anime'));
    await unbanUser(post('/api/admin/user/fan-1/unban'), ctx('fan-1'));
    expect(quizTags()).toEqual(['quiz:quiz-a', 'quiz:quiz-b', 'quiz:quiz-z']);
    await state.after[0]!();
    expect(state.pinged).toEqual([['/q/quiz-a', '/bts-quiz', '/new', '/q/quiz-b', '/twice-quiz']]);
  });

  it('a failed unban answers 500 as before: no quiz is read, published or expired', async () => {
    state.fail['profiles:write'] = 'boom';
    const res = await unbanUser(post('/api/admin/user/fan-1/unban'), ctx('fan-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to unban user' });
    expect(state.log).toEqual(['profiles:write']);
    expect(statusOf('a')).toBe('removed');
    expect(state.tags).toEqual([]);
  });
});

describe('admin: someone who is not an admin', () => {
  it('gets the admin 404 from the four routes and nothing is expired', async () => {
    state.db = { ...(memoryDb() as Record<string, unknown>), auth: stubAuth(() => ({ user: { id: 'fan-9' } })) };
    for (const call of [
      () => removeQuiz(post('/api/admin/quiz/a/remove'), ctx('a')), () => restoreQuiz(post('/api/admin/quiz/a/restore'), ctx('a')),
      () => banUser(post('/api/admin/user/fan-1/ban'), ctx('fan-1')), () => unbanUser(post('/api/admin/user/fan-1/unban'), ctx('fan-1')),
    ]) expect((await call()).status).toBe(404);
    expect(state.log).toEqual([]);
    expect(state.tags).toEqual([]);
    expect(statusOf('a')).toBe('published');
  });
});
