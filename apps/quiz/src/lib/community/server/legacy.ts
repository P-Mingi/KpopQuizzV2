// COMMUNITY-1, lane C (CMC). Legacy routing (plan 3.2): `/community/thread/{id}` and `/community/blog/{id}` go to the imported post (a permanent
// redirect), or answer "gone" when the imported row was removed; a thread or blog that was never imported renders as today (the optional
// import C08 writes `legacy_ref = 'thread:{id}'` or `'blog:{id}'`). debate and challenge are never touched. Read with the service role
// (a table read of two columns of public data, no RPC exists for it: request R-C-2). Fails open to "as today": a failed read never hides a live legacy page.

import { postPath } from '../slugs';

import type { SiteId } from '@/lib/site/types';

export type LegacyResolution = { kind: 'redirect'; to: string } | { kind: 'gone'; spaceSlug: string; spaceName: string } | { kind: 'none' };

export function legacyRef(kind: 'thread' | 'blog', id: string): string | null {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? `${kind}:${id}` : null;
}

export async function resolveLegacy(site: SiteId, kind: 'thread' | 'blog', id: string): Promise<LegacyResolution> {
  const ref = legacyRef(kind, id);
  if (!ref) return { kind: 'none' };
  try {
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const db = createServiceRoleClient();
    const { data: post } = await db.from('cm_posts').select('id, slug, status, space_id, site_id').eq('legacy_ref', ref).maybeSingle();
    const p = post as { id: number; slug: string; status: string; space_id: number; site_id: SiteId } | null;
    if (!p || p.site_id !== site) return { kind: 'none' };
    const { data: sp } = await db.from('cm_spaces').select('slug, name').eq('id', p.space_id).maybeSingle();
    const s = sp as { slug: string; name: string } | null;
    if (!s) return { kind: 'none' };
    if (p.status === 'visible' || p.status === 'held') return { kind: 'redirect', to: postPath(s.slug, p.id, p.slug) };
    return { kind: 'gone', spaceSlug: s.slug, spaceName: s.name };
  } catch {
    return { kind: 'none' };
  }
}
