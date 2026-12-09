// KpopCards CARDS-UPGRADE-1: POST /api/cards/wait/start { key } -> WaitRound (NET_CARDS_RHYTHM). Play while you wait: three rounds a local day.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.waitStart;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket, key: true }, (c, i) => {
    return up.waitStart(c, i.key!);
  });
