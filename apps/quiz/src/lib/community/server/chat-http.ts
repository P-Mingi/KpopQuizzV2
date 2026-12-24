// COMMUNITY-1 lane B: the steps every chat route shares (contract section 6): flag, Origin, body shape, verified user,
// error answers, and the filter flow of a write (verdict to route answer, decision 5). Server only.

import { NextResponse } from 'next/server';

import { siteOrigin } from '@/lib/auth/site-base';
import { chatOn, gifsOn } from '../flags';
import { filterText, filterBudgetMs, PROTECTED_TITLES, compileNames, CARE_CARD } from '../filters';
import { CmError, ERROR_SPECS } from '../types';
import { MENTIONS_PER_MESSAGE } from '../limits';
import { cmService, cmUser, cmAnon, errorAnswer } from './rpc';
import { kit } from './chat-kit';
import { afterAnswer } from './after';
import { applyEffects } from './notify';
import { unstaffedNow } from './presence';
import { escalateBlock, journalDecision, journalSurface } from './automod';
import { recentTextsOf, rememberText } from './recent-texts';

import type { CmErrorBody, CmSpaceView, Id, CmViewerSpace, CmViewerState } from '../contract.types';
import type { FilterChannelKind, FilterContext, FilterResult, Tier } from '../filters';
import type { FilterCategory, HitCategory, HitChannel } from '../types';
import type { VerifiedUser } from './chat-kit';
import type { CompiledNames } from '../filters';
import type { DecisionTarget } from './automod';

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
export function resetChatCaches(): void { infoCache.clear(); roomCache.clear(); compiledCache.clear(); }

// ---------------------------------------------------------------------------------------------
// The filter flow of a write (step 5, decision 5).

export interface Screened {
  hold: FilterCategory | null;
  flag: FilterCategory | null;
  care: boolean;
  /** The refusal to answer instead of writing, when the verdict is `block`. */
  refusal: NextResponse | null;
  /** AUTOMOD-1 piece 1: writes the decision to the journal after the answer (once, with the target when the write made one). A plain pass writes nothing. */
  journal: (target?: DecisionTarget | null) => Promise<void>;
}

const WRITE_CATEGORIES: readonly string[] = ['abuse', 'sexual_idol', 'private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam', 'grooming', 'doxxing', 'scam', 'rumour'];
const asWrite = (c: string | null): FilterCategory | null => (c && WRITE_CATEGORIES.includes(c) ? (c as FilterCategory) : null);

/** The names of a space compiled once: the list is cached 5 minutes by chat-kit, so the compiled form is cached under the names themselves. */
const compiledCache = new Map<string, CompiledNames>();
export function compiledNamesOf(names: readonly string[]): CompiledNames {
  const key = names.join('\u0001');
  let c = compiledCache.get(key);
  if (!c) {
    if (compiledCache.size >= 200) compiledCache.clear();
    c = compileNames([...names]);
    compiledCache.set(key, c);
  }
  return c;
}

export async function filterContextFor(info: Pick<ChannelInfo, 'space' | 'tier' | 'channelKind'> & Partial<Pick<ChannelInfo, 'channelId'>> | null, channel: FilterChannelKind = 'chat', fallbackTier: Tier = 'member', who?: { userId: string }): Promise<FilterContext> {
  const k = kit();
  const base = await k.filterBase();
  const names = info ? await k.names(info.space) : [];
  const now = k.now();
  // The author's previous texts in this room (a chat text only): see recent-texts.ts for the cost.
  const recent = who && info?.channelId !== undefined && (channel === 'chat' || channel === 'event' || channel === 'mod') ? recentTextsOf(who.userId, info.channelId, now) : [];
  return {
    site: k.site, channel: info ? (channel === 'chat' ? info.channelKind : channel) : channel, tier: info?.tier ?? fallbackTier, terms: base.terms, names: compiledNamesOf(names), titles: PROTECTED_TITLES,
    ...(base.linkAllow ? { linkAllow: base.linkAllow } : {}),
    ...(base.ruleModes ? { ruleModes: base.ruleModes } : {}),
    night: await unstaffedNow(now, base.night),
    ...(k.filterClock ? { now: k.filterClock } : {}),
    ...(recent.length ? { recentTexts: recent } : {}),
  };
}

