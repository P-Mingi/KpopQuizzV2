# COMMUNITY-1 lane C (CMC): spaces, posts, IA, SEO

Read `docs/o1/briefs/COMMUNITY-1/COMMON.md` first, then `.claude/skills/kpopquiz-seo/SKILL.md` (you touch public pages).
Worktree `.claude/worktrees/o1-cmc`, branch `o1/cmc`, agent id `CMC`. You start after the contract freeze (S1): build against
`docs/community/CONTRACT.md`, `contract.types.ts` and `fake-store.ts`. Never change them: request changes from lane A in
`docs/o1/requests/CMC.md`.

## Your files (no other lane edits them)

`app/(site)/community/**` (except the `rules` and `report` pages, lane D), `app/sites/[site]/(anime)/community/**`, the hub
`app/sites/[site]/(hub)/community/**`, `components/community/cm/{home,space,board,post,editor,onboarding,people,requests,events}/**`,
`app/api/community/{me,onboard,spaces,invites,posts,comments,hearts,polls,requests,events,blocks,rules}/**` (with
`me/prefs` and `rules/accept`), `lib/community/{slugs,age,spoilers,doc-schema,indexability,floors}.ts`,
`lib/ux-v1/a0/nav.ts` (the dot only), the hub route map in `lib/site/registry.ts` (commit as F0), the TWINS rows
(`docs/o1/contracts/TWINS.md`, `twins.json`, commit as F0), the entry points on quiz results, the comments block, the group
hub and the series pages, the Burrow line, the Settings Community section, the `/u` Spaces row, the notification renderers
(`lib/notification-types.ts`), the sitemap, the TARGETS.md row, the CSP header rows of `apps/quiz/next.config.ts` (17.10,
commit as ORCH) and the route allowlist entries the new routes need (`lib/route-allowlist.ts`, commit as ORCH). GIF part
(17.15): the comment composer and comment row integration (import lane B's components), the `gif` node in `doc-schema.ts`,
the editor `GifBlock` and toolbar button, `PostBody` rendering, the SEO rendering of 17.11, the Settings switch "Play GIFs
automatically", the excerpt builder ("sent a GIF", " · GIF") in the notification renderers.

Boards: cm-s01 to cm-s05, cm-s03b (overview), cm-s09 to cm-s19 (except the chat wall of cm-s12-s17, lane B), cm-s23,
cm-s33 to cm-s36, the comment and post parts of cm-s39 and cm-s40, and steps 1 to 8 and 10 of `flow-community.dc.html`.
Apply corrections 4, 5, 6, 9 and 10.

## Deliverables (plan 3, 4.4, 7, 8.2 to 8.11, 10, 11.7, 11.13, 11.14, 13.3, 14.2)

The three community homes (hub S01 with the world switch and the passport jump transition, kpop S02 keeping the daily debate
panel and the labelled Team strip, anime S03), the space overview (S04 with every banner state and the invite field), the
board (S05: New, Hot, Top with periods, flair chips, full text search, held, pinned, featured, locked), the post page (S09:
summary block, PostBody renderer, spoiler block, quiz card, comments in 3 visible levels with "replying to @name", fold,
"N more replies", the 410 page), the anime spoiler post (S10: cover from `series_progress`, Reveal once per post, "Set where
you are" sheet), the editor (S11: restricted TipTap `@tiptap/*` v3 already in the repo, the toolbar, cover picker with
licensed photos and credit or a generated cover, spoiler line picker, summary, poll for trusted, quiz card by URL, preview,
local draft, every validation state), hearts, polls (results from 5 votes with the denominator), events (S33), request board
(S23), onboarding (S13 to S16 with the neutral age step, the confirm line, under 13 starting the passport deletion with its
7-day window), join flow (S12 sign-in sheet with `returnTo`), profile card (S18: no bio or links for 15 to 17, staff Mod tools),
block and mute (network-wide), notifications (S19 renderers), Settings Community (S36), the quiz loop entry points (S35:
results "Talk about it with STAY" and the Share button, the comments line, the group hub Fan space or request card, the Burrow
line), legacy routing `community/[space]/[[...rest]]` (thread and blog 301 to the imported post, 410 when removed; debate and
challenge as today), the 404 of the hub `/community` and the exact bytes of today's kpop and anime `/community` when the flags
are off, SEO (metadata, robots per plan 10, canonical, `DiscussionForumPosting` or `BlogPosting` JSON-LD for featured eligible
posts only, sitemap only with `NET_COMMUNITY_INDEXING`, IndexNow outbox on feature, unfeature, edit and delete, the "From the
fans" block on group hubs, the TARGETS.md row, the rules page stays lane D's), floors everywhere through `floors.ts`.

Tests: indexability (each of the 7 conditions alone), age bands (month boundaries, the birthday month, 1900, future refused),
reserved slugs against the 204 group slugs, the doc validator (unknown nodes, `javascript:` and `data:` links, the gif node
attrs exact, top level only, 4th refused, `src` refused), floors, spoilers, route tests on the fake store (flag off 404, Origin,
signed out 401, error codes), the twins check, `check:routes`, `check:indexability`, `check:sitemap-hygiene`,
`check:metadata-dupes`, `check:orphans`, `check-site-scope`; Playwright specs for onboarding, the under 15 lock, join, board,
post, comment, spoiler cover, request vote, resting space, share score from a results screen (two contexts, writes only with
`COMMUNITY_E2E_WRITES=1`; axe, light and dark, 390 and 1440). The flags-off parity of 40 kpopquiz.org URLs is run by ORCH in
S4: keep today's bytes when the flags are off.
