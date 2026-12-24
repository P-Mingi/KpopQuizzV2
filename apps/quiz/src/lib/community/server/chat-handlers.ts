// COMMUNITY-1 lane B: the handlers of the chat routes (contract section 6, lane B rows). The files under app/api/community
// are thin wrappers around these so the vitest route tests run them without Next. Order of every write: flag, Origin, JSON
// shape, verified user, filters, RPC, Realtime from the RPC's effects, JSON answer.

import { createHash } from 'node:crypto';

import { buildEntities, mentionCandidates } from '../chat-format';
import { CmError, MESSAGE_KINDS, REACTIONS, SIZES } from '../types';
import { assertNotTeam } from './session';
import { cleanAlt } from '../gifs/alt';
import { isRendition, MEDIA_CONTENT_TYPES, MEDIA_MAX_BYTES, MEDIA_TIMEOUT_MS } from '../gifs/config';
import { parseGifInput } from '../gifs/schema';
import { mediaUrlAllowed } from '../gifs/providers/klipy';
import { ensureFreshMedia, searchGifs, trendingGifs } from '../gifs/service';
import { ageContextFor, recipientOf } from './age-context';
import { gifFilterContext, kit } from './chat-kit';
import { isStickerId } from '../stickers/catalogue';
import { firstQuizUrl, parseQuizUrl, quizAllowedInSpace, quizSitesFor } from './cards';
import { afterAnswer, badShape, channelInfo, fail, failBody, filterContextFor, flagGate, guarded, idOf, isResponse, isUuid, json, needUser, onlyKeys, originGate, readObject, recordHit, screenText, warmRoom } from './chat-http';
import { raiseAlerts } from './notify';
import { cmAnon, cmService, cmUser } from './rpc';
import { dispatch, msgEdit, msgNew, msgPins, msgReactions, sendAll } from './send';
import { startTimer, timingOn, withTiming } from './timing';

import type { CmEmbed, CmEntities, GifInput, Id, Uuid } from '../contract.types';
import type { GifServiceDeps } from '../gifs/service';
import type { MessageKind, Reaction } from '../types';
import type { VerifiedUser } from './chat-kit';
import type { NextResponse } from 'next/server';

/** One more than the highest tier cap (staff 10): the RPC counts and refuses with `mention_limit`. */
const MENTION_CAP = 10;
const SHARE_LINE_MAX = 140;

type Params = Promise<Record<string, string | string[] | undefined>>;
const param = async (p: Params, k: string): Promise<string | undefined> => { const v = (await p)[k]; return Array.isArray(v) ? v[0] : v; };

/** The first four steps of a write: flag, Origin, body, user. */
export async function writePrelude(req: Request, flag: 'chat' | 'gifs', maxBytes?: number, shape?: (b: Record<string, unknown>) => boolean): Promise<{ body: Record<string, unknown>; user: VerifiedUser } | NextResponse> {
  const off = flagGate(flag); if (off) return off;
  const bad = originGate(req); if (bad) return bad;
  const body = await readObject(req, maxBytes); if (!body) return badShape();
  if (shape && !shape(body)) return badShape(); // contract section 6: the shape comes before the user
  const user = await needUser(); if (isResponse(user)) return user;
  await assertNotTeam(user.id); // F9: a Team account never reaches an RPC, a filter hit or the provider (403 team_account)
  return { body, user };
}

// ---------------------------------------------------------------------------------------------
// GET /api/community/channels/[id]/messages