function errorCodeFor(r: FilterResult): 'blocked_term' | 'link_blocked' | 'contact_blocked' {
  if (r.category === 'link') return 'link_blocked';
  if (r.category === 'contact') return 'contact_blocked';
  return 'blocked_term';
}

/** Writes the `cm_filter_hits` row of a refusal (no text). Never throws. */
export async function recordHit(user: string, category: string | null, channel: HitChannel, space: Id | null, room?: Id): Promise<void> {
  if (!category) return;
  try {
    // The room is sent only with the space of a member (the caller passes the space only then): a stranger's refusal never counts toward a lock.
    // CM-2 (D2, D3): the room goes with the hit, so the database counts it for the raid level, and what it answers (a raid alert, an automatic lock, a mute) is sent like any other effect.
    const r = await cmService().call('cm_filter_hit', { p_actor: user, p_category: category as HitCategory, p_channel_kind: channel, p_space: space, ...(room !== undefined && space !== null ? { p_channel: room } : {}) });
    if (r.effects) await applyEffects(r.effects);
  } catch { /* the refusal still stands */ }
}

/** Runs the text through lane D's engine and maps the verdict: block = 422 with message and spans, hold and flag go to the RPC. `room` is the channel, to remember the text for the next check. */
export async function screenText(user: VerifiedUser, text: string, ctx: FilterContext, spaceId: Id | null, room?: Id): Promise<Screened> {
  // The cap belongs to the call site: chat and events 10 ms, anything else 10 ms per started 1000 characters.
  const r = filterText(text, { ...ctx, budgetMs: ctx.budgetMs ?? filterBudgetMs(ctx.channel, text.length) });
  const surface = journalSurface(ctx.channel);
  const journal = (target?: DecisionTarget | null): Promise<void> =>
    surface ? journalDecision(r, { site: ctx.site, spaceId, surface, authorId: user.id, night: ctx.night === true, target: target ?? null }) : Promise.resolve();
  if (room !== undefined && surface !== 'gif_alt') rememberText(user.id, room, text, kit().now());
  switch (r.verdict) {
    case 'block': {
      await recordHit(user.id, r.category, ctx.channel === 'mod' ? 'mod' : ctx.channel === 'event' ? 'event' : 'chat', spaceId, room);
      // A grooming attempt with contact is refused but must still reach a human: the text is kept as evidence (piece 4). A failure changes nothing for the fan.
      // kq-security L1 (24/12): the P0 report runs after the answer. Awaited here, a refusal aimed at a minor or unknown target answered one call later
      // than the same refusal aimed at an adult: a timing hint of the age band. Outside a request (unit tests) afterAnswer runs it at once.
      if (surface) { const o = { site: ctx.site, spaceId, authorId: user.id, surface, text, ...(ctx.recentTexts ? { recentTexts: ctx.recentTexts } : {}) }; await afterAnswer(() => escalateBlock(r, o)); }
      await journal();
      const body: CmErrorBody & Record<string, unknown> = { error: errorCodeFor(r), message: r.message, spans: r.spans.map((s) => ({ start: s.start, end: s.end })) };
      // The engine's structural spam checks that have their own contract code: too many mentions and a repeated text.
      if (r.reason === 'spam_mentions') { body.error = 'mention_limit'; body.limit = MENTIONS_PER_MESSAGE[ctx.tier]; }
      else if (r.reason === 'spam_duplicate') body.error = 'duplicate';
      if (r.care) { body.care = true; body.care_card = CARE_CARD; }
      return { hold: null, flag: null, care: r.care, refusal: failBody(ERROR_SPECS[body.error].status, body), journal };
    }
    case 'hold': return { hold: asWrite(r.category), flag: null, care: r.care, refusal: null, journal };
    case 'flag': return { hold: null, flag: asWrite(r.category), care: r.care, refusal: null, journal };
    case 'care': return { hold: null, flag: asWrite('self_harm'), care: true, refusal: null, journal };
    default: return { hold: null, flag: null, care: false, refusal: null, journal };
  }
}

export { CmError };

export { afterAnswer };
