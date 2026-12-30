import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The article page with the course switch on, as the server renders it.
beforeEach(() => {
  vi.resetModules();
  for (const [k, v] of [['NEXT_PUBLIC_KOREAN_COURSE', '1'], ['NEXT_PUBLIC_UX_V1', '1'], ['NEXT_PUBLIC_SITE_ID', ''], ['SITE_ID', '']] as const) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); });

const open = async (slug: string): Promise<string> => {
  const { default: Page } = await import('./page');
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ slug }) }));
};

describe('/learn-hangul/[slug], switch on', () => {
  it('prints two JSON-LD blocks that parse: the article and the breadcrumb', async () => {
    const html = await open('count-to-ten-in-korean');
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!) as Record<string, unknown>);
    expect(blocks.map((b) => b['@type'])).toEqual(['Article', 'BreadcrumbList']);
    expect(blocks[0]!.datePublished).toBe(blocks[0]!.dateModified);
    expect(html).not.toContain('[object Object]');
    expect(html).not.toContain('Updated ');
  });

  it('separates the source links with a comma and links the group quizzes', async () => {
    const html = await open('kpop-group-names-in-hangul');
    expect(html).toContain('</a>, <a href=');
    expect(html).toContain('href="/bts-quiz">BTS quiz</a>');
    expect(html).toContain('href="/le-sserafim-quiz">LE SSERAFIM quiz</a>');
  });

  it('answers not-found for an article under the bar and for an unknown address', async () => {
    for (const slug of ['learn-hangul-in-7-days', 'no-such-article']) {
      await expect(open(slug), slug).rejects.toThrow(/404|NOT_FOUND/);
    }
  });

  it('lists the articles in the server HTML of the course page', async () => {
    const { default: CoursePage } = await import('../page');
    const html = renderToStaticMarkup(CoursePage());
    expect(html).toContain('Read about Korean');
    expect(html).toContain('href="/learn-hangul/why-jisoo-is-written-jisu"');
  });
});
