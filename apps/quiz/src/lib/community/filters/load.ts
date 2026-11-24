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
// lists plus the base link list, never to "nothing is filtered".

import { forSite } from '@/lib/site/scope';

import { DEFAULT_FILTER_ROWS } from './defaults';
import { BASE_LINK_ALLOW } from './links';
import { compileNames } from './proximity';

import type { CompiledNames, FilterTermRow, FilterTermSet, LinkAllowEntry } from './types';
import type { SiteId } from '@/lib/site/types';

export interface FilterData {
  terms: FilterTermSet;
  linkAllow: LinkAllowEntry[];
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

const seedData = (): FilterData => ({ terms: { abuse: [], rows: DEFAULT_FILTER_ROWS }, linkAllow: BASE_LINK_ALLOW.map((domain) => ({ domain, site: 'all' as const })) });

async function readData(): Promise<FilterData> {
  const [{ createServiceRoleClient }, { fetchAllRows }] = await Promise.all([import('@/lib/supabase/server'), import('@/lib/db/fetch-all')]);
  const db = createServiceRoleClient();
  const page = (table: string, cols: string) => () => db.from(table).select(cols).order('id', { ascending: true });
  let abuse: Array<{ term: string; action: 'block' | 'flag' }> = [];
  try {
    abuse = await fetchAllRows<{ term: string; action: 'block' | 'flag' }>(() => db.from('verse_banned_terms').select('term, action').order('term', { ascending: true }));
  } catch {
    abuse = [];
  }
  let rows: FilterTermRow[] = [];
  let live = false;
  try {
    const r = await fetchAllRows<{ term: string; lang: string; category: FilterTermRow['category']; action: FilterTermRow['action']; near_name: boolean }>(page('cm_filter_terms', 'term, lang, category, action, near_name'));
    rows = r.map((x) => ({ term: x.term, lang: x.lang, category: x.category, action: x.action, nearName: x.near_name }));
    live = true;
  } catch {
    live = false;
  }
  // abuse terms stored in cm_filter_terms (category abuse) join the verse list
  const own = rows.filter((x) => x.category === 'abuse').map((x) => ({ term: x.term, action: x.action === 'flag' ? ('flag' as const) : ('block' as const) }));
  let links: LinkAllowEntry[] = [];
  try {
    const r = await fetchAllRows<{ domain: string; site_id: SiteId | null }>(page('cm_link_allow', 'domain, site_id'));
    links = r.map((x) => ({ domain: x.domain, site: x.site_id ?? 'all' }));
  } catch {
    links = [];
  }
  const base = BASE_LINK_ALLOW.map((domain) => ({ domain, site: 'all' as const }));
  return {
    terms: { abuse: [...abuse, ...own], rows: live ? rows.filter((x) => x.category !== 'abuse') : DEFAULT_FILTER_ROWS },
    linkAllow: links.length ? links : base,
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
