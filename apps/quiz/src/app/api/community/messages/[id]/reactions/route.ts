// COMMUNITY-1 lane B: thin wrapper, the work is in lib/community/server/chat-handlers.ts (contract section 6).
import { reactionsGet, reactionsPost } from '@/lib/community/server/chat-handlers';

export const dynamic = 'force-dynamic';

export const GET = reactionsGet;
export const POST = reactionsPost;
