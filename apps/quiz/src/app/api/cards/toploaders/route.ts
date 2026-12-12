// KpopCards CARDS-UPGRADE-1: POST /api/cards/toploaders { cards } -> ToploadersResponse (NET_CARDS_COLLECTOR). The 3 cards on the player page, owned cards only.
import { cardNo, run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.toploaders;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket }, (c, i) => {
    const list = Array.isArray(i.body.cards) && i.body.cards.length <= 3 ? (i.body.cards as unknown[]).map(cardNo) : null;
    if (!list || list.some((n) => n === null)) return fail('bad_request');
    return up.toploaders(c, list as number[]);
  });
