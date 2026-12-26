// PU-1: the link from a group hub to the latest published Pulse, only when that report has the group in a ranking.
// A cached public read; any failure means no link, never a broken page. kpopquiz.org only (the hub calls it behind !slots).

import { unstable_cache } from 'next/cache';

import { createPublicReadClient } from '@/lib/supabase/server';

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

const cachedLatest = unstable_cache(readLatest, ['pulse:latest-groups:v1'], { revalidate: 3600 });

export async function getPulseGroupLink(slug: string, name: string, read: () => Promise<Latest | null> = cachedLatest): Promise<{ href: string; label: string } | null> {
  try {
    const latest = await read();
    return latest?.groups.includes(slug) ? { href: `/data/pulse/${latest.month}`, label: `${name} in the K-pop Pulse, ${latest.monthLabel}` } : null;
  } catch {
    return null;
  }
}
