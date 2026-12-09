// KpopCards CARDS-UPGRADE-1: GET /api/cards/group -> MyGroupState; POST /api/cards/group { entity } -> MyGroupState (NET_CARDS_RHYTHM). My group: one change in 7 days.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const G = UPGRADE_ROUTES.group;
const S = UPGRADE_ROUTES.groupSet;

export const GET = (req: NextRequest): Promise<NextResponse> => run(req, { write: false, flag: G.flag }, (c) => up.group(c));

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: S.flag, bucket: S.bucket }, (c, i) => {
    const e = i.body.entity;
    if (typeof e !== 'string' || !/^group:[A-Za-z0-9_-]{1,80}$/.test(e)) return fail('bad_request');
    return up.groupSet(c, e);
  });
