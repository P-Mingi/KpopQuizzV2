# Flags, environment and secret names (o1-contract-v1)

Code: `O1_FLAGS`, `UNTOUCHED_FLAGS`, `O1_SECRET_NAMES`, `flagOn`, `resolveSiteId`, `parseNetOrigins`, `netOrigin`
and `siteForOrigin` in `apps/quiz/src/lib/site/registry.ts`. Tests: `registry.test.ts` (parsing),
`contract.test.ts` (the three tables below equal the three code lists). New flag names are a 5.2 extension (CR);
the names below are frozen (5.1).

## 1. The site of a build

| variable | values | read by |
|---|---|---|
| `NEXT_PUBLIC_SITE_ID` | `kpop`, `anime`, `hub`; unset or empty = `kpop` | `lib/site` only (`SITE_ID`, `SITE`) |
| `SITE_ID` | server alias of the same values | `lib/site` only |

Two values that disagree, or an unknown value, throw at module load (registry.md). No code outside `lib/site/`
reads either variable. A non-kpop build also inlines its id through `next.config.ts` `env` (ORCH's wiring).

## 2. Build requirements of a non-kpop build (F0 decision)

- `NEXT_PUBLIC_UX_V1=1` and `NEXT_PUBLIC_UX_V12=1`: the anime and hub designs exist only on the UX v1 shell and its
  v12 parts (tokens.md 3.1). A non-kpop build without both fails at config load (ORCH adds the check to
  `next.config.ts` with the routing wiring, request F0-3). kpop builds are unchanged (production runs both on).
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (today's `check:env`), the same Supabase project as
  kpop (one database for the network).

## 3. Flags

Convention (today's, `flagOn`): `'1'` or `'true'` is on; unset, empty, `'0'`, `'false'` and anything else is off.
Every flag is off by default on every site, means the same thing on every site, and is flipped per Vercel project by
L1's launch runbook (owner-run). Public flags are inlined at build: a change needs a redeploy. With every flag off,
kpopquiz.org is byte-identical (parity).

| flag | scope | lane | when on | when off |
|---|---|---|---|---|
| `SITE_SCOPE` | server | B2 | `forSite(query)` filters scoped reads by `site_id` on the kpop build | `forSite` is a no-op on the kpop build. On anime and hub builds `forSite` always filters, whatever the flag (F0 decision: fail closed, an anime page never reads kpop rows) |
| `NEXT_PUBLIC_NET_BEACON` | public | B6 | `NetLink` sends `shown` and `click` beacons, `via-catcher` sends `land` (`POST /api/n/b`) | no beacon; `/api/n/b` answers 204 and counts nothing |
| `NEXT_PUBLIC_NET_FOOTER` | public | B6 | the network footer line, `Organization.parentOrganization`, the llms.txt network line | none of them |
| `NEXT_PUBLIC_NET_MENU` | public | B6 | "Your sites" in the account menu (2 or more sites, or a "yes" preference) and the kpop settings Account row for multi-site users | today's menu and settings |
| `NEXT_PUBLIC_NET_FACTS` | public | X1 | crossover fact lines and links (`CrossoverFact`, `CrossoverLink`) | nothing rendered |
| `PASSPORT_JUMP` | server | B4 | the jump of P S1 (`/auth/passport/out` mints a ticket, `/auth/arrive` bounces, `/auth/authorize` issues codes) | `/auth/passport/out` sends a 302 to the target page signed out, with `via`; `/auth/arrive` sends a 302 to `next` with no bounce; `/auth/authorize`, `/auth/land` and `/api/passport/redeem` answer 404 |
| `PASSPORT_CONTINUE` | server | B4 | reserved for P2 (`/auth/start`, `/auth/continue`); inert in the run | the routes answer 404 whatever the value |
| `PASSPORT_SEED` | server | B4 | reserved for P3a (`mode=seed`, `pp_seeded`); inert in the run | `mode=seed` is refused whatever the value |
| `NET_INDEXING` | server | L1 | anime and hub builds let each page speak for itself: the indexable pages say index, follow; login, settings, search, profiles and thin series hubs keep their noindex; no `X-Robots-Tag` (C3, `lib/site/indexing.ts`) | every page of the build answers `noindex, nofollow` (meta and `X-Robots-Tag`, except /robots.txt and /sitemap.xml). Default. kpop is never closed by it |
| `NEXT_PUBLIC_NET_PRIVACY` | public | H1 | the short passport notice on the kpop sign-in sheet and login page (the same lines as the other sites, link https://fanquiz.org/privacy), the "Legal notice" footer link of kpopquiz.org and the kpop `/legal` route | none of them; `/legal` answers 404 on the kpop build. OtakuQuiz and FanQuiz always have the notice and `/legal` |
| `NEXT_PUBLIC_NET_DELETION` | public | B7 | kpopquiz.org: Settings, "Delete account" starts the passport deletion (confirm with @username, fresh sign-in of 10 minutes, signed out everywhere, "deletion scheduled" email, 7 days to cancel, then everything is deleted; published quizzes stay under "deleted user" unless the member asks to remove them). `POST /api/passport/delete`, `POST /api/passport/cancel` and `GET /api/passport/delete` (the pending request, for the cancel action) answer on the kpop build (owner decision of 2026-10-24). Needs 016, 017 and Mission U part D applied | the row and the sheet keep today's text (by hand, contact page, 30 days); those three routes answer 404 on kpop |
| `NET_KPOPDLE_HOME` | server | H1 | kpopquiz.org home: the Kpopdle module under the quiz of the day (`lib/ux-v1/p1/kpopdle-home.ts`, CR-018), only while the hub's `dailyGuess` is on, the hub's route map has /kpopdle and /daily, and `dle_day` answers. Any failure hides the module, never the page. Ignored on the anime and hub builds | no module, no read, no style: the home keeps its bytes |
| `NET_KPOPDLE_QUIZEND` | server | H1 | kpopquiz.org, the results screen of a quiz: a row "Kpopdle · bunnyverse.org" in Keep playing, under Next quiz (`lib/passerelles/quiz-end.ts`, CR-025), only while the hub's `dailyGuess` is on and the hub's route map has /kpopdle. Ignored on the anime and hub builds | no row, and the props of the run are today's: the quiz pages keep their bytes |
| `NET_KPOPDLE_GROUP` | server | H1 | kpopquiz.org, a group page: the card "The 9 members of TWICE are in the Kpopdle" with a Play link (`lib/passerelles/group-line.ts`, CR-025), only for a group that has members in the pool of the game, while the hub's `dailyGuess` is on and the pool answers. Any failure hides the card, never the page. Ignored on the anime and hub builds | no card, no read, no style: the group pages keep their bytes |
| `EDITORIAL_QUIZ` | server | E1b | kpopquiz.org: the quiz lane of the editorial pipeline (owner decisions of 2026-11-03). `/admin/editorial` shows the Quizzes panel (paste drafts of kind `quiz`, review batches, approve, spread over N days) and the cron `editorial-publish` also publishes at most one approved quiz per run under its active Team account: at most 10 quizzes a UTC day and 1 per group a day, on top of (and never counted in) the 3 a day of threads, debates and blogs, between 06:00 and 22:00 UTC, never 23:50 to 00:30. The quiz is written through the create route's insert (`create_quiz_bypass`) and its post-publish hooks (revalidation, IndexNow, followers). Inert until SQL 012 is applied (503 `quiz_not_live`, the cron answers `quiz_not_live`). Ignored on the anime and hub builds | nothing of the lane reads, writes or renders; the admin page, the admin routes and the cron answer as before and no public page changes |
| `NET_CARDS` | server | ORCH | Bunnyverse Cards on the hub build: `/cards`, `/cards/binder`, `/cards/c/[num]`, `/cards/report`, the Cards part of `/credits`, `/api/cards/*` (`lib/cards/flags.ts` `cardsOpen()`). Still behind PRIVATE_LAUNCH | every Cards URL and API route is a 404 like any unknown URL. Default |
| `NEXT_PUBLIC_NET_CARDS` | public | ORCH | the public twin of NET_CARDS, set together with it: the Cards entry of the hub top bar and mobile tab bar (`lib/ux-v1/a0/nav.ts`, client code) | no Cards entry in the hub navigation |
| `NET_CARDS_BRIDGES` | server | ORCH | with NET_CARDS, on the kpop and hub builds: the kpopquiz.org home block, the group block, the quiz-end and Kpopdle-win bonus packs (`bonusLeft` and the `bonus` source), the profile link and the passport section (`cardsBridgesOn()`); its public twin `NEXT_PUBLIC_NET_CARDS_BRIDGES` shows the Binder link of the account menu | none of them; the bonus allowance reads 0 |
| `NEXT_PUBLIC_NET_CARDS_BRIDGES` | public | ORCH | the public twin of NET_CARDS_BRIDGES, set together with it: the Binder link of the account menu, the quiz-end and Kpopdle-win lines (client code) | they compile to nothing |
| `NET_CARDS_ADS` | server | ORCH | with NET_CARDS, hub only: `POST /api/cards/ad/ticket` and `/ad/grant` (`cardsAdsOn()`; also needs `CARDS_ADS_PER_DAY` above 0) | both answer 409 `disabled`. Default |
| `NEXT_PUBLIC_NET_CARDS_ADS` | public | ORCH | hub only: the rewarded ad button, the binder banner, the consent banner (`cardsAdsPublicOn()`) | no ad UI, no ad script. kpopquiz.org never loads one whatever the value |
| `NET_COMMUNITY` | server | ORCH | Bunnyverse community (docs/community/PLAN-community.md 11.11): the new community pages, `/api/community/*` routes and crons act for the site of the build (`lib/community/flags.ts` `communityOn()`). Needs the SQL files C01 to C07; the code is inert without them (readers fail closed). Both UX flags stay required | kpop and anime `/community` render exactly today's page; the hub `/community` is a 404; every new `/api/community/*` route answers 404 (`/api/community/fans` unchanged); the community crons answer `disabled`. Default |
| `NEXT_PUBLIC_NET_COMMUNITY` | public | ORCH | the public twin of NET_COMMUNITY, set together with it: the nav mention dot, the entry points (quiz results, comments line, group hub card, hub tab target, Burrow line) and the client islands (client code) | none of them rendered; quiz and group pages keep their bytes |
| `NET_COMMUNITY_CHAT` | server | ORCH | with NET_COMMUNITY: chat rooms, the Realtime topics, the chat send routes (`chatOn()`) | spaces are boards only, the Chat tab is hidden, chat routes answer 404. Default |
| `NET_COMMUNITY_EMAIL` | server | ORCH | with NET_COMMUNITY: the weekly digest and the moderation notice emails (`emailOn()`) | in-app only, no email is sent. Default |
| `NET_COMMUNITY_INDEXING` | server | ORCH | with NET_COMMUNITY: an eligible featured post (`lib/community/indexability.ts`) is index, follow, in the sitemap and the IndexNow outbox (`indexingOn()`) | every post is noindex with no sitemap entry. Default |
| `NET_COMMUNITY_GIFS` | server | ORCH | with NET_COMMUNITY and a valid `NET_COMMUNITY_GIF_PROVIDER`: the GIF button, the picker, the three GIF routes and GIF writes act (`gifsOn()`); `/api/community/me` says `gifs.on` | every GIF route answers 404, a write with a GIF answers 404 `gif_off`, existing GIFs render "GIF unavailable" with their alt text, `gifs.on` is false. Default |
| `NET_COMMUNITY_GIF_PROVIDER` | server | ORCH | `klipy` (production) or `fixture` (dev, CI, e2e: files of `e2e/fixtures/gifs/`) picks the GIF adapter (`gifProvider()`) | unset or any other value: GIFs act as off, whatever NET_COMMUNITY_GIFS says. Default |

Reading a reserved flag in code is a review finding (R-SEC).

`NEXT_PUBLIC_DLE_PREVIEW` (DEV-PREVIEW, owner order of 2026-11-03, lane ORCH) is gone since launch day, 2026-11-07: the launch-day PR (RUNBOOK K8c) writes
`dailyGuess: true` for the hub in `registry.ts` and removes the switch with its function `dlePreviewOn`. No code reads it; a value left on a Preview does nothing.

`NEXT_PUBLIC_NET_WELCOME` (BACKLOG 5.1) is not a flag of the run: it gated the welcome cards of CR-002 and CR-006,
which the owner refused for O1 on 18 October 2026 (LEDGER D-027), backlog after launch. The name is not reserved;
reading it in code is a review finding.

### Untouched

| flag | note |
|---|---|
| `NEXT_PUBLIC_UX_V1` | production on; required on non-kpop builds (section 2) |
| `NEXT_PUBLIC_UX_V12` | production on; required on non-kpop builds |
| `QOTD_ROTATION_FIX` | server switch of the quiz of the day rotation; B5's daily v2 keeps its meaning for kpop |
| `NEXT_PUBLIC_KDRAMA` | N3's flag (main); the run never sets it |

Every other variable the app reads today (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BT_TRACKING`, `VERSE_PUBLIC`,
`COMMUNITY_FEATURES_ENABLED`, `SONGS_IS_CURATED`, `CRON_SECRET`, `ADMIN_USER_IDS`, `DEV_LOGIN_*`, the Discord,
Spotify, YouTube and Reddit keys, `UX_P4_CHALLENGE_SECRET`, `INDEXNOW_TRIGGER_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`)
keeps its meaning on kpop. The anime and hub projects set only what their routes read (L1 lists them per project).
Bunnyverse Cards adds settings that are not switches: `CARDS_AD_PACKS_PER_DAY` (server, the one daily cap of the rewarded ad, default 3, 0 turns the ad off, at most 20; it replaces `CARDS_ADS_PER_DAY` and `CARDS_AD_SHARDS`, lot LAUNCH-POLISH), `CARDS_AD_MIN_SECONDS` (server, default 15, 5 to 120: the shortest time between an ad ticket and its claim),
`CARDS_BONUS_PER_DAY` (server, default 3 until the owner rules, 0 turns bonus packs off, at most 20), the development-only
`CARDS_UI_FIXTURE` (never honoured in a production build), and the AdSense names `NEXT_PUBLIC_ADSENSE_PUB_ID` (hub, `ca-pub-` and 16 digits;
set alone it only serves the verification meta tag and `/ads.txt`; it replaces `NEXT_PUBLIC_CARDS_ADSENSE_CLIENT`), `NEXT_PUBLIC_CARDS_AD_PROVIDER`
(`adsense`, the default, or `applixir`), `NEXT_PUBLIC_CARDS_BANNER_SLOT` and `NEXT_PUBLIC_CARDS_ADS_TEST` (no ad script loads unless the ad flags are on).
`NEXT_PUBLIC_SITE_URL` stays a kpop override: anime and hub take their canonical origin from the registry.

## 4. Origins outside production (F0 decision)

`SiteConfig.url` is the canonical origin on every deployment (canonical links, Open Graph, JSON-LD, sitemaps,
robots, editorial links): staging pages point at the production domains, which robots and protection keep out of
search. Where a browser must actually go, code calls `netOrigin(id, env)`:

| variable | scope | format | read |
|---|---|---|---|
| `NEXT_PUBLIC_NET_ORIGINS` | public | `<site>=<origin>` entries separated by commas or spaces | dev servers and staging projects; ignored when `VERCEL_ENV=production` |

- Example (dev:multi): `kpop=http://kpop.localhost:3000,anime=http://anime.localhost:3001,hub=http://hub.localhost:3002`.
- An origin is `http(s)://host[:port]` with no path and no trailing slash; `http:` only for `localhost` and
  `*.localhost`; a malformed entry throws. A site without an entry keeps its registry url.
- Users: the 302 of `/auth/passport/out`, the `client` check and redirect target of `/auth/authorize`
  (`netOrigin(client) + '/auth/land'`), signed-in cross-site links and the Open buttons of the hub, and the brand of an
  email link (`siteForOrigin(origin of redirect_to)`). The email hook runs outside Next: B7 gives it the same map in
  its own function env (`NET_ORIGINS`, same format) on branches only.
- Dev hosts must be distinct names (`kpop.localhost`, `anime.localhost`, `hub.localhost`), never one `localhost`
  with three ports: cookies ignore ports, so three sites on one host name would share their Supabase session.

## 5. Secret names

Values never enter the repo, a commit, a log, a report, a URL or the chat (rule 2). Dev values live in
`KPQ/secrets/<target>.env`, written by the owner's `fill-dev-env.sh` and sourced by `scripts/o1/env.sh`; production
values are set by the owner at launch. Unit tests use obviously fake literals built in the test.

| secret | where | same value on the three projects | use |
|---|---|---|---|
| `PASSPORT_TICKET_SECRET` | the three Vercel projects (server) | yes | MAC of the ticket and of the transaction cookie (cookies.md 1 and 2); 32 random bytes or more |
| `PASSPORT_REVALIDATE_SECRET` | the three Vercel projects (server) | yes | HMAC header of `POST /api/passport/revalidate` (apis.md) |
| `SEND_EMAIL_HOOK_SECRET` | Supabase Edge Function `send-email` (and the Auth hook setting) | n/a | signature check of the Send Email Hook (B7) |
| `RESEND_API_KEY` | Supabase Edge Function `send-email`; X1's waitlist script, owner-run | n/a | sending branded emails |
| `NET_IP_HASH_SALT` | the three Vercel projects (server) | yes | IP hash of rate limits (`/api/n/b`, authorize, redeem) and of `handoff_events` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | the anime and hub projects (public, not a secret value) | no: one Google project per site | Google Identity Services button of that site; unset on kpop (`googleClientIdEnv: null`) |
| `KLIPY_API_KEY` | the three Vercel projects (server, Sensitive) | yes | KLIPY API calls from `lib/community/gifs/providers/klipy.ts` only; never in a response, a log, a URL or the repo (plan 17.2). Production key in Production, test key in Preview. The owner creates it (K-G1) |

## 6. Dev hosts, ports and run variables

- `dev:multi` defaults (Q0a): kpop.localhost:3000, anime.localhost:3001, hub.localhost:3002. Lane dev servers use the
  ports of `docs/o1/ports.tsv` instead. Browsers resolve `*.localhost`; Node on macOS may not, so server-side
  scripts connect to 127.0.0.1 with a `Host` header.
- `scripts/o1/env.sh offline|scratch|dev -- <command>` sets the Supabase variables (offline: an unreachable
  127.0.0.1:9). Run variables `O1_ENV`, `O1_KPQ`, `O1_BRANCH_REF`, `O1_DB_URL`, `O1_MIGRATION_LOG` belong to the run's
  scripts: app code never reads an `O1_*` variable.
- No lane worktree has an `.env.local`.
