// CM-SP01: thin wrapper, the work is in lib/community/server/spaces-pulse.ts.
import { route } from '@/lib/community/server/route';
import { pulseHandler } from '@/lib/community/server/spaces-pulse';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'user' }, pulseHandler);
