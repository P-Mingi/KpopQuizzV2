// CM-6: DELETE /api/community/dm/messages/[id]: unsend a message (removed for everyone). Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { messageDelete } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const DELETE = messageDelete;
