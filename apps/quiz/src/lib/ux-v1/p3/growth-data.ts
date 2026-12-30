// G8 (V12): the server reads behind the v12 additions of the group hub. Called
// only when isUxV12() (components/group/ux-v1/hub-growth.tsx), so a v11-only
// render makes none of them. Reads only, public and cookie-free except the
// blindtest run count (bt_runs is closed to anon: service role, server only).
//
// Every read is SOFT: these blocks are additions, never the hub's locked SEO
// parts, so a failed read hides one line instead of failing the ISR render. A
// failure THROWS inside unstable_cache (never cached) and is caught outside.

import { unstable_cache } from 'next/cache';

import { isDeskAccount } from '@/lib/anime/desks';
import { CACHE_TTL, ownPageTags } from '@/lib/db/cache-policy';
import { pgList } from '@/lib/db/queries/profiles';
import { getTeamIds } from '@/lib/editorial/accounts';
import { getFansPicked } from '@/lib/duel/server';
import { isLiveOpen } from '@/lib/live/server';
import { getNameAllSet, getNameAllStats } from '@/lib/name-all/server';
import { prettyPath } from '@/lib/name-all/round';
import { isNameAllGroup } from '@/lib/name-all/spellings';
import { getMemberCounts, getWmaGroupSlugs } from '@/lib/personality/data';
import { whichPath } from '@/lib/personality/series';
import { MIN_RESULTS_FOR_SHARES } from '@/lib/personality/view';
import { playsPerQuiz } from '@/lib/plays/window-counts';
import { createPublicReadClient, createServiceRoleClient } from '@/lib/supabase/server';
import { isMissingTable } from '@/lib/ux-v1/p8/features';

import { NUDGE_DAYS, hubState, resultsTotal } from './growth';
import { isCategoryGroup } from './model';
import { SITE_ID } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';

import type { FansPickedResponse } from '@/lib/duel/types';
import type { WaysInput } from './growth';

async function soft<T>(run: () => Promise<T>, fallback: T, what: string): Promise<T> {
  try {
    return await run();
  } catch (err) {
    console.error(`[group-hub v12] ${what}:`, err instanceof Error ? err.message : err);
    return fallback;
  }
}

/** The ids of the group's published quizzes (a thin hub has a handful). */
const readPublishedIds = unstable_cache(
  async (groupId: number): Promise<string[]> => {
    const { data, error } = await createPublicReadClient().from('quizzes').select('id').eq('group_id', groupId).eq('status', 'published').limit(1000);
    if (error) throw new Error(`published quizzes: ${error.message}`);
    return ((data ?? []) as Array<{ id: string }>).map((r) => r.id);
  },
  ['v12:g8:hub-published-ids:v1'],
  { revalidate: CACHE_TTL.slow, tags: ownPageTags(['quizzes']) },
);

/** Plays of the group's published quizzes in the last NUDGE_DAYS days. COUTS-1: from the count shared by every page
 *  (lib/plays/window-counts.ts) instead of one exact count per hub over plays joined to quizzes. */
async function readRecentPlays(groupId: number): Promise<number> {
  const [ids, plays] = await Promise.all([readPublishedIds(groupId), playsPerQuiz(NUDGE_DAYS)]);
  return ids.reduce((sum, id) => sum + (plays.get(id) ?? 0), 0);
}

/** Finished real runs of the group blindtest (G1's bt_runs), or null while the
 *  table does not exist (SQL pending) or the server has no service key. */
const readBtPlays = unstable_cache(
  async (slug: string): Promise<number | null> => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
    const { count, error, status } = await forSite(createServiceRoleClient()
      .from('bt_runs')
      .select('id', { count: 'exact', head: true }))
      .eq('playlist', `group:${slug}`)
      .eq('is_test', false)
      .not('finished_at', 'is', null);
    if (error) {
      if (isMissingTable(error, status)) return null;
      throw new Error(`bt plays: ${error.message}`);
    }
    return count ?? null;
  },
  ['v12:g8:hub-bt-plays:v1'],
  { revalidate: CACHE_TTL.slow, tags: ['bt-runs'] },
);

export interface FirstCreator {
  username: string;
  href: string;
}

interface FirstRow {
  creator_id: string | null;
  profiles: { username: string | null; banned_at: string | null } | null;
}

/** The creator of the group's oldest published quiz (id kept server side only),
 *  leaving out the creators in `notIds` (editorial accounts) when given. */
