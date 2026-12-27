// V12 G5: server reads for the personality pages. Cookie-free public reads (the
// anon key, RLS applies), so the pages stay ISR. Server only.
//
// Existing tables, read as they are (migration 118, never altered by this run):
//   personality_questions (ord, question, options jsonb, active)
//   personality_profiles  (group_id, member_name, member_slug, axes jsonb, ord, active)
//   personality_results   (group_id, member_name, user_id, created_at, result_day)
//   get_personality_counts(p_group_id, p_since): member_name + count, never rows
//
// Every read is caught: a database blip gives a 404 or hides the numbers, it never
// throws into a page (ISR fail-closed). A cached reader throws on an error so that
// a failed read is not stored.

import { unstable_cache } from 'next/cache';

import { CACHE_TTL, GROUP_FACTS_TAG } from '@/lib/db/cache-policy';
import { SITE_ID } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';
import { createPublicReadClient } from '@/lib/supabase/server';
import { isCategoryGroup, realFandomName } from '@/lib/ux-v1/p3/model';

import { BRIDGE_RESULT_KEY, BRIDGE_SLUGS } from './bridge';
import { isGroupSlug, parseCounts, parseProfiles, parseQuestions, parseSeriesProfiles, questionBand, QUESTION_BAND, SERIES_MIN_PROFILES } from './parse';
import { currentProfiles } from './rosters';

import type { AxisQuestion } from './engine';
import type { SeriesProfile, WmaProfile } from './parse';

export interface PersonalityGroup {
  id: number;
  slug: string;
  name: string;
  /** Real fandom name, or null. */
  fandom: string | null;
}

/** Saved results per member name, and when they were read (ISO date-time). */
export interface DatedCounts {
  counts: Record<string, number>;
  asOf: string;
}

export interface WmaData {
  group: PersonalityGroup;
  questions: AxisQuestion[];
  profiles: WmaProfile[];
}

/** A "profile set" is at least two members: with one there is nothing to find out. */
export const MIN_PROFILES = 2;

/** Which character are you (anime build): the same data with the profile text and the character's role. */
export interface SeriesWmaData extends WmaData {
  profiles: SeriesProfile[];
}

function hasDbEnv(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

async function soft<T>(read: () => Promise<T>, fallback: T, what: string): Promise<T> {
  if (!hasDbEnv()) return fallback;
  try {
    return await read();
  } catch (err) {
    console.error(`[personality] ${what} failed:`, err instanceof Error ? err.message : 'unknown error');
    return fallback;
  }
}

function toGroup(row: unknown): PersonalityGroup | null {
  const r = row as { id?: unknown; slug?: unknown; name?: unknown; fandom_name?: unknown } | null;
  if (!r || typeof r.id !== 'number' || typeof r.slug !== 'string' || typeof r.name !== 'string') return null;
  return { id: r.id, slug: r.slug, name: r.name, fandom: realFandomName(typeof r.fandom_name === 'string' ? r.fandom_name : null) };
}

const readQuestions = unstable_cache(async (): Promise<AxisQuestion[]> => {
  const db = createPublicReadClient();
  const { data, error } = await db.from('personality_questions').select('ord, question, options').eq('active', true).order('ord').limit(100);
  if (error) throw new Error(error.message);
  return parseQuestions(data);
}, ['v12:g5:questions:v1'], { revalidate: CACHE_TTL.catalog, tags: ['personality'] });

const readGroupProfiles = unstable_cache(async (slug: string): Promise<{ group: PersonalityGroup; profiles: WmaProfile[] } | null> => {
  const db = createPublicReadClient();
  const g = await forSite(db.from('groups').select('id, slug, name, fandom_name')).eq('slug', slug).maybeSingle();
  if (g.error) throw new Error(g.error.message);
  const group = toGroup(g.data);
  if (!group) return null;
  const p = await forSite(db.from('personality_profiles').select('member_name, member_slug, axes, ord'))
    .eq('group_id', group.id).eq('active', true).order('ord').limit(100);
  if (p.error) throw new Error(p.error.message);
  return { group, profiles: parseProfiles(p.data) };
}, ['v12:g5:group-profiles:v1'], { revalidate: CACHE_TTL.catalog, tags: ['personality', GROUP_FACTS_TAG] });

const readSlugs = unstable_cache(async (): Promise<string[]> => {
  const db = createPublicReadClient();
  // One row per member: about a hundred rows today. Paged anyway (the 1000-row cap).
  const slugs = new Map<string, number>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await forSite(db.from('personality_profiles').select('group_id, groups!inner(slug)'))
      .eq('active', true).order('id').range(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as Array<{ groups: { slug?: unknown } | Array<{ slug?: unknown }> | null }>;
    for (const r of rows) {
      const g = Array.isArray(r.groups) ? r.groups[0] : r.groups;
      // A category (General K-pop) has no members to match (owner, 2026-10-06).
      if (g && isGroupSlug(g.slug) && !isCategoryGroup(g.slug)) slugs.set(g.slug, (slugs.get(g.slug) ?? 0) + 1);
    }
    if (rows.length < 1000) break;
  }
  // The kpop build keeps its floor of two; a series needs the six profiles its page opens at (O5).
  const floor = SITE_ID === 'kpop' ? MIN_PROFILES : SERIES_MIN_PROFILES;
  return [...slugs.entries()].filter(([, n]) => n >= floor).map(([s]) => s).sort();
}, ['v12:g5:slugs:v1'], { revalidate: CACHE_TTL.catalog, tags: ['personality', GROUP_FACTS_TAG] });

// The counts with the moment they were read: a page prints the number with its date
// (SEO Mission 2, part D: "Most common result" with n and date).
const readCounts = unstable_cache(async (groupId: number): Promise<DatedCounts> => {
  const db = createPublicReadClient();
  const { data, error } = await db.rpc('get_personality_counts', { p_group_id: groupId, p_since: null });
  if (error) throw new Error(error.message);
  return { counts: parseCounts(data), asOf: new Date().toISOString() };
}, ['v12:g5:counts:v2'], { revalidate: CACHE_TTL.slow, tags: ['personality'] });

const readBridgeGroups = unstable_cache(async (): Promise<PersonalityGroup[]> => {
  const db = createPublicReadClient();
  const { data, error } = await forSite(db.from('groups').select('id, slug, name, fandom_name')).in('slug', BRIDGE_SLUGS);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown[]).map(toGroup).filter((g): g is PersonalityGroup => g !== null);
}, ['v12:g5:bridge-groups:v1'], { revalidate: CACHE_TTL.catalog, tags: [GROUP_FACTS_TAG] });

