// COMMUNITY-1, lane C (CMC). Step 5 of every write route (CONTRACT.md section 6, ruling 5 of FREEZE.md): the filters of
// `lib/community/filters` run on the text before the RPC.
//   block = 422 with `message` and `spans`, the composer keeps the text, one `cm_filter_hit` row, nothing stored
//   hold  = stored with `p_hold` (held, author only)       flag = published and queued (`p_flag`)
//   care  = published plus the private care card, also shown when `care` is true on a block or a hold
// The lists are loaded by the caller (`loadFilterContext`): the abuse list from `verse_banned_terms`, the link allowlist from
// `cm_link_allow`, the entity names of the space. A failed read of the abuse list is `not_live` (never an unfiltered write).

import { CARE_CARD, buildTermSet, compileNames, filterBudgetMs, filterText } from '../filters';
import { loadFilterData, loadSpaceNames } from '../filters/load';

import { applyEffects } from './notify';
import { unstaffedNow } from './presence';

import type { FilterContext, FilterResult, Tier } from '../filters';
import type { SpaceRef } from '../filters/load';
import type { CmClient, CmSpaceView } from '../contract.types';
import type { FilterCategory, HitChannel } from '../types';
import type { SiteId } from '@/lib/site/types';

export type GuardVerdict =
  | { kind: 'pass'; hold: null; flag: null; care: false }
  | { kind: 'block'; error: 'blocked_term' | 'link_blocked' | 'contact_blocked'; message: string | null; spans: ReadonlyArray<{ start: number; end: number; role: string }>; care: boolean; category: FilterCategory | 'link' | 'gif_term' | null }
  | { kind: 'allow'; hold: FilterCategory | null; flag: FilterCategory | null; care: boolean };

interface Lists { abuse: Array<{ term: string; action: 'block' | 'flag' }>; at: number }
let cache: Lists | null = null;
const TTL = 5 * 60_000;

let fixed: { abuse: Lists['abuse']; linkAllow: Array<{ domain: string; site: 'all' | SiteId }> } | null = null;
/** The clock of the engine's time cap while a test fixes the lists (AM1-08 `FilterContext.now`). */
let fixedClock: (() => number) | null = null;
/** A clock that never moves: the cap is never reached. */
const STILL_CLOCK = (): number => 0;
/** Tests fix the lists instead of reading the database (never used by production code). They fix the clock of the time cap too, as the chat's
 *  tests do with `ChatKit.filterClock`: with the real `performance.now` a loaded machine (a CI runner, a full suite) passed the 10 ms cap of a
 *  short comment and the engine held it (`automod_budget`), so a route test failed at random (lot G2, 2026-12-14: community.routes.test.ts,
 *  a different test in 2 of 3 runs under load, none in 4 runs idle). The cap itself is proved in filters/budget.test.ts and bench.test.ts.
 *  A test that wants the real clock passes `clock: null`. */
export function useFilterLists(l: typeof fixed, clock: (() => number) | null = STILL_CLOCK): void { fixed = l; fixedClock = l ? clock : null; cache = null; }

async function abuseTerms(): Promise<Lists['abuse']> {
  if (fixed) return fixed.abuse;
  if (cache && Date.now() - cache.at < TTL) return cache.abuse;
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const { data, error } = await createServiceRoleClient().from('verse_banned_terms').select('term, action');
  if (error) throw new Error('abuse list unreadable');
  const abuse = ((data ?? []) as Array<{ term: string; action: string }>).filter((r) => r.action === 'block' || r.action === 'flag') as Lists['abuse'];
  cache = { abuse, at: Date.now() };
  return abuse;
}

async function linkAllow(site: SiteId): Promise<Array<{ domain: string; site: 'all' | SiteId }>> {
  if (fixed) return fixed.linkAllow;
  try {
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const { data } = await createServiceRoleClient().from('cm_link_allow').select('domain, site_id');
    return ((data ?? []) as Array<{ domain: string; site_id: SiteId | null }>).filter((r) => r.site_id === null || r.site_id === site).map((r) => ({ domain: r.domain, site: r.site_id ?? 'all' }));
  } catch {
    return [];
  }
}

/** The entity names the proximity rule reads: the space and the group names of the site. */
export function namesOfSpaces(spaces: readonly Pick<CmSpaceView, 'name' | 'fandom_name'>[]): string[] {
  const out = new Set<string>();
  for (const s of spaces) { out.add(s.name); if (s.fandom_name) out.add(s.fandom_name); }
  return [...out];
}

export interface FilterSetup { ctx: Omit<FilterContext, 'channel'> }

