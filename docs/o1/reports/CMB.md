# Lane B (CMB), COMMUNITY-1: the chat

Branch `o1/cmb` on the train `o1/cm` at 03e8708. Everything is built against the fake store; nothing was run on o1-dev.

## What is built (plan 8.1, 8.6, 8.8, 11.1, 11.5, 11.7, 11.13 to 11.16, section 17)

Library (`apps/quiz/src/lib/community/`)
- `chat-format.ts`: the tokenizer (bold, italic, strike, spoiler, quote lines, mentions and links only from stored entities, http and https only), the server side `buildEntities`, `mentionCandidates`, `spoilerRanges`, `linkRanges`.
- `chat-store.ts`: the store protocol of 11.5 (gap fill by seq, duplicates dropped, own nonce and optimistic row, edit or delete before the message waits 10 s, polling 4 s visible and 20 s hidden, socket retry 5, 15, 45 s then 2 min, unsubscribe after 2 min hidden, `k` kick, 500 kept, Live now from 2 writers in 10 min, unread divider, Retry with the same nonce).
- `realtime-client.ts`: the lazy Supabase client, private topics, `cm:u:{me}` once per tab.
- `server/send.ts`: REST broadcast (service key, 4 s timeout, never fails a write), builders for `m e d r p s gif_removed n k`, `effectMessages` from the RPC effects, and the correction 8 helper `pingMessages` / `sendPings` for lane C's comment route.
- `server/cards.ts`: quiz URL parsing (allowed site only), the cross-site rule, the quiz and play reader.
- `server/chat-kit.ts`, `chat-http.ts`, `chat-handlers.ts`: the steps every route shares (flag 404, Origin, strict body, `getUser`, lane D's filters, RPC, effects, answer), `useChatKit` for tests.
- `gifs/`: `config`, `provider` interface, `providers/fixture` (24 items, traps, PNG bytes), `providers/klipy` (adapter, host allowlist), `alt`, `autoplay`, `excerpt`, `schema` (strict payload), `service` (gate, rate buckets, query filter, cached call, result filter, blocklist after the cache, upsert, 24 h refresh), `media-store`.

Routes (`apps/quiz/src/app/api/community/`): channels messages GET and POST, channels read, messages PATCH and DELETE, reactions GET and POST, pin, spaces members, share-result, cards quiz, gifs search, gifs trending, gifs media proxy. Flags off: every one answers 404 (`flag_off`, or `gif_off` for GIFs).

Components (`components/community/cm/chat/` and `gifs/`, styles in `styles/community/chat.css` and `gifs.css`): ChatRoom, ChannelList, DetailsPane, RoomSwitcher, MessageList (windowed above 200), MessageRow, MessageBody, ReplyQuote, ReactionBar, ReactionPicker, MessageMenu, MentionMenu, Composer, PinnedBar, UnreadDivider, JumpToLatest, LiveBadge, ConnectionState, SystemLine and JoinLine (correction 7), QuizCard, ResultCard, ShareScoreSheet, GuestChatWall, HeldMessageNote, CareCard; GifButton, GifPicker (lazy), GifGrid, GifAttachment, GifTile (with tombstone, spoiler, unavailable), GifAttribution, GifListProvider.

Load test: `apps/quiz/scripts/community-load/chat-load.mts` (dry mode runs the real handlers and the real client stores; real mode refuses above 60 % of the connection limit, needs the owner words and sessions from ORCH).

## Board by board

| Board | Built | Gap |
|---|---|---|
| S06 states 1 to 4 (Live now, last message, Reconnecting, Polling) | LiveBadge, ConnectionState | none |
| S06 states 5 to 10 (loading, error, empty, not joined, locked, event ended) | skeleton, "We could not load messages. Try again.", empty room with "Share your best quiz score", GuestChatWall `not_joined`, closed composer (locked, ended, not open, resting, archived) | the empty chip prefills the box |
| S06 callouts a to i | optimistic row, hover bar, reaction chip toggle, quote jump, name tap hook, Jump to latest, phone switcher, pin bar, 50 older on scroll | G2, G16 |
| S07 crops 1 to 14 | picker (desktop popover, phone sheet), staff menu, mention menu with the cap line, edit mode and phone edit bar, reactors list, own and other menus, delete confirm, Edited, mute collapse | G2 |
| S08 states 1 to 10 | all ten (slow mode countdown from `retry_after`, new member, link, contact, blocked term with marked spans, held note, care card, too long with counter from 900, rate limited countdown, offline with Retry) | G3, G4 |
| S12/S17 chat wall | GuestChatWall: guest, not joined, invite beta; no message text; floor drops the number | the join call is lane C's |
| S35 Share my score | ShareScoreSheet and `POST /share-result` (play row read on the server, one card per play and space, cross-site refusal) | the results screen button is lane C's |
| S03b anime chat | same components, `ChatSpace.siteId`, orange through the token remap | none |
| S39 picker states 1 to 8, 10, 12 | trending, results, loading, no result, blocked, care line, error with retry, rate limited countdown, offline, new member lock, one GIF per message | G5, G6, G7 |
| S40 states 1 to 5, 9, 10, 13 | tile (autoplay rules, reduced motion Play, spoiler cover, removed line, unavailable), staff menu item, reply quote chip | block sheet and toast are lane D's (hook) |
| flow-community steps 9 and 11 | send, reply, react, mention, report entry through `onReport` | report sheet is lane D's |

## Tests and gates (real output)

- `cd apps/quiz && npx tsc --noEmit --incremental false`: the full run reported errors only in `e2e/community` (the `needs(test)` typing, fixed since); `src` was clean. After the fix the e2e specs and the load script type check clean in a scoped tsconfig (`e2e/community/**`, `scripts/community-load`). The machine ran four lanes at once (load average 50 to 70), so a second full run was not finished before this report; ORCH should run the full gate once.
- `npx vitest run src/lib/community src/components/community`: 1031 passed. My files: `chat-format.test.ts` (11), `chat-store.test.ts` (25), `gifs/gifs.test.ts` (15), `server/chat-handlers.test.ts` (50), `chat/chat-components.test.ts` (17): 118 tests, all green. Three tests of lane-foreign `feed-card.site.test.ts` timed out at 5 s while four lanes were compiling; the file passes alone.
- Route tests cover: flag off 404 on every route, Origin, signed out 401, bad shape, every filter verdict (block with message and spans, hold not broadcast, care), the error codes `slow_mode`, `rate_limited`, `too_long`, `muted`, `duplicate`, `mention_limit`, `not_member`, `channel_not_chat`, `edit_window`, `gif_rate`, `gif_locked`, `gif_invalid`, `term_blocked` with `care`, `provider_error`, pins (404, `aal2_required`, ok), share-result, GIF strict payload, the media route (headers, no viewer header forwarded, host allowlist, 410, 4 MB cut), the fake key never in a body or log.
- `npx playwright test --list e2e/community`: 58 tests in 4 files parse.
- Load: `npx tsx scripts/community-load/chat-load.mts --dry --minutes 0.15 --subscribers 60 --per-sender-s 1 --drop 0.02`: 28 sent, loss 1.85 % (injected), p95 364 ms, every store recovered by gap fill.
- Dash scan of `git diff 03e8708`: no added line has U+2013, U+2014 or U+2026 (checked with a script; the file test also scans the chat and GIF source).
- Bundle (esbuild, minify, gzip, the Supabase client split lazily): chat island main chunk 27.6 KB + a shared chunk 6.1 KB, about 34 KB (budget 80 KB); the lazy Supabase client chunk is 55 KB and is not in the island; `GifPicker` 7.1 KB as one file (budget 14 KB); `GifTile` 2.1 KB (budget 3 KB). Measured with the esbuild of the repo's pnpm store, not a Next build.

## Requests filed

`docs/o1/requests/CMB.md` R1 to R8 (channel of a message, two service reads for effects, TWINS rows and allowlist, CSP, session module, page wiring for lane C, hooks for lane D, ping helper for lane C).

## Left for S3

- Run `e2e/community/chat-*.spec.ts` and `gifs.spec.ts` on o1-dev with the sessions of the test fans (`COMMUNITY_E2E_STATE_*`, `COMMUNITY_E2E_WRITES=1`), the chat page of lane C and the flags on.
- Run the real load test (`--real`) with the dashboard connection limit.
- Check the KLIPY adapter against a real test key and the brand-kit mark (K-G1, K-G2).
- A Next build of kpop, anime and hub to see the route sizes (the lane did not run one).
- Look at the boards next to the rendered room in a browser (light, dark, 390, 1440); the CSS was written from the board text and tokens, not tuned by eye.

## Round 2 (train 2be470d merged)

- R5: `defaultUser` is gone; `chat-kit` uses `verifiedUser` of `server/session.ts` (lane D).
- R1, R2: PATCH `/messages/[id]` reads `cm_message_ctx` and filters with the room's own names and tier; `effects.restored` and `effects.room_state` use `cm_message_out` and `cm_room_state`; the table reads in `chat-kit` are removed.
- Lane D parts in `ChatRoom`: `useChatModHooks` mounts ReportSheet, ModActionHost and BlockGifSheet (page hooks still win); the message menu's staff group is `staffMenuItems(role, 'message', hasGif)` with disabled items kept and their reason shown, `ModGifChip` heads the staff group of a GIF message; `MuteBanner` / `SanctionBanner` replace the composer, `KickNote` shows on `k`, `LiftedNote` on a lift.
- `ChatViewer` now has `staffRole` and `signedIn` (replacing `isStaff`, `canBlockGif`, `canPin`); `ChatSpace` has `rules`.
- Members route: lane C has none in this train, so mine stays.
- Gates: full `tsc --noEmit` clean; chat vitest files green.

## Round 3 (train b6aa970 merged)

- `base-path-sinks.test.ts` is green: every client fetch of the chat and GIF components goes through `withBasePath`; `mediaPath` (the stills, loops and thumbs, also in `GifItem`) carries the base path on the anime build (tested with `__NEXT_ROUTER_BASEPATH=/anime`).
- R-C-10: lane C's comment integration (`CommentComposer`, `CommentNode`) matches `GifButton`, `GifAttachment`, `GifPicker`, `GifTile` and `GifListProvider` props. The editor toolbar had no GIF tool: lane B ships `gifs/gif-block-tool.tsx` (`GifBlockTool`, props `space, provider, count, locked, onInsert`, attrs `{ p, id, w, h, alt, spoiler }`, "{n} of 3 GIFs", disabled at 3); lane C drops it into the toolbar and inserts the node. `server/gif-resolve.ts` exports `reresolveGif(provider, id)` and `withFreshGif(gif, write)` (retry once on `gif_invalid`).
- R-C-11: `/api/community/cards/quiz` answers `{ site, quiz_id, title, card }`.
- R-C-9: `sendEffects` is exported; `dispatch(effects)` with no loaders sends `n`, `k` and `d` without a read and uses the contract reads (`cm_message_out`, `cm_room_state`) by default for `m` and `s`.

## Round 4 (train 03946ce): check-site-scope

`server/cards.ts` reads `quizzes` with `.in('site_id', sites)`: `QuizReader.byId(id, sites)` takes the sites the asking space may show (`quizSitesFor(space site)`), so a quiz of another site is simply not found (a cross-site share is now 404, was 403). The quiz card route takes an optional `site` (the chat card sends the embed's site). `chat-test-support.ts` takes its origin and hrefs from `netOrigin` of the registry. `check-site-scope` no longer lists any lane B file.

## S3 (o1-scratch): e2e, load, budgets

Setup (all in `apps/quiz/e2e/community/seed/`): `scratch-seed.sql` (one DO block, scratch only, applied twice, second run changes nothing; real `cm_*` RPCs for onboarding, joins, grants, opening, posts, messages, pin, a hide and warn notice, event, request, a held line and a P0 report; it also completes the bare `auth.users` row of the fixture `mingi`, which GoTrue could not sign in, and creates no auth user) and `sessions.mts` (generateLink then SSR verify, storage states in the gitignored `e2e/.auth/`, TOTP enrolled for the moderator and the owner, secret in `~/kpq-o1/secrets/cm-e2e-totp.json` mode 600, never printed). The `oq_creator_*` fixtures are Team accounts and cannot join a space, so the cast is five named fixtures plus mingi (see the seed header). A kpop build with the community flags, `next start -p 3021` under `env.sh scratch`, `NEXT_PUBLIC_NET_ORIGINS=kpop=http://localhost:3021` (the Origin check compares with the site origin). Stopped and `.next` removed at the end.

Fixed in my files during the run: the hover bar was `display: none` so a keyboard user could not reach Reply, React and More (now hidden with opacity, in the tab order); the GIF-locked line was hidden behind the new-member line; the room switched its panes with JS after hydration and the chat page mounted late (CLS 0.62 on a phone, 0.25 on desktop: both panes now in the HTML hidden by CSS, the pin bar overlays instead of pushing, and the loading box of `chat-island.tsx` has the room's size); a body with a wrong shape is now 400 before the 401 (contract section 6 order); the specs' selectors.

Results (`--retries=0`, `COMMUNITY_E2E_WRITES=1`; lane B specs from the last run, other lanes from the full run):

| spec | desktop pass/skip/fail | mobile pass/skip/fail |
|---|---|---|
| chat-api | 2/1/0 | 2/1/0 |
| chat-guest | 4/0/0 | 4/0/0 |
| chat-room | 13/0/0 | 13/0/0 |
| gifs | 7/2/0 | 7/2/0 |
| chat-cls | 14/0/6 | 20/0/0 (see below) |
| guest (C) | 22/0/2 | 22/0/2 |
| member (C) | 3/2/5 | 3/2/5 |
| console (D) | 4/0/2 | 4/0/2 |
| mod-queue, mod-action-sheet, mod-appeal (D) | 1/0/10 | 1/0/10 |
| safety-notice (D) | 5/0/2 | 5/0/2 |
| safety-public-notice, safety-rules (D) | 11/0/0 | 11/0/0 |
| total | 86/5/27 | 92/5/21 |

Lane B: 0 failures in both projects. The 3 skips per project: the flags-off run of `chat-api` (flags are on), and the two GIF tile specs, which counted tiles before the history had arrived (a race in my spec: fixed afterwards by waiting for the first row, NOT re-run because the build was already removed). Axe: `@axe-core/playwright` is present in node_modules, so `a11y()` ran full axe (lane C's `guest` spec fails its board on `aria-allowed-attr` of the filter chips: see S3-failures.md). The failures of other lanes, with spec, step, expected and received, are in `docs/o1/reports/CMB/S3-failures.md`, grouped by owner. The spoiler post spec needs an anime build, which no lane B spec covers, so it was not run.

Load (real mode on scratch, 200 subscribers, 5 senders, 10 minutes, limit 500, owner O-4; app and runner on one laptop, Realtime and database on scratch): 158 messages sent (15 refused `rate_limited`, the new-member sender), 31,600 of 31,600 deliveries (loss 0.00 %), every subscriber complete (gap fill not needed), delivery p50 440 ms and p95 1,491 ms (budget 800 ms), send p50 411 ms and p95 965 ms (budget 400 ms). The two latency budgets are not met in this setup. The send time is the POST answer: every call is a round trip from the laptop to the remote database (viewer state, space read, member search, `cm_send`), the laptop was also compiling for three other lanes (load average 50 to 70), so the figures are an upper bound; they should be re-run on o1-dev with the app deployed next to the database before they are read as a verdict. The route does 3 to 5 sequential RPCs per send (channel context is cached 30 s); the first thing to trim if o1-dev shows the same is `cm_member_search` per mention and the `cm_viewer_state` of the channel lookup.

Budgets from the real Next build (gzip): chat island chunk 20.8 KB, plus the shared chunk it loads with the GIF tile 13.0 KB (33.7 KB, budget 80 KB); the Supabase client is its own lazy chunk of 59.5 KB (not in the route manifest); the GIF picker is a lazy chunk of 3.0 KB (budget 14 KB); the GIF tile 2.1 KB measured alone with esbuild (it shares a chunk in the build, 3 KB budget); route client JS total 107 KB over 9 chunks (budget 170 KB).

CLS (`chat-cls.spec.ts`, desktop project at explicit viewports, budget 0.05): chat room 0.0022 at 1440 and 0.0034 at 390 (before the fix 0.25 and 0.62); post 0.0017 and 0.0085; space and board at 1440 0.0002 and 0.0001. Over budget and not mine: home at 390 0.094 to 0.096, space 0.060 and board 0.059 at 390 (lane C). In the mobile project (Pixel 5, `isMobile`) the layout-shift observer reported 0.0000 for most pages, so those passes are not evidence: the desktop project is the one to read.

Left: re-run the load test on o1-dev; the anime build for the spoiler and Anime Lounge chat; lane C's one-token fix of `chat-page.tsx` and its phone CLS; lane D's queue pages.

## S3 second pass: prepared (nothing built)

- `e2e/community/seed/scratch-reset-fresh.sql`: returns the designated fresh fan to "never onboarded" (cm_profiles, cm_age, cm_members, reads and community notifications; recounts the member counters; cancels a passport deletion through `public.passport_cancel_deletion`, never a raw delete). Idempotent, scratch only, tested on scratch (seed, reset twice, seed twice). The fixture `o1_unconfirmed` has no profile row and no stamp on scratch, which is why the onboarding spec could not pass in pass one; the designated fan is now `o1_kpop_only` (also the NEW member and the fan of the notice). `scratch-seed.sql` puts it back and makes one notice per pass with no appeal yet (an appeal is single use). `sessions.mts` points `test-user.json` at it.
- `e2e/community/seed/second-pass.sh`: one script, one step at a time (build, serve, sessions, specs, member with the reset before onboarding and again before under 15, anime, load, cls, stop).
- Send path timing: `NET_COMMUNITY_TIMING=1` (server flag, off by default) puts `Server-Timing: auth, ctx, filter, mention, rpc, total` on the answer of the send route (stage names and milliseconds only; test: no id, text or URL in it). `chat-load.mts` reads it and prints p50 and p95 per stage.
- Fix on the send path: the answer no longer waits for the Realtime broadcast (it starts at once and runs after the answer through Next `after`, never failing the write). Nothing else on the path is a read per send that could be cached: the channel context is cached 30 s per fan and room, the filter lists and the room names 5 minutes. What remains per send is the auth round trip, `cm_send` and a member search per mention; the stage numbers of the next run say which of these carries the 965 ms.

## S3 second pass (train o1/cm at 4082073, o1-scratch)

Kpop build with `NEXT_PUBLIC_NET_ORIGINS=kpop=http://localhost:3021`, anime build with the anime origin (:3022, basePath /anime). Servers started and stopped by me only, `.next` and `test-results` removed. Logs in `~/kpq-o1/cm-sp2`.

pass/skip/fail per project (desktop | mobile):

| group | desktop | mobile |
|---|---|---|
| every community spec but the member ones (kpop build) | 106/1/0 | 105/2/0 |
| member: onboarding (after reset) | 1/0/0 | 1/0/0 |
| member: the rest, run after onboarding | 4/3/1 | 3/3/2 |
| member: under 15 (after reset and scratch-under15.sql) | 1/0/0 (first run 0/0/1 without the under-15 seed) | 1/0/0 |
| member: the rest after the reset and seed | 5/3/0 | 4/3/1 (daily post limit, no reset between runs) |
| anime build: Anime Lounge chat (chat-room, chat-guest) | 16/0/1 | 16/0/1 |
| anime build: spoiler post | 1/0/0 | 1/0/0 |
| chat-cls (both builds not needed, kpop) | 20/0/0 | 20/0/0 |

The skips: flags-off chat-api (flags are on), the console Filters spec on mobile (D, skips by its own guard), settings Community switch, share-my-score (needs two quiz states), spoiler on the kpop build. The anime chat failure was my spec (the sasaeng hold is a K-pop rule); it now skips on `/anime` and was not re-run.

Load (real mode, 200 subscribers, 5 senders, 10 minutes, limit 500; the go is the lot prompt, passed as "go chat load test"; app, runner on one laptop, idle): 163 sent, 18 refused as rate_limited (per user limit), 32,599 of 32,600 deliveries (1 stale subscriber, gap fill recovered).

| stage | p50 | p95 |
|---|---|---|
| auth | 82 | 174 |
| ctx | 0 | 279 |
| filter | 1 | 3 |
| mention | 0 | 0 |
| rpc | 75 | 139 |
| total on the server | 247 | 488 |
| send as the client sees it | 257 | 499 (budget 400: over at p95, p50 within) |
| delivery | 328 | 615 (budget 800: within) |

The send p95 is above the 400 ms budget: the tail is auth (174) plus ctx (279, the channel info cache miss every 30 s) plus rpc. Not fixed in this pass.

CLS (chat-cls, 390 and 1440, light and dark): worst 0.0043 desktop, 0.0034 mobile, all 40 pass against 0.05.

Failures by owner (`S3-failures.md`): lane C: member join spec races the Join button (it counts the button before the viewer state arrives, so a first visit after onboarding skips the click; the product joins fine), under-15 spec needs a declared age under 15 (added scratch-under15.sql, mine). No lane B failures, no lane D failures in this pass.

Scratch files added: `scratch-under15.sql` (declares the fan 14 through the real cm_onboard), reset also removes the fan's posts and comments of today, second-pass.sh runs reset before the final seed.

## S3 third step: send p95 under 400 ms (train after 5433ea7)

Changes (all in `server/chat-http.ts` and `chat-handlers.ts`, lane B files): the room-level reads (filter lists and the names of a room already seen) start before `getUser()` and run with it (`warmRoom`); the room (space, channel kind) is cached 60 s by channel, apart from the fan; the per-fan part (tier, only for the TypeScript filter) is cached 10 minutes, since `cm_send` judges membership, mutes and bans itself and nothing is read twice; on a miss the public space reads of the fan's spaces run together instead of one after the other. `getUser()` stays on the write path, no getSession and no unverified JWT. tsc clean, 1,916 community tests pass.

Load rerun (same settings: 200 subscribers, 5 senders, 10 minutes, limit 500, the go is the lot prompt, passed as "go chat load test"; idle machine):

| stage | before p50 / p95 | now p50 / p95 |
|---|---|---|
| auth | 82 / 174 | 86 / 212 |
| ctx | 0 / 279 | 0 / 0 |
| filter | 1 / 3 | 1 / 3 |
| mention | 0 / 0 | 0 / 0 |
| rpc | 75 / 139 | 87 / 172 |
| server total | 247 / 488 | 190 / 354 |
| send, client side | 257 / 499 | 197 / 367 (budget 400: within) |
| delivery | 328 / 615 | 277 / 493 (budget 800: within) |

140 sent, 36 refused as rate_limited, 27,999 of 28,000 deliveries (one stale subscriber, recovered by gap fill). An intermediate run with a 2 minute tier cache gave send p95 404 ms (ctx p95 105): the 10 minute cache removes the remaining misses. Anime chat specs (chat-room, chat-guest) on the anime build: 16 passed, 1 skipped (the sasaeng hold, K-pop rule), desktop and mobile.
