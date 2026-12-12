// SEO-2 R2-08 (owner, 2026-12-07, SEO-2A answers point 5): the hub's /credits lists the credited Commons group photos kpopquiz.org serves,
// because the hub shows them too (Hot right now and Surprise me on its home: groupPhotoOf of lib/site/hub/home-photo.ts). Each line is named
// as kpopquiz.org names it: the name of the group in the groups table, read here for the kpop site (forSite always acts on the hub build).
// Server only. One read of the served slugs only, cached one hour (hubCached, the last good value on a failure); fail closed to an empty map,
// so a failed read lists no line and never makes an error page.

import { servedGroupPhotoSlugs } from '@/lib/credits/group-photo-pictures';
import { hubCached } from '@/lib/site/hub/data/cache';
import { forSite } from '@/lib/site/scope';
import { createPublicReadClient } from '@/lib/supabase/server';

/** [slug, name] of the kpop groups among `slugs`. Throws on a read error, so the cache never keeps a failure. */
async function readKpopGroupNames(slugs: readonly string[]): Promise<[string, string][] | null> {
  const db = createPublicReadClient();
  const { data, error } = await forSite(db.from('groups').select('slug, name'), 'kpop').in('slug', [...slugs]);
  if (error) throw new Error(`kpop group names: ${String(error.message ?? 'read failed')}`);
  const rows = (data ?? []) as { slug: unknown; name: unknown }[];
  return rows
    .filter((r): r is { slug: string; name: string } => typeof r.slug === 'string' && typeof r.name === 'string' && r.name.trim() !== '')
    .map((r) => [r.slug, r.name] as [string, string]);
}

const cached = hubCached('credits-kpop-group-names', readKpopGroupNames);

/** The kpopquiz.org name of each group whose credited Commons photo is served, by slug; empty with no served photo or on any failure. */
export async function kpopGroupPhotoNames(): Promise<ReadonlyMap<string, string>> {
  const slugs = servedGroupPhotoSlugs();
  if (slugs.length === 0) return new Map();
  try {
    return new Map((await cached(slugs)) ?? []);
  } catch {
    return new Map();
  }
}
