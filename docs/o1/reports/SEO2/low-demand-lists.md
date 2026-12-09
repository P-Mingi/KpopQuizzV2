# SEO-2A, low-demand pages: the two lists for the owner

Written by agent 4 of SEO-2A (agent id SEO2). Source of every number: audit A7 (`Claude outputs/seo2/A7-LINKS-IMAGES-PROGRAMMATIC.md`, section 2 rows A7-05 and A7-06, annex B), made from the Search Console export of 2026-11-27 (Pages, 3 months). No production read was made for this file: where the audit gives no list, this file says so.

## 1. A7-05, the derived pages that remain after the 39 demoted in SEO-2A

Done in SEO-2A (`apps/quiz/src/lib/seo/demand-gate.ts`, DEMAND_DEMOTED): the 39 variant pages with 0 clicks in 3 months, which the guard of rule 1.3 allows. Each answers `noindex,follow` and leaves the sitemap; the hub keeps linking each game.

- Blind test group pages (36): 2pm, akmu, apink, bigbang, blackpink, boynextdoor, btob, day6, dreamcatcher, fx, fifty-fifty, fromis-9, girls-generation, got7, heize, hwasa, ikon, ive, jeon-somi, kep1er, loona, monsta-x, nct-127, p1harmony, pentagon, rose, shinee, stayc, sunmi, t-ara, treasure, tws, v-bts, winner, wonder-girls, xikers.
- Name them all (2): exo, shinee.
- Which member are you (1): stray-kids.

Remaining, for the owner (1 or more clicks and under 300 impressions in 3 months; the guard of section 3 forbids a noindex on a URL with clicks without his answer). Nothing here was changed. The owner answers "go" or the slugs to keep (OWNER-SEO-2.md); an answer is one reviewed edit of DEMAND_DEMOTED.

- Blind test group pages (21): aespa, astro, ateez, babymonster (19 clicks), cortis, hearts2hearts, illit, itzy, iu, jay-park, katseye, kickflip, le-sserafim, nct-wish (10 clicks), newjeans (16 clicks), nmixx, rescene, riize (12 clicks), stray-kids, triples (10 clicks), zerobaseone. Path: `/blindtest/group-{slug}`.
- Name them all (11): bts, blackpink, stray-kids, twice (11 clicks), aespa, seventeen, ive (15 clicks), le-sserafim, ateez, enhypen, itzy. Path: `/{slug}-name-all-members`.
- Which member are you (5): ateez (18 clicks), g-i-dle, ive, le-sserafim, nmixx. Path: `/which-{slug}-member-are-you`.
- Kept on purpose (over 300 impressions): which member aespa, seventeen, txt.

Owner decision (2026-12-09, SEO-3, RELEASE-1 2.1): keep 6 of the 37, demote the 31 others (`DEMAND_DEMOTED`, noindex,follow and out of the sitemap, from the release deploy on).

- Kept indexable (6): blind test babymonster, nct-wish, newjeans; Name them all twice, ive; Which member ateez.
- Demoted (31): blind test group pages aespa, astro, ateez, cortis, hearts2hearts, illit, itzy, iu, jay-park, katseye, kickflip, le-sserafim, nmixx, rescene, riize, stray-kids, triples, zerobaseone (18); Name them all bts, blackpink, stray-kids, aespa, seventeen, le-sserafim, ateez, enhypen, itzy (9); Which member g-i-dle, ive, le-sserafim, nmixx (4).
- Proof: `apps/quiz/src/lib/seo/demand-gate.test.ts` ("the 31 demoted pages leave, the 6 kept pages stay indexable") and `seo2-linking.test.ts` (step 2).

Expected effect if the owner says go: at most the 74 name-all clicks and part of the 121 blind test group clicks of 3 months, most of which the hubs catch (audit A7-05).

## 2. A7-06, the fan quizzes the quality floor would touch

The floor is coded and OFF: `apps/quiz/src/lib/seo/ugc-quality-floor.ts`, switch `NET_UGC_FLOOR=1` (server variable of the kpop build; nothing runs without it). Rules and thresholds (the audit's proposals, named constants at the top of that file):

- (a) fewer than 5 questions (UGC_FLOOR_MIN_QUESTIONS): noindex,follow and out of the sitemap.
- (b) all of: created more than 90 days ago (UGC_FLOOR_MIN_AGE_DAYS), 0 clicks (UGC_FLOOR_MAX_CLICKS) and under 10 impressions (UGC_FLOOR_IMPRESSIONS_UNDER) in the last 90 days, under 25 completed plays (UGC_FLOOR_PLAYS_UNDER), no verified explanation, not a Team quiz. The quiz leaves (b) at 1 click or 25 plays.
- A page of `top-clicks-freeze.ts` is never floored.

What the audit says it would touch: the 239 `/q/` URLs with 0 clicks and under 10 impressions in 3 months (audit A7 section 1 point 1 and row A7-06), out of about 430 `/q/` pages with impressions; about 133 `/q/` pages with clicks stay. The audit does not list those 239 slugs, and no committed file holds per-quiz clicks (the fixtures of `apps/quiz/src/lib/seo/gsc-triage-fixtures` have 2 rows), so the slug list cannot be written from the repository. It comes from two files the owner or a worker with read access holds:

1. The read-only query of audit A7 annex B, with two more columns, `q.total_completions` and `explained` (true when `quiz_explanations` has a verified row for the quiz), saved as `quizzes.csv`.
2. The Performance export of Pages, 3 months (`Performance-Pages.csv`).

Then, from `apps/quiz`:

```
npx tsx src/lib/seo/ugc-floor-list.cli.ts --quizzes quizzes.csv --perf Performance-Pages.csv > floor-list.txt
npx tsx src/lib/seo/ugc-floor-list.cli.ts --quizzes quizzes.csv --perf Performance-Pages.csv --write-data
```

The first prints the pages the floor would touch (slug, questions, clicks, impressions, plays) with the count. The second prints the body of `src/lib/seo/ugc-floor-search.ts` for that export: until that file holds an export (UGC_SEARCH_EXPORT is null today) rule (b) is dormant, because an unknown number of clicks is never read as zero, and only rule (a), the question count, can act when the switch is on. Rule (a) needs no export: the quizzes under 5 questions are the first rows of annex B's query (`order by n_questions asc`).

The owner's order: read the list, change a threshold in the constants if he wants, load the export (one commit), then set `NET_UGC_FLOOR=1`.

## 3. A7-06, exact duplicates (an owner decision, nothing done in code)

The audit also asks that exact duplicate fan quizzes (same group, 80 percent or more of the prompts equal) are merged by a 301, not floored. This is left to the owner because a merge deletes a URL for good and needs the data of production, which an agent of this lot cannot read. How to find the pairs:

1. Run the query of audit A7 annex B (the published `/q/` quizzes of one group with their question counts and plays) and keep the groups with two or more quizzes.
2. For each pair of one group, compare the prompts (`questions[].question`) after `normalizeTitle`-style folding (lowercase, no accents, no punctuation); a pair with 80 percent or more equal prompts is a duplicate.
3. For each pair, keep the quiz with more plays (then more likes, then the older slug) as the target; the other is one entry in `QUIZ_MERGES` (`apps/quiz/src/lib/seo/quiz-redirects.ts`), which gives the 301 and drops the URL from the sitemap (the sitemap already skips a merged slug). One entry per merge, one reviewed commit; a slug change always ships with its 301 (rule 9.4).

Until then the sitemap already lists only one quiz per (title, question count) (duplicate-title guard in `app/sitemap.ts`).
