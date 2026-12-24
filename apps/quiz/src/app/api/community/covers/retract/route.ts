import { postCoverRetract } from '@/lib/community/server/covers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

export const POST = (req: NextRequest) => postCoverRetract(req);
