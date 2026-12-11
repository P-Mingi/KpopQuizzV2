// KpopCards CARDS-UPGRADE-1: POST /api/cards/wait/answer { id, pick } -> WaitAnswer (NET_CARDS_RHYTHM). A right answer in time gives 5 free shards, once.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.waitAnswer;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket }, (c, i) => {
    const { id, pick } = i.body;
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) || typeof pick !== 'string' || pick.length < 1 || pick.length > 120) return fail('bad_request');
    return up.waitAnswer(c, id.toLowerCase(), pick);
  });
