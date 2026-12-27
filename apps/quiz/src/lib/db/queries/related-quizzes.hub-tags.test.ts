// COUTS-1 (M1 of the 2026-12-27 security review): the "Fans also play" rail of a kpop hub carries the tag of each related group, so a quiz of
// one of them removed (onQuizChanged, groupQuizzesTag) expires the cached rail itself, not only the page that shows it.
import { describe, expect, it, vi } from 'vitest';

const entries = vi.hoisted(() => [] as { key: string[]; tags: string[]; revalidate: number | false }[]);
vi.mock('next/cache', () => ({
  unstable_cache: (fn: (...a: unknown[]) => unknown, key: string[], o: { tags: string[]; revalidate: number | false }) => {
    entries.push({ key, tags: o.tags, revalidate: o.revalidate });
    return fn;
  },
}));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'kpop' }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => ({}) }));

import { groupQuizzesTag } from '@/lib/db/cache-policy';
import { getRelatedQuizzes } from './related-quizzes';

describe('the hub rail tags', () => {
  it('carries own-page and the tag of each related group, once each', async () => {
    await getRelatedQuizzes(['twice', 'itzy', 'twice'], 'hub').catch(() => undefined);
    const last = entries.filter((e) => e.key[0] === 'db:related-quizzes:getRelatedQuizzes:hub:v2').at(-1)!;
    expect(last.tags).toEqual(['own-page', 'group-quizzes:twice', 'group-quizzes:itzy']);
    expect(last.revalidate).toBe(10800);
  });

  it('the group tag is safe in a header and distinct from a quiz tag', () => {
    expect(groupQuizzesTag('bts')).toBe('group-quizzes:bts');
    expect(groupQuizzesTag('é\n')).toBe('group-quizzes:%C3%A9%0A');
  });
});
