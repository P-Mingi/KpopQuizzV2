# Requests of SEO2

The ORCH-owned requests of agents 2 and 3 (T-04 part 2, A3-09, A3-03 CI part) were done by agent 1 on behalf of ORCH: .github/workflows/indexnow.yml (jobs warm-cache and link-check-hub, scripts/o1/site-probe.mjs), apps/quiz/next.config.ts (T-10 hygiene headers, A3-09 Content-Language fr on the hub build).

## S5 follow-up for SEO-2B (heads are frozen until 3 Dec)

SEO-2A S5 moved the body of every kpopquiz.org group hub (answer lead, FAQ, FAQPage, numberOfItems) to the published count (the length of `getHubQuizzes`). Fix round R1-G3: the head of every hub that is not frozen (title, meta description, og:description, robots of an empty hub) and the default intro now read the same count through one shared helper, `hubPublishedCount` (`lib/seo/hub-count.ts`), which the fan facts trivia page and the share card `/api/og/group/{slug}` read too. A failed read keeps the counter in the head (never a noindex on a database blip).
The 12 frozen hubs (`top-clicks-freeze.ts`: illit, cortis, seventeen, stray-kids, bts, babymonster, aespa, newjeans, ateez, twice, ive, enhypen) still say `groups.quiz_count` in their head (`legacyGroupHubMeta` in `lib/seo/frozen-heads.ts`). When the counter and the list differ, their head and body say two numbers (rule 4.2) until SEO-2B.
SEO-2B, from 3 Dec: `legacyGroupHubMeta` reads `hubPublishedCount` too (pass `published` to it from `generateGroupQuizMetadata`), and `frozen-heads.ts` and its tests are updated in the same commit.
Done in SEO-2B part 1 (8343696): `generateGroupQuizMetadata` passes the published count to every hub head, frozen or not, and `frozen-heads.ts` prints it through atLeast; `top-clicks-freeze.test.ts` and `hub-head-count.test.ts` changed in the same commit.

PR body line (R1-G3): "The 12 frozen hubs keep main's head, so where groups.quiz_count and the published list differ they show two numbers (head and body) until SEO-2B."
PR body line for SEO-2B: "Every group hub head, frozen or not, now says the published count its body says (S5 follow-up)."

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

   Owner answer of 2026-12-07: "N = 0 au 7 decembre 2026" (298 published OtakuQuiz quizzes, all between 8 and 10 questions). Reason (c) keeps the rule as a guard for quizzes to come; no slug for IndexNow (the query returns none).

4. Gate note: `check-network-links` also needs the allowlist row of item 1 of the section above ("From agent 4") in both `link-allowlist.md` and `.json`, in the same order, before the SEO-2A gates run; without it the built article `/articles/guess-the-kpop-idol-guide` fails the check.

5. Baselines rewritten in the fix round, each checked against the committed one: `__o1_kpop_tree__/hub-v11.json`, `hub-v11-bare.json`, `hub-v11-category.json`, `hub-v12.json` (the hub quiz list gets two props, groupSlug and fandomName, so a title that is only the fandom name plus a quiz word gets the qualified anchor, A7-02), and `hub-v11-empty.json`, `hub-v12-empty.json` (the 'Fans also play' top quiz link of SEVENTEEN reads 'SEVENTEEN fan trivia quiz' instead of the creator title 'SEVENTEEN trivia', A7-01 and A7-02).

## From agent 1 (SEO-2A point 1: A7-04, A7-10, A7-18): for ORCH

No file outside the SEO2 paths was needed. The fix round of the checker's gaps (P1-G1 to P1-G4) closed what this list held before: the group logos of the trivia pages, /trivia, /groups, the embed player and the legacy cards (`GroupLogo` draws the initials only), the logo of the Verse share card (`/api/og/verse/{slug}`, `og-logo-fit.test.ts` changed under rulebook 6.6), and the Verse sentence (the Verse member pages are admins only while VERSE_PUBLIC is off, not "signed-in visitors"). Still open, seen in passing, nothing changed for them:

1. Closed (owner, 2026-12-07, "Retire"; commit 04704ad): `generalKpopFallbackCover` returns null for every group, the constant is gone, and `unverified-images.test.ts` asserts no General K-pop fallback cover anywhere. Was: `GENERAL_KPOP_FALLBACK_COVER` (`lib/ux-v1/a0/general-kpop-cover.ts`, owner choice 2026-11-04) is a creator's upload of another quiz shown on every General K-pop card without a cover; its licence is not recorded (written for the owner in docs/seo/OWNER-SEO-2.md). It no longer reaches a share image.
2. Owner answer of 2026-12-07 (A7-04 option A): the folder is deleted (commit ba0fe94) and `idols.photo_url` is cleared after the merge by `docs/pending-migrations/multisite/launch/L43-seo2-idols-photo-url-clear.sql` (commit 5022740); the 24 rosters and 5 quizzes stay as they are (the site draws a monogram or the text), listed in docs/seo/OWNER-SEO-2.md. Was: Database rows that still name files of public/idols (rosters, four seeded quizzes, quiz covers, `idols.photo_url`, and possibly Kpopdle copies in `entity_images` with licence "other"): read-only queries in `docs/o1/reports/SEO2/unverified-photos.md` section 3. The public sinks are guarded in code; the Verse member pages (admins only while hidden) and the Kpopdle copies are not. `create_quiz_bypass` (migration 048) still copies a first question picture into a new quiz's cover in the database; the app reads such a cover as none.
3. The H6 share-card customizer (`components/share/share-card-modal.tsx`, legacy create funnel and legacy player, not mounted under NEXT_PUBLIC_UX_V1) no longer changes the kpop card: `/api/og/{slug}` reads no query parameter and no `share_card`.
4. Done (owner, 2026-12-07, SEO-2A answers point 5; R2-08 below). Was: bunnyverse.org (BOG lanes): the hub home "Hot right now" shows the kpop group photo of a quiz with no cover (`lib/site/hub/home-photo.ts`, the credited Commons files), but the hub's /credits (`app/sites/[site]/credits`) lists stored rows only, so those photos have no credit on bunnyverse.org. kpopquiz.org's /credits now lists them (`lib/credits/group-photo-pictures.ts`); the hub page could take the same list.
5. OtakuQuiz (BOG lanes): the series trivia page (GroupTriviaPage with a variant) still prints `groups.quiz_count` in its stats row while its share card prints the series hub's published count; kpopquiz.org's page now reads the hub's count.
6. COMMUNITY lot: the share sheet of a community post draws its story image from the blog cover (`components/community/ux-v1/actions.tsx`, `blogCover` of `lib/ux-v1/p8/feed.ts`: a Verse space asset, a Cover Art Archive album cover or the group photo). Not a quiz share image (A7-10), so left; a story PNG with an album cover is a third-party picture leaving the site.
7. Dead CSS after P1-G3 and P1-G4 (harmless): `.nw-img`, `.nw-img-branded-logo` (styles/globals.css) and `.today-hot-logo` (today-strip.tsx) have no element any more.

## Fix round of the SEO-2A reviews (SEO2, 2026-11-28): asks for ORCH and lines for the PR body

### R1-G8: the retitled /q/ pages (IndexNow, rule 11.2)

PR body line: "IndexNow: the /q/ pages whose title, H1 and meta description change through A7-01 keep their lastmod, so the post-deploy diff does not submit them. They are listed for one manual IndexNow submission after the deploy: run the read-only query below, then `npx tsx src/lib/seo/retitled-list.cli.ts --quizzes retitle-quizzes.csv > retitled-urls.txt` from `apps/quiz` (lib/seo/retitled-list.ts: widened generic test yes, main's narrow test no, head not frozen), and submit the file once."

