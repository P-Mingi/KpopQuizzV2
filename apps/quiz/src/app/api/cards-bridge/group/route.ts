// SEO-2 T-01: the cards of one group, for a signed-in fan's grid (the page itself ships no card code). 404 while the bridges are off.
import { handleGroupCards } from '@/lib/cards-bridge/group-api';

import type { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  return handleGroupCards(request);
}
