import { getProposals, postPropose } from '@/lib/community/server/handlers';

import type { NextRequest } from 'next/server';

// COMMUNITY-1 (plan 6.2: space staff "propose" filter terms and links): a space staff member proposes, global staff decide in the owner console.
export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => getProposals(req);
export const POST = (req: NextRequest) => postPropose(req);
