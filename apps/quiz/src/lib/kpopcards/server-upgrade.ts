// KpopCards CARDS-UPGRADE-1 (lane A): the server side of the lot's new routes (contract section 5). Each function is ONE database call (131 to 138) or a read, mapped by
// model-upgrade.ts; the keyed writes carry the idempotency key to the database. The flag of a route is checked by the route (route.ts `flag`), not here.
import { createServiceRoleClient } from '@/lib/supabase/server';

import { upgradeFlags } from '../cards/upgrade-flags';
import { newFriendCode, errorOf, fail, lobbyOf, loadPlayer, loadWorld } from './server';
import {
  convertPreview as toConvertPreview, convertResponse, inviteAccept as toInviteAccept, invitePeekOf, inviteState, myGroupState, toploaderRefs, waitAnswer as toWaitAnswer, waitRound,
  welcomeState, wishlistPage, zoneResponse,
} from './model-upgrade';
import { INVITE, TOPLOADERS, WISHLIST_CAP } from './upgrade-contract';

import type { ApiError, ApiResult } from './contract';
import type { Ctx } from './server';
import type {
  ConvertJson, ConvertPreviewJson, GroupOptionJson, InviteAcceptJson, InviteJson, InvitePeekJson, MyGroupJson, WaitAnswerJson, WaitStartJson, WelcomeJson, WishlistRowJson, ZoneJson,
} from './model-upgrade';
import type {
  ConvertPreview, ConvertResponse, InviteAcceptResponse, InvitePeek, InviteState, MyGroupState, PanoStarResponse, StarterClaimResponse, ToploadersResponse, WaitAnswer, WaitRound,
  WelcomeClaimResponse, WelcomeState, WishlistPage, ZoneResponse,
} from './upgrade-contract';

const at = (c: Ctx): string => new Date(c.now).toISOString();

type Called<T> = { data: T } | ApiError;
/** One rpc: the data, or the ApiError of its refusal ("cards: word" through WORDS). */
async function call<T>(c: Ctx, fn: string, args: Record<string, unknown>): Promise<Called<T>> {
  const { data, error } = await c.db.rpc(fn, args);
  if (error) return fail(errorOf(error.message) ?? 'server');
  if (data === null || data === undefined) return fail('server');
  return { data: data as T };
}
const bad = (r: Called<unknown>): r is ApiError => 'error' in r;

/* ------------------------------------------------------------------ zone and My group */

export async function zone(c: Ctx, tz: string): Promise<ApiResult<ZoneResponse>> {
  const r = await call<ZoneJson>(c, 'cards_tz_set', { p_user: c.userId, p_tz: tz, p_now: at(c) });
  return bad(r) ? r : zoneResponse(r.data);
}

export async function group(c: Ctx): Promise<ApiResult<MyGroupState>> {
  const w = await loadWorld(c.db, c.now);
  const [g, o] = await Promise.all([call<MyGroupJson>(c, 'cards_my_group_get', { p_user: c.userId, p_now: at(c) }), call<GroupOptionJson[]>(c, 'cards_group_options', {})]);
  if (bad(g)) return g;
  if (bad(o)) return o;
  return myGroupState(w, g.data, o.data);
}

export async function groupSet(c: Ctx, entity: string): Promise<ApiResult<MyGroupState>> {
  const set = await call<MyGroupJson>(c, 'cards_my_group_set', { p_user: c.userId, p_entity: entity, p_now: at(c) });
  if (bad(set)) return set;
  const o = await call<GroupOptionJson[]>(c, 'cards_group_options', {});
  if (bad(o)) return o;
  return myGroupState(await loadWorld(c.db, c.now), set.data, o.data);
}

export async function starterClaim(c: Ctx, key: string): Promise<ApiResult<StarterClaimResponse>> {
  const r = await call<{ packs: number; replayed: boolean }>(c, 'cards_starter_claim', { p_user: c.userId, p_key: key, p_now: at(c) });
  if (bad(r)) return r;
  return { packs: r.data.packs, replayed: r.data.replayed === true, state: await lobbyOf(c, await loadWorld(c.db, c.now)) };
}

/* ------------------------------------------------------------------ the welcome week */

export async function welcome(c: Ctx): Promise<ApiResult<WelcomeState>> {
  const r = await call<WelcomeJson>(c, 'cards_welcome_get', { p_user: c.userId, p_now: at(c) });
  return bad(r) ? r : welcomeState(r.data);
}

export async function welcomeClaim(c: Ctx, key: string): Promise<ApiResult<WelcomeClaimResponse>> {
  const r = await call<{ day: number; packs: number; shards: number; replayed: boolean }>(c, 'cards_welcome_claim', { p_user: c.userId, p_key: key, p_now: at(c) });
  if (bad(r)) return r;
  const wk = await call<WelcomeJson>(c, 'cards_welcome_get', { p_user: c.userId, p_now: at(c) });
  if (bad(wk)) return wk;
  return {
    gift: { day: r.data.day as 1, packs: r.data.packs, shards: r.data.shards }, replayed: r.data.replayed === true, welcome: welcomeState(wk.data),
    state: await lobbyOf(c, await loadWorld(c.db, c.now)),
  };
}

