// COMMUNITY-1, lane C (CMC). Legacy routing (plan 3.2): `/community/thread/{id}` and `/community/blog/{id}` go to the imported post (a permanent
// redirect), or answer "gone" when the imported row was removed; a thread or blog that was never imported renders as today (the optional
// import C08 writes `legacy_ref = 'thread:{id}'` or `'blog:{id}'`). debate and challenge are never touched. Read through the public RPC
// `cm_legacy_post(p_ref)` (R-C-2: null when there is no such post or it is held). Fails open to "as today": a failed read never hides a live legacy page.

import { postPath } from '../slugs';

import { cmAnon } from './rpc';

import type { SiteId } from '@/lib/site/types';

export type LegacyResolution = { kind: 'redirect'; to: string } | { kind: 'gone'; spaceSlug: string; spaceName: string } | { kind: 'none' };

export function legacyRef(kind: 'thread' | 'blog', id: string): string | null {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? `${kind}:${id}` : null;
}

export async function resolveLegacy(site: SiteId, kind: 'thread' | 'blog', id: string): Promise<LegacyResolution> {
  const ref = legacyRef(kind, id);
  if (!ref) return { kind: 'none' };
  try {
    const found = await cmAnon().call('cm_legacy_post', { p_ref: ref });
    if (!found) return { kind: 'none' };
    if (found.status === 'visible') return { kind: 'redirect', to: postPath(found.space_slug, found.post_id, found.slug) };
    const spaces = await cmAnon().call('cm_list_spaces', { p_site: site });
    const sp = spaces.spaces.find((s) => s.slug === found.space_slug);
    return sp ? { kind: 'gone', spaceSlug: sp.slug, spaceName: sp.name } : { kind: 'none' };
  } catch {
    return { kind: 'none' };
  }
}
