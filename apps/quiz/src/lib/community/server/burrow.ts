// COMMUNITY-1, lane C (CMC). The Burrow line (board S35 crop 4): under a solved Kpopdle, "Talk about today's Kpopdle in the K-pop Lounge", an
// absolute link to the Lounge's daily thread on kpopquiz.org (answers there are spoiler tagged). Only with NET_COMMUNITY on and the K-pop Lounge
// open; every failure is null (the result is then today's).

import { crossHref } from '../site';
import { communityOn } from '../flags';

import { readSpace } from './reads';

export async function communityBurrowHref(): Promise<string | null> {
  if (!communityOn()) return null;
  const lounge = await readSpace('kpop', 'lounge');
  if (!lounge || lounge.space.status !== 'open') return null;
  return crossHref('hub', 'kpop', '/community/lounge/posts?flair=Daily%20thread');
}
