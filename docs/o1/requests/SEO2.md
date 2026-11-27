# Requests of SEO2 (agent 2 of SEO-2A)

## T-04 part 2: warm the cache after each production deploy (not a path of SEO2)
The audit A2 asks for a step in `.github/workflows/indexnow.yml` that requests the home, the hubs, then the top `/q/` URLs after a deploy, at most 2 per second.
`.github/workflows/**` is not in the globs of SEO2. ORCH or the owner decides whether to add it. The code part of T-04 (`prefetch={false}` on the quiz cards and rows) is done.

# Requests of SEO2 (agent 3 of SEO-2A)

## A3-09: Content-Language: fr on the five French pages of bunnyverse.org (needs ORCH: next.config.ts is not a SEO2 path)

The server HTML of `/fr/daily`, `/fr/kpopdle`, `/fr/otakudle`, `/fr/otakudle/one-piece`, `/fr/otakudle/dragon-ball` (and `/fr/credits`) says `<html lang="en">`: the root layout
(`apps/quiz/src/app/layout.tsx`) is shared and may not call a dynamic API (RENDER-FIX), so a French page only sets `lang="fr"` on a wrapper div and by an inline script
(`components/hub/dle/dle-chrome.tsx`). Google reads the language from the content and the hreflang; Bing also reads `lang` and `Content-Language`. The cheap fix (option S of A3-09) is one
response header on the hub build, which only `next.config.ts` (ORCH) can add:

In `apps/quiz/next.config.ts`, in the hub and anime `headers()` of `zoneConfig` (or in the base `headers()` list, hub build only), add:

```ts
{ source: '/fr/:path*', headers: [{ key: 'Content-Language', value: 'fr' }] },
```

Test to add next to `src/lib/site/zones.test.ts`: the header list of the hub build holds that rule once, with no other header, and the anime and kpop builds never get it.
The second way (a route group with its own `<html lang="fr">`) is a larger change of the app layout tree and is not proposed.

## A3-03 second part: a link check of bunnyverse.org in CI (needs ORCH: .github/workflows is not a path of SEO2)

A3-03 asks that `/kpopcards` joins a link checker of the hub in CI. No such checker exists: the `prod-crawl` job of `.github/workflows/seo-gates.yml` crawls kpopquiz.org only. Ask: a bunnyverse.org pass of
that crawl (or a hub target of `check:prod-seo`) that starts from `/`, `/kpopdle`, `/daily`, `/otakudle` and `/kpopcards` and fails on an internal or outbound link that answers 404. The code part of A3-03 (the lobby link) is done.

## S5 follow-up for SEO-2B (heads are frozen until 3 Dec)

SEO-2A S5 moved the body of every kpopquiz.org group hub (answer lead, FAQ, FAQPage, numberOfItems) to the published count (the length of `getHubQuizzes`). The hub title and meta description still read
`groups.quiz_count` (`generateGroupQuizMetadata` in `app/(site)/[slug]/group-quiz-page.tsx`, `legacyGroupHubMeta` in `lib/seo/frozen-heads.ts`). When the counter and the list differ, head and body say two numbers (rule 4.2).
SEO-2B, from 3 Dec: the head reads the same published count through one shared helper, and `frozen-heads.ts` and its tests are updated in the same commit.
