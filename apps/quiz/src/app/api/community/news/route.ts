// CM-7: thin wrapper, the work is in lib/community/server/news.ts. Called only by the click of the News screen.
import { route } from '@/lib/community/server/route';
import { newsHandler } from '@/lib/community/server/news';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, newsHandler);
