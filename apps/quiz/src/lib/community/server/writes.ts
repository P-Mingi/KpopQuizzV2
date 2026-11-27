// COMMUNITY-1, lane C (CMC). Step 5 shared by the write routes of this lane: tier of the author in the space, the filter lists,
// the verdict, and the 422 answer of a block (with the `cm_filter_hit` row). One place, so a post, a comment and an edit
// cannot drift apart.

import { blockBody, loadFilterContext, namesOfSpaces, recordHit, runFilters } from './guard';
import { withFreshGif } from './gif-resolve';
import { answer } from './route';

import type { NextResponse } from 'next/server';
import type { Tier } from '../filters';
import type { FilterCategory, GifProvider } from '../types';
import type { RouteCtx } from './route';

export type Guarded = { response: NextResponse } | { hold: FilterCategory | null; flag: FilterCategory | null; care: boolean };

export async function guardText(c: RouteCtx<unknown>, o: { spaceId: number | null; text: string; channel: 'board' | 'comment' }): Promise<Guarded> {
  const state = o.spaceId === null ? null : await c.read.call('cm_viewer_state', { p_site: c.site });
  const tier = (state?.spaces.find((s) => s.space_id === o.spaceId)?.tier ?? 'member') as Tier;
  const spaces = await c.read.call('cm_list_spaces', { p_site: c.site });
  const sp = o.spaceId === null ? undefined : spaces.spaces.find((x) => x.id === o.spaceId);
  const setup = await loadFilterContext({ site: c.site, tier, names: namesOfSpaces(spaces.spaces), ...(sp ? { space: { site_id: sp.site_id, kind: sp.kind, group_id: sp.group_id } } : {}) });
  const v = runFilters(o.text, o.channel, setup);
  if (v.kind === 'block') {
    await recordHit(c.svc, c.user!.id, v, o.channel, o.spaceId);
    return { response: answer(422, blockBody(v)) };
  }
  return v.kind === 'allow' ? { hold: v.hold, flag: v.flag, care: v.care } : { hold: null, flag: null, care: false };
}

/** Runs a write that carries GIFs; each stale media row (decision 18) is re-resolved and the write retried (lane B's `withFreshGif`, one layer per GIF). */
export async function withFreshGifs<T>(gifs: ReadonlyArray<{ p: GifProvider; id: string }>, write: () => Promise<T>): Promise<T> {
  const run = gifs.reduceRight<() => Promise<T>>((next, g) => () => withFreshGif(g, next), write);
  return run();
}
