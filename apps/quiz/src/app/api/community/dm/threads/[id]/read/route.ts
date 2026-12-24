// CM-6: POST /api/community/dm/threads/[id]/read: read up to a message. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { threadRead } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const POST = threadRead;
