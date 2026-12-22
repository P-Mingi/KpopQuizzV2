// COMMUNITY-1, lane C (CMC). The sitemap rows of the community (plan 10): only featured, eligible posts, only with NET_COMMUNITY_INDEXING on,
// only of this site. Everything else of the community is noindex and never listed. The read is a table read of public rows (RLS: visible
// posts) with the anon key; the stored `indexable` column is the cm_daily answer for conditions 1 to 4 and 6, `rowIndexable` adds the rest.
// A failed read returns nothing (a sitemap without community rows reads as "no featured post yet", never as an error).

import { communityOn, indexingOn } from '../flags';
import { rowIndexable } from '../indexability';
import { postPath } from '../slugs';

import type { SiteId } from '@/lib/site/types';

export interface CommunitySitemapRow { path: string; lastModified: Date; changeFrequency: 'weekly'; priority: number }

export async function communitySitemapEntries(site: SiteId): Promise<CommunitySitemapRow[]> {
  // CM-1b REG2: every row of the community, the rules page included, waits for NET_COMMUNITY_INDEXING (indexingOn). One rules URL is listed per domain:
  // kpopquiz.org/community/rules and bunnyverse.org/community/rules (the hub copy; the hub sitemap only reaches this call once indexingOpenFor('hub') holds).
  // The anime copy (bunnyverse.org/anime/community/rules) is noindex, follow and never listed.
  if (!communityOn() || !indexingOn()) return [];
  const rules: CommunitySitemapRow[] = site === 'anime' ? [] : [{ path: '/community/rules', lastModified: new Date('2026-11-24T00:00:00Z'), changeFrequency: 'weekly', priority: 0.4 }];
  try {
    const { createPublicReadClient } = await import('@/lib/supabase/server');
    const db = createPublicReadClient();
    const { data } = await db.from('cm_posts')
      .select('id, slug, space_id, status, featured_at, locked_at, indexable, search_opt_in, author_kind, updated_at, edited_at')
      .eq('site_id', site).eq('status', 'visible').eq('indexable', true).not('featured_at', 'is', null).order('featured_at', { ascending: false }).limit(1000);
    const rows = (data ?? []) as Array<{ id: number; slug: string; space_id: number; status: 'visible'; featured_at: string; locked_at: string | null; indexable: boolean; search_opt_in: boolean; author_kind: 'fan' | 'system'; updated_at: string; edited_at: string | null }>;
    if (rows.length === 0) return rules;
    const ids = [...new Set(rows.map((r) => r.space_id))];
    const { data: sp } = await db.from('cm_spaces').select('id, slug').in('id', ids);
    const slugOf = new Map(((sp ?? []) as Array<{ id: number; slug: string }>).map((s) => [s.id, s.slug]));
    return [...rules, ...rows
      .filter((r) => slugOf.has(r.space_id) && rowIndexable({ indexable: r.indexable, featured: true, status: r.status, locked: r.locked_at !== null, searchOptIn: r.search_opt_in, authorKind: r.author_kind }, true))
      .map((r) => ({ path: postPath(slugOf.get(r.space_id)!, r.id, r.slug), lastModified: new Date(r.edited_at ?? r.updated_at), changeFrequency: 'weekly' as const, priority: 0.5 }))];
  } catch {
    return rules;
  }
}
