// CM-6: GET /api/community/dm/unread: the counts of the Messages tab (chats, requests, friend requests). Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { unreadGet } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const GET = unreadGet;
