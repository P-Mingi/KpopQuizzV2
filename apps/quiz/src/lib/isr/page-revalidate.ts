// COUTS-1: small controls on the revalidate and the tags of the ISR page being rendered. Next gives a page the shortest revalidate and all
// the tags of the unstable_cache entries it reads (next/dist/server/web/spec-extension/unstable-cache.js), so reading an entry whose
// value means nothing is how a render shortens its own life or takes a tag. Same device as failClosed (lib/ux-v1/p3/reads.ts).
import { unstable_cache } from 'next/cache';

const one = async (): Promise<number> => 1;

/** Seconds until the next 00:00 UTC, when it is nearer than `pageRevalidate`; else null. Never under 5. Pure. */
export function secondsToUtcMidnight(pageRevalidate: number, now: number): number | null {
  const left = Math.ceil((Math.floor(now / 86_400_000) + 1) * 86_400 - now / 1000);
  return left < pageRevalidate ? Math.max(5, left) : null;
}

/** A page with a daily block (debate, quiz of the day) never outlives the UTC day it was rendered in. No cache entry is read the rest of the day. */
export async function endAtUtcMidnight(pageRevalidate: number, now: number = Date.now()): Promise<void> {
  const s = secondsToUtcMidnight(pageRevalidate, now);
  if (s !== null) await unstable_cache(one, ['isr:utc-midnight'], { revalidate: s })();
}

/** The page is expired when one of `tags` is. The entry never ages (it is written once per set of tags) and does not touch the revalidate. */
export async function carryTags(tags: readonly string[]): Promise<void> {
  if (tags.length === 0) return;
  await unstable_cache(one, ['isr:tags', ...tags], { revalidate: false, tags: [...tags] })();
}
