// COMMUNITY-1 lane B: the steps every chat route shares (contract section 6): flag, Origin, body shape, verified user,
// error answers, and the filter flow of a write (verdict to route answer, decision 5). Server only.

import { NextResponse } from 'next/server';

import { siteOrigin } from '@/lib/auth/site-base';
import { chatOn, gifsOn } from '../flags';
import { filterText, PROTECTED_TITLES, compileNames, CARE_CARD } from '../filters';
import { CM_ERRORS, CmError } from '../types';
import { MENTIONS_PER_MESSAGE } from '../limits';
import { cmService, cmUser, cmAnon, errorAnswer } from './rpc';
import { kit } from './chat-kit';

import type { CmErrorBody, CmSpaceView, Id, CmViewerSpace, CmViewerState } from '../contract.types';
import type { FilterChannelKind, FilterContext, FilterResult, Tier } from '../filters';
import type { FilterCategory, HitCategory, HitChannel } from '../types';
import type { VerifiedUser } from './chat-kit';

export const NO_STORE = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } as const;
export const BODY_MAX_BYTES = 8 * 1024;

export function json(status: number, body: unknown): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}
/** Route-only errors that carry more than the contract's fields (a filter refusal): still `{ error, ... }`. */
export function failBody(status: number, body: CmErrorBody & Record<string, unknown>): NextResponse { return json(status, body); }

export function fail(err: unknown): NextResponse {
  const a = errorAnswer(err);
  return json(a.status, a.body);
}
export const badShape = (): NextResponse => json(400, { error: 'bad_shape' });
export const unauthenticated = (): NextResponse => json(401, { error: 'unauthenticated' });

/** Step 1: flag off = 404 `flag_off` (chat) or `gif_off` (GIFs). */
export function flagGate(which: 'chat' | 'gifs'): NextResponse | null {
  if (which === 'gifs') return gifsOn() ? null : json(404, { error: 'gif_off' });
  return chatOn() ? null : json(404, { error: 'flag_off' });
}

/** Step 2: the Origin of a write is this site's own origin, exactly (a missing Origin is refused too). */
export function originGate(req: Request): NextResponse | null {
  const k = kit();
  return req.headers.get('origin') === siteOrigin(k.site, k.originEnv()) ? null : json(403, { error: 'bad_origin' });
}

/** Step 3: the JSON object of a body, or null (not JSON, not an object, too big). */
export async function readObject(req: Request, maxBytes: number = BODY_MAX_BYTES): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text();
    if (text.length > maxBytes) return null;
    const v: unknown = text ? JSON.parse(text) : {};
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch { return null; }
}

/** Only these keys, no others (a strict object). */
export const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]): boolean => Object.keys(o).every((k) => allowed.includes(k));

export const idOf = (s: string | undefined): Id | null => (s && /^[0-9]{1,15}$/.test(s) ? Number(s) : null);
export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Step 4: the verified user (`getUser`, never `getSession`), or the 401 answer. */
export async function needUser(): Promise<VerifiedUser | NextResponse> {
  try { const u = await kit().user(); return u ?? unauthenticated(); } catch { return unauthenticated(); }
}
export const isResponse = (v: unknown): v is NextResponse => v instanceof NextResponse;

/** A guarded handler: any thrown error becomes the contract's error answer (unknown ones: 500 `internal`, no detail). */
export async function guarded(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try { return await fn(); } catch (e) { return fail(e); }
}

// ---------------------------------------------------------------------------------------------
// Where a channel sits: the viewer's space, its tier, the names the proximity rules need.

export interface ChannelInfo {
  channelId: Id;
  space: CmSpaceView;
  channelKind: 'chat' | 'event' | 'mod';
  tier: Tier;
  viewerSpace: CmViewerSpace;
}

const infoCache = new Map<string, { at: number; info: ChannelInfo | null }>();
/** The per-fan part (tier) only steers the TypeScript filter: cm_send judges membership, mutes and bans itself, so a 10 minute cache is safe. */
const INFO_TTL_MS = 600_000;
/** The room-level part (space and channel kind): nothing here depends on the user. */
const roomCache = new Map<number, { at: number; space: ChannelInfo['space']; channelKind: ChannelInfo['channelKind'] }>();
const ROOM_TTL_MS = 60_000;

/** The names and filter lists of a room already seen, started while the user is being verified (nothing that needs the user). */
export function warmRoom(channelId: Id): Promise<unknown> {
  const k = kit();
  const room = roomCache.get(channelId);
  const base = k.filterBase().catch(() => null);
  return room && k.now() - room.at < ROOM_TTL_MS ? Promise.all([base, k.names(room.space).catch(() => null)]) : base;
}

