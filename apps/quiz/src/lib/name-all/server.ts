// Name them all (V12 G6): the Supabase side. Server only.
//
// Reads:  groups (the row), idols (active members of the group, in `ord` order).
// Writes: name_all_member_results (migration 126, read as it is: one row per member
//         per finished round, group_id / member_name / found / round_id, no user
//         link). docs/pending-migrations/v12-g6-name-all.sql adds two nullable
//         columns (found_order, round_seconds) and name_all_round_stats().
// Until that file is applied: a round is stored in the shape of migration 126 and
// the result screen shows no community stat. Every call here is caught: a database
// blip never throws into the page or the route.

import { unstable_cache } from 'next/cache';

import { CACHE_TTL, GROUP_FACTS_TAG } from '@/lib/db/cache-policy';
import { forSite } from '@/lib/site/scope';
import { PUBLIC_READ_TIMEOUT_MS, createPublicReadClient, createServiceRoleClient } from '@/lib/supabase/server';

import { legacyRows, parseRawStats, publicStats, roundRows } from './round';
import { buildRoster, everyoneAdult } from './roster';
import { STAGE_NAMES_ONLY, hasStaticNameAllPage, isNameAllGroup, sourcedLineupSize } from './spellings';

import type { NameAllMember } from './match';
import type { NameAllStats } from './round';
import type { IdolRow } from './roster';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface NameAllGroup {
  id: number;
  slug: string;
  name: string;
  fandom: string | null;
}

export interface NameAllSet {
  group: NameAllGroup;
  members: NameAllMember[];
  /** KQ-FIX-1 P10: the table accepts stage names and their Hangul only; the page says so. */
  stageNamesOnly?: true;
  /** KQ-FIX-1 P10: a member is under 18 or has no known birth date, so no per-member stat (rulebook 6.2). */
  noMemberStats?: true;
}

/**
 * A read that ran out of time (the 8 s limit of the public client) is tried once more. The set is refreshed in the background when
 * its cache entry is old: a failure there keeps the old value, but it is logged and tried again on every next request.
 * The second try carries its own signal: inside a render, a read without one is shared with the first, failed one.
 */
async function twice<R extends { error: { message: string } | null }>(run: (signal: AbortSignal | null) => PromiseLike<R>): Promise<R> {
  const first = await run(null);
  return first.error && /abort|timeout|timed out/i.test(first.error.message) ? run(AbortSignal.timeout(PUBLIC_READ_TIMEOUT_MS)) : first;
}

async function readSet(slug: string): Promise<NameAllSet | null> {
  const db = createPublicReadClient();
  const { data: group, error: gErr } = await twice((signal) => {
    const q = forSite(db.from('groups').select('id, slug, name, fandom_name')).eq('slug', slug);
    return (signal ? q.abortSignal(signal) : q).maybeSingle();
  });
  // ISR fail-closed: an error must not be cached as "this group has no page".
  if (gErr) throw new Error(`name-all ${slug}: group read: ${gErr.message}`);
  if (!group) return null;
  const { data: idols, error: iErr } = await twice((signal) => {
    const q = db
      .from('idols')
      .select('name, name_romanized, name_hangul, ord, birth_date')
      .eq('group_id', group.id)
      .eq('active', true)
      .is('detached_at', null)
      .order('ord', { ascending: true })
      .order('id', { ascending: true });
    return signal ? q.abortSignal(signal) : q;
  });
  if (iErr) throw new Error(`name-all ${slug}: idols read: ${iErr.message}`);
  const rows = (idols ?? []) as (IdolRow & { birth_date?: string | null })[];
  const members = buildRoster(slug, rows);
  if (members.length < 2) return null;
  // KQ-FIX-1 P10: a group added from its sourced line-up shows only once the database holds exactly that many
  // active members (KQ-FIX-1-P10.sql), never "Name all 4 ILLIT members".
  const sourced = sourcedLineupSize(slug);
  if (sourced !== null && members.length !== sourced) return null;
  // The birth dates stay here: only this boolean leaves the function (and its cache).
  const adults = everyoneAdult(rows.map((r) => r.birth_date), new Date());
  const fandom = typeof group.fandom_name === 'string' && group.fandom_name.trim() ? group.fandom_name.trim() : null;
  return {
    group: { id: group.id as number, slug: group.slug as string, name: group.name as string, fandom },
    members,
    ...(STAGE_NAMES_ONLY.has(slug) ? { stageNamesOnly: true as const } : {}),
    ...(adults ? {} : { noMemberStats: true as const }),
  };
}

const cachedSet = unstable_cache(readSet, ['db:name-all:set:v2'], { revalidate: CACHE_TTL.catalog, tags: [GROUP_FACTS_TAG] });

