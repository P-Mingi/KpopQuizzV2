// CM-6: GET /api/community/dm/search?q=: friends first, then other members (30 a minute, 8 names). Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { searchGet } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const GET = searchGet;
