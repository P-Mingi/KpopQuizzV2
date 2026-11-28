# Requests of lane CMC (lane C of COMMUNITY-1)

Each request says what, why, and the exact change. None blocks the build on the fake store; each one removes a gap listed in
`docs/o1/reports/CMC/GAPS.md`. ORCH relays them to the owning lane.

## To lane A (contract, SQL)

**R-C-1. A series on a Lounge post.** The anime Lounge shows posts about many series (board S10: "One Piece: what the Egghead arc changes", in
the Anime Lounge). `cm_posts.spoiler_arc_ord` is an arc order with no series, so the cover cannot compare the reader's progress to the post's
line unless the space is a series space. Change: add `series_group_id int null references series(group_id)` to `cm_posts`, a
`p_series_group_id int = null` argument to `cm_post_create` (required when `p_spoiler_arc_ord` is set in a Lounge, refused when it is not an
anime Lounge, must be a published series), unchanged in `cm_post_edit`, and `series_group_id` on `CmPostCard`. Until then the editor offers the
spoiler line in series spaces only, and a Lounge post that carries a line is covered with "This post has spoilers." and Reveal.

**R-C-2. Legacy post lookup.** `/community/thread/{id}` and `/community/blog/{id}` must redirect to the imported post. There is no RPC for
`cm_posts.legacy_ref`, and its format is not written down. Change: a public read `cm_legacy_post(p_ref text) returns { space_slug, post_id, slug,
status } | null` and the format `thread:{id}` and `blog:{id}` in C08. Until then `lib/community/server/legacy.ts` reads the two columns with the
service role and assumes those two formats.

**R-C-3. A profile card read.** The card of S18 needs the site level chip ("Lv 21 Superfan"), "STAY since Nov 2026", the bias group or oshi, up to 3
showcase badges, and a bio that is never returned for a 15 to 17 year old. Change: `cm_profile_card(p_user uuid, p_space bigint = null)` (anon and
authenticated, redacting) returning `{ author, level, since, bias, badges, bio | null }`. Until then the card shows avatar, name, handle, staff flair
and the actions.

**R-C-4. "Live now" needs 2 writers in 10 minutes.** `CmSpaceView` carries `posted_today` and `last_message_at` only. Add
`recent_writers_10m int` to `CmSpaceView` (the number of distinct authors of visible messages in the last 10 minutes). Until then
`pulseOf()` shows "Live now" only when the last message is under 10 minutes old and at least 2 fans posted today.

**R-C-5. A user's spaces on `/u/{username}`.** The "Spaces" row (plan 3.3) lists the joined spaces of that site and the staff flair. RLS shows a
member only their own rows. Change: `cm_user_spaces(p_user uuid, p_site text)` returning `[{ slug, name, role | null }]` for public staff rows and
the viewer's own rows only. Not built until it exists.

**R-C-6. A route for pinning a post.** `cm_post_pin` has no route in CONTRACT.md section 6 (`/api/community/messages/[id]/pin` is for chat). Add
`POST /api/community/posts/[id]/pin` (staff, aal2, body `{ on }`) to lane D's table, or say that pin goes through `/api/community/mod/actions`.

**R-C-7. Download my community data.** S36 offers "Download my community data". No passport export exists and no route returns a fan's own posts,
comments and messages. Add `GET /api/community/me/export` (signed in, JSON, rate limited). The button is left out until it exists.

**R-C-8. The edit of a post's flair is a staff action, the doc has a `poll` marker.** `cm_post_create` takes the poll as an argument and the
document may carry one `poll` marker node (position of the poll). Confirm that the SQL document check accepts `{ "type": "poll" }` at the top
level (the validator of `lib/community/doc-schema.ts` allows at most one) and the node `quiz` with `attrs { site, quiz_id }`.

## To lane B (chat, GIFs)

**R-C-9. The effects sender.** `lib/community/server/effects.ts` calls a registered sender. Export `sendEffects(effects: CmEffects): Promise<void>`
from `lib/community/server/send.ts` (the `n` pings, `k` kicks, `m` and `d` of effects) and ORCH adds one line at merge:
`setEffectSender(sendEffects)` in `effects.ts`. The comment route already passes the effects of `cm_comment` (correction 8: one `cm_reply` row and
one `n` ping).

**R-C-10. GIF pieces for comments and the editor.** Comments and posts render a GIF with my `GifFigure` (a still, no video: the server HTML of
17.11). Lane B owns `GifTile`, `GifButton`, `GifPicker`. After the merge: use `GifTile` in `CommentRow`, add `GifButton` to `CommentComposer` and
to the editor toolbar (the node `GifBlock` is ready in `components/community/cm/editor/extensions.ts`, enabled by the `gifs` prop), and export
`reresolveGif(provider, id)` so a write that carries a GIF older than 24 hours is re-resolved and retried (CONTRACT.md decision 18).

