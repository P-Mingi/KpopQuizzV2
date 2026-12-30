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
| `CARDS_H5_ADS` | server | CARDS | hub only, with both ad flags and the publisher id: the owner's word that Google approved H5 Games Ads (a by-application product). The rewarded ad is asked for, and its button and tile show when an ad is there (`adsContext().rewarded`, `lib/cards/ads.ts`) | no rewarded ad is asked for and no screen offers one; the binder banner does not depend on it. Default |
| `NEXT_PUBLIC_NET_CARDS_ADS` | public | ORCH | hub only: the AdSense code (it carries Google's consent message), the rewarded ad button (with `CARDS_H5_ADS`) and the binder banner (`cardsAdsPublicOn()`) | no ad UI, no ad script. kpopquiz.org never loads one whatever the value |
| `NET_COMMUNITY` | server | ORCH | Bunnyverse community (docs/community/PLAN-community.md 11.11): the new community pages, `/api/community/*` routes and crons act for the site of the build (`lib/community/flags.ts` `communityOn()`). Needs the SQL files C01 to C07; the code is inert without them (readers fail closed). Both UX flags stay required | kpop and anime `/community` render exactly today's page; the hub `/community` is a 404; every new `/api/community/*` route answers 404 (`/api/community/fans` unchanged); the community crons answer `disabled`. Default |
| `NEXT_PUBLIC_NET_COMMUNITY` | public | ORCH | the public twin of NET_COMMUNITY, set together with it: the nav mention dot, the entry points (quiz results, comments line, group hub card, hub tab target, Burrow line) and the client islands (client code) | none of them rendered; quiz and group pages keep their bytes |
| `NET_COMMUNITY_CHAT` | server | ORCH | with NET_COMMUNITY: chat rooms, the Realtime topics, the chat send routes (`chatOn()`) | spaces are boards only, the Chat tab is hidden, chat routes answer 404. Default |
| `NET_COMMUNITY_EMAIL` | server | ORCH | with NET_COMMUNITY: the weekly digest only (`emailOn()`). The safety mails (staff alerts, notices of heavy cases, DSA art. 16 and 17) follow NET_COMMUNITY alone (`safetyMailOn()`, CM-1b MOD1) | no digest is sent. Default |
| `NET_COMMUNITY_INDEXING` | server | ORCH | with NET_COMMUNITY: an eligible featured post (`lib/community/indexability.ts`) is index, follow, in the sitemap and the IndexNow outbox (`indexingOn()`) | every post is noindex with no sitemap entry. Default |
| `NET_COMMUNITY_GIFS` | server | ORCH | with NET_COMMUNITY and a valid `NET_COMMUNITY_GIF_PROVIDER`: the GIF button, the picker, the three GIF routes and GIF writes act (`gifsOn()`); `/api/community/me` says `gifs.on` | every GIF route answers 404, a write with a GIF answers 404 `gif_off`, existing GIFs render "GIF unavailable" with their alt text, `gifs.on` is false. Default |
| `NET_COMMUNITY_GIF_PROVIDER` | server | ORCH | `klipy` (production) or `fixture` (dev, CI, e2e: files of `e2e/fixtures/gifs/`) picks the GIF adapter (`gifProvider()`) | unset or any other value: GIFs act as off, whatever NET_COMMUNITY_GIFS says. Default |
| `NET_COMMUNITY_LEGAL` | server | ORCH | with NET_COMMUNITY: the community legal drafts (terms, privacy, hub legal pages) replace today's texts (`legalDraftsOn()`, `lib/community/flags.ts`). Set by the owner only after counsel validated the drafts (CM-1b CMB5) | NET_COMMUNITY alone keeps today's terms and privacy texts, byte for byte. Default |
| `NET_CARDS_SOCIAL_HIDDEN` | server | CARDS | with NET_CARDS: when `1`, the Friends panel and the "Everyone" ranking are hidden on /kpopcards/ranking and the lobby (`lib/cards/social-flag.ts`; the lobby Friends box and the friends and everyone ranking fetches are skipped) | today's UI, with friends and the Everyone ranking. Default |
| `NET_CARDS_V7_OPENING` | server | CARDS | lot CARDS-UPGRADE-1 (owner request of 2026-12-08), with NET_CARDS: the v7 pack opening (the 3D room, the tear that follows the finger, a moment per edition, the shards burst, the summary under the spotlight, Hold to speed up, Reveal all) on every /kpopcards/open page (`lib/cards/upgrade-flags.ts`, lane B; docs/design/cards/upgrade-1/CONTRACT.md) | today's opening (`components/cards/pack-opening.tsx`), kept as the lever back. Default |
| `NET_CARDS_RHYTHM` | server | CARDS | lot CARDS-UPGRADE-1 (owner request of 2026-12-08), with NET_CARDS: My group and its daily group pack, the welcome week, the end of the stack ("Your next packs"), "Play while you wait", the phone lobby, Open all from 2 packs and the Full Art counter (`lib/cards/upgrade-flags.ts`, lanes A and C; their routes answer 404 when off) | today's lobby and opening sources. The duplicate bias, the prices and the Full Art guarantee follow the SQL, not this flag. Default |
| `NET_CARDS_AUTO_SHARDS` | server | CARDS | lot CARDS-UPGRADE-1 (owner request of 2026-12-08), with NET_CARDS and NET_CARDS_V7_OPENING (alone it reads as off): a copy beyond the first becomes shards at the reveal (kept shards from a kept copy), "Copy: +5 shards", and the one-time conversion of the copies players hold, through the review sheet (`lib/cards/upgrade-flags.ts`, lanes A, B and D) | copies are kept and recycled by hand, as today. Default |
| `NET_CARDS_INVITES` | server | CARDS | lot CARDS-UPGRADE-1 (owner request of 2026-12-08), with NET_CARDS: the reusable invite link (/kpopcards/add/{code}, revocable, capped, rate limited), the Friends panel back even with NET_CARDS_SOCIAL_HIDDEN on, and the share image of a Gold or Full Art pull (`lib/cards/upgrade-flags.ts`, lanes A, B and C) | the 24-hour friend code and today's Friends panel rule (NET_CARDS_SOCIAL_HIDDEN); no share button, the share and invite URLs answer 404. Default |
| `NET_CARDS_COLLECTOR` | server | CARDS | lot CARDS-UPGRADE-1 (owner request of 2026-12-08), with NET_CARDS: a back per edition ("Pulled 3 Dec 2026 · pack 41"), the Era and Full Art looks, one rule for missing cards, the wishlist page (/kpopcards/wishlist), the "Wished!" ribbon, the copies review list, 3 toploaders, starred panoramas (`lib/cards/upgrade-flags.ts`, lanes A, B and D) | today's binder, card faces and backs; the wishlist page and its routes answer 404. Default |
| `NET_CARDS_NEW_TYPES` | server | CARDS | lot CARDS-UPGRADE-1 (owner request of 2026-12-08), with NET_CARDS: the birthday, debut-anniversary, quiz and fact cards (lane E); turned on only after the owner checks the screenshots of the lane E report (`lib/cards/upgrade-flags.ts`) | no card of these types is drawn or shown; their routes answer 404. Default |
| `NET_CARDS_DESIGN3` | server | CARDS | lot CARDS-DESIGN-3 (owner go of 2026-12-24), with NET_CARDS: the six card faces of the approved prototype (frame, plates, pill, emblem, fonts) drawn by `components/cards/card-design3.tsx`; read by the Cards layout (`lib/cards/design3-flag.ts`) and handed to the faces by the provider; turned on only after the owner checks the pixel captures | every card is drawn exactly as before the lot (same HTML, same CSS); the new stylesheet, fonts and frames (public/cards-d3) are never requested. Default |
| `NET_CARDS_OPENING4` | server | CARDS | lot CARDS-V4 (owner go of 2026-12-26), with NET_CARDS: the pack opening of the approved v4 prototype (the dark room from the rip to the summary, the five backs thrown out of the pack, one card at a time with its light, the real copy count of a duplicate) drawn by `components/cards/o4-opening.tsx`; read by the Cards layout (`lib/cards/opening4-flag.ts`) and handed to the opening mount by the provider. Open 5 keeps its flow (dark room, the faces and back of CARDS-DESIGN-3). Turned on only after the owner checks the pixel captures | today's opening exactly (same HTML, same CSS); the v4 stylesheet and the light script (public/cards-opening4/kfx.js) are never requested. Default |
| `NET_UGC_FLOOR` | server | SEO2 | kpop build: a fan quiz under the quality floor (under 5 questions, or older than 90 days with 0 clicks, under 10 impressions, under 25 completed plays, no verified explanation, not Team) answers `noindex, follow` and leaves the sitemap (`lib/seo/ugc-quality-floor.ts`, audit A7-06); a page of `top-clicks-freeze.ts` is never floored | today's pages and sitemap. Default. Only `1` turns it on; the owner sets it (docs/seo/OWNER-SEO-2.md) |

Reading a reserved flag in code is a review finding (R-SEC).

`NEXT_PUBLIC_DLE_PREVIEW` (DEV-PREVIEW, owner order of 2026-11-03, lane ORCH) is gone since launch day, 2026-11-07: the launch-day PR (RUNBOOK K8c) writes
`dailyGuess: true` for the hub in `registry.ts` and removes the switch with its function `dlePreviewOn`. No code reads it; a value left on a Preview does nothing.

`NEXT_PUBLIC_NET_WELCOME` (BACKLOG 5.1) is not a flag of the run: it gated the welcome cards of CR-002 and CR-006,
which the owner refused for O1 on 18 October 2026 (LEDGER D-027), backlog after launch. The name is not reserved;
reading it in code is a review finding.

### Ads on kpopquiz.org (lot ADS-READY-1, 2026-12-07)

Project `kpopquiz` only; every switch is off by default, and a value on another project is ignored. These are not rows of the O1_FLAGS table above: they are listed here, with their format, default and effect, so `contract.test.ts` (the table equals `O1_FLAGS`) is unchanged. The AdSense account itself is `NEXT_PUBLIC_ADSENSE_PUB_ID` (already set). Never Auto ads: the script pushes only the one block of the rail, and the owner switches off Auto ads and automatic optimisation in AdSense.

| variable | scope | format | default | effect |
|---|---|---|---|---|
| `NET_QUIZ_SIDE_AD` | server | `1` or `true` | off | the server half of the side ad test: `GET /api/ads/side-eligibility` answers (country from `x-vercel-ip-country`, the session). Off: the route answers 404, so nobody is eligible and no ad appears. Set to `0` and redeploy to stop the test at once |
| `NEXT_PUBLIC_NET_QUIZ_SIDE_AD` | public | `1` or `true` | off | the public half, inlined at build (redeploy): the test code of `/q/[slug]` (classic and relaxed modes, every screen size since ADS-3: 2nd and 3rd distinct quiz of a visit; `?adpreview=1` shows the owner a test ad of the window size, with no event). Off: the code is not in the bundle |
| `NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT` | public | 6 to 20 digits (the ad unit `kpopquiz-side-rail`, display, fixed 300 x 600) | unset | the unit of the rail. Unset or malformed: no rail, nothing drawn |
| `NEXT_PUBLIC_QUIZ_RAIL160_SLOT` | public | 6 to 20 digits (a display unit, fixed 160 x 600) | unset | ADS-3: the unit of the narrow rail (windows 1100 to 1439 px). Unset or malformed: the 1100 to 1439 px windows use `NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT` |
| `NEXT_PUBLIC_QUIZ_INLINE_SLOT` | public | 6 to 20 digits (a display unit, fixed 320 x 100) | unset | ADS-3: the unit of the banner of the end screen (windows under 1100 px, under "Keep playing"). Unset or malformed: those windows use `NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT` |
| `NEXT_PUBLIC_QUIZ_SIDE_AD_SHARE` | public | whole number 0 to 100 | 50 | the percentage of eligible visits drawn into the `ad` arm at the 2nd distinct quiz; the rest are `control` |
| `NEXT_PUBLIC_QUIZ_SIDE_AD_TEST` | public | `1` | off | adds `data-adtest="on"` to the ad (Google test ads); for the first try only |
| `NET_QUIZ_SIDE_AD_CONSENT_REGIONS` | server | `1` or `true` | off | ADS-2: visits from consent regions (`CONSENT_COUNTRIES` of `lib/cards/ads.ts`, and an unknown country) become eligible for the side ad test. The rail pauses ad requests, loads the AdSense code (which carries Google's European regulations message, no script of ours), waits for the TCF answer, then resumes; personalised only with consent for purposes 1, 3 and 4, else non-personalised. G4 (owner, 2026-12-14): once the message has answered, the request goes out, a refusal included (without purpose 1 Google serves limited ads), and the visit is stored in the browser only with purpose 1; an unknown country takes the same path. The same flag on `fandomverse` gives the hub's ads (binder banner, rewarded ad) the same rule (`limitedAds` of `adsContext`), and on any build it switches the refusal sentence of the privacy page (kpopquiz `/privacy`, network `/privacy` of the hub and `/anime`). Turn it on only once AdSense's European regulations message covers kpopquiz.org. Off: those regions are excluded, answer unchanged for every country |
| `NET_AFFILIATE` | server | `1` or `true` | off | with its public twin, kpopquiz.org group pages: the "Get the album" block under the quiz list (`lib/affiliate`, links from `lib/affiliate/album-links.ts`, empty by default; each link `rel="sponsored nofollow noopener"` and `target="_blank"` with the sentence "Affiliate link: we may earn a commission if you buy."). Off, or an empty file: nothing rendered, the page keeps its bytes |
| `NEXT_PUBLIC_NET_AFFILIATE` | public | `1` or `true` | off | the public twin of `NET_AFFILIATE`, set together with it (redeploy) |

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
Bunnyverse Cards adds settings that are not switches: `CARDS_AD_PACKS_PER_DAY` (server, the one daily cap of the rewarded ad, default 3, 0 turns the ad off, at most 20; it replaces `CARDS_ADS_PER_DAY` and `CARDS_AD_SHARDS`, lot LAUNCH-POLISH), `CARDS_AD_REWARD` (server, lot ADS-READY-1, hub project `fandomverse`: `shards` or `pack`, default `shards`; with `shards` one rewarded ad gives `KC.AD_SHARDS` = 50 kept shards, never a pack and never free shards; `pack` is the emergency lever that gives a pack through SQL 121 again; any other value reads as `shards`), `CARDS_AD_REWARDS_PER_DAY` (server, lot ADS-READY-1, project `fandomverse`: whole number 0 to 20, default 3, the daily cap of the rewarded ad, with `CARDS_AD_PACKS_PER_DAY` as its fallback while it is unset), `CARDS_AD_MIN_SECONDS` (server, default 15, 5 to 120: the shortest time between an ad ticket and its claim),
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

## 7. INSTA-1 (Instagram lot: kpopVerse account, panel, publishing, birthdays)

Not part of the three code lists above (the contract test reads sections 3 to 5 only). Read at call time on the server, kpopquiz.org only, all off or safe by
default. Code: `apps/quiz/src/lib/insta/flags.ts` (lane A). The Instagram token is read in one module only, `lib/insta/env.ts` (lane D). Lanes B, C and D append
their own lines to this block.

| name | kind | default | when on or set | when off or unset |
|---|---|---|---|---|
| `INSTA_ENABLED` | flag | off | the panel `/admin/insta` and the Instagram crons run | no panel, every insta cron answers `{ ok: true, skipped: 'disabled' }` and touches nothing |
| `BIRTHDAYS_IMPORT` | flag | off | with `INSTA_ENABLED`: the weekly cron `/api/cron/insta-birthdays` imports idol birthdays (Wikidata, checked on MusicBrainz) into the closed table `idol_birth_facts` | the cron answers `skipped: 'disabled'` |
| `INSTA_MODE` | value | `kit` | `api`: the publish cron may call Meta (still subject to the dry run and the pause) | `kit` (or anything else): Meta is never called, the panel gives the kit to download |
| `INSTA_DRY_RUN` | value | on | `0` is the only value that ends the dry run (and `insta_settings.dry_run` must be false too) | everything runs except the two Meta write calls |
| `INSTA_AI_DRAFTS` | flag | off in code (the owner sets 1 at the merge, decision of 2026-12-07) | the "Brouillon IA" button fills an article title and summary | the button is hidden |
| `INSTA_AI_MONTHLY_CAP` | value (USD) | 5 | AI drafts stop when the month's `insta_log.cost_usd` reaches it; the panel says so | cap of 5 |
| `INSTA_HANDLE` | value | unset | the account name the owner chose (panel links only; the visuals always say "kpopVerse") | links without a name |
| `INSTA_IG_USER_ID`, `INSTA_ACCESS_TOKEN` | secret | unset | set by the owner only (Sensitive, Production only); lane D reads them in `lib/insta/env.ts` | no Meta call |
| `INSTA_TOKEN_SET_ON` | value (date `YYYY-MM-DD`) | unset | the day the owner generated the token; the insights cron raises the alert at 45 days of age (also read from `insta_settings.token_set_on`, which wins) | alert `token_date_missing` |
| `INSTA_GRAPH_VERSION` | value | `v23.0` | the Graph API version of the Meta client (`vNN.N` only) | `v23.0` |
| `VERCEL_ENV` | platform | set by Vercel | the three lane D crons act only when it is `production` | on a preview or locally they answer `skipped: 'not_production'` |

Lane D crons (all closed without the cron secret, all no-ops without `INSTA_ENABLED`): `/api/cron/insta-publish` (`7,22,37,52 * * * *`, Meta only with `INSTA_MODE=api`, the pause off, a token; dry run on by default), `/api/cron/insta-schedule` (Sundays, drafts only, runs while paused, never calls Meta), `/api/cron/insta-insights` (`17 */6 * * *`, reads only, runs while paused).

Database switches (not environment): `insta_settings.paused` (true by default, the general pause) and `insta_settings.dry_run` (true by default).

Lane C additions (panel, ideas, AI drafts), INSTA-1:

| Name | Kind | Default | Effect | Off or absent |
|---|---|---|---|---|
| `AI_GATEWAY_API_KEY` | secret | unset | key of the Vercel AI Gateway for "Brouillon IA", set by the owner only; used only when no project OIDC token is present (the OIDC token of the request wins) | no draft: the panel says the gateway has no credential |
| `INSTA_AI_MODEL` | value | `anthropic/claude-haiku-4.5` | model id sent to the gateway (an unknown model is priced at the high rate in the spend tracker) | default model |

- The month's AI spend is the sum of `insta_log.cost_usd` for `kind = 'ai'` since the first of the month (UTC); `INSTA_AI_MONTHLY_CAP` is compared before every call. The log row holds the cost and counts, never the source text.
- Ideas cron: `/api/cron/insta-ideas` (gated by `INSTA_ENABLED`, same CRON_SECRET door as the other insta crons) reads YG Life (RSS), hello82 (Atom) and GDELT and stores title, link and date as `insta_ideas` rows, deduped by link. Soompi is excluded by host. The panel button "Actualiser les flux" runs the same reader.
- The panel lives at `/admin/insta` (route group `(site)`), answers 404 with `INSTA_ENABLED` off, and every server action re-checks the flag and the admin lock.
