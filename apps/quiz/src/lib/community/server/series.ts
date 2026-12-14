// COMMUNITY-1, lane C (CMC). The arcs of a series for the spoiler line (plan 8.2, 8.5): `arcs` published rows of the space's group
// (multisite/011, 015), read with the anon key, never in the client. Fails closed: no arcs means no spoiler picker and a post with a
// line stays covered.

import { forSite } from '@/lib/site/scope';

import type { Series, SeriesMap } from '@/components/community/cm/post/series-of';
import type { GateArc } from '@/components/community/cm/post/spoiler-gate';

export async function readArcs(groupId: number): Promise<GateArc[] | null> {
  try {
    const { createPublicReadClient } = await import('@/lib/supabase/server');
    const { data, error } = await createPublicReadClient().from('arcs').select('ord, name, status').eq('group_id', groupId).eq('status', 'published').order('ord', { ascending: true }).limit(200);
    if (error) return null;
    return ((data ?? []) as Array<{ ord: number; name: string }>).map((r) => ({ ord: r.ord, name: r.name }));
  } catch {
    return null;
  }
}

/** One series of the anime site: its progress key (the group slug), its group id and its published arcs. */
export async function readSeriesOf(groupId: number): Promise<Series | null> {
  try {
    const { createPublicReadClient } = await import('@/lib/supabase/server');
    const { data, error } = await forSite(createPublicReadClient().from('groups').select('slug'), 'anime').eq('id', groupId).maybeSingle();
    const slug = (data as { slug?: string } | null)?.slug;
    if (error || !slug) return null;
    const arcs = await readArcs(groupId);
    return arcs ? { slug, groupId, arcs } : null;
  } catch {
    return null;
  }
}

/** The series of the Lounge posts of a page (R-C-1): each distinct `series_group_id` once, at most 12 reads. A failed read leaves the series out
 *  (the post then stays covered with "This post has spoilers." and Reveal). */
export async function readSeriesMap(posts: ReadonlyArray<{ series_group_id?: number | null; spoiler_arc_ord: number | null }>): Promise<SeriesMap> {
  const ids = [...new Set(posts.filter((p) => p.spoiler_arc_ord !== null && typeof p.series_group_id === 'number').map((p) => p.series_group_id as number))].slice(0, 12);
  const out: Record<number, Series> = {};
  await Promise.all(ids.map(async (id) => { const s = await readSeriesOf(id); if (s) out[id] = s; }));
  return out;
}

/** The series a Lounge writer can pick (published series that have a published arc), by name. At most 300. */
export async function readSeriesChoices(): Promise<Array<{ groupId: number; name: string; arcs: GateArc[] }> | null> {
  try {
    const { createPublicReadClient } = await import('@/lib/supabase/server');
    const db = createPublicReadClient();
    const { data: arcRows, error } = await db.from('arcs').select('group_id, ord, name').eq('status', 'published').order('group_id', { ascending: true }).order('ord', { ascending: true }).limit(3000);
    if (error) return null;
    const byGroup = new Map<number, GateArc[]>();
    for (const r of (arcRows ?? []) as Array<{ group_id: number; ord: number; name: string }>) byGroup.set(r.group_id, [...(byGroup.get(r.group_id) ?? []), { ord: r.ord, name: r.name }]);
    const ids = [...byGroup.keys()].slice(0, 300);
    if (ids.length === 0) return [];
    const { data: groups, error: ge } = await forSite(db.from('groups').select('id, name'), 'anime').in('id', ids);
    if (ge) return null;
    return ((groups ?? []) as Array<{ id: number; name: string }>).map((g) => ({ groupId: g.id, name: g.name, arcs: byGroup.get(g.id) ?? [] })).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return null;
  }
}
