// CM-6: POST /api/community/dm/threads/[id]/answer: accept, delete or block a message request. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { threadAnswer } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const POST = threadAnswer;
