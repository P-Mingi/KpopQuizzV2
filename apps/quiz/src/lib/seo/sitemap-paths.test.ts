// METADUPES-HUB-1 (owner, 2026-12-09): the duplicate-metadata gate reads a sitemap index as an index (its children are sitemaps, not
// pages) and a urlset exactly as before.
import { describe, expect, it } from 'vitest';

import { REGISTRY } from '@/lib/site/registry';

import { CHECK_SITES, checkSiteOf, isSitemapIndex, locsOf, onOrigin, sitemapLocs, type FetchSitemap } from './sitemap-paths';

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

// SEO-3 2.4 (owner, RELEASE-1): one host per site.
describe('the site of the gate: its origin and its sitemap path', () => {
  it('each origin (with the anime basePath) is the url of the site registry', () => {
    for (const site of ['kpop', 'anime', 'hub'] as const) {
      const { origin, sitemap } = CHECK_SITES[site];
      expect(origin + sitemap.replace(/\/sitemap\.xml$/, ''), site).toBe(REGISTRY[site].url);
    }
  });

  it('METADUPE_SITE, else NEXT_PUBLIC_SITE_ID, else kpop; any other value is refused', () => {
    expect(checkSiteOf({})).toBe('kpop');
    expect(checkSiteOf({ NEXT_PUBLIC_SITE_ID: 'hub' })).toBe('hub');
    expect(checkSiteOf({ NEXT_PUBLIC_SITE_ID: 'hub', METADUPE_SITE: 'anime' })).toBe('anime');
    expect(checkSiteOf({ METADUPE_SITE: 'games' })).toBeNull();
  });

  it('a loc is on the origin only with a path, a query or nothing after it', () => {
    expect(onOrigin('https://bunnyverse.org', 'https://bunnyverse.org')).toBe(true);
    expect(onOrigin('https://bunnyverse.org/anime/q/x', 'https://bunnyverse.org')).toBe(true);
    expect(onOrigin('https://bunnyverse.org.evil.example/x', 'https://bunnyverse.org')).toBe(false);
    expect(onOrigin('https://kpopquiz.org/bts-quiz', 'https://bunnyverse.org')).toBe(false);
    expect(onOrigin('https://www.kpopquiz.org/bts-quiz', 'https://kpopquiz.org')).toBe(false);
  });

  it('a child sitemap on another host is listed, never fetched from this server', async () => {
    const asked: string[] = [];
    const fetchSitemap: FetchSitemap = async (p) => { asked.push(p); return { status: 200, body: urlset(['https://bunnyverse.org/about']) }; };
    const toHost = (loc: string): string | null => (onOrigin(loc, 'https://bunnyverse.org') ? toPath(loc.replace('https://bunnyverse.org', 'https://kpopquiz.org')) : null);
    const read = await sitemapLocs(index(['https://bunnyverse.org/sitemap-hub.xml', 'https://example.com/sitemap.xml']), fetchSitemap, toHost);
    expect(asked).toEqual(['/sitemap-hub.xml']);
    expect(read.children).toEqual([
      { path: '/sitemap-hub.xml', status: 200, locs: 1 },
      { path: 'https://example.com/sitemap.xml', status: 0, locs: 0, skipped: 'on another host (not followed)' },
    ]);
  });
});
