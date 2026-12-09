// METADUPES-HUB-1 (owner, 2026-12-09): the duplicate-metadata gate reads a sitemap index as an index (its children are sitemaps, not
// pages) and a urlset exactly as before.
import { describe, expect, it } from 'vitest';

import { isSitemapIndex, locsOf, sitemapLocs, type FetchSitemap } from './sitemap-paths';

const urlset = (locs: string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map((l) => `<url><loc>${l}</loc><lastmod>2026-12-09</lastmod></url>`).join('\n')}\n</urlset>`;
const index = (locs: string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map((l) => `<sitemap><loc>${l}</loc></sitemap>`).join('\n')}\n</sitemapindex>`;

// The gate's own loc-to-path rule (check-metadata-dupes.mts), so the test reads what the gate reads.
const SITE_URL = 'https://kpopquiz.org';
const pathOf = (loc: string): string => {
  try { return new URL(loc).pathname.replace(/\/$/, '') || '/'; } catch { return loc; }
};
const toPath = (loc: string): string => pathOf(loc.replace(SITE_URL, ''));

/** A fake server: path to body (200), or to a status. Records what was fetched. */
function server(routes: Record<string, string | number>): { fetch: FetchSitemap; asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    fetch: async (p) => {
      asked.push(p);
      const r = routes[p];
      if (r === undefined) return { status: 404, body: 'Not found' };
      return typeof r === 'number' ? { status: r, body: '' } : { status: 200, body: r };
    },
  };
}

const neverCalled: FetchSitemap = async (p) => { throw new Error(`a urlset fetched ${p}`); };

describe('sitemapLocs: a urlset (kpopquiz.org) is read as before', () => {
  const kpop = urlset(['https://kpopquiz.org', 'https://kpopquiz.org/quizzes', 'https://kpopquiz.org/groups', 'https://kpopquiz.org/bts-quiz']);

  it('gives the same paths as the gate expression it replaces, and fetches nothing', async () => {
    const before = [...new Set([...kpop.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => pathOf(m[1]!.replace(SITE_URL, ''))))];
    const read = await sitemapLocs(kpop, neverCalled, toPath);
    expect(read.children).toEqual([]);
    expect([...new Set(read.locs.map(toPath))]).toEqual(before);
    expect(read.locs).toEqual(locsOf(kpop));
  });

  it('tells a urlset from an index', () => {
    expect(isSitemapIndex(kpop)).toBe(false);
    expect(isSitemapIndex(index(['https://bunnyverse.org/sitemap-hub.xml']))).toBe(true);
    expect(isSitemapIndex('<sitemapindex>')).toBe(true);
    // a page that only mentions the word is not an index
    expect(isSitemapIndex('<p>sitemapindex</p>')).toBe(false);
  });
});

describe('sitemapLocs: a sitemap index (bunnyverse.org) is read through its children', () => {
  const hubIndex = index(['https://bunnyverse.org/sitemap-hub.xml', 'https://bunnyverse.org/anime/sitemap.xml']);
  const hub = urlset(['https://bunnyverse.org/', 'https://bunnyverse.org/daily', 'https://bunnyverse.org/kpopdle']);
  const anime = urlset(['https://bunnyverse.org/anime', 'https://bunnyverse.org/anime/series']);

  it('fetches each child by its path and gives their pages, never the child sitemaps themselves', async () => {
    const s = server({ '/sitemap-hub.xml': hub, '/anime/sitemap.xml': anime });
    const read = await sitemapLocs(hubIndex, s.fetch, toPath);
    expect(s.asked).toEqual(['/sitemap-hub.xml', '/anime/sitemap.xml']);
    expect(read.locs.map(toPath)).toEqual(['/', '/daily', '/kpopdle', '/anime', '/anime/series']);
    expect(read.locs.map(toPath)).not.toContain('/sitemap-hub.xml');
    expect(read.children).toEqual([
      { path: '/sitemap-hub.xml', status: 200, locs: 3 },
      { path: '/anime/sitemap.xml', status: 200, locs: 2 },
    ]);
  });

  it('lists a child that does not answer 200 with its reason, and still reads the others', async () => {
    const s = server({ '/sitemap-hub.xml': hub, '/anime/sitemap.xml': 503 });
    const read = await sitemapLocs(hubIndex, s.fetch, toPath);
    expect(read.locs.map(toPath)).toEqual(['/', '/daily', '/kpopdle']);
    expect(read.children[1]).toEqual({ path: '/anime/sitemap.xml', status: 503, locs: 0, skipped: 'HTTP 503' });
    const none = await sitemapLocs(hubIndex, async () => ({ status: 0, body: '' }), toPath);
    expect(none.locs).toEqual([]);
    expect(none.children.map((c) => c.skipped)).toEqual(['no response/timeout', 'no response/timeout']);
  });

  it('does not follow an index inside an index, and reads a child listed twice once', async () => {
    const nested = index(['https://bunnyverse.org/sitemap-hub.xml', 'https://bunnyverse.org/more.xml', 'https://bunnyverse.org/sitemap-hub.xml']);
    const s = server({ '/sitemap-hub.xml': hub, '/more.xml': index(['https://bunnyverse.org/deep.xml']) });
    const read = await sitemapLocs(nested, s.fetch, toPath);
    expect(s.asked).toEqual(['/sitemap-hub.xml', '/more.xml']);
    expect(read.locs.map(toPath)).toEqual(['/', '/daily', '/kpopdle']);
    expect(read.children[1]).toEqual({ path: '/more.xml', status: 200, locs: 0, skipped: 'a sitemap index inside a sitemap index (not followed)' });
  });
});
