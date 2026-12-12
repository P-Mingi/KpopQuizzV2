// KpopCards CARDS-UPGRADE-1: GET /api/cards/welcome -> WelcomeState (NET_CARDS_RHYTHM). The seven welcome gifts.
import { run } from '@/lib/kpopcards/route';
import * as up from '@/lib/kpopcards/server-upgrade';
import { UPGRADE_ROUTES } from '@/lib/kpopcards/upgrade-contract';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const R = UPGRADE_ROUTES.welcome;

export const GET = (req: NextRequest): Promise<NextResponse> => run(req, { write: false, flag: R.flag }, (c) => up.welcome(c));
