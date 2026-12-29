// UX-1 T1: the server reads behind lib/search/group-match.ts, shared by /search, /api/search and /groups. Reads only, all
// cookie-free public reads, every one cached (one read per TTL, never one per search):
//   - the groups of the site with their published quiz counts (lib/ux-v1/p3/data.ts getGroupsIndex, the hub's counter,
//     rulebook 4.2), or the groups.quiz_count counter when that read fails;
//   - their fandom, generation and colours (lib/db/queries/groups.ts getAllGroups);
//   - the aliases of public.group_aliases (docs/pending-migrations/UX-1-T1-aliases.sql). Until the owner applies that file the
//     table is missing: the read gives no alias and the search works as it did, without an error.

import { unstable_cache } from 'next/cache';

import { CACHE_TTL } from '@/lib/db/cache-policy';
import { getAllGroups } from '@/lib/db/queries/groups';
import { isNextInternalError } from '@/lib/error-handling';
import { generationShort, groupGeneration } from '@/lib/generations/generations';
import { createPublicReadClient } from '@/lib/supabase/server';
import { groupPhotoUrl } from '@/lib/ux-v1/a0/group-photos';
import { getGroupsIndex } from '@/lib/ux-v1/p3/data';
import { CATCH_ALL_SLUG, isHiddenGroup, realFandomName } from '@/lib/ux-v1/p3/model';

import type { AliasKind, GroupAlias, MatchableGroup } from './group-match';
import type { Group } from '@/lib/db/types';
import type { IndexGroup } from '@/lib/ux-v1/p3/model';

export interface SearchGroup extends MatchableGroup {
  id: number;
  slug: string;
  name: string;
  quizzes: number;
  plays: number;
  photo: string | null;
  fandom: string | null;
  /** "3rd gen" style, or null when none is recorded. */
  generation: string | null;
  color: string;
  textColor: string;
  logoUrl: string | null;
  aliases: GroupAlias[];
}

const KINDS: ReadonlySet<string> = new Set<AliasKind>(['abbr', 'romanization', 'hangul', 'fandom']);

/** PostgREST and Postgres codes of a table that does not exist yet (the SQL file not applied). */
export function isMissingTable(err: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!err) return false;
  return err.code === 'PGRST205' || err.code === '42P01' || /does not exist|could not find the table/i.test(err.message ?? '');
}

/** Every alias row, by group id. A missing table gives none (cached like any answer); another error is thrown, so it is never cached. */
export const getGroupAliases = unstable_cache(
  async (): Promise<Record<number, GroupAlias[]>> => {
    const { data, error } = await createPublicReadClient().from('group_aliases').select('group_id, alias, kind').limit(5000);
    if (error) {
      if (isMissingTable(error)) return {};
      throw new Error(`group aliases: ${error.message}`);
    }
    const out: Record<number, GroupAlias[]> = {};
    for (const r of (data ?? []) as Array<{ group_id: number; alias: string; kind: string }>) {
      if (typeof r.alias !== 'string' || !r.alias.trim() || !KINDS.has(r.kind)) continue;
      (out[r.group_id] ??= []).push({ alias: r.alias.trim(), kind: r.kind as AliasKind });
    }
    return out;
  },
  ['db:search:group-aliases:v1'],
  { revalidate: CACHE_TTL.slow, tags: ['groups', 'group-aliases'] },
);

async function soft<T>(run: () => Promise<T>, fallback: T, label: string): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (isNextInternalError(err)) throw err;
    console.error(`[group-search] ${label} failed:`, err);
    return fallback;
  }
}

/** "3rd gen" from the generations file, else groups.generation ("3rd Gen" -> "3rd gen"). */
function genOf(g: Group): string | null {
  const rec = groupGeneration(g.slug);
  const label = rec ? (rec.label ? generationShort(rec.label) : null) : (g.generation ?? null);
  return label ? label.replace(/\bGen\b/, 'gen') : null;
}

/** Join of the three reads. Pure, for the tests. */
export function joinSearchGroups(rows: readonly Group[], index: readonly IndexGroup[] | null, aliases: Record<number, GroupAlias[]>): SearchGroup[] {
  const bySlug = new Map((index ?? []).map((x) => [x.slug, x]));
  return rows
    .filter((g) => g.slug !== CATCH_ALL_SLUG && !isHiddenGroup(g.slug))
    .flatMap((g): SearchGroup[] => {
      const x = bySlug.get(g.slug);
      // With the index read, a group it does not list is not a visible group; without it, the counter stands in.
      if (index && !x) return [];
      return [{
        id: g.id,
        slug: g.slug,
        name: g.name,
        quizzes: x ? x.quizzes : Math.max(0, g.quiz_count ?? 0),
        plays: x ? x.plays : 0,
        photo: x ? x.photo : groupPhotoUrl(g.slug),
        fandom: realFandomName(g.fandom_name),
        generation: genOf(g),
        color: g.display_color,
        textColor: g.text_color,
        logoUrl: g.logo_url ?? null,
        aliases: aliases[g.id] ?? [],
      }];
    });
}

/** The groups a search reads, with their aliases. Never throws: a failed groups read gives no group (the quizzes still match). */
export async function getSearchGroups(): Promise<SearchGroup[]> {
  const [rows, index, aliases] = await Promise.all([
    soft(() => getAllGroups(), [] as Group[], 'groups'),
    soft<IndexGroup[] | null>(() => getGroupsIndex(), null, 'groups index'),
    soft(() => getGroupAliases(), {} as Record<number, GroupAlias[]>, 'aliases'),
  ]);
  return joinSearchGroups(rows, index, aliases);
}
