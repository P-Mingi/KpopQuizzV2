// CM-6: POST /api/community/dm/threads/[id]/typing: the typing signal (throttled). Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { threadTyping } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const POST = threadTyping;
