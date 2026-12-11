// KpopCards CARDS-UPGRADE-1: GET /api/cards/convert -> ConvertPreview; POST /api/cards/convert { key, cards } -> ConvertResponse (NET_CARDS_AUTO_SHARDS, effective only with NET_CARDS_V7_OPENING). The one-time conversion of the copies held.
import { cardNo, run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { fail } from '@/lib/kpopcards/server';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const G = UPGRADE_ROUTES.convertPreview;
const S = UPGRADE_ROUTES.convert;

export const GET = (req: NextRequest): Promise<NextResponse> => run(req, { write: false, flag: G.flag }, (c) => up.convertPreview(c));

export const POST = (req: NextRequest): Promise<NextResponse> =>
  run(req, { write: true, flag: S.flag, bucket: S.bucket, key: true }, (c, i) => {
    const list = Array.isArray(i.body.cards) && i.body.cards.length >= 1 && i.body.cards.length <= 500 ? (i.body.cards as unknown[]).map(cardNo) : null;
    if (!list || list.some((n) => n === null)) return fail('bad_request');
    return up.convert(c, i.key!, [...new Set(list as number[])]);
  });
