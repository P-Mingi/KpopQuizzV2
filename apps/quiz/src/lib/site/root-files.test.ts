// Run O1, lane O1: /robots.txt and /sitemap.xml of anime and hub. The text and the XML are pure; the list of an anime site
// reads through forSite (site anime) and keeps hubs under the indexable floor out; the route handlers answer 200 with the
// origin of their own site only and 404 on a build that is not the site of the request.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordingDb } from './test-recorder';

import type { RecordedQuery } from './test-recorder';

const state = vi.hoisted(() => ({ db: null as unknown }));
// ADSENSE-2: the anime release read is not one of the reads counted here (lib/anime/release has its own tests).
vi.mock('@/lib/anime/release/source', () => ({ pendingRows: async () => [] }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => state.db,
  createServiceRoleClient: () => state.db,
}));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); state.db = null; });

const ctx = (site: string): { params: Promise<{ site: string }> } => ({ params: Promise.resolve({ site }) });

/** The rows an anime site has: two published series (3 and 1 published quizzes), 4 published quizzes. */
function animeDb(): ReturnType<typeof recordingDb> {
  const select = (rec: RecordedQuery): string => String(rec.ops.find(([m]) => m === 'select')?.[1][0] ?? '');
  return recordingDb({
    series: [{ group_id: 1 }, { group_id: 2 }],
    groups: [
      { id: 1, slug: 'death-note', name: 'Death Note' },
      { id: 2, slug: 'spy-x-family', name: 'Spy x Family' },
      { id: 3, slug: 'kpop-leftover', name: 'Not a series' },
    ],
    quizzes: (rec: RecordedQuery) => (select(rec).includes('slug')
      ? [
        { slug: 'dn-1', created_at: '2026-10-04T00:00:00Z' }, { slug: 'dn-2', created_at: '2026-10-03T00:00:00Z' },
        { slug: 'dn-3', created_at: '2026-10-02T00:00:00Z' }, { slug: 'sxf-1&x', created_at: '2026-10-01T00:00:00Z' },
      ]
      : [{ group_id: 1 }, { group_id: 1 }, { group_id: 1 }, { group_id: 2 }]),
  });
}

describe('robotsText and sitemapXml', () => {
  it('robotsText writes one block per rule, then the sitemap line', async () => {
    const { robotsText } = await import('./root-files');
    expect(robotsText({
      rules: [{ userAgent: '*', allow: ['/', '/api/og/'], disallow: ['/api/'] }, { userAgent: 'GPTBot', allow: '/' }],
      sitemap: 'https://bunnyverse.org/anime/sitemap.xml',
    })).toBe('User-Agent: *\nAllow: /\nAllow: /api/og/\nDisallow: /api/\n\nUser-Agent: GPTBot\nAllow: /\n\nSitemap: https://bunnyverse.org/anime/sitemap.xml\n');
  });

  it('sitemapXml puts the origin before every path and escapes the XML characters', async () => {
    const { sitemapXml } = await import('./root-files');
    const xml = sitemapXml('https://bunnyverse.org/anime', [
      { path: '/', priority: 1 },
      { path: '/q/a&b', lastModified: new Date('2026-10-01T00:00:00Z'), changeFrequency: 'monthly' },
    ]);
    // Bunnyverse (lane 1): the anime home is https://bunnyverse.org/anime, without a trailing slash.
    expect(xml).toContain('<loc>https://bunnyverse.org/anime</loc>');
    expect(xml).toContain('<loc>https://bunnyverse.org/anime/q/a&amp;b</loc>');
    expect(xml).toContain('<lastmod>2026-10-01T00:00:00.000Z</lastmod>');
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].every((m) => m[1] === 'https://bunnyverse.org/anime' || m[1]!.startsWith('https://bunnyverse.org/anime/'))).toBe(true);
  });
});

