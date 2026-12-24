// CM-6: POST /api/community/dm/send: a direct message or a message request (filtered before the RPC, never answers effects). Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { sendPost } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const POST = sendPost;
