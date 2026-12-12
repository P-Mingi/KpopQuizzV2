ADS-READY-1 part B, lane C: how the Playwright suite of the side ad test is run (from apps/quiz).

1. The fake database (a PostgREST stand-in, 24 quizzes bts-quiz-1 to bts-quiz-24, 3 questions each):
     FAKE_PORT=3178 node e2e/o1/ADS/fake-supabase.cjs
2. Builds, offline (scripts/o1/env.sh offline), with NODE_OPTIONS="--require e2e/o1/O2/fetch-redirect.cjs" and FAKE_PORT=3178, inside scripts/o1/build-lock.sh:
     NEXT_PUBLIC_SITE_ID=kpop NEXT_PUBLIC_UX_V1=1 NEXT_PUBLIC_UX_V12=1 NEXT_PUBLIC_ADSENSE_PUB_ID=ca-pub-1234567890123456 next build
   ON build: the same plus NEXT_PUBLIC_NET_QUIZ_SIDE_AD=1 NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT=1234567890 NEXT_PUBLIC_QUIZ_SIDE_AD_TEST=1
3. Three servers (next start):
     3175  the build WITHOUT the public flag (what production is today)        ADS_OFF_URL
     3176  the ON build, started with NET_QUIZ_SIDE_AD=1                         ADS_ON_URL
     3177  the same ON build, started with NET_QUIZ_SIDE_AD=0 (kill switch)      ADS_CUT_URL
   The ID 1234567890123456 and the slot are fakes: the ad script and the consent message are answered by a stub inside the test, no request leaves the machine.
4. npx playwright test -c e2e/o1/ADS/playwright.ads.config.ts      (ADS_SHOTS=<dir> saves the screenshots, ADS_CHROMIUM=<path> picks the browser)
