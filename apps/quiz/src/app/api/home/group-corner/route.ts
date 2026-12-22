// UX-2 D: GET /api/home/group-corner?slug= : the data of "Your {Group} corner" of the kpopquiz.org home, for the group a fan remembered on this device.
// Public and the same for everyone (a group, its counts and its top quiz), so it is cached an hour at the edge; the reads under it are unstable_cache'd too.
// 404 when there is no corner (unknown group, under three published quizzes, a failed read): the home then stays in its first-visit state. Kpop build only.
import { NextResponse } from 'next/server';

import { getGroupCorner } from '@/lib/home/group-corner';
import { IS_KPOP } from '@/lib/site/genre';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const CACHE = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';

export async function GET(req: NextRequest): Promise<NextResponse> {
  if (!IS_KPOP) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const slug = req.nextUrl.searchParams.get('slug') ?? '';
  try {
    const corner = await getGroupCorner(slug);
    if (!corner) return NextResponse.json({ error: 'no corner' }, { status: 404, headers: { 'cache-control': 'public, max-age=300, s-maxage=600' } });
    return NextResponse.json(corner, { headers: { 'cache-control': CACHE } });
  } catch {
    return NextResponse.json({ error: 'server' }, { status: 500, headers: { 'cache-control': 'no-store' } });
  }
}
