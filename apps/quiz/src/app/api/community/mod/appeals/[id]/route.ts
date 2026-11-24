import { getAppeal, postDecide } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

interface P { params: Promise<{ id: string }> }

export const GET = async (req: NextRequest, { params }: P) => getAppeal(req, (await params).id);
export const POST = async (req: NextRequest, { params }: P) => postDecide(req, (await params).id);
