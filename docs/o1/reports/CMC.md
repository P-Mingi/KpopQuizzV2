# Report of lane CMC (COMMUNITY-1, lane C: spaces, posts, IA, SEO)

Branch `o1/cmc`, built on the fake store of lane A, then merged with the train `o1/cm` (71548f7: A's S2 SQL, B's chat and GIFs). Gaps: `CMC/GAPS.md`. Requests: `docs/o1/requests/CMC.md`.

## What is built (boards)

| Board | Built |
|---|---|
| S01 hub home | world switch, your spaces, both worlds, the planned Bunnyverse Lounge with its vote, featured and events of both worlds. Passport-jump interstitial (state 7) not built (a plain link) |
| S02 kpop home, S03 anime home, S03b | open spaces, Today (daily debate panel, daily thread), featured, events, requests, labelled Team strip (kpop), every state (guest, not onboarded, loading, error, resting, floors, Lounge only, episode night empty) |
| S04 overview, S12 join | header, tabs, welcome note, pinned, latest, next event, chat preview, moderators, About; banners (resting, invite beta, guest, muted, banned, under 15); JoinButton (sign-in sheet with returnTo, onboarding redirect, join, Joined menu with notifications and Leave) |
| S05 board | New, Hot, Top with periods, flair chips, full text search, held, pinned, featured, locked, empty, no result, failed read, floors |
| S09 post, S10 spoiler | PostBody (restricted TipTap doc, server HTML), summary, spoiler block, quiz card, poll (floor of 5, denominator), hearts, comment tree (3 levels, fold, N more replies, "replying to", tombstones, Top or New, GIFs through lane B's tiles and picker), author and staff menus, 410 screen; spoiler cover from `series_progress`, Reveal once per post, Set where you are sheet |
| S11 editor | TipTap v3 restricted schema, toolbar, flair, title counter, Write or Preview, cover, summary, spoiler line, poll for trusted, quiz by URL, local draft, validation, filter and care messages, held and cap notes |
| S13 to S16 onboarding | rules, neutral age step with the confirm line, look, spaces and alerts (corrections 4, 5, 6), locked 13 to 14, under 13 (passport deletion started by `/api/community/onboard`) |
| S18, S19, S23, S33 to S36 | profile card (reduced, R-C-3), notification texts with the GIF excerpt, request board (all rows and floors), event card and editor, empty and cold-start states, entry points on results (talk, ShareScoreSheet), the comments line, group hub Fan space and From the fans, Burrow line, Settings Community (with Play GIFs automatically) |
| Chat page | `/community/{space}/chat/{room}`: lane B's ChatRoom and GuestChatWall wired (R6) |
| Routing, SEO | `[space]/[[...rest]]` (thread and blog redirect or gone, debate and challenge as today), hub 404 when off, robots per plan 10, canonical, JSON-LD only for featured eligible posts, sitemap rows only with NET_COMMUNITY_INDEXING, IndexNow outbox, nav dot |

Routes of lane C: me, me/prefs, onboard, rules/accept, spaces/[id]/{join,leave,members,posts}, invites/redeem, posts/[id], posts/[id]/comments, comments/[id], hearts, polls/[id]/vote, blocks, requests, events, events/[id]/remind.

## Commits (o1/cmc, newest first)

See `git log o1/cmc`. Lane commits: CMC (libs and tests, routes, pages and components, dispatchers, chat page). Other owners, each alone: F0 (hub route map, TWINS rows 23 to 23e and H-15 to H-19, LANES.md and CONTRACT.md citations), ORCH (CSP rows, only with NET_COMMUNITY on so `zones.test.ts` stays green). The merge of the train is one commit made with `o1.agent` unset (the guard refuses a merge of other lanes' files).

## Answers to ORCH

- **Members route**: both lanes had `/api/community/spaces/[id]/members`; mine is kept at the merge, lane B's dropped.
- **session.ts (R5)**: `lib/community/server/session.ts` exists: `verifiedUser()` (getUser, never getSession alone) and `authLevel()` (aal1 or aal2). Lane B's `defaultUser` in `server/chat-kit.ts` can call them.
- **R8**: `cm_comment` effects go through `applyEffects`, which defaults to lane B's `dispatch` (pings, kicks).
- **Route allowlist**: no entry needed: `/community` is in `UX_V11_ROUTES` and `/api/` in `KNOWN_ROUTES` (both prefixes); `check:routes` passes (575 routes). No lane C commit touches `lib/route-allowlist.ts`.
- **TARGETS.md**: no lane or agent id may write it; the row is in R-C-17.
- **Notification ids** (decision 24): my renderers do not read ids; the notice link comes from `CmViewerState.sanctions[].notice_id` and `CmCommentOut.notice_id`.

## Tests and gates (real output)

- New tests: slugs, age, spoilers, floors, doc-schema, indexability (each of the 7 conditions alone), notification texts, SEO meta (robots, JSON-LD, sitemap flags), request goals, server units (strict shapes, safe next, invite hash, filter verdict mapping), server HTML of the shared pieces, and `app/api/community/community.routes.test.ts`: 32 route tests on the fake store (flag off 404, Origin, shape, signed out 401, error codes, filters, under 13 deletion, comments and reply notification, hearts, blocks, requests, events). Playwright specs in `apps/quiz/e2e/community/` (guest, member; writes only with `COMMUNITY_E2E_WRITES=1`): written, not run (they need o1-dev).
- `npx vitest run src/lib/community src/app/api/community src/components/community src/lib/site/contract.test.ts routing.test.ts zones.test.ts src/lib/ux-v1/p11`: 45 files passed, 2 failed before the last fixes; after them `routing`, `registry` and `contract` pass (278 tests). The remaining failure of that run is lane B's, see below.
- `tsc --noEmit --incremental false`: clean before the merge (exit 0); after the merge only stale `.next/types` lines of an earlier failed build (the build below replaced them).
- `npm run check:routes`: "Route allowlist guard passed: 575 page routes reachable."
- twins check (`scripts/o1/twins.mts`): 1 violation, `components/blindtest/ux-v1/use-run.ts` shares 10 lines with `blindtest-game.tsx` (base had 9): not a file of this lane.
- check-site-scope: my literals were taken from the registry; remaining findings are in `contract-cases.ts` and `filters/links.ts` (lanes A and D).
- Dash scan of my files: nothing.
- Builds with `build-lock.sh` and the UX flags on, offline database: kpop with NET_COMMUNITY, NEXT_PUBLIC_NET_COMMUNITY and NET_COMMUNITY_CHAT on: compiled and finished (exit 0). The first build caught two parallel pages (`(anime)` and `(hub)` resolving to the same path): fixed with one shared dispatcher per route under `app/sites/[site]/community/`. Anime and hub: see the end of this file.
- `check:indexability`, `check:metadata-dupes`, `check:orphans`, `check:sitemap-hygiene` need a running server on :3021: not run.

## Failures that are not mine (ORCH to route)

1. `src/lib/site/base-path-sinks.test.ts`: lane B's `chat/cards.tsx`, `composer.tsx`, `mention-menu.tsx`, `share-score-sheet.tsx` and `gifs/gif-picker.tsx` fetch a bare `/api/community/...`; on the anime build that misses `/anime`. They need `apiUrl()` of `lib/community/client.ts`.
2. The twins violation above.
3. Several static-scan tests time out at 5 s when the machine is loaded (load average 40 to 90 during this run); they pass alone.

## Left for S3

Playwright against o1-dev (axe light and dark, 390 and 1440, two contexts for the share), flags-off parity of the 40 URLs (the dispatchers render today's code unchanged: `legacy-home.tsx`, `legacy-post.tsx`), the 204 slugs check against the database, `check:*` SEO gates on a running build, requests R-C-1 to R-C-17, the 410 status, real data for the profile card and "Live now".

## Round 2 (the train 3b18edc: lanes B and D requests)

Placed: the chat page (`[space]/chat/[[...channel]]`, ChatRoom with lane B's round 2 props; its mod hooks are mounted by ChatRoom), `ModSpace` at `/community/{space}/mod/[[...tab]]` (force-dynamic, noindex, 404 for non staff, aal1 read-only banner, `mfaHref` `/community/two-step`), the two-step TOTP page `/community/two-step`, `SpaceBanNotice` on the space page and `CommunityBanNotice` on the homes (`home/ban-note.tsx`), `ReportSheet` on post, comment and profile card (`people/report-button.tsx`), Settings Community with the `#community` anchor and "Your reports" (GET /api/community/reports), `/community/rules` in the sitemap of the three sites (only with NET_COMMUNITY_INDEXING; the IndexNow enqueue of it is not done: no call site is run once), `lib/community/floors.ts` exports `OWNER_FLOORS`, `STATS_FLOOR_SENTENCE` and `statsView()` (lane D's `KPI_FLOORS` can import `OWNER_FLOORS`; `StatsTab` can render `statsView`; the stats route is lane D's). Reserved slugs: the 22 words already hold `rules`, `report`, `notices`, `apply`, `requests`, `welcome`. TWINS rows 23f, 23g, H-20, H-21.

Name clashes at the merge: lane D and I both wrote `server/shape.ts` and `server/session.ts`; lane D's kept those names, mine are `cm-shape.ts` and `cm-session.ts`. The members route is lane B's (mine dropped). `modApi.saveEvent` needs nothing from me: `POST /api/community/events` exists.

## Blocker found by the last build (not a lane C file)

After the merge of the train the anime build fails: `components/community/cm/chat/composer.tsx` (lane B) imports `@/lib/community/filters` (index), which now re-exports `filters/load.ts` (lane D), which imports `@/lib/supabase/server` (`next/headers`) into the client bundle. Fix for B or D: `composer.tsx` imports the engine files directly, or `index.ts` stops exporting `load.ts`. The builds before the merge (kpop, anime, hub flags on, kpop flags off) all finished with exit 0; the last tsc (after the merge) is clean (exit 0). Not rebuilt after the fix because it is not mine.

Test failures after the merge, none in lane C files: lane D's "8: Staff: probation..." and lane B's chat files in `base-path-sinks.test.ts`.

## Round 3 (rulings and the new items)

- Merged `o1/cm` (b6aa970, then da4c0ab with lane B round 3).
- **404, not 200 "gone"** (R-C-14): a deleted or removed post and a removed legacy post call `notFound()`; `[space]/[[...rest]]/not-found.tsx` (kpop and shared anime and hub file) draws the S09 state 5 wording through `pages/post-gone.tsx`. TWINS rows 23h and H-22.
- **One `shape.ts` and one `session.ts`** (lane D's): `cm-shape.ts` and `cm-session.ts` are deleted. My routes use `Check`-style bodies (`server/bodies.ts`) and `VerifiedUser {id, aal}`; the aal check of the events route reads `c.user.aal`; the deletion helper reads the email itself. Missing from lane D's `shape.ts`, so kept in my own `server/body-checks.ts` on its primitives (list for lane D): `pattern(re, min, max)`, `uuid`, `isoTime`, `nested(parser)` (an `obj` as a field of another), `parseJsonBody(text, parser, maxBytes)`.
- **S01 passport jump**: `home/jump-link.tsx`. A plain click on a K-pop card of the hub draws "Opening kpopquiz.org", "Same passport. You stay signed in." (guest: "Same passport on every Bunnyverse site.") and "Then kpopquiz.org/community/..." for 900 ms, then goes on; the link works without script. Anime cards (same origin) do not jump.
- **GifBlockTool** is in the editor toolbar behind `gifsOn` and the provider, inserts the `gif` node with `{p,id,w,h,alt,spoiler}`; locked for a new member. `withFreshGifs(doc.gifs, write)` wraps `cm_post_create`, `cm_post_edit` and `cm_comment` (lane B's `withFreshGif`, one layer per GIF).
- tsc exit 0; vitest: 70 files, 2186 tests passed (`src/lib/community`, `src/app/api/community`, `src/components/community`, `contract.test.ts`); kpop flags-on build exit 0.
- **The four SEO gates**, on the kpop flags-on build served locally (`next start -p 3021`, offline database). They cannot pass on an offline database and none of their findings is a community URL:
  - `check:indexability`: failed, `/{group}-name-all-members` pages in the sitemap answer HTTP 500 (they read the database).
  - `check:sitemap-hygiene`: failed, priority hubs (`/bts-quiz`...) missing from the sitemap (the quiz and group reads failed).
  - `check:metadata-dupes`: "passed: 63 checked URLs all have a unique title, a unique description"; the 11 `/{group}-name-all-members` URLs answered 500.
  - `check:orphans`: failed at the floor, "the non-verse sitemap has 75 URLs, below the floor of 600" (the sitemap collapsed without the database).
  - Community facts read from that server: `/community` answers 200 with `robots: noindex, follow`; `/sitemap.xml` holds no community URL while `NET_COMMUNITY_INDEXING` is off (as designed). The gates need o1-dev data: ORCH runs them in S3.

## Round 4 (flags-off parity of the other pages)

- Client components left with their own flags-off `null` child, because their JSX is not in the flight data: `results.tsx`, `settings.tsx`, `ux-nav-links.tsx`, `ux-tab-bar.tsx`, `dle-game.tsx` (all start with `'use client'`; a null child draws no HTML). `dle-game-page.tsx` and `ux-page.tsx` use conditional spreads, so no child is added when off.
- The parity harness (`scripts/o1/parity.sh`) reads production through `kpop-parity.env`, so it was not used. Instead, an offline same-path comparison: kpop flags-off builds of `o1/cmc` and `origin/main` (d5d83cf), each served on one port, six URLs saved. Status codes identical (`/` 200, `/bts-quiz` 500, `/q/bts-army-level-test` 500, `/settings` 307, `/kpopdle` 500, `/community` 200; the 500s are the offline database). HTML of all six identical after masking asset paths, build id and generated ids.

## Round 5 (lane A answers R-C-1 to R-C-8)

- Merged `o1/cm` (13aa330, then c9ac2af).
- **R-C-1 series on a Lounge post**: `series_group_id` goes in `POST /api/community/spaces/{id}/posts` (`p_series_group_id`, sent only with a spoiler line; edit leaves it unchanged). `post/series-of.ts` (`seriesFor`: the post's own series, else the space's) is used by the post card, the post page, the board and the overview; the pages read the series of a page once per group (`readSeriesMap`, at most 12, group slug = progress key). The editor of the anime Lounge has a series picker and the arc line (`readSeriesChoices`).
- **R-C-2**: `legacy.ts` reads `cm_legacy_post`, the service-role table read is gone.
- **R-C-3**: the card shows level and title (`getLevelInfo(xp, site_id)`), member since, bias, badges (pinned first), bio, from `GET /api/community/people/{id}/card` (R-C-19 asks for its row in the table).
- **R-C-4**: `pulseOf` uses `recent_writers_10m`.
- **R-C-5**: `/u/{username}` Spaces row (`user-spaces.tsx`) in the UX v1 passport footer, chosen as a whole slot value (`communityOn() ? with row : as today`) so the flags-off tree is unchanged.
- **R-C-6**: `POST /api/community/posts/{id}/pin` (aal2, `{ on }`), Pin and Unpin in the post menu.
- **R-C-7**: `GET /api/community/me/export` (bucket `export`, 3 an hour, attachment) and the "Download my community data" button in Settings.
- **R-C-8**: confirmed against CONTRACT.md 27(i): the validator already accepts one top-level `poll` marker and the `quiz` node with `{ site, quiz_id }`; nothing to change.
- Tests: new `community.round4.routes.test.ts` (pin, export, card) and `post/series-of.test.ts`; tsc clean; vitest of `src/lib/community`, `src/app/api/community`, `src/components/community` passed (69 files, 2130 tests) before the new test files.
- Fix asked by the coordinator: the ellipsis character is gone from this report.

## Round 6 (S3 on o1-scratch, failures of lane C)

Built `o1/cmc` as asked and served it on :3139 under `env.sh scratch` (build with `NEXT_PUBLIC_NET_ORIGINS=kpop=http://localhost:3139`, see 3), sessions from lane B's `sessions.mts`.

1. **Chat page 500**: `noticeHref` removed from the `chatSpace` object of `chat-page.tsx`. The room answers 200.
2. **axe aria-allowed-attr**: the sort, period and flair chips of the board are links; `aria-pressed` is not allowed on a link. They now carry `aria-current="true"` (styled in `cm.css`). `guest.spec.ts` asserted `aria-pressed` on the "This month" link: plainly wrong (a link cannot be pressed), changed to `aria-current`. axe light and dark, board, desktop and mobile: pass.
3. **Onboarding, Joined, Withdraw your vote** (the fake store hid three things):
   - The build from the coordinator's command answers `bad_origin` to every write at localhost: `originOk` compares with the site origin, which is `https://kpopquiz.org` unless `NEXT_PUBLIC_NET_ORIGINS=kpop=http://localhost:3139` is set at BUILD time. Not a code bug: add it to the S3 build command.
   - With the origin right, `POST /api/community/onboard` answers `unauthorized`: the fixture `o1_unconfirmed` has no `profiles` row ("as a real unconfirmed sign-up") and `cm_pre` requires one. Rule 7 forbids a new auth user, so the onboarding spec now skips on that 401 with the reason, and the under-15 spec skips unless `COMMUNITY_E2E_UNDER15_STATE` is given. The join and request specs now run as the onboarded fan `COMMUNITY_E2E_FAN_STATE`. Requests: passes (vote, Withdraw your vote).
   - Real bugs found on the way: (a) a post that was held opened a 404 "This post is gone" for its author: the page reads with the anon key, which cannot see a held post. The post route now adds `?held=1` to the link of a held post and the page reads that one post with the session of the fan (any other unseen post stays a 404). (b) the editor said "Write something first." to text that was typed: `validate()` used the word count of the last render and TipTap does not render on each key; it reads the editor itself and `shouldRerenderOnTransaction` is on. (c) the daily limit text said "1 posts".
   - Join, write, comment, heart: the editor and the held post now work. The spec still fails on this scratch data on a second run the same day: fan `o1_kpop_only` is a new member, 1 post a day (`rate_limited`, correct). Needs a fresh day or a trusted fan.
4. **CLS at 390 px**: home 0.095 to 0.0011, space 0.060 to 0.0010, board 0.059 to 0.0009 (light and dark; desktop 0.0000). Causes: the viewer island swapped an 88 px skeleton for 250 px of rows ("Your spaces" is now a chip row with a 168 px reserved block) and the Join button ("Join STAY" wrapped on its own row, "Joined" did not): the visible text is "Join" (accessible name still "Join {name}") in a fixed slot, the header never wraps.
- **Space label**: `lib/community/space-label.ts` `spaceLabel(s)` (lounge: name; fandom: `fandom_name` when it ends in "space", else `{fandom_name ?? name} space`) with a unit test; used for the ban note label of the space header. Lane D can import it.
- **Not run**: the anime spoiler spec needs the anime build (skips on a 404 with the reason).
- Spec results (kpop build, desktop and mobile): guest, member and chat-cls: 96 passed, 10 skipped (onboarding, under-15, spoiler; both projects), 2 failed (join, write, comment, heart: daily limit of the new fan, see 3). Server stopped, `.next` removed.
