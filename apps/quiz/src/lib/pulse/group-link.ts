// PU-1: the link from a group hub to the latest published Pulse, only when that report has the group in a ranking.
// A cached public read; any failure means no link, never a broken page. kpopquiz.org only (the hub calls it behind !slots).

import { unstable_cache } from 'next/cache';

import { CACHE_TTL } from '@/lib/db/cache-policy';
import { createPublicReadClient } from '@/lib/supabase/server';
import { failClosed } from '@/lib/ux-v1/p3/reads';

import type { PulsePayload } from './compute';

interface Latest {
  month: string;
  monthLabel: string;
  groups: string[];
}

async function readLatest(): Promise<Latest | null> {
  const { data, error } = await createPublicReadClient().from('pulse_reports').select('month, payload').order('month', { ascending: false }).limit(1);
  if (error) throw new Error(error.message); // a failure is never cached
  const row = (data ?? [])[0] as { month: string; payload: PulsePayload } | undefined;
  if (!row || row.payload.version !== 2) return null;
  const slugs = [...(row.payload.picks ?? []), ...(row.payload.speed ?? [])].map((x) => x.groupSlug).filter((x): x is string => Boolean(x));
  return { month: row.month, monthLabel: row.payload.monthLabel, groups: [...new Set(slugs)] };
}

/** Expired by announceChange (publish.ts) when a report is written: the hubs that carry it show a new month at once. */
export const PULSE_LATEST_TAG = 'pulse-latest';

// COUTS-1: CACHE_TTL.slow, not 1 h. A hub takes the shortest cache it reads, so 1 h here brought every hub back from 3 h to 1 h
// (lib/isr/effective-revalidate.test.ts). A new report reaches them through PULSE_LATEST_TAG, not through this time.
const cachedLatest = unstable_cache(readLatest, ['pulse:latest-groups:v1'], { revalidate: CACHE_TTL.slow, tags: [PULSE_LATEST_TAG] });

export async function getPulseGroupLink(slug: string, name: string, read: () => Promise<Latest | null> = cachedLatest): Promise<{ href: string; label: string } | null> {
  try {
    const latest = await read();
    return latest?.groups.includes(slug) ? { href: `/data/pulse/${latest.month}`, label: `${name} in the K-pop Pulse, ${latest.monthLabel}` } : null;
  } catch {
    // COUTS-1: the hub lives 3 hours now. A failed read leaves the link out of this render only: the page is served with a 60 s
    // revalidate (failClosed), so a missing link is never kept for the page's whole life.
    await failClosed('pulse group link', ['pulse:latest']).catch(() => undefined);
    return null;
  }
}
