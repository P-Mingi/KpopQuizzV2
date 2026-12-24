// CM-7: thin wrapper, the work is in lib/community/server/realtime-ticket.ts.
import { route } from '@/lib/community/server/route';
import { ticketHandler } from '@/lib/community/server/realtime-ticket';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'user' }, ticketHandler);
