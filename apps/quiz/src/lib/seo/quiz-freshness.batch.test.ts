// P1b: one action that changes many quizzes (an account banned or restored) expires each quiz's own tag, and does the shared
// work once. The row of a quiz is cached under its own tag since P1, so a quiz left out of the batch stays served for an hour.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ tags: [] as Array<[string, unknown]>, paths: [] as string[], after: [] as Array<() => Promise<void>>, pinged: [] as string[][] }));
vi.mock('next/cache', () => ({
  revalidateTag: (tag: string, profile: unknown) => { calls.tags.push([tag, profile]); },
  revalidatePath: (p: string) => { calls.paths.push(p); },
}));
vi.mock('next/server', () => ({ after: (fn: () => Promise<void>) => { calls.after.push(fn); } }));
vi.mock('@/lib/indexnow', () => ({ pingIndexNow: async (urls: string[]) => { calls.pinged.push(urls); return { submitted: urls.length, batches: 1 }; } }));

import { changedQuizOf } from './changed-quiz';
import { onQuizChanged, onQuizzesChanged } from './quiz-freshness';

beforeEach(() => { calls.tags = []; calls.paths = []; calls.after = []; calls.pinged = []; });

const tagNames = (): string[] => calls.tags.map(([t]) => t);

describe('a batch of changed quizzes', () => {
  it('expires the tag of each quiz of the batch, at once, and of no other quiz', () => {
    onQuizzesChanged('removed', [{ slug: 'quiz-a', groupSlug: 'bts' }, { slug: 'quiz-b', groupSlug: 'twice' }]);
    expect(calls.tags).toEqual([['quizzes', { expire: 0 }], ['quiz:quiz-a', { expire: 0 }], ['quiz:quiz-b', { expire: 0 }], ['groups', { expire: 0 }], ['group-quizzes:bts', { expire: 0 }], ['group-quizzes:twice', { expire: 0 }]]);
    expect(tagNames().filter((t) => t.startsWith('quiz:'))).toEqual(['quiz:quiz-a', 'quiz:quiz-b']);
  });

  it('expires the lists once and the counts once, whatever the size of the batch', () => {
    onQuizzesChanged('published', Array.from({ length: 40 }, (_, i) => ({ slug: `quiz-${i}`, groupSlug: 'bts' })));
    expect(tagNames().filter((t) => t === 'quizzes')).toHaveLength(1);
    expect(tagNames().filter((t) => t === 'groups')).toHaveLength(1);
    expect(tagNames().filter((t) => t.startsWith('quiz:'))).toHaveLength(40);
    expect(tagNames().filter((t) => t.startsWith('group-quizzes:'))).toEqual(['group-quizzes:bts']);
  });

  it('refreshes each page once: every quiz page, each hub, /new, the home and the sitemap', () => {
    onQuizzesChanged('removed', [{ slug: 'quiz-a', groupSlug: 'bts' }, { slug: 'quiz-b', groupSlug: 'bts' }, { slug: 'quiz-c', groupSlug: null }]);
    expect(calls.paths).toEqual(['/q/quiz-a', '/bts-quiz', '/new', '/q/quiz-b', '/q/quiz-c', '/', '/sitemap.xml']);
  });

  it('sends IndexNow one request for the whole batch, after the response', async () => {
    onQuizzesChanged('removed', [{ slug: 'quiz-a', groupSlug: 'bts' }, { slug: 'quiz-b', groupSlug: 'twice' }]);
    expect(calls.pinged).toEqual([]);
    expect(calls.after).toHaveLength(1);
    await calls.after[0]!();
    expect(calls.pinged).toEqual([['/q/quiz-a', '/bts-quiz', '/new', '/q/quiz-b', '/twice-quiz']]);
  });

  it('a quiz of another site is expired like the others, and IndexNow does not hear of its addresses', async () => {
    onQuizzesChanged('removed', [{ slug: 'quiz-a', groupSlug: 'bts', announce: true }, { slug: 'quiz-z', groupSlug: 'naruto', announce: false }]);
    expect(tagNames()).toEqual(['quizzes', 'quiz:quiz-a', 'quiz:quiz-z', 'groups', 'group-quizzes:bts', 'group-quizzes:naruto']);
    expect(calls.paths).toEqual(['/q/quiz-a', '/bts-quiz', '/new', '/q/quiz-z', '/naruto-quiz', '/', '/sitemap.xml']);
    expect(calls.after).toHaveLength(1);
    await calls.after[0]!();
    expect(calls.pinged).toEqual([['/q/quiz-a', '/bts-quiz', '/new']]);
  });

  it('a batch with nothing to announce expires its quizzes and schedules no IndexNow request', () => {
    onQuizzesChanged('removed', [{ slug: 'quiz-z', groupSlug: 'naruto', announce: false }]);
    expect(tagNames()).toEqual(['quizzes', 'quiz:quiz-z', 'groups', 'group-quizzes:naruto']);
    expect(calls.after).toEqual([]);
  });

  it('a quiz named twice is expired once', () => {
    onQuizzesChanged('removed', [{ slug: 'quiz-a', groupSlug: 'bts' }, { slug: 'quiz-a', groupSlug: 'bts' }]);
    expect(tagNames()).toEqual(['quizzes', 'quiz:quiz-a', 'groups', 'group-quizzes:bts']);
  });

  it('an edit of a batch leaves the group counts alone', () => {
    onQuizzesChanged('edited', [{ slug: 'quiz-a', groupSlug: 'bts' }]);
    expect(tagNames()).toEqual(['quizzes', 'quiz:quiz-a']);
  });

  it('an empty batch does nothing: no tag, no page, no request', () => {
    onQuizzesChanged('removed', []);
    expect(calls.tags).toEqual([]);
    expect(calls.paths).toEqual([]);
    expect(calls.after).toEqual([]);
  });

  it('a batch of one does what onQuizChanged does for that quiz', async () => {
    onQuizzesChanged('removed', [{ slug: 'quiz-a', groupSlug: 'bts' }]);
    const batch = { tags: calls.tags, paths: calls.paths };
    await calls.after[0]!();
    const batchPing = calls.pinged;
    calls.tags = []; calls.paths = []; calls.after = []; calls.pinged = [];
    onQuizChanged('removed', 'quiz-a', ['bts']);
    await calls.after[0]!();
    expect(batch).toEqual({ tags: calls.tags, paths: calls.paths });
    expect(batchPing).toEqual(calls.pinged);
  });

  it('never throws, even outside a request', async () => {
    const cache = await import('next/cache');
    const spy = vi.spyOn(cache, 'revalidateTag').mockImplementation(() => { throw new Error('outside a request'); });
    expect(() => onQuizzesChanged('removed', [{ slug: 'x', groupSlug: 'bts' }])).not.toThrow();
    spy.mockRestore();
  });
});

