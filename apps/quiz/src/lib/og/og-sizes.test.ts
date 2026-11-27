// Lot BRAND-OG-1 (BRAND-OG.md 4.4 point 1): every share image is 1200 x 630. The four static PNGs (hub, anime, daily, kpopcards) are read from public/ and their IHDR checked; every route
// (dle for each built game, in en and fr, with and without a shared result `r`; group and quiz on an anime build with a mocked client) is called and must answer 200, content-type image/png
// and an IHDR of 1200 x 630. The renderer is the real next/og (satori and resvg), so a font or a tree that does not render fails here, not in production.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 60_000 });

const PUBLIC = join(process.cwd(), 'public');

/** The width and height written in the IHDR chunk of a PNG (null when the bytes are not a PNG). */
function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: v.getUint32(16), height: v.getUint32(20) };
}

async function expectPng(res: Response): Promise<void> {
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/png');
  const bytes = new Uint8Array(await res.arrayBuffer());
  expect(pngSize(bytes)).toEqual({ width: 1200, height: 630 });
}

describe('the static share images', () => {
  it.each([
    ['hub', 'brand/hub/og-default.png'],
    ['anime', 'brand/anime/og-default.png'],
    ['daily', 'brand/hub/og-daily.png'],
    ['kpopcards', 'brand/hub/og-kpopcards.png'],
  ])('%s (%s) is a PNG of exactly 1200 x 630', (_id, file) => {
    expect(pngSize(readFileSync(join(PUBLIC, file)))).toEqual({ width: 1200, height: 630 });
  });
});

describe('/api/og/dle on the hub', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    vi.stubEnv('SITE_ID', '');
    vi.doMock('@/lib/dle/read', () => ({ getDleDay: async () => ({ game_no: 214 }) }));
  });
  afterEach(() => {
    vi.doUnmock('@/lib/dle/read');
    vi.unstubAllEnvs();
  });

  it('answers a 1200 x 630 PNG for each built game, in en and fr, with and without a shared result', async () => {
    const { builtGames } = await import('@/lib/dle/games');
    const { GET } = await import('@/app/api/og/dle/route');
    const games = builtGames();
    expect(games.length).toBeGreaterThan(0);
    for (const g of games) {
      for (const locale of ['en', 'fr']) {
        for (const r of [null, '2-5-8-12']) {
          const q = new URLSearchParams({ game: g.id, locale });
          if (r) q.set('r', r);
          const res = await GET(new Request(`https://bunnyverse.org/api/og/dle?${q}`) as never);
          await expectPng(res);
        }
      }
    }
  });

  it('still answers a PNG when the read of the number of the day fails (no number is printed)', async () => {
    vi.doMock('@/lib/dle/read', () => ({ getDleDay: async () => { throw new Error('down'); } }));
    const { GET } = await import('@/app/api/og/dle/route');
    await expectPng(await GET(new Request('https://bunnyverse.org/api/og/dle?game=otakudle&locale=en') as never));
  });

  it('answers 404 for a game that does not exist', async () => {
    const { GET } = await import('@/app/api/og/dle/route');
    expect((await GET(new Request('https://bunnyverse.org/api/og/dle?game=nope') as never)).status).toBe(404);
  });
});

describe('/api/og/group/[slug] and /api/og/[slug] on an anime build', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    vi.stubEnv('SITE_ID', '');
    vi.doMock('@/lib/supabase/server', () => {
      const chain = (data: unknown): unknown => {
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq']) q[m] = () => q;
        q.single = async () => ({ data });
        return q;
      };
      return {
        createServerClient: async () => ({
          from: (table: string) => chain(table === 'groups' ? { name: 'One Piece', quiz_count: 12 } : { title: 'Who said it? One Piece edition', question_count: 10 }),
        }),
      };
    });
    // Final review gap 2: the series image reads the cached series hub (the page's own read).
    vi.doMock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
    vi.doMock('@/lib/anime/series', async () => {
      const actual = await vi.importActual<typeof import('@/lib/anime/series')>('@/lib/anime/series');
      return { ...actual, getSeriesHub: async () => ({ group: { name: 'One Piece', quiz_count: 12 }, quizzes: Array.from({ length: 5 }, (_, i) => ({ slug: `q${i}` })) }) };
    });
  });
  afterEach(() => {
    vi.doUnmock('@/lib/supabase/server');
    vi.doUnmock('@/lib/anime/series');
    vi.doUnmock('next/cache');
    vi.unstubAllEnvs();
  });

  it('the series image is a 1200 x 630 PNG', async () => {
    const { GET } = await import('@/app/api/og/group/[slug]/route');
    await expectPng((await GET({} as never, { params: Promise.resolve({ slug: 'one-piece' }) })) as Response);
  });

  it('the quiz image is a 1200 x 630 PNG', async () => {
    const { GET } = await import('@/app/api/og/[slug]/route');
    await expectPng((await GET(new Request('https://bunnyverse.org/anime/api/og/who-said-it') as never, { params: Promise.resolve({ slug: 'who-said-it' }) })) as Response);
  });
});
