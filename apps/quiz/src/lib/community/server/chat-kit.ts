// COMMUNITY-1 lane B: what the chat routes depend on, in one place, so a test replaces each piece and a route never imports
// Supabase, the clock or the provider directly. Server only. `useChatKit({...})` overrides; `useChatKit(null)` restores.
//
// Contract section 6: the verified user comes from `supabase.auth.getUser()` (never `getSession` alone). `session.ts` of the
// plan (lane C or D) may replace `defaultUser` later: only this file would change.

import { ABUSE_SEED } from '../filters/abuse-seed';
import { assembleNight, assembleRuleModes, assembleTerms } from '../filters/load';
import { BASE_LINK_ALLOW } from '../filters/links';
import { buildTermSet, compileNames } from '../filters';
import { DEFAULT_NIGHT_WINDOW } from '../filters/night';
import { fixtureAdapter } from '../gifs/providers/fixture';
import { klipyAdapter } from '../gifs/providers/klipy';
import { GifPageCache } from '../gifs/service';
import { gifProvider } from '../flags';
import { supabaseMediaStore } from '../gifs/media-store';
import { supabaseQuizReader } from './cards';
import { SITE_ID } from '@/lib/site/registry';
import { CmError } from '../types';
import { cmService } from './rpc';
import { verifiedUser } from './session';
import type { VerifiedUser } from './session';

import type { CmSpaceView } from '../contract.types';
import type { FilterTermSet, GifFilterContext, LinkAllowEntry, RuleMode } from '../filters';
import type { NightWindow } from '../filters/night';
import type { GifAdapter } from '../gifs/provider';
import type { MediaStore } from '../gifs/media-store';
import type { QuizReader } from './cards';
import type { EffectLoaders } from './send';
import type { SiteId } from '../types';
import type { NetOriginEnv } from '@/lib/site/registry';

export type { VerifiedUser };

/** The words and lists a filter needs, loaded once in a while (5 minutes) and shared by every room of the site. */
export interface FilterBase {
  terms: FilterTermSet;
  linkAllow: readonly (string | LinkAllowEntry)[] | undefined;
  /** AUTOMOD-1: the owner's rule modes (`cm_automod_rules`). Omitted = none. */
  ruleModes?: Readonly<Record<string, RuleMode>>;
  /** AUTOMOD-1: the day window (`cm_automod_settings.night`). Omitted = the default window. */
  night?: NightWindow;
}

export interface ChatKit {
  site: SiteId;
  originEnv(): NetOriginEnv;
  user(): Promise<VerifiedUser | null>;
  now(): number;
  /** The clock the text filter reads for its time cap (milliseconds, monotonic). Omitted = the real one (`performance.now`), with the 10 ms cap of the chat. A test passes a fixed clock so the cap never depends on how loaded the machine is. */
  filterClock?: () => number;
  adapter(): GifAdapter | null;
  media(): Promise<MediaStore>;
  quizzes(): Promise<QuizReader>;
  filterBase(): Promise<FilterBase>;
  /** The names of the entities of a space (group, stage names, series, characters), for the proximity rules. */
  names(space: Pick<CmSpaceView, 'id' | 'name' | 'fandom_name' | 'group_id' | 'kind'>): Promise<readonly string[]>;
  loaders: EffectLoaders;
  gifCache: GifPageCache;
}

const TERMS_TTL_MS = 5 * 60 * 1000;
let baseCache: { at: number; base: FilterBase } | null = null;

/** The abuse list is read with the service role; a failed read is `not_live` (503) and nothing is cached: the chat never runs without it (as guard.ts does). */
export async function loadFilterBase(db: { from: (t: string) => unknown }): Promise<FilterBase> {
  type Q<T> = PromiseLike<{ data: T | null; error: unknown }>;
  const t = db as unknown as { from: (t: string) => { select: (c: string) => { range: (a: number, b: number) => Q<unknown[]> } } };
  const [abuse, withMode, links, ruleRes, settingRes] = await Promise.all([
    t.from('verse_banned_terms').select('term, action').range(0, 999),
    t.from('cm_filter_terms').select('term, lang, category, action, near_name, mode').range(0, 4999),
    t.from('cm_link_allow').select('domain, site_id').range(0, 499),
    t.from('cm_automod_rules').select('id, mode').range(0, 999),
    t.from('cm_automod_settings').select('key, value').range(0, 49),
  ]);
  // Before AM01 the mode column does not exist: the same read without it gives every row `on`, as before.
  const rows = withMode.error || !withMode.data ? await t.from('cm_filter_terms').select('term, lang, category, action, near_name').range(0, 4999) : withMode;
  // The 238 starter terms live in cm_filter_terms: a failed read of it removes the core of the filter, so it fails closed like the abuse list.
  if (abuse.error || !abuse.data || rows.error || !rows.data) throw new CmError('not_live');
  const abuseTerms = (abuse.data as Array<{ term: string | null; action: string | null }>)
    .filter((r) => r.term).map((r) => ({ term: String(r.term), action: r.action === 'flag' ? 'flag' as const : 'block' as const }));
  const rawRows = (rows.data ?? []) as Array<{ term: string; lang: string; category: string; action: string; near_name: boolean; mode?: string | null }>;
  const fromDb = links.error || !links.data ? [] : (links.data as Array<{ domain: string; site_id: SiteId | null }>).map((l) => ({ domain: l.domain, site: l.site_id ?? 'all' as const }));
  const linkAllow = fromDb.length > 0 ? fromDb : BASE_LINK_ALLOW.map((domain) => ({ domain, site: 'all' as const }));
  const ruleModes = ruleRes.error || !ruleRes.data ? {} : assembleRuleModes(ruleRes.data as Array<{ id: string; mode: string | null }>);
  const nightRow = settingRes.error || !settingRes.data ? undefined : (settingRes.data as Array<{ key: string; value: unknown }>).find((x) => x.key === 'night');
  return {
    // The chat still fails closed above when verse_banned_terms cannot be read; an empty list falls back to the embedded one, never to nothing.
    terms: rawRows.length > 0 ? assembleTerms(abuseTerms, rawRows as never[]) : buildTermSet(abuseTerms.length > 0 ? abuseTerms : ABUSE_SEED),
    ruleModes,
    night: nightRow ? assembleNight(nightRow.value) : DEFAULT_NIGHT_WINDOW,
    // A failed or empty read of the allowlist falls back to the strict base list, never to an empty list or "allow all".
    linkAllow: linkAllow,
  };
}
export function resetFilterBaseCache(): void { baseCache = null; }