describe('a row read as slug, groups(slug)', () => {
  it('reads the group as an object or as a one-item list', () => {
    expect(changedQuizOf({ slug: 'quiz-a', groups: { slug: 'bts' } })).toEqual({ slug: 'quiz-a', groupSlug: 'bts' });
    expect(changedQuizOf({ slug: 'quiz-a', groups: [{ slug: 'bts' }] })).toEqual({ slug: 'quiz-a', groupSlug: 'bts' });
  });

  it('keeps a quiz with no group: its own page is still expired', () => {
    expect(changedQuizOf({ slug: 'quiz-a', groups: null })).toEqual({ slug: 'quiz-a', groupSlug: null });
    expect(changedQuizOf({ slug: 'quiz-a' })).toEqual({ slug: 'quiz-a', groupSlug: null });
    expect(changedQuizOf({ slug: 'quiz-a', groups: [] })).toEqual({ slug: 'quiz-a', groupSlug: null });
    expect(changedQuizOf({ slug: 'quiz-a', groups: { slug: '' } })).toEqual({ slug: 'quiz-a', groupSlug: null });
  });

  it('is null for no row and for a row without a slug', () => {
    for (const row of [null, undefined, 'quiz-a', {}, { slug: '' }, { slug: 7 }, { groups: { slug: 'bts' } }]) expect(changedQuizOf(row)).toBeNull();
  });
});
