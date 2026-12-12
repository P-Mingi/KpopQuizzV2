// KpopCards CARDS-UPGRADE-1 lane E (NET_CARDS_NEW_TYPES): GET lists the quiz cards of the player, POST makes one try at a quiz card. Off: the 404 of any unknown URL, before anything else.
import { closed } from '@/lib/cards/api';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { answerQuiz, listQuiz } from '@/lib/kpopcards/new-types';
import { run } from '@/lib/kpopcards/route';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export const GET = async (req: NextRequest): Promise<NextResponse> => (upgradeFlags().newTypes ? run(req, { write: false }, (c) => listQuiz(c)) : closed());

export const POST = async (req: NextRequest): Promise<NextResponse> =>
  upgradeFlags().newTypes ? run(req, { write: true, key: true }, (c, i) => answerQuiz(c, i.key ?? '', i.body)) : closed();
