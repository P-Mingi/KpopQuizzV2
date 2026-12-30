// SEO-2 A3-06 and A3-07: true lastmod dates in the sitemaps of bunnyverse.org. Only real dates: a series hub is dated by its newest quiz (created_at, never updated_at, which every play bumps),
// the anime home and /series by the newest quiz of the site, the hub home by the date of the daily games, and each child of the index by the newest page inside it.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordingDb } from './test-recorder';

import type { RecordedQuery } from './test-recorder';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => state.db, createServiceRoleClient: () => state.db }));

// ADSENSE-2 lot C: a hub with a written guide also takes the guide's day (lib/anime/guides/guides.test.ts). These cases read the quiz dates alone.
vi.mock('@/lib/anime/guides', () => ({ guideFor: () => null }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); state.db = null; });

const select = (rec: RecordedQuery): string => String(rec.ops.find(([m]) => m === 'select')?.[1][0] ?? '');
const iso = (d: Date | undefined): string | undefined => d?.toISOString();

function animeDb(): ReturnType<typeof recordingDb> {
  return recordingDb({
    series: [{ group_id: 1 }, { group_id: 2 }],
    groups: [{ id: 1, slug: 'death-note', name: 'Death Note' }, { id: 2, slug: 'bleach', name: 'Bleach' }],
    quizzes: (rec: RecordedQuery) => (select(rec).includes('slug')
      ? [
        { slug: 'dn-1', created_at: '2026-10-04T00:00:00Z', group_id: 1 }, { slug: 'dn-2', created_at: '2026-10-03T00:00:00Z', group_id: 1 },
        { slug: 'dn-3', created_at: '2026-10-02T00:00:00Z', group_id: 1 }, { slug: 'bl-1', created_at: '2026-11-07T14:03:56.206Z', group_id: 2 },
        { slug: 'bl-2', created_at: '2026-11-07T14:03:56.206Z', group_id: 2 }, { slug: 'bl-3', created_at: '2026-11-06T00:00:00Z', group_id: 2 },
      ]
      : [{ group_id: 1 }, { group_id: 1 }, { group_id: 1 }, { group_id: 2 }, { group_id: 2 }, { group_id: 2 }]),
  });
}

describe('A3-06: the anime sitemap dates its hubs with the quizzes they list', () => {
  it('a series hub carries the newest created_at of its own quizzes; the home and /series the newest of the site', async () => {
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    const out = await sitemapEntriesFor(REGISTRY.anime, animeDb());
    const at = (p: string): string | undefined => iso(out.find((e) => e.path === p)?.lastModified);
    expect(at('/death-note-quiz')).toBe('2026-10-04T00:00:00.000Z');
    expect(at('/bleach-quiz')).toBe('2026-11-07T14:03:56.206Z');
    expect(at('/')).toBe('2026-11-07T14:03:56.206Z');
    expect(at('/series')).toBe('2026-11-07T14:03:56.206Z');
    expect(at('/q/dn-1')).toBe('2026-10-04T00:00:00.000Z');
  });

  it('the dates never come from updated_at (a play bumps it): the quiz read selects created_at and no updated_at', async () => {
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    const db = animeDb();
    await sitemapEntriesFor(REGISTRY.anime, db);
    const selects = db.calls('quizzes', 'select').map((a) => String(a[0]));
    expect(selects.some((s) => s.includes('created_at') && s.includes('group_id'))).toBe(true);
    expect(selects.some((s) => s.includes('updated_at'))).toBe(false);
  });

  it('a hub with no dated quiz (unknown group) and the Which character pages stay without a lastmod: no date is invented', async () => {
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    const db = recordingDb({
      series: [{ group_id: 1 }], groups: [{ id: 1, slug: 'death-note', name: 'Death Note' }],
      quizzes: (rec: RecordedQuery) => (select(rec).includes('slug')
        ? [{ slug: 'x-1', created_at: '2026-10-04T00:00:00Z' }, { slug: 'x-2', created_at: '2026-10-03T00:00:00Z' }, { slug: 'x-3', created_at: '2026-10-02T00:00:00Z' }]
        : [{ group_id: 1 }, { group_id: 1 }, { group_id: 1 }]),
    });
    const out = await sitemapEntriesFor(REGISTRY.anime, db);
    expect(out.find((e) => e.path === '/death-note-quiz')?.lastModified).toBeUndefined();
  });
});

