// CM-6: the handlers of the direct message, request and friend routes (app/api/community/dm and app/api/community/friends are thin wrappers).
// Order of every write: chat flag, Origin, JSON shape, verified user, not a Team account, filter (a text), RPC, answer, then Realtime and alerts after the answer.
//
// kq-security 24/12, binding:
//   - an answer never carries `effects`: they are sent after the answer (afterAnswer), so the time of an answer never depends on them;
//   - the visible verdict is the same for everyone, friends included: the filter judges every DM as written to a minor, the ages only steer the alert;
//     the SQL (CM-DM02) gives the same answer whatever the ages of the two people, and the routes pass it on as it is;
//   - a sticker or a card in a request is refused by the SQL (forbidden, request_text_only), and no photo can be sent (no kind for it);
//   - the search is limited by the SQL (30 a minute) and the browser waits between keys; the typing signal is throttled here.
// No age read here but the two of the filter (dmAgeKind: the band only becomes `minor`, `adult` or `unknown` and never leaves the engine).

import { dmCardOk } from '../dm-card';
import { DM_REACTIONS, DM_REPORT_REASONS } from '../contract.types';
import { CmError, SIZES } from '../types';
import { isStickerId } from '../stickers/catalogue';
import { dmAgeKind } from './age-context';
import { kit } from './chat-kit';
import { afterAnswer, badShape, fail, failBody, filterContextFor, flagGate, guarded, idOf, isResponse, isUuid, json, needUser, onlyKeys, screenText } from './chat-http';
import { writePrelude } from './chat-handlers';
import { raiseAlerts } from './notify';
import { cmService, cmUser } from './rpc';
import { dispatch } from './send';

import type { CmDmCard, CmEffects, DmKind, DmReaction, DmReportReason, Uuid } from '../contract.types';
import type { NextResponse } from 'next/server';

type Params = Promise<Record<string, string | string[] | undefined>>;
const param = async (p: Params, k: string): Promise<string | undefined> => { const v = (await p)[k]; return Array.isArray(v) ? v[0] : v; };

/** Realtime and staff alerts of a write, after the answer. Never fails the write, never delays it. */
async function later(fx: CmEffects | undefined): Promise<void> {
  if (!fx) return;
  await afterAnswer(async () => { await dispatch(fx, [], {}); await raiseAlerts(fx, null); });
}

/** A read of the browser: the chat flag, then the verified user. */
async function readPrelude(): Promise<{ id: string } | NextResponse> {
  const off = flagGate('chat'); if (off) return off;
  return needUser();
}

const intOf = (v: string | null): number | null | undefined => (v === null ? undefined : /^[0-9]{1,12}$/.test(v) ? Number(v) : null);

// ---------------------------------------------------------------------------------------------
// GET /api/community/dm/inbox?box=main|requests&cursor=&limit=

export function inboxGet(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const user = await readPrelude(); if (isResponse(user)) return user;
    const q = new URL(req.url).searchParams;
    const box = q.get('box') ?? 'main';
    if (box !== 'main' && box !== 'requests') return badShape();
    const cursor = intOf(q.get('cursor')); const limit = intOf(q.get('limit'));
    if (cursor === null || limit === null) return badShape();
    const r = await cmUser(user.id).call('cm_dm_inbox', { p_box: box, ...(cursor !== undefined ? { p_cursor: cursor } : {}), ...(limit !== undefined ? { p_limit: Math.min(50, Math.max(1, limit)) } : {}) });
    return json(200, r);
  });
}

// GET /api/community/dm/unread
export function unreadGet(_req?: Request): Promise<NextResponse> {
  return guarded(async () => {
    const user = await readPrelude(); if (isResponse(user)) return user;
    return json(200, await cmUser(user.id).call('cm_dm_unread', {}));
  });
}

// GET /api/community/dm/state?with=<uuid>: what the Message button opens (the conversation, or a new one). The same button for everybody.
export function stateGet(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const user = await readPrelude(); if (isResponse(user)) return user;
    const other = new URL(req.url).searchParams.get('with');
    if (!isUuid(other)) return badShape();
    return json(200, await cmUser(user.id).call('cm_dm_state', { p_other: other }));
  });
}

