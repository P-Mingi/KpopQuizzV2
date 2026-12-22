# BUILD-DB: database reads of the prerender (2026-12-22)

Context: about 167 5xx on 2026-12-22 (19:22 to 19:24 UTC) while three Vercel builds ran at once. The prerender of every build reads the production database.

## 1. What each build prerenders (read from the code and from docs/o1/evidence/DUMMY/<run>/build-*.log)

The three builds (kpop, anime, hub) compile the same app tree: the route tables of the three offline build logs are identical (70 static, 9 SSG routes, 163 static pages each). SITE_ID only changes the rewrites. On anime and hub every public path (all but /_next, /api, /auth, files) is rewritten to /sites/<site>/ (beforeFiles catch-all, lib/site/routing.ts), so the kpop pages of app/(site) and app/embed are never reached there.

| Route with generateStaticParams | Reads at build | kpop build | anime / hub build (before) |
|---|---|---|---|
| (site)/q/[slug] | 1 list query, then per page about 12 to 41 reads | 1000 pages | 1000 pages, 1 read each (scoped row not found, 404) |
| embed/q/[slug] | 1 list query, 1 read per page (shared with q by the data cache) | 200 pages | 200 pages |
| (site)/blindtest/[mode] | STATIC_MODES, + playable count queries if UX v12 | a few pages | same |
| (site)/data/pulse/[month] | listPulseReports | few pages | same |
| (site)/articles/[slug] | stats read (cached) per article | static list | same |
| (site)/[slug], personality, u/[username], verse/u | none (return []) | none | none |
| sites/[site]/(anime)/q/[slug], [slug], which-character, blindtest | scoped list, [] on kpop | none | this site only (needed) |
| sitemap.ts, sitemaps/[segment] | full paginated reads (quizzes, songs, groups) | yes | yes (scoped), not touched: seo-lead |

Static pages without params (163 per build): offline logs show 136 failed reads per build (unreachable database, nothing cached), the same on the three builds.

## 2. Counter

apps/quiz/scripts/build-db/: fake-postgrest.mjs (local server that counts and answers empty, plus one synthetic quiz row per slug), measure-quiz-page.test.ts (runs generateStaticParams, generateMetadata and the page of /q/[slug] and /embed/q/[slug] for each listed slug, as a prerender, with unstable_cache replaced by a process memo).
Run from apps/quiz: `NEXT_PUBLIC_SITE_ID=kpop|anime|hub MEASURE_SLUGS=1000 NEXT_PHASE=phase-production-build npx vitest run -c scripts/build-db/vitest.measure.config.ts`.
No real database, no secret. The synthetic tables are empty (no plays, comments, related lists), so a kpop page counts 10 reads, a LOWER bound (a real render was measured at 41 reads per page on 40 pages in the commit b04d6f06).

## 3. Result (files before-*.json and after-*.json)

| Build | Reads before | Reads after | Change |
|---|---|---|---|
| kpop (1000 q pages + 200 embed) | 10,009 (floor, up to about 41,000 real) | 10,009 | none, same pages |
| anime | 1,002 | 0 | -1,002 |
| hub | 1,002 | 0 | -1,002 |

Per simultaneous trio of builds: 12,013 to 43,000 reads before, 10,009 to 41,000 after: the two sister builds no longer add anything, and the 2,004 reads they sent were the 404 reads of unreachable pages.

Estimate in req/min: the prerender of 1000 pages on 7 workers lasts about 1 to 2 minutes, so the kpop build sends about 5,000 to 20,000 req/min at its peak (floor) and the two others about 1,000 each during their own prerender (before), 0 (after). Real figures: see section 6 of the report (logs to read during the next build).

## 4. Why the result is identical

- kpop build: generateStaticParams of these four routes unchanged for SITE_ID kpop (counts above, test build-prerender-scope.site.test.ts).
- anime and hub: the page is not listed any more. dynamicParams stays true (default), so a request that did reach it would render the same page on demand. No request reaches it: beforeFiles catch-all (lib/site/routing.ts, comment of AFTER_FILES_PATTERN says it too).

## 5. Tried and not kept

A process-wide share of identical GET reads across pages at build (in fetchWithTimeout): measured 37 requests for 35 distinct URLs over 3 pages, so about 5 percent. The reads that repeat are already behind unstable_cache. Not worth a change in the client of every read.
