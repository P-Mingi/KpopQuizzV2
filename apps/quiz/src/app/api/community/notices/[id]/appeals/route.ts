import { postAppeal } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

interface P { params: Promise<{ id: string }> }

export const POST = async (req: NextRequest, { params }: P) => postAppeal(req, (await params).id);
