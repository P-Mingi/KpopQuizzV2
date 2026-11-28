# Requests of SEO2

The ORCH-owned requests of agents 2 and 3 (T-04 part 2, A3-09, A3-03 CI part) were done by agent 1 on behalf of ORCH: .github/workflows/indexnow.yml (jobs warm-cache and link-check-hub, scripts/o1/site-probe.mjs), apps/quiz/next.config.ts (T-10 hygiene headers, A3-09 Content-Language fr on the hub build).

## S5 follow-up for SEO-2B (heads are frozen until 3 Dec)

SEO-2A S5 moved the body of every kpopquiz.org group hub (answer lead, FAQ, FAQPage, numberOfItems) to the published count (the length of `getHubQuizzes`). Fix round R1-G3: the head of every hub that is not frozen (title, meta description, og:description, robots of an empty hub) and the default intro now read the same count through one shared helper, `hubPublishedCount` (`lib/seo/hub-count.ts`), which the fan facts trivia page and the share card `/api/og/group/{slug}` read too. A failed read keeps the counter in the head (never a noindex on a database blip).
The 12 frozen hubs (`top-clicks-freeze.ts`: illit, cortis, seventeen, stray-kids, bts, babymonster, aespa, newjeans, ateez, twice, ive, enhypen) still say `groups.quiz_count` in their head (`legacyGroupHubMeta` in `lib/seo/frozen-heads.ts`). When the counter and the list differ, their head and body say two numbers (rule 4.2) until SEO-2B.
SEO-2B, from 3 Dec: `legacyGroupHubMeta` reads `hubPublishedCount` too (pass `published` to it from `generateGroupQuizMetadata`), and `frozen-heads.ts` and its tests are updated in the same commit.

PR body line (R1-G3): "The 12 frozen hubs keep main's head, so where groups.quiz_count and the published list differ they show two numbers (head and body) until SEO-2B."

## From agent 4 (SEO-2A points 5 and 7): for ORCH

1. link-allowlist row (A6-02, A3-05). `docs/o1/contracts/link-allowlist.md` and `.json` are not in the SEO2 paths. The article `/articles/guess-the-kpop-idol-guide` now carries one followed link to Kpopdle in its first screen, drawn only while `hubGameOpen('kpopdle-idol')` (same gate as the existing row `guess-idol-kpopdle`). Add this row, same order in both files, before the PR merges, or `check-network-links` fails on the built article:

   | id | from | page | to | href | rel | query | max | source |
   |---|---|---|---|---|---|---|---|---|
   | guess-idol-guide-kpopdle | kpop | /articles/guess-the-kpop-idol-guide | hub | /kpopdle | followed | no | 1 | SEO-2A A6-02 and A3-05, owner ruling 2026-11-27: one sentence in context above the first H2, anchor Kpopdle; the hub's dailyGuess |

2. flags-env.md (A7-06). Add one row; the file is not in the SEO2 paths:

   | `NET_UGC_FLOOR` | server | SEO2 | kpop build: a fan quiz under the quality floor (under 5 questions, or older than 90 days with 0 clicks, under 10 impressions, under 25 completed plays, no verified explanation, not Team) answers `noindex, follow` and leaves the sitemap (`lib/seo/ugc-quality-floor.ts`) | Unset or anything but `1`: today's pages and sitemap. Default. The owner sets it (docs/seo/OWNER-SEO-2.md) |

3. Baselines rewritten for these ids only (each checked equal to the committed file once the added link is removed): the Flight tree of the blindtest hub with V12 on (`__o1_site_tree__/blindtest-hub-v12-on.json`) and its HTML (`__o1_kpop_blindtest__/hub-v12-on.html`) for A6-03; the quiz page tree (`__o1_kpop_tree__/quiz-page*.json`) for A7-03.

## For SEO-2B (heads stay frozen until 3 December)

