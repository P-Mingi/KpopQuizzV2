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
  it('R1-G7: the sitemap reads the count the page reads (the questions), not the question_count column the creator edit route leaves stale', async () => {
    const q = (n: number): unknown[] => Array.from({ length: n }, (_, i) => ({ question: `Question ${i + 1}` }));
    const rows = [
      // Edited from 3 to 8 questions: the column still says 3, the page is indexable, so it is listed.
      { slug: 'edited-up', created_at: '2026-10-05T00:00:00Z', questions: q(8), question_count: 3 },
      // Edited from 9 to 4 questions: the column still says 9, the page is noindex, so it leaves the sitemap.
      { slug: 'edited-down', created_at: '2026-10-04T00:00:00Z', questions: q(4), question_count: 9 },
      // No questions in the row: the column decides, as before.
      { slug: 'column-only', created_at: '2026-10-03T00:00:00Z', question_count: 6 },
    ];
    const { REGISTRY } = await import('@/lib/site/registry');
    const { sitemapEntriesFor } = await import('@/lib/site/root-files');
    const selects: string[] = [];
    const chain = (table: string, data: unknown[]): unknown => {
      const c: Record<string, unknown> = {};
      for (const m of ['eq', 'order', 'range', 'limit', 'in', 'is', 'not', 'neq']) c[m] = () => c;
      c['select'] = (cols: string) => { if (table === 'quizzes') selects.push(cols); return c; };
      c['then'] = (ok: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok);
      return c;
    };
    const db = { from: (t: string) => chain(t, t === 'quizzes' ? rows : []) } as never;
    const paths = (await sitemapEntriesFor(REGISTRY.anime, db)).map((e) => e.path).filter((p) => p.startsWith('/q/'));
    expect(paths).toEqual(['/q/edited-up', '/q/column-only']);
    expect(selects.some((s) => s.split(',').map((x) => x.trim()).includes('questions'))).toBe(true);
    // The page reads the same helper's rule: the length of the questions it renders.
    const { floorQuestionCount } = await import('./quiz-floor');
    expect(floorQuestionCount(q(4), 9)).toBe(4);
    expect(floorQuestionCount(undefined, 6)).toBe(6);
  });
  it('the anime quiz page puts noindex,follow on a thin quiz and the kpop page does not read the floor', () => {
    const anime = readFileSync(new URL('../../app/sites/[site]/(anime)/q/[slug]/page.tsx', import.meta.url), 'utf8');
    // ADSENSE-2 A1: the same noindex also covers a Team quiz that is not released yet.
    expect(anime).toContain('...(belowQuizFloor(questionLen) || isPending(await getPendingQuizzes(), { slug: quiz.slug }) ? { robots: robotsFor(false, true) } : {}),');
    expect(readFileSync(new URL('../../app/(site)/q/[slug]/page.tsx', import.meta.url), 'utf8')).not.toContain('quiz-floor');
  });
});
