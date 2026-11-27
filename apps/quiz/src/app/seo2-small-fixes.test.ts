import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

// SEO-2 A4-16 and A4-18: head values of the article page and of /leaderboard.
describe('SEO-2 A4-18: /leaderboard og:title equals the page title', () => {
  it('shares the page title', async () => {
    const { metadata } = await import('./(site)/leaderboard/page');
    expect(typeof metadata.title).toBe('string');
    expect(metadata.openGraph?.title).toBe(`${metadata.title} | KpopQuiz`);
    expect(metadata.openGraph?.title).not.toContain('Community');
  }, 60000);
});

describe('SEO-2 A4-16: article metadata authors are the founder', () => {
  it('names the founder, not the Team', async () => {
    vi.doMock('@/lib/stats/site-stats', async (orig) => ({ ...(await orig<object>()), getPublicStatsOrNull: async () => null }));
    const { generateMetadata } = await import('./(site)/articles/[slug]/page');
    const { getAllArticleSlugs } = await import('@/lib/articles/registry');
    const { FOUNDER } = await import('@/lib/seo/org');
    const slug = getAllArticleSlugs()[0]!;
    const md = await generateMetadata({ params: Promise.resolve({ slug }) });
    expect(md.authors).toEqual([{ name: FOUNDER.name, url: FOUNDER.url }]);
    const og = md.openGraph as { authors?: string[] };
    expect(og.authors).toEqual([FOUNDER.url]);
    expect(JSON.stringify(md)).not.toContain('KpopQuiz Team');
  }, 60000);
});
