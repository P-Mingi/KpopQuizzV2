// CM-6: GET and POST /api/community/friends: the friend lists, and a friend request. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { friendsGet, friendsPost } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const GET = friendsGet;
export const POST = friendsPost;