export function messagesGet(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const off = flagGate('chat'); if (off) return off;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const user = await needUser(); if (isResponse(user)) return user;
    const q = new URL(req.url).searchParams;
    const num = (k: string): number | null | undefined => { const v = q.get(k); if (v === null) return undefined; return /^[0-9]{1,15}$/.test(v) ? Number(v) : null; };
    const before = num('before'); const after = num('after'); const around = num('around'); const lim = num('limit');
    if (before === null || after === null || around === null || lim === null) return badShape();
    if ([before, after, around].filter((x) => x !== undefined).length > 1) return badShape();
    const limit = Math.min(SIZES.historyMax, Math.max(1, lim ?? SIZES.historyPage));
    const me = cmUser(user.id);
    const out = around !== undefined
      ? await me.call('cm_around', { p_channel: id, p_seq: around, p_radius: Math.min(SIZES.aroundRadiusMax, Math.max(1, Math.floor(limit / 2))) })
      : await me.call('cm_history', { p_channel: id, ...(before !== undefined ? { p_before_seq: before } : {}), ...(after !== undefined ? { p_after_seq: after } : {}), p_limit: limit });
    // The pinned rows older than the page (text, author, date): the viewer is a member (the RPC above answered), so the public rows of the pins are safe.
    let pinned: unknown[] = [];
    // Read on the first load (and when a pin change event asks for the room again), never on a catch-up (`after`) or an older page (`before`): CM-1b OPS3.
    if (before === undefined && after === undefined && out.pins.length > 0) {
      const have = new Set(out.items.flatMap((it) => ('id' in it && typeof it.id === 'number' ? [it.id] : [])));
      const rows = await Promise.all(out.pins.filter((p) => !have.has(p)).slice(0, 5).map((p) => cmService().call('cm_message_out', { p_message: p }).catch(() => null)));
      pinned = rows.filter((r) => r && r.status === 'visible' && r.channel_id === id);
    }
    return json(200, pinned.length > 0 ? { ...out, pinned } : out);
  });
}

// ---------------------------------------------------------------------------------------------
// POST /api/community/channels/[id]/messages

const SEND_KEYS = ['kind', 'body', 'reply_to', 'client_nonce', 'embed', 'gif'] as const;

function parseEmbed(v: unknown): CmEmbed | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.kind === 'quiz' && onlyKeys(o, ['kind', 'site', 'quiz_id']) && (o.site === 'kpop' || o.site === 'anime') && typeof o.quiz_id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(o.quiz_id)) {
    return { kind: 'quiz', site: o.site, quiz_id: o.quiz_id };
  }
  return null;
}

/** CM-ST02: a sticker travels as { kind: 'sticker', id } and nothing else; the id is judged against the closed list by the caller. */
function parseStickerEmbed(v: unknown): { kind: 'sticker'; id: string } | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  return o.kind === 'sticker' && onlyKeys(o, ['kind', 'id']) && typeof o.id === 'string' && /^[a-z][a-z0-9-]{1,39}$/.test(o.id) ? { kind: 'sticker', id: o.id } : null;
}

async function mentionMap(user: VerifiedUser, space: Id, body: string): Promise<Map<string, { user_id: string; handle: string }>> {
  const out = new Map<string, { user_id: string; handle: string }>();
  const names = mentionCandidates(body, MENTION_CAP + 1);
  await Promise.all(names.map(async (h) => {
    try {
      const r = await cmUser(user.id).call('cm_member_search', { p_space: space, p_prefix: h });
      const m = r.members.find((a) => a.handle.toLowerCase() === h);
      if (m) out.set(h, { user_id: m.id, handle: m.handle });
    } catch { /* not a member of this space: the mention stays plain text */ }
  }));
  return out;
}

function gifDeps(): GifServiceDeps | null {
  const k = kit();
  const adapter = k.adapter();
  if (!adapter) return null;
  return {
    adapter, site: k.site, svc: cmService(), now: k.now, cache: k.gifCache,
    filterCtx: async (space) => {
      const view = (await cmAnon().call('cm_list_spaces', { p_site: null })).spaces.find((s) => s.id === space);
      return gifFilterContext(view ?? { id: space, name: '', fandom_name: null, group_id: null, kind: 'lounge' });
    },
    hit: async (actor, category, channel, space) => { await recordHit(actor, category, channel, space); },
  };
}

