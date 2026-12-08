// SEO-2 T-01: GET /api/cards-bridge/group?slug=<group>. The public catalog of one group (the same rows the hub section used to put in its HTML),
// asked after hydration by a signed-in fan only, so the guest HTML and the Flight payload of a hub carry no card code. 404 while the bridges are off.
import { NextResponse } from 'next/server';

import { cardsBridgesOn } from './flags';
import { readGroupCards } from './group';

import type { GroupCard } from './group';

const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

export async function handleGroupCards(request: Request, read: (slug: string) => Promise<GroupCard[]> = (s) => readGroupCards(s)): Promise<NextResponse> {
  if (!cardsBridgesOn()) return new NextResponse(null, { status: 404 });
  const slug = new URL(request.url).searchParams.get('slug') ?? '';
  if (!SLUG.test(slug)) return new NextResponse(null, { status: 400 });
  const cards = await read(slug).catch(() => [] as GroupCard[]);
  return NextResponse.json({ cards }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}
