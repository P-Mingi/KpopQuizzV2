// SERVER ONLY: never import this from index.ts or from a client component (it reaches next/headers through supabase/server; Turbopack refuses it
// in a client bundle). The `server-only` package is not a dependency of the repo, so the rule is this comment and the import lines.
// Server-side loading of what the engine needs (plan 9.2: lists live in the database). One place, cached 60 s per server instance,
// replaced by tests. Every write route of every lane builds its `FilterContext` from here:
//
//   const data = await loadFilterData();                       // terms and link list
//   const sp = await loadSpaceNames(space);                    // names and titles of the space
//   filterText(text, { site, channel, tier, terms: data.terms, names: sp.names, titles: sp.titles, linkAllow: data.linkAllow })
//
// Reads use the service role (the tables are closed to RLS) and page through every table (the 1000-row cap). Fails soft to the seed
// lists plus the base link list, never to "nothing is filtered". The abuse list never falls back to empty: when `verse_banned_terms` cannot
// be read (or is empty because its migration is not applied) the embedded copy of its terms is used (abuse-seed.ts). The self-harm list does
// the same (AM1-09): when `cm_filter_terms` is unreadable or empty, the self-harm rows of the launch seed are used, so the help card still shows.
//
// AUTOMOD-1 (pieces 1 and 5): the loader also reads `cm_filter_terms.mode` (off rows dropped, shadow rows kept with their mode, abuse rows in
// shadow in `terms.abuseShadow`), `cm_automod_rules` into `ruleModes` and `cm_automod_settings.night` into the night window. When those
// tables or that column do not exist yet (the SQL is not applied) every one of them reads as "none", exactly as before.

import { forSite } from '@/lib/site/scope';

import { ABUSE_SEED } from './abuse-seed';
import { DEFAULT_FILTER_ROWS } from './defaults';
import { BASE_LINK_ALLOW } from './links';
import { DEFAULT_NIGHT_WINDOW, validNightWindow } from './night';
import { compileNames } from './proximity';

import type { NightWindow } from './night';
import type { BannedTerm } from '@/lib/verse/banned-match';
import type { CompiledNames, FilterTermRow, FilterTermSet, LinkAllowEntry, RuleMode } from './types';
import type { SiteId } from '@/lib/site/types';

export interface FilterData {
  terms: FilterTermSet;
  linkAllow: LinkAllowEntry[];
  /** AUTOMOD-1: the owner's rule modes by rule id (`cm_automod_rules`). Omitted = none. */
  ruleModes?: Readonly<Record<string, RuleMode>>;
  /** AUTOMOD-1: the day window (`cm_automod_settings.night`). Omitted = the default 08:00 to 24:00 Europe/Paris. */
  night?: NightWindow;
}

/** A row of `cm_filter_terms` as the database returns it (`mode` is absent before AM01). */
export interface RawTermRow { term: string; lang: string; category: FilterTermRow['category']; action: FilterTermRow['action']; near_name: boolean; mode?: string | null }

/** AM1-09: the self-harm rows of the launch seed. Used whenever `cm_filter_terms` has no row at all, so the help card never disappears. */
export const SELF_HARM_SEED: readonly FilterTermRow[] = DEFAULT_FILTER_ROWS.filter((r) => r.category === 'self_harm');

const modeOf = (m: string | null | undefined): RuleMode => (m === 'shadow' || m === 'off' ? m : 'on');

/**
 * The term set the engine reads, from the rows of `verse_banned_terms` and `cm_filter_terms`. Pure.
 * `verseAbuse` null or empty (unreadable, or the migration is not applied) is the embedded abuse list, never an empty one.
 * `rows` null means the table could not be read: the launch seed rows. `rows` empty keeps the self-harm seed rows (AM1-09). A row whose mode is `off` is dropped; a `shadow` row keeps its mode,
 * and a shadow abuse row goes to `abuseShadow` instead of `abuse`.
 */