- A6-03 step 3: when the owner lifts `/blindtest` from `top-clicks-freeze.ts`, retitle it "K-pop Blind Test: Play a 10-Second Clip Quiz" (audit A6 row A6-03) so it stops sharing "Guess the Song" with `/guess-the-kpop-song`; update `frozen-heads.ts` and its tests in the same commit.
- A6-02: the head of `/articles/guess-the-kpop-idol-guide` is frozen; SEO-2A changed its body only. If the owner wants the title to move toward "by picture", that is a 2B head change.
- A7-01: `/q/babymonster-quiz`, `/q/illit-quiz` and `/q/cortis-quiz` are frozen, so they keep the narrow generic-title test (title and H1 unchanged). When the owner lifts one of them, it takes the widened test with no further edit (`frozen` is read from `top-clicks-freeze.ts`).
- A6-03 step 4 (the clip length in the landing answer block): not done, the game has no short-clip mode.

## For ORCH: rulebook text and PR wording (agent 4, SEO-2A points 5 and 7)

`.claude/skills/kpopquiz-seo/SKILL.md` is not in the SEO2 paths. Two additions the audit asks for, ready to paste (ORCH or the owner commits them, with the ORCH agent id):

1. Section 8, new rule 8.5 (audit A7-03; the code does this since SEO-2A): "Hub and quiz page: both are self canonical, never a cross canonical. The hub owns '{group} quiz', '{group} test', '{group} quizzes' and '{group} games'. A fan quiz page whose creator title is only one of those phrases (the bare group name, '{group} quiz', 'quizz', 'trivia', a number, 'kpop', the fandom name with a quiz word) shows a qualified title instead (lib/seo/generic-title.ts, quiz-meta.ts), and every card or list that links to it says the qualified title (lib/seo/card-title.ts). A page whose head is frozen (top-clicks-freeze.ts) keeps the narrow test until the owner lifts it. Each /q/ page carries one in-body followed link to its hub right under the intro, anchor '{Group} quiz'; the 'More {Group} quizzes' section action uses the same anchor."

2. Section 9, rule 9.2 allowlist, add the line: "UGC quizzes under the quality floor (audit A7-06): under 5 questions, or older than 90 days with 0 clicks and under 10 impressions in 90 days, under 25 completed plays, no verified explanation and not a Team quiz. They answer noindex,follow and leave the sitemap; they stay playable and linked. Behind NET_UGC_FLOOR=1 (lib/seo/ugc-quality-floor.ts), set by the owner. A page of top-clicks-freeze.ts is never floored."

3. The written noindex reason for the SEO-2A PR body (rule 9.2, last sentence): "Noindex reasons in this PR: (a) 39 derived game pages (36 blind test group pages, exo and shinee Name them all, stray-kids Which member) had 0 clicks in 3 months and are thin variants of their hubs (rule 1.3, DEMAND_DEMOTED); they stay playable, linked from the hubs and noindex,follow, and leave the sitemaps. (b) The quality floor of fan quizzes (rule 9.2 line above) is coded and OFF: no page changes until the owner sets NET_UGC_FLOOR=1. (c) OtakuQuiz quizzes with fewer than 5 questions (A7-12, scaled-content risk on the new /anime sub-folder) answer noindex,follow and leave /anime/sitemap.xml; they stay playable and linked. This one has no switch: it applies at merge, and the page and the sitemap read the same count, the length of the questions (lib/seo/quiz-floor.ts). Pages affected: N (the owner's read-only count below, run before the merge)."

   The count for (c), read-only, for the owner (Supabase SQL Editor): `select count(*) from public.quizzes where site_id = 'anime' and status = 'published' and jsonb_array_length(questions::jsonb) < 5;` The slugs, for the post-deploy IndexNow check (they leave the sitemap, so the diff submits them as removed): `select slug from public.quizzes where site_id = 'anime' and status = 'published' and jsonb_array_length(questions::jsonb) < 5 order by slug;` Replace N in the line above with the count before the PR body is pasted.

