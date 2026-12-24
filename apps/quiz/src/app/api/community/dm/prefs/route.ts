// CM-6: PATCH /api/community/dm/prefs: who may send a request, a friend request, and the seen line. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { prefsPatch } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const PATCH = prefsPatch;
