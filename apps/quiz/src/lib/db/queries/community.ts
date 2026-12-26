import { unstable_cache } from 'next/cache';

import { createPublicReadClient } from '@/lib/supabase/server';
import { CACHE_TTL } from '@/lib/db/cache-policy';
import { pgList, teamIdsToExclude } from '@/lib/db/queries/profiles';
import { rpcFandomWar, warCacheKey } from '@/lib/editorial/surfaces/war';
import { forSite, siteScoped } from '@/lib/site/scope';
import { isHiddenBadge } from '@/lib/badges/hidden';

import type { PersonCardData } from '@/components/profile/person-card';

// Community hub data (Workstream M, M1.21). All public reads via the cookie-free
// client so /leaderboard stays static/ISR. NANO-cheap: the rising signal is one
// index-backed aggregate + one profiles IN read; the rest are small reads.

const PROFILE_COLS = 'id, username, display_name, avatar_url, avatar_bg, avatar_text, xp, follower_count, name_accent, name_font, bias, pinned_badge_id, avatar_kind, avatar_ref';

interface ProfileRow {
  id: string; username: string; display_name: string | null;
  avatar_url: string | null; avatar_bg: string; avatar_text: string;
  xp: number; follower_count: number;
  name_accent: string | null; name_font: string | null; bias: string | null;
  pinned_badge_id: string | null; avatar_kind: string | null; avatar_ref: string | null;
}

function toPerson(p: ProfileRow): PersonCardData {
  return {
    username: p.username, displayName: p.display_name,
    avatarUrl: p.avatar_url, avatarBg: p.avatar_bg, avatarText: p.avatar_text,
    xp: p.xp ?? 0, followerCount: p.follower_count ?? 0,
    nameAccent: p.name_accent, nameFont: p.name_font, bias: p.bias,
    pinnedBadgeId: p.pinned_badge_id,
    avatarKind: (p.avatar_kind as PersonCardData['avatarKind']) ?? 'photo', avatarRef: p.avatar_ref,
  };
}

// Rising creators: most new followers in the last 7 days (mig 097 aggregate over
// the follows(followed_id, created_at) index), hydrated with one IN read.
export async function getRisingCreators(limit = 8): Promise<Array<{ person: PersonCardData; newFollowers: number }>> {
  const db = createPublicReadClient();
  const team = await teamIdsToExclude();
  const { data: agg, error } = await db.rpc('get_rising_creators', { p_days: 7, p_limit: team ? limit + team.length : limit });
  if (error) throw new Error(`rising creators: ${error.message}`);
  let rows = (agg ?? []) as Array<{ followed_id: string; new_followers: number }>;
  if (team) rows = rows.filter((r) => !team.includes(r.followed_id)).slice(0, limit);
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.followed_id);
  const { data: profs } = await db.from('profiles').select(PROFILE_COLS).in('id', ids);
  const byId = new Map(((profs ?? []) as ProfileRow[]).map((p) => [p.id, p]));

  return rows
    .map((r) => { const p = byId.get(r.followed_id); return p ? { person: toPerson(p), newFollowers: Number(r.new_followers) } : null; })
    .filter((x): x is { person: PersonCardData; newFollowers: number } => x !== null);
}

// Active fans of a group: by per-group plays in player_group_mastery (cheap,
// group-filtered), hydrated with one IN read. Accuracy is shown, not a rank.
// FREE-VIABILITY: cached at the stats TTL (1h). Used by the community page and by
// getGroupFanKnowledge; a mastery-derived leaderboard tolerates ~1h staleness.
export const getActiveFansByGroup = unstable_cache(
  fetchActiveFansByGroup,
  ['db:community:getActiveFansByGroup:v1'],
  { revalidate: CACHE_TTL.slow, tags: ['community'] },
);

