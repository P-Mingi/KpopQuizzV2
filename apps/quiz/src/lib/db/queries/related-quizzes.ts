import { unstable_cache } from 'next/cache';

import { createPublicReadClient } from '@/lib/supabase/server';
import { CACHE_TTL, groupQuizzesTag, ownPageTags } from '@/lib/db/cache-policy';
import { forSite } from '@/lib/site/scope';
import type { CacheScope } from '@/lib/db/cache-policy';

export interface RelatedQuiz {
  id: string;
  title: string;
  slug: string;
  play_count: number;
  difficulty: string;
  quiz_type: string;
  group_name: string;
  group_slug: string;
  group_logo_url: string | null;
  group_text_color: string;
}

// FREE-VIABILITY: the "Fans also play" rail on every group hub. Was on the cookie
// client (forced the hub dynamic); it is a public read (top quiz per related
// group, same for everyone), so it moves cookie-free + cached. The array arg is
// part of the cache key, so each hub's fixed related-set is one stable entry.
const sharedRelated = unstable_cache(
  fetchRelatedQuizzes,
  ['db:related-quizzes:getRelatedQuizzes:v2'],
  { revalidate: CACHE_TTL.catalog, tags: ['quizzes'] },
);

/**
 * The same rail for a group hub (CacheScope, lib/db/cache-policy.ts), with the tag of each related group (groupQuizzesTag): a quiz of one of
 * them published or removed expires this rail and the hub that shows it, and no other hub.
 */
const hubRelated = (groupSlugs: string[]): Promise<RelatedQuiz[]> => unstable_cache(
  fetchRelatedQuizzes,
  ['db:related-quizzes:getRelatedQuizzes:hub:v2'],
  { revalidate: CACHE_TTL.slow, tags: [...ownPageTags(['quizzes']), ...new Set(groupSlugs.map(groupQuizzesTag))] },
)(groupSlugs);

export function getRelatedQuizzes(groupSlugs: string[], scope: CacheScope = 'shared'): Promise<RelatedQuiz[]> {
  return (scope === 'hub' ? hubRelated : sharedRelated)(groupSlugs);
}

async function fetchRelatedQuizzes(groupSlugs: string[]): Promise<RelatedQuiz[]> {
  if (groupSlugs.length === 0) return [];

  const supabase = createPublicReadClient();

  const results = await Promise.all(
    groupSlugs.map(async (slug) => {
      const { data, error } = await forSite(supabase
        .from('quizzes')
        .select('id, title, slug, play_count, difficulty, quiz_type, groups!inner(name, slug, logo_url, text_color)'))
        .eq('groups.slug', slug)
        .eq('status', 'published')
        .order('play_count', { ascending: false })
        .limit(1)
        .single();
      // PGRST116 = no quiz yet, a real answer. Any other error throws: a failed read is never cached for hours as "no quiz".
      if (error && error.code !== 'PGRST116') throw new Error(`related quizzes ${slug}: ${error.message}`);
      return data;
    })
  );

  return results
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .map((row) => {
      const group = row.groups as unknown as { name: string; slug: string; logo_url: string | null; text_color: string };
      return {
        id: row.id,
        title: row.title,
        slug: row.slug,
        play_count: row.play_count,
        difficulty: row.difficulty,
        quiz_type: row.quiz_type,
        group_name: group.name,
        group_slug: group.slug,
        group_logo_url: group.logo_url,
        group_text_color: group.text_color,
      };
    });
}