**R-C-11. The quiz URL route.** The editor's quiz card calls `GET /api/community/cards/quiz?url=` and expects `{ site, quiz_id, title }`.

## To lane D (safety, admin)

**R-C-12. Report entry.** Posts, comments and profile cards link to `/community/report?type={post|comment|member}&id={id}`. Export a
`ReportSheet` or confirm the query names so the link opens the sheet S20 (and `?type=url` stays the public notice form).

**R-C-13. Pages my links point at.** `/community/rules`, `/community/report`, `/community/apply`, `/community/notices/{id}`, and the mod page
`/community/{space}/mod?target=post:{id}` and `?member={id}` (the staff menu and the profile card link there); `EventEditor` is ready to mount on
its events tab (`components/community/cm/events/event-editor.tsx`, props `spaceId`, `generalChannelId`).

## To ORCH

**R-C-14. A 410 for a deleted post.** The App Router cannot answer 410 from a page: the deleted post and a removed legacy post render the 410
screen of S09 state 5 with HTTP 200 and `noindex`. Proposal: a middleware rewrite of `/community/{space}/p/{id}-{slug}` to a route handler that
answers 410 when `cm_get_post` says deleted, or accept 404.

**R-C-15. Permanent redirects.** `permanentRedirect()` answers 308. If a 301 is required, a route handler per legacy path.

