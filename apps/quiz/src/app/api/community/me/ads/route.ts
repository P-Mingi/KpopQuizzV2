// GET /api/community/me/ads (LOT-F F1): `{ "np": true }` when the ad requests of this visitor must be non personalised and age tagged (a known minor, or an age
// that could not be read), else `{ "np": false }`. NEVER the age band. Read in the browser, once per session and only when a session exists (the pages are
// cached, so the server cannot know the visitor). A guest and an account with no community profile get `false`. Flag off: 404, like every community route.
import { adsKnownMinor } from '@/lib/community/server/ads-minor';
import { route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => ({ np: await adsKnownMinor(c.user?.id ?? null) }));
