// GET /api/community/me: the viewer state for client islands (CONTRACT.md section 6). A guest gets `{ signed_in: false }`.
// Flag off: 404. The page stays static or ISR; everything personal comes from here.
import { gifsOn, chatOn } from '@/lib/community/flags';
import { route } from '@/lib/community/server/route';

import type { MeResponse } from '@/lib/community/contract.types';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => {
  const common = { gifs: { on: gifsOn() }, site_id: c.site, chat_on: chatOn() };
  if (!c.user) return { signed_in: false as const, ...common };
  const state = await c.read.call('cm_viewer_state', { p_site: c.site });
  const out: MeResponse & { signed_in: true } = { signed_in: true, ...state, ...common };
  return out;
});
