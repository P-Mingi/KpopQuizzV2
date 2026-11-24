import { getNotice } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

interface P { params: Promise<{ id: string }> }

export const GET = async (req: NextRequest, { params }: P) => getNotice(req, (await params).id);
