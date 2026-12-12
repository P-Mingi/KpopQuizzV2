// KpopCards CARDS-UPGRADE-1: POST /api/cards/zone { tz } -> ZoneResponse (NET_CARDS_RHYTHM). The browser's IANA zone, once in 20 hours; an unchanged or too early zone answers changed false.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.zone;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket }, (c, i) => {
    const tz = i.body.tz;
    if (typeof tz !== 'string' || tz.length < 1 || tz.length > 64) return fail('bad_request');
    return up.zone(c, tz);
  });
