// SEO-2 A7-12: the quality floor of the anime quizzes: one definition for the page and the sitemap.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { belowQuizFloor, QUIZ_MIN_QUESTIONS } from './quiz-floor';

describe('quiz floor', () => {
  it('a quiz under QUIZ_MIN_QUESTIONS is thin, one at the floor is not', () => {
    expect(belowQuizFloor(QUIZ_MIN_QUESTIONS - 1)).toBe(true);
    expect(belowQuizFloor(QUIZ_MIN_QUESTIONS)).toBe(false);
  });
  it('the sitemap of the anime site leaves a thin quiz out', async () => {
    const rows = [{ slug: 'thin-1', created_at: '2026-10-04T00:00:00Z', question_count: 4 }, { slug: 'full-1', created_at: '2026-10-03T00:00:00Z', question_count: 5 }, { slug: 'unknown-1', created_at: '2026-10-02T00:00:00Z', question_count: null }];
    const { REGISTRY } = await import('@/lib/site/registry');
    const { sitemapEntriesFor } = await import('@/lib/site/root-files');
    const chain = (data: unknown[]): unknown => {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'order', 'range', 'limit', 'in', 'is', 'not', 'neq']) q[m] = () => q;
      q['then'] = (ok: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok);
      return q;
    };
    const db = { from: (t: string) => chain(t === 'quizzes' ? rows : []) } as never;
    const paths = (await sitemapEntriesFor(REGISTRY.anime, db)).map((e) => e.path).filter((p) => p.startsWith('/q/'));
    expect(paths).toEqual(['/q/full-1', '/q/unknown-1']);
  });
  it('the anime quiz page puts noindex,follow on a thin quiz and the kpop page does not read the floor', () => {
    const anime = readFileSync(new URL('../../app/sites/[site]/(anime)/q/[slug]/page.tsx', import.meta.url), 'utf8');
    expect(anime).toContain('...(belowQuizFloor(questionLen) ? { robots: robotsFor(false, true) } : {}),');
    expect(readFileSync(new URL('../../app/(site)/q/[slug]/page.tsx', import.meta.url), 'utf8')).not.toContain('quiz-floor');
  });
});
