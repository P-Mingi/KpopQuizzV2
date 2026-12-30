// ADSENSE-2: /quizzes/popular-this-week of OtakuQuiz is noindex, follow until 10 quizzes have 10 plays of the last 7 days.
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ rows: [] as Array<{ windowPlays: number }>, down: false }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/lib/db/queries/popular', () => ({
  POPULAR_MIN_PLAYS: 3, POPULAR_MIN_QUIZZES: 3,
  getPopularQuizzes: async () => { if (state.down) throw new Error('down'); return { rows: state.rows }; },
}));

async function metadata(): Promise<{ robots?: unknown }> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  vi.stubEnv('NET_INDEXING', '1');
  const page = await import('@/app/sites/[site]/(anime)/quizzes/popular-this-week/page');
  return page.generateMetadata();
}

const rows = (n: number, plays = 10): Array<{ windowPlays: number }> => Array.from({ length: n }, () => ({ windowPlays: plays }));

afterEach(() => { vi.unstubAllEnvs(); state.down = false; });

describe('the robots line of the weekly list', () => {
  it('9 quizzes at 10 plays: noindex, follow', async () => {
    state.rows = [...rows(9), ...rows(5, 9)];
    expect((await metadata()).robots).toEqual({ index: false, follow: true });
  });

  it('10 quizzes at 10 plays: nothing closes the page', async () => {
    state.rows = rows(10);
    expect((await metadata()).robots).toBeUndefined();
  });

  it('a failed read: noindex, follow', async () => {
    state.down = true;
    expect((await metadata()).robots).toEqual({ index: false, follow: true });
  });

  it('the page says how the list is made, with the floors of the code', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    const { AnimePopularMore } = await import('@/components/anime/popular-more');
    const out = renderToString(h(AnimePopularMore));
    expect(out).toContain('A quiz needs 3 plays in the week to be ranked.');
    expect(out).toContain('With fewer than 3 ranked quizzes');
  });
});