/* ------------------------------------------------------------------ play while you wait */

export async function waitStart(c: Ctx, key: string): Promise<ApiResult<WaitRound>> {
  const r = await call<WaitStartJson>(c, 'cards_wait_start', { p_user: c.userId, p_key: key, p_now: at(c) });
  return bad(r) ? r : waitRound(r.data);
}

export async function waitAnswer(c: Ctx, id: string, pick: string): Promise<ApiResult<WaitAnswer>> {
  const r = await call<WaitAnswerJson>(c, 'cards_wait_answer', { p_user: c.userId, p_id: id, p_pick: pick, p_now: at(c) });
  if (bad(r)) return r;
  return toWaitAnswer(r.data, await lobbyOf(c, await loadWorld(c.db, c.now)));
}

/* ------------------------------------------------------------------ invites */

export async function invite(c: Ctx): Promise<ApiResult<InviteState>> {
  const r = await call<InviteJson>(c, 'cards_invite_get', { p_user: c.userId });
  return bad(r) ? r : inviteState(r.data);
}

export async function inviteSet(c: Ctx, action: 'new' | 'revoke'): Promise<ApiResult<InviteState>> {
  // A new code is made here (INVITE.codePattern); the database refuses one that exists (pack), so a collision draws again.
  for (let i = 0; i < 4; i++) {
    const r = await call<InviteJson>(c, 'cards_invite_set', { p_user: c.userId, p_action: action, p_code: action === 'new' ? newFriendCode(c.rng) : null, p_now: at(c) });
    if (bad(r)) {
      if (action === 'new' && r.error === 'pack' && i < 3) continue;
      return r;
    }
    return inviteState(r.data);
  }
  return fail('server');
}

/** A typed or pasted code: upper case, without spaces and hyphens. */
export const normalizeCode = (raw: string): string => raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
const CODE_RE = new RegExp(INVITE.codePattern);

export async function inviteAccept(c: Ctx, key: string, code: string): Promise<ApiResult<InviteAcceptResponse>> {
  const k = normalizeCode(code);
  if (!CODE_RE.test(k)) return fail('invite_invalid');
  const r = await call<InviteAcceptJson>(c, 'cards_invite_accept', { p_user: c.userId, p_key: key, p_code: k, p_now: at(c) });
  if (bad(r)) return r;
  return toInviteAccept(r.data, await lobbyOf(c, await loadWorld(c.db, c.now)));
}

/** The landing page /kpopcards/add/{code}: the inviter's nickname and up to 3 cards. No session. Never throws; a closed flag, a bad code or a failed read is an invalid peek. */
export async function invitePeek(code: string): Promise<InvitePeek> {
  const k = normalizeCode(code);
  const none: InvitePeek = { code: k, valid: false, nickname: null, cards: [] };
  if (!upgradeFlags().invites || !CODE_RE.test(k)) return none;
  try {
    const db = createServiceRoleClient();
    const { data, error } = await db.rpc('cards_invite_peek', { p_code: k });
    if (error || !data) return none;
    return invitePeekOf(await loadWorld(db), data as InvitePeekJson);
  } catch {
    return none;
  }
}

/* ------------------------------------------------------------------ the one-time conversion */

export async function convertPreview(c: Ctx): Promise<ApiResult<ConvertPreview>> {
  const r = await call<ConvertPreviewJson>(c, 'cards_convert_preview', { p_user: c.userId });
  return bad(r) ? r : toConvertPreview(r.data);
}

export async function convert(c: Ctx, key: string, cards: number[]): Promise<ApiResult<ConvertResponse>> {
  const r = await call<ConvertJson>(c, 'cards_convert', { p_user: c.userId, p_key: key, p_cards: cards, p_now: at(c) });
  if (bad(r)) return r;
  return convertResponse(r.data, await lobbyOf(c, await loadWorld(c.db, c.now)));
}

/* ------------------------------------------------------------------ the collector */

export async function wishlist(c: Ctx): Promise<ApiResult<WishlistPage>> {
  const [w, p, r] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c), call<WishlistRowJson[]>(c, 'cards_wishlist', { p_user: c.userId })]);
  if (bad(r)) return r;
  return wishlistPage(w, r.data, p.shards - (p.shardsKept ?? 0), WISHLIST_CAP);
}

export async function toploaders(c: Ctx, cards: number[]): Promise<ApiResult<ToploadersResponse>> {
  if (cards.length > TOPLOADERS) return fail('bad_request');
  const r = await call<number[]>(c, 'cards_toploaders_set', { p_user: c.userId, p_cards: cards });
  if (bad(r)) return r;
  return { cards: toploaderRefs(await loadWorld(c.db, c.now), r.data) };
}

export async function panoStar(c: Ctx, p: number, on: boolean): Promise<ApiResult<PanoStarResponse>> {
  const r = await call<{ p: number; on: boolean; starred: number }>(c, 'cards_pano_star', { p_user: c.userId, p_pano: p, p_on: on });
  return bad(r) ? r : { p: r.data.p, on: r.data.on === true, starred: Number(r.data.starred) };
}
