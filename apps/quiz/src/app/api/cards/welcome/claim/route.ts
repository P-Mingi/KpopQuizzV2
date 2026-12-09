// KpopCards CARDS-UPGRADE-1: POST /api/cards/welcome/claim { key } -> WelcomeClaimResponse (NET_CARDS_RHYTHM). One gift per local day, seven in all.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.welcomeClaim;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket, key: true }, (c, i) => {
    return up.welcomeClaim(c, i.key!);
  });
