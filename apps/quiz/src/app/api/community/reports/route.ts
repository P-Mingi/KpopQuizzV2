import { postReport, getMyReports } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export const POST = (req: NextRequest) => postReport(req);
export const GET = (req: NextRequest) => getMyReports(req);
