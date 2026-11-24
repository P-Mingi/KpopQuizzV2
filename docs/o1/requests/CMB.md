# Requests from lane B (CMB)

None of these blocks lane B: each has a working fallback (see reports/CMB/GAPS.md). They are for lane A unless said.

## R1. Channel of a message (lane A, small)

What: a service-role read `cm_message_ctx(p_message bigint) returns { channel_id, space_id }` (grant: service role), or an optional `channel` field in `EditMessageBody`.
Why: `PATCH /api/community/messages/[id]` must run lane D's filter with the names and tier of the room the message sits in. Today the route uses the union of the names of every space the fan belongs to, which is stricter but never exact.

## R2. Two service reads for Realtime effects (lane A)

What: `cm_message_out(p_message bigint) returns CmMessageOut` (the redacted row incl. author flair and reply summary, only for status `visible`) and `cm_room_state(p_channel bigint) returns RtRoomState`, both service role.
Why: contract section 7 says `effects.restored` is sent as `m` and `effects.room_state` as `s`. The payloads need a read; `server/chat-kit.ts` reads the tables directly with the service role (author flair null). Lane D's approve, restore and room-state routes call `dispatch(effects, [], kit().loaders)`.

## R3. Rows for the new routes (ORCH, F0 files)

What: rows in `docs/o1/contracts/TWINS.md` and `twins.json` for the lane B routes (`/api/community/channels/[id]/messages`, `/channels/[id]/read`, `/messages/[id]`, `/messages/[id]/reactions`, `/messages/[id]/pin`, `/spaces/[id]/members`, `/share-result`, `/cards/quiz`, `/gifs/search`, `/gifs/trending`, `/gifs/m/[provider]/[id]/[rendition]`), and the route allowlist of the hub and anime builds if `lib/route-allowlist.ts` lists `/api/community/*` paths one by one.
Why: rule 18; these files are owned by F0 and ORCH.

## R4. CSP and Vercel rows (ORCH, lane C owns the headers)

What: the headers of 17.10 for `/api/community/gifs/m/:path*` (the route already sets `default-src 'none'; sandbox`) and `media-src 'self'` on the community pages (lane C, `next.config.ts`).
Why: the tile loads its loop from our own origin only.

## R5. `session.ts` (lane C or D)

What: if lane C or D lands `lib/community/server/session.ts` (verified user and aal), tell lane B: only `defaultUser` in `server/chat-kit.ts` changes.
Why: the plan lists the module; lane B wrote the same three lines inside the kit so as not to wait.

## R6. Page wiring (lane C)

What: the chat page passes `ChatRoom` its props (`components/community/cm/chat/types.ts`: `ChatRoomLink`, `ChatSpace`, `ChatViewer`, `ChatMod`, `ChatHooks`) from `cm_get_space` and `cm_viewer_state`, and renders `GuestChatWall` for a guest, a non member and an invite wall. The Share button of the results screen opens `ShareScoreSheet` (props in the file). The comment composer imports `GifButton`, `GifAttachment`, `GifTile`, `GifListProvider` and lazy `gif-picker` the same way `composer.tsx` does.
Why: lane C owns the pages; nothing in lane B reads a page.

## R7. Lane D hooks

What: `onReport({ messageId, channelId })`, `onStaffAction({ action, messageId, channelId, authorId, authorHandle })`, `onBlockGif({ messageId, channelId, gif })` are opened by lane D's sheets; after a GIF block the route (lane D) sends `gifRemovedMessages(effects.gif_channels, { p, id })` from `server/send.ts`; a moderator action calls `dispatch(result.effects, [], kit().loaders)`.
Why: one sender for every Realtime event, built from the RPC's effects.

## R8. Correction 8 (lane C comment route)

What: after `cm_comment`, call `sendPings(result.effects.pings)` from `lib/community/server/send.ts`.
Why: the `n` ping of a reply to a comment on `cm:u:{user}`.
