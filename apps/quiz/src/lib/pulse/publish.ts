// PU-1: what happens between a computation (or an approval) and the public pages.

import { revalidatePath, revalidateTag } from 'next/cache';

import { pingIndexNow } from '@/lib/indexnow';
import { defer } from '@/lib/passport/api-util';

import { PULSE_LATEST_TAG } from './group-link';
import { carryApproval } from './headline';

import type { PulsePayload } from './compute';

/** JSON with sorted keys: jsonb gives the keys back in its own order. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/**
 * A regeneration over a stored report: the approval is carried (same text only) and the first publication date kept.
 * `changed` is false when nothing but the computation time differs, so dateModified only moves on a real change.
 */
export function overPrevious(previous: PulsePayload | null, computed: PulsePayload): { payload: PulsePayload; changed: boolean } {
  if (!previous) return { payload: computed, changed: true };
  const payload: PulsePayload = {
    ...computed,
    publishedAt: previous.publishedAt ?? previous.generatedAt,
    ...(computed.headline ? { headline: carryApproval(previous.headline, computed.headline.candidates) } : {}),
  };
  const changed = stable({ ...previous, generatedAt: '', publishedAt: '' }) !== stable({ ...payload, generatedAt: '', publishedAt: '' });
  return { payload, changed };
}

/** Refreshes the two Pulse pages and the hub link to the latest report, and tells the search engines. Never fails the write. */
export function announceChange(month: string): void {
  const paths = [`/data/pulse/${month}`, '/data/pulse'];
  try {
    for (const p of paths) revalidatePath(p);
    revalidateTag(PULSE_LATEST_TAG, { expire: 0 });
  } catch {
    // Outside a request (tests, scripts): the hourly ISR still refreshes the pages.
  }
  defer(() => pingIndexNow(paths));
}
