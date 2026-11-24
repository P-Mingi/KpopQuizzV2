import { postNotice } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export const POST = (req: NextRequest) => postNotice(req);
