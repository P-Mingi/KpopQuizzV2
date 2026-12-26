import { unstable_cache } from 'next/cache';

import { createPublicReadClient } from '@/lib/supabase/server';
import { CACHE_TTL, ownPageTags } from '@/lib/db/cache-policy';
import { forSite } from '@/lib/site/scope';
import type { CacheScope } from '@/lib/db/cache-policy';

// W9b - group content freshness.
//
// SOURCE CHOICE, and why it is not the obvious one: `quizzes.updated_at` looks like the
// freshness column, but record_play() bumps it on every PLAY. Using it would print
// today's date on any group anyone is currently playing, which is precisely the "never
// today's date, never a build timestamp" the mission forbids. It would be a lie wearing
// a DB column as a costume.
//
// `created_at` of the newest PUBLISHED quiz is when content was actually added to that
// group, so it moves when the page really changes and stays put when it does not. A
// group whose newest quiz is from April says April.
async function readContentDate(groupId: number): Promise<string | null> {
    const db = createPublicReadClient();
    const { data, error } = await forSite(db
      .from('quizzes')
      .select('created_at'))
      .eq('group_id', groupId)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ created_at: string }>();
    // A failed read throws: it is never cached for six hours as "no date".
    if (error) throw new Error(`group content date: ${error.message}`);
    return data?.created_at ?? null;
}

const sharedContentDate = unstable_cache(
  readContentDate,
  ['db:group-freshness:getGroupContentDate:v1'],
  { revalidate: CACHE_TTL.catalog, tags: ['quizzes'] },
);

/** The same date for the group's own hub (CacheScope, lib/db/cache-policy.ts). */
const hubContentDate = unstable_cache(
  readContentDate,
  ['db:group-freshness:getGroupContentDate:hub:v1'],
  { revalidate: CACHE_TTL.catalog, tags: ownPageTags(['quizzes']) },
);

export function getGroupContentDate(groupId: number, scope: CacheScope = 'shared'): Promise<string | null> {
  return (scope === 'hub' ? hubContentDate : sharedContentDate)(groupId);
}

/** "August 2026". Null in, null out: no date is better than a made-up one. */
export function formatContentMonth(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