async function fetchActiveFansByGroup(groupSlug: string, limit = 8): Promise<Array<{ person: PersonCardData; accuracy: number }>> {
  const db = createPublicReadClient();
  const { data: g, error: gErr } = await forSite(db.from('groups').select('id')).eq('slug', groupSlug).maybeSingle();
  // A failed read throws: an empty list is never cached for hours as "no fans".
  if (gErr) throw new Error(`active fans ${groupSlug}: ${gErr.message}`);
  if (!g) return [];

  const team = await teamIdsToExclude();
  let mq = db
    .from('player_group_mastery')
    .select('player_id, songs_played, songs_correct')
    .eq('group_id', (g as { id: number }).id)
    .gt('songs_played', 0)
    .order('songs_played', { ascending: false })
    .limit(limit);
  if (team) mq = mq.not('player_id', 'in', pgList(team));
  const { data: mastery, error: mErr } = await mq;
  if (mErr) throw new Error(`active fans ${groupSlug}: ${mErr.message}`);
  const rows = (mastery ?? []) as Array<{ player_id: string; songs_played: number; songs_correct: number }>;
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.player_id);
  const { data: profs } = await db.from('profiles').select(PROFILE_COLS).in('id', ids);
  const byId = new Map(((profs ?? []) as ProfileRow[]).map((p) => [p.id, p]));

  return rows
    .map((r) => {
      const p = byId.get(r.player_id);
      if (!p) return null;
      const acc = r.songs_played > 0 ? r.songs_correct / r.songs_played : 0;
      return { person: toPerson(p), accuracy: acc };
    })
    .filter((x): x is { person: PersonCardData; accuracy: number } => x !== null);
}

// Per-quiz hall of fame (M1.19): top scorers for ONE quiz, best per player,
// highest score then fastest time. Index-backed by idx_plays_quiz_score (mig 098).
// Anonymous scorers (no player_id) surface as person=null ("someone", no link).
export interface HallOfFameEntry { person: PersonCardData | null; score: number; total: number; timeSeconds: number | null }

interface PlayRow {
  score: number; total_questions: number; time_taken_seconds: number | null; player_id: string | null;
  profiles: ProfileRow | null;
}

