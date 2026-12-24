// CM-6: DELETE /api/community/friends/[id]: remove a friend. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { friendDelete } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const DELETE = friendDelete;