// GET /api/community/dm/search?q=: friends first, then other members (the SQL caps it at 30 a minute and 8 names).
export function searchGet(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const user = await readPrelude(); if (isResponse(user)) return user;
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim();
    if (q.length > 31) return badShape();
    if (q.replace(/^@/, '').length < 2) return json(200, { members: [] });
    return json(200, await cmService().call('cm_dm_search', { p_actor: user.id, p_q: q }));
  });
}

// ---------------------------------------------------------------------------------------------
// GET and PATCH /api/community/dm/threads/[id]

export function threadGet(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const user = await readPrelude(); if (isResponse(user)) return user;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const q = new URL(req.url).searchParams;
    const before = intOf(q.get('before')); const after = intOf(q.get('after')); const limit = intOf(q.get('limit'));
    if (before === null || after === null || limit === null || (before !== undefined && after !== undefined)) return badShape();
    const r = await cmUser(user.id).call('cm_dm_history', {
      p_thread: id, ...(before !== undefined ? { p_before: before } : {}), ...(after !== undefined ? { p_after: after } : {}), ...(limit !== undefined ? { p_limit: Math.min(100, Math.max(1, limit)) } : {}),
    });
    return json(200, r);
  });
}

export function threadPatch(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 1024, (b) => onlyKeys(b, ['muted', 'clear'])); if (isResponse(pre)) return pre;
    const { body, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if ((body.muted !== undefined && typeof body.muted !== 'boolean') || (body.clear !== undefined && body.clear !== true) || (body.muted === undefined && body.clear === undefined)) return badShape();
    await cmService().call('cm_dm_thread_set', { p_actor: user.id, p_thread: id, ...(typeof body.muted === 'boolean' ? { p_muted: body.muted } : {}), ...(body.clear === true ? { p_clear: true } : {}) });
    return json(200, { ok: true });
  });
}

// POST /api/community/dm/threads/[id]/read { seq }
export function threadRead(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 256, (b) => onlyKeys(b, ['seq']) && typeof b.seq === 'number'); if (isResponse(pre)) return pre;
    const { body, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const seq = body.seq as number;
    if (!Number.isInteger(seq) || seq < 0 || seq > 1e12) return badShape();
    const r = await cmService().call('cm_dm_read', { p_actor: user.id, p_thread: id, p_seq: seq });
    await later(r.effects);
    return json(200, { ok: true });
  });
}

/** One typing signal per person and conversation every 3 seconds; the others are answered the same and do nothing. */
const TYPING_GAP_MS = 3000;
const typingAt = new Map<string, number>();
export function resetDmThrottles(): void { typingAt.clear(); }

// POST /api/community/dm/threads/[id]/typing
export function threadTyping(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 64, (b) => onlyKeys(b, [])); if (isResponse(pre)) return pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const key = `${pre.user.id}:${id}`;
    const now = kit().now();
    if (now - (typingAt.get(key) ?? 0) < TYPING_GAP_MS) return json(200, { ok: true });
    typingAt.set(key, now);
    if (typingAt.size > 5000) typingAt.clear();
    const r = await cmService().call('cm_dm_typing', { p_actor: pre.user.id, p_thread: id });
    await later(r.effects);
    return json(200, { ok: true });
  });
}

// POST /api/community/dm/threads/[id]/answer { answer: accept | delete | block }
export function threadAnswer(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 256, (b) => onlyKeys(b, ['answer'])); if (isResponse(pre)) return pre;
    const { body, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if (body.answer !== 'accept' && body.answer !== 'delete' && body.answer !== 'block') return badShape();
    const r = await cmService().call('cm_dm_request_answer', { p_actor: user.id, p_thread: id, p_answer: body.answer });
    await later(r.effects);
    return json(200, { ok: true });
  });
}

// ---------------------------------------------------------------------------------------------
// POST /api/community/dm/send { to, kind, body?, sticker?, card?, reply_to?, client_nonce }

const SEND_KEYS = ['to', 'kind', 'body', 'sticker', 'card', 'reply_to', 'client_nonce'] as const;
const KINDS: readonly DmKind[] = ['text', 'sticker', 'card'];

