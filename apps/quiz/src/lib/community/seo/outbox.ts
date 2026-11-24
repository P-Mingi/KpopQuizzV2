// COMMUNITY-1, lane C (CMC). The IndexNow outbox of plan 10: a featured post is announced when it is featured, unfeatured, materially
// edited or deleted (410). Only a post that is, or was, indexable is announced. Fire and forget through the site's `pingIndexNow`
// (which is a no-op while the site is closed to search engines); never failing the write, never holding the request up.

import { defer } from '@/lib/passport/api-util';

import { indexingOn } from '../flags';

/** Queues the post paths for IndexNow. A no-op unless NET_COMMUNITY_INDEXING is on. */
export function queueIndexNow(paths: readonly string[]): void {
  if (!indexingOn() || paths.length === 0) return;
  defer(async () => {
    const { pingIndexNow } = await import('@/lib/indexnow');
    await pingIndexNow([...paths]);
  });
}
