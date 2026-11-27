// GET /api/community/me: the viewer state for client islands (CONTRACT.md section 6). A guest gets `{ signed_in: false }`.
// Flag off: 404. The page stays static or ISR; everything personal comes from here.
import { gifsOn, chatOn } from '@/lib/community/flags';
import { readSpaces } from '@/lib/community/server/reads';
import { route } from '@/lib/community/server/route';
import { spaceLabel } from '@/lib/community/space-label';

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
  // ?labels=1 (Settings, S36): each space also carries the label fans read ("STAY space"), which the viewer state does not hold. One public read per site, only on request.
  if (c.req.nextUrl.searchParams.get('labels') === '1' && state.spaces.length > 0) {
    const labels = new Map<number, string>();
    for (const site of new Set(state.spaces.map((x) => x.site_id))) for (const sp of (await readSpaces(site)) ?? []) labels.set(sp.id, spaceLabel(sp));
    state = { ...state, spaces: state.spaces.map((x) => (labels.has(x.space_id) ? { ...x, label: labels.get(x.space_id)! } : x)) };
  }
  const out: MeResponse & { signed_in: true } = { signed_in: true, ...state, ...common };
  return out;
});
