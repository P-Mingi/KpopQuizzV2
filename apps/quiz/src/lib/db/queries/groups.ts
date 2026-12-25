import { unstable_cache } from 'next/cache';

import { createPublicReadClient } from '@/lib/supabase/server';
import { CACHE_TTL } from '@/lib/db/cache-policy';
import { SITE_ID } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';

import type { Group } from '@/lib/db/types';

// Public catalog read - uses the cookie-free client so callers (home page,
// trivia hub, etc.) can stay static/ISR-cacheable. Wrapped in unstable_cache
// because the same response is requested from many pages (home, /create,
// /quizzes, /battle, sitemap) and groups change rarely - this turns those
// repeats into a single hot in-memory hit instead of repeated REST calls
// under the crawl wave.
const TTL_SECONDS = 600;

const fetchAllGroups = async (): Promise<Group[]> => {
  const supabase = createPublicReadClient();

  const { data, error } = await forSite(supabase
    .from('groups')
    .select('*'))
    .order('quiz_count', { ascending: false })
    .order('name', { ascending: true });

  if (error) throw new Error(`Failed to fetch groups: ${error.message}`);
  return data as Group[];
};

export const getAllGroups = unstable_cache(
  fetchAllGroups,
  ['db:groups:getAllGroups:v1'],
  { revalidate: TTL_SECONDS, tags: ['groups'] },
);

// FREE-VIABILITY: getGroupBySlug is the group-row read behind EVERY /[group]-quiz
// and /q/[slug] render (generateMetadata + the page body both call it). It used
// the cookie client, which forced those routes DYNAMIC (per-request Postgres) and
// drove the /rest/v1/groups 6,746 reads in the 24h baseline. It is a pure public
// read (a group is the same for everyone), so it moves to the cookie-free client -
// which lets the routes serve ISR again - wrapped in unstable_cache so the row is
// read once per TTL per slug instead of once per render. RLS still applies (anon).
export const getGroupBySlug = unstable_cache(
  async (slug: string): Promise<Group | null> => {
    const supabase = createPublicReadClient();

    const { data, error } = await forSite(supabase
      .from('groups')
      .select('*'))
      .eq('slug', slug)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw new Error(`Failed to fetch group: ${error.message}`);
    }

    // SEO (owner, 2026-10-13): quiz_count is a stored counter that also counts drafts
    // and removed quizzes (BLACKPINK said 29, 24 are published), and the hub's title,
    // description and JSON-LD print it ("29+ free BLACKPINK quizzes"). The group read
    // carries the published count instead; a failed count keeps the stored one.
    const group = data as Group;
    const { count, error: countError } = await forSite(supabase
      .from('quizzes')
      .select('id', { count: 'exact', head: true }))
      .eq('group_id', group.id)
      .eq('status', 'published');
    if (!countError && typeof count === 'number') group.quiz_count = count;
    // ADSENSE-2: without the pending Team quizzes. Loaded on the other builds only, so kpop runs no code of it.
    if (SITE_ID !== 'kpop') {
      const { getPendingQuizzes, releasedCount } = await import('@/lib/anime/release/state');
      group.quiz_count = releasedCount(await getPendingQuizzes(), group.id, group.quiz_count);
    }
    return group;
  },
  ['db:groups:getGroupBySlug:v2'],
  { revalidate: CACHE_TTL.catalog, tags: ['groups'] },
);

export const getGroupByName = unstable_cache(
  async (name: string): Promise<Group | null> => {
    const supabase = createPublicReadClient();

    const { data, error } = await forSite(supabase
      .from('groups')
      .select('*'))
      .ilike('name', name)
      .maybeSingle();

    if (error) throw new Error(`Failed to fetch group by name: ${error.message}`);
    return data as Group | null;
  },
  ['db:groups:getGroupByName:v1'],
  { revalidate: CACHE_TTL.catalog, tags: ['groups'] },
);
