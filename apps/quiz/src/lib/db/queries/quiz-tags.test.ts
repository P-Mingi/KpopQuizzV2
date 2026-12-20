// P1 (outage of 2026-12-20): the cached row and explanations of a quiz carry the tag of that quiz, not 'quizzes'. A publish, edit or
// removal of quiz A re-reads A at once and leaves the cached row of every other quiz alone.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  entries: new Map<string, { value: unknown; tags: string[] }>(),
  reads: [] as string[],
}));

// A small tag cache with the contract of next/cache: one entry per key, dropped when one of its tags is expired.
vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...a: unknown[]) => Promise<unknown>, keyParts: string[], opts: { tags?: string[] }) => async (...args: unknown[]) => {
    const key = JSON.stringify([keyParts, args]);
    const hit = state.entries.get(key);
    if (hit) return hit.value;
    const value = await fn(...args);
    state.entries.set(key, { value, tags: opts.tags ?? [] });
    return value;
  },
  revalidateTag: (tag: string) => { for (const [k, e] of state.entries) if (e.tags.includes(tag)) state.entries.delete(k); },
  revalidatePath: () => {},
}));
vi.mock('next/server', () => ({ after: () => {} }));
vi.mock('@/lib/indexnow', () => ({ pingIndexNow: async () => ({ submitted: 0, batches: 0 }) }));
vi.mock('@/lib/seo/unverified-covers', () => ({ recordedPhotoOrNull: (u: string | null) => u }));
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => ({
    from(table: string) {
      const f: Record<string, string> = {};
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'order', 'limit']) q[m] = () => q;
      q.eq = (c: string, v: string) => { f[c] = v; return q; };
      q.single = async () => {
        state.reads.push(`${table}:${f.slug}`);
        return { data: { id: `id-${f.slug}`, slug: f.slug, cover_image_url: null, groups: { name: 'G', slug: 'g' }, profiles: { username: 'u' } }, error: null };
      };
      q.then = (ok: (v: unknown) => unknown) => {
        state.reads.push(`${table}:${f.quiz_id}`);
        // One row that names its quiz, so a value served to the wrong quiz is seen.
        return ok({ data: [{ q_index: 0, question: `q of ${f.quiz_id}`, answer: 'a', explanation: 'e', source_url: null, created_at: f.quiz_id === 'id-quiz-a' ? '2026-10-01T00:00:00Z' : '2026-11-01T00:00:00Z' }], error: null });
      };
      return q;
    },
  }),
}));

import { getQuizExplainedAt, getQuizExplanations } from './quiz-explanations';
import { getQuizBySlug } from './quizzes';
import { quizTag } from '@/lib/db/cache-policy';
import { onQuizChanged } from '@/lib/seo/quiz-freshness';

beforeEach(() => { state.entries.clear(); state.reads = []; });

const tagsOf = () => [...state.entries.values()].map((e) => e.tags);