async function readFirst(groupId: number, notIds: readonly string[] | null): Promise<{ id: string; username: string } | null> {
  let q = forSite(createPublicReadClient()
    .from('quizzes')
    .select('creator_id, profiles!quizzes_creator_id_fkey!inner(username, banned_at)'))
    .eq('status', 'published')
    .eq('group_id', groupId);
  if (notIds && notIds.length) q = q.not('creator_id', 'in', pgList(notIds));
  const { data, error } = await q.order('created_at', { ascending: true }).limit(1);
  if (error) throw new Error(`first creator: ${error.message}`);
  const row = ((data ?? []) as unknown as FirstRow[])[0];
  if (!row?.creator_id || !row.profiles?.username || row.profiles.banned_at) return null;
  return { id: row.creator_id, username: row.profiles.username };
}

const readFirstCreator = unstable_cache(
  async (groupId: number) => readFirst(groupId, null),
  ['v12:g8:hub-first-creator:v1'],
  { revalidate: CACHE_TTL.catalog, tags: ownPageTags(['quizzes']) },
);

/** V12 F5b: the first creator who is not an editorial account (the next one when the
 *  oldest quiz is theirs). Its own entry, keyed by the sorted team ids. */
const readFirstCreatorNotTeam = unstable_cache(
  async (groupId: number, teamIds: string[]) => readFirst(groupId, teamIds),
  ['v12:f5:hub-first-creator-not-team:v1'],
  { revalidate: CACHE_TTL.catalog, tags: ownPageTags(['quizzes']) },
);

export interface HubGrowthData {
  ways: WaysInput;
  /** Fans picked (G7): render the section only when `ranked`. */
  fansPicked: FansPickedResponse | null;
  /** Plays of the last 60 days (thin hub only), null when unknown. */
  recentPlays: number | null;
  /** Finished runs of the group blindtest (empty hub only), null when unknown. */
  btPlays: number | null;
  /** Who made the group's first quiz, skipping editorial accounts (the next
   *  creator then); null on an empty hub or when unknown. */
  firstCreator: FirstCreator | null;
}

/**
 * Everything the v12 hub blocks need, read in parallel. `published` and `songs`
 * are the hub's own fail-closed counts (never re-read here).
 */
export async function getHubGrowth(g: { id: number; slug: string; name: string }, published: number, songs: number): Promise<HubGrowthData> {
  const state = hubState(published);
  // Before the reads: the first-creator line skips editorial accounts (V12 F5b).
  const team = await getTeamIds();
  // A category (General K-pop) is not a group: no members to name or match, no song
  // ranking of its own (owner, 2026-10-06).
  const category = isCategoryGroup(g.slug);
  const [wmaSlugs, set, fansPicked, recentPlays, btPlays, first, live] = await Promise.all([
    category ? Promise.resolve([] as string[]) : getWmaGroupSlugs(),
    !category && isNameAllGroup(g.slug) ? soft(() => getNameAllSet(g.slug), null, 'name-all set') : Promise.resolve(null),
    category ? Promise.resolve(null) : soft<FansPickedResponse | null>(() => getFansPicked(g.slug), null, 'fans picked'),
    state === 'thin' ? soft<number | null>(() => readRecentPlays(g.id), null, 'recent plays') : Promise.resolve(null),
    state === 'empty' && songs > 0 ? soft<number | null>(() => readBtPlays(g.slug), null, 'bt plays') : Promise.resolve(null),
    state !== 'empty'
      ? soft(() => (team.size ? readFirstCreatorNotTeam(g.id, [...team].sort()) : readFirstCreator(g.id)), null, 'first creator')
      : Promise.resolve(null),
    // Play live only while the live mode is open (GET /api/live probe, fail closed: issue C2-002).
    isLiveOpen(),
  ]);
  const hasWma = wmaSlugs.includes(g.slug);
  const [stats, counts] = await Promise.all([
    set ? getNameAllStats(set) : Promise.resolve(null),
    hasWma ? getMemberCounts(g.id) : Promise.resolve(null),
  ]);
  const ranked = Boolean(fansPicked?.ranked && fansPicked.songs.length > 0);
  return {
    ways: {
      slug: g.slug,
      name: g.name,
      quizzes: published,
      songs,
      nameAll: set ? { href: prettyPath(g.slug), members: set.members.length, perfectPct: stats?.perfectPct ?? null } : null,
      // Anime build: the pretty URL of Which character are you (lane PERS). Kpop keeps /which-<group>-member-are-you.
      whichMember: hasWma ? { href: whichPath(SITE_ID, g.slug), results: resultsTotal(counts, MIN_RESULTS_FOR_SHARES) } : null,
      thisOrThat: ranked ? { votes: fansPicked?.votes ?? null } : null,
      live,
    },
    fansPicked: ranked ? fansPicked : null,
    recentPlays,
    btPlays,
    // An editorial pen name (oq_creator_NN) is never printed as a person's handle.
    firstCreator: first && !team.has(first.id) && !isDeskAccount(first.username) ? { username: first.username, href: `/u/${encodeURIComponent(first.username)}` } : null,
  };
}
