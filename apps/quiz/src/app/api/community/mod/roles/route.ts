import { getRoles, postRole } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => getRoles(req);
export const POST = (req: NextRequest) => postRole(req);
