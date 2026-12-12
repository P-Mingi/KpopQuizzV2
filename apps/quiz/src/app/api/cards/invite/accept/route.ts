// KpopCards CARDS-UPGRADE-1: POST /api/cards/invite/accept { key, code } -> InviteAcceptResponse (NET_CARDS_INVITES). Makes the friendship; a new player's first opening pays the pack to both.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.inviteAccept;

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: R.flag, bucket: R.bucket, key: true }, (c, i) => {
    const code = i.body.code;
    if (typeof code !== 'string' || code.length < 1 || code.length > 32) return fail('bad_request');
    return up.inviteAccept(c, i.key!, code);
  });