/** The channel's space for this viewer, from `cm_viewer_state` and the public `cm_get_space`. Null when it cannot be found. */
export async function channelInfo(user: VerifiedUser, channelId: Id, state?: CmViewerState): Promise<ChannelInfo | null> {
  const k = kit();
  const key = `${user.id}:${channelId}`;
  const hit = infoCache.get(key);
  if (hit && k.now() - hit.at < INFO_TTL_MS) return hit.info;
  const st = state ?? await cmUser(user.id).call('cm_viewer_state', { p_site: k.site });
  let info: ChannelInfo | null = null;
  const room = roomCache.get(channelId);
  const fresh = room && k.now() - room.at < ROOM_TTL_MS ? room : null;
  const mine = fresh ? st.spaces.find((vs) => vs.space_id === fresh.space.id) : undefined;
  if (fresh && mine) info = { channelId, space: fresh.space, channelKind: fresh.channelKind, tier: mine.tier, viewerSpace: mine };
  else {
    // the public reads of every space of the fan at once
    const reads = await Promise.all(st.spaces.map((vs) => cmAnon().call('cm_get_space', { p_site: vs.site_id, p_slug: vs.slug })));
    for (let i = 0; i < st.spaces.length; i++) {
      const vs = st.spaces[i]!; const r = reads[i];
      const ch = r?.channels.find((c) => c.id === channelId);
      if (r && ch) {
        const channelKind = ch.kind === 'event' ? 'event' : ch.kind === 'mod' ? 'mod' : 'chat';
        info = { channelId, space: r.space, channelKind, tier: vs.tier, viewerSpace: vs };
        roomCache.set(channelId, { at: k.now(), space: r.space, channelKind });
        break;
      }
    }
  }
  infoCache.set(key, { at: k.now(), info });
  if (infoCache.size > 2000) infoCache.clear();
  if (roomCache.size > 500) roomCache.clear();
  return info;
}
export function resetChatCaches(): void { infoCache.clear(); roomCache.clear(); }

// ---------------------------------------------------------------------------------------------
// The filter flow of a write (step 5, decision 5).

export interface Screened {
  hold: FilterCategory | null;
  flag: FilterCategory | null;
  care: boolean;
  /** The refusal to answer instead of writing, when the verdict is `block`. */
  refusal: NextResponse | null;
}

const WRITE_CATEGORIES: readonly string[] = ['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam'];
const asWrite = (c: string | null): FilterCategory | null => (c && WRITE_CATEGORIES.includes(c) ? (c as FilterCategory) : null);

export async function filterContextFor(info: Pick<ChannelInfo, 'space' | 'tier' | 'channelKind'> | null, channel: FilterChannelKind = 'chat', fallbackTier: Tier = 'member'): Promise<FilterContext> {
  const k = kit();
  const base = await k.filterBase();
  const names = info ? await k.names(info.space) : [];
  return { site: k.site, channel: info ? (channel === 'chat' ? info.channelKind : channel) : channel, tier: info?.tier ?? fallbackTier, terms: base.terms, names: compileNames([...names]), titles: PROTECTED_TITLES, ...(base.linkAllow ? { linkAllow: base.linkAllow } : {}) };
}

function errorCodeFor(r: FilterResult): 'blocked_term' | 'link_blocked' | 'contact_blocked' {
  if (r.category === 'link') return 'link_blocked';
  if (r.category === 'contact') return 'contact_blocked';
  return 'blocked_term';
}

/** Writes the `cm_filter_hits` row of a refusal (no text). Never throws. */
export async function recordHit(user: string, category: string | null, channel: HitChannel, space: Id | null): Promise<void> {
  if (!category) return;
  try { await cmService().call('cm_filter_hit', { p_actor: user, p_category: category as HitCategory, p_channel_kind: channel, p_space: space }); } catch { /* the refusal still stands */ }
}

/** Runs the text through lane D's engine and maps the verdict: block = 422 with message and spans, hold and flag go to the RPC. */
export async function screenText(user: VerifiedUser, text: string, ctx: FilterContext, spaceId: Id | null): Promise<Screened> {
  const r = filterText(text, ctx);
  switch (r.verdict) {
    case 'block': {
      await recordHit(user.id, r.category, ctx.channel === 'mod' ? 'mod' : ctx.channel === 'event' ? 'event' : 'chat', spaceId);
      const body: CmErrorBody & Record<string, unknown> = { error: errorCodeFor(r), message: r.message, spans: r.spans.map((s) => ({ start: s.start, end: s.end })) };
      // The engine's structural spam checks that have their own contract code: too many mentions and a repeated text.
      if (r.reason === 'spam_mentions') { body.error = 'mention_limit'; body.limit = MENTIONS_PER_MESSAGE[ctx.tier]; }
      else if (r.reason === 'spam_duplicate') body.error = 'duplicate';
      if (r.care) { body.care = true; body.care_card = CARE_CARD; }
      return { hold: null, flag: null, care: r.care, refusal: failBody(CM_ERRORS[body.error].status, body) };
    }
    case 'hold': return { hold: asWrite(r.category), flag: null, care: r.care, refusal: null };
    case 'flag': return { hold: null, flag: asWrite(r.category), care: r.care, refusal: null };
    case 'care': return { hold: null, flag: asWrite('self_harm'), care: true, refusal: null };
    default: return { hold: null, flag: null, care: false, refusal: null };
  }
}

export { CmError };

/**
 * Runs `fn` after the answer has gone (Next `after`), so a slow Realtime call does not make the sender wait: the write is already saved and
 * the broadcast never fails it. Outside a request (a unit test) it simply runs now. Never throws.
 */
export async function afterAnswer(fn: () => Promise<unknown>): Promise<void> {
  const safe = async (): Promise<void> => { try { await fn(); } catch { /* the client catches up by seq */ } };
  try {
    const { after } = await import('next/server');
    after(safe);
  } catch {
    await safe();
  }
}
