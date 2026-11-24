// COMMUNITY-1 lane B: thin wrapper, the work is in lib/community/server/chat-handlers.ts (contract section 6).
import { gifMediaGet } from '@/lib/community/server/chat-handlers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const preferredRegion = 'dub1';

export const GET = gifMediaGet;
