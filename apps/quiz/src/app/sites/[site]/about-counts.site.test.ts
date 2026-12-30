// ADSENSE: the answer block of the anime /about: 40 to 60 words with and without numbers, and the quiz count without the
// Team quizzes still waiting for their release.
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ stats: null as null | Record<string, unknown>, pending: [] as { quiz_id: string; slug: string; group_id: number }[] }));
vi.mock('@/lib/stats/site-stats', async (orig) => ({ ...(await orig<object>()), getPublicStatsOrNull: async () => state.stats }));
vi.mock('@/lib/anime/release/source', () => ({ pendingRows: async () => state.pending }));

const STATS = { quizzes: 627, groupsWithQuizzes: 66, groupsListed: 101, songs: 0, songGroups: 0, plays: 900, asOf: '2026-12-27T10:00:00Z' };

async function render(): Promise<{ html: string; block: string }> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  const mod = await import('./about/page');
  const html = renderToString((await mod.default()) as React.ReactElement);
  const block = /<p[^>]*>(OtakuQuiz is a free site[^<]*)<\/p>/.exec(html)?.[1] ?? '';
  return { html, block };
}
const words = (s: string): number => s.trim().split(/\s+/).length;

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); state.stats = null; state.pending = []; });

describe('anime /about', () => {
  it('without numbers: 40 words or more', async () => {
    const { block } = await render();
    expect(words(block)).toBeGreaterThanOrEqual(40);
    expect(words(block)).toBeLessThanOrEqual(60);
  });

  it('with numbers: 40 to 60 words', async () => {
    state.stats = STATS;
    const { block } = await render();
    expect(block).toContain('As of 27 December 2026');
    expect(words(block)).toBeGreaterThanOrEqual(40);
    expect(words(block)).toBeLessThanOrEqual(60);
  });

  it('does not count the pending Team quizzes', async () => {
    state.stats = STATS;
    state.pending = Array.from({ length: 500 }, (_, i) => ({ quiz_id: `id-${i}`, slug: `held-${i}`, group_id: 1 }));
    const { html, block } = await render();
    expect(block).toContain('it has 120+ published quizzes');
    expect(html).not.toContain('620+');
  });
});
