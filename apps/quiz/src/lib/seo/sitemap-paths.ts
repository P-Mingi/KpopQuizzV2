// METADUPES-HUB-1 (owner, 2026-12-09): the pages a sitemap advertises, for the gate that fetches them (scripts/check-metadata-dupes.mts).
// A urlset gives its <loc> entries, as the gate always read them. A sitemap index gives the <loc> entries of each child sitemap, fetched
// from the same server by path: the hub's /sitemap.xml lists /sitemap-hub.xml and /anime/sitemap.xml, which are sitemaps, never pages.
// kpopquiz.org serves a urlset, so nothing changes there. A child that does not answer 200 with a urlset is listed with its reason,
// never dropped in silence: the gate prints it, the way it prints the pages that do not answer 200.

/** The <loc> entries of a sitemap or of a sitemap index, in order (the expression the gate used before this lot). */
export const locsOf = (xml: string): string[] => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);

/** A sitemap index (<sitemapindex>), as opposed to a urlset. */
export const isSitemapIndex = (xml: string): boolean => /<sitemapindex[\s>]/.test(xml);

/** How one child sitemap of an index was read. */
export type SitemapChild = { path: string; status: number; locs: number; skipped?: string };

export type SitemapRead = { locs: string[]; children: SitemapChild[] };

/** Fetches a path from the server under test; status 0 when nothing answered. */
export type FetchSitemap = (path: string) => Promise<{ status: number; body: string }>;

/**
 * The page <loc> entries of a sitemap. A urlset: its own entries, nothing fetched. An index: the entries of each child, fetched by its path
 * (toPath, the gate's own loc-to-path rule). One level only: a child that is itself an index is not followed (the sitemap protocol does not
 * allow nesting), and a child listed twice is read once.
 */
export async function sitemapLocs(xml: string, fetchSitemap: FetchSitemap, toPath: (loc: string) => string | null): Promise<SitemapRead> {
  if (!isSitemapIndex(xml)) return { locs: locsOf(xml), children: [] };
  const locs: string[] = [];
  const children: SitemapChild[] = [];
  const seen = new Set<string>();
  for (const loc of locsOf(xml)) {
    const path = toPath(loc);
    if (path === null) { children.push({ path: loc, status: 0, locs: 0, skipped: 'on another host (not followed)' }); continue; }
    if (seen.has(path)) continue;
    seen.add(path);
    const r = await fetchSitemap(path);
    if (r.status !== 200) {
      children.push({ path, status: r.status, locs: 0, skipped: r.status === 0 ? 'no response/timeout' : `HTTP ${r.status}` });
      continue;
    }
    if (isSitemapIndex(r.body)) {
      children.push({ path, status: r.status, locs: 0, skipped: 'a sitemap index inside a sitemap index (not followed)' });
      continue;
    }
    const got = locsOf(r.body);
    children.push({ path, status: r.status, locs: got.length });
    locs.push(...got);
  }
  return { locs, children };
}

// SEO-3 2.4 (owner, RELEASE-1 2.4): one host per site. The gate used to strip https://kpopquiz.org only, so on the hub and on OtakuQuiz a loc
// kept its own host and a child sitemap was read as a page. Each site now names the origin of its URLs and the path of its sitemap on the
// server the gate reads (the anime build serves under its basePath /anime). The origins are the registry's (sitemap-paths.test.ts checks it).
export type CheckSite = 'kpop' | 'anime' | 'hub';
export const CHECK_SITES: Readonly<Record<CheckSite, { origin: string; sitemap: string }>> = {
  kpop: { origin: 'https://kpopquiz.org', sitemap: '/sitemap.xml' },
  anime: { origin: 'https://bunnyverse.org', sitemap: '/anime/sitemap.xml' },
  hub: { origin: 'https://bunnyverse.org', sitemap: '/sitemap.xml' },
};

/** The site the gate reads: METADUPE_SITE, else NEXT_PUBLIC_SITE_ID, else kpop (the gate's behaviour before SEO-3). Null for any other value. */
export function checkSiteOf(env: Readonly<Record<string, string | undefined>>): CheckSite | null {
  const v = env['METADUPE_SITE'] || env['NEXT_PUBLIC_SITE_ID'] || 'kpop';
  return v === 'kpop' || v === 'anime' || v === 'hub' ? v : null;
}

/** True when a loc is on the site's origin (the origin itself, or a path, query or fragment after it): only those are fetched. */
export const onOrigin = (loc: string, origin: string): boolean => loc === origin || (loc.startsWith(origin) && /^[/?#]/.test(loc.slice(origin.length)));
