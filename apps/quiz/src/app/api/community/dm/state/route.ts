// CM-6: GET /api/community/dm/state?with=: what the Message button opens. The same button for everybody. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { stateGet } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const GET = stateGet;