4. Gate note: `check-network-links` also needs the allowlist row of item 1 of the section above ("From agent 4") in both `link-allowlist.md` and `.json`, in the same order, before the SEO-2A gates run; without it the built article `/articles/guess-the-kpop-idol-guide` fails the check.

5. Baselines rewritten in the fix round, each checked against the committed one: `__o1_kpop_tree__/hub-v11.json`, `hub-v11-bare.json`, `hub-v11-category.json`, `hub-v12.json` (the hub quiz list gets two props, groupSlug and fandomName, so a title that is only the fandom name plus a quiz word gets the qualified anchor, A7-02), and `hub-v11-empty.json`, `hub-v12-empty.json` (the 'Fans also play' top quiz link of SEVENTEEN reads 'SEVENTEEN fan trivia quiz' instead of the creator title 'SEVENTEEN trivia', A7-01 and A7-02).

## From agent 1 (SEO-2A point 1: A7-04, A7-10, A7-18): for ORCH

No file outside the SEO2 paths was needed. The fix round of the checker's gaps (P1-G1 to P1-G4) closed what this list held before: the group logos of the trivia pages, /trivia, /groups, the embed player and the legacy cards (`GroupLogo` draws the initials only), the logo of the Verse share card (`/api/og/verse/{slug}`, `og-logo-fit.test.ts` changed under rulebook 6.6), and the Verse sentence (the Verse member pages are admins only while VERSE_PUBLIC is off, not "signed-in visitors"). Still open, seen in passing, nothing changed for them:

1. `GENERAL_KPOP_FALLBACK_COVER` (`lib/ux-v1/a0/general-kpop-cover.ts`, owner choice 2026-11-04) is a creator's upload of another quiz shown on every General K-pop card without a cover; its licence is not recorded (written for the owner in docs/seo/OWNER-SEO-2.md). It no longer reaches a share image.
2. Database rows that still name files of public/idols (rosters, four seeded quizzes, quiz covers, `idols.photo_url`, and possibly Kpopdle copies in `entity_images` with licence "other"): read-only queries in `docs/o1/reports/SEO2/unverified-photos.md` section 3. The public sinks are guarded in code; the Verse member pages (admins only while hidden) and the Kpopdle copies are not. `create_quiz_bypass` (migration 048) still copies a first question picture into a new quiz's cover in the database; the app reads such a cover as none.
3. The H6 share-card customizer (`components/share/share-card-modal.tsx`, legacy create funnel and legacy player, not mounted under NEXT_PUBLIC_UX_V1) no longer changes the kpop card: `/api/og/{slug}` reads no query parameter and no `share_card`.
4. bunnyverse.org (BOG lanes): the hub home "Hot right now" shows the kpop group photo of a quiz with no cover (`lib/site/hub/home-photo.ts`, the credited Commons files), but the hub's /credits (`app/sites/[site]/credits`) lists stored rows only, so those photos have no credit on bunnyverse.org. kpopquiz.org's /credits now lists them (`lib/credits/group-photo-pictures.ts`); the hub page could take the same list.
5. OtakuQuiz (BOG lanes): the series trivia page (GroupTriviaPage with a variant) still prints `groups.quiz_count` in its stats row while its share card prints the series hub's published count; kpopquiz.org's page now reads the hub's count.
6. COMMUNITY lot: the share sheet of a community post draws its story image from the blog cover (`components/community/ux-v1/actions.tsx`, `blogCover` of `lib/ux-v1/p8/feed.ts`: a Verse space asset, a Cover Art Archive album cover or the group photo). Not a quiz share image (A7-10), so left; a story PNG with an album cover is a third-party picture leaving the site.
7. Dead CSS after P1-G3 and P1-G4 (harmless): `.nw-img`, `.nw-img-branded-logo` (styles/globals.css) and `.today-hot-logo` (today-strip.tsx) have no element any more.