// Anime build (lane PERS): the questions are the series' own (the band of its group, see series.ts), the profiles carry their text.
const readSeriesData = unstable_cache(async (slug: string): Promise<{ group: PersonalityGroup; questions: AxisQuestion[]; profiles: SeriesProfile[] } | null> => {
  const db = createPublicReadClient();
  const g = await forSite(db.from('groups').select('id, slug, name, fandom_name')).eq('slug', slug).maybeSingle();
  if (g.error) throw new Error(g.error.message);
  const group = toGroup(g.data);
  if (!group) return null;
  const band = questionBand(group.id);
  const [p, q] = await Promise.all([
    forSite(db.from('personality_profiles').select('member_name, member_slug, axes, ord, trait_lines, characters(role, affiliation)'))
      .eq('group_id', group.id).eq('active', true).order('ord').limit(100),
    forSite(db.from('personality_questions').select('ord, question, options'))
      .eq('active', true).gte('ord', band.from).lte('ord', band.to).order('ord').limit(QUESTION_BAND),
  ]);
  if (p.error) throw new Error(p.error.message);
  if (q.error) throw new Error(q.error.message);
  return { group, questions: parseQuestions(q.data), profiles: parseSeriesProfiles(p.data) };
}, ['o1:pers:series:v1'], { revalidate: CACHE_TTL.catalog, tags: ['personality', GROUP_FACTS_TAG] });

/** Everything a Which character are you page needs, or null (unknown series, fewer than six profiles, no eight questions, read failed). */
export async function getSeriesWmaData(slug: string): Promise<SeriesWmaData | null> {
  if (!isGroupSlug(slug)) return null;
  const d = await soft(() => readSeriesData(slug), null, 'series quiz');
  if (!d || d.profiles.length < SERIES_MIN_PROFILES || d.questions.length === 0) return null;
  return d;
}

/** Everything a Which member are you page needs, or null (unknown group, no profile set, no questions, read failed). */
export async function getWmaData(slug: string): Promise<WmaData | null> {
  // Anime build: the series' own quiz. The kpop build never gets past this line.
  if (SITE_ID !== 'kpop') return getSeriesWmaData(slug);
  if (!isGroupSlug(slug)) return null;
  const [questions, gp] = await Promise.all([
    soft(() => readQuestions(), [] as AxisQuestion[], 'questions'),
    soft(() => readGroupProfiles(slug), null, 'profiles'),
  ]);
  if (!gp || questions.length === 0) return null;
  // A member both sources list as former is not a result (rosters.ts). The page and the
  // result route both read here, so the result saved is always the result shown.
  const profiles = currentProfiles(gp.group.slug, gp.profiles);
  if (profiles.length < MIN_PROFILES) return null;
  return { group: gp.group, questions, profiles };
}

/** Slugs of the groups that have a profile set, A to Z. Empty when the read fails. */
export async function getWmaGroupSlugs(): Promise<string[]> {
  return soft(() => readSlugs(), [] as string[], 'group list');
}

/** Real saved results per member name for one group, or null when the read fails. */
export async function getMemberCounts(groupId: number): Promise<Record<string, number> | null> {
  return (await getDatedMemberCounts(groupId))?.counts ?? null;
}

/** The same counts with the moment they were read, or null when the read fails. */
export async function getDatedMemberCounts(groupId: number): Promise<DatedCounts | null> {
  return soft<DatedCounts | null>(() => readCounts(groupId), null, 'counts');
}

/** The six bridge groups that exist in `groups`. */
export async function getBridgeGroups(): Promise<PersonalityGroup[]> {
  return soft(() => readBridgeGroups(), [] as PersonalityGroup[], 'bridge groups');
}

/** Real saved bridge results per group slug, or null when any read fails. */
export async function getBridgeCounts(groups: readonly PersonalityGroup[]): Promise<Record<string, number> | null> {
  if (groups.length === 0) return null;
  const all = await Promise.all(groups.map((g) => getMemberCounts(g.id)));
  const out: Record<string, number> = {};
  for (let i = 0; i < groups.length; i += 1) {
    const counts = all[i];
    const g = groups[i];
    if (!counts || !g) return null;
    out[g.slug] = counts[BRIDGE_RESULT_KEY] ?? 0;
  }
  return out;
}
