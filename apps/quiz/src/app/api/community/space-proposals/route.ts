// CM-7: thin wrapper, the work is in lib/community/server/space-proposals.ts.
import { route } from '@/lib/community/server/route';
import { listMine, proposalBody, sendProposal } from '@/lib/community/server/space-proposals';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'user' }, listMine);
export const POST = route({ auth: 'user', body: proposalBody }, sendProposal);