export function messagesPost(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const T = startTimer();
    // The room-level part (names, filter lists) is read while getUser() verifies the user: it needs nothing of the user.
    const earlyId = idOf(await param(ctx.params, 'id'));
    const warm = earlyId !== null && flagGate('chat') === null ? warmRoom(earlyId) : Promise.resolve(null);
    const pre = await writePrelude(req, 'chat', undefined, (b) => onlyKeys(b, SEND_KEYS) && isUuid(b.client_nonce)); if (isResponse(pre)) return pre;
    T.mark('auth');
    await warm;
    const { body: raw, user } = pre;
    const channel = idOf(await param(ctx.params, 'id')); if (channel === null) return badShape();
    if (!onlyKeys(raw, SEND_KEYS)) return badShape();
    if (typeof raw.kind !== 'string' || !(MESSAGE_KINDS as readonly string[]).includes(raw.kind)) return badShape();
    const kind = raw.kind as MessageKind;
    if (!isUuid(raw.client_nonce)) return badShape();
    if (raw.body !== undefined && typeof raw.body !== 'string') return badShape();
    if (raw.reply_to !== undefined && (typeof raw.reply_to !== 'number' || !Number.isInteger(raw.reply_to) || raw.reply_to < 1)) return badShape();
    const text = typeof raw.body === 'string' ? raw.body : undefined;
    if (text !== undefined && text.length > SIZES.chatBody * 2) return failBody(422, { error: 'too_long', limit: SIZES.chatBody });
    if (kind === 'system') return fail(new CmError('forbidden', { reason: 'system' }));
    // A result card is made only from the results screen: the server reads the play row (share-result).
    if (kind === 'result_card') return fail(new CmError('forbidden', { reason: 'result_card' }));

    const info = await channelInfo(user, channel);
    T.mark('ctx');
    let embed: CmEmbed | null = null;
    if (kind === 'quiz_card') {
      embed = parseEmbed(raw.embed); if (!embed) return badShape();
      const quiz = await (await kit().quizzes()).byId(embed.kind === 'quiz' ? embed.quiz_id : '', quizSitesFor(info?.space.site_id ?? kit().site));
      if (!quiz || (info && !quizAllowedInSpace(quiz.site, info.space.site_id)) || (embed.kind === 'quiz' && embed.site !== quiz.site)) return fail(new CmError('body_invalid'));
    } else if (kind === 'sticker') {
      // A sticker has no text, no GIF and no mention (nothing for the filter to read). An id outside the closed list stops here; whether this member has
      // unlocked it is judged by cm_send (CM-ST02), which also applies the room lock, sanctions, blocks, slow mode and the sticker limits.
      if (raw.body !== undefined && raw.body !== '') return badShape();
      if (raw.gif !== undefined) return fail(new CmError('gif_invalid'));
      const e = parseStickerEmbed(raw.embed); if (!e) return badShape();
      if (!isStickerId(e.id)) return fail(new CmError('body_invalid'));
      embed = e;
    } else if (raw.embed !== undefined) return badShape();

    // The GIF: strict shape, flag, alt filter, fresh media row (17.4).
    let gif: GifInput | null = null;
    if (raw.gif !== undefined) {
      if (kind !== 'text') return fail(new CmError('gif_invalid'));
      gif = parseGifInput(raw.gif); if (!gif) return badShape();
      const off = flagGate('gifs'); if (off) return off;
      const k = kit();
      const adapter = k.adapter();
      if (!adapter || adapter.id !== gif.p) return fail(new CmError('gif_invalid'));
      const media = await k.media();
      await ensureFreshMedia({ adapter, svc: cmService(), now: k.now, media, site: k.site }, gif.p, gif.id);
      const row = await media.get(gif.p, gif.id);
      const alt = gif.alt ?? cleanAlt(row?.title);
      const fctx = await filterContextFor(info, 'gif_alt');
      const altVerdict = await screenText(user, alt, { ...fctx, channel: 'gif_alt' }, info?.space.id ?? null);
      if (altVerdict.refusal) return altVerdict.refusal;
      if (altVerdict.hold || altVerdict.flag) { await altVerdict.journal(); return failBody(422, { error: 'blocked_term' }); }
      await altVerdict.journal();
      gif = { ...gif, alt };
    }

    // The filters (step 5).
    let care = false;
    let screened: Awaited<ReturnType<typeof screenText>> | null = null;
    let holdCat: Awaited<ReturnType<typeof screenText>>['hold'] = null; let flagCat: Awaited<ReturnType<typeof screenText>>['flag'] = null;
    // F3: the mentions are resolved before the filter, so the engine knows who the text is written to (the replied-to person, or the only person mentioned).
    const resolved: Awaited<ReturnType<typeof mentionMap>> = text !== undefined && text !== '' && info ? await mentionMap(user, info.space.id, text) : new Map();
    if (text !== undefined && text.trim() !== '') {
      const base = await filterContextFor(info, 'chat', 'member', { userId: user.id });
      const to = await recipientOf({ authorId: user.id, ...(typeof raw.reply_to === 'number' ? { replyTo: raw.reply_to } : {}), mentions: resolved, mentionCount: mentionCandidates(text, MENTION_CAP + 1).length });
      const fctx = { ...base, ...(await ageContextFor(user.id, to)) };
      const s = await screenText(user, text, fctx, info?.space.id ?? null, info ? channel : undefined);
      if (s.refusal) return s.refusal;
      holdCat = s.hold; flagCat = s.flag; care = s.care; screened = s;
    }

    T.mark('filter');
    let entities: CmEntities | null = null;
    if (text !== undefined && text !== '') {
      entities = buildEntities(text, resolved, () => true, MENTION_CAP + 1);
    }

    T.mark('mention');
    const r = await cmService().call('cm_send', {
      p_actor: user.id, p_channel: channel, p_kind: kind, p_nonce: raw.client_nonce as Uuid,
      ...(text !== undefined ? { p_body: text } : {}), ...(entities ? { p_entities: entities } : {}), ...(embed ? { p_embed: embed } : {}),
      ...(typeof raw.reply_to === 'number' ? { p_reply_to: raw.reply_to } : {}), ...(holdCat ? { p_hold: holdCat } : {}), ...(flagCat ? { p_flag: flagCat } : {}), ...(gif ? { p_gif: gif } : {}),
    });
    T.mark('rpc');
    // The journal of the decision (AUTOMOD-1 piece 1), after the answer, with the message the write made. Never blocks or fails the write.
    if (screened && r.created) await screened.journal({ type: 'message', id: r.message.id });
    // Realtime from what the RPC says (7): a held message is never sent as `m`; a replay (created = false) sends nothing. The write is saved, so
    // the sender does not wait for the broadcast (it runs after the answer and never fails the write).
    const loaders = kit().loaders;
    const send = r.created && !r.held && r.message.status === 'visible' ? dispatch(r.effects, [msgNew(r.message)], loaders) : dispatch(r.effects, [], loaders);
    await afterAnswer(async () => { const t0 = performance.now(); await send; await raiseAlerts(r.effects, info?.space.name ?? null); if (timingOn()) console.info(`community-timing bcast;dur=${Math.round(performance.now() - t0)}`); });
    return withTiming(json(200, { message: r.message, created: r.created, held: r.held, ...(care ? { care: true } : {}) }), T);
  });
}