/** Loads the lists once for a request. In production the lists, the owner's terms (`cm_filter_terms`) and the names of the space come from lane D's
 *  `filters/load.ts` (cached 60 s, fails soft to the seed lists), the same data chat uses (security review F1). Tests fix the lists (`useFilterLists`) or pass `lists`. */
export async function loadFilterContext(o: { site: SiteId; tier: Tier; names: readonly string[]; space?: SpaceRef; lists?: { abuse: Lists['abuse']; linkAllow?: Array<{ domain: string; site: 'all' | SiteId }> } }): Promise<FilterSetup> {
  if (o.lists || fixed) {
    const abuse = o.lists ? o.lists.abuse : await abuseTerms();
    const allow = o.lists ? o.lists.linkAllow : await linkAllow(o.site);
    return { ctx: { site: o.site, tier: o.tier, terms: buildTermSet(abuse), names: compileNames([...o.names]), night: await unstaffedNow(Date.now()), ...(allow && allow.length ? { linkAllow: allow } : {}), ...(fixed && fixedClock ? { now: fixedClock } : {}) } };
  }
  const data = await loadFilterData();
  const sp = o.space ? await loadSpaceNames(o.space) : null;
  return { ctx: { site: o.site, tier: o.tier, terms: data.terms, names: compileNames([...new Set([...o.names, ...(sp?.rawNames ?? [])])]), ...(sp && sp.titles.length ? { titles: sp.titles } : {}), linkAllow: data.linkAllow, ...(data.ruleModes ? { ruleModes: data.ruleModes } : {}), night: await unstaffedNow(Date.now(), data.night) } };
}

const BLOCK_ERROR = (r: FilterResult): 'blocked_term' | 'link_blocked' | 'contact_blocked' =>
  r.category === 'link' ? 'link_blocked' : r.category === 'contact' ? 'contact_blocked' : 'blocked_term';

/** Runs the engine and maps the verdict to what the route does (ruling 5). Pure. */
export function mapVerdict(r: FilterResult): GuardVerdict {
  if (r.verdict === 'pass') return { kind: 'pass', hold: null, flag: null, care: false };
  if (r.verdict === 'block') {
    return { kind: 'block', error: BLOCK_ERROR(r), message: r.message, spans: r.spans, care: r.care, category: r.category };
  }
  const cat = r.category && r.category !== 'link' && r.category !== 'gif_term' ? (r.category as FilterCategory) : null;
  return {
    kind: 'allow',
    hold: r.verdict === 'hold' ? cat : null,
    flag: r.verdict === 'flag' || r.verdict === 'care' ? cat : null,
    care: r.care,
  };
}

/** The text of a title and a body together, so one verdict covers a post. */
export function runFilters(text: string, channel: 'board' | 'comment', setup: FilterSetup): GuardVerdict {
  return mapVerdict(filterText(text, { ...setup.ctx, channel, budgetMs: filterBudgetMs(channel, text.length) }));
}

/** The same, with the engine's whole answer (the journal and the escalation read the rules, the shadow hits and `escalate`). */
export function runFiltersFull(text: string, channel: 'board' | 'comment', setup: FilterSetup): { verdict: GuardVerdict; result: FilterResult } {
  const result = filterText(text, { ...setup.ctx, channel, budgetMs: filterBudgetMs(channel, text.length) });
  return { verdict: mapVerdict(result), result };
}

/** Writes the `cm_filter_hit` row of a block (no text, never the words). Failing to write never changes the answer. */
export async function recordHit(svc: CmClient, actor: string, v: Extract<GuardVerdict, { kind: 'block' }>, channel: HitChannel, space: number | null): Promise<void> {
  if (!v.category || v.category === 'gif_term') return;
  try {
    const r = await svc.call('cm_filter_hit', { p_actor: actor, p_category: v.category, p_channel_kind: channel, p_space: space });
    // CM-2 (D2, D3): what the database answers (a mute, an alert) is sent like any other effect.
    if (r.effects) await applyEffects(r.effects);
  } catch {
    // a hit that cannot be recorded does not change what the fan is told
  }
}

export { CARE_CARD };

/** The 422 body of a block: the engine's message and spans, never the word that matched. */
export function blockBody(v: Extract<GuardVerdict, { kind: 'block' }>): { error: string; message: string | null; spans: ReadonlyArray<{ start: number; end: number }>; care: boolean } {
  return { error: v.error, message: v.message, spans: v.spans.map((s) => ({ start: s.start, end: s.end })), care: v.care };
}