describe('sitemapEntriesFor', () => {
  it('hub: its home only (the privacy draft is noindex), no read', async () => {
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    const db = recordingDb();
    expect((await sitemapEntriesFor(REGISTRY.hub, db)).map((e) => e.path)).toEqual(['/']);
    expect(db.queries).toHaveLength(0);
  });

  it('anime: home, /series, the hubs at the floor, then the published quizzes, every read scoped to anime', async () => {
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    expect(REGISTRY.anime.seo.minPublishedForIndexableHub).toBe(3);
    const db = animeDb();
    const paths = (await sitemapEntriesFor(REGISTRY.anime, db)).map((e) => e.path);
    // spy-x-family has 1 published quiz: under the floor of 3, so its hub is not listed; its quiz is.
    // SEO-2 A7-13 adds /faq and /editorial-policy (and ADSENSE /about) (indexable, self canonical) before the quizzes; no series has 9 facts here, so no /trivia and no -trivia page.
    expect(paths).toEqual(['/', '/series', '/death-note-quiz', '/about', '/faq', '/editorial-policy', '/q/dn-1', '/q/dn-2', '/q/dn-3', '/q/sxf-1&x']);
    for (const table of ['groups', 'quizzes']) {
      const eqs = db.calls(table, 'eq').filter((a) => a[0] === 'site_id').map((a) => a[1]);
      expect(eqs.length, `${table} is read for site anime`).toBeGreaterThan(0);
      expect(new Set(eqs)).toEqual(new Set(['anime']));
    }
  });

  // SEO-2 A7-13: the series trivia pages that clear the floor of the page itself, dated by their newest fact; /trivia only when one exists.
  it('A7-13: a series with SERIES_TRIVIA_MIN unique facts gets its -trivia page and /trivia; one under the floor, or with duplicate facts, does not', async () => {
    // ADSENSE-2 (owner, 2026-12-25): the trivia pages are noindex, so this floor rule is read with the cut stood aside; the cut itself is below.
    vi.doMock('@/lib/anime/release/pages', async (orig) => ({ ...(await orig<typeof import('@/lib/anime/release/pages')>()), keptTrivia: () => true }));
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    const { SERIES_TRIVIA_MIN } = await import('@/lib/anime/series-model');
    const select = (rec: RecordedQuery): string => String(rec.ops.find(([m]) => m === 'select')?.[1][0] ?? '');
    const facts = [
      ...Array.from({ length: SERIES_TRIVIA_MIN }, (_, i) => ({ group_id: 1, fact: `Death Note fact number ${i}`, updated_at: i === 2 ? '2026-11-20T10:00:00Z' : '2026-11-01T10:00:00Z' })),
      // Spy x Family: SERIES_TRIVIA_MIN rows, but only 3 different facts.
      ...Array.from({ length: SERIES_TRIVIA_MIN }, (_, i) => ({ group_id: 2, fact: `Same fact ${i % 3}`, updated_at: '2026-11-05T10:00:00Z' })),
    ];
    const db = recordingDb({
      series: [{ group_id: 1 }, { group_id: 2 }],
      groups: [{ id: 1, slug: 'death-note', name: 'Death Note' }, { id: 2, slug: 'spy-x-family', name: 'Spy x Family' }],
      trivia: facts,
      quizzes: (rec: RecordedQuery) => (select(rec).includes('slug') ? [{ slug: 'dn-1', created_at: '2026-10-04T00:00:00Z' }] : [{ group_id: 1 }, { group_id: 2 }]),
    });
    const out = await sitemapEntriesFor(REGISTRY.anime, db);
    const paths = out.map((e) => e.path);
    expect(paths).toContain('/death-note-trivia');
    expect(paths).not.toContain('/spy-x-family-trivia');
    expect(paths).toContain('/trivia');
    expect(out.find((e) => e.path === '/death-note-trivia')!.lastModified?.toISOString()).toBe('2026-11-20T10:00:00.000Z');
    expect(paths).not.toContain('/blindtest');
    expect(new Set(db.calls('trivia', 'eq').filter((a) => a[0] === 'site_id').map((a) => a[1]))).toEqual(new Set(['anime']));
    vi.doUnmock('@/lib/anime/release/pages');
    vi.resetModules();
    const cut = (await (await import('./root-files')).sitemapEntriesFor((await import('./registry')).REGISTRY.anime, db)).map((e) => e.path);
    expect(cut).not.toContain('/death-note-trivia');
    expect(cut).not.toContain('/trivia');
  });

  it('A7-11: only kpopquiz.org robots.txt names the segment index (the hub and anime builds have no such route)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    vi.resetModules();
    expect((await import('@/app/robots')).default().sitemap).toBe('https://bunnyverse.org/sitemap.xml');
  });

  it('kpop has app/sitemap.ts: asking for it here is an error', async () => {
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    await expect(sitemapEntriesFor(REGISTRY.kpop, recordingDb())).rejects.toThrow(/app\/sitemap\.ts/);
  });
});

