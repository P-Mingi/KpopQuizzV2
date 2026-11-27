# Requests of SEO2

The ORCH-owned requests of agents 2 and 3 (T-04 part 2, A3-09, A3-03 CI part) were done by agent 1 on behalf of ORCH: .github/workflows/indexnow.yml (jobs warm-cache and link-check-hub, scripts/o1/site-probe.mjs), apps/quiz/next.config.ts (T-10 hygiene headers, A3-09 Content-Language fr on the hub build).

## S5 follow-up for SEO-2B (heads are frozen until 3 Dec)

SEO-2A S5 moved the body of every kpopquiz.org group hub (answer lead, FAQ, FAQPage, numberOfItems) to the published count (the length of `getHubQuizzes`). The hub title and meta description still read
`groups.quiz_count` (`generateGroupQuizMetadata` in `app/(site)/[slug]/group-quiz-page.tsx`, `legacyGroupHubMeta` in `lib/seo/frozen-heads.ts`). When the counter and the list differ, head and body say two numbers (rule 4.2).
SEO-2B, from 3 Dec: the head reads the same published count through one shared helper, and `frozen-heads.ts` and its tests are updated in the same commit.