// FREE-VIABILITY: per-quiz Hall of Fame (plays + profiles read) rendered on every
// /q page. Cached at the stats TTL (1h); the personal-rank row is a client island.
export const getQuizHallOfFame = unstable_cache(
  fetchQuizHallOfFame,
  ['db:community:getQuizHallOfFame:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['plays'] },
);

async function fetchQuizHallOfFame(quizId: string, limit = 10): Promise<HallOfFameEntry[]> {
  const db = createPublicReadClient();
  const team = await teamIdsToExclude();
  const { data } = await db
    .from('plays')
    .select(`score, total_questions, time_taken_seconds, player_id, profiles(${PROFILE_COLS})`)
    .eq('quiz_id', quizId)
    .order('score', { ascending: false })
    .order('time_taken_seconds', { ascending: true, nullsFirst: false })
    .limit(40);

  const rows = (data ?? []) as unknown as PlayRow[];
  const seenPlayers = new Set<string>();
  const out: HallOfFameEntry[] = [];
  for (const r of rows) {
    if (r.player_id) {
      if (team?.includes(r.player_id)) continue; // v12: editorial accounts are not on the board
      if (seenPlayers.has(r.player_id)) continue; // best per player (rows are score-desc)
      seenPlayers.add(r.player_id);
    }
    const p = r.profiles;
    out.push({
      person: p ? toPerson(p) : null,
      score: r.score,
      total: r.total_questions,
      timeSeconds: r.time_taken_seconds,
    });
    if (out.length >= limit) break;
  }
  return out;
}

// Collective stats from the small groups table (one read, ~tens of rows). Cheap.
export async function getCommunityStats(): Promise<{ totalPlays: number; totalQuizzes: number; groups: number }> {
  const db = createPublicReadClient();
  const { data } = await forSite(db.from('groups').select('total_plays, quiz_count'));
  const rows = (data ?? []) as Array<{ total_plays: number; quiz_count: number }>;
  return {
    totalPlays: rows.reduce((s, r) => s + (r.total_plays ?? 0), 0),
    totalQuizzes: rows.reduce((s, r) => s + (r.quiz_count ?? 0), 0),
    groups: rows.length,
  };
}

// ============================================================
// Community page v2 (F2a). All reads go through the cookie-free public client
// so /leaderboard stays static/ISR. The two heavy folds (war map, today) are
// RPCs from mig 107 so Postgres returns tens of rows instead of shipping
// thousands of play rows here.
// ============================================================

export interface TodayStats {
  playsToday: number;
  quizzesToday: number;
  mastersToday: number;
  hotGroup: { slug: string; name: string; logoUrl: string | null } | null;
}

// FREE-VIABILITY: the community "today" counters (the get_today_stats RPC reads
// plays). It rendered per community-page request; cached at the stats TTL (1h) so
// the counters come from the data cache, not a per-render plays aggregate.
// Keyed by the UTC day (COUTS-1): the entry of 23:30 is not "today" at 00:05. A failed read throws, so zeros are never cached for an hour.
export const getTodayStats = (): Promise<TodayStats> => cachedTodayStats(new Date().toISOString().slice(0, 10));

const cachedTodayStats = unstable_cache(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the day is the cache key; the function reads the database's current day
  async (_day: string): Promise<TodayStats> => {
    const db = createPublicReadClient();
    const { data, error } = await db.rpc('get_today_stats');
    if (error) throw new Error(`today stats: ${error.message}`);
    const row = ((data ?? []) as Array<{
      plays_today: number; quizzes_today: number; masters_today: number;
      hot_group_slug: string | null; hot_group_name: string | null; hot_group_logo: string | null;
    }>)[0];
    if (!row) return { playsToday: 0, quizzesToday: 0, mastersToday: 0, hotGroup: null };
    let hotGroup = row.hot_group_slug && row.hot_group_name
      ? { slug: row.hot_group_slug, name: row.hot_group_name, logoUrl: row.hot_group_logo }
      : null;
    // The RPC folds every site's plays: with the site scope on, a hottest group of another site is not shown (no query with it off).
    if (hotGroup && siteScoped()) {
      const own = await forSite(db.from('groups').select('slug')).eq('slug', hotGroup.slug).maybeSingle();
      if (own.error || !own.data) hotGroup = null;
    }
    return {
      playsToday: Number(row.plays_today ?? 0),
      quizzesToday: Number(row.quizzes_today ?? 0),
      mastersToday: Number(row.masters_today ?? 0),
      hotGroup,
    };
  },
  ['db:community:getTodayStats:v1'],
  { revalidate: CACHE_TTL.stats, tags: ['plays'] },
);

export interface WarMapEntry {
  slug: string;
  name: string;
  logoUrl: string | null;
  color: string;
  plays: number;
  fans: number;
  /** Generation label ("3rd Gen") or null for groups mig 089 left unbucketed. */
  generation: string | null;
  /** Percent change vs the previous 7 days. null when there is no prior week to compare. */
  delta: number | null;
}

// The cross-group catch-all bucket, not a real fandom, so it is excluded from
// the war map (a fandom cannot "win" the week over the misc pile).
const NON_FANDOM_SLUGS = new Set(['general-kpop']);

// FREE-VIABILITY: the single biggest shared read. getGroupWarRank calls this with
// the SAME arg (90) on EVERY one of the ~87 group hubs, so before caching the war
// map RPC + a groups read ran once PER HUB render across the crawl wave. Cached at
// the stats TTL (1h) and keyed by `limit`, so all 87 hubs plus the community page
// now share ONE entry: one RPC per hour instead of ~87 per revalidation wave.
export const getFandomWarMap = unstable_cache(
  fetchFandomWarMap,
  // V12 F5b: flag off, the same key; flag on, its own entry (editorial plays left out).
  warCacheKey(['db:community:getFandomWarMap:v1']),
  { revalidate: CACHE_TTL.slow, tags: ['community'] },
);

async function fetchFandomWarMap(limit = 30): Promise<WarMapEntry[]> {
  const db = createPublicReadClient();
  // Over-fetch so excluding the general bucket still leaves a full board of real
  // groups rather than 29.
  // V12 F5b: with the flag off this is today's get_fandom_war_map call, exactly.
  const { data, error } = await rpcFandomWar(db, limit + NON_FANDOM_SLUGS.size);
  // A failed read throws, so an empty board is never cached for hours (every caller has its fallback).
  if (error) throw new Error(`fandom war map: ${error.message}`);
  const rows = ((data ?? []) as Array<{
    name: string; slug: string; logo_url: string | null; display_color: string;
    plays_week: number; fans_week: number; plays_prev: number;
  }>)
    .filter((r) => !NON_FANDOM_SLUGS.has(r.slug))
    .slice(0, limit);

  // generation lives on groups (mig 089) and is not returned by the 107 RPC, so
  // one small IN read (<= 30 slugs, indexed) merges it in rather than forcing a
  // migration 108 to re-declare the function. Cheap: tens of rows.
  const genBySlug = new Map<string, string | null>();
  if (rows.length > 0) {
    const { data: gens } = await forSite(db
      .from('groups')
      .select('slug, generation'))
      .in('slug', rows.map((r) => r.slug));
    for (const g of (gens ?? []) as Array<{ slug: string; generation: string | null }>) {
      genBySlug.set(g.slug, g.generation);
    }
  }

  return rows.map((r) => {
    const week = Number(r.plays_week ?? 0);
    const prev = Number(r.plays_prev ?? 0);
    return {
      slug: r.slug,
      name: r.name,
      logoUrl: r.logo_url,
      color: r.display_color,
      plays: week,
      fans: Number(r.fans_week ?? 0),
      generation: genBySlug.get(r.slug) ?? null,
      // A group with no plays last week has no honest percentage to show: going
      // from 0 to anything is not "+infinity%", so the UI shows "new" instead.
      delta: prev > 0 ? Math.round(((week - prev) / prev) * 100) : null,
    };
  });
}

export interface FeedEvent {
  id: number;
  type: string;
  person: PersonCardData | null;
  displayName: string;
  phrase: string;
  href: string | null;
  ago: string;
  /** F2b B7 - baked cheer count for this event (the viewer's own tap goes live). */
  cheerCount: number;
}

/** Coarse, server-rendered age. Honest at revalidate 300 and keeps the section static. */
function coarseAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return 'just now';
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function ellipsize(s: string, max = 32): string {
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}...` : s;
}

interface FeedRow {
  id: number; event_type: string; user_id: string | null; display_name: string;
  group_slug: string | null; payload: Record<string, unknown>; created_at: string;
}

/** The gate of the pages (MIN_LIVE of happening-now.tsx and lib/ux-v1/p9/data.ts). */
const RECENT_ENOUGH = 4;

/**
 * The Happening now feed: the full version of the one-line home ticker, same
 * activity_events table, zero new writes.
 *
 * recentCount stops at RECENT_ENOUGH (COUTS-1): the gate only asks "4 or more?", and the
 * exact count of 48 hours of events read thousands of rows for it.
 *
 * Returns { events, recentCount } so the page can apply the liveness gate
 * without a second query: below 4 events in 48h the section renders its quiet
 * state instead of padding with filler.
 */
export async function getHappeningNow(limit = 12): Promise<{ events: FeedEvent[]; recentCount: number }> {
  const db = createPublicReadClient();
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const team = await teamIdsToExclude();
  let recentQ = forSite(db.from('activity_events').select('id')).gte('created_at', since);
  // v12: an editorial account's events are not fan activity (anonymous rows stay).
  if (team) recentQ = recentQ.or(`user_id.is.null,user_id.not.in.${pgList(team)}`);

  const [{ data: rows }, { data: groups }, { data: recent }] = await Promise.all([
    forSite(db.from('activity_events')
      .select('id, event_type, user_id, display_name, group_slug, payload, created_at'))
      .order('created_at', { ascending: false })
      // Over-fetch well past `limit`: the newest rows are frequently one player
      // on a duel spree, so reaching further back is what actually produces a
      // feed with more than two faces in it.
      .limit(400),
    forSite(db.from('groups').select('slug, name')),
    recentQ.order('created_at', { ascending: false }).limit(RECENT_ENOUGH),
  ]);

  // activity_events.user_id references auth.users, NOT profiles, so PostgREST
  // cannot infer that relationship and an embedded profiles(...) select comes
  // back empty rather than erroring. One IN read instead, same as
  // getRisingCreators. This was silently returning zero events with 1400+ rows
  // sitting in the table.
  let feedRows = (rows ?? []) as unknown as FeedRow[];
  if (team) feedRows = feedRows.filter((r) => !r.user_id || !team.includes(r.user_id));
  const userIds = [...new Set(feedRows.map((r) => r.user_id).filter((x): x is string => Boolean(x)))];
  const profById = new Map<string, ProfileRow>();
  if (userIds.length > 0) {
    const { data: profs } = await db.from('profiles').select(PROFILE_COLS).in('id', userIds);
    for (const p of (profs ?? []) as ProfileRow[]) profById.set(p.id, p);
  }

  const nameBySlug = new Map<string, string>();
  for (const g of (groups ?? []) as Array<{ slug: string; name: string }>) nameBySlug.set(g.slug, g.name);
  const gname = (slug: string | null): string => (slug ? nameBySlug.get(slug) ?? 'K-pop' : 'K-pop');
  const groupHref = (slug: string | null): string | null => (slug ? `/${slug}-quiz` : null);

  const events: FeedEvent[] = [];
  // At most MAX_PER_PERSON rows per person. The raw table is honest but
  // repetitive: one voter emits a dozen duel_voted rows in a minute, so an
  // undeduped feed is the same sentence twelve times and a busy community reads
  // as broken. Capping per PERSON rather than per person+type matters, because
  // the spree is all one type: keying on both collapsed the feed to two rows.
  // Nothing is invented here, only collapsed.
  // Two caps, because one is not enough against real data:
  //   - never the same person doing the same thing twice (the identical
  //     sentence repeated is what reads as a rendering bug)
  //   - at most 2 rows per person overall, so one active player cannot own the
  //     feed even across different actions
  const MAX_PER_PERSON = 2;
  const perPerson = new Map<string, number>();
  const seenPersonType = new Set<string>();
  for (const r of feedRows) {
    if (events.length >= limit) break;
    const who = r.user_id ?? r.display_name;
    const used = perPerson.get(who) ?? 0;
    if (used >= MAX_PER_PERSON) continue;
    const ptKey = `${who}:${r.event_type}`;
    if (seenPersonType.has(ptKey)) continue;
    const p = r.payload ?? {};
    const score = typeof p.score === 'number' ? p.score : null;
    const total = typeof p.total === 'number' ? p.total : null;
    const streak = typeof p.streak === 'number' ? p.streak : null;
    const title = typeof p.title === 'string' ? p.title : null;
    const slug = typeof p.slug === 'string' ? p.slug : null;
    const g = gname(r.group_slug);

    let phrase: string | null = null;
    let href: string | null = null;

    switch (r.event_type) {
      case 'quiz_created':
        phrase = title ? `made a new quiz: ${ellipsize(title)}` : `made a new ${g} quiz`;
        href = slug ? `/q/${slug}` : groupHref(r.group_slug);
        break;
      case 'group_mastered':
        phrase = `mastered ${g}`;
        href = groupHref(r.group_slug);
        break;
      case 'perfect_score':
        phrase = total !== null ? `scored a perfect ${total}/${total}` : `aced a ${g} quiz`;
        href = groupHref(r.group_slug);
        break;
      case 'quiz_completed':
        phrase = score !== null && total !== null ? `scored ${score}/${total} on a ${g} quiz` : `played a ${g} quiz`;
        href = groupHref(r.group_slug);
        break;
      case 'blindtest_played':
        phrase = score !== null && total !== null ? `got ${score}/${total} on the blind test` : 'played the blind test';
        href = '/blindtest';
        break;
      // REFONTE P1: the duel + battle features were removed. Historical events may
      // still surface in the feed, so they now point at the fan's group hub (a kept
      // surface) instead of the dead /games routes.
      case 'duel_voted':
        phrase = 'voted in a duel';
        href = groupHref(r.group_slug);
        break;
      case 'battle_won':
        phrase = 'won a battle';
        href = groupHref(r.group_slug);
        break;
      case 'streak_milestone':
        phrase = streak !== null ? `hit a ${streak}-day streak` : 'kept a streak going';
        href = null; // nothing meaningful to open
        break;
      default:
        phrase = null;
    }
    if (!phrase) continue;
    perPerson.set(who, used + 1);
    seenPersonType.add(ptKey);

    events.push({
      id: r.id,
      type: r.event_type,
      // Anonymous events carry no identity: no PersonCard, no fake avatar.
      person: r.user_id ? (profById.get(r.user_id) ? toPerson(profById.get(r.user_id)!) : null) : null,
      displayName: r.display_name,
      phrase,
      href,
      ago: coarseAgo(r.created_at),
      cheerCount: 0,
    });
  }

  // Bake cheer counts for the shown events. activity_cheers has public SELECT
  // (mig 108), so the cookie-free client can read it. One IN read, counted here.
  if (events.length > 0) {
    const ids = events.map((e) => e.id);
    const { data: cheers } = await db.from('activity_cheers').select('event_id').in('event_id', ids);
    const byEvent = new Map<number, number>();
    for (const c of (cheers ?? []) as Array<{ event_id: number }>) {
      byEvent.set(c.event_id, (byEvent.get(c.event_id) ?? 0) + 1);
    }
    for (const e of events) e.cheerCount = byEvent.get(e.id) ?? 0;
  }

  return { events, recentCount: recent?.length ?? 0 };
}

export interface BadgeEarn {
  badgeId: string;
  badgeName: string;
  icon: string | null;
  person: PersonCardData;
  ago: string;
}

/**
 * Latest badge earns for Badge watch. Bounded to the last 30 days so the shelf
 * reflects recent life rather than the mig 104 founding_fan backfill, which
 * stamped every existing account at once and would otherwise fill the row.
 */
export async function getLatestBadgeEarns(limit = 6): Promise<BadgeEarn[]> {
  const db = createPublicReadClient();
  const since = new Date(Date.now() - 30 * 24 * 3600_000).toISOString();

  const seenBadge = new Set<string>();
  const team = await teamIdsToExclude();
  let bq = db
    .from('user_badges')
    .select(`badge_id, earned_at, badge_definitions(id, name, icon), profiles(${PROFILE_COLS})`)
    .gte('earned_at', since)
    // founding_fan was granted to every existing account at once by the mig 104
    // backfill and can never be earned again. Without this the shelf is six
    // identical coins stamped the same minute, which reads as a bug, not as
    // community life.
    .neq('badge_id', 'founding_fan')
    .order('earned_at', { ascending: false })
    // Over-fetch then keep one earn per badge type: the mig 104 retro-grants
    // stamped whole tiers in the same minute, so an undeduped shelf is the same
    // coin four times.
    .limit(limit * 8);
  if (team) bq = bq.not('user_id', 'in', pgList(team));
  const { data } = await bq;

  return ((data ?? []) as unknown as Array<{
    badge_id: string; earned_at: string;
    badge_definitions: { id: string; name: string; icon: string | null } | null;
    profiles: ProfileRow | null;
  }>)
    .filter((r) => r.profiles && r.badge_definitions)
    // The retired photocard badges are never announced (lib/badges/hidden.ts).
    .filter((r) => !isHiddenBadge(r.badge_id))
    .filter((r) => {
      if (seenBadge.has(r.badge_id)) return false;
      seenBadge.add(r.badge_id);
      return true;
    })
    .slice(0, limit)
    .map((r) => ({
      badgeId: r.badge_id,
      badgeName: r.badge_definitions!.name,
      icon: r.badge_definitions!.icon,
      person: toPerson(r.profiles!),
      ago: coarseAgo(r.earned_at),
    }));
}

// ============================================================
// F2b B4 - Community picks (the comments wall). Latest quiz comments site-wide,
// baked at ISR. Author flair via an IN read (user_id references auth.users, not
// embeddable); the quiz title/slug embed directly.
// ============================================================

export interface CommunityComment {
  id: string;
  quizId: string;
  quizTitle: string;
  quizSlug: string;
  content: string;
  score: number | null;
  total: number | null;
  person: PersonCardData;
  ago: string;
}

interface CommentRow {
  id: string; quiz_id: string; user_id: string; content: string;
  score: number | null; total: number | null; created_at: string;
  quizzes: { title: string; slug: string } | null;
}

export async function getCommunityComments(limit = 8): Promise<CommunityComment[]> {
  const db = createPublicReadClient();
  // Over-fetch so the < 3 char filter still leaves a full wall.
  const team = await teamIdsToExclude();
  let cq = db
    .from('quiz_comments')
    .select('id, quiz_id, user_id, content, score, total, created_at, quizzes(title, slug)')
    .order('created_at', { ascending: false })
    .limit(limit * 3);
  if (team) cq = cq.not('user_id', 'in', pgList(team));
  const { data } = await cq;

  const rows = ((data ?? []) as unknown as CommentRow[])
    .filter((r) => r.quizzes && r.content && r.content.trim().length >= 3)
    .slice(0, limit);

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const profById = new Map<string, ProfileRow>();
  if (userIds.length > 0) {
    const { data: profs } = await db.from('profiles').select(PROFILE_COLS).in('id', userIds);
    for (const p of (profs ?? []) as ProfileRow[]) profById.set(p.id, p);
  }

  return rows
    .map((r): CommunityComment | null => {
      const p = profById.get(r.user_id);
      if (!p) return null;
      return {
        id: r.id,
        quizId: r.quiz_id,
        quizTitle: r.quizzes!.title,
        quizSlug: r.quizzes!.slug,
        content: r.content.trim(),
        score: r.score,
        total: r.total,
        person: toPerson(p),
        ago: coarseAgo(r.created_at),
      };
    })
    .filter((c): c is CommunityComment => c !== null);
}

// REFONTE P1: getHotMatchups (this-week duel matchups, read from the killed
// duel_questions / duel_votes tables) was removed with the this-or-that / rankings
// feature. Its only consumers were community-content.tsx and stats/page.tsx, both
// unpicked.
