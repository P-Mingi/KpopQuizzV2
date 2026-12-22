import { NextResponse } from 'next/server';

import { SITE_ID } from '@/lib/site/registry';
import { isBoard } from '@/lib/social/boards';
import { feedXml, FEED_TTL } from '@/lib/social/feed';

// SOCIAL-1 S1d: GET /feeds/pinterest/<board>.xml, the RSS feed one Pinterest board auto-publishes from (lib/social/feed.ts). kpopquiz.org only.
// Modelled on app/sitemaps/[segment]/route.ts: ".xml" required, a closed list of boards (lib/social/boards.ts), a real 404 before any read
// for anything else. Not indexable (x-robots-tag noindex), not in any sitemap, not disallowed in robots.txt (Pinterest must read it), never
// sent to IndexNow. Reading it writes nothing.
export const dynamic = 'force-dynamic';

const NOT_FOUND = (): NextResponse => new NextResponse('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex' } });

export async function GET(_request: Request, { params }: { params: Promise<{ board: string }> }): Promise<Response> {
  const { board: raw } = await params;
  const board = raw.replace(/\.xml$/, '');
  if (SITE_ID !== 'kpop' || !raw.endsWith('.xml') || !isBoard(board)) return NOT_FOUND();
  try {
    const xml = await feedXml(board);
    return new NextResponse(xml, {
      headers: {
        'content-type': 'application/rss+xml; charset=utf-8',
        'x-robots-tag': 'noindex',
        'cache-control': `public, max-age=0, s-maxage=${FEED_TTL}, stale-while-revalidate=600`,
      },
    });
  } catch (e) {
    console.error('[pinterest feed] failed:', e instanceof Error ? e.message.slice(0, 200) : 'unknown');
    // Not cached: Pinterest retries; an error is never served as an empty feed.
    return new NextResponse('Feed unavailable', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store', 'retry-after': '600' } });
  }
}