export function sendPost(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 8 * 1024, (b) => onlyKeys(b, SEND_KEYS) && isUuid(b.client_nonce) && isUuid(b.to)); if (isResponse(pre)) return pre;
    const { body: raw, user } = pre;
    if (typeof raw.kind !== 'string' || !(KINDS as readonly string[]).includes(raw.kind)) return badShape();
    const kind = raw.kind as DmKind;
    const to = raw.to as Uuid;
    if (raw.reply_to !== undefined && (typeof raw.reply_to !== 'number' || !Number.isInteger(raw.reply_to) || raw.reply_to < 1)) return badShape();
    let text: string | null = null; let sticker: string | null = null; let card: CmDmCard | null = null;
    if (kind === 'text') {
      if (typeof raw.body !== 'string' || raw.sticker !== undefined || raw.card !== undefined) return badShape();
      if (raw.body.length > SIZES.chatBody * 2) return failBody(422, { error: 'too_long', limit: SIZES.chatBody });
      if (raw.body.trim() === '') return fail(new CmError('body_invalid'));
      text = raw.body;
    } else if (kind === 'sticker') {
      // A sticker has no text (nothing for the filter to read); whether this member may use it, and whether the conversation allows one, is the SQL's.
      if ((raw.body !== undefined && raw.body !== '') || raw.card !== undefined) return badShape();
      if (!isStickerId(raw.sticker)) return fail(new CmError('body_invalid'));
      sticker = raw.sticker;
    } else {
      // A card is a closed shape (no free text, no link): the same check as the SQL.
      if ((raw.body !== undefined && raw.body !== '') || raw.sticker !== undefined || !dmCardOk(raw.card)) return fail(new CmError('body_invalid', { reason: 'card' }));
      card = raw.card as CmDmCard;
    }

    // The filter (condition 7): every text, before the RPC. A DM is judged as written to a protected person whatever the ages (the engine's
    // `protect`); the two reads below only decide the alert the sender never sees.
    let hold: Awaited<ReturnType<typeof screenText>>['hold'] = null; let flag: Awaited<ReturnType<typeof screenText>>['flag'] = null;
    let care = false;
    let screened: Awaited<ReturnType<typeof screenText>> | null = null;
    if (text !== null) {
      const [recipient, author] = await Promise.all([dmAgeKind(to), dmAgeKind(user.id)]);
      const fctx = { ...(await filterContextFor(null, 'dm', 'member')), recipient, author };
      const s = await screenText(user, text, fctx, null);
      if (s.refusal) return s.refusal;
      hold = s.hold; flag = s.flag; care = s.care; screened = s;
    }

    const r = await cmService().call('cm_dm_send', {
      p_actor: user.id, p_to: to, p_kind: kind, p_nonce: raw.client_nonce as Uuid, p_site: kit().site,
      ...(text !== null ? { p_body: text } : {}), ...(sticker !== null ? { p_sticker: sticker } : {}), ...(card !== null ? { p_card: card } : {}),
      ...(typeof raw.reply_to === 'number' ? { p_reply_to: raw.reply_to } : {}), ...(hold ? { p_hold: hold } : {}), ...(flag ? { p_flag: flag } : {}),
    });
    if (screened && r.created) await screened.journal();
    await later(r.effects);
    // What the sender sees: the SQL's answer without the effects. `request` and `new_thread` are absent on a replay of the same nonce.
    return json(200, {
      thread_id: r.thread_id, message: r.message, created: r.created, held: r.held,
      ...(r.request !== undefined ? { request: r.request } : {}), ...(r.new_thread !== undefined ? { new_thread: r.new_thread } : {}), ...(care ? { care: true } : {}),
    });
  });
}

// ---------------------------------------------------------------------------------------------
// POST /api/community/dm/messages/[id]/react { reaction, on }, DELETE /api/community/dm/messages/[id] (unsend), POST .../report

export function messageReact(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 256, (b) => onlyKeys(b, ['reaction', 'on'])); if (isResponse(pre)) return pre;
    const { body, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if (typeof body.reaction !== 'string' || !(DM_REACTIONS as readonly string[]).includes(body.reaction) || typeof body.on !== 'boolean') return badShape();
    const r = await cmService().call('cm_dm_react', { p_actor: user.id, p_message: id, p_reaction: body.reaction as DmReaction, p_on: body.on });
    await later(r.effects);
    return json(200, { message: r.message });
  });
}

