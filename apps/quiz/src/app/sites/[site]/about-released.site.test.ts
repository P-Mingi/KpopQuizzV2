// ADSENSE-2: /anime/about counts released quizzes and series only, shows no "Quizzes played" tile, and /anime/about, /anime/faq and
// the trust pages it keeps out of the index say so.
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/anime/release/source', () => ({ pendingRows: async () => [{ quiz_id: 'a', slug: 'a', group_id: 1 }, { quiz_id: 'b', slug: 'b', group_id: 2 }] }));
vi.mock('@/lib/anime/directory', () => ({ getSeriesDirectory: async () => [{ quizzes: 3 }, { quizzes: 0 }, { quizzes: 1 }] }));
vi.mock('@/lib/stats/site-stats', async (orig) => ({
  ...(await orig<object>()),
  getPublicStatsOrNull: async () => ({ quizzes: 45, groupsWithQuizzes: 3, groupsListed: 3, songs: 0, songGroups: 0, plays: 900, asOf: '2026-12-30' }),
}));

async function onAnime<T>(load: () => Promise<T>): Promise<T> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  vi.stubEnv('NET_INDEXING', '1');
  return load();
}

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('the numbers of /anime/about', () => {
  it('counts the released ones only, with no plays tile and four quiz types', async () => {
    const mod = await onAnime(() => import('./about/page'));
    const out = renderToString(await mod.default());
    const text = out.replace(/<!--.*?-->/g, '');
    expect(text).toContain('<b>43</b><span>');
    expect(text).toContain('<b>2</b><span>Series with quizzes</span>');
    expect(text).toContain('Written series guides');
    expect(text).not.toContain('Quizzes played');
    expect(text).toContain('Four quiz types');
    expect(text).not.toMatch(/five quiz types/i);
  });
});

describe('the pages kept out of the index, links still followed', () => {
  for (const [name, load] of [
    ['contact', () => import('./contact/page')],
    ['dmca', () => import('./dmca/page')],
    ['legal', () => import('./legal/page')],
  ] as const) {
    it(`/anime/${name}: noindex, follow`, async () => {
      const mod = await onAnime(load as () => Promise<{ generateMetadata: () => { robots?: unknown } }>);
      expect(mod.generateMetadata().robots).toEqual({ index: false, follow: true });
    });
  }
});