export function assembleTerms(verseAbuse: readonly BannedTerm[] | null, rows: readonly RawTermRow[] | null): FilterTermSet {
  const base: readonly BannedTerm[] = verseAbuse && verseAbuse.length > 0 ? verseAbuse : ABUSE_SEED;
  if (!rows) return { abuse: base, rows: DEFAULT_FILTER_ROWS };
  const abuse: BannedTerm[] = [...base];
  const abuseShadow: BannedTerm[] = [];
  const kept: FilterTermRow[] = [];
  for (const r of rows) {
    const mode = modeOf(r.mode);
    if (mode === 'off') continue;
    if (r.category === 'abuse') {
      (mode === 'shadow' ? abuseShadow : abuse).push({ term: r.term, action: r.action === 'flag' ? 'flag' : 'block' });
      continue;
    }
    kept.push({ term: r.term, lang: r.lang, category: r.category, action: r.action, nearName: r.near_name, ...(mode === 'shadow' ? { mode } : {}) });
  }
  // An empty table (migration not applied, rows wiped) keeps the help card: the self-harm seed, never nothing.
  if (rows.length === 0) kept.push(...SELF_HARM_SEED);
  return { abuse, rows: kept, ...(abuseShadow.length ? { abuseShadow } : {}) };
}

/** The overrides of `cm_automod_rules`; a row with an unknown mode is ignored. */
export function assembleRuleModes(rows: ReadonlyArray<{ id: string; mode: string | null }> | null): Record<string, RuleMode> {
  const out: Record<string, RuleMode> = {};
  for (const r of rows ?? []) if (r.id && (r.mode === 'on' || r.mode === 'shadow' || r.mode === 'off')) out[r.id] = r.mode;
  return out;
}

/** The night window of `cm_automod_settings` (a missing or malformed value is the default window). */
export function assembleNight(value: unknown): NightWindow {
  return validNightWindow(value) ? value : DEFAULT_NIGHT_WINDOW;
}

export interface SpaceRef {
  site_id: SiteId;
  kind: 'fandom' | 'lounge';
  group_id: number | null;
}

export interface SpaceFilterData {
  names: CompiledNames;
  /** The names as read: the group first, then the stage names (the console's tester picks one for `[member]`). */
  rawNames: string[];
  titles: string[];
}

export interface FilterReader {
  data(): Promise<FilterData>;
  space(space: SpaceRef): Promise<{ names: string[]; titles: string[] }>;
}

let override: FilterReader | null = null;
/** A test replaces the reader (null restores the database one). */
export function useFilterReader(r: FilterReader | null): void {
  override = r;
  cache.clear();
}

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; v: unknown }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v as T;
  const v = await load();
  cache.set(key, { at: Date.now(), v });
  return v;
}

/** Drops the cache (the console calls it after a write, so a new term applies at once on this instance). */
export function dropFilterCache(): void {
  cache.clear();
}

const seedData = (): FilterData => ({ terms: { abuse: ABUSE_SEED, rows: DEFAULT_FILTER_ROWS }, linkAllow: BASE_LINK_ALLOW.map((domain) => ({ domain, site: 'all' as const })) });

async function readData(): Promise<FilterData> {
  const [{ createServiceRoleClient }, { fetchAllRows }] = await Promise.all([import('@/lib/supabase/server'), import('@/lib/db/fetch-all')]);
  const db = createServiceRoleClient();
  const page = (table: string, cols: string) => () => db.from(table).select(cols).order('id', { ascending: true });
  let verse: Array<{ term: string; action: 'block' | 'flag' }> | null = null;
  try {
    verse = await fetchAllRows<{ term: string; action: 'block' | 'flag' }>(() => db.from('verse_banned_terms').select('term, action').order('term', { ascending: true }));
  } catch {
    verse = null;
  }
  // The mode column exists after AM01; before it the same read without it gives every row `on`, as today.
  let rows: RawTermRow[] | null = null;
  try {
    rows = await fetchAllRows<RawTermRow>(page('cm_filter_terms', 'term, lang, category, action, near_name, mode'));
  } catch {
    try {
      rows = await fetchAllRows<RawTermRow>(page('cm_filter_terms', 'term, lang, category, action, near_name'));
    } catch {
      rows = null;
    }
  }
  let links: LinkAllowEntry[] = [];
  try {
    const r = await fetchAllRows<{ domain: string; site_id: SiteId | null }>(page('cm_link_allow', 'domain, site_id'));
    links = r.map((x) => ({ domain: x.domain, site: x.site_id ?? 'all' }));
  } catch {
    links = [];
  }
  let ruleRows: Array<{ id: string; mode: string | null }> | null = null;
  try {
    ruleRows = await fetchAllRows<{ id: string; mode: string | null }>(page('cm_automod_rules', 'id, mode'));
  } catch {
    ruleRows = null;
  }
  let night: unknown = null;
  try {
    const s = await fetchAllRows<{ key: string; value: unknown }>(() => db.from('cm_automod_settings').select('key, value').eq('key', 'night').order('key', { ascending: true }));
    night = s[0]?.value ?? null;
  } catch {
    night = null;
  }
  const base = BASE_LINK_ALLOW.map((domain) => ({ domain, site: 'all' as const }));
  return {
    terms: assembleTerms(verse, rows),
    linkAllow: links.length ? links : base,
    ruleModes: assembleRuleModes(ruleRows),
    night: assembleNight(night),
  };
}

