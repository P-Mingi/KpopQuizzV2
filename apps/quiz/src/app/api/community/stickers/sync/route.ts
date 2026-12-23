// COMMUNITY-V2 CM-3c: thin wrapper, the work is in lib/community/server/sticker-handlers.ts (contract section 6).
import { stickersSyncPost } from '@/lib/community/server/sticker-handlers';

export const dynamic = 'force-dynamic';

export const POST = stickersSyncPost;
