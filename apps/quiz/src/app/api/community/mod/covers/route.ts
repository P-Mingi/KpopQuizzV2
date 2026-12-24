import { getCoverQueue, postCoverReview } from '@/lib/community/server/covers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = (req: NextRequest) => getCoverQueue(req);
export const POST = (req: NextRequest) => postCoverReview(req);
