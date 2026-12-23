import { getDuty, postDuty } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => getDuty(req);
export const POST = (req: NextRequest) => postDuty(req);
