# COMMUNITY-1 lane B (CMB): chat

Read `docs/o1/briefs/COMMUNITY-1/COMMON.md` first. Worktree `.claude/worktrees/o1-cmb`, branch `o1/cmb`, agent id `CMB`.
You start after the contract freeze (S1): build against `docs/community/CONTRACT.md`, `contract.types.ts` and
`fake-store.ts`. Never change them: request changes from lane A in `docs/o1/requests/CMB.md`.

## Your files (no other lane edits them)

`apps/quiz/src/components/community/cm/chat/**`, `lib/community/chat-format.ts` (the tokenizer), `chat-store.ts`,
`realtime-client.ts`, `server/send.ts`, `server/cards.ts`, `app/api/community/channels/**`, `app/api/community/messages/**`,
`app/api/community/share-result/**`, `app/api/community/cards/**`, `apps/quiz/e2e/community/chat-*.spec.ts`,
`apps/quiz/scripts/community-load/**`. GIF part (17.15): `lib/community/gifs/**` (provider interface, `providers/klipy.ts`,
`providers/fixture.ts`, `config.ts`, `autoplay.ts`), `components/community/cm/gifs/**` (GifButton, GifPicker, GifGrid,
GifAttachment, GifTile, GifAttribution), `app/api/community/gifs/**` (search, trending, the media route), the chat composer
and message row integration, ReplyQuote and pin bar text, the Realtime `gif_removed` handling, the chat parts of
`e2e/community/gifs.spec.ts`, the fixture files in `apps/quiz/e2e/fixtures/gifs/`.

Boards: cm-s06, cm-s07, cm-s08, the chat wall of cm-s12-s17, the "Share my score" sheet of cm-s35 (the button on the
results screen is placed by lane C), the chat of cm-s03b, cm-s39 and cm-s40 for the chat parts, and steps 9 and 11 of
`flow-community.dc.html`. Apply correction 8 (a reply to a comment: `cm_reply` row and the `n` ping, shared with lane C's
comment route: `server/send.ts` is yours, expose the ping helper). Correction 7 (the join line is added by `cm_history` at
read): render it as a system line.

## Deliverables (plan 8.1, 8.6, 11.1, 11.5, 11.7, 11.14, 11.15, 11.16, section 17)

The chat room (desktop 3 panes: rooms list, chat, details with pins and moderators, no online list; phone full screen with the
room switcher sheet), MessageList (virtualised above 200, keep 500), MessageRow, MessageBody (the tokenizer renderer, never
`dangerouslySetInnerHTML`; links `rel="ugc nofollow noopener"`), ReplyQuote, ReactionBar and ReactionPicker (the 6 drawn
icons), MentionMenu (3 per member, 1 new, `cm_member_search`), Composer with its 10 states of cm-s08 (slow mode countdown from
`retry_after`, new member, link refused, contact refused, blocked term, held note, care card, too long counter from 900,
rate limited, offline with Retry), edit (15 min) and delete with tombstones, PinnedBar, UnreadDivider, JumpToLatest,
LiveBadge ("Live now" only with 2 distinct writers in 10 min, else "Last message N min ago"), ConnectionState (Reconnecting,
"Updates every few seconds" polling fallback), SystemLine, QuizCard (paste a quiz URL of the allowed site, resolved by
`/api/community/cards/quiz`), ResultCard (verified play), ShareScoreSheet, GuestChatWall (no message text in the HTML for
guests and non-members), HeldMessageNote. The store protocol of 11.5 (gap fill by seq, duplicates dropped, own nonce,
pending edits, polling 4 s visible and 20 s hidden, retry 5, 15, 45 s then 2 min, unsubscribe after 2 min hidden, `k` kick).
The server saves first, then broadcasts privately (`server/send.ts`, REST broadcast with the service key, 4 s timeout, never
fails the write; Live code untouched). Routes: GET and POST messages (filters from lane D's engine, then `cm_send`, then
broadcast), PATCH and DELETE a message, reactions GET and POST, pin, read, members search, share-result, cards/quiz, the three
GIF routes. Flags off: every route 404. The load test `scripts/community-load/chat-load.mts` (modelled on `scripts/live-load`:
200 subscribers, 5 senders, 10 minutes, refuses above 60% of the connection limit); ORCH runs it on o1-dev in S3. Budgets:
chat island 80 KB gzip with the Supabase client loaded lazily, GIF picker 14 KB, GifTile 3 KB.

Tests: chat-store unit tests (in order, gap, duplicate, own nonce, edit before message), the tokenizer with XSS payloads,
unclosed markers, nested spoilers, mention offsets; route tests on the fake store (flag off 404, Origin, signed out 401, every
error code); the GIF tests of 17.14 that are yours (fixture to GifItem, alt cleaning, strict payload schema, media host
allowlist, the fake key never in a response or log, no viewer header forwarded); Playwright `e2e/community/chat-*.spec.ts`
and the chat parts of `gifs.spec.ts` (two contexts, writes only with `COMMUNITY_E2E_WRITES=1`, WebSocket blocked still
delivers by polling, axe, light and dark, 390 and 1440, keyboard-only send). They run against o1-dev in S3; write them now
so they pass on the fake store where they can.
