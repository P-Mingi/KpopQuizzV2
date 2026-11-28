# Requests of SEO2

The ORCH-owned requests of agents 2 and 3 (T-04 part 2, A3-09, A3-03 CI part) were done by agent 1 on behalf of ORCH: .github/workflows/indexnow.yml (jobs warm-cache and link-check-hub, scripts/o1/site-probe.mjs), apps/quiz/next.config.ts (T-10 hygiene headers, A3-09 Content-Language fr on the hub build).

## S5 follow-up for SEO-2B (heads are frozen until 3 Dec)

SEO-2A S5 moved the body of every kpopquiz.org group hub (answer lead, FAQ, FAQPage, numberOfItems) to the published count (the length of `getHubQuizzes`). The hub title and meta description still read
`groups.quiz_count` (`generateGroupQuizMetadata` in `app/(site)/[slug]/group-quiz-page.tsx`, `legacyGroupHubMeta` in `lib/seo/frozen-heads.ts`). When the counter and the list differ, head and body say two numbers (rule 4.2).
SEO-2B, from 3 Dec: the head reads the same published count through one shared helper, and `frozen-heads.ts` and its tests are updated in the same commit.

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

3. The written noindex reason for the SEO-2A PR body (rule 9.2, last sentence): "Noindex reasons in this PR: (a) 39 derived game pages (36 blind test group pages, exo and shinee Name them all, stray-kids Which member) had 0 clicks in 3 months and are thin variants of their hubs (rule 1.3, DEMAND_DEMOTED); they stay playable, linked from the hubs and noindex,follow, and leave the sitemaps. (b) The quality floor of fan quizzes (rule 9.2 line above) is coded and OFF: no page changes until the owner sets NET_UGC_FLOOR=1."

4. Gate note: `check-network-links` also needs the allowlist row of item 1 of the section above ("From agent 4") in both `link-allowlist.md` and `.json`, in the same order, before the SEO-2A gates run; without it the built article `/articles/guess-the-kpop-idol-guide` fails the check.

5. Baselines rewritten in the fix round, each checked against the committed one: `__o1_kpop_tree__/hub-v11.json`, `hub-v11-bare.json`, `hub-v11-category.json`, `hub-v12.json` (the hub quiz list gets two props, groupSlug and fandomName, so a title that is only the fandom name plus a quiz word gets the qualified anchor, A7-02), and `hub-v11-empty.json`, `hub-v12-empty.json` (the 'Fans also play' top quiz link of SEVENTEEN reads 'SEVENTEEN fan trivia quiz' instead of the creator title 'SEVENTEEN trivia', A7-01 and A7-02).

## From agent 1 (SEO-2A point 1: A7-04, A7-10, A7-18): for ORCH

No file outside the SEO2 paths was needed. Seen in passing, outside point 1, for ORCH or the owner to route (nothing changed for them):

1. Group logos still drawn in page bodies of kpopquiz.org (rulebook 6.6): `groups.logo_url` through `GroupLogo` in the hero of /{group}-trivia (`app/(site)/[slug]/sourced-trivia-page.tsx` line 97, `group-trivia-page.tsx` line 233) and on /trivia (`app/(site)/trivia/page.tsx` line 57); none of the three has a UX_V1 branch, so production draws them.
2. `/api/og/verse/{slug}` on the kpop build still fetches and draws `groups.logo_url` (the KpopVerse space card; its pages are gated while VERSE_PUBLIC is off, the route itself answers anyone). `app/api/og/og-logo-fit.test.ts` pins that behaviour for the Verse card, so a change there is a separate owner request.
3. `GENERAL_KPOP_FALLBACK_COVER` (`lib/ux-v1/a0/general-kpop-cover.ts`, owner choice 2026-11-04) is a creator's upload of another quiz shown on every General K-pop card without a cover; its licence is not recorded (written for the owner in docs/seo/OWNER-SEO-2.md).
4. Database rows that still name files of public/idols (rosters, four seeded quizzes, `idols.photo_url`, and possibly Kpopdle copies in `entity_images` with licence "other"): read-only queries in `docs/o1/reports/SEO2/unverified-photos.md` section 3. The public sinks are guarded in code; the Verse member pages (signed-in visitors only) and the Kpopdle copies are not.
5. The H6 share-card customizer (`components/share/share-card-modal.tsx`, legacy create funnel and legacy player, not mounted under NEXT_PUBLIC_UX_V1) no longer changes the kpop card: `/api/og/{slug}` reads no query parameter and no `share_card` (the anime and hub cards already did not since BRAND-OG-1).
