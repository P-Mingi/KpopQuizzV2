// COMMUNITY-1 lane B: what the chat routes depend on, in one place, so a test replaces each piece and a route never imports
// Supabase, the clock or the provider directly. Server only. `useChatKit({...})` overrides; `useChatKit(null)` restores.
//
// Contract section 6: the verified user comes from `supabase.auth.getUser()` (never `getSession` alone). `session.ts` of the
// plan (lane C or D) may replace `defaultUser` later: only this file would change.

import { buildTermSet, compileNames } from '../filters';
import { fixtureAdapter } from '../gifs/providers/fixture';
import { klipyAdapter } from '../gifs/providers/klipy';
import { GifPageCache } from '../gifs/service';
import { gifProvider } from '../flags';
import { supabaseMediaStore } from '../gifs/media-store';
import { supabaseQuizReader } from './cards';
import { SITE_ID } from '@/lib/site/registry';

import type { CmSpaceView, RtRoomState, CmMessageOut } from '../contract.types';
import type { FilterTermSet, GifFilterContext, LinkAllowEntry } from '../filters';
import type { GifAdapter } from '../gifs/provider';
import type { MediaStore } from '../gifs/media-store';
import type { QuizReader } from './cards';
import type { EffectLoaders } from './send';
import type { SiteId } from '../types';
import type { NetOriginEnv } from '@/lib/site/registry';

export interface VerifiedUser { id: string; aal: 'aal1' | 'aal2' }

/** The words and lists a filter needs, loaded once in a while (5 minutes) and shared by every room of the site. */
export interface FilterBase { terms: FilterTermSet; linkAllow: readonly (string | LinkAllowEntry)[] | undefined }

export interface ChatKit {
  site: SiteId;
  originEnv(): NetOriginEnv;
  user(): Promise<VerifiedUser | null>;
  now(): number;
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

async function defaultFilterBase(): Promise<FilterBase> {
  if (baseCache && Date.now() - baseCache.at < TERMS_TTL_MS) return baseCache.base;
  let base: FilterBase = { terms: buildTermSet([]), linkAllow: undefined };
  try {
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const db = createServiceRoleClient();
    const [abuse, rows, links] = await Promise.all([
      db.from('verse_banned_terms').select('term, action').range(0, 999),
      db.from('cm_filter_terms').select('term, lang, category, action, near_name').range(0, 4999),
      db.from('cm_link_allow').select('domain, site_id').range(0, 499),
    ]);
    const abuseTerms = ((abuse.data ?? []) as Array<{ term: string | null; action: string | null }>)
      .filter((r) => r.term).map((r) => ({ term: String(r.term), action: r.action === 'flag' ? 'flag' as const : 'block' as const }));
    const termRows = ((rows.data ?? []) as Array<{ term: string; lang: string; category: string; action: string; near_name: boolean }>)
      .map((r) => ({ term: r.term, lang: r.lang, category: r.category, action: r.action, nearName: r.near_name })) as never[];
    base = {
      terms: termRows.length > 0 ? { abuse: abuseTerms, rows: termRows } : buildTermSet(abuseTerms),
      linkAllow: links.error || !links.data ? undefined : (links.data as Array<{ domain: string; site_id: SiteId | null }>).map((l) => ({ domain: l.domain, site: l.site_id ?? 'all' as const })),
    };
  } catch { /* the seed lists still run: the filter never goes quiet */ }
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
    const q = db.from('idols').select('name, groups(name)').eq('active', true).range(0, 4999);
    const { data } = await (space.group_id !== null && space.kind === 'fandom' ? q.eq('group_id', space.group_id) : q);
    for (const r of (data ?? []) as unknown as Array<{ name: string | null; groups: { name: string } | { name: string }[] | null }>) {
      if (r.name) names.add(r.name);
      const g = Array.isArray(r.groups) ? r.groups[0] : r.groups;
      if (g?.name) names.add(g.name);
    }
  } catch { /* the space's own names still run */ }
  const out = [...names].filter(Boolean);
  namesCache.set(space.id, { at: Date.now(), names: out });
  return out;
}

async function defaultUser(): Promise<VerifiedUser | null> {
  const { createServerClient } = await import('@/lib/supabase/server');
  const supabase = await createServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  let aal: 'aal1' | 'aal2' = 'aal1';
  try {
    const { data: lvl } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (lvl?.currentLevel === 'aal2') aal = 'aal2';
  } catch { /* aal1 */ }
  return { id: data.user.id, aal };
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

const supaLoaders: EffectLoaders = {
  async roomState(channel) {
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const { data } = await createServiceRoleClient().from('cm_channels').select('id, status, slow_mode_s, slow_temp_s, slow_temp_until, locked_until').eq('id', channel).limit(1).maybeSingle();
    if (!data) return null;
    const r = data as { id: number; status: RtRoomState['status']; slow_mode_s: number; slow_temp_s: number | null; slow_temp_until: string | null; locked_until: string | null };
    return { channel_id: r.id, status: r.status, slow_mode_s: r.slow_mode_s, slow_temp_s: r.slow_temp_s, slow_temp_until: r.slow_temp_until, locked_until: r.locked_until };
  },
  async message(id) {
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const { data } = await createServiceRoleClient().from('cm_messages')
      .select('id, channel_id, seq, kind, body, entities, embed, gif, status, reaction_counts, edited_at, created_at, author:profiles!cm_messages_author_id_fkey(id, username, display_name, avatar_url)')
      .eq('id', id).limit(1).maybeSingle();
    if (!data || (data as { status: string }).status !== 'visible') return null;
    const r = data as unknown as Omit<CmMessageOut, 'author' | 'reply' | 'at'> & { created_at: string; author: { id: string; username: string; display_name: string | null; avatar_url: string | null } | null };
    return {
      id: r.id, channel_id: r.channel_id, seq: r.seq, kind: r.kind, body: r.body, entities: r.entities, embed: r.embed, gif: r.gif, status: r.status,
      reaction_counts: r.reaction_counts ?? {}, edited_at: r.edited_at, at: r.created_at, reply: null,
      author: r.author ? { id: r.author.id, handle: r.author.username, name: r.author.display_name ?? r.author.username, avatar: r.author.avatar_url, flair: null } : null,
    };
  },
};

function defaults(): ChatKit {
  const p = gifProvider();
  if (!adapterMemo || adapterMemo.p !== p) adapterMemo = { p, a: defaultAdapter() };
  return {
    site: SITE_ID,
    originEnv: () => ({ NEXT_PUBLIC_NET_ORIGINS: process.env.NEXT_PUBLIC_NET_ORIGINS, VERCEL_ENV: process.env.VERCEL_ENV }),
    user: defaultUser,
    now: () => Date.now(),
    adapter: () => adapterMemo!.a,
    media: supabaseMediaStore,
    quizzes: () => supabaseQuizReader({ NEXT_PUBLIC_NET_ORIGINS: process.env.NEXT_PUBLIC_NET_ORIGINS, VERCEL_ENV: process.env.VERCEL_ENV }),
    filterBase: defaultFilterBase,
    names: defaultNames,
    loaders: supaLoaders,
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
