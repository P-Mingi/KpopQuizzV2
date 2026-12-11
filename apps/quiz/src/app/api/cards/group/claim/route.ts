// KpopCards CARDS-UPGRADE-1: POST /api/cards/group/claim { key } -> StarterClaimResponse (NET_CARDS_RHYTHM). The starter goal of My group pays 2 packs once per group.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.starterClaim;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket, key: true }, (c, i) => {
    return up.starterClaim(c, i.key!);
  });