The read-only query (Supabase SQL Editor, export the result as `retitle-quizzes.csv`):

```sql
select q.slug, q.title, g.name as group_name, g.slug as group_slug, g.fandom_name
from public.quizzes q
join public.groups g on g.id = q.group_id
where q.status = 'published' and q.site_id = 'kpop'
order by q.slug;
```

Ask for ORCH (`.github/workflows/indexnow.yml` is not in the SEO2 paths): the kpop job has no manual URL mode. Add a `workflow_dispatch` input `kpop_urls`, the mirror of `hub_urls`: when given, only one step runs, `printf '%s\n' "$KPOP_URLS" | curl -fsS -X POST -H 'content-type: text/plain' --data-binary @- "https://kpopquiz.org/api/indexnow?token=${INDEXNOW_TOKEN}&mode=urls"` (the route already takes `mode=urls` on the kpop build, at most 100 URLs a call, and keeps only kpopquiz.org URLs), and the kpop diff job, warm-cache and link-check-hub skip that run (`if: github.event.inputs.kpop_urls == ''`, and `--event push` already keeps manual runs out of the kpop snapshot). `ci-workflows-gh.test.ts` pins parts of this file: run it after the edit. Without that input, the owner submits the file by hand in Bing Webmaster Tools (URL Submission), which accepts a pasted list.

### R1-G0: the live-data gates (ORCH runs them before the push)

Not run by this lane: they need a build against production data (lane rules). Before the push, with `NET_INDEXING=1 NET_CARDS=1 NET_CARDS_BRIDGES=1 NET_KPOPDLE_HOME=1 NET_KPOPDLE_QUIZEND=1 NET_KPOPDLE_GROUP=1 NEXT_PUBLIC_UX_V1=1 NEXT_PUBLIC_UX_V12=1` (and `NET_LAUNCH_DATE=2026-11-23` on hub and anime): `next build` for kpop, anime and hub; on the kpop server (:3021, as seo-gates.yml): `check:indexability`, `check:metadata-dupes`, `check:orphans`, `check:sitemap-hygiene`, `check:routes`, `check:docs-secrets`; `apps/quiz/scripts/o1/check-network-links.mts` on the built pages (the allowlist row `guess-idol-guide-kpopdle` is present since 73e0531); the rest of the nightly `seo-gates.yml` set. Paste each result in the PR body. Two findings of this round wait on them: R1-G5 (metadata-dupes on the real titles, after the sitemap fix of 0e982f7) and the count of noindex reason (c).

### R1-G6: the General K-pop fallback cover (closed: owner, 2026-12-07, "Retire", commit 04704ad)

The owner said "Retire": `generalKpopFallbackCover` returns null, and the five test files below changed under his request in the same commit. The PR body line below is not used. The text that follows is the record of the question.

Left in code: it is the owner's choice of 2026-11-04 and five test files pin it (`quiz-card.general-kpop.test.ts`, `quiz-picture.test.ts`, `home-surprise.photo.test.ts`, `kpop-home-surprise.site.test.ts`, `unverified-images.test.ts`). The owner answers in writing before the merge (OWNER-SEO-2.md, R1-G6): either he records the licence of that upload (who sent it, with what rights; no label logo on it), and the PR body names it as the one known exception; or he says "retire", and the change is one line, `generalKpopFallbackCover` returns null (the typographic cover), with those five tests changed under his request in the same commit.

PR body line, when the owner confirms: "One known image exception: the General K-pop fallback cover (lib/ux-v1/a0/general-kpop-cover.ts), a creator's upload the owner chose on 2026-11-04 and confirmed on {date} ({licence})."

## R2-08 (second reviewer, minor): the hub's /credits and the kpop Commons group photos (done: owner, 2026-12-07)

Owner answer (SEO-2A answers point 5): /credits stays, noindex, on kpopquiz.org and on the hub. Done: the hub's /credits and /fr/credits list the served Commons group photos (`groupPhotoCreditPicturesBeside`, names read by `lib/credits/kpop-group-names.ts` through `forSite(..., 'kpop')`), one line per Commons file (a stored group row is keyed by the group id, migration 022, so the match is by file, on both sites); both pages answer `robotsFor(false)`; `siteHasCredits('hub')` says yes while a Commons group photo is served; the hub home footer links /credits under the same answer. Commit 3a35574. Tests: `credits.site.test.ts`, `kpop-group-names.test.ts`, `site-credits.test.ts`, `home-hub.test.ts`; `hub-credits.test.ts` and `series-images.test.ts` pinned index on the hub page and changed under the owner's request. The text that follows is the record of the question.

The hub home "Hot right now" shows a kpop quiz's group photo when the quiz has no cover: the credited Commons file of `groupPhotoUrl` (CC BY or CC BY-SA). That was already so before SEO-2A for the 59 credited groups (A7-04 only removed the uncredited files of public/idols). kpopquiz.org's /credits lists those photos since SEO-2A (P1-SMALL item 5, `lib/credits/group-photo-pictures.ts`); the hub's /credits (`app/sites/[site]/credits/page.tsx`, `hubSections`) does not. The fix is the same list on the hub page: `groupPhotoCreditPictures` with the kpop group names read through `forSite(..., 'kpop')`, deduplicated against the stored group rows, plus a test in `credits.site.test.ts`. It waits for the owner's answer on the kpop /credits listing (his note of 2026-10-06 said he handles the attribution himself), so both sites follow the same decision.

## SEO-2B part 1, the frozen heads (SEO2, 2026-11-28): asks for ORCH and lines for the PR body

Commits on o1/s2b: 8343696 (the hub heads, the S5 follow-up), 6ee1849 (/quizzes, A4-11), c7280e5 (the home description, A4-13), 5e0ac1f (B4-02), 05e14cf (B4-03), fa54d48 (CORTIS on the share card). Held back on the owner's decision of 2026-12-08 ("Retenir" /quizzes and the home description): ORCH undid the home part of 2a08465 (ab761f7), then reverted c7280e5 (1a0818b), then 6ee1849 (21b0eed), in the order of docs/seo/OWNER-SEO-2.md section 5 point 2, and removed the A4-11 sentence of the TARGETS row "browse kpop quizzes". / and /quizzes keep the head they have on main and stay in top-clicks-freeze.ts.
Rendered heads before and after, from local servers on in-memory test rows (no database read): `docs/o1/reports/SEO2/seo2b-heads/` (the harness: `apps/quiz/e2e/o1/SEO2/`).

