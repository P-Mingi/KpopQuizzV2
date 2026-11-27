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
