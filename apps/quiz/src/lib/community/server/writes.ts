// COMMUNITY-1, lane C (CMC). Step 5 shared by the write routes of this lane: tier of the author in the space, the filter lists,
// the verdict, and the 422 answer of a block (with the `cm_filter_hit` row). One place, so a post, a comment and an edit
// cannot drift apart.

import { blockBody, loadFilterContext, namesOfSpaces, recordHit, runFilters } from './guard';
import { answer } from './route';

import type { NextResponse } from 'next/server';
import type { Tier } from '../filters';
import type { FilterCategory } from '../types';
import type { RouteCtx } from './route';

export type Guarded = { response: NextResponse } | { hold: FilterCategory | null; flag: FilterCategory | null; care: boolean };

export async function guardText(c: RouteCtx<unknown>, o: { spaceId: number | null; text: string; channel: 'board' | 'comment' }): Promise<Guarded> {
  const state = o.spaceId === null ? null : await c.read.call('cm_viewer_state', { p_site: c.site });
  const tier = (state?.spaces.find((s) => s.space_id === o.spaceId)?.tier ?? 'member') as Tier;
  const spaces = await c.read.call('cm_list_spaces', { p_site: c.site });
  const setup = await loadFilterContext({ site: c.site, tier, names: namesOfSpaces(spaces.spaces) });
  const v = runFilters(o.text, o.channel, setup);
  if (v.kind === 'block') {
    await recordHit(c.svc, c.user!.id, v, o.channel, o.spaceId);
    return { response: answer(422, blockBody(v)) };
  }
  return v.kind === 'allow' ? { hold: v.hold, flag: v.flag, care: v.care } : { hold: null, flag: null, care: false };
}
