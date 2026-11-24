import { postApply, deleteApply, getApplyStatus } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => getApplyStatus(req);
export const POST = (req: NextRequest) => postApply(req);
export const DELETE = (req: NextRequest) => deleteApply(req);
