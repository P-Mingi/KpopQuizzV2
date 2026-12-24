// CM-6: GET /api/community/dm/inbox: the conversations of the signed in member (box main or requests). Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { inboxGet } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const GET = inboxGet;