export function messageDelete(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 64, (b) => onlyKeys(b, [])); if (isResponse(pre)) return pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    const r = await cmService().call('cm_dm_unsend', { p_actor: pre.user.id, p_message: id });
    await later(r.effects);
    return json(200, { ok: true });
  });
}

export function messageReport(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 2048, (b) => onlyKeys(b, ['reason', 'details', 'block'])); if (isResponse(pre)) return pre;
    const { body, user } = pre;
    const id = idOf(await param(ctx.params, 'id')); if (id === null) return badShape();
    if (typeof body.reason !== 'string' || !(DM_REPORT_REASONS as readonly string[]).includes(body.reason)) return fail(new CmError('reason_invalid'));
    if ((body.details !== undefined && typeof body.details !== 'string') || (body.block !== undefined && typeof body.block !== 'boolean')) return badShape();
    const details = typeof body.details === 'string' && body.details.trim() !== '' ? body.details.trim() : null;
    const r = await cmService().call('cm_dm_report', {
      p_actor: user.id, p_message: id, p_reason: body.reason as DmReportReason, p_site: kit().site, ...(details ? { p_details: details } : {}), ...(body.block === true ? { p_block: true } : {}),
    });
    await later(r.effects);
    return json(200, { report_id: r.report_id, reference: r.reference, blocked: r.blocked });
  });
}

// ---------------------------------------------------------------------------------------------
// PATCH /api/community/dm/prefs { message_requests?, friend_requests?, show_seen? }

export function prefsPatch(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const keys = ['message_requests', 'friend_requests', 'show_seen'] as const;
    const pre = await writePrelude(req, 'chat', 256, (b) => onlyKeys(b, keys) && keys.every((k) => b[k] === undefined || typeof b[k] === 'boolean')); if (isResponse(pre)) return pre;
    const { body, user } = pre;
    const r = await cmService().call('cm_dm_set_prefs', {
      p_actor: user.id, ...(typeof body.message_requests === 'boolean' ? { p_message_requests: body.message_requests } : {}),
      ...(typeof body.friend_requests === 'boolean' ? { p_friend_requests: body.friend_requests } : {}), ...(typeof body.show_seen === 'boolean' ? { p_show_seen: body.show_seen } : {}),
    });
    return json(200, r);
  });
}

// ---------------------------------------------------------------------------------------------
// GET and POST /api/community/friends, POST /api/community/friends/answer, DELETE /api/community/friends/[id]

export function friendsGet(_req?: Request): Promise<NextResponse> {
  return guarded(async () => {
    const user = await readPrelude(); if (isResponse(user)) return user;
    return json(200, await cmUser(user.id).call('cm_friend_list', {}));
  });
}

export function friendsPost(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 256, (b) => onlyKeys(b, ['to']) && isUuid(b.to)); if (isResponse(pre)) return pre;
    const r = await cmService().call('cm_friend_request', { p_actor: pre.user.id, p_to: pre.body.to as Uuid });
    await later(r.effects);
    return json(200, { ok: true, friend: r.friend });
  });
}

export function friendsAnswer(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 256, (b) => onlyKeys(b, ['from', 'accept']) && isUuid(b.from) && typeof b.accept === 'boolean'); if (isResponse(pre)) return pre;
    const r = await cmService().call('cm_friend_answer', { p_actor: pre.user.id, p_from: pre.body.from as Uuid, p_accept: pre.body.accept as boolean });
    await later(r.effects);
    return json(200, { ok: true, friend: r.friend });
  });
}

export function friendDelete(req: Request, ctx: { params: Params }): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 64, (b) => onlyKeys(b, [])); if (isResponse(pre)) return pre;
    const other = await param(ctx.params, 'id'); if (!isUuid(other)) return badShape();
    await cmService().call('cm_friend_remove', { p_actor: pre.user.id, p_other: other });
    return json(200, { ok: true });
  });
}

