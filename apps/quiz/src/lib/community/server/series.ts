// COMMUNITY-1, lane C (CMC). The arcs of a series for the spoiler line (plan 8.2, 8.5): `arcs` published rows of the space's group
// (multisite/011, 015), read with the anon key, never in the client. Fails closed: no arcs means no spoiler picker and a post with a
// line stays covered.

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
