// CM-6: POST /api/community/friends/answer: accept or decline a friend request. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { friendsAnswer } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const POST = friendsAnswer;
