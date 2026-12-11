// KpopCards CARDS-UPGRADE-1: GET /api/cards/invite -> InviteState; POST /api/cards/invite { action: 'new' | 'revoke' } -> InviteState (NET_CARDS_INVITES). The reusable invite link.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const G = UPGRADE_ROUTES.invite;
const S = UPGRADE_ROUTES.inviteSet;

export const GET = (req: NextRequest): Promise<NextResponse> => run(req, { write: false, flag: G.flag }, (c) => up.invite(c));

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: S.flag, bucket: S.bucket }, (c, i) => {
    const a = i.body.action;
    if (a !== 'new' && a !== 'revoke') return fail('bad_request');
    return up.inviteSet(c, a);
  });
