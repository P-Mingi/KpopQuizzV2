# ADS-KPOPQUIZ-1 proofs, 2026-12-09

Branch o1/adskpop1, head 5eb91fe (patch ADS-READY-1-kpopquiz applied on main cee6ce8). No code fix was needed: every gate is green on this head.
Logs and screenshots: /Users/louis/kpq-o1/evidence/ads-kpopquiz-1/ (outside git).

| Gate | Command | Result |
|---|---|---|
| tsc | `NODE_OPTIONS=--max-old-space-size=7000 ./node_modules/.bin/tsc --noEmit -p .` (apps/quiz) | exit 0, no error |
| Unit suite | `build-lock.sh run adsk-unit -- vitest run` (no env.sh offline) | 762 files passed (762); 12911 tests passed, 2 skipped, 0 failed, no timeout |
| Route allowlist | `npm run check:routes` | exit 0 |
| Docs secrets | `npm run check:docs-secrets` | exit 0, 6583 tracked doc files scanned, passed |
| Forbidden characters | added lines of `git diff cee6ce8 HEAD` and the commit messages, U+2014 U+2013 U+2026 | 0 hits (the grep was checked on a sample that does contain U+2014) |
| Build kpop | offline, flags on (LANE-RULES command, without the in-script rm; .next removed after) | exit 0, 175/175 static pages, no compile error; only offline fetch failed logs |
| Build hub | same, hub | exit 0, 240/240 static pages, no compile error; only offline fetch failed logs |
| Side ad Playwright | fake DB on 3178, OFF build (served from a throwaway symlinked copy outside git), ON build, servers 3175/3176/3177, `playwright test -c e2e/o1/ADS/playwright.ads.config.ts` | 17 passed, 0 failed (same as the 17/17 of 2026-12-08) |

Notes
- The Playwright version of the repo wants chromium_headless_shell 1243, not installed; the run used ADS_CHROMIUM pointing at the installed headless shell 1248 (the config supports this).
- Builds for Playwright used `next build` as in README-RUN.txt, with the fetch-redirect preload by absolute path.
- Nothing red, so no comparison run on cee6ce8 was needed.
- Every server and the fake database were stopped; .next, test-results and playwright-report removed.