// ---------------------------------------------------------------------------------------------
// PATCH and DELETE /api/community/messages/[id]

export function messagePatch(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', undefined, (b) => onlyKeys(b, ['body', 'remove_gif']) && typeof b.body === 'string'); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if (!onlyKeys(raw, ['body', 'remove_gif']) || typeof raw.body !== 'string' || (raw.remove_gif !== undefined && typeof raw.remove_gif !== 'boolean')) return badShape();
    if (raw.body.length > SIZES.chatBody * 2) return failBody(422, { error: 'too_long', limit: SIZES.chatBody });
    // The room of the message (R1): its own names and the fan's tier there.
    const mctx = await cmService().call('cm_message_ctx', { p_message: id });
    const info = await channelInfo(user, mctx.channel_id);
    const base = await filterContextFor(info, 'chat');
    const mentions = await mentionMap(user, mctx.space_id, raw.body);
    // F3: an edit is judged towards the same person as the send (the message's reply, else the only mention).
    let replyTo: number | undefined;
    try { replyTo = (await cmService().call('cm_message_out', { p_message: id }))?.reply?.id; } catch { /* no reply known */ }
    const to = await recipientOf({ authorId: user.id, ...(replyTo !== undefined ? { replyTo } : {}), mentions, mentionCount: mentionCandidates(raw.body, MENTION_CAP + 1).length });
    const fctx = { ...base, ...(await ageContextFor(user.id, to)) };
    const s = await screenText(user, raw.body, fctx, info?.space.id ?? mctx.space_id);
    if (s.refusal) return s.refusal;
    if (s.hold) { await s.journal({ type: 'message', id }); return failBody(422, { error: 'blocked_term' }); } // an edit is never held: nothing to hold it with
    const entities = buildEntities(raw.body, mentions, () => true, MENTION_CAP + 1);
    const r = await cmService().call('cm_edit_message', { p_actor: user.id, p_message: id, p_body: raw.body, ...(entities ? { p_entities: entities } : {}), ...(raw.remove_gif === true ? { p_remove_gif: true } : {}) });
    await s.journal({ type: 'message', id });
    if (r.message.status === 'visible') await dispatch(r.effects, [msgEdit(r.message)], kit().loaders);
    return json(200, { message: r.message });
  });
}

