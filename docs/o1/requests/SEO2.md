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

### R1-G6: the General K-pop fallback cover (owner, before the merge)

Left in code: it is the owner's choice of 2026-11-04 and five test files pin it (`quiz-card.general-kpop.test.ts`, `quiz-picture.test.ts`, `home-surprise.photo.test.ts`, `kpop-home-surprise.site.test.ts`, `unverified-images.test.ts`). The owner answers in writing before the merge (OWNER-SEO-2.md, R1-G6): either he records the licence of that upload (who sent it, with what rights; no label logo on it), and the PR body names it as the one known exception; or he says "retire", and the change is one line, `generalKpopFallbackCover` returns null (the typographic cover), with those five tests changed under his request in the same commit.

PR body line, when the owner confirms: "One known image exception: the General K-pop fallback cover (lib/ux-v1/a0/general-kpop-cover.ts), a creator's upload the owner chose on 2026-11-04 and confirmed on {date} ({licence})."

## R2-08 (second reviewer, minor): the hub's /credits and the kpop Commons group photos (open point for the owner)

The hub home "Hot right now" shows a kpop quiz's group photo when the quiz has no cover: the credited Commons file of `groupPhotoUrl` (CC BY or CC BY-SA). That was already so before SEO-2A for the 59 credited groups (A7-04 only removed the uncredited files of public/idols). kpopquiz.org's /credits lists those photos since SEO-2A (P1-SMALL item 5, `lib/credits/group-photo-pictures.ts`); the hub's /credits (`app/sites/[site]/credits/page.tsx`, `hubSections`) does not. The fix is the same list on the hub page: `groupPhotoCreditPictures` with the kpop group names read through `forSite(..., 'kpop')`, deduplicated against the stored group rows, plus a test in `credits.site.test.ts`. It waits for the owner's answer on the kpop /credits listing (his note of 2026-10-06 said he handles the attribution himself), so both sites follow the same decision.

## SEO-2B part 1, the frozen heads (SEO2, 2026-11-28): asks for ORCH and lines for the PR body

Commits on o1/s2b: 8343696 (the hub heads, the S5 follow-up), 6ee1849 (/quizzes, A4-11), c7280e5 (the home description, A4-13), 5e0ac1f (B4-02), 05e14cf (B4-03), fa54d48 (CORTIS on the share card).
Rendered heads before and after, from local servers on in-memory test rows (no database read): `docs/o1/reports/SEO2/seo2b-heads/` (the harness: `apps/quiz/e2e/o1/SEO2/`).

