// CM-6: GET and PATCH /api/community/dm/threads/[id]: a conversation (history), mute it or clear it. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { threadGet, threadPatch } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const GET = threadGet;
export const PATCH = threadPatch;