export function messageDelete(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const off = flagGate('chat'); if (off) return off;
    const bad = originGate(req); if (bad) return bad;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const user = await needUser(); if (isResponse(user)) return user;
    await assertNotTeam(user.id);
    const r = await cmService().call('cm_delete_message', { p_actor: user.id, p_message: id });
    await dispatch(r.effects, [], kit().loaders);
    return json(200, { id: r.id, channel_id: r.channel_id });
  });
}

// ---------------------------------------------------------------------------------------------
// GET and POST /api/community/messages/[id]/reactions

export function reactionsGet(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const off = flagGate('chat'); if (off) return off;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const reaction = new URL(req.url).searchParams.get('reaction');
    if (!reaction || !(REACTIONS as readonly string[]).includes(reaction)) return badShape();
    const user = await needUser(); if (isResponse(user)) return user;
    return json(200, await cmUser(user.id).call('cm_reactors', { p_message: id, p_reaction: reaction as Reaction }));
  });
}

export function reactionsPost(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', undefined, (b) => onlyKeys(b, ['reaction', 'on'])); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if (!onlyKeys(raw, ['reaction', 'on']) || typeof raw.reaction !== 'string' || !(REACTIONS as readonly string[]).includes(raw.reaction) || typeof raw.on !== 'boolean') return badShape();
    const r = await cmService().call('cm_react', { p_actor: user.id, p_message: id, p_reaction: raw.reaction as Reaction, p_on: raw.on });
    await sendAll([msgReactions(r.channel_id, r.message_id, r.counts)]);
    return json(200, { message_id: r.message_id, counts: r.counts, mine: r.mine });
  });
}

// ---------------------------------------------------------------------------------------------
// POST /api/community/messages/[id]/pin (staff at aal2; 404 for everyone else)

export function pinPost(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', undefined, (b) => onlyKeys(b, ['on'])); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if (!onlyKeys(raw, ['on']) || typeof raw.on !== 'boolean') return badShape();
    const st = await cmUser(user.id).call('cm_viewer_state', { p_site: kit().site });
    if (!st.is_staff && !st.staff_role) return json(404, { error: 'not_found' });
    if (user.aal !== 'aal2') return json(403, { error: 'aal2_required' });
    const r = await cmService().call('cm_pin', { p_actor: user.id, p_message: id, p_on: raw.on });
    await dispatch(r.effects, [msgPins(r.channel_id, r.pins)], kit().loaders);
    return json(200, { channel_id: r.channel_id, pins: r.pins });
  });
}

// ---------------------------------------------------------------------------------------------
// POST /api/community/channels/[id]/read

export function readPost(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', undefined, (b) => onlyKeys(b, ['seq'])); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if (!onlyKeys(raw, ['seq']) || typeof raw.seq !== 'number' || !Number.isInteger(raw.seq) || raw.seq < 0) return badShape();
    return json(200, await cmUser(user.id).call('cm_mark_read', { p_channel: id, p_seq: raw.seq }));
  });
}

// ---------------------------------------------------------------------------------------------
// GET /api/community/spaces/[id]/members?q=  (the mention menu: 8 rows, never the full list)

export function membersGet(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const off = flagGate('chat'); if (off) return off;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const q = (new URL(req.url).searchParams.get('q') ?? '').replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{0,20}$/.test(q)) return badShape();
    const user = await needUser(); if (isResponse(user)) return user;
    const r = await cmUser(user.id).call('cm_member_search', { p_space: id, p_prefix: q });
    return json(200, { members: r.members.slice(0, SIZES.memberSearchRows) });
  });
}

// ---------------------------------------------------------------------------------------------
// POST /api/community/share-result  { play_id, space, line? }

