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