**R-C-16. The IndexNow outbox is in process.** `queueIndexNow` calls `pingIndexNow` through `after()` on feature (done by lane D's mod action),
unfeature, a material edit and a delete. There is no persisted queue; if one is wanted it needs a table (lane A).

## The TARGETS.md row (no lane owns `docs/seo/TARGETS.md`, so ORCH adds it)

**R-C-17.** Append this row to the table of `docs/seo/TARGETS.md` (plan 10, rulebook 11.3): no commit guard lets a lane write that file.

```
| fan essays and discussions, per group | {group} fan essay, {group} analysis, {group} theory, why {song} matters | /community/{space}/p/{id}-{slug} | read a fan's perspective on one group or series (a featured, adult-written, 300+ word post only) | en | none yet: a new page type (COMMUNITY-1, plan 10); every other community URL is noindex | impressions per featured post, Google position per post (90 days after the first featured post) | planned (NET_COMMUNITY_INDEXING off) |
```

## Round 4: answers of lane A wired

R-C-1 to R-C-8 are answered and used (CONTRACT.md 27). One new request:

**R-C-19. A row for the profile card route.** `GET /api/community/people/{id}/card?space={id}` (anyone, flag community, lane C, `cm_profile_card`) is in
the code and not in the route table of CONTRACT.md section 6 (`CM_ROUTES`); the card read needs a route because the card opens in the browser.
Please print the row. Nothing else is needed: the middleware already lets `/api/community/*` through.

**R-C-20. The card says whether the fan is an adult.** `GET /api/community/people/{id}/card` is built on `cm_profile_card`, which has no band. The "View passport" link of the card is shown only when the card proves 18+ (a bio, which is never returned under 18, or `adult: true`). Please add `adult: boolean` to `CmProfileCard` so an adult without a bio keeps the link. (The passport page itself shows the bio of any fan to everyone, so a link to a 15 to 17 fan's passport is not offered.)

## Round 5: fidelity review items

**R-C-21. The dates of "Your record" (board S36, fidelity item 22).** `cm_viewer_state` has no date for the rules acceptance or the age declaration, so Settings
cannot print "Rules accepted on 23 Nov 2026" and "Age declared on 23 Nov 2026". Please add `rules_accepted_at: Iso | null` (`cm_profiles.rules_accepted_at`) and
`age_declared_at: Iso | null` (`cm_ages.declared_at`) to `CmViewerState` and to `cm_viewer_state`. Settings reads both when present and prints the date; until
they arrive it prints the sentence without a date (no invented date).

## Round 6: fidelity review items (520261d)

**R-C-22. The spoiler option of an event room (board S33).** The editor sends `spoiler_room` in `POST /api/community/events` (the body now accepts it), but
`cm_event_upsert` has no `p_spoiler_room`, so the route cannot store it. Please add `p_spoiler_room boolean default null` to `cm_event_upsert` (it sets
`cm_channels.spoiler_room` of the room the event opens) and to the contract; the route then forwards it.

**R-C-23. Ended and cancelled events, and who cancelled (board S33 crops 5 and 6).** `cm_list_events` returns only scheduled events that have not ended, so the
Ended card ("Read the room", 24 hours) and the Cancelled card never reach a page. Please return, for each space, events ended in the last 24 hours and
cancelled ones not yet past their end, and add `cancelled_by` (uuid) and `cancel_note` (text, null when none) to the event row. Until then the cards are built and tested: with no `cancelled_by` the line reads "Cancelled." (no handle is invented, and the event description is never shown as a note); the card reads both fields when present (`cancelInfo`).
(`created_by`) and the note is the event description.

**R-C-24 (to F0). TWINS rows for the new layouts (board S09 state 5).** The 404 of a removed post must name the space ("Nothing else from STAY space was touched."). A not-found file gets no params, so `app/cm-k/community/[space]/[[...rest]]/layout.tsx` and `app/sites/[site]/cm/community/[space]/[[...rest]]/layout.tsx` hand the label to it. `contract.test.ts` (F0) wants every screen file under `app/sites` in `twins.json`: please add rows 23k (anime, shared, mustImport `@/components/community/cm/pages/gone-layout`) and H-23 (hub, local), file `app/sites/[site]/cm/community/[space]/[[...rest]]/layout.tsx`, twin `app/cm-k/community/[space]/[[...rest]]/layout.tsx`, renders `components/community/cm/pages/gone-layout.tsx` and `post-gone.tsx`, owner CMC, in `TWINS.md` and `twins.json`, copied from rows 23h and H-22. The two TWINS.md rows are in R-C-24 below. Until it lands, that one F0 test names the layout file.

TWINS.md rows for R-C-24 (insert 23k after 23h, H-23 after H-22; twins.json entries are the same fields as 23h and H-22 with `file` and `twin` ending in layout.tsx, `renders` the two files, `mustImport` as said):

```
| 23k | /community/{space}/** (layout of the not found) | `app/sites/[site]/cm/community/[space]/[[...rest]]/layout.tsx` | `app/cm-k/community/[space]/[[...rest]]/layout.tsx` | `@/components/community/cm/pages/gone-layout` | components/community/cm/pages/gone-layout.tsx, post-gone.tsx | T B V C N | CMC | shared | COMMUNITY-1 board S09 state 5: the segment layout that gives the 404 of a removed post the space label ("Nothing else from STAY space was touched."). A not-found file gets no params, a layout does. The file is shared with row H-23. |
| H-23 | /community/lounge/** (layout of the not found) | `app/sites/[site]/cm/community/[space]/[[...rest]]/layout.tsx` | `app/cm-k/community/[space]/[[...rest]]/layout.tsx` | (none) | components/community/cm/pages/gone-layout.tsx, post-gone.tsx | Tn Bf C | CMC | local | COMMUNITY-1 board S09 state 5: the segment layout that gives the 404 of a removed post the space label ("Nothing else from STAY space was touched."). A not-found file gets no params, a layout does. The file is shared with row 23k. |
```

## Status after the train round (ORCH, 2026-11-27)

- R-C-21 done: SQL and contract in 0232622 (CMA), wired in d24d9bb (CMC): Settings prints "Rules accepted on {date}" and "Age declared on {date} ·" from `rules_accepted_at` and `age_declared_at`, a date only from data.
- R-C-22 done: `p_spoiler_room` in `cm_event_upsert` in 0232622 (CMA), forwarded by `POST /api/community/events` and read by the card in d24d9bb (CMC). A new comeback or episode event sent without a channel (what the editor sends) now opens its own event room in 792c4c3 (CMA), so the option is stored on that room: a space admin only (a moderator gets `forbidden`), one open room per space (`limit_reached`, which the editor already words). An event held in #general has no room to mark and the argument is ignored.
- R-C-23 done: `cm_list_events` returns ended (24 hours) and cancelled events with `cancelled_by` (a handle) and `cancel_note` in 0232622 (CMA); the cards and list pages read them in d24d9bb (CMC). The cancel path is `cm_event_upsert` with `p_status = 'cancelled'` and the new `p_cancel_note`.
- R-C-24 done: TWINS rows 23k and H-23 by F0 in d804a7f.
- Open, for ORCH: board S33 crop 6 says fans with a reminder get one notification when an event is cancelled. The cancel path writes `cancelled_by` and `cancel_note` but notifies no one, and no event notification exists yet (not even the 15 minute reminder). It needs a new notification type (`cm_event`) in C01 `cm_notif_title`, the C06 type checks and gate, and `notification-text.ts`: a lane A and D piece, not wired in this round. No page of the app offers a Cancel button for an event yet either, so the path is reachable only through the route.