export async function loadFilterData(): Promise<FilterData> {
  if (override) return override.data();
  try {
    return await cached('data', readData);
  } catch {
    return seedData();
  }
}

async function readSpace(space: SpaceRef): Promise<{ names: string[]; titles: string[] }> {
  const [{ createServiceRoleClient }, { fetchAllRows }] = await Promise.all([import('@/lib/supabase/server'), import('@/lib/db/fetch-all')]);
  const db = createServiceRoleClient();
  const names: string[] = [];
  const titles: string[] = [];
  let groupIds: number[] = space.group_id ? [space.group_id] : [];
  if (space.kind === 'lounge') {
    const groups = await fetchAllRows<{ id: number; name: string; fandom_name: string | null }>(() => db.from('groups').select('id, name, fandom_name').eq('site_id', space.site_id).order('id', { ascending: true }));
    groupIds = groups.map((g) => g.id);
    for (const g of groups) names.push(g.name, ...(g.fandom_name ? [g.fandom_name] : []));
  } else if (space.group_id) {
    const { data } = await db.from('groups').select('name, fandom_name').eq('id', space.group_id).eq('site_id', space.site_id).maybeSingle();
    const g = data as { name: string; fandom_name: string | null } | null;
    if (g) names.push(g.name, ...(g.fandom_name ? [g.fandom_name] : []));
  }
  if (groupIds.length) {
    const idols = await fetchAllRows<{ group_id: number; name: string | null; name_romanized: string | null; name_hangul: string | null }>(() =>
      db.from('idols').select('group_id, name, name_romanized, name_hangul').in('group_id', groupIds).eq('active', true).order('id', { ascending: true }),
    );
    for (const i of idols) for (const n of [i.name, i.name_romanized, i.name_hangul]) if (n && n.trim()) names.push(n.trim());
    if (space.site_id === 'anime') {
      const chars = await fetchAllRows<{ name: string | null }>(() => db.from('characters').select('name').in('group_id', groupIds).order('id', { ascending: true }));
      for (const c of chars) if (c.name?.trim()) names.push(c.name.trim());
    }
    if (space.kind === 'fandom') {
      const songs = await fetchAllRows<{ title: string | null }>(() => forSite(db.from('songs').select('title'), space.site_id).in('group_id', groupIds).eq('status', 'active').order('id', { ascending: true }));
      for (const s of songs) if (s.title?.trim()) titles.push(s.title.trim());
    }
  }
  return { names: [...new Set(names)], titles: [...new Set(titles)] };
}

/** The entity names (compiled) and the song titles of a space. */
export async function loadSpaceNames(space: SpaceRef): Promise<SpaceFilterData> {
  const raw = override ? await override.space(space) : await cached(`space:${space.site_id}:${space.kind}:${space.group_id}`, () => readSpace(space)).catch(() => ({ names: [] as string[], titles: [] as string[] }));
  return { names: compileNames(raw.names), rawNames: raw.names, titles: raw.titles };
}