describe('the route handlers', () => {
  const robotsRoute = () => import('@/app/sites/[site]/robots.txt/route');
  const sitemapRoute = () => import('@/app/sites/[site]/sitemap.xml/route');
  const req = new Request('http://localhost/x');

  it('anime: no robots.txt of its own (Bunnyverse: one robots.txt at the root of bunnyverse.org, served by the hub)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    const res = await (await robotsRoute()).GET(req, ctx('anime'));
    expect(res.status).toBe(404);
    expect(await res.text()).not.toMatch(/Sitemap:/i);
  });

  it('hub: robots.txt names the hub origin', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    const res = await (await robotsRoute()).GET(req, ctx('hub'));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Sitemap: https://bunnyverse.org/sitemap.xml');
  });

  it('hub open: sitemap.xml is the index of bunnyverse.org (the hub sitemap and the anime sitemap); its only reads are the ones that date its children (SEO-2 A3-07), and a child with nothing to date prints no lastmod', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    vi.stubEnv('NET_INDEXING', '1');
    state.db = recordingDb();
    const res = await (await sitemapRoute()).GET(req, ctx('hub'));
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/xml/);
    expect(body).toContain('<sitemapindex');
    expect([...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual(['https://bunnyverse.org/sitemap-hub.xml', 'https://bunnyverse.org/anime/sitemap.xml']);
    // SEO-2 A3-07 (the id requires this change of the old "reads nothing"): the index dates each child by the newest page inside it, so it reads the anime tables (scoped to anime); an empty answer prints no lastmod.
    expect(body).toContain('<sitemap><loc>https://bunnyverse.org/anime/sitemap.xml</loc></sitemap>');
    const tables = new Set((state.db as ReturnType<typeof recordingDb>).queries.map((q) => q.table));
    expect([...tables].every((t) => ['series', 'groups', 'quizzes', 'trivia', 'personality_profiles'].includes(t))).toBe(true);
  });

  it('hub closed: sitemap.xml is the index of bunnyverse.org with the hub sitemap only (no /anime) and reads nothing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    vi.stubEnv('NET_INDEXING', '');
    state.db = recordingDb();
    const res = await (await sitemapRoute()).GET(req, ctx('hub'));
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(body).toContain('<sitemapindex');
    expect([...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual(['https://bunnyverse.org/sitemap-hub.xml']);
    expect((state.db as ReturnType<typeof recordingDb>).queries).toHaveLength(0);
  });

  it('anime: sitemap.xml lists home, /series, the hubs and the quizzes on its origin only', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    state.db = animeDb();
    const res = await (await sitemapRoute()).GET(req, ctx('anime'));
    const locs = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
    expect(res.status).toBe(200);
    expect(locs.slice(0, 3)).toEqual(['https://bunnyverse.org/anime', 'https://bunnyverse.org/anime/series', 'https://bunnyverse.org/anime/death-note-quiz']);
    // SEO-2 A7-13: the 7 URLs of before, plus /faq and /editorial-policy.
    expect(locs.length).toBe(10);
    expect(locs.every((l) => l === 'https://bunnyverse.org/anime' || l.startsWith('https://bunnyverse.org/anime/'))).toBe(true);
  });

  it('a failed read answers 503 with a retry hint, never a half list', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    state.db = { from: () => { throw new Error('db down'); } };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await (await sitemapRoute()).GET(req, ctx('anime'));
    spy.mockRestore();
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('600');
  });

  it('a request for another site than the build answers 404, and so does every request on the kpop build', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    expect((await (await robotsRoute()).GET(req, ctx('hub'))).status).toBe(404);
    expect((await (await sitemapRoute()).GET(req, ctx('hub'))).status).toBe(404);
    vi.unstubAllEnvs();
    vi.resetModules();
    expect((await (await robotsRoute()).GET(req, ctx('anime'))).status).toBe(404);
    expect((await (await sitemapRoute()).GET(req, ctx('anime'))).status).toBe(404);
  });
});
