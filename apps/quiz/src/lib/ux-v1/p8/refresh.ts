// COUTS-1: /community is made again when what it lists changes, instead of every minute. Called by the routes that create or hide a post, never by
// a like, a vote or a play. On anime the page is served from /sites/anime/community, so both addresses are expired. Never throws.
import { revalidatePath } from 'next/cache';

import { SITE_ID } from '@/lib/site/registry';

export function refreshCommunityHome(): void {
  try {
    revalidatePath('/community');
    // NET_COMMUNITY on: kpop serves /community from /cm-k/community (a rewrite), the address its cache is kept under.
    revalidatePath(SITE_ID === 'kpop' ? '/cm-k/community' : `/sites/${SITE_ID}/community`);
  } catch { /* outside a request there is no page to refresh */ }
}
