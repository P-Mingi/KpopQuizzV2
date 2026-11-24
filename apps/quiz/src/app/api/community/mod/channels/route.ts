import { getChannels, postChannel, patchChannel } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => getChannels(req);
export const POST = (req: NextRequest) => postChannel(req);
export const PATCH = (req: NextRequest) => patchChannel(req);
