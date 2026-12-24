// CM-6: POST /api/community/dm/messages/[id]/report: report a message (the team sees it and the 20 before it), and block if asked. Thin wrapper, the work is in lib/community/server/dm-handlers.ts.
import { messageReport } from '@/lib/community/server/dm-handlers';

export const dynamic = 'force-dynamic';

export const POST = messageReport;