1. IndexNow, kpopquiz.org (rule 11.2). The lifted pages keep their lastmod, so the post-deploy diff does not submit them. After the deploy, one run of indexnow.yml with the `kpop_urls` input (`LIFTED_2026_11_27` of `lib/seo/top-clicks-freeze.ts`; / and /quizzes are not in it: held back on the owner's decision of 2026-12-08, see above):

   ```
   https://kpopquiz.org/illit-quiz
   https://kpopquiz.org/cortis-quiz
   https://kpopquiz.org/seventeen-quiz
   https://kpopquiz.org/stray-kids-quiz
   https://kpopquiz.org/bts-quiz
   https://kpopquiz.org/aespa-quiz
   https://kpopquiz.org/twice-quiz
   https://kpopquiz.org/enhypen-quiz
   ```

   Every other hub that is not frozen changes its meta description through A4-14 (the albums wording of `groupHubDescription`); its title does not change. Submit them only if ORCH wants the descriptions picked up sooner (rule 11.2 allows it: the head changed).

2. IndexNow, bunnyverse.org (`hub_urls`). B4-02 changes the H1 of four pages and the outline of every game page (the closed dialogs no longer put three h2 before the H1, `dle-tools.tsx`: the four brand pages and the four One Piece and Dragon Ball pages, check S2B-R1-06; a /fr page that is noindex while French is not reviewed takes the submission harmlessly); B4-03 changes the title of the series hubs below (computed from the titles and aliases of L04-K1-series.sql at 3 to 99 quizzes: `docs/o1/reports/SEO2/seo2b-heads/anime-series-title-changes.tsv`; dandadan, haikyu and inuyasha change only from 10 quizzes, violet-evergarden only under 10):

   ```
   https://bunnyverse.org/kpopdle
   https://bunnyverse.org/fr/kpopdle
   https://bunnyverse.org/otakudle
   https://bunnyverse.org/fr/otakudle
   https://bunnyverse.org/otakudle/one-piece
   https://bunnyverse.org/otakudle/dragon-ball
   https://bunnyverse.org/fr/otakudle/one-piece
   https://bunnyverse.org/fr/otakudle/dragon-ball
   https://bunnyverse.org/anime/attack-on-titan-quiz
   https://bunnyverse.org/anime/black-clover-quiz
   https://bunnyverse.org/anime/blue-lock-quiz
   https://bunnyverse.org/anime/bocchi-the-rock-quiz
   https://bunnyverse.org/anime/chainsaw-man-quiz
   https://bunnyverse.org/anime/code-geass-quiz
   https://bunnyverse.org/anime/cowboy-bebop-quiz
   https://bunnyverse.org/anime/dandadan-quiz
   https://bunnyverse.org/anime/death-note-quiz
   https://bunnyverse.org/anime/demon-slayer-quiz
   https://bunnyverse.org/anime/detective-conan-quiz
   https://bunnyverse.org/anime/dr-stone-quiz
   https://bunnyverse.org/anime/fairy-tail-quiz
   https://bunnyverse.org/anime/fruits-basket-quiz
   https://bunnyverse.org/anime/haikyu-quiz
   https://bunnyverse.org/anime/hunter-x-hunter-quiz
   https://bunnyverse.org/anime/inuyasha-quiz
   https://bunnyverse.org/anime/jujutsu-kaisen-quiz
   https://bunnyverse.org/anime/kagurabachi-quiz
   https://bunnyverse.org/anime/kaguya-sama-love-is-war-quiz
   https://bunnyverse.org/anime/kaiju-no-8-quiz
   https://bunnyverse.org/anime/mob-psycho-100-quiz
   https://bunnyverse.org/anime/my-hero-academia-quiz
   https://bunnyverse.org/anime/one-piece-quiz
   https://bunnyverse.org/anime/one-punch-man-quiz
   https://bunnyverse.org/anime/oshi-no-ko-quiz
   https://bunnyverse.org/anime/sailor-moon-quiz
   https://bunnyverse.org/anime/sakamoto-days-quiz
   https://bunnyverse.org/anime/slam-dunk-quiz
   https://bunnyverse.org/anime/solo-leveling-quiz
   https://bunnyverse.org/anime/spy-x-family-quiz
   https://bunnyverse.org/anime/steins-gate-quiz
   https://bunnyverse.org/anime/sword-art-online-quiz
   https://bunnyverse.org/anime/tokyo-ghoul-quiz
   https://bunnyverse.org/anime/tokyo-revengers-quiz
   https://bunnyverse.org/anime/tower-of-god-quiz
   https://bunnyverse.org/anime/vinland-saga-quiz
   https://bunnyverse.org/anime/violet-evergarden-quiz
   ```

3. Decision for ORCH (B4-03 scope). The audit's example title ("Demon Slayer Quiz: 6 Spoiler-Free Fan Tests") needs a new wording in `seriesHubMetadata`, "{Series} Quiz: {n} Spoiler-Free Fan Tests", tried after the long "Without Spoilers" one. It reaches 38 series hubs, not only the ones with a long title: "Attack on Titan Quiz: 7 Fan-Made Tests" becomes "Attack on Titan Quiz: 7 Spoiler-Free Fan Tests" (the spoiler shield is the series hub's own asset, the audit's reason). The same commit fixes a length bug: the series title used the kpop limit of 49 characters, so "Blue Lock Quiz: 3 Fan-Made Tests Without Spoilers | OtakuQuiz" was 61; the limit is now 60 minus the site's own suffix. If ORCH wants the narrow change only, the new wording can be kept for a series with a short title (one condition in `seriesHubMetadata`).

4. Data ask for the K1 owner of `docs/anime/data/` (not an SEO2 path). Frieren keeps its long title on its hub ("Frieren: Beyond Journey's End Quiz") because its series row stores no alias. Wikidata Q98642652 has the English label "Frieren" (read 2026-11-28). The change: `"aliases": ["Frieren"]` in `docs/anime/data/series/frieren.json` and `array['Frieren']::text[]` in place of `'{}'::text[]` in the frieren row of `docs/pending-migrations/multisite/launch/L04-K1-series.sql`, then the owner applies it. The hub then reads "Frieren Quiz: {n} Spoiler-Free Fan Tests" with no code change.

5. Left by part 1, for part 2 or the owner:
   - A4-05: the H2 section "ILLIT songs and albums quizzes" on the hub is body content.
   - A4-06: the Stray Kids facts strip prints "Debut 2017" from `groups.inception_date` (the 2017 formation; Wikipedia: formed in 2017; `lib/generations/group-generations.json`: debutYear 2018, debutNote "formed in 2017"). Either the owner corrects the row, or the hub reads the sourced debut year of the generations file (`hub.tsx`, `hubFacts`), a body change.
     Done in the review fix round (S2B-ADV-01): the hub (facts strip, About answer, FAQ and FAQPage, and the fan facts /{group}-trivia page, which reads the same builders) states a debut year only when `groups.inception_date` and the generations file give the same year (`sourcedDebutYear`, lib/seo/answer-first.ts); Stray Kids, ARTMS, Dreamcatcher and PURPLE KISS state none. No owner edit of the row: the weekly refresh (lib/verse/refresh.ts) would write P571 back.
   - A1-05, A4-08 (BABYMONSTER): the owner's export E5 is not in the repo, so /babymonster-quiz and /q/babymonster-quiz stay frozen and unchanged.
   - /cortis-trivia stays frozen; its title follows the groups row, so the owner's rename to CORTIS changes it on the merge day (expected, docs/seo/OWNER-SEO-2.md section 5).
   - The CORTIS fandom word: the groups row has a placeholder fandom (the title then reads "CORTIS Quiz: {n} Free K-pop Tests, Easy to Hard"); A4-03's "for COER" appears once the owner stores a verified fandom name.

6. PR body lines (SEO-2B, part 1):
   - "Frozen heads lifted on the owner's decision of 2026-11-27 (top-clicks-freeze.ts, LIFTED_2026_11_27): /illit-quiz, /cortis-quiz, /seventeen-quiz, /stray-kids-quiz, /bts-quiz, /aespa-quiz, /twice-quiz, /enhypen-quiz. Still frozen: /, /quizzes (held back on the owner's decision of 2026-12-08), /blindtest, /babymonster-quiz, /q/babymonster-quiz, /newjeans-quiz, /ateez-quiz, /ive-quiz, /q/illit-quiz, /q/cortis-quiz, /cortis-trivia, /articles/guess-the-kpop-idol-guide."
   - "No year and no typed number in any hub head: each count is the published count through atLeast; member counts are gone."
   - "CORTIS: the hub writes the official stylization before and after the owner renames the groups row on the merge day (lib/seo/official-name.ts, two sources)."
   - "Tests changed under the owner's SEO-2B request: top-clicks-freeze.test.ts, hub-head-count.test.ts, titles.test.ts (named in each commit)."

## SEO-2B part 2, the content (SEO2, 2026-11-28): asks for ORCH and lines for the PR body

Commits on o1/s2b: 8211704 (A4-04, A6-06), 561d5ac (A4-15, A6-07, B4-04), d23e2a8 (A1-03, A4-10, A1-09), b3fe4e4 and 84d7514 (A6-16, A7-09), e617fce (A6-05), 4175238 and c336a13 (A1-08, A4-05, A6-15, A6-09).
Served-page checks (local production builds of kpop and anime on the in-memory fixture rows, no database read): `docs/o1/reports/SEO2/seo2b-content/served-kpop.json`, `served-anime.json` (harness `apps/quiz/e2e/o1/SEO2/check-served.mjs`); the public sources read for the facts: `docs/o1/reports/SEO2/seo2b-content/fetch-log.txt`.

1. IndexNow, kpopquiz.org (rule 11.2). These pages change their body or head and keep their lastmod, so the post-deploy diff does not submit them. After the deploy, runs with `kpop_urls`, in calls of 100 URLs at most (the route takes 100 a call; the hub list alone may pass 100, so split it):
   - every group hub `/{group}-quiz` of `/sitemaps/hubs.xml` (A4-04: the opening paragraph of every hub without a curated seo_intro; A1-08 and A4-05: the songs and albums section where a hub has two song or album quizzes);
   - `https://kpopquiz.org/articles` (the index lists the two retitled articles, A1-03 and A1-09) and `https://kpopquiz.org/articles/rookie-kpop-groups-2026` (its related link now reads "Who is CORTIS?", check S2B-R1-06);
   - `https://kpopquiz.org/` (A4-15 answer block), `https://kpopquiz.org/trivia` (A6-16 head), `https://kpopquiz.org/kpop-awards-quiz` (A6-05 head and calendar), `https://kpopquiz.org/articles/kpop-generations-explained` (A1-03, A4-10 head), `https://kpopquiz.org/articles/who-is-cortis` (A1-09), `https://kpopquiz.org/articles/kpop-blind-test-2026` (CORTIS spelling), `https://kpopquiz.org/editorial-policy` (correction logged);
   - the six sourced trivia pages (A7-09): `/aespa-trivia`, `/babymonster-trivia`, `/bts-trivia`, `/cortis-trivia`, `/illit-trivia`, `/ive-trivia`.
   The / and hub URLs are already in the part 1 list; one run can carry both.
2. IndexNow, bunnyverse.org (`hub_urls`): `https://bunnyverse.org/anime` (B4-04 answer block).
3. A6-04 is partial and needs a lane with a read-only database read: a KATSEYE (and Stray Kids) sourced trivia file needs the `groupsData` snapshot of `apps/quiz/scripts/sourced-trivia-refs.mts --write` (groups.name, groups.generation, the member count of the Name them all game, read from the database) before the fact lint can pass, plus 12 or more facts checked in two sources. This lane has no database read (lane rules). Until then /katseye-trivia stays the fan-fact page and the /q/ KATSEYE pages keep their "Learn before you play: KATSEYE trivia" link (it exists, in the "Did you know" box, not next to the intro: moving it changes the quiz page tree baseline, left as is).
4. A6-15 is the owner's choice between option A and option B (docs/seo/OWNER-SEO-2.md section 6, point 4). Option A, the audit's default, is built so the merge does not wait: the section moves first on ILLIT and CORTIS only (`GAMES_FIRST`, lib/seo/games-lead.ts); Stray Kids (A6-09) keeps its section in place and only opens it with the formats (check S2B-G7). The in-place playable blind test of option A is not built (it mounts the blind test game client on the hub: a product and speed decision).
5. Event lines (A6-06) and the awards calendar (A6-05) need no removal: each hub line hides itself after its show day (UTC); the calendar is dated "winter 2026 to 2027" and wants a new season's rows before the next year-end (a content task, January 2027 at the earliest).
6. PR body lines (SEO-2B, part 2):
   - "Hub openings (A4-04): every group hub without a curated seo_intro opens with its own paragraph: what the act is, in facts its Wikipedia article and its Wikidata item agree on (both linked), what its quizzes cover (from their titles), where to start. ILLIT, CORTIS, Stray Kids, BABYMONSTER and SEVENTEEN follow the five drafts of audit A4 in all three sentences, in their own words, so no two share a sentence (SEVENTEEN ends on its Which member page while that page is served); where Wikipedia and Wikidata disagree on a debut (Stray Kids, BABYMONSTER) the sentence states none. A lead with a sourced act sentence under 40 words adds the published count with its month, through atLeast. No superlative, no play count, no typed member count."
   - "Answer blocks (rule 3.1): the kpopquiz.org home (A4-15, A6-07) and the OtakuQuiz home (B4-04) end with a 40 to 60 word block under 'What is {site}?', at the foot so the owner-locked hero does not move; /trivia and /kpop-awards-quiz open with one."
   - "Heads changed in part 2 (none frozen): /articles/kpop-generations-explained 'K-pop Generations Timeline: When Each Gen Started'; /articles/who-is-cortis 'Who Is CORTIS? Members, Debut and Name Meaning' (its description opens with "Who is CORTIS?"; A1-09's 'and Fandom Name' is not used: the page cannot state the fandom name, S2B-ADV-05); /trivia 'K-pop Trivia: Questions and Answers by Group'; /kpop-awards-quiz 'K-pop Awards Quiz and Year-End Shows Calendar'."
   - "Every fact added in part 2 links its source next to it; load-bearing facts rest on two agreeing sources, one Wikidata or official; the CORTIS fandom name rests on Wikipedia alone (Wikidata has no fandom claim, the Weverse notice and the official sites could not confirm it), so the article states it nowhere and says only that the group announced a fandom name on Weverse (S2B-ADV-05). Leads (Soompi, allkpop, TopStarNews) are not sources."
   - "No new URL. TARGETS.md: rows kpop generations, who is cortis (new), kpop trivia, kpop awards quiz, {group} games, {group} discography quiz (new, a hub section)."
   - "Games sections (A6-09, A6-15): ILLIT and CORTIS show their games section first, A6-15's option A, the audit's default, while the owner chooses between A and B; Stray Kids keeps its section in place and opens it with name all, the blind test and which member (A6-09)."

## The SEO-2B PR body, final (SEO2, 2026-12-07)

This replaces the draft of the S2B-G3 fix round. ORCH pastes everything between the two rules below as the body of the PR `seo-2b` (base `seo-2a`). The gates ran on the code of 89d75b9; the commits after it change docs only (OWNER-SEO-2.md, this file, the served-page reports).

---

A fusionner a partir du jeudi 3 decembre, avant le dimanche 20 decembre

SEO-2B, the second train of lot SEO-2 (kpopquiz.org and bunnyverse.org after the November 2026 Google core update), based on `seo-2a`. Part 1 lifts the frozen heads on the owner's decision of 2026-11-27 (`LIFTED_2026_11_27` of `lib/seo/top-clicks-freeze.ts`); part 2 adds the content of audits A1, A4, A6 and A7. No new URL, no redirect, no canonical or robots change, no sitemap entry added or removed. Not merged: the owner merges from Thursday 3 December, and before Sunday 20 December so the "(2026)" titles of ILLIT, aespa and TWICE are gone before the year turns.

### What changes for search, page by page

kpopquiz.org heads, before (o1/s2a, `docs/o1/reports/SEO2/seo2b-heads/before-kpop.jsonl`) and after (the tip, a local production build on the in-memory fixture rows of `apps/quiz/e2e/o1/SEO2/head-fixture.mjs`, no database read; the counts are fixture values: `after-kpop-prod.jsonl`, 2026-12-07). Robots: no meta robots before or after on every row (index, follow by default); canonical unchanged; sitemap: no entry added or removed.

| Page | Title before | Title after | Description | H1 | Robots, canonical |
|---|---|---|---|---|---|
| /illit-quiz | ILLIT Quiz: Free Fan-Made Tests for GLLIT (2026) \| KpopQuiz | ILLIT Quiz: 21 Free Tests for GLLIT, Easy to Hard \| KpopQuiz | changed (153 to 154 characters) | same | same |
| /cortis-quiz | Cortis Quiz: Test How Well You Know the Rookies \| KpopQuiz | CORTIS Quiz: 15 Free K-pop Tests, Easy to Hard \| KpopQuiz | changed (128 to 131 characters) | Cortis Quiz - Test How Well You Know Cortis -> CORTIS Quiz - Test How Well You Know CORTIS | same |
| /seventeen-quiz | SEVENTEEN Quiz: Can You Name All 13 Members? \| KpopQuiz | SEVENTEEN Quiz: 14 Free Tests for CARAT \| KpopQuiz | changed (135 to 144 characters) | same | same |
| /stray-kids-quiz | Stray Kids Quiz: Name All 8 Members and More \| KpopQuiz | Stray Kids Quiz: 42 Free SKZ Tests for STAY \| KpopQuiz | changed (135 to 141 characters) | same | same |
| /bts-quiz | BTS Quiz: How Well Do You Know BTS? Easy to Hard \| KpopQuiz | BTS Quiz for ARMY: Free Tests, Easy to Hard \| KpopQuiz | changed (159 to 145 characters) | same | same |
| /babymonster-quiz | BABYMONSTER Quiz: Free Tests for the YG Rookies \| KpopQuiz | same | same | same | same |
| /aespa-quiz | aespa Quiz: Name All 4 Members and More (2026) \| KpopQuiz | aespa Quiz: 20 Free Tests for MY, Easy to Hard \| KpopQuiz | changed (127 to 151 characters) | same | same |
| /twice-quiz | TWICE Quiz: Can You Name All 9 Members? (2026) \| KpopQuiz | TWICE Quiz: 20 Free Tests for ONCE, Easy to Hard \| KpopQuiz | changed (129 to 153 characters) | same | same |
| /newjeans-quiz | NewJeans Quiz: 14 Free Fan-Made Tests \| KpopQuiz | same | same | same | same |
| /ateez-quiz | ATEEZ Quiz: 18 Free Fan-Made Tests \| KpopQuiz | same | same | same | same |
| /ive-quiz | IVE Quiz: 11 Free Fan-Made Tests \| KpopQuiz | same | same | same | same |
| /enhypen-quiz | ENHYPEN Quiz: 16 Free Fan-Made Tests \| KpopQuiz | ENHYPEN Quiz: 16 Free Tests, Easy to Hard \| KpopQuiz | changed (144 to 155 characters) | same | same |
| /blackpink-quiz | BLACKPINK Quiz: 20 Free Tests, Easy to Hard \| KpopQuiz | same | changed (154 to 143 characters) | same | same |
| /le-sserafim-quiz | LE SSERAFIM Quiz: 12 Free Tests, Easy to Hard \| KpopQuiz | same | changed (154 to 147 characters) | same | same |
| /katseye-quiz | KATSEYE Quiz: 9 Free Tests, Easy to Hard \| KpopQuiz | same | changed (151 to 154 characters) | same | same |
| /quizzes | K-pop Quizzes: 310+ Free Fan-Made Tests \| KpopQuiz | same (held back, owner 2026-12-08) | same | same | same |
| / | K-pop Quiz - 310+ Free Fan-Made Quizzes for Every Group | same | same (held back, owner 2026-12-08) | same | same |
| /cortis-trivia | Cortis Trivia: 19 Questions and Answers \| KpopQuiz | same | same | same | same |

Pages whose head the table does not hold:

| Page | Before | After | Body and JSON-LD |
|---|---|---|---|
| /trivia (A6-16) | "K-pop Trivia and Fun Facts", H1 "K-pop trivia and fun facts" | "K-pop Trivia: Questions and Answers by Group", H1 "K-pop trivia questions and answers", new description (157 characters) | a 40 to 60 word answer block with the list's two counts and their month; CollectionPage name and description equal the H1 and the block |
| /kpop-awards-quiz (A6-05) | "K-pop Awards Quiz: Records, Charts and Wins" | "K-pop Awards Quiz and Year-End Shows Calendar", new description (156) | intro (= CollectionPage description) names the calendar from its first to its last show (S2B-ADV-09); a question H2 answered first, an HTML table of 6 shows with a source per row; dateModified and "Updated" 2026-11-28; robots unchanged: index from 5 listed quizzes (THEME_MIN_LISTED; the plan file counted 9 on 2026-10-27), so the fixture capture, which lists none, shows noindex, follow |
| /articles/kpop-generations-explained (A1-03, A4-10) | "K-pop Generations Explained: 1st-5th Gen Timeline" | "K-pop Generations Timeline: When Each Gen Started", description opens with "K-pop generations timeline" | body and dateModified unchanged (rule 3.5) |
| /articles/who-is-cortis (A1-09) | "Who Is Cortis? Members, Debut and Fandom Name" | "Who Is CORTIS? Members, Debut and Name Meaning", description opens with "Who is CORTIS?" | CORTIS everywhere, a source next to each fact, the fandom name stated nowhere (S2B-ADV-05); FAQPage follows the visible FAQ; dateModified 2026-11-28; correction logged on /editorial-policy |
| /articles, /articles/kpop-blind-test-2026, /articles/rookie-kpop-groups-2026, /editorial-policy | | | the new article titles, "CORTIS" in a FAQ answer and a related link, the corrections entry |
| six sourced trivia pages (/aespa-, /babymonster-, /bts-, /cortis-, /illit-, /ive-trivia; A7-09) | | | one line under the answer block links the hub, anchor "{Group} quiz"; the answer block stays the Quiz description |
| every group hub without a curated seo_intro (A4-04, A1-08, A4-05, A6-06, A6-09, A6-15, S2B-ADV-01) | the shared template "... from easy trivia to impossible deep cuts ... plays and counting" | its own opening (= CollectionPage description) with its Wikipedia and Wikidata links; a "{Group} songs and albums quizzes" section (#songs) on hubs with two song or album quizzes; dated event lines on ILLIT, CORTIS, Stray Kids, BABYMONSTER; the games section first on ILLIT and CORTIS; a debut year in the facts strip, the About answer, the FAQ and FAQPage only where Wikidata and the generations file agree (Stray Kids, ARTMS, Dreamcatcher, PURPLE KISS state none) | |
| kpopquiz.org home (A4-15 and A6-07 body; the A4-13 description held back, owner 2026-12-08) | | no head change | a 40 to 60 word answer block "What is KpopQuiz?" at the foot of the page |

bunnyverse.org: /kpopdle, /fr/kpopdle, /otakudle, /fr/otakudle: the brand opens the H1 (B4-02); every game page, /otakudle/one-piece and /otakudle/dragon-ball (and /fr) included, puts no h2 before its H1 (`docs/o1/reports/SEO2/seo2b-heads/after-hub.jsonl`). /anime: a 57-word answer block "What is OtakuQuiz?" at the foot (B4-04). OtakuQuiz series hubs (B4-03): the title takes the short title when the series row holds it as an alias ("Demon Slayer Quiz: 6 Spoiler-Free Fan Tests") and fits 60 characters with " | OtakuQuiz"; such a hub's H1 opens with the short title; 38 series hubs change their title (`anime-series-title-changes.tsv`); body, robots, canonical and JSON-LD unchanged.

### Every id

| Id | Outcome | Commits |
|---|---|---|
| A1-04, A4-03 (CORTIS) | done: "CORTIS Quiz: {n} Free K-pop Tests, Easy to Hard", the official stylization in the head, H1, body, share card and related-groups label before and after the owner's rename (two sources, S2B-ADV-07); "for COER" waits for a verified fandom name (owner) | 8343696, fa54d48, 65e1d0e |
| A4-02, A1-06, A6-08 | done: no "(2026)" and no typed number in any hub head; every count is the published count through atLeast; member counts gone | 8343696 |
| A4-05 (ILLIT) | done: head names songs and albums; the hub section #songs (part 2) | 8343696, 4175238, c336a13, 23b806b |
| A4-06 (Stray Kids) | done: "Stray Kids Quiz: {n} Free SKZ Tests for STAY"; no debut year where Wikidata (2017 formation) and Wikipedia (2018 debut) disagree (S2B-ADV-01) | 8343696, 303279c |
| A4-07 (BTS) | done: "BTS Quiz for ARMY: Free Tests, Easy to Hard", no count in the head (hub-plus rule) | 8343696 |
| A4-09 (SEVENTEEN) | done: "SEVENTEEN Quiz: {n} Free Tests for CARAT", no typed 13 | 8343696 |
| A4-11 (/quizzes) | held back on the owner's decision of 2026-12-08 ("Retenir"): reverted in the checked order (OWNER-SEO-2.md section 5 point 2, S2B-ADV-04) | 6ee1849, 7ed5640, 21b0eed |
| A4-13 (home description) | held back on the owner's decision of 2026-12-08: reverted in the same order | c7280e5, 2a08465, 7ed5640, ab761f7, 1a0818b |
| A4-14 | done: "albums" in every hub description; ENHYPEN lifted | 8343696 |
| S5 follow-up | done: every hub head, frozen or not, says the published count its body says | 8343696 |
| B4-02 | done: the brand opens the H1 of Kpopdle and Otakudle; no h2 before the H1 on the game pages | 5e0ac1f |
| B4-03 | done: series short titles in title, H1 and description; Frieren keeps its long title until the K1 data holds the alias (ask in part 1 point 4); the series opening paragraph is unchanged and under 40 words (S2B-R1-04, an existing exception) | 05e14cf |
| A4-04 | done: own opening on every hub without a curated seo_intro; the five A4 drafts in their own words; 60 words at most; under 40 words in three named cases (S2B-ADV-10, checklist) | 8211704, 34743af, ec1ff75, d7d3e55, 2a08465 |
| A4-15, A6-07 | done: kpopquiz.org home answer block | 561d5ac |
| B4-04 | done: OtakuQuiz home answer block | 561d5ac |
| A1-03, A4-10 | done: generations article title and description | d23e2a8 |
| A1-09 | done: Who is CORTIS?, sources next to each fact; "and Fandom Name" not used (one source only, S2B-ADV-05) | d23e2a8, a5b4e1d, 327c0b5 |
| A7-09 | done: the six sourced trivia pages link their hub from the first screen | b3fe4e4, 84d7514 |
| A6-16 | done: /trivia head, H1 and answer block; counts through atLeast (S2B-ADV-12) | b3fe4e4, 84d7514, 4c7fc77 |
| A6-05 | done: /kpop-awards-quiz head and sourced calendar; intro from the data (S2B-ADV-09), KINTEX in Ilsan (S2B-ADV-08). Left to the owner: one Team quiz per show (editorial pipeline), the MBC Gayo Daejejeon row (no allowed source gave its date), the next season | e617fce, 89d75b9, f0cf2dd |
| A6-06 | done: dated, sourced event lines on ILLIT, CORTIS, Stray Kids, BABYMONSTER, each gone the day after its show | 8211704, f0cf2dd |
| A6-09 | done: Stray Kids keeps its games section in place and opens it with name all, the blind test and which member | 4175238, 45cbdd9 |
| A6-15 | option A, the audit's default, built (ILLIT and CORTIS games first); A or B left to the owner; the playable blind test on the hub left to the owner (product decision) | 4175238, 45cbdd9 |
| A1-08 | done: the songs and albums section, owner of "{group} discography quiz" (TARGETS.md, S2B-ADV-02) | 4175238, c336a13, 23b806b |
| A6-04 | partial, left: a sourced /katseye-trivia (and /stray-kids-trivia) needs a read-only database read this lane does not have; the /q/ KATSEYE pages keep their trivia link | a9c9aa5 (doc) |
| A1-05, A4-08 (BABYMONSTER, two URLs) | left to the owner: the E5 export is not in the repo, both URLs stay frozen and unchanged | none |
| CORTIS row rename | left to the owner, on the merge day | none |
| S2B-G1 to S2B-G7 (the SEO-2B check) | done | ec1ff75, 731cb17, 1f0801b, fa40b99, a5b4e1d, 34743af, 45cbdd9, 516cc98, dc88300 |
| S2B-R1-01 | done: the opening never passes 60 words | d7d3e55 |
| S2B-R1-02 | done in part: one quiz in the singular, the dated count on a fact-less hub; what stays under 40 words is named (checklist) | d7d3e55 |
| S2B-R1-03 | done: a solo act is "a K-pop artist" in the About answer too | 29f4786 |
| S2B-R1-04 | done as the reviewer's first option: named here as an existing exception (SEO-2B changes no series hub body); lengthening it is left to the owner (OWNER-SEO-2.md section 6 point 8) | this body |
| S2B-R1-05, S2B-ADV-11 (same finding) | done: the detector regexes write escapes | eb9788d |
| S2B-R1-06 | done: the IndexNow lists hold the four Otakudle series pages, /articles and /articles/rookie-kpop-groups-2026, in calls of 100 at most | edae35a |
| S2B-R1-07 | done: the word counts below | this body |
| S2B-R1-08 | done: the fetch log shows the first reads | 6709811 |
| S2B-R1-09 | done: "Request indexing" split over two days | b00ff01 |
| S2B-ADV-01 | done: debut year only where the sources agree | 303279c |
| S2B-ADV-02 | done: one owner, the hub section #songs | 23b806b |
| S2B-ADV-03 | done: kpop games live in TARGETS.md and targets.ts | db9e5f9 |
| S2B-ADV-04 | done: the hold-back order of /quizzes and the home description, checked in a temporary index | 7ed5640 |
| S2B-ADV-05 | done: the CORTIS fandom name stated nowhere | 327c0b5 |
| S2B-ADV-06 | done: no head or opening says all counted quizzes were made by fans; official-name.test.ts follows (it had failed since 2a08465) | 2a08465, 8456673 |
| S2B-ADV-07 | done: the CORTIS Wikidata item read from the generations file, no store cited | 65e1d0e |
| S2B-ADV-08 | done: KINTEX in Ilsan, as both sources | f0cf2dd |
| S2B-ADV-09 | done: the awards intro from the calendar data | 89d75b9 |
| S2B-ADV-10 | done as the reviewer's second option: the box is not ticked and the cases are named (checklist); filling them is left to the owner (section 6 point 8) | this body |
| S2B-ADV-12 | done: atLeast on /trivia and in the songs section | 4c7fc77 |

### Word counts before and after (rule 14, the changed pages)

Measured on 2026-12-07: the served pages of the fixture build (`docs/o1/reports/SEO2/seo2b-content/served-kpop.json`, `served-anime.json`) and the builders themselves over every act of `hub-intro-facts.json` (a throwaway probe, deleted; 1 to 20 quizzes, titles naming no topic and titles naming topics, with and without blind test and sourced trivia). Before: o1/s2a.

| Page | Before | After |
|---|---|---|
| Group hub opening (every hub without a curated seo_intro, A4-04) | 30 words, the shared template ("{Group} quizzes, made by fans who actually know {Group}: play N free tests, from easy trivia to impossible deep cuts ... N plays and counting.") | 40 to 60 with a checked fact and 4 quizzes or more; 33 to 60 with 1 to 3 quizzes; 20 to 49 with no checked fact. Fixture hubs: aespa 45, BABYMONSTER 46, BTS 40, CORTIS 58, ILLIT 56, KATSEYE 42, SEVENTEEN 55, Stray Kids 53, TWICE 40 |
| Group hubs, other blocks | none | the songs and albums section (an H2, one sentence, up to 6 links) on hubs with two song or album quizzes; one or two dated event lines on ILLIT, CORTIS, Stray Kids, BABYMONSTER (until each show day) |
| kpopquiz.org home | no answer block | 59 words ("What is KpopQuiz?"; 50 when the stats cannot be read) |
| /anime (OtakuQuiz home) | no answer block | 57 words ("What is OtakuQuiz?") |
| /trivia | intro 38 words | answer block 49 words on the fixture (6 groups, all sourced), 58 with 36 groups of which 6 sourced |
| /kpop-awards-quiz | intro 52 words | intro 58 words, plus the calendar section: a question H2, a two-sentence answer, a 6-row table |
| /articles/who-is-cortis | body 475 words | body 434 words (the fandom name and the unsourced lines gone, a source next to each fact) |
| Six sourced trivia pages | answer block 48 words | unchanged, plus a 9-word line linking the hub ("Want to be tested instead? Play the {Group} quiz.") |
| /articles/kpop-generations-explained | body | unchanged (head only) |
| OtakuQuiz series hubs | opening 24 to 28 words | unchanged (head only, B4-03) |

### SKILL.md section 14 checklist

Ticked: checked by this lane on 2026-12-07, evidence named. Not ticked: a part fails or waits for ORCH's production-data gates, said in the box.

- [x] TARGETS.md checked; rows added or updated: who is cortis (new), {group} discography quiz (new: the hub section #songs, no URL of its own, S2B-ADV-02), kpop generations, kpop trivia, kpop awards quiz, {group} quiz, browse kpop quizzes, {group} games (live; A6-15 option A as the audit's default, pending the owner), kpop games (live, with `lib/seo/targets.ts`, S2B-ADV-03). SEO-2B adds no URL. targets.test.ts passes in the full suite.
- [x] Title 60 or fewer with the suffix; description 120 to 160; one H1; same primary phrase: the 16 changed kpopquiz.org pages of `served-kpop.json` (titles 49 to 60 characters with the suffix, descriptions 131 to 157, one H1 each, the primary phrase in title, H1 and description) and the 22 heads of `after-kpop-prod.jsonl`; the OtakuQuiz series titles fit 60 with " | OtakuQuiz" (`after-anime.jsonl`, `anime-series-title-changes.tsv`); the Kpopdle and Otakudle pages one H1 and no h2 before it (`after-hub.jsonl`). Tests: titles, top-clicks-freeze, hub-heads, hub-head-count, official-name, seo2b-articles, seo2b-trivia, award-shows, series-short-title, dle-h1-outline.
- [ ] Answer block of 40 to 60 words in server HTML; question H2s answered first. Holds on: the kpopquiz.org home 59 words, the OtakuQuiz home 57, /trivia 49 (fixture) and 58 (36 groups), /kpop-awards-quiz 58, the sourced trivia answer blocks 48 (unchanged), every hub opening with a checked fact and 4 quizzes or more 40 to 60 (the fixture hubs 40 to 58). The question H2s added are answered in their first sentence ("When did CORTIS debut?" with the date, "Does CORTIS have a fandom name?" with "Yes.", the awards calendar question with the season's first and last show). Not ticked, three cases stay under 40 words because more words would mean inventing (S2B-ADV-10, S2B-R1-02, S2B-R1-04; OWNER-SEO-2.md section 6 point 8): (1) a hub of 1 to 3 quizzes: 33 to 39 words when the titles name few topics (33 to 60 in all); (2) a hub with no checked fact, ARTMS (Wikipedia and Wikidata agree on neither year nor agency) and any act of the directory missing from `lib/generations/group-generations.json`: 20 to 39 words with few quizzes (20 to 49 in all); (3) the OtakuQuiz series hubs, whose opening SEO-2B does not change (B4-03 changes their head only): 24 to 28 words, as on main (S2B-R1-04, an existing exception).
- [x] Every number from the stats source; same value everywhere on the page: every hub head and body read the published count (`hubPublishedCount`, hub-head-count.test.ts, the S5 follow-up); the dated count of a short opening, the /trivia answer block and the songs section print through atLeast (S2B-ADV-12); the home answer block prints the stats count through atLeast and the directory count the groups rail prints; no typed member count; the BTS head carries no count (hub-plus rule).
- [x] Every fact verified with a visible source; generation labels from the group data: `docs/o1/reports/SEO2/seo2b-content/fetch-log.txt` (one request a second, the lane User-Agent, no name or email; the last reads of 2026-12-07 for S2B-ADV-07 and S2B-ADV-08). Load-bearing facts rest on two agreeing sources, one Wikidata or official; where they disagree on a debut (Stray Kids, BABYMONSTER, ARTMS, Dreamcatcher, PURPLE KISS) no debut is stated; the CORTIS fandom name, on one allowed source, is stated nowhere; the CORTIS stylization rests on the Wikidata alias (item read from the generations file, never typed) and Wikipedia; the SBS Gayo Daejeon place is written as both sources write it. Generation labels unchanged (the generations file).
- [x] No lyrics, no unlicensed image, alt on every image, nothing about private life: SEO-2B adds no image; unverified-images.test.ts passes in the full suite; members by stage name only, no birth date, no per-member stats.
- [x] JSON-LD parses and matches visible values; no Flashcard; no new FAQPage for looks: the prerendered pages of the three offline builds, 993 of 993 blocks parsed (kpop 332, anime 336, hub 325), and the 16 served fixture pages, 84 of 84; no Flashcard; SEO-2B adds no FAQPage. Each hub opening equals its CollectionPage description, the /trivia and awards answer blocks equal their JSON-LD, the sourced trivia answer blocks equal their Quiz description (served-kpop.json); the FAQPage of a hub or article follows its visible FAQ (Stray Kids lost its debut question with the visible one).
- [x] Canonical, robots and sitemap correct; redirects exact; no unexplained noindex: no canonical, robots or status change between the heads before and after (kpopquiz.org, OtakuQuiz and bunnyverse.org captures); no sitemap entry or redirect added or removed; lastmod moves only where the content changed (who-is-cortis updatedAt 2026-11-28).
- [x] 3+ contextual inbound links; orphan check passes: no new page in SEO-2B. check:orphans itself needs production data: ORCH's gates.
- [x] IndexNow outbox enqueue confirmed, or listed for the post-deploy diff: the `kpop_urls` lists of parts 1 and 2 and the `hub_urls` lists of parts 1 and 2 (`docs/o1/requests/SEO2.md`), in calls of 100 at most (S2B-R1-06).
- [x] No em or en dashes in user-facing copy: `git diff o1/s2a o1/s2b` adds no U+2013, U+2014 or U+2026 (the test detectors write escapes, S2B-R1-05); 0 visible on the 16 served fixture pages; no emoji added.
- [ ] Repo checks pass with production flags. This lane, offline: tsc exit 0; the full unit suite 12,757 of 12,764 pass, 2 skipped, the 5 load timeouts pass alone; `next build` of kpop, anime and hub exit 0; JSON-LD 993 of 993; check:routes, check:docs-secrets and check-site-scope pass; check:metadata-dupes passes on the offline kpop server (63 URLs). Not ticked until ORCH pastes its production-data gates. ORCH, on production data before the push (the nightly `seo-gates.yml` set): check:indexability, check:sitemap-hygiene, check:orphans, check:metadata-dupes on the real titles, `check-network-links`, parity.
- [x] PR body: what changes for search, word counts before and after, owner clicks needed: the sections above and below.
- [x] Not merged. The owner merges.

### Gates

Run by this lane on 2026-12-07 with the production flags (`NET_INDEXING=1 NET_CARDS=1 NET_CARDS_BRIDGES=1 NET_KPOPDLE_HOME=1 NET_KPOPDLE_QUIZEND=1 NET_KPOPDLE_GROUP=1 NEXT_PUBLIC_UX_V1=1 NEXT_PUBLIC_UX_V12=1`, plus `NET_LAUNCH_DATE=2026-11-23` on anime and hub), every heavy step through `scripts/o1/build-lock.sh`, one at a time, `.next` removed after each. Code of 89d75b9.

- Dash and ellipsis scan (U+2013, U+2014, U+2026): `git diff o1/s2a o1/s2b`, 0 added lines; the served fixture pages, 0 visible. The commit messages of o1/s2a..o1/s2b: 1 line, in the body of eb9788d (S2B-R1-05), which quotes the three characters it replaced; no code, copy or doc carries them. Rewording it is ORCH's call before the push: it changes the SHA of every later commit, those this body and OWNER-SEO-2.md cite included.
- `tsc --noEmit -p tsconfig.json`: exit 0.
- Full vitest suite (without the offline wrapper): 752 files, 12,764 tests: 12,757 passed, 2 skipped, 5 failed on time under load (admin-lock.refusal 1, private-launch/gate 1, official-name 2, fandomverse-names 1). Those 4 files rerun alone (`--maxWorkers=1 --no-file-parallelism --testTimeout=60000`): 4 files, 2,340 tests, all pass. official-name.test.ts had a real failure since 2a08465, hidden by its timeout; fixed in 8456673 (S2B-ADV-06).
- `next build`, offline (`scripts/o1/env.sh offline`): kpop exit 0 (175 static pages), anime exit 0 (240), hub exit 0 (240); each build ran check:routes (552 page routes reachable), check:verse-tokens and check:env first.
- JSON-LD parse of the built pages (every ld+json block of the prerendered HTML): kpop 332 of 332 blocks in 106 files, anime 336 of 336 in 149, hub 325 of 325 in 147; 0 Flashcard. The 16 served fixture pages: 84 of 84 blocks, each hub opening equal to its CollectionPage description, the /trivia and awards answers equal to their JSON-LD, the sourced trivia answers equal to their Quiz description.
- check:routes: exit 0. check:docs-secrets: exit 0 ("no credential-shaped value in any tracked doc"). `apps/quiz/scripts/o1/check-site-scope.mts --base origin/main`: clean, 193 files.
- check:metadata-dupes against `next start` of the offline kpop build (127.0.0.1:3124, stopped by PID, port freed): passed, 63 URLs with a unique title and description; 11 skipped with HTTP 500, the `/{group}-name-all-members` pages, whose database read fails offline (the real titles are ORCH's gate).
- `git merge-tree --write-tree`: o1/s2b with origin/main (the local ref 1aae3d4 of 2026-11-26, not fetched by this lane) clean, the result is the o1/s2b tree; o1/s2b with o1/s2a clean (o1/s2a is an ancestor).
- Not run by this lane (production data, ORCH before the push): check:indexability, check:sitemap-hygiene, check:orphans, check:metadata-dupes on the real titles, `check-network-links`, the nightly `seo-gates.yml` set, parity.
- Not run: `/seo audit` (the claude-seo plugin is not installed in this session) and `/searchfit-seo:seo-check` on each changed page (not in the gate list of this round; the served-page check above covers its title, description, heading and JSON-LD points).

### Owner clicks

`docs/seo/OWNER-SEO-2.md`, in French and in order: section 0 now (Search Console exports E1 to E14, the Generative AI report G7, the live test and indexing request of bunnyverse.org B4-01, the three bunnyverse.org sitemaps A3-02); before this merge, section 5 points 1 and 2 (BABYMONSTER export E5, keep or hold back /quizzes and the home description) and section 6 point 1 (CORTIS fandom name, optional); on the merge day, section 5 points 3 and 4 (merge, rename the groups row "Cortis" to "CORTIS"); after the deploy, section 5 points 5 to 7 and section 6 points 2 and 3 (IndexNow runs `kpop_urls` and `hub_urls`, "Request indexing" over two days, the Search Console annotation); the decisions of section 6 points 4 to 8 (A6-15 option A or B, A6-04 KATSEYE, A6-05 Team quizzes and the MBC row, the next season, the openings under 40 words), and, from SEO-2A, section 3 (the quality floor switch A7-06 and the remaining derived pages A7-05).

---

## Owner answers of 2026-12-07 (SEO-2A points 1 to 5): asks for ORCH

The five answers are done on o1/s2a (R1-G6 04704ad, A7-04 ba0fe94 and 5022740, /credits 3a35574). These files are not in the SEO2 paths and still name the deleted folder `apps/quiz/public/idols/`:

1. `apps/quiz/e2e/ux-v12/community-posts.spec.ts` line 23 uploads `public/idols/BTS.jpg` as its photo fixture: the file is gone, so the spec fails when `COMMUNITY_E2E_WRITES=1`. Point it at a bundled image with a known source (a mascot file of `apps/quiz/public/`), or a small image the spec writes itself.
2. Specs that still expect `/idols/` paths in the rendered page (stale since SEO-2A A7-04, which stopped drawing them; the deletion does not change what they read): `apps/quiz/e2e/ux-v12/g5.spec.ts` lines 212 to 214 (the personality result's only picture), `apps/quiz/e2e/ux-v12/a1.spec.ts` line 312 (the result card picture), `apps/quiz/e2e/ux-v1/p5.spec.ts` line 789 (the create funnel's cover). Each should expect the typographic fallback or a Commons group photo.
3. `apps/quiz/scripts/cards/kpopdle-photos/kpopdle-photos.mjs` reads the folder: it now stops with "no photo folder at" (fail closed; its unit tests pass). Retire it, or leave it as is; it must not be run.
4. Scripts that write `/idols/` paths into the database if run again: `scripts/update-name-all-images.sql`, `scripts/update-idol-images.sql`, `scripts/apply-idol-images.ts`, `scripts/seed-name-all-games.ts`, `scripts/seed-expanded-games.ts`, `scripts/seed-this-or-that.ts`, and `scripts/verse/02-wikidata-backfill.mjs` (it copies the roster photos into `idols.photo_url`: a run after L43 undoes it). A header line "retired by SEO-2 A7-04 (owner, 2026-12-07): do not run" on each, or their removal.
5. `docs/o1/OWNERSHIP.json` lists `apps/quiz/public/idols/**` for SEO2: the path no longer exists; the line can go.
6. Owner questions written in docs/seo/OWNER-SEO-2.md ("Points vus en passant"): OtakuQuiz's /credits keeps `robotsFor(true)` (the answer named kpopquiz.org and the hub only); the hub home also shows OtakuQuiz's bundled series photos, credited on OtakuQuiz's /credits but not on the hub's.
7. The launch SQL L43 is the owner's click after the merge (OWNER-SEO-2.md, section 2, point 7): raw link frozen on the PR SHA, project backup first, never between 23:50 and 00:30 UTC. `docs/pending-migrations/multisite/launch/MANIFEST.json` stops at L12 and was not touched.
