// CM-6: POST /api/community/dm/messages/[id]/react: add or take back a reaction. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { messageReact } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const POST = messageReact;