async function defaultFilterBase(): Promise<FilterBase> {
  if (baseCache && Date.now() - baseCache.at < TERMS_TTL_MS) return baseCache.base;
  let base: FilterBase;
  try {
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    base = await loadFilterBase(createServiceRoleClient());
  } catch (e) { throw e instanceof CmError ? e : new CmError('not_live'); }
  baseCache = { at: Date.now(), base };
  return base;
}

const namesCache = new Map<number, { at: number; names: readonly string[] }>();
async function defaultNames(space: Pick<CmSpaceView, 'id' | 'name' | 'fandom_name' | 'group_id' | 'kind'>): Promise<readonly string[]> {
  const hit = namesCache.get(space.id);
  if (hit && Date.now() - hit.at < TERMS_TTL_MS) return hit.names;
  const names = new Set<string>([space.name, ...(space.fandom_name ? [space.fandom_name] : [])]);
  try {
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const db = createServiceRoleClient();
    // A Lounge covers every group of the site; a fandom space its own group.
    // The Hangul and romanised names too, as the posts do (load.ts): the closeness rules are armed in Korean in the chat.
    const q = db.from('idols').select('name, name_hangul, name_romanized, groups(name)').eq('active', true).range(0, 4999);
    const { data } = await (space.group_id !== null && space.kind === 'fandom' ? q.eq('group_id', space.group_id) : q);
    for (const r of (data ?? []) as unknown as Array<{ name: string | null; name_hangul?: string | null; name_romanized?: string | null; groups: { name: string } | { name: string }[] | null }>) {
      for (const n of [r.name, r.name_hangul, r.name_romanized]) if (n && n.trim()) names.add(n.trim());
      const g = Array.isArray(r.groups) ? r.groups[0] : r.groups;
      if (g?.name) names.add(g.name);
    }
  } catch { /* the space's own names still run */ }
  const out = [...names].filter(Boolean);
  namesCache.set(space.id, { at: Date.now(), names: out });
  return out;
}

function defaultAdapter(): GifAdapter | null {
  const p = gifProvider();
  if (p === 'fixture') return fixtureAdapter();
  if (p === 'klipy') {
    const key = process.env.KLIPY_API_KEY;
    return key ? klipyAdapter({ key }) : null;
  }
  return null;
}
let adapterMemo: { p: string | null; a: GifAdapter | null } | null = null;

const gifCache = new GifPageCache();

/** The reads of the effects go through the service RPCs of the contract (R2): no table is read from here. */
const rpcLoaders: EffectLoaders = {
  roomState: (channel) => cmService().call('cm_room_state', { p_channel: channel }),
  message: (id) => cmService().call('cm_message_out', { p_message: id }),
};

function defaults(): ChatKit {
  const p = gifProvider();
  if (!adapterMemo || adapterMemo.p !== p) adapterMemo = { p, a: defaultAdapter() };
  return {
    site: SITE_ID,
    originEnv: () => ({ NEXT_PUBLIC_NET_ORIGINS: process.env.NEXT_PUBLIC_NET_ORIGINS, VERCEL_ENV: process.env.VERCEL_ENV }),
    user: verifiedUser,
    now: () => Date.now(),
    adapter: () => adapterMemo!.a,
    media: supabaseMediaStore,
    quizzes: () => supabaseQuizReader({ NEXT_PUBLIC_NET_ORIGINS: process.env.NEXT_PUBLIC_NET_ORIGINS, VERCEL_ENV: process.env.VERCEL_ENV }),
    filterBase: defaultFilterBase,
    names: defaultNames,
    loaders: rpcLoaders,
    gifCache,
  };
}

let overrides: Partial<ChatKit> | null = null;
/** A test replaces pieces of the kit (and restores them with null). */
export function useChatKit(o: Partial<ChatKit> | null): void { overrides = o; }
export function kit(): ChatKit { return overrides ? { ...defaults(), ...overrides } : defaults(); }

/** The filter context of GIF queries and results for a space. */
export async function gifFilterContext(space: Pick<CmSpaceView, 'id' | 'name' | 'fandom_name' | 'group_id' | 'kind'>): Promise<GifFilterContext> {
  const k = kit();
  const [base, names] = await Promise.all([k.filterBase(), k.names(space)]);
  return { site: k.site, terms: base.terms, names: compileNames([...names]) };
}
