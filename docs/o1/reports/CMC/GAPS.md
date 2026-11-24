# CMC gaps: plan, boards and contract against what is built

One line each: screen or section, what differs, what I built, why. "Request R-C-n" is in `docs/o1/requests/CMC.md`.

## Not built (and why)

- S01 state 7 (the "Opening kpopquiz.org, Same passport. You stay signed in." interstitial): not built. A K-pop card on the hub is a plain link to `https://kpopquiz.org/community/{space}`; the passport jump of lane B4 already signs the fan in on arrival. The copy of correction 9 is not shown anywhere. Reason: the jump is a redirect the shell owns, an interstitial would sit in front of it and needs the shell.
- S18 profile card: avatar, name, handle, staff flair, View passport, Follow, Mute, Block (confirm), Report, Mod tools. Missing: level chip, "since", bias group, 3 badges, bio. The contract has no read for them (R-C-3).
- `/u/{username}` "Spaces" row: not built (R-C-5): RLS gives a member only their own rows and there is no public RPC.
- S36 "Download my community data": left out (R-C-7): no route, no passport export to join.
- S10 on the Anime Lounge: the spoiler line and its cover work in a series space (`group_id` is the series). A Lounge post that carries a line has no series (R-C-1): it is covered with "This post has spoilers." and Reveal, the picker is not offered in a Lounge, and "Set where you are" is hidden there.
- S11 cover picker: "Generated cover" and "Licensed photo of {group} - {credit}" buttons. The library list (`photos`) is empty in this build: no read maps `cover.photo_id` to an `entity_images` row yet, and the cover (generated or photo) is not drawn on the post page. The value is stored.
- S11 GIF button and S39 picker: the `gif` node, its validation, its server HTML and the `GifBlock` extension are built; the toolbar button and the picker need lane B's `GifButton` and `GifPicker` (R-C-10). Comments render a GIF with `GifFigure` (still, tombstone) until `GifTile` can be merged.
- S11 quiz card by URL calls lane B's `GET /api/community/cards/quiz` (R-C-11); the card of a post is resolved by quiz id on the server.
- S09 410 page: rendered with HTTP 200 and noindex (R-C-14).
- Legacy `thread` and `blog`: a permanent redirect answers 308 not 301 (R-C-15), and `legacy_ref` is read as `thread:{id}` and `blog:{id}` (R-C-2).
- S02 "Live now": needs `recent_writers_10m` (R-C-4); approximated, never above the truth (two posters today and a message in the last 10 minutes).
- Reports: Report on a post, a comment and a profile card is a link to `/community/report?type=&id=` (R-C-12). Lane D owns the sheet.
- Pin a post and Feature, Hide, Lock, Move, Mark spoiler: the staff menu links to lane D's mod page (R-C-6, R-C-13). IndexNow on feature and unfeature is lane D's action calling `queueIndexNow` (`lib/community/seo/outbox.ts`, exported); on a material edit and on delete it is called by my routes.
- Event hosts: "with @name" comes from the space staff list by `created_by`; an event by a staff member who is no longer listed shows no host.
- S19: the bell shows `title` and `body` as the SQL writes them (C06). The TS builders (`notification-text.ts`: titles, grouped actors, the GIF excerpt, "GIF: {alt}" for emails) are tested and exported for the digest and the SQL text; the bell list itself is not changed (it is lane A's row text).
- Realtime pings from my routes: `effects.ts` keeps the effects and calls a sender that lane B registers (R-C-9). Nothing is sent from a guess.
- Hub home S01 featured posts and events: read per open space (8 spaces at most). Fine for the launch set; a hub-wide read RPC would be cheaper.
- The 204 group slugs against the reserved list (S3 on o1-dev): the unit test runs on every slug the repo knows (`RELATED_GROUPS`); the table check needs the database.

## Choices where plan and board were silent or differed

- S02: the page has one main column and an aside (Your spaces, requests, Team strip) instead of the board's left side column with links; Rules and Ask for a space sit under the title. The board's "Report content" link is not on the home (the report page is lane D's).
- Flags off: `/community` and the post pages render today's code unchanged. The two page files became dispatchers (`page.tsx`, `[space]/[[...rest]]/page.tsx`) and today's code moved untouched to `_legacy/home.tsx` and `legacy-post.tsx`. `revalidate = 30` was added to the dispatchers (plan 11.7); today's page had none.
- Indexability condition 5 (title cluster): it never makes a post ineligible, it asks for the qualified SEO title (plan 10 says the qualifier replaces the refusal).
- Indexability condition 1: `locked_at` set counts as "locked for moderation"; there is no separate moderation lock flag in the contract.
- `NEXT_PUBLIC_NET_COMMUNITY` gates the client islands, the nav dot, the settings section and the entry points; `NET_COMMUNITY` gates pages, routes and every read.
- Onboarding step 4: the suggestions are the open spaces of the site (up to 4, the Lounge included), all unticked; "from what you play" is not computed (no read of plays by group in the contract). The space the fan clicked Join on is joined first with the fixed line "Joining {name}" (correction 4).
- Onboarding `rules-updated`: the list of changed rules is a prop (`changed`), empty while the rules version is 1.
- S33 editor: dates are typed in the staff's own zone and sent as UTC (correction 10). "Preview on the community home" is not drawn.
- S35: the results card says "The K-pop talk is open" for the Lounge fallback (the board shows "STAY space is open" only for a group space).
- The `/api/community/me` answer carries `signed_in: true` for a signed-in fan (the contract types only list `signed_in: false` for a guest).
- Every route is built on a strict hand-written body validator (`server/shape.ts`): the repo has no zod and no dependency may be added.
- Tests of the pages run as server HTML (`renderToStaticMarkup`) because vitest only collects `*.test.ts`; the Playwright specs are in `e2e/community/` and need o1-dev.