/** A game's page and sitemap row need its day and a pool with entries (lib/dle/seo.ts, dleGameAnswers). */
const POOL = { entities: [{ id: 'e1', thumb: null }], attributes: [] };

describe('A3-07: the hub home and the children of the index are dated', () => {
  it('the hub home row has the date of the daily games, the same instant as their own rows; with no game answering it has none', async () => {
    vi.stubEnv('NET_INDEXING', '1');
    const { REGISTRY } = await import('./registry');
    const { sitemapEntriesFor } = await import('./root-files');
    const day = { game: 'g', now: '2026-11-27T10:00:00Z', date: '2026-11-27', game_no: 4, seconds_left: 3600, stats: null, play: null, yesterday: null };
    const answer = { rpc: vi.fn(async (fn: string) => ({ data: fn === 'dle_pool' ? POOL : day, error: null })) };
    const dated = await sitemapEntriesFor(REGISTRY.hub, answer as never);
    expect(iso(dated.find((e) => e.path === '/')?.lastModified)).toBe('2026-11-27T00:05:00.000Z');
    expect(iso(dated.find((e) => e.path === '/kpopdle')?.lastModified)).toBe('2026-11-27T00:05:00.000Z');
    const none = { rpc: vi.fn(async () => ({ data: null, error: { message: 'dle_unavailable' } })) };
    expect((await sitemapEntriesFor(REGISTRY.hub, none as never)).find((e) => e.path === '/')?.lastModified).toBeUndefined();
  });

  it('sitemapIndexXml prints a lastmod only for a child that has one, and still takes plain strings', async () => {
    const { sitemapIndexXml } = await import('./root-files');
    const xml = sitemapIndexXml([{ loc: 'https://bunnyverse.org/sitemap-hub.xml', lastmod: new Date('2026-11-27T00:05:00Z') }, { loc: 'https://bunnyverse.org/anime/sitemap.xml' }, 'https://bunnyverse.org/x.xml']);
    expect(xml).toContain('<sitemap><loc>https://bunnyverse.org/sitemap-hub.xml</loc><lastmod>2026-11-27T00:05:00.000Z</lastmod></sitemap>');
    expect(xml).toContain('<sitemap><loc>https://bunnyverse.org/anime/sitemap.xml</loc></sitemap>');
    expect(xml).toContain('<sitemap><loc>https://bunnyverse.org/x.xml</loc></sitemap>');
  });

  it('the index dates each child by the newest page inside it, and a child whose read fails is listed undated (the index stays up)', async () => {
    vi.stubEnv('NET_INDEXING', '1');
    const { REGISTRY } = await import('./registry');
    const { zoneSitemapRows } = await import('./root-files');
    const both = { ...animeDb(), rpc: async (fn: string) => ({ data: fn === 'dle_pool' ? POOL : { game: 'g', now: '', date: '2026-11-27', game_no: 1, seconds_left: 1, stats: null, play: null, yesterday: null }, error: null }) };
    const rows = await zoneSitemapRows(REGISTRY.hub, [REGISTRY.anime], '1', both as never);
    expect(rows.map((r) => r.loc)).toEqual(['https://bunnyverse.org/sitemap-hub.xml', 'https://bunnyverse.org/anime/sitemap.xml']);
    // The hub's newest page is its /about, dated by HUB_ABOUT_UPDATED (later than the 2026-11-27 daily game of the fixture).
    const { HUB_ABOUT_UPDATED } = await import('./hub/about');
    expect(HUB_ABOUT_UPDATED > '2026-11-27').toBe(true);
    expect(iso(rows[0]!.lastmod)).toBe(`${HUB_ABOUT_UPDATED}T00:00:00.000Z`);
    expect(iso(rows[1]!.lastmod)).toBe('2026-11-07T14:03:56.206Z');
    const broken = { rpc: async () => ({ data: null, error: { message: 'fetch failed' } }), from: () => { throw new Error('db down'); } };
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const down = await zoneSitemapRows(REGISTRY.hub, [REGISTRY.anime], '1', broken as never);
    expect(down.map((r) => r.lastmod)).toEqual([undefined, undefined]);
    expect(down).toHaveLength(2);
    err.mockRestore();
  });
});