/** A stable v4-shaped nonce: sharing the same play to the same space twice is one card. */
export function shareNonce(playId: string, space: Id): string {
  const h = createHash('sha256').update(`share-result:${playId}:${space}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function shareResultPost(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', undefined, (b) => onlyKeys(b, ['play_id', 'space', 'line'])); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    if (!onlyKeys(raw, ['play_id', 'space', 'line']) || typeof raw.play_id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(raw.play_id)) return badShape();
    if (typeof raw.space !== 'number' || !Number.isInteger(raw.space) || raw.space < 1) return badShape();
    if (raw.line !== undefined && typeof raw.line !== 'string') return badShape();
    const line = (raw.line ?? '').trim();
    if (line.length > SHARE_LINE_MAX) return failBody(422, { error: 'too_long', limit: SHARE_LINE_MAX });
    const k = kit();
    const state = await cmUser(user.id).call('cm_viewer_state', { p_site: k.site });
    const vs = state.spaces.find((s) => s.space_id === raw.space);
    if (!vs) return fail(new CmError('not_member'));
    if (vs.chat_channel_id === null) return fail(new CmError('channel_not_found'));
    const reader = await k.quizzes();
    const play = await reader.play(raw.play_id);
    // The play must be the sender's own: another fan's play is "not found", never "not yours".
    if (!play || play.player_id !== user.id) return fail(new CmError('not_found'));
    const quiz = await reader.byId(play.quiz_id, quizSitesFor(vs.site_id));
    if (!quiz) return fail(new CmError('not_found'));
    if (!quizAllowedInSpace(quiz.site, vs.site_id)) return fail(new CmError('forbidden', { reason: 'cross_site' }));
    let holdCat: Awaited<ReturnType<typeof screenText>>['hold'] = null; let flagCat: Awaited<ReturnType<typeof screenText>>['flag'] = null; let care = false;
    if (line) {
      const info = await channelInfo(user, vs.chat_channel_id, state);
      const s = await screenText(user, line, await filterContextFor(info, 'chat'), vs.space_id);
      if (s.refusal) return s.refusal;
      holdCat = s.hold; flagCat = s.flag; care = s.care;
    }
    const embed: CmEmbed = { kind: 'result', site: quiz.site, play_id: play.id, quiz_id: quiz.id, score: play.score, total: play.total };
    const r = await cmService().call('cm_send', {
      p_actor: user.id, p_channel: vs.chat_channel_id, p_kind: 'result_card', p_nonce: shareNonce(play.id, vs.space_id), p_embed: embed,
      ...(line ? { p_body: line } : {}), ...(holdCat ? { p_hold: holdCat } : {}), ...(flagCat ? { p_flag: flagCat } : {}),
    });
    if (r.created && !r.held && r.message.status === 'visible') await dispatch(r.effects, [msgNew(r.message)], k.loaders);
    else await dispatch(r.effects, [], k.loaders);
    await raiseAlerts(r.effects, null);
    return json(200, { message: r.message, created: r.created, held: r.held, channel_id: vs.chat_channel_id, space: vs.space_id, ...(care ? { care: true } : {}) });
  });
}

// ---------------------------------------------------------------------------------------------
// GET /api/community/cards/quiz?url=...  or  ?id=...

export function quizCardGet(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const off = flagGate('chat'); if (off) return off;
    const q = new URL(req.url).searchParams;
    const k = kit();
    const reader = await k.quizzes();
    const id = q.get('id');
    const url = q.get('url');
    let card = null as Awaited<ReturnType<typeof reader.byId>>;
    if (id !== null && url === null) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return badShape();
      const asked = q.get('site');
      card = await reader.byId(id, asked === 'kpop' || asked === 'anime' ? [asked] : quizSitesFor(k.site));
    } else if (url !== null && id === null) {
      if (url.length > 300) return badShape();
      const found = parseQuizUrl(url, k.originEnv()) ?? firstQuizUrl(url, k.originEnv());
      if (!found) return json(404, { error: 'not_found' });
      card = await reader.bySlug(found.site, found.slug);
    } else return badShape();
    if (!card) return json(404, { error: 'not_found' });
    // R-C-11: the editor reads `{ site, quiz_id, title }`; the chat reads `card`.
    const res = json(200, { card, site: card.site, quiz_id: card.id, title: card.title });
    res.headers.set('Cache-Control', 'private, max-age=60');
    return res;
  });
}

// ---------------------------------------------------------------------------------------------
// GIFs (17.4, 17.6)

export function gifSearchPost(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'gifs', undefined, (b) => onlyKeys(b, ['space', 'q', 'cursor'])); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    if (!onlyKeys(raw, ['space', 'q', 'cursor'])) return badShape();
    if (typeof raw.space !== 'number' || !Number.isInteger(raw.space) || raw.space < 1) return badShape();
    if (typeof raw.q !== 'string') return badShape();
    const q = raw.q.trim();
    if (q.length < 1 || q.length > 50) return badShape();
    if (raw.cursor !== undefined && (typeof raw.cursor !== 'string' || !/^[A-Za-z0-9_=-]{1,64}$/.test(raw.cursor))) return badShape();
    const d = gifDeps(); if (!d) return json(404, { error: 'gif_off' });
    return json(200, await searchGifs(d, { actor: user.id, space: raw.space, q, cursor: raw.cursor as string | undefined }));
  });
}

export function gifTrendingPost(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'gifs', undefined, (b) => onlyKeys(b, ['space', 'cursor'])); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    if (!onlyKeys(raw, ['space', 'cursor'])) return badShape();
    if (typeof raw.space !== 'number' || !Number.isInteger(raw.space) || raw.space < 1) return badShape();
    if (raw.cursor !== undefined && (typeof raw.cursor !== 'string' || !/^[A-Za-z0-9_=-]{1,64}$/.test(raw.cursor))) return badShape();
    const d = gifDeps(); if (!d) return json(404, { error: 'gif_off' });
    return json(200, await trendingGifs(d, { actor: user.id, space: raw.space, cursor: raw.cursor as string | undefined }));
  });
}

const MEDIA_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, max-age=86400, immutable',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'X-Robots-Tag': 'noindex',
};
const plain = (status: number): Response => new Response(null, { status, headers: { 'Cache-Control': status === 410 ? 'private, max-age=60' : 'no-store', 'X-Robots-Tag': 'noindex' } });

/** The media proxy. Forwards nothing of the viewer: no cookie, no address, no referer; only a fixed agent (and a validated Range). */
export async function gifMediaGet(req: Request, ctx: { params: Params }): Promise<Response> {
  try {
    if (flagGate('gifs')) return plain(404);
    const provider = await param(ctx.params, 'provider'); const id = await param(ctx.params, 'id'); const rend = await param(ctx.params, 'rendition');
    const k = kit();
    const adapter = k.adapter();
    if (!adapter || provider !== adapter.id || !id || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || !rend || !isRendition(rend)) return plain(404);
    const store = await k.media();
    const row = await store.get(adapter.id, id);
    if (!row) return plain(404);
    if (row.blocked || row.gone_at) return plain(410);
    const url = { thumb: row.thumb_url, 'thumb-loop': row.thumb_loop_url, still: row.still_url, loop: row.loop_url, 'loop-webm': row.webm_url }[rend];
    if (!url) return plain(404);
    if (adapter.id === 'fixture') {
      const { fixtureMedia } = await import('../gifs/providers/fixture');
      const m = fixtureMedia(id, rend);
      return m ? new Response(new Uint8Array(m.bytes), { status: 200, headers: { ...MEDIA_HEADERS, 'Content-Type': m.type, 'Content-Length': String(m.bytes.length) } }) : plain(404);
    }
    if (!mediaUrlAllowed(url, adapter.mediaHosts)) return plain(404);
    const headers: Record<string, string> = { 'user-agent': 'BunnyverseGifProxy/1' };
    const range = req.headers.get('range');
    if (range && /^bytes=\d{0,12}-\d{0,12}$/.test(range)) headers.range = range;
    let up: Response;
    try { up = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(MEDIA_TIMEOUT_MS), headers }); } catch { return plain(502); }
    if (up.status === 404 || up.status === 410) { await store.markGone(adapter.id, id, new Date(k.now()).toISOString()); return plain(410); }
    if (!up.ok) return plain(502);
    const type = (up.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!(MEDIA_CONTENT_TYPES as readonly string[]).includes(type)) return plain(502);
    const declared = Number(up.headers.get('content-length') ?? '0');
    if (declared > MEDIA_MAX_BYTES) return plain(502);
    const chunks: Uint8Array[] = []; let total = 0;
    const reader = up.body?.getReader();
    if (!reader) return plain(502);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MEDIA_MAX_BYTES) { await reader.cancel().catch(() => {}); return plain(502); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total); let off = 0; for (const c of chunks) { bytes.set(c, off); off += c.length; }
    const out: Record<string, string> = { ...MEDIA_HEADERS, 'Content-Type': type, 'Content-Length': String(total) };
    const cr = up.headers.get('content-range'); if (cr && up.status === 206) out['Content-Range'] = cr;
    out['Accept-Ranges'] = 'bytes';
    return new Response(bytes, { status: up.status === 206 ? 206 : 200, headers: out });
  } catch {
    return plain(500);
  }
}
