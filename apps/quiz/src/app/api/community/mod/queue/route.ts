import { getQueue, postClaim } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => getQueue(req);
export const POST = (req: NextRequest) => postClaim(req);
