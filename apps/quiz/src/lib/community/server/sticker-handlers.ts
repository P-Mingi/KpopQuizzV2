// COMMUNITY-V2 CM-3c: the three sticker routes (contract section 6, lane B rows). Same order as every chat write: flag (404 when off), Origin, body shape,
// verified user, no Team account, then the RPC. The actor is always the session's user, never a field of the body. A sticker is sent through
// POST /api/community/channels/[id]/messages (chat-handlers.ts), not here: these routes only read the catalogue, write the unlocks earned and mark one seen.

import { isStickerId } from '../stickers/catalogue';

import { writePrelude } from './chat-handlers';
import { badShape, flagGate, guarded, isResponse, json, needUser, onlyKeys } from './chat-http';
import { cmService, cmUser } from './rpc';

import type { NextResponse } from 'next/server';

/** GET /api/community/stickers: the 16 stickers, open or locked for the viewer (`cm_sticker_list`, read with the viewer's own client). */
export function stickersGet(_req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const off = flagGate('chat'); if (off) return off;
    const user = await needUser(); if (isResponse(user)) return user;
    return json(200, await cmUser(user.id).call('cm_sticker_list', {}));
  });
}

/** POST /api/community/stickers/sync: writes the unlocks the member has earned and answers the new ids with the progress of the others. No body. */
export function stickersSyncPost(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 64, (b) => Object.keys(b).length === 0); if (isResponse(pre)) return pre;
    return json(200, await cmService().call('cm_sticker_sync', { p_actor: pre.user.id }));
  });
}

/** POST /api/community/stickers/seen { id }: the member opened a sticker they had just earned. */
export function stickersSeenPost(req: Request): Promise<NextResponse> {
  return guarded(async () => {
    const pre = await writePrelude(req, 'chat', 256, (b) => onlyKeys(b, ['id']) && isStickerId(b.id)); if (isResponse(pre)) return pre;
    const id = pre.body.id;
    if (!isStickerId(id)) return badShape();
    return json(200, await cmService().call('cm_sticker_seen', { p_actor: pre.user.id, p_sticker: id }));
  });
}
