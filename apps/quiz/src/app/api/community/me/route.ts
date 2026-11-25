// GET /api/community/me: the viewer state for client islands (CONTRACT.md section 6). A guest gets `{ signed_in: false }`.
// Flag off: 404. The page stays static or ISR; everything personal comes from here.
import { gifsOn, chatOn } from '@/lib/community/flags';
import { route } from '@/lib/community/server/route';

import type { MeResponse } from '@/lib/community/contract.types';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => {
  const common = { gifs: { on: gifsOn() }, site_id: c.site, chat_on: chatOn() };
  if (!c.user) return { signed_in: false as const, ...common };
  let state = await c.read.call('cm_viewer_state', { p_site: c.site });
  // The hub shows the spaces of every site ("Your spaces", fidelity review 4): the state of the hub plus the spaces of the two other sites.
  if (c.site === 'hub') {
    const others = await Promise.all((['kpop', 'anime'] as const).map((p_site) => c.read.call('cm_viewer_state', { p_site }).catch(() => null)));
    const seen = new Set(state.spaces.map((x) => x.space_id));
    const spaces = [...state.spaces];
    for (const o of others) for (const x of o?.spaces ?? []) if (!seen.has(x.space_id)) { seen.add(x.space_id); spaces.push(x); }
    state = { ...state, spaces, is_staff: state.is_staff || others.some((o) => o?.is_staff === true) };
  }
  const out: MeResponse & { signed_in: true } = { signed_in: true, ...state, ...common };
  return out;
});