describe('the cache tag of one quiz', () => {
  it('the row and the explanations of a quiz carry its own tag, and none carries the tag of the lists', async () => {
    const quiz = await getQuizBySlug('quiz-a');
    await getQuizExplanations(quiz!.id, quiz!.slug);
    await getQuizExplainedAt(quiz!.id, quiz!.slug);
    expect(tagsOf()).toEqual([['quiz:quiz-a'], ['quiz-explanations', 'quiz:quiz-a'], ['quiz-explanations', 'quiz:quiz-a']]);
    expect(tagsOf().flat()).not.toContain('quizzes');
  });

  it('a second read of the same quiz is served from the cache, per slug', async () => {
    await getQuizBySlug('quiz-a'); await getQuizBySlug('quiz-a'); await getQuizBySlug('quiz-b');
    expect(state.reads).toEqual(['quizzes:quiz-a', 'quizzes:quiz-b']);
  });

  it('the explanations and their date are kept per quiz: B never gets what was read for A', async () => {
    const a = await getQuizExplanations('id-quiz-a', 'quiz-a');
    const b = await getQuizExplanations('id-quiz-b', 'quiz-b');
    const atA = await getQuizExplainedAt('id-quiz-a', 'quiz-a');
    const atB = await getQuizExplainedAt('id-quiz-b', 'quiz-b');
    expect(state.reads).toEqual(['quiz_explanations:id-quiz-a', 'quiz_explanations:id-quiz-b', 'quiz_explanations:id-quiz-a', 'quiz_explanations:id-quiz-b']);
    expect([a[0]!.question, b[0]!.question]).toEqual(['q of id-quiz-a', 'q of id-quiz-b']);
    expect([atA, atB]).toEqual([Date.parse('2026-10-01T00:00:00Z'), Date.parse('2026-11-01T00:00:00Z')]);
    // And each is served from its own entry the second time.
    await getQuizExplanations('id-quiz-b', 'quiz-b'); await getQuizExplainedAt('id-quiz-a', 'quiz-a');
    expect(state.reads).toHaveLength(4);
  });

  it.each(['published', 'edited', 'removed'] as const)('quiz A %s: A is read again at once, B stays cached', async (change) => {
    for (const slug of ['quiz-a', 'quiz-b']) { const q = await getQuizBySlug(slug); await getQuizExplanations(q!.id, slug); await getQuizExplainedAt(q!.id, slug); }
    state.reads = [];
    onQuizChanged(change, 'quiz-a', ['g']);
    for (const slug of ['quiz-a', 'quiz-b']) { const q = await getQuizBySlug(slug); await getQuizExplanations(q!.id, slug); await getQuizExplainedAt(q!.id, slug); }
    expect(state.reads).toEqual(['quizzes:quiz-a', 'quiz_explanations:id-quiz-a', 'quiz_explanations:id-quiz-a']);
  });
});

describe('quizTag: safe in a response header whatever the URL says', () => {
  // Next joins a page's tags in the x-next-cache-tags header: Node refuses a header value with a character outside
  // latin-1 or a control character (ERR_INVALID_CHAR), and the page would be a 500 instead of a 404.
  const headerSafe = (tag: string): boolean => /^[\x21-\x7e]+$/.test(tag);

  it('a real slug gives the tag it always gave', () => {
    expect(quizTag('bts-era-quiz')).toBe('quiz:bts-era-quiz');
    expect(quizTag('a-quiz-2026')).toBe('quiz:a-quiz-2026');
  });

  it.each(['\uD55C\uAD6D', 'caf\u00e9', '\u2713', 'a\nb', 'a\r\nSet-Cookie: x=1', 'a b', 'a,b', '\u0000'])('the URL slug %j gives a header-safe tag', (slug) => {
    expect(headerSafe(quizTag(slug))).toBe(true);
    expect(() => new Headers({ 'x-next-cache-tags': quizTag(slug) })).not.toThrow();
  });

  it('two different slugs keep two different tags (the comma of a slug cannot split a tag in two)', () => {
    expect(quizTag('a,b')).not.toBe(quizTag('a'));
    expect(quizTag('a,b')).not.toContain(',');
    expect(quizTag('caf\u00e9')).not.toBe(quizTag('cafe'));
  });

  it('half a character (a lone surrogate) never throws: still a header-safe tag', () => {
    expect(() => quizTag('a\uD800b')).not.toThrow();
    expect(headerSafe(quizTag('a\uD800b'))).toBe(true);
    expect(quizTag('a\uD800b')).not.toBe(quizTag('ab'));
  });

  it('a very long slug stays under the limit of a tag (256 characters)', () => {
    expect(quizTag('x'.repeat(5000)).length).toBeLessThanOrEqual(256);
    expect(quizTag('\uD55C'.repeat(500)).length).toBeLessThanOrEqual(256);
  });

  it('onQuizChanged expires exactly the tag the readers carry, for an odd slug too', async () => {
    const odd = 'caf\u00e9 quiz';
    await getQuizBySlug(odd);
    expect(tagsOf()).toEqual([[quizTag(odd)]]);
    onQuizChanged('edited', odd, []);
    expect(state.entries.size).toBe(0);
  });
});
