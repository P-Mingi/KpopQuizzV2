# SEO-2 owner conditions

Things SEO-2A leaves to the owner, with the condition written down so nothing is filled without it.

## T-08: before a localized blind test landing is listed (LANDING_REVIEW.fr, es or id set)

Today `LANDING_REVIEW` in `apps/quiz/src/lib/growth/bt-landing.ts` is null for fr, es and id, so the localized landings are noindex, outside the sitemap, and the hreflang set is English plus x-default. Nothing to do until a native review is recorded.

Before setting `LANDING_REVIEW.fr` (or es, id), both must hold:

1. The server HTML of `/fr/blind-test-kpop` says `lang="fr"` (today the shared root layout sends `lang="en"`).
2. The response carries `Content-Language: fr`. The hub build already sends it on `/fr/:path*` (A3-09); the kpop build does not, so a rule for the kpop build is needed first.

`zones.test.ts`, block "a reviewed French landing needs Content-Language fr first (T-08)", fails when `LANDING_REVIEW.fr` is filled and the kpop build has no `Content-Language: fr` answer for `/fr/blind-test-kpop`. Point 1 (lang in the HTML) is not tested; check it by hand.

## T-11: after the SEO-2A deploy

The `(intermediate value) is not iterable` error on `/[slug]` was hardened in code (editorial accounts read, group comments team list) but not pinned to one line without the Vercel source maps. After the deploy, open Vercel, Runtime Logs or Errors, filter `/[slug]` and the text `not iterable`, and confirm it stops. If it continues, send the stack trace line.

## A7-05: the derived pages that remain

SEO-2A demoted the 39 variant pages with 0 clicks (noindex,follow, out of the sitemap). The 37 with 1 or more clicks and under 300 impressions are listed in `docs/o1/reports/SEO2/low-demand-lists.md`, section 1. Answer "go" or the slugs to keep; a go is one edit of `DEMAND_DEMOTED` in `apps/quiz/src/lib/seo/demand-gate.ts`.

## A7-06: the quality floor of the fan quizzes (a switch, off)

Coded in `apps/quiz/src/lib/seo/ugc-quality-floor.ts`, behind `NET_UGC_FLOOR=1` on the kpop project (Vercel, Production). Order: 1. run the two commands of `docs/o1/reports/SEO2/low-demand-lists.md`, section 2, and read the list; 2. change a threshold in the constants if wanted; 3. load the Search Console export (`--write-data`, one commit), without it only the question count (under 5) can apply; 4. set `NET_UGC_FLOOR=1` and redeploy. To turn it off, remove the variable. The pages leave the index (noindex,follow) and the sitemap together.

Duplicates (A7-06, owner decision): exact duplicate fan quizzes (same group, 80 percent of the prompts equal) are merged with a 301 through `QUIZ_MERGES`, not floored. Steps: `docs/o1/reports/SEO2/low-demand-lists.md`, section 3. Nothing was merged by an agent: a merge removes a URL for good and needs production data.
