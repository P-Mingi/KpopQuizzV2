// KpopCards CARDS-UPGRADE-1: POST /api/cards/pano-star { p, on } -> PanoStarResponse (NET_CARDS_COLLECTOR). Stars a panorama the player holds.
import { cardNo, run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.panoStar;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket }, (c, i) => {
    const p = cardNo(i.body.p);
    if (p === null || typeof i.body.on !== 'boolean') return fail('bad_request');
    return up.panoStar(c, p, i.body.on);
  });