/**
 * The group and its playable roster, or null when the group has no Name them all
 * page (not in NAME_ALL_GROUPS, unknown slug, or fewer than two active members).
 * Throws on a database error, so a blip is never cached as a 404.
 */
export async function getNameAllSet(slug: string): Promise<NameAllSet | null> {
  if (!isNameAllGroup(slug)) return null;
  return cachedSet(slug);
}

/**
 * KQ1-02: does the Name them all page of this group answer 200? Exactly the page's own test: getNameAllSet is not null (a group of
 * NAME_ALL_GROUPS with a row, at least two active members, and for a sourced group exactly its line-up). The older groups need no
 * read (their link is as it always was); a sourced group is read, and a failed read means no link (fail closed).
 */
export async function nameAllPageExists(slug: string): Promise<boolean> {
  if (!isNameAllGroup(slug)) return false;
  if (hasStaticNameAllPage(slug)) return true;
  try { return (await getNameAllSet(slug)) !== null; } catch { return false; }
}

/** The groups of `slugs` that have a Name them all page (see nameAllPageExists), in the given order. */
export async function nameAllPageSlugs(slugs: readonly string[]): Promise<string[]> {
  const ok = await Promise.all(slugs.map((s) => nameAllPageExists(s)));
  return slugs.filter((_, i) => ok[i]);
}

function service(): SupabaseClient | null {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try { return createServiceRoleClient(); } catch { return null; }
}

/** The aggregate, null while the function does not exist (SQL not applied). Any other failure THROWS, so it is not kept as "no stats". */
async function readStats(groupId: number): Promise<unknown> {
  const db = service();
  if (!db) return null;
  const { data, error } = await db.rpc('name_all_round_stats', { p_group_id: groupId });
  if (!error) return data;
  if (error.code === 'PGRST202' || error.code === '42883') return null;
  throw new Error(`name-all stats ${groupId}: ${error.message}`);
}

/** The newest row of the group's rounds ("" when there is none): the aggregate only changes with it (rows are inserted, never edited). */
async function readLastRow(groupId: number): Promise<string> {
  const db = service();
  if (!db) return '';
  const { data, error } = await db.from('name_all_member_results').select('id').eq('group_id', groupId).order('id', { ascending: false }).limit(1);
  if (error) throw new Error(`name-all last row ${groupId}: ${error.message}`);
  const id = ((data ?? []) as Array<{ id: number | string }>)[0]?.id;
  return id === undefined ? '' : String(id);
}

const cachedLastRow = unstable_cache(readLastRow, ['db:name-all:last-row:v1'], { revalidate: CACHE_TTL.slow, tags: ['name-all'] });

// COUTS-1: every CACHE_TTL.slow, one small read per group says whether a round was finished since; the aggregate (about 100 ms) runs only then.
async function cachedStats(groupId: number): Promise<unknown> {
  const last = await cachedLastRow(groupId);
  return unstable_cache(() => readStats(groupId), ['db:name-all:stats:v2', String(groupId), last], { revalidate: 7 * 86_400, tags: ['name-all'] })();
}

/** The published aggregates of a group, or null (SQL not applied, too few rounds, an error). */
export async function getNameAllStats(set: NameAllSet): Promise<NameAllStats | null> {
  try {
    const stats = publicStats(parseRawStats(await cachedStats(set.group.id)), set.members);
    // KQ-FIX-1 P10: "named first most often" is a per-member stat (rulebook 6.2).
    return stats && set.noMemberStats ? { ...stats, namedFirst: null } : stats;
  } catch { return null; }
}

export type SaveResult = 'saved' | 'saved_legacy' | 'failed';

/** True when an insert failed only because found_order / round_seconds do not exist yet. */
export function missingV12Columns(error: { code?: string | null; message?: string | null }): boolean {
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  return /found_order|round_seconds/.test(error.message ?? '');
}

/** Stores one finished round. Never throws. */
export async function saveRound(opts: { set: NameAllSet; found: readonly string[]; seconds: number; roundId: string; db?: SupabaseClient | null }): Promise<SaveResult> {
  const db = opts.db === undefined ? service() : opts.db;
  if (!db) return 'failed';
  const rows = roundRows({ groupId: opts.set.group.id, roundId: opts.roundId, roster: opts.set.members, found: opts.found, seconds: opts.seconds });
  try {
    const full = await db.from('name_all_member_results').insert(rows);
    if (!full.error) return 'saved';
    // PGRST204 / 42703: the two v12 columns are not there yet (pending SQL not applied).
    if (!missingV12Columns(full.error)) return 'failed';
    const legacy = await db.from('name_all_member_results').insert(legacyRows(rows));
    return legacy.error ? 'failed' : 'saved_legacy';
  } catch { return 'failed'; }
}