1. IndexNow, kpopquiz.org (rule 11.2). The lifted pages keep their lastmod, so the post-deploy diff does not submit them. After the deploy, one run of indexnow.yml with the `kpop_urls` input (`LIFTED_2026_11_27` of `lib/seo/top-clicks-freeze.ts`; drop / and /quizzes if their commits are held back, by the order of docs/seo/OWNER-SEO-2.md section 5 point 2, S2B-ADV-04: the home part of b467eb8, then c7280e5, then 6ee1849, plus the A4-11 sentence of the TARGETS row "browse kpop quizzes"):

   ```
   https://kpopquiz.org/
   https://kpopquiz.org/illit-quiz
   https://kpopquiz.org/cortis-quiz
   https://kpopquiz.org/seventeen-quiz
   https://kpopquiz.org/stray-kids-quiz
   https://kpopquiz.org/bts-quiz
   https://kpopquiz.org/aespa-quiz
   https://kpopquiz.org/twice-quiz
   https://kpopquiz.org/enhypen-quiz
   https://kpopquiz.org/quizzes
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
   - "Frozen heads lifted on the owner's decision of 2026-11-27 (top-clicks-freeze.ts, LIFTED_2026_11_27): /illit-quiz, /cortis-quiz, /seventeen-quiz, /stray-kids-quiz, /bts-quiz, /aespa-quiz, /twice-quiz, /enhypen-quiz, /quizzes, /. Still frozen: /blindtest, /babymonster-quiz, /q/babymonster-quiz, /newjeans-quiz, /ateez-quiz, /ive-quiz, /q/illit-quiz, /q/cortis-quiz, /cortis-trivia, /articles/guess-the-kpop-idol-guide."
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

## The SEO-2B PR body: its first line and the section 14 checklist (SEO2, fix round S2B-G3, 2026-11-28)

Fix round of the SEO-2B check (gaps S2B-G1 to S2B-G7) on o1/s2b: ec1ff75 (G1), 34743af (G6), a5b4e1d (G5), 45cbdd9, 516cc98 and dc88300 (G7 and its TARGETS status), 731cb17 (G2), fa40b99 (G4), this commit (G3).

1. The first line of the SEO-2B PR body, exactly (SEO-2 prompt, "FIN DU LOT"):

   ```
   A fusionner a partir du jeudi 3 decembre, avant le dimanche 20 decembre
   ```

   Then the part 1 lines ("SEO-2B part 1", point 6), then the part 2 lines ("SEO-2B part 2", point 6), then the checklist below.

2. The checklist of SKILL.md section 14 for SEO-2B ("PORTES VERTES": pasted in the PR body). Ticked: checked by this lane on 2026-11-28, with the evidence named. Not ticked: the gates that need production data, which ORCH runs and pastes before the push (R1-G0 above).

   - [x] TARGETS.md checked; rows added or updated: who is cortis (new), {group} discography quiz (new, a hub section, no URL of its own), kpop generations, kpop trivia, kpop awards quiz, {group} quiz, browse kpop quizzes, {group} games (status live; A6-15 option A written as the audit's default, pending the owner), kpop games (status live, S2B-ADV-03). SEO-2B adds no URL. targets.test.ts passes.
   - [x] Title 60 or fewer with the suffix; description 120 to 160; one H1; one primary phrase: the 16 kpop pages of `docs/o1/reports/SEO2/seo2b-content/served-kpop.json` (titles 49 to 60, descriptions 120 to 157, one H1 each), the heads before and after in `docs/o1/reports/SEO2/seo2b-heads/`; titles.test.ts, top-clicks-freeze.test.ts, seo2b-articles.test.ts, seo2b-trivia.test.ts.
   - [x] Answer block of 40 to 60 words in server HTML, question H2s answered first: the kpopquiz.org home 59 words, the OtakuQuiz home 57, /trivia 49, /kpop-awards-quiz 53, the hub leads 41 to 58 on the fixture (the BTS hub, strengthened, 40); "When did CORTIS debut?" answers with the date in its first sentence. A hub whose act has no checked fact in either source keeps the softened default, which carries its count and can stay under 40 words (none on the fixture).
   - [x] Every number from the stats source, one value on the page: each hub head and body read the published count (hub-head-count.test.ts, the S5 follow-up), and the dated sentence of the 40-word floor prints the same count through atLeast (served check: TWICE 20, aespa 20, KATSEYE 9, as in their titles). No typed member count (S2B-G1).
   - [x] Every fact verified with a visible source, generation labels from the group data: `docs/o1/reports/SEO2/seo2b-content/fetch-log.txt` (one request a second, the lane User-Agent); load-bearing facts in two agreeing sources, one Wikidata or official; where they disagree on a debut (Stray Kids, BABYMONSTER) the hub states none; the CORTIS fandom name, on one allowed source only, is stated nowhere: the body says a fandom name was announced on Weverse (S2B-ADV-05).
   - [x] No lyrics, no unlicensed image, alt on every image, nothing about private life: SEO-2B adds no image; unverified-images.test.ts passes; no birth date, no per-member stats.
   - [x] JSON-LD parses and matches the visible values; no Flashcard; no new FAQPage for looks: every block of the served pages parses, each hub lead equals its CollectionPage description, the /trivia and awards answers equal their JSON-LD; no FAQPage added.
   - [x] Canonical, robots and sitemap correct; redirects exact; no unexplained noindex: no canonical, robots or status changes between the heads before and after (18 kpop, 4 anime, 6 hub paths); no sitemap entry or redirect added or removed.
   - [x] 3+ contextual inbound links; orphan check passes: no new page. check:orphans itself is in the ORCH gates below.
   - [x] IndexNow outbox enqueue confirmed, or listed for the post-deploy diff: the `kpop_urls` and `hub_urls` lists of parts 1 and 2 above.
   - [x] No em or en dashes in user-facing copy: none in o1/s2a..o1/s2b (the only matches are the detector regexes of seven test and harness files) and none in the commit messages.
   - [ ] Repo checks with production flags. This lane: `tsc --noEmit` exit 0; the related unit suites (lib/seo, dle, anime, articles, hubs, personality, games, components/hub, group, home, app and the o1 tree baselines) 263 files, 3,177 tests pass; `next build` of kpop on the fixture rows exit 0. ORCH, on production data (R1-G0): `next build` of kpop, anime and hub; check:routes, check:sitemap-hygiene, check:metadata-dupes, check:orphans, check:indexability, check:docs-secrets, the nightly `seo-gates.yml` set and `check-network-links`; the full unit suite.
   - [x] PR body: what changes for search (the part 1 and part 2 lines), word counts before and after (a hub lead was the shared template of 30 words, "... from easy trivia to impossible deep cuts ... plays and counting"; now 41 to 58 words of its own on the fixture hubs), the owner clicks (docs/seo/OWNER-SEO-2.md: section 0 now, sections 5 and 6 for this PR).
   - [x] Not merged. The owner merges.

3. Not run by this lane: `/seo audit` (the claude-seo plugin is not installed in this session) and `/searchfit-seo:seo-check` on each changed page (not asked of the fix round).
4. For ORCH, seen in passing (S2B-G7): the "kpop games" row of TARGETS.md and its TARGET_CLUSTERS entry in `apps/quiz/src/lib/seo/targets.ts` both still say the page is not live ("ready (branch seo/m2-kpop-games, not merged)", `status: 'planned'`), while /kpop-games is merged since PR #107 (bb0492a) and listed in the sitemap. targets.test.ts ties the two, and the code status feeds /llms.txt, so the fix is one change in both files plus the llms.txt tests: `status: 'live'` in targets.ts and "live (merged in PR #107, 2026-10-25)" in the row. Not done here: it adds /kpop-games to /llms.txt, outside the check's gaps.
   Done in the review fix round (S2B-ADV-03): the row reads "live (merged in PR #107, 2026-10-25)" and TARGET_CLUSTERS says `status: 'live'`, in one commit, so TARGETS.md no longer calls the same branch merged and not merged; /llms.txt now lists /kpop-games. No test changed: targets.test.ts and llms.test.ts read the statuses (125 tests of targets, llms, llms-seo2, seo2-linking, games and site registry pass).
