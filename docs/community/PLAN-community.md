# PLAN: the Bunnyverse community (kpopquiz.org, OtakuQuiz, bunnyverse.org)

Version 1, 2026-11-23. Author: planning agent (read-only on the repo, main `f570abc`). For: Mingi (owner), the prototype
designer (section 14), the build worker (sections 11 and 12).

How to read this file: section 0 is the list of decisions, one line each, with the reason. Sections 1 and 2 are the facts the
decisions stand on (the repo, the data, the law). Sections 3 to 10 are the product, section 11 the engineering, section 12
the build lot, section 13 the launch, section 14 the screens. Every external claim carries a source in section 16. Every
repo claim carries a path. Nothing here was written to the repo or the database.

Writing rule for this whole plan and everything built from it: no em dash and no en dash anywhere (CLAUDE.md). Short,
plain sentences in user-facing copy.

---

## 0. Decisions (owner approves or vetoes line by line)

| # | Decision | Why, in one line |
|---|---|---|
| D-01 | One community system for the network: one family of tables (`cm_*`), one moderation spine, one set of rules, three surfaces. | One passport already means one identity; two systems would mean two rulebooks and two queues for one volunteer team. |
| D-02 | Each space lives on the site of its topic, at one URL: K-pop spaces only on kpopquiz.org, anime spaces only on bunnyverse.org/anime, cross-fandom spaces only on bunnyverse.org. The hub lists both worlds and links out. | Rulebook 1 (one URL per cluster) and 15 (no anime on kpopquiz.org); the hub never re-hosts a kpop chat. |
| D-03 | We evolve the existing kpopquiz.org/community (live with the production flags, noindex) and its anime twin, we do not build a second community. bunnyverse.org/community is new. | `app/(site)/community/page.tsx` and the nav entries already exist; a second "community" would split fans and URLs. |
| D-04 | A space is one row of `groups` (a K-pop group or an anime series, both live in `groups` with `site_id`) or a Lounge. Only the owner creates spaces. | Matches the brief; `groups.site_id` (multisite/002a) gives both worlds one key; no user-created ghost spaces. |
| D-05 | A space starts with exactly two rooms: a Posts board and one live chat (#general). More chat rooms open only past an activity threshold. Event rooms are time-boxed (comeback week, episode night). Each site has one hidden mod room. | With 31 quiz comments ever, every extra room divides a tiny crowd. Discord-style channel sprawl is the first cause of dead servers. |
| D-06 | The default tab of a space is decided by data: Posts until #general has 50+ messages a day for 7 days, then Chat. | In a small community async posts look alive longer than a chat whose last line is 6 hours old. |
| D-07 | Launch set: kpopquiz.org K-pop Lounge + BTS (ARMY) + Stray Kids (STAY); OtakuQuiz Anime Lounge only; the hub ships its directory and keeps the Bunnyverse Lounge "planned" behind the unlock rule. A space opens only with 2 trained volunteer moderators besides the owner. | BTS (12,950 plays) and Stray Kids (12,726) are twice the next fandom (BLACKPINK 6,680); the capacity formula (D-08) allows 2 fandom spaces per site at zero posters. |
| D-08 | Unlock rule = Demand (votes) + Traffic (plays) + Supply (2 mods) + Capacity (open fandom spaces < 2 + floor(weekly active posters / 25)). The owner clicks Open when all four are green. | Data-driven, explainable, and it refuses to open a 4th room while 3 are quiet. |
| D-09 | Rest rule: 2 consecutive quiet 28-day windows (under 40 messages + posts + comments, or under 6 distinct posters) propose "Rest" to the owner. A resting space is read-only and never deleted. | No ghost towns, no lost history, a clear way back (reopen at 60% of the vote threshold). |
| D-10 | Roles: Owner, Global admin, Space admin, Moderator (30-day probation), Trusted member (earned, automatic), Member, New member, Guest. Staff are real people, 18+, TOTP on. Team accounts can never join, post, react, vote, report or hold a role. | Owner rule on Team accounts; staff accounts are the high-value target for takeover. |
| D-11 | Community minimum age 15 on all three sites. Neutral "month and year of birth" question asked once, at the first join. Bands: under 13, 13-14, 15-17, 18+. Under 15 cannot join. 15-17 can do everything a member does except hold a staff role or have a post indexed. | France: 15 is the age of digital consent (art. 45 LIL, CNIL); kpopquiz.org terms already say 15; FTC neutral age screen pattern; DSA art. 28 guidelines. |
| D-12 | No DMs, no private group chats, no image uploads, no link previews at launch. | Minors' safety (private contact is where grooming happens), moderation cost, image rights (owner rule), SSRF risk. Revisit criteria in 8.12. |
| D-13 | Chat is members-only (sign in, then one-click join). Boards are publicly readable. Nothing is indexable except featured posts that pass a quality bar and whose adult author opted in. | Chat holds minors' words and is ephemeral; posts are the only UGC worth a search result (rulebook 9.2 reasons in section 10). |
| D-14 | Realtime: private Supabase Broadcast topics, sent by the server after the database write (the Live mode pattern), per-channel sequence numbers for gap fill, polling fallback. No Postgres Changes, no presence, no typing indicator at launch. | Proven in this repo (`lib/live/server.ts`, LIVE-LOAD.md: 0.02% to 0.26% loss, all recovered). Supabase says Postgres Changes authorises every event per subscriber on one thread. |
| D-15 | Every write goes through an API route (TypeScript filters) then a service-role SECURITY DEFINER RPC (permissions, sanctions, slow mode, rate limits). Clients get read policies only. The audit log is append-only. | The repo convention (`lib/verse/moderation.ts`, v12 community routes) and the only way a filter cannot be bypassed with the anon key. |
| D-16 | Filters: the 175 curated `verse_banned_terms` plus new categories mapped from the owner rules (private life, sasaeng, sexual content about idols, contact details, self-harm care, spam). Private-life and sasaeng terms fire only near an idol or character name of the space. Contact details are blocked for everyone. | Precision: "dating sim" or "hotel" alone are fine; "flight" next to a member name is not. Contact details are how adults move minors off-platform. |
| D-17 | Reactions in chat: our own 6 drawn icons (Love, Haha, Shook, Crying, Fire, Cheer). Posts and comments: a heart only. | One-dimensional sorting signal on posts, expression in chat, no emoji-font differences, no custom uploads. |
| D-18 | Comment nesting: 3 visible levels; deeper replies attach to level 3 with "replying to @name". | Readable on a 390 px phone; the 10-level v12 tree is hard to follow on mobile. |
| D-19 | Anime spoilers: a post declares "spoilers up to arc N" from the `arcs` table; the reader's progress comes from `series_progress`; inline double-bar spoiler tags in chat; event rooms can be spoiler rooms. | Reuses data that exists (multisite/011, 015) instead of a new spoiler system. |
| D-20 | Notifications reuse `creator_notifications` and its preference gate, with a new `community` category. Email: weekly digest (opt-in, off by default) and moderation notices. No push at launch. | One notification spine (VERSE-MASTER-VISION 9); DSA art. 28 guidelines ask for push off by default for minors. |
| D-21 | No XP, level, streak or leaderboard for community activity. Role flair only. An optional "Founding member" badge (joined a space in its first 30 days). | Owner rule (no recompute) and XP-for-messages breeds spam. |
| D-22 | DSA posture: notice form open to anyone (art. 16), a statement of reasons for every restriction (art. 17), appeals for 6 months decided by a different human (art. 20 style), repeat-misuse handling (art. 23 style), a monthly transparency block. | Art. 16 and 17 bind every hosting service; art. 20 to 28 do not bind a micro enterprise (art. 19) but we follow them because minors use the site. |
| D-23 | Retention: chat 12 months rolling, author-deleted text wiped at once, moderator-hidden text kept 6 months (the appeal window) then wiped, audit log 24 months. | Data minimisation with enough evidence for appeals. |
| D-24 | Flags: `NET_COMMUNITY` (+ `NEXT_PUBLIC_NET_COMMUNITY`), `NET_COMMUNITY_CHAT`, `NET_COMMUNITY_EMAIL`, `NET_COMMUNITY_INDEXING`, set per Vercel project (kpopquiz, otakuquiz, fandomverse). All off = today's bytes. | The repo's flag contract (`docs/o1/contracts/flags-env.md`, `O1_FLAGS`). |
| D-25 | SQL in `docs/pending-migrations/community/` (C01 to C07 + launch rows), additive, one DO block per file, Verify lines, rollback files, owner-run after a backup. | Repo law (CLAUDE.md, pending-migrations/README.md). |
| D-26 | The owner console lives in today's admin (`kpopquiz.org/admin/community`, `requireAdmin` at aal2) and moves with ADMIN-2. Volunteer staff tools live inside the community UI, gated by database roles and aal2. | `lib/admin/guard.ts` grants only `ADMIN_USER_IDS`; volunteers must never be in that list. |
| D-27 | What stays of today's /community: the daily debate, fan debates, score challenges and the labelled Team strip. What goes: the Thread and Blog composer (replaced by space posts). Existing community threads and blogs are imported into their space with 301s. | One URL per post; nothing a fan wrote is lost. |
| D-28 | Discord stays as it is (the staff voice room and the existing server). No bridge. | A bridge doubles moderation and leaks minors' messages to a third party. |
| D-29 | Cold start without faking: few rooms, scheduled events (office hours, Friday quiz night with the Live mode), daily threads labelled "Automatic", "share my score" from every quiz result, mods reply to every first post, honest empty states, real numbers with floors. | The owner rule against fake activity, and the only levers that work at 560 profiles. |
| D-30 | English-first spaces; messages in other languages allowed; filters cover EN, FR, ES, ID, PT and KO (Hangul and romanised). Language rooms open by threshold later. | Moderators must read what they moderate. |
| D-31 | One GIF provider at a time behind one adapter, `lib/community/gifs/` (`provider.ts` interface, `providers/klipy.ts`, `providers/fixture.ts`). The server env var `NET_COMMUNITY_GIF_PROVIDER` picks it: `klipy` (production) or `fixture` (dev, CI, e2e; serves files from `e2e/fixtures/gifs/`). Any other value or unset = the feature acts as off. | Tenor's API closed to outside developers (sign-ups stopped 13 Jan 2026, API shut 30 Jun 2026). KLIPY is free, has a server-side key, a strictest rating, its own term blocklist and ads that are opt-in. GIPHY is not built: its own best practices require every API call and media load to come from the browser, forbid proxying and caching, and its production key costs a fee. That breaks D-15 (every write path through our filter) and 17.1 D-33 (no viewer IP to a third party). |
| D-32 | Search, trending and every media byte go through our server. The browser never calls the provider and never loads a provider URL. The key `KLIPY_API_KEY` exists only as a server env var. | The key cannot leak, our filter (9.2) runs on every query and result, and one place logs and limits. |
| D-33 | Media is proxied through our own origin (`/api/community/gifs/m/...`): the route fetches from the provider's CDN server side, forwards no header of the viewer, and streams the bytes. The viewer's IP never reaches the provider. Condition: KLIPY confirms in writing that server-side calls, media proxying and the caching of 17.4 are allowed (owner click K-G2). Until that answer is filed, `NET_COMMUNITY_GIFS` stays off. If KLIPY refuses proxying, GIFs do not ship: we never load provider media directly (the sites have no consent banner for third-party media). | LG Munich I, 20 Jan 2022 (3 O 17493/20): passing a visitor's IP to Google by loading Google Fonts without consent breached the GDPR, 100 EUR damages. A GIF CDN is the same pattern, on a site used by minors. |
| D-34 | Content safety stacks four layers: (1) the provider's strictest rating, `g`, on every call and as the platform rating in the KLIPY panel; (2) our filter engine (9.2) on the normalised query; (3) the same engine on each result's title and tags, dropping hits; (4) our blocklist `cm_gif_blocks` (blocked GIF ids and blocked search words). Ads stay off: the "Advertisements" toggle is left off when the key is created. | The community is 15+ with minors in it (D-11). Provider ratings miss things; our R2, R3 and R4 proximity rules catch "{member} dating" style searches that a G rating does not. Ads in results would put third-party ad networks in front of minors. |
| D-35 | Where GIFs are allowed: chat messages and chat replies (1 GIF, with or without text), comments and comment replies (1 GIF, with or without text), posts (at most 3 GIF blocks, top level only). Nowhere else: not in the mod rooms (kind `mod`), not in the public notice form, not in profile cards, space welcome lines, rules, events, appeals or reports. A GIF-only message counts for slow mode and rate limits exactly like any message. | One GIF per item keeps chat readable on a 390 px phone; 3 per post stops GIF-wall posts; mod rooms and legal forms stay plain text. |
| D-36 | Tiers: Member, Trusted and staff can post GIFs. New members cannot (the same 72 hours and 5 visible messages or comments of 6.1, the rule links follow in 6.3). Probation moderators can post GIFs as members do. | GIF floods are a raid tool; the new-member window already blocks links for the same reason. |
| D-37 | A GIF renders as a muted, looping, inline video (mp4, webm when the provider has it) over a still poster, in a box with the GIF's aspect ratio reserved before load (no layout shift). It plays by itself only when all hold: the Settings switch "Play GIFs automatically" is on (default on), the device does not ask for reduced motion, data saver is off, and the tile is at least half visible; at most 3 GIFs play at once in a list. Otherwise it shows the still and a play button. Emails and notifications never carry a GIF: text only, "sent a GIF". | WCAG 2.2.2 (pause, stop, hide) and 2.3.3, `prefers-reduced-motion`, data cost on phones, and CLS 0.05 (11.16). |
| D-38 | Staff (moderator and above, not probation) can "Block this GIF everywhere": the GIF id goes into `cm_gif_blocks`, every message, comment and post block that carries it becomes the tombstone "GIF removed" on the three sites, nobody can send it again, the provider is told through its report endpoint, and each affected author gets one statement of reasons (art. 17). | One bad GIF can be pasted in 10 rooms; removing it one by one is slow and leaves copies. The DSA asks a statement of reasons for every removal of a fan's content, automated or not. |
| D-39 | Flag `NET_COMMUNITY_GIFS` (server, per Vercel project). No public twin: the GIF button lives inside client islands that already read `/api/community/me`, which says `gifs.on` and `gifs.can`; the picker is a lazy chunk loaded only on the first tap. | No `NEXT_PUBLIC_` flag means flags off keeps today's bytes and the decision stays server side. |

Owner decisions this plan cannot take for him are in section 15 (six questions).

---

## 1. What exists today (repo audit, main f570abc)

All paths are under `apps/quiz/src/` unless they start with `docs/` or `supabase/`.

| Area | What exists | Where | What the community does with it |
|---|---|---|---|
| Site registry | Three sites: kpop (kpopquiz.org), anime (bunnyverse.org/anime, OtakuQuiz), hub (bunnyverse.org). `features.community` is on for kpop and anime; the hub route map has no /community. | `lib/site/registry.ts` (`REGISTRY`, `hubRouteAllow`) | Add `/community`, `/community/**` to the hub map behind `NET_COMMUNITY`. Read vocabulary (group/series, member/character) from `SITE.vocabulary`. |
| Flags | `flagOn()`, the frozen list `O1_FLAGS`, the doc table checked by `contract.test.ts`. | `lib/site/registry.ts`, `docs/o1/contracts/flags-env.md` | New flags join both (section 11.11). |
| One database, one identity | One Supabase project for the 3 sites; `profiles` is the identity; `world_memberships` holds one stamp per site; `ensure_membership(site, via)` creates a stamp. | `docs/pending-migrations/multisite/003-memberships.sql` | Joining an anime or hub space calls `ensure_membership` first. |
| Sessions across sites | kpopquiz.org has its own session cookie; the hub and /anime share one (same origin). Cross-site moves use the passport jump (ticket + PKCE, `PASSPORT_JUMP`). Unconfirmed emails and `profiles.banned_at` are refused at issue time. | `docs/o1/contracts/cookies.md`, `app/(site)/auth/passport/out/route.ts` | Every cross-site community link is a passport link (`NetLink`). |
| Platform ban | `profiles.banned_at`; the auth callback refuses a banned account. | `supabase/migrations/008_banned_at.sql`, `app/(site)/auth/callback/route.ts`, `app/api/admin/user/[id]/ban/route.ts` | Stays the "platform ban" (owner only). Community sanctions are a separate, lighter layer. |
| Follows | kpop: `follows` (+ trigger counts, notification). Other worlds: `world_follows` per site. Team accounts refused. | `app/api/follow/route.ts`, `multisite/004-passport-prefs.sql` | The profile card's Follow button calls the existing route. |
| Team accounts | 9 editorial accounts in `editorial_accounts`, `is_editorial(uid)` in SQL, `isEditorialUser()` in TS, renamed to Team handles (L31). The P8 write routes refuse them. | `lib/editorial/accounts.ts`, `docs/pending-migrations/v12-g9-editorial-accounts.sql`, `multisite/launch/L31-l1-team-handles.sql` | Every `cm_*` write RPC calls `is_editorial(p_user)` and refuses. |
| Today's /community | A merged feed of threads, blogs, fan debates, score challenges and Team posts, the daily debate, a rail. Noindex, out of the sitemap. Anime twin is TWINS row 23. | `app/(site)/community/page.tsx`, `app/(site)/community/[kind]/[id]/page.tsx`, `app/sites/[site]/(anime)/community/**`, `components/community/ux-v1/*`, `lib/ux-v1/p8/*` | Becomes the community home (section 3). The Thread and Blog composer is retired; debates, challenges, daily debate and Team strip stay. |
| v12 community posts | Threads and blogs with `origin = 'community'`, one photo each (nsfwjs check), 3 reports hide, 175 banned terms (en, fr, es, id, ko), comments 10 levels deep, notifications `community_reply` and `community_comment`. | `docs/design/growth-v12/run/COMMUNITY-POSTS.md`, `COMMUNITY-COMMENTS.md`, `COMMUNITY-NOTIFICATIONS.md`, `docs/pending-migrations/v12-community-*.sql`, `lib/verse/banned-match.ts` | Reuse the banned-term list and its matcher, the 3-report idea, the notification grouping. Import the posts (C08). Photo uploads are not carried over (D-12). |
| Verse (earlier concept) | A wiki and community per fandom: `verse_spaces`, `space_members` (member, contributor, curator, space_admin), `verse_threads`, `verse_discussions`, `verse_essays` (curated essays), `verse_essay_series`, `verse_profile_shelf`, `verse_flags`, `verse_banned_terms`. Hidden: `VERSE_PUBLIC` off, only `bts` in `LIVE_SPACES`. Doctrine: "no space without curators", living-persons policy enforced by schema, role decay. | `docs/VERSE-MASTER-VISION.md`, `lib/verse/visibility.ts`, `supabase/migrations/125, 132 to 135, 142 to 144` | We keep its doctrine (curators first, schema-level safety, role decay) and its term list. We do not reuse its tables: they key on K-pop `group_id` semantics, carry Verse gates and legacy rows (`retiredVerseRow`). |
| Realtime | Live mode: private Broadcast topics `live:<room>`, sent by the server over the REST endpoint with the service key, receive-only policy on `realtime.messages`, a state route as fallback, a load test at 250 connections. | `lib/live/server.ts` (`broadcastState`), `components/live/client.ts`, `docs/pending-migrations/v12-g4-live.sql`, `docs/design/growth-v12/run/checks/live-load/LIVE-LOAD.md` | Same pattern for chat (section 11.5). The send helper is generalised into a new module, Live code untouched. |
| Notifications | `creator_notifications` (site_id, group_key, sources), the BEFORE INSERT gate `gate_notification_prefs()` mapping types to categories, `notification_prefs` (categories, email columns). The live type list is guarded by md5 in later files. | `supabase/migrations/122_notification_foundation.sql`, `docs/pending-migrations/quiz-corrections-schema.sql`, `v11-p10-email-prefs.sql` | Widen the type list and the gate in C06, reading the live definitions first. |
| Email | Resend, double opt-in reminders, HMAC unsubscribe, no tracking. | `multisite/launch/L27-l1-daily-reminders.sql`, `lib/daily-reminders.ts`, `lib/passport/email/*` | Same sender and unsubscribe pattern for the digest and moderation notices. |
| Admin | One guard `requireAdmin()` (verified session, `ADMIN_USER_IDS`, aal2 TOTP). ADMIN-2 (single admin on the hub at a secret path, `admin_actions` log) is planned, not built. | `lib/admin/guard.ts`, `docs/o1/admin/PLAN-ADMIN-2.md` | Owner console at `/admin/community` on the current admin build. Volunteers never enter `ADMIN_USER_IDS`. |
| Moderation today | `reports` (294 quiz reports; reasons wrong_answers, spam, inappropriate, duplicate, other), `/admin/community-reports` restore list, `verse_flags`, `spoiler_reports` (3 reporters cover a quiz for 7 days). | `supabase/migrations/001_schema.sql`, `app/(site)/admin/community-reports/*`, `multisite/015-spoilers.sql` | New `cm_reports` with community reasons; quiz reports untouched. Lesson kept from 015: no composite primary key on a table with two foreign keys (PostgREST PGRST201), so every `cm_*` join table has a surrogate `id`. |
| Anime data | `series`, `arcs` (ord), `episodes` (aired_on), `series_progress` (user arc_ord), `characters`. | `multisite/011-anime-series.sql` | Spoiler line, episode rooms, character names for the proximity filter. |
| Hub home | A "Community" band (daily debate + top fans) and a Community tab that points at it. "The Burrow" is the daily games page (/daily), not a community. | `components/hub/home/home-community.tsx`, `home-nav.tsx`, `app/sites/[site]/(hub)/burrow/page.tsx` | The tab points at /community when the flag is on. The Burrow result screen gets a "Talk about today's game" link to the Lounge (spoiler-safe). |
| Navigation | "Community" in the kpop sidebar and mobile tab bar, in the hub tabs. | `lib/ux-v1/a0/nav.ts` | Unchanged targets; a mention dot is added. |
| Twins rule | Every anime page is a twin of its kpop page and imports the shared components (rule 18), machine-checked. | `docs/o1/contracts/TWINS.md`, `twins.json`, `scripts/o1/twins-codemod.mjs` | New community routes get twin rows; no forked components. |
| Terms and age | kpopquiz.org: "at least 15 years old" (terms), privacy "not directed at children under 15" (test-locked). OtakuQuiz: "at least 13". | `app/(site)/terms/page.tsx`, `app/(site)/privacy/privacy-controller.test.ts`, `app/sites/[site]/terms/page.tsx` | Community is 15+ everywhere (D-11). The 15 vs 13 mismatch under one passport is owner question O-1. |
| Infra facts | Supabase Pro, daily backups, no PITR, **spend cap enabled** (as recorded on 2026-09-22; the owner confirms). Vercel region dub1. Crons in `vercel.json`. | `docs/design/ux-dashboard-v1/DECISIONS-LOG.md` (2026-09-22), `apps/quiz/vercel.json` | With the spend cap on, Realtime is capped at 500 concurrent connections (section 11.5). |
| Discord | A "Kpop Quiz" server with 88 bias roles, onboarding and AutoMod. | `docs/discord-integration-spec.md` | First pool for moderator recruitment; staff voice room. |
| Media risk | A written brief against fan uploads (copyright, CSAM, likeness, EXIF). | `docs/W5.4-fan-upload-media-risk-brief.md` | Basis of D-12. |

Not in this clone: `docs/strategy/` (the rulebook cites `docs/strategy/2026-10-MULTI-NICHE.md`; `.gitignore` line 100 explains strategy docs lived outside git). The worker reads them in the owner's main folder if present; nothing here depends on them.

## 2. Constraints

### 2.1 The real data (prod, 2026-11-23)

| Signal | Value | What it means for the design |
|---|---|---|
| Profiles | 560 total, 209 created in the last 30 days | 37% of accounts are a month old: onboarding quality matters more than power features. |
| Quiz comments | 31 ever, 7 in 30 days, 1 reply ever | Fans do not talk on the site today. A chat will not fill itself; we need reasons to talk (events, score shares, daily threads). |
| Follows | 84 | The social graph is nearly empty: no feed based on follows; spaces are the graph. |
| Quiz reports | 294 | Fans do report (10 reports per comment). Report reasons must be precise, and reporter reliability must count, or the queue drowns the volunteers. |
| Groups | 154 K-pop + 50 anime series in `groups` | 204 possible spaces. Opening even 20 would create 20 ghost towns. |
| Plays by group | General K-pop 20,358; BTS 12,950; Stray Kids 12,726; BLACKPINK 6,680; ILLIT 6,418; ENHYPEN 4,745; SEVENTEEN 4,348; NewJeans 3,233; TWICE 3,126; aespa 2,445; LE SSERAFIM 2,384; ATEEZ 2,198; IVE 2,148; TXT 1,692; KATSEYE 1,645 | Two fandoms stand clear of the rest. The generalist Lounge has the biggest audience. |
| Age | No birth date or age field anywhere | We must ask, once, and store as little as possible. |

Participation inequality is the planning model: in open communities about 90% read, 9% contribute a little and 1% create most
content (Nielsen Norman Group). On a few hundred monthly actives that is single-digit regular creators. A sober funnel for the
first month: ~200 new accounts, ~35% see a community entry, ~15% of those join, ~40% of joiners post once: about 4 new
posters from sign-ups alone. The rest must come from existing players (the quiz result screen), the Discord server and
personal invitations. Targets in section 13 follow from this.

### 2.2 The law (summary; details and links in section 16)

| Topic | What applies | Design consequence |
|---|---|---|
| EU DSA, hosting service (art. 11 to 18) | Points of contact (11, 12), terms that describe moderation (14), a notice and action mechanism open to anyone (16), a statement of reasons to every user whose content or account is restricted (17), notify authorities of threats to life (18). These bind every hosting provider, micro included. | Public notice form (`/community/report`), statement of reasons on every action, P0 protocol for threats. |
| EU DSA, online platform (art. 20 to 28) | Art. 19: Section 3 does not apply to micro or small enterprises (except 24(3)). The operator is an "entrepreneur individuel": a micro enterprise. Art. 28 guidelines (14 July 2025): private-by-default for minors, no contact from strangers, push and streaks off by default, better reporting. | Not binding, followed anyway: appeals for 6 months, no DMs, no streaks, push off, teen-safe profile cards. |
| France, age | Art. 45 Loi Informatique et Libertés sets 15 as the age of consent for information society services (CNIL Recommendation 4). The 2023 "digital majority" law (parental consent under 15 for social networks) required an implementing decree and has not been applied (to confirm with counsel). The 2026 ban of social networks under 15 was voted on 21 July 2026 and its article 1 was struck down by the Conseil constitutionnel on 14 August 2026 (decision 2026-911 DC): too broad, no safeguards for age verification. | 15+ for the community: no parental-consent machinery, no ID checks, a rule that survives either law. Self-declaration with a neutral design is proportionate for a text-only, moderated, no-DM community. |
| US, COPPA | Under 13: notice and verifiable parental consent, or block. A neutral age screen (month and year, every year available, no hint) is acceptable; a cookie to stop the back button is recommended; actual knowledge of under 13 triggers COPPA. | Neutral month and year question, once, server-locked; under 13 ends in the account deletion path (owner question O-2). |
| UK, Online Safety Act | User-to-user services with UK users must assess illegal-content risk and, where children are likely to access, children's risk (first by 24 July 2025); Protection of Children Codes in force since 25 July 2025: moderation, reporting and complaints, safer settings for children. | The owner writes a short risk assessment before launch (owner click K-06); the no-DM, text-only, members-only-chat design keeps the risk low. |
| EU GDPR, third-party media | LG Munich I, 20 Jan 2022 (3 O 17493/20): passing a visitor's IP address to a third party by loading its resources (Google Fonts) without consent breached the GDPR (100 EUR damages). A GIF CDN is the same pattern. | GIF media through our own origin, never from the provider (D-33, section 17). |

### 2.3 Patterns borrowed, and patterns refused

| Pattern | Seen at | Here |
|---|---|---|
| Account-age and membership-time gates before chatting; rules screening on join | Discord verification levels and membership screening (section 16) | 10-minute account age, 72-hour new-member tier, rules step in onboarding |
| Slow mode per channel | Discord slowmode (section 16) | 7 values up to 15 minutes, auto slow mode on raids |
| Keyword filters run before a message posts | Discord AutoMod, the existing Kpop Quiz server (`docs/discord-integration-spec.md`) | the filter engine, with idol-name proximity |
| Daily discussion threads, post flair, mod-only announcement posts, public rules with codes | large forums (general product knowledge; reddit.com was not opened for this plan) | daily thread "Automatic", flairs, Meta posts, R1 to R10 |
| One fandom, one official home, strict artist-privacy rules, a named youth-protection contact | Weverse (section 16) | owner-created spaces, R2 and R3, the owner as the named contact |
| Long posts with tags inside a fandom | blog platforms (general knowledge) | Blog flair, the restricted editor, featured posts |
| Anyone can create a community | Amino-style apps (general knowledge) | refused: hundreds of empty rooms and unmoderated corners where minors meet strangers |
| Online counters and typing dots | most chat apps | refused at launch: they advertise emptiness and cost connections |

---

## 3. Information architecture

### 3.1 Three surfaces, one system

```
bunnyverse.org/community            THE HUB: both worlds, your spaces everywhere, the Bunnyverse Lounge (planned)
 ├─ links to kpopquiz.org/community/...      (K-pop spaces: canonical on kpopquiz.org, passport jump)
 └─ links to bunnyverse.org/anime/community/... (anime spaces: same origin, same session)

kpopquiz.org/community              K-POP ONLY: K-pop Lounge + fandom spaces (BTS, Stray Kids at launch)
bunnyverse.org/anime/community      ANIME ONLY: Anime Lounge (+ series spaces when they unlock)
```

- kpopquiz.org never shows an anime space, an anime post or the Bunnyverse Lounge's content (rulebook 15; P5 of
  `docs/o1/PLAN-LANCEMENT.md`). It shows exactly one contextual card at the bottom of its community home: "Bunnyverse
  Lounge: one room for every fandom on the network" (a link, no preview), only once that Lounge is open.
- OtakuQuiz never shows a K-pop space or post. Same single contextual card.
- The hub shows cards for spaces of both worlds (name, colour initials, real counts above floors, last activity) and
  featured posts of both worlds as cards with a site label ("on kpopquiz.org"). Every card links to the canonical URL on its
  site. The hub hosts only `site_id = 'hub'` spaces (the Bunnyverse Lounge).

### 3.2 URL map

`{space}` is the space slug: the group slug for a fandom space (`groups.slug` is unique network-wide: `on conflict (slug)` in
`multisite/launch/L04-K1-series.sql`), `lounge` for a Lounge. `{channel}` is a channel slug inside the space.

| URL (kpopquiz.org; the same paths under bunnyverse.org/anime) | Screen | Robots |
|---|---|---|
| `/community` | Community home of the site | noindex, follow |
| `/community/{space}` | Space overview: welcome, pinned, latest posts, chat preview | noindex, follow |
| `/community/{space}/posts` | Board (sort New, Hot, Top) and flair filter | noindex, follow |
| `/community/{space}/p/{id}-{slug}` | A post with its comments | noindex unless featured and eligible (section 10) |
| `/community/{space}/write` | Post editor (also `?edit={id}`) | noindex, nofollow |
| `/community/{space}/chat` | opens #general (canonical URL `/community/{space}/chat/general`) | noindex, nofollow, members only |
| `/community/{space}/chat/{channel}` | Any chat room, event room, mod room | noindex, nofollow, members only |
| `/community/{space}/about` | Space rules, moderators, opened date, real counts | noindex, follow |
| `/community/{space}/mod` | Staff: queue, members, log, settings (tabs) | noindex, nofollow, staff only (404 otherwise) |
| `/community/requests` | Request a space, vote | noindex, follow |
| `/community/rules` | Network rules, enforcement ladder, monthly transparency | indexable (a trust page, rulebook 12) |
| `/community/welcome` | Onboarding (rules, age, look, spaces, notifications) | noindex, nofollow |
| `/community/notices/{id}` | A moderation notice (statement of reasons) and its appeal | noindex, nofollow, owner of the notice only |
| `/community/apply` | Moderator application | noindex, follow |
| `/community/report` | Public notice form (works signed out; DSA art. 16) | noindex, follow |
| `/community/thread/{id}`, `/community/blog/{id}` | Legacy: 301 to the imported post; 410 when the legacy row was removed | |
| `/community/debate/{id}`, `/community/challenge/{id}` | Legacy pages, unchanged | as today |
| bunnyverse.org `/community` | Hub community home (both worlds) | noindex, follow |
| bunnyverse.org `/community/lounge/**` | Bunnyverse Lounge, same sub-paths as a space | as above |
| bunnyverse.org `/community/requests`, `/rules`, `/welcome`, `/notices/{id}`, `/report` | Hub copies of the shared pages | as above |
| `/settings` (each site) | New "Community" section: notifications, digest, blocked fans, leave all spaces, age (read-only "declared on ...") | noindex (existing) |
| `/u/{username}` (each site) | New "Spaces" row: joined spaces of that site and staff flair | existing rules |

Routing detail for the worker: today's `community/[kind]/[id]` folder becomes `community/[space]/[[...rest]]` (Next.js forbids
two different dynamic names at one level). The page dispatches: `thread|blog` = legacy redirect, `debate|challenge` = the
legacy page as today, anything else = a space. Reserved slugs (a check in the create-space RPC, and a unit test against all 204
group slugs): `lounge, requests, rules, welcome, notices, apply, report, thread, blog, debate, challenge, write, mod,
settings, search, new, p, chat, posts, about, admin, api`.

### 3.3 Entry points

| Where | What the fan sees | Condition |
|---|---|---|
| Nav "Community" (kpop sidebar and tab bar, anime twin, hub tab) | Goes to `/community`; a small dot when there is an unread mention or reply | dot only for unread `community` notifications |
| Quiz results screen | "Talk about it with STAY" (or "in the K-pop Lounge") and "Share my score" (opens the chat composer with a verified result card) | the quiz's group has an open space, else the site Lounge; never shown to Team accounts |
| Quiz comments block | One line under the comments: "Longer chat? Join the STAY space" | open space for the group |
| Group hub `/{group}-quiz` and anime series page | A "Fan space" card (name, real member count if 10+, "Open") or a "Ask for a STAY space" card with the real vote progress | open space, or the group is in the request board |
| Hub home | The Community band gets a third card "Spaces" (your spaces or the 3 open ones) and its tab points at /community | `NET_COMMUNITY` on the hub |
| Daily games (the Burrow) result | "Talk about today's Kpopdle in the K-pop Lounge" linking to the daily thread, spoilers tagged | Lounge open |
| Passport `/me` and `/u/{username}` | "Spaces" row | joined at least one |
| Bell | New community notification types (8.9) | |

### 3.4 One identity across the three surfaces

- The fan is the same `profiles` row everywhere: one handle, one avatar (passport avatar kinds), one display name.
- `cm_profiles` (one row per person, network-wide) holds the rules acceptance, the age band, the community-wide sanction
  state and the community preferences. Onboarding happens once, on whichever site the fan first joins a space.
- A space of site X requires the fan's stamp on site X: kpop stamps exist for every profile (backfill); anime and hub
  stamps are created by `ensure_membership(site, 'play')` inside the join route.
- The level chip on a profile card is the site level of that site (per-site XP stays per site, rulebook 16).
- Blocks and mutes are network-wide (a fan blocked on kpopquiz.org stays blocked on OtakuQuiz).

| Shared network-wide | Per site | Per space |
|---|---|---|
| Handle, avatar, display name, passport badges | Site level and XP, follows (kpop `follows`, others `world_follows`) | Membership, role (member, moderator, space admin), trusted status |
| Rules acceptance (versioned), age band | Notifications rows (the bell of each site shows its own; the hub home sums unread across sites) | Mutes and bans of that space |
| Blocks and mutes of other fans | Link allowlist additions (a shared base list) | Channels, pins, slow mode, the 3 space rules |
| Community-wide mute or ban, platform ban | Request board and capacity count | Moderation queue, audit log |
| Global staff roles | Transparency numbers | Featured posts |

---

## 4. The unit model

```
Site (kpop | anime | hub)
 └─ Space (fandom space = one groups row, or a Lounge)           created by the owner only
     ├─ Board "Posts"            threaded, async, public read     posts > comments (3 levels) > hearts; polls inside posts
     ├─ Chat "#general"          real time, members only          messages > reply quotes, reactions, pins
     ├─ Event room (optional)    real time, time-boxed            opens and closes on dates (comeback week, episode night)
     ├─ Extra chat room          real time, by threshold          e.g. #quiz-talk, #episodes, #comebacks
     └─ Mod room (one per site)  real time, staff only            hidden from members, logged like any room
```

### 4.1 Channel kinds

| Kind | What | Who reads | Who writes | Limits |
|---|---|---|---|---|
| `board` | The Posts board of the space. Exactly one per space. | everyone (guests too) | members (posts), members (comments) | flair required; see 8.4 |
| `chat` | A live room | joined members | joined members (or `min_write_role`) | 1,000 characters, 12 lines; slow mode |
| `event` | A chat room with `starts_at` and `ends_at` (max 7 days). Read-only after the end, archived 7 days later. | joined members | joined members | spoiler room option |
| `announcements` | Not a channel: board posts with the Meta flair, mods only, can be pinned. | | | 3 pins per board |
| `mod` | Staff room (one per site, attached to the site Lounge) | staff of any space of the site | staff | logged, retained like chat |

Why no #introductions, #fan-art or #quiz-talk at launch: introductions are a first message in #general (the composer
suggests one; it is never auto-posted). Fan art needs image uploads (D-12). Quiz talk happens through quiz cards in #general and
the "Quiz talk" flair on the board; a #quiz-talk room opens by threshold.

### 4.2 Defaults per space type

| Space | Board flairs | Chat rooms at launch | Extra rooms (threshold) |
|---|---|---|---|
| K-pop fandom space (e.g. STAY) | Discussion, Blog, Analysis, Question, Quiz talk, Comeback, Fan project (online only), Meta (mods) | #general | #comebacks, #quiz-talk |
| Anime series space (e.g. One Piece) | Discussion, Blog, Theory, Question, Quiz talk, Episode, Manga, Meta | #general | #episodes (spoiler room), #quiz-talk |
| K-pop Lounge (kpopquiz.org, group General K-pop) | Discussion, Blog, Recommendation, Question, Quiz talk, Daily thread (system), Meta | #general | #new-fans, #quiz-talk |
| Anime Lounge (OtakuQuiz, group Anime Mix) | Discussion, Blog, Recommendation, Question, Quiz talk, Daily thread (system), Meta | #general | #seasonal, #quiz-talk |
| Bunnyverse Lounge (hub, no group) | Discussion, Recommendation, Crossover, Question, Meta | #general | none |

Extra room threshold (all must hold, measured on the last 14 days): #general averages 200+ visible messages a day, 25+
distinct posters a day, and the space admin asks. Discord's own guidance is the same idea in other words: split when a room is
too busy to follow, never before. Event rooms need no threshold (time-boxed), at most 1 open per space.

### 4.3 Global spaces

- **K-pop Lounge** (`kpopquiz.org/community/lounge`): the generalist room; it uses the `general-kpop` group row so quiz cards
  of General K-pop quizzes belong there. It hosts the daily thread "Quiz of the day" and links the daily debate.
- **Anime Lounge** (`bunnyverse.org/anime/community/lounge`): same on OtakuQuiz with `anime-mix`.
- **Bunnyverse Lounge** (`bunnyverse.org/community/lounge`): cross-fandom, built in this lot, status `planned`. Opens when
  each site Lounge has 40+ weekly active posters for 2 weeks in a row, or 50 hub votes and 2 moderators (section 5).
- Lounges never rest (section 5.3) and do not count in the capacity formula.

### 4.4 The daily thread (system, labelled)

Every day at 00:20 UTC (after `ensure-daily-quiz` at 00:05) the community cron posts one board post per open Lounge:
"Quiz of the day, {date}: talk about it here", with the quiz card and a reminder to tag answers as spoilers. Author kind
`system`, shown as "Daily thread · Automatic", never a person, never a Team account, never a fake fan. If the quiz of the day
is missing, no thread is posted.

---

## 5. Launch set, unlock and rest rules

### 5.1 Launch set

| Site | Space | Why | Opens only if |
|---|---|---|---|
| kpopquiz.org | K-pop Lounge | Largest audience (General K-pop 20,358 plays); the room every new fan can enter | owner + 1 trained moderator |
| kpopquiz.org | BTS (ARMY) | 12,950 plays | 2 trained moderators besides the owner |
| kpopquiz.org | Stray Kids (STAY) | 12,726 plays | 2 trained moderators besides the owner |
| OtakuQuiz | Anime Lounge | The anime site launched in November 2026; no series has proven demand yet | owner + 1 trained moderator |
| bunnyverse.org | Hub community home (directory, your spaces, featured posts) | Shows both worlds from day one | nothing |
| bunnyverse.org | Bunnyverse Lounge: `planned` | Three lounges on 560 profiles would split the crowd | the unlock rule |

Pre-listed in the request board, votes starting at the real value zero: BLACKPINK, ILLIT, ENHYPEN, SEVENTEEN, NewJeans,
TWICE, aespa, LE SSERAFIM, ATEEZ, IVE, TXT, KATSEYE and every other group; on OtakuQuiz every one of the 50 series.

If a fandom space lacks its 2 moderators on launch day, it stays `planned` and its fans are pointed at the Lounge. No space
opens with the owner alone.

### 5.2 Unlock rule (per site)

A fandom space becomes "Ready" in the owner's unlock queue when all four hold. The owner clicks Open. Constants live in
`lib/community/unlock.ts` with a unit test per threshold; changing one is an owner decision.

| Gate | K-pop | Anime | Measured on |
|---|---|---|---|
| D. Demand | 30+ distinct eligible voters in the last 60 days, of whom 10+ were active (played or posted) in the last 14 days | 20+ voters, 7+ active | `cm_space_requests`; eligible = account 7+ days, 15+, no active sanction, not Team |
| T. Traffic | 1,000+ quiz plays of the group in the last 90 days | 300+ | the site's documented plays query (rulebook 4.1), never a typed number |
| S. Supply | 2+ approved moderators for that space (18+, trained, TOTP on), owner not counted | same | `cm_mod_applications` + `cm_members` |
| C. Capacity | open fandom spaces of the site < 2 + floor(WAP / 25) | same | WAP = distinct members who posted in any space of the site in the last 7 days, mean of the last 2 weeks |

The capacity gate is the anti-ghost-town law: at 0 weekly posters a site can hold 2 fandom spaces, at 25 posters 3, at 100
posters 6. The queue shows each gate green or grey with its real number ("Votes: 18 of 30").

**Bunnyverse Lounge:** opens when both site Lounges have WAP 40+ for 2 consecutive weeks, or 50+ hub votes with 2 moderators.

### 5.3 Quiet and rest

- A fandom space is **quiet** for a 28-day window when it has under 40 visible messages + posts + comments, or under 6
  distinct posters. The daily cron computes it (`cm_stats_daily`).
- After one quiet window the space admins get a notice with 3 suggestions (schedule an event, pin a question, invite
  players from the group's quiz results).
- After two consecutive quiet windows the owner gets "Rest this space?" in the console, one click.
- **Resting:** chat closed, board read-only, banner "This space is resting. Talk about Stray Kids in the K-pop Lounge.",
  members keep their membership, staff keep their role (inactive), the request board shows it with a reopen goal at 60% of
  the vote threshold. Nothing is deleted.
- Event rooms archive 7 days after `ends_at`. Extra rooms that fall under 20 messages a day for 28 days are archived by the
  space admin (suggested by the cron).

---

## 6. Roles and permissions

### 6.1 The ladder

| Role | Who | How you get it | Scope |
|---|---|---|---|
| Owner | mingi, only | `cm_staff` row with role `owner` (launch file), and `ADMIN_USER_IDS` for the console | everything, every site |
| Global admin | trusted adult volunteers, 0 at launch | appointed by the owner | every space of every site; community-wide sanctions |
| Space admin | 1 or 2 per space, from proven moderators | appointed by the owner after 30+ days as moderator | one space (max 1 space per person) |
| Moderator | 2 to 6 per space | application, interview, training, 30-day probation | one or two spaces |
| Moderator (probation) | first 30 days | automatic at appointment | reduced powers (matrix) |
| Trusted member | earned, automatic, per space | community member 30+ days, 14+ active days in the space, 100+ visible messages and comments or 5+ visible posts there, no sanction in 60 days | more room (limits), polls, double report weight |
| Member | any fan 15+ who joined | onboarding + join | the space |
| New member | the first 72 hours after onboarding, and until 5 visible messages or comments | automatic | tighter limits (6.3) |
| Signed-in, not joined | any account | | reads boards, sees the chat wall |
| Guest | signed out | | reads boards and comments |

States that override a role: **muted** (space or community-wide, timed), **space-banned**, **community-banned**, **platform
banned** (`profiles.banned_at`), **under 15**, **Team account**.

### 6.2 Permission matrix

Codes: Y yes, N no, L limited (the note says how), O own content only. Columns: OW owner, GA global admin, SA space admin,
MO moderator, MP moderator on probation, TR trusted, ME member, NM new member, SJ signed in not joined, GU guest, MU muted,
BA space-banned, U15 under 15, TM Team account.

**Participation**

| Action | OW | GA | SA | MO | MP | TR | ME | NM | SJ | GU | MU | BA | U15 | TM |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Read board posts and comments | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y |
| Read chat history | Y | Y | Y | Y | Y | Y | Y | Y | N (wall) | N (wall) | Y | N | N | N |
| Join the space | Y | Y | Y | Y | Y | Y | Y | Y | Y | N (sign in) | Y | N | N | N |
| Send chat message | Y | Y | Y | Y | Y | Y | Y | L1 | N | N | N | N | N | N |
| Mention (@) | Y (10) | Y (10) | Y (10) | Y (10) | Y (10) | Y (5) | Y (3) | L (1) | N | N | N | N | N | N |
| Post a link | Y | Y | Y | Y | Y | L2 | L2 | N | N | N | N | N | N | N |
| Share a quiz or result card | Y | Y | Y | Y | Y | Y | Y | Y | N | N | N | N | N | N |
| Post a GIF | Y | Y | Y | Y | Y | Y | Y | N | N | N | N | N | N | N |
| React (chat), heart (posts) | Y | Y | Y | Y | Y | Y | Y | Y | N | N | N | N | N | N |
| Write a board post | Y | Y | Y | Y | Y | Y (6/day) | Y (3/day) | L3 | N | N | N | N | N | N |
| Create a poll | Y | Y | Y | Y | Y | Y (1/day) | N | N | N | N | N | N | N | N |
| Comment | Y | Y | Y | Y | Y | Y | Y | L1 | N | N | N | N | N | N |
| Edit own content | O | O | O | O | O | O | O | O | | | N | N | | |
| Delete own content | O | O | O | O | O | O | O | O | | | O | O | O | |
| Report content or a member | Y | Y | Y | Y | Y | Y (weight 2) | Y | Y | Y | L4 | Y | Y | Y | N |
| Vote for a new space (max 3 active per site) | Y | Y | Y | Y | Y | Y | Y | L5 | L5 | N | Y | Y | N | N |
| Apply to moderate | | | | | | L6 | L6 | N | L6 | N | N | N | N | N |
| Block or mute another fan | Y | Y | Y | Y | Y | Y | Y | Y | Y | N | Y | Y | Y | N |

L1: new-member rate limits (6.3). L2: allowlisted domains only. L3: 1 post a day; held for a moderator if the account is very new
or has never played a quiz, else published. L4: signed-out visitors use the public notice form. L5: account 7+
days old. L6: 18+, account 30+ days, no sanction in 90 days.

**Moderation and administration**

| Action | OW | GA | SA | MO | MP | Notes |
|---|---|---|---|---|---|---|
| See the space queue | Y | Y | Y | Y | Y | |
| Hide or restore a message, post or comment | Y | Y | Y | Y | Y | content of a staff member: SA and above |
| Approve a held item | Y | Y | Y | Y | Y | |
| Warn | Y | Y | Y | Y | Y | |
| Mute 1 h or 24 h | Y | Y | Y | Y | Y | |
| Mute 7 days | Y | Y | Y | Y | N | |
| Space ban 7 or 30 days | Y | Y | Y | Y | N | |
| Space ban permanent | Y | Y | Y | N | N | |
| Community-wide mute or ban | Y | Y | N | N | N | SA and MO escalate |
| Platform ban (`profiles.banned_at`) | Y | N | N | N | N | console only |
| Lock or unlock a post, mark spoiler, edit flair, move a post | Y | Y | Y | Y | Y (no move) | |
| Pin (chat 5 max, board 3 max) | Y | Y | Y | Y | N | |
| Slow mode, temporary (up to 1 h) | Y | Y | Y | Y | Y | |
| Slow mode, permanent setting | Y | Y | Y | N | N | |
| Emergency lockdown (space read-only) | Y | Y | Y (24 h) | Y (15 min) | N | always notifies the owner |
| Feature a post (makes it eligible for search) | Y | Y | Y | suggest | suggest | section 10 |
| Create, rename, archive rooms; event rooms | Y | Y | Y | N | N | within 4.2 limits |
| Edit welcome line, 3 space rules, join notices | Y | Y | Y | N | N | |
| Appoint or remove moderators | Y | Y | Y | N | N | owner notified, can veto within 7 days |
| Appoint space admins | Y | N (proposes) | N | N | N | |
| Appoint global admins | Y | N | N | N | N | |
| Create, open, rest, reopen, close a space | Y | N | N | N | N | GA may lock down in an emergency |
| Read the audit log | all | all | own space | own space, 30 days | own actions | |
| Decide an appeal | Y | Y | Y | Y | N | never the staff member who acted |
| Edit filter terms and the link allowlist | Y | Y | propose | propose | N | |
| Block a GIF everywhere | Y | Y | Y | Y | N | aal2; section 17.8 |
| Unblock a GIF, edit blocked GIF words | Y | Y | propose | propose | N | section 17.8 |
| See who reported | Y | Y | Y | Y | Y | never shown to the reported fan |
| Act on another staff member | Y | Y (not owner) | content only | N | N | sanctions on staff go to the owner |

Every staff action requires an aal2 session (TOTP), checked by the route (the guard's factor logic, without the
`ADMIN_USER_IDS` list). A moderator without TOTP sees the queue read-only with a "Turn on two-step sign-in" banner.

### 6.3 Limits by tier

| Action | New member | Member | Trusted | Staff |
|---|---|---|---|---|
| Chat messages | 1 per 15 s, 20 per hour | 5 per 10 s, 60 per 10 min | 8 per 10 s | exempt from slow mode; soft cap 10 per 10 s |
| Mentions per message | 1 | 3 | 5 | 10 |
| Links | none | allowlist | allowlist | allowlist |
| Reactions | 30 per minute | 60 per minute | 60 per minute | |
| Board posts | 1 per 24 h (L3 above) | 3 per 24 h | 6 per 24 h | |
| Comments | 1 per 30 s, 20 per day | 1 per 10 s, 200 per day | 1 per 5 s | |
| Reports | 10 per day | 20 per day | 30 per day | |
| GIFs | none | 1 per 30 s, 20 per hour | 1 per 15 s, 40 per hour | soft cap 1 per 10 s |
| Edits | chat 15 min window, comments 60 min, posts any time (history kept) | same | same | same |
| Duplicate text | refused when the same normalised text was sent in the last 60 s anywhere | same | same | same |

Slow mode values: off, 5 s, 10 s, 30 s, 1 min, 5 min, 15 min. Auto slow mode (raid guard): a burst of new members joining a space, or a room passing a message rate
limit in a few seconds, turns on a temporary slow mode for new members, staff alerted.

### 6.4 Recruiting and appointing staff

1. **Pool.** The Kpop Quiz Discord server, the top 100 quiz players of the last 30 days (an in-app "announcements"
   notification, never an email they did not opt into), quiz creators with the most plays, and the "I would help moderate"
   box of the request board.
2. **Application** (`/community/apply`): target space, timezone, hours a week (minimum 2), languages, why (300 characters),
   three scenario answers chosen from the handbook (a dating-rumour post, a flight number of an idol, a fan sharing their
   Instagram with a 15-year-old, a fan-war insult, a message about self-harm), confirmation of 18+, acceptance of the
   Moderator Code.
3. **Criteria:** 18+, account 30+ days, 20+ quiz plays or 1 published quiz, no sanction in 90 days, not a Team account,
   at most 2 spaces.
4. **Interview:** 20 minutes with mingi (Discord text or voice). Decision within 7 days. Declined applicants get a kind
   message and can reapply after 90 days.
5. **Training:** the Moderator Handbook (`docs/community/MOD-HANDBOOK.md`, written in this lot): rules with examples,
   the action ladder, how to write a reason, the P0 protocol, recusal, privacy of reports. TOTP enrolment is the last step.
6. **Probation, 30 days:** probation powers (matrix). The owner reads their actions in the audit log every week. Day 30:
   confirm, extend 30 days once, or end.
7. **Moderator Code:** act only under the rules, never in your own dispute (recuse), never reveal a reporter, never use
   powers for a fandom argument, answer escalations within 24 h, keep the mod room private, step down openly.
8. **Role decay** (the Verse doctrine, `lib/verse/decay-policy.ts`): no staff action and no visit for 30 days = "away" (the
   space shows only active staff); 60 days = seat reopened with a thank-you notice and an optional "Former moderator" flair.
9. **Space admins** are chosen by the owner among moderators with 30+ days, 50+ actions and a reversal rate under 20%.

### 6.5 Staff tools

- **In the space** (`/community/{space}/mod`, tabs): Queue, Members (search, role, sanctions history, notes), Log (the audit
  log), Settings (rooms, slow mode, welcome line, 3 space rules, join notices), Stats (the space's numbers with floors).
- **Inline** in chat and posts: a staff menu on every item (hide, warn, mute, ban, pin, lock, spoiler, move), the same
  action sheet as the queue.
- **Owner console** (`/admin/community`, requireAdmin aal2): Spaces (create from the groups list, open, rest, reopen,
  close), Roles (applications, appoint, revoke, probation reviews), Unlock queue, Filters (terms by category with a test box,
  link allowlist), Escalations and appeals, Community-wide sanctions, Stats (KPIs with denominators). Every write logs to
  `cm_mod_actions` with `actor_role = 'owner'`.

### 6.6 Audit log and escalation

- `cm_mod_actions` is append-only (a trigger refuses UPDATE and DELETE outside the retention purge). Every row: who, role,
  what, target, rule, reason shown to the fan, automated or human, duration, linked report or appeal.
- **Escalate to the owner** (a button on every queue item, and automatic for): P0 items (minor safety, threats, doxxing or
  sasaeng information, self-harm), any action against a staff member, any permanent ban, appeals against a space admin,
  disagreement between two staff on one item, any legal notice (DMCA, a DSA notice naming illegal content, a request from an
  authority).
- The owner gets escalations in the console and by email (P0 within minutes, others in a daily summary).

---

## 7. Entry and onboarding

### 7.1 The join flow

```
Any entry point -> space overview (/community/{space})
  -> "Join STAY space" button
     signed out?            -> sign-in sheet (Google, Discord; email on kpopquiz.org) -> back to the same space
     not onboarded?         -> /community/welcome?next=/community/stray-kids  (4 steps, once per person)
     onboarded, 15+?        -> joined, toast "You joined STAY space", lands on #general with a suggested first message
     under 15?              -> the locked screen (7.3)
     muted / banned?        -> the notice (8.13)
```

Joining needs: a confirmed email (`auth.users.email_confirmed_at`, as the passport jump requires), a profile, the site stamp
(`ensure_membership`), no community-wide ban, not a Team account, the current rules version accepted.

### 7.2 Onboarding (4 steps, phone first)

1. **The rules.** Ten short rules (9.1), each one line, "Read the full rules" opens `/community/rules` in a sheet. A
   checkbox, never pre-ticked: "I will follow these rules". Stored: `rules_version`, `rules_accepted_at`. A new rules
   version asks again at the next write, with the changes highlighted.
2. **Your age.** "When were you born?" Two selects, month and year, empty by default, every year from 1900 to this year,
   no hint of a minimum, no "I am over 15" checkbox (FTC neutral age screen). Then a confirmation shown to everyone: "You
   entered March 2009. Is that right? You cannot change it later." Stored privately: `birth_ym` (first of month) and the
   band. The answer is locked server-side (a second attempt is refused, whatever the cookies); a mistake is fixed only
   through support (`hello@kpopquiz.org`), logged.
3. **Your look.** The passport card as others will see it (avatar, display name, @handle, level chip); "Edit in your
   passport" link; nothing to fill.
4. **Your spaces and alerts.** Suggested spaces from real data: the fan's bias group or oshi (favourites) and their most
   played groups or series that have an open space, max 3 preselected off (the fan ticks); the Lounge. Alerts: "Mentions
   and replies in the bell" on; "Weekly email digest" off (opt-in).

Done: the fan lands in #general of the space they came for, with the composer hint "Say hi to STAY. Your bias era, your best
quiz score, anything." The hint is placeholder text, never posted.

### 7.3 Age bands

| Band | Community | What changes |
|---|---|---|
| Under 13 | Locked | Locked screen; account goes to the existing passport deletion (7-day cancel window, notice) under COPPA "actual knowledge". Owner question O-2. |
| 13 to 14 | Locked | Locked screen: "The community is for fans 15 and over. You can keep playing quizzes." The account is not touched by the community (terms mismatch is O-1). Reopens automatically on their 15th birthday month (a notice). |
| 15 to 17 | Open | Can never be appointed staff; their posts are never indexable; profile card shows no bio and no links; the weekly digest stays opt-in; nothing on any screen reveals the band to others. |
| 18+ | Open | Eligible for staff, eligible for featured indexing (opt-in). |

The band is recomputed from `birth_ym` by the daily cron (a 17-year-old becomes 18 without asking anything). The band is
never shown to anyone, staff included; staff see only "eligible for staff: yes/no" in an application.

Staff action "Age concern" (a member says in chat they are 12): moderators can suspend the member's community access
pending review; the member gets a notice that the community is for 15+ and how to contact support. Escalates to the owner.

### 7.4 Requirements before posting

- Email confirmed (OAuth providers confirm; the kpop email magic link confirms).
- A short account age before the first chat message (Discord's "medium" level uses 5 minutes on Discord; ours is a little longer).
- New-member limits for 72 hours (6.3).
- Board posts by a very new account or one with zero quiz plays are held for a moderator (target: reviewed within 12 h,
  shown to the author as "Waiting for a moderator. Only you can see it.").
- GIFs unlock with the end of the new-member window (6.3).

---

## 8. Communication features

### 8.1 Chat messages

- Text up to 1,000 characters and 12 lines (an anti-wall, anti-lyrics-dump cap). Formatting: `**bold**`, `*italic*`,
  `~~strike~~`, `||spoiler||`, a line starting with `> ` is a quote, `@handle` mentions, allowlisted links auto-linked with
  `rel="ugc nofollow noopener"`. One GIF from the GIF button (17.3). No headings, no images except one GIF from the picker, no code blocks, no raw HTML. Rendering is a tokenizer to React
  elements, never `dangerouslySetInnerHTML`.
- Kinds: `text`, `quiz_card` (a quiz of the same site, or of either site in the Bunnyverse Lounge), `result_card` (a
  verified play of the sender: score, total, quiz; created only from the results screen, the server reads the play row),
  `system` (join notices, room opened, slow mode on; real events only).
- **Replies**: a reply quotes its parent (author, first 80 characters, a jump link; a GIF parent shows the "GIF" chip and its alt text, 17.7). No sub-threads in chat; a long
  discussion gets "Turn this into a post" (prefills the editor with a link back).
- **Mentions**: autocomplete among active members of the space (an RPC, never the full member list), excluding fans who
  blocked the writer. A mention of a non-member does nothing. No @everyone or @here at launch; staff use a pinned message.
- **Reactions** (D-17): Love, Haha, Shook, Crying, Fire, Cheer, drawn in house as one icon family tinted by the site accent
  (Cheer is a generic glow stick of our own drawing, not any group's official lightstick). One of each per fan per message.
  Counts are exact; hovering (or long-press) lists the first 20 reactors.
- **Edits**: author only, 15 minutes, shows "edited"; the previous text goes to `cm_message_edits` (staff can read it, 30
  days).
- **Deletes**: author any time; the row becomes a tombstone "Message deleted" (text wiped at once). A moderator hide shows
  "Removed by a moderator" to everyone, and the author sees which rule and the notice link.
- **Pinned**: up to 5 per room; a pin bar under the room header ("Pinned: Welcome to STAY space. Read the rules, then say
  hi.", tap to see all).
- **Slow mode**: the composer shows "Slow mode is on: one message every 30 seconds" and a countdown after sending.
- **Unread**: a "New messages" divider at the first unread sequence number; "Jump to latest" when scrolled up; a dot on the
  room in the room list. Counts are not shown on rooms (a dot only), to avoid compulsion loops (DSA art. 28 guidelines).
- **Join notices**: at most one system line per space per day, "3 fans joined today: @jae_newbie, @emi_frieren, @kai_lee"
  (real joins, never padded; a space admin can turn it off).
- **Liveness, honestly**: the room header shows "Last message 4 min ago" (real), and "Live now" only when 2+ different
  members wrote in the last 10 minutes. No online counter, no typing indicator (Presence costs connections and is capped at
  50 presence messages a second on Pro; a "2 online" counter advertises emptiness).
- **History**: 50 messages per page, keyset by sequence number; "Jump to reply" loads around the target.

### 8.2 Posts (the board)

| Field | Rule |
|---|---|
| Title | 8 to 120 characters, required |
| Body | Restricted TipTap document (the repo already ships `@tiptap/*` v3 and a constrained renderer for essays, `lib/verse/render-content.ts`): paragraph, heading 2 and 3, bold, italic, strike, link (allowlist), bullet and numbered list, quote, divider, spoiler block, quiz embed, poll block, GIF block (max 3, top level). 20,000 characters max. |
| Flair | one, required, from the space's list (4.2) |
| Cover | optional: a licensed photo of the group or series from the admin photo library (with its credit line, the `/credits` system) or a generated cover (group colour, title text, our pattern). No upload. |
| Spoiler line (anime) | "Spoilers up to: {arc}" from `arcs` of the series, or "No spoilers" |
| Summary | 40 to 60 words, optional; required to be featured for search (rulebook 3.1) |
| Search opt-in | adult authors only, off by default, asked when a post is featured |
| Minimums | Blog flair: 150 words. Other flairs: 1 word of body allowed (a question is fine). |

- Sorting: **New** by default while the space has under 20 posts a week, then **Hot** (hearts and comments with a 24-hour
  half-life). Also Top (week, month, all). A small community should never hide a post behind an algorithm.
- Hearts on posts and comments, one per fan, exact counts.
- Edit any time (shows "edited", history for staff); delete any time (tombstone keeps the comments readable).
- Lock (no new comments), pin (3 per board), feature (section 10), move to another space of the same site (staff).
- Search in the board: title and text, Postgres full text (`tsvector` generated column, GIN index). No chat search at
  launch.

### 8.3 Comments

- 2,000 characters, the chat formatting subset, mentions, hearts, one GIF per comment (17.3).
- 3 visible levels: a reply to a level-3 comment attaches to level 3 and starts with "replying to @name". Collapsible
  branches, "N more replies".
- Sort: Top (hearts, then age) or New. A comment hidden by moderation keeps its place as "Removed by a moderator" so the
  replies stay readable (the v12 behaviour).

### 8.4 Polls

- Inside a post: 2 to 6 options, 1 to 7 days, one vote per member, no vote change. Trusted members and staff create them.
- Results appear after voting or at close, and only from 5 votes ("Results show from 5 votes" below that), always with the
  denominator: "62% of 21 votes". Five votes protects voters from being guessed.
- Not allowed: polls ranking members by looks, polls comparing fandoms or groups ("which fandom is better"), polls about
  idols' private lives (rules 2, 5).

### 8.5 Spoilers

- Inline `||text||` in chat and comments, a spoiler block in posts: blurred, tap to reveal (the text is in the HTML, CSS
  only, which the rulebook allows).
- Anime posts with a spoiler line: if the reader's `series_progress.arc_ord` is below the post's arc (or unknown), the
  card and the body are covered with "Spoilers up to Egghead. Reveal" and a link "Set where you are". Signed-out readers
  are covered by default.
- Event rooms can be marked spoiler rooms ("Episode 1,130 room. Spoilers allowed inside."): entering asks once.
- Reports with reason "untagged spoiler" let staff add the tag (a mod action "mark spoiler", no sanction for a first time).

### 8.6 Quiz embeds and score shares

- Pasting a quiz URL of the same site renders a quiz card: title, group or series, question count, a Play button. Plays are
  shown only above the site's floor and from the stats source (rulebook 4.1).
- "Share my score" on the results screen opens a sheet: pick a space (the group's, the Lounge), add a line, send. The server
  reads the play row; the card says "@hanbyul_skz scored 9/10 · Stray Kids title tracks" with "Beat it".
- Cross-site rule: kpop quizzes only in kpop spaces, anime quizzes only in anime spaces, both in the Bunnyverse Lounge.

### 8.7 Profile card

Tap a name anywhere: avatar, display name, @handle, staff flair (Owner, Admin, Mod), the site level chip ("Lv 12 · Stan"),
"STAY since Nov 2026", bias group or oshi, up to 3 showcase badges (passport). Actions: View passport, Follow (the existing
route), Mute, Block, Report. Staff viewers also get "Mod tools" (sanction history in this space, notes). A 15-17 member's
card has no bio and no links. A Team account never appears in a space, so it never has a card there.

### 8.8 Block and mute

- **Mute** a fan: their messages collapse for you ("Message from a fan you muted. Show"); they are not told.
- **Block**: mute, plus they cannot mention you, quote-reply you, react to your messages or follow you; their mention
  autocomplete skips you. Network-wide. They are not told. Public spaces stay public: blocking hides, it cannot erase.
- List and undo in Settings, Community.

### 8.9 Notifications

| Type | Text | Category | Can be turned off |
|---|---|---|---|
| `cm_mention` | "@lucie_stay mentioned you in #general" | community | yes |
| `cm_reply` | "@sol_moa replied to your message" (chat quote-reply or comment reply), grouped while unread: "@sol_moa and 2 others replied" | community | yes |
| `cm_comment` | "@mira_reads commented on your post" (grouped) | community | yes |
| `cm_space` | "STAY space is open. You asked for it." / "Your space is resting." | community | yes |
| `cm_role` | "You are now a moderator of STAY space (30-day probation)." | service | no |
| `cm_mod` | "A moderator removed your message. See why." (links the notice) | service | no |
| `cm_appeal` | "Your appeal was decided." | service | no |

- In-app only by default, through `creator_notifications` and the gate (C06). Never yourself, never from a Team account,
  never for a muted or blocked fan's action.
- Per space: "Mentions and replies" (default), "Nothing". No "every message" option at launch.
- Email (`NET_COMMUNITY_EMAIL`): the weekly digest (opt-in, Monday 08:17 UTC: your spaces' top 3 posts, replies you missed,
  events of the week; skipped when empty); moderation notices for any removal of a post, any mute of 24 h or more and any ban
  (a statement of reasons the fan may never see in-app). Same sender, HMAC unsubscribe link and no tracking as the daily
  reminders (L27).
- No push notifications at launch.
- Excerpts (bell list preview, digest "replies you missed", mod queue list, "Turn this into a post" prefill): a GIF only is "sent a GIF" after the handle ("@sol_moa sent a GIF"); text and GIF is the text excerpt then " · GIF". Emails and notifications never embed media (17.7).

### 8.10 Events (the main cold-start lever)

- Staff schedule an event: title, date and time (shown in the viewer's time zone), room (#general or a new event room),
  description. It appears on the space overview and the site community home ("Friday 19:00 CET: Quiz night in the K-pop
  Lounge with @dawoon").
- Types: Office hours (a moderator is there), Quiz night (a Live room, the existing `/live` mode, linked from the event),
  Comeback week room, Episode night room.
- No fake countdowns, no inflated "going" counts: an optional "Remind me" (a notification 15 minutes before) and the real
  number of reminders from 5.

### 8.11 Settings, Community section

Notifications per space, weekly digest, Play GIFs automatically (default on), blocked and muted fans, "Leave all spaces", rules accepted on (date), age declared
on (date) with "Contact us to correct it", download my community data (included in the existing passport export if
present, else a JSON of own posts, comments and messages).

### 8.12 DMs and private groups: off at launch

Reasons: (1) minors: private one-to-one contact is the channel the DSA art. 28 guidelines and Ofcom's children's codes
target first (no contact from strangers); (2) moderation: volunteers cannot patrol private rooms without reading private
messages; (3) cold start: DMs pull the few active fans out of the public rooms; (4) cost: every DM thread is a Realtime topic.
Revisit when all hold: 6 months of public community, 8+ active moderators, under 5 reports per 1,000 messages for 3 months.
The first version would then be text-only DMs between mutual follows who are both 18+, with block, report and a 30-day
retention.

GIFs are provider media through our proxy, not uploads: D-12 stays (no uploads, no image uploads) and D-33 governs GIFs.

### 8.13 Sanction states, seen by the fan

- Muted: the composer is replaced by "You are muted in STAY space until 18:40 (1 hour). Rule 5: fan wars. See the notice.
  Appeal." Reading still works.
- Space-banned: the space shows its board read-only with "You cannot take part in this space until 12 Dec 2026." and the
  notice link. The chat is closed to them.
- Community-banned: every space is read-only; `/community` shows "Your community access is suspended" with the notice.
- Platform-banned: cannot sign in (today's behaviour).

---

## 9. Rules and moderation

### 9.1 The community rules (one text, three sites)

Shown in onboarding, on `/community/rules`, linked from every composer. Plain, short, enforceable. Each rule has a code used
in notices.

1. **R1 Be kind.** No insults, harassment, hate or slurs. Disagree with ideas, never attack people.
2. **R2 Talk about the work, not the private life.** No dating rumours, scandals, health, family or private life of idols,
   voice actors or creators. Music, stages, episodes, quizzes: yes.
3. **R3 Nothing sasaeng.** No locations, flights, hotels, unofficial schedules, private photos, or "where is X now".
   Official, public announcements only.
4. **R4 Nothing sexual about real people, nothing sexual involving minors, ever.** Keep everything fine for a 15-year-old
   to read.
5. **R5 No fan wars.** Celebrate your fandom without putting other groups, characters or fans down. No ranking members by
   looks.
6. **R6 Keep it here.** Do not share or ask for contact details, socials or private chats, and do not plan offline meetups.
   This protects the younger fans among us.
7. **R7 Only share what is yours to share.** No lyrics, no leaks, no pirated links, no images or files. GIFs only from the GIF
   button. Links only from the allowed list.
8. **R8 Tag spoilers.** Use spoiler tags for anything from an episode or chapter out less than 2 weeks ago, and respect the
   spoiler line of a post.
9. **R9 No spam.** No ads, no self-promotion, no follow-for-follow, no repeated messages.
10. **R10 Respect the moderators' calls.** Moderators are volunteer fans. Report, do not fight back. You can appeal any
    decision.

Each space may add up to 3 rules (S1 to S3), approved by the owner (e.g. STAY: "S1 Keep stream party links in the pinned
post.").

**How we enforce (shown under the rules):** a first minor slip gets a warning; then a 24-hour mute, a 7-day mute, a 30-day
space ban. Serious harm (R3 information, R4, threats, targeting a minor) means removal and a ban at once, and the owner is
told. Every decision comes with the rule and the reason, and every decision can be appealed for 6 months.

### 9.2 Owner rules to filters

The filter runs in TypeScript in the write route, before the RPC. Order: normalise (case, accents, leetspeak, repeated
letters, zero-width and zalgo characters, the `lib/verse/banned-match.ts` normaliser) then the checks below. Term lists
live in the database (`cm_filter_terms` plus the existing `verse_banned_terms`), are edited in the owner console with a test
box, and cover EN, FR, ES, ID, PT and KO (Hangul and romanised).

| Owner rule | Rule | Category | Detection | Action | Queue |
|---|---|---|---|---|---|
| Respect, no hate | R1 | `abuse` | the 175 `verse_banned_terms` (block), whole words, disguises normalised | block (refused, nothing stored) | none, counted in `cm_filter_hits` |
| No sexual content about idols | R4 | `sexual_idol` | abuse list + terms like smut, nsfw, 18+ fic, x reader, lemon, thirst; any of them near an idol or character name of the space (8 tokens) | block | none |
| No dating, scandal, health, family, private life | R2 | `private_life` | terms like dating, girlfriend, boyfriend, dispatch, rumour, scandal, pregnant, hospital, surgery, rehab, divorce, sibling and parent words, within 8 tokens of a member or character name of the space (`idols`, `characters`) or the group name | hold (author sees it, staff decide) | P2 |
| Nothing sasaeng | R3 | `sasaeng` | sasaeng, flight, airport, hotel, address, lives in, dorm, apartment, license plate, private number, kakao id, "where is" near a name; any flight-number or plate-like pattern near a name | hold | P0 |
| Minors safety, no contact exchange | R6 | `contact` | email and phone patterns, discord.gg, t.me, wa.me, snap, insta, ig, tiktok, telegram, kakao followed by a handle, "dm me", "add me" | block for everyone: "Sharing contact details is not allowed here. Keep the chat on Bunnyverse." | repeated hits in a short time: P1 flag to staff |
| Care, self-harm | none | `self_harm` | kill myself, suicide, want to die, self harm, and FR, ES, KO equivalents | publish, show the author a private card with help resources (a helplines page chosen by the owner), P0 flag to staff | P0 |
| No lyrics | R7 | `lyrics` | heuristic: 4+ consecutive short lines in one message or post body that match a known song title of the space in the post or nearby | flag (published) | P3 |
| No links outside the list | R7 | `link` | domain not in `cm_link_allow` (base list: kpopquiz.org, bunnyverse.org, youtube.com, youtu.be, open.spotify.com, music.apple.com, weverse.io, wikipedia.org, plus the official sites the owner adds in the console) | block with "This link is not on our list. Ask a moderator to add it." | none |
| No spam | R9 | `spam` | duplicate text in 60 s, 3+ links, 70%+ capitals over 20 characters, a run of 10+ identical characters, mention flood | block or slow down | repeat: P2 |
| GIF search and GIF metadata | R2 to R4, R6, R9 | `gif_search` | `filterGifQuery` on the normalised query (categories abuse, sexual_idol, private_life near a name of the space, sasaeng, contact, spam, self_harm with care) and `filterGifMeta` on each result's title and tags (17.4) | block (`term_blocked`) or drop the result | none; one `cm_filter_hits` row (`channel_kind = 'gif_search'`, no text) |

"Near a name" uses the space's entity names: the group, its members' stage names (`idols` of the group), the series and its
characters. In a Lounge, every group name and member stage name of the site. This proximity rule is what lets "dating sim
quiz", "Hotel Del Luna", "Airport Song" or "my boyfriend hates K-pop" through while catching "is {member} dating".

A unit suite of at least 60 sentences (30 must pass, 30 must be caught, EN, FR, KO) ships with the engine, extending
`banned-match.test.ts`'s known traps (Scunthorpe, "Sexy Love", Japanese, rapeseed).

### 9.3 Reporting (the fan side)

- Every message, post, comment and profile card has Report. A sheet with reasons in plain words:
  "Insult or harassment", "Hate", "Sexual content", "A minor may be at risk", "Private life or rumours about an idol",
  "Location, schedule or private info (sasaeng)", "Spam", "Untagged spoiler", "Lyrics or copied content", "Someone may hurt
  themselves", "Illegal content", "Pretending to be someone", "Something else". One optional line of details (500
  characters). "Thanks. A moderator will look at it. You will hear back if we act." The reporter is never shown to the
  reported fan. The snapshot keeps the GIF object (provider, id, alt), never a media URL.
- One report per fan per item. Reporters can see their reports and outcomes in Settings ("You reported 3 things this month;
  2 led to action").
- **Auto-hide while waiting:** enough distinct reporters with established accounts, within a recent window (trusted reporters
  count for more), hide the item for everyone pending review. For "A minor may be at risk" and "sasaeng" reasons fewer
  reporters are enough. The author gets an automated statement of reasons ("hidden while a moderator reviews it").
- **Reporter reliability (DSA art. 23 style):** a fan whose recent reports were all dismissed gets a 7-day report pause and a
  short note; their reports stop counting toward auto-hide.
- **Public notice form** (`/community/report`, no sign-in): URL of the content, why it is illegal or breaks the rules, name
  and email (optional unless they want an answer), a good-faith checkbox. Honeypot and a rate limit per hashed IP
  (`NET_IP_HASH_SALT`). It enters the same queue as a legal notice and the notifier gets an acknowledgement and the decision
  by email (art. 16).

### 9.4 The moderator queue

- Sources: reports, held items, filter flags, auto-hidden items, appeals, escalations.
- Order: priority (P0 to P3), then age. Each item shows its SLA timer.

| Priority | Reasons | Target (08:00 to 24:00 CET, owner and on-call mods) |
|---|---|---|
| P0 | minor at risk, sasaeng information, threats, self-harm | 1 hour; email alert to the owner and on-call staff |
| P1 | sexual content, hate, harassment, contact-detail pattern | 12 hours |
| P2 | private-life rumours, fan wars, spam, untagged spoilers | 24 hours |
| P3 | lyrics, other | 72 hours |

- An item opens with context: the 10 messages before and after (chat) or the post and parent (comments), the author's
  history in the space (sanctions, prior reports, account age, "new member"), the reporters (handles, reliability).
- **The action sheet**: pick the action, the rule (R1 to R10, S1 to S3), the duration where relevant, a reason (templates per
  rule, editable, 500 characters, shown to the fan), and see a preview of the notice the fan will get. "Dismiss" and
  "Escalate" are first-class actions. Bulk: select several items of the same author.
- Actions: dismiss, approve (held), hide, restore, delete (staff delete is a hide plus text wipe after the appeal window),
  warn, mute 1 h, 24 h, 7 d, space ban 7 d, 30 d, permanent, community mute or ban (global staff), lock, mark spoiler, move,
  escalate, age concern, emergency lockdown.

### 9.5 Statement of reasons (every restriction)

Every hide, removal, mute and ban (human or automated) creates a notice page `/community/notices/{id}` and a `cm_mod`
notification, and an email for the heavy cases (8.9). Its fields follow DSA art. 17(3):

- What we did and for how long ("We removed your message in #general of STAY space. You are muted in this space for 24
  hours, until 24 Nov 2026 18:40 UTC.");
- The facts ("Your message said that a member was dating someone.");
- What we used ("A moderator decided." or "Our automatic filter held it, then a moderator decided." or "Hidden
  automatically after several reports, waiting for a moderator.");
- The ground: the rule (R2, linked), or the law when the content was illegal;
- Your options: "Appeal" (open for 6 months), and "You can also go to court in your country.";
- The content itself, visible to its author only.

For a GIF block (17.8): "We removed a GIF from your message in #general of STAY space." (several: "We removed a GIF from 3 of your messages and comments."); the facts from the reason; "A moderator decided."; the rule; "Appeal" open 6 months; the content: the alt text and "GIF removed".

### 9.6 Appeals

- One appeal per notice, within 6 months, 1,000 characters. Decided by a staff member who did not take the action, within 7
  days: upheld or reversed (with a note). An appeal against a space admin goes to a global admin or the owner; against a
  global admin, to the owner. Reversal restores the content and lifts the sanction, and the notice page says so.
- The owner reviews reversal rates monthly: a moderator above 20% gets coaching.

### 9.7 Emergencies and the law

- **Threat to life or safety** (art. 18): staff escalate, the owner reports to the authorities (in France, PHAROS,
  internet-signalement.gouv.fr) and keeps the evidence (the report snapshot is retained beyond normal retention, flagged
  `legal_hold`).
- **Sexual content involving a minor:** hide at once, community ban, owner escalation, legal hold, report to the authorities.
  The no-upload rule keeps images out entirely.
- **Raid:** auto slow mode (6.3), any staff can lock a room for 15 minutes, a space admin for 24 hours, the owner closes
  sign-ups to the space (`access = 'invite'`).
- **Copyright notice (DMCA or EU):** through `/community/report` or the existing `/dmca` page; staff hide, owner decides.

### 9.8 Transparency

`/community/rules` ends with a monthly block per site, from `cm_stats_daily`, real numbers. The shape (figures invented for the example): "October 2026 on kpopquiz.org:
2,310 messages, 41 posts. 18 items removed (12 spam, 4 fan wars, 2 private-life rumours), 3 mutes, 1 space ban. 2 appeals,
1 reversed. Median time to review a report: 3 h 10 min." Shown only for complete months.

### 9.9 Retention and logs

| Data | Kept | Then |
|---|---|---|
| Chat messages | 12 months rolling (pinned ones while pinned) | deleted by the daily purge |
| Text deleted by its author | wiped at once (tombstone row kept for thread structure) | row deleted with the 12-month purge |
| Text hidden by staff | 6 months (the appeal window) | text wiped, tombstone kept |
| Message edit history | 30 days | deleted |
| Posts and comments | until the author deletes them or the account is deleted | |
| Reports (with the snapshot of the content) | 12 months after closing; P0 with `legal_hold` until released | snapshot wiped, counts kept in stats |
| Audit log `cm_mod_actions` | 24 months | deleted by the purge (the only delete the trigger allows) |
| Sanctions | while active, then 24 months | deleted |
| Appeals | 24 months | deleted |
| Filter hits (`cm_filter_hits`: user, category, time, no text) | 30 days | deleted |
| GIF media metadata (`cm_gif_media`) | rows never sent (`sent_count = 0`) 7 days after `resolved_at`; sent rows while blocked or referenced (metadata only, under 1 KB each) | deleted by `cm_daily` |
| GIF rate buckets (`cm_rate_buckets`) | 1 day | deleted by `cm_daily` |
| GIF blocks (`cm_gif_blocks`) | while active, 24 months after lifting | deleted by `cm_daily` |
| Age: `birth_ym` and band | while the account exists | deleted with the account |
| Request votes | until the space opens + 90 days, or 12 months | deleted |
| Mod applications | declined: 6 months; accepted: while staff + 12 months | deleted |
| Account deletion | the passport deletion (016, 017) extended by C07: messages and comments become tombstones "deleted fan", posts deleted unless the author asked otherwise, everything else deleted | |

---

## 10. SEO and public visibility

The rulebook governs (`kpopquiz-seo` sections 0, 6, 9, 12, 15, 16). Default: nothing in the community is indexable; one page
type earns it.

| Page | Robots | Sitemap | Reason (rulebook 9.2 asks one for each noindex) |
|---|---|---|---|
| `/community` homes (3 sites) | noindex, follow | no | the main content is a list of links (rule 1.4); its posts live at their own URLs |
| Space overview, board, about | noindex, follow | no | lists of UGC links; demand for "{fandom} community" queries is unproven (rule 1.2) |
| Chat rooms | noindex, nofollow; members only, no content in the HTML for guests | no | private, ephemeral, written by minors among others |
| Unfeatured posts | noindex, follow | no | unreviewed UGC (thin and spam risk) |
| **Featured post, eligible** | index, follow | yes | original fan writing reviewed by a space admin: a unique asset (rule 1.2) |
| `/community/rules` | index, follow | yes | a trust page (rule 12) |
| requests, welcome, apply, report, notices, mod, settings, write | noindex (welcome, write, notices, mod: nofollow) | no | onboarding, settings, admin, forms (allowlist 9.2) |
| `/u/{username}` | existing rules | existing | unchanged |

**A post becomes indexable only when all hold** (`lib/community/indexability.ts`, one function, unit-tested, also read by the
sitemap):

1. Featured by a space admin, global admin or the owner, status visible, not locked for moderation.
2. Author is 18+ and opted in ("Let search engines show this post"). Never a Team or system post.
3. 300+ words of body and a 40 to 60 word summary (shown first, the answer block of rule 3.1).
4. 7+ days old with no open report.
5. Its title does not normalise to a cluster owned in `docs/seo/TARGETS.md` ("{group} quiz", "{group} trivia", "kpop
   games"...): if it does, the SEO title gets a qualifier from the flair and space ("Stray Kids quiz talk: why ODDINARY
   changed everything") and the fan's title stays the H1.
6. No untagged spoiler line for anime; no lyrics flag.
7. `NET_COMMUNITY_INDEXING` on for the site.

Then: title "{post title}" (60 characters with the suffix, cut at a word, never typed brand), description from the summary
(120 to 160), canonical self, `DiscussionForumPosting` JSON-LD for Discussion, Question, Theory and Analysis flairs and
`BlogPosting` for Blog, with author (Person: the handle, url `/u/{username}`), datePublished, dateModified (only on a material
edit), and `interactionStatistic` from the real comment and heart counts. A visible "Fan post. Opinions are the author's."
line and the space link. Links in the body carry `rel="ugc nofollow"`.

Duties of the new page type (rule 11.3 and 8): a TARGETS.md row ("fan essays and discussions, per group", intent
"perspective", KPI impressions per featured post); the IndexNow outbox on feature, unfeature, material edit and delete
(410 when deleted); 3+ contextual inbound links (the space overview, the group hub's new "From the fans" block (max 3
featured posts, server-rendered), the site community home). Unfeaturing makes the post noindex again and removes it from the
sitemap the same day (IndexNow notified); deleting it returns 410.

What stays out of the HTML of indexable pages: nothing from chat, no member lists, no counts below floors, no age data.

GIFs in indexable posts (17.11):

- Each GIF block renders as server HTML `<figure><img alt="{alt}" width height></figure>`; the video mounts only on the client. Crawlers see the alt text and a fixed box.
- The still lives under `/api/`, which robots.txt disallows, and answers `X-Robots-Tag: noindex`: GIF images are never indexed (they are not ours).
- GIFs add 0 words (the 300-word rule counts text only), never feed `image` or `associatedMedia` in the JSON-LD, never the OG image (the cover or the generated card stays).
- A featured post with GIFs keeps CLS under 0.05 and LCP on text or the cover (GIF stills are `loading="lazy"`). Chat stays out of the HTML for guests as today.

---

## 11. Technical architecture

### 11.1 The write path and the read path

```
WRITE (every community write)
browser --POST--> Next.js route /api/community/...            (Vercel, dub1)
                   1. flag check (404 when off), Origin check, JSON shape
                   2. verified user: supabase.auth.getUser() (never getSession alone); aal level for staff actions
                   3. filters (lib/community/filters): normalise, contact, links, terms, proximity -> block | hold | flag | care
                   4. service-role RPC cm_*(p_actor = verified id, ...)   SECURITY DEFINER, search_path = public
                        Team? onboarded? 15+? rules version? member? sanctions? channel open? role? slow mode? rate? nonce?
                        insert, counters, seq, audit (staff actions), notifications rows
                   5. Realtime REST broadcast of the redacted row to private topic cm:c:{channel} (+ cm:u:{user} pings)
                   6. email side effects (notices, P0 alerts) when NET_COMMUNITY is on (CM-1b MOD1)
                   7. JSON answer: the stored row (redacted) or { error: code, retry_after?, until?, rule? }

READ
server component (SSR/ISR)     boards, posts, overview: RLS select on cm_posts / cm_spaces / cm_channels, RPC for comments
client island                  chat history: RPC cm_history (auth.uid(), membership checked, tombstones redacted)
browser websocket              private Broadcast topics, receive only (policy on realtime.messages)
```

Why writes never go straight from the browser to Supabase: the TypeScript filter (normaliser, proximity, multi-language
lists) must run first, and a write RPC callable with the anon key would skip it. Write RPCs are granted to `service_role`
only; the route passes the verified user id. Read RPCs are granted to `authenticated` (or `anon` where public) and use
`auth.uid()`.

### 11.2 Data model (all new tables `public.cm_*`, RLS on, surrogate `bigint generated always as identity` keys)

Conventions: every join table has its own `id` and a `unique` constraint instead of a composite primary key (the PGRST201
lesson of `multisite/015-spoilers.sql`). `site_id` references `sites(id)`. Author columns reference `profiles(id) on delete
set null` (content can outlive an account as a tombstone); per-person tables cascade.

**Core**

| Table | Columns (type, rule) | Indexes and constraints |
|---|---|---|
| `cm_staff` | `id`, `user_id uuid` FK profiles cascade, `role text` (owner, global_admin), `granted_by uuid`, `granted_at`, `note text` | unique (user_id); unique partial (role) where role = 'owner' |
| `cm_spaces` | `id`, `site_id`, `kind` (fandom, lounge), `group_id int` FK groups (null only for the hub Lounge), `slug` (`^[a-z0-9-]{2,60}$`, not reserved), `name` (60), `fandom_name` (40), `tagline` (120), `welcome` (280), `color`, `text_color`, `status` (planned, open, resting, closed; default planned), `access` (invite, open; default invite), `rules_extra jsonb` (max 3), `rules_extra_pending jsonb`, `settings jsonb` (join_notices, default_tab), `member_count int`, `last_activity_at`, `opened_at`, `rested_at`, `created_by`, `created_at`, `updated_at` | unique (site_id, slug); unique partial (group_id) where kind = 'fandom'; check kind = 'lounge' or group_id is not null; index (site_id, status) |
| `cm_channels` | `id`, `space_id` FK cascade, `kind` (board, chat, event, mod), `slug` (`^[a-z0-9-]{2,32}$`), `name` (32), `topic` (160), `sort smallint`, `status` (open, locked, archived), `read_role` (public, member, staff), `min_write_role` (member, trusted, moderator), `slow_mode_s` (0, 5, 10, 30, 60, 300, 900), `slow_temp_s`, `slow_temp_until`, `spoiler_room bool`, `starts_at`, `ends_at` (event: both set, at most 7 days apart), `last_seq bigint default 0`, `last_message_at`, `created_by`, `created_at`, `updated_at` | unique (space_id, slug); unique partial (space_id) where kind = 'board'; index (space_id, sort) |
| `cm_members` | `id`, `space_id` FK cascade, `user_id` FK profiles cascade, `role` (member, moderator, space_admin), `probation_until`, `status` (active, left), `trusted_at`, `notif` (mentions, none), `joined_at`, `left_at`, `last_seen_at`, `last_staff_action_at`, `visible_messages int`, `visible_posts int`, `active_days smallint` | unique (space_id, user_id); index (user_id, status); partial (space_id, role) where role <> 'member'; (space_id, status, joined_at desc) |
| `cm_profiles` | `user_id` PK FK profiles cascade, `rules_version smallint`, `rules_accepted_at`, `age_band` (u13, 13_14, 15_17, 18p), `onboarded_at`, `digest_weekly bool default false`, `gif_autoplay bool not null default true` (the Settings switch "Play GIFs automatically", 17.5), `created_at`, `updated_at` | |
| `cm_age` | `user_id` PK FK profiles cascade, `birth_ym date` (first of month, 1900-01-01 to today), `declared_at`, `source` (self, support), `corrected_by`, `corrected_at` | private: RLS on, no policy |
| `cm_mod_actions` | `id`, `at`, `site_id`, `space_id`, `actor_id` (null = automated), `actor_role` (owner, global_admin, space_admin, moderator, probation, system), `action` (closed list, 11.4), `target_type` (message, post, comment, member, space, gif), `target_id text`, `target_user uuid`, `rule` (R1 to R10, S1 to S3, or LAW; a check constraint), `reason` (500), `automated bool`, `duration interval`, `report_id`, `appeal_id`, `detail jsonb` (ids only, no personal data), `notice_sent_at` | (space_id, at desc); (target_user, at desc); (actor_id, at desc); trigger: UPDATE and DELETE raise unless `current_setting('cm.purge', true) = 'on'` (set only inside the retention purge) |
| `cm_sanctions` | `id`, `site_id`, `scope` (space, community), `space_id` (required for space scope), `user_id` FK cascade, `kind` (mute, ban, age_hold), `starts_at`, `ends_at` (null = permanent), `action_id` FK cm_mod_actions, `lifted_at`, `lifted_by`, `lift_action_id` | partial (user_id) where lifted_at is null; partial (space_id, kind) where lifted_at is null |

**Chat**

| Table | Columns | Indexes and constraints |
|---|---|---|
| `cm_messages` | `id`, `channel_id` FK cascade, `space_id`, `site_id`, `seq bigint`, `author_id` FK set null, `kind` (text, quiz_card, result_card, system), `body text` (1,000, null once wiped), `entities jsonb` (mentions with offsets, spoiler ranges, links), `embed jsonb` (quiz_card: site, quiz_id; result_card: play_id, score, total, quiz_id), `reply_to_id` FK self set null, `client_nonce uuid`, `status` (visible, held, hidden, deleted), `moderation jsonb` (action_id, rule, automated), `reaction_counts jsonb default '{}'`, `gif jsonb` (null = no GIF; 17.5), `edited_at`, `created_at`, `legal_hold bool` | unique (channel_id, seq); unique (author_id, client_nonce); constraints `cm_messages_gif_shape`, `cm_messages_gif_kind` (`gif is null or kind = 'text'`), `cm_messages_has_content`; (author_id, created_at desc) where gif is not null; (channel_id, seq desc); (author_id, created_at desc); (space_id, created_at desc); partial (space_id, created_at) where status = 'held' |
| `cm_message_edits` | `id`, `message_id` FK cascade, `old_body`, `edited_at` | (message_id) |
| `cm_reactions` | `id`, `message_id` FK cascade, `user_id` FK cascade, `reaction` (love, haha, shook, crying, fire, cheer), `created_at` | unique (message_id, user_id, reaction); (message_id); trigger keeps `reaction_counts` |
| `cm_pins` | `id`, `channel_id` FK cascade, `message_id` FK cascade, `pinned_by`, `pinned_at` | unique (message_id); max 5 per channel in the RPC |
| `cm_reads` | `id`, `user_id` FK cascade, `channel_id` FK cascade, `last_read_seq bigint`, `updated_at` | unique (user_id, channel_id) |
| `cm_events` | `id`, `space_id` FK cascade, `channel_id`, `kind` (office_hours, quiz_night, comeback, episode, other), `title` (80), `body` (500), `starts_at`, `ends_at`, `live_room_code`, `status` (scheduled, cancelled, done), `created_by`, `created_at` | (space_id, starts_at) |
| `cm_event_reminders` | `id`, `event_id` FK cascade, `user_id` FK cascade, `created_at` | unique (event_id, user_id) |

**Posts**

| Table | Columns | Indexes and constraints |
|---|---|---|
| `cm_posts` | `id`, `space_id` FK, `channel_id` FK (the board), `site_id`, `author_id` FK set null, `author_kind` (fan, system), `title` (8 to 120), `slug` (`^[a-z0-9-]{1,80}$`), `body jsonb` (restricted TipTap doc), `body_text text` (plain), `word_count int`, `summary text` (600), `flair`, `cover jsonb` (library photo id or generated), `spoiler_arc_ord smallint`, `status` (visible, held, hidden, deleted), `locked_at`, `pinned_at`, `featured_at`, `featured_by`, `search_opt_in bool default false`, `indexable bool default false`, `heart_count`, `comment_count`, `hot_score float8`, `last_activity_at`, `edited_at`, `created_at`, `updated_at`, `legacy_ref text`, `legal_hold bool`, `tsv tsvector` generated (title weight A, body_text weight B, config `simple`) | (space_id, status, created_at desc); partial (space_id, hot_score desc) where status = 'visible'; (author_id, created_at desc); partial (site_id, featured_at desc) where indexable; GIN (tsv); unique (legacy_ref) |
| `cm_post_edits` | `id`, `post_id` FK cascade, `old_title`, `old_body jsonb`, `edited_at` | (post_id) |
| `cm_comments` | `id`, `post_id` FK cascade, `space_id`, `site_id`, `author_id` FK set null, `parent_id` FK self, `depth smallint` (0 to 2), `reply_to_user uuid`, `body` (2,000), `entities jsonb`, `gif jsonb` (17.5), `status`, `heart_count`, `created_at`, `edited_at`, `legal_hold` | (post_id, created_at); (parent_id); (author_id, created_at desc); constraints `cm_comments_gif_shape`, `cm_comments_has_content` |
| `cm_hearts` | `id`, `target_type` (post, comment), `target_id bigint`, `user_id` FK cascade, `created_at` | unique (target_type, target_id, user_id); trigger keeps counts |
| `cm_polls` | `id`, `post_id` FK cascade, `options jsonb` (2 to 6, label 80), `closes_at`, `created_at` | unique (post_id) |
| `cm_poll_votes` | `id`, `poll_id` FK cascade, `user_id` FK cascade, `option_id smallint`, `created_at` | unique (poll_id, user_id) |

**Safety**

| Table | Columns | Indexes and constraints |
|---|---|---|
| `cm_reports` | `id`, `site_id`, `space_id`, `target_type` (message, post, comment, member, space), `target_id text`, `target_author uuid`, `snapshot jsonb` (the content at report time), `reporter_id` FK set null, `notifier jsonb` (public form: name, email, explanation, good faith), `reason` (13 codes of 9.3), `details` (500), `priority smallint` (0 to 3), `status` (open, actioned, dismissed, escalated), `is_notice bool`, `ip_hash`, `assigned_to`, `resolved_by`, `resolved_at`, `action_id`, `legal_hold`, `created_at` | unique (target_type, target_id, reporter_id) where reporter_id is not null; (site_id, status, priority, created_at); (space_id, status, priority, created_at); (target_type, target_id) |
| `cm_appeals` | `id`, `action_id` FK, `user_id` FK cascade, `body` (1,000), `status` (open, upheld, reversed), `decided_by`, `decided_at`, `decision_note` (500), `created_at` | unique (action_id); (status, created_at) |
| `cm_blocks` | `id`, `user_id` FK cascade, `other_id` FK cascade, `kind` (mute, block), `created_at` | unique (user_id, other_id); check user_id <> other_id |
| `cm_filter_terms` | `id`, `term`, `lang`, `category` (abuse, sexual_idol, private_life, sasaeng, contact, self_harm, lyrics, spam), `action` (block, hold, flag, care), `near_name bool`, `note`, `created_by`, `created_at` | unique (term, category); seeded with the owner-reviewed starter lists (configuration, not activity) |
| `cm_filter_hits` | `id`, `user_id`, `category`, `channel_kind`, `at` | (user_id, at desc); purged after 30 days |
| `cm_link_allow` | `id`, `domain` (`^[a-z0-9.-]+$`), `site_id` (null = every site), `note`, `added_by`, `added_at` | unique (domain, site_id) |
| `cm_gif_media` | `id`, `provider` (klipy, fixture), `gif_id text` (`^[A-Za-z0-9_-]{1,64}$`), `title text` (200), `tags text[]` (20 max), `rating text`, `w smallint`, `h smallint`, `thumb_url`, `thumb_loop_url`, `still_url`, `loop_url`, `webm_url` (https, host in the provider's media host list, checked by the RPC), `resolved_at`, `sent_count int default 0`, `last_sent_at`, `blocked bool default false`, `gone_at` | unique (provider, gif_id); (resolved_at) where sent_count = 0 |
| `cm_gif_blocks` | `id`, `kind` (gif, term), `provider`, `gif_id`, `term text` (normalised, 50), `rule` (R1 to R10, S1 to S3), `reason` (500), `places_removed int`, `action_id` FK cm_mod_actions, `created_by`, `created_at`, `lifted_at`, `lifted_by` | unique (provider, gif_id) where kind = 'gif' and lifted_at is null; unique (term) where kind = 'term' and lifted_at is null; check kind = 'gif' and gif_id is not null or kind = 'term' and term is not null |
| `cm_rate_buckets` | `id`, `user_id` FK profiles cascade, `bucket text` (gif_search, gif_search_day, gif_trending), `window_start timestamptz`, `hits smallint` | unique (user_id, bucket, window_start) |

**Growth and operations**

| Table | Columns | Indexes and constraints |
|---|---|---|
| `cm_space_requests` | `id`, `site_id`, `target` (a group slug, or `lounge` on the hub), `group_id`, `user_id` FK cascade, `would_moderate bool`, `created_at`, `withdrawn_at` | unique (site_id, target, user_id); (site_id, target) where withdrawn_at is null |
| `cm_mod_applications` | `id`, `user_id` FK cascade, `site_id`, `target`, `answers jsonb`, `adult_confirmed bool`, `code_accepted_at`, `status` (submitted, interview, accepted, declined, withdrawn), `reviewed_by`, `reviewed_at`, `note` (500), `created_at` | (status, created_at); (user_id) |
| `cm_invites` | `id`, `space_id` FK cascade, `code_hash` (SHA-256 hex), `max_uses`, `uses`, `expires_at`, `created_by`, `created_at` | unique (code_hash) |
| `cm_stats_daily` | `id`, `site_id`, `space_id` (null = whole site), `day date`, `messages`, `posts`, `comments`, `posters`, `new_members`, `reports`, `actions jsonb` (by kind), `median_review_s` | unique (site_id, space_id, day) with nulls not distinct |
| `cm_digest_sends` | `id`, `user_id` FK cascade, `week date`, `sent_at` | unique (user_id, week) |

Helper functions (SQL, `stable`, SECURITY DEFINER, `set search_path = public`): `cm_role_in(space, uid)` (owner,
global_admin, space_admin, moderator, probation, member or null), `cm_active_sanction(uid, space)` (kind and ends_at, space or
community scope), `cm_is_member(space, uid)` (active member and no active ban), `cm_can_read_channel(channel, uid)`,
`cm_tier(space, uid)` (new, member, trusted, staff), `cm_eligible_voter(uid)`, `cm_topic_ok(topic)`.

### 11.3 Row Level Security

| Table | anon | authenticated | Writes |
|---|---|---|---|
| `cm_spaces` | select where status <> 'closed' | same | RPC only |
| `cm_channels` | select where space visible and read_role <> 'staff' | same, plus staff rooms when `cm_role_in` is staff | RPC only |
| `cm_members` | select rows where role <> 'member' (the public moderator list) | own rows, plus the same | RPC only |
| `cm_staff` | select (the Owner flair) | select | owner console only |
| `cm_profiles`, `cm_sanctions`, `cm_appeals`, `cm_blocks`, `cm_poll_votes`, `cm_event_reminders`, `cm_space_requests`, `cm_mod_applications` | none | own rows (user_id = auth.uid()) | RPC only |
| `cm_posts` | select where status = 'visible' and space visible | same, plus own held rows | RPC only |
| `cm_hearts` | none | own rows (to draw "you hearted") | RPC only |
| `cm_link_allow`, `cm_events` (scheduled) | select | select | RPC only |
| `cm_messages`, `cm_comments`, `cm_reactions`, `cm_pins`, `cm_reads`, `cm_age`, `cm_reports`, `cm_mod_actions`, `cm_message_edits`, `cm_post_edits`, `cm_filter_terms`, `cm_filter_hits`, `cm_invites`, `cm_stats_daily`, `cm_digest_sends`, `cm_gif_media`, `cm_gif_blocks`, `cm_rate_buckets` | none | none | RPC only; reads through redacting RPCs |
| `realtime.messages` | none | policy `cm_receive` (select): `extension = 'broadcast' and cm_topic_ok(realtime.topic())` | no insert policy: clients cannot broadcast |

Why messages and comments have no select policy: RLS cannot redact a column, and a hidden message's text must never reach a
member. `cm_history` and `cm_post_comments` return tombstones ("deleted", "removed") without text. Staff tools read the
text with the service role behind the staff check.

Grants: every `cm_*` function: `revoke all ... from public, anon, authenticated`, then `grant execute` to `service_role` (writes,
staff reads, cron) or to `authenticated` (`cm_history`, `cm_around`, `cm_member_search`, `cm_reactors`, `cm_viewer_state`,
`cm_mark_read`, `cm_my_notice`) or to `anon, authenticated` (`cm_post_comments`, `cm_request_board`).

### 11.4 RPCs

Write RPCs (service role; `p_actor` is the verified user id from the route). Every one starts with the same preamble:
actor exists, `not is_editorial(p_actor)`, `profiles.banned_at is null`, then its own checks. Errors are raised with a stable
code in `MESSAGE` (`cm:<code>`) that the route maps to JSON.

| RPC | Checks (beyond the preamble) | Effect |
|---|---|---|
| `cm_onboard(p_actor, p_birth_ym, p_rules_version)` | no `cm_age` row yet (else `cm:age_locked`); date valid | writes `cm_age`, `cm_profiles` (band, rules, onboarded_at); returns the band |
| `cm_accept_rules(p_actor, p_version)` | version is current | updates `cm_profiles` |
| `cm_join(p_actor, p_space)` | onboarded, band 15_17 or 18p, rules current, space open, access open or invite redeemed, no community ban, no space ban, site stamp exists | upserts `cm_members` (active), `member_count` |
| `cm_redeem_invite(p_actor, p_code)` | hash matches, not expired, uses left | membership with `joined_via` invite |
| `cm_leave(p_actor, p_space)` | member; space admins cannot leave while sole admin | status left |
| `cm_send(p_actor, p_channel, p_kind, p_body, p_entities, p_embed, p_reply_to, p_nonce, p_hold)` | member; no mute or ban; channel open, kind chat or event, inside its dates; `min_write_role`; slow mode (staff exempt) else `cm:slow_mode` with `retry_after`; tier rate limits (counts on the author index) else `cm:rate_limited`; mentions per tier; reply target in the same channel and visible; nonce already used: return the existing row; with `p_gif`: kind text, channel kind not `mod`, tier not new, the GIF cap, the media row exists and is not blocked, same id within 60 s refused (17.5) | `update cm_channels set last_seq = last_seq + 1 ... returning last_seq` (serialises per room), insert with that seq and status visible or held, counters, `last_activity_at`, mention and reply notification rows |
| `cm_edit_message`, `cm_delete_message` | author; edit window 15 min; not hidden | edit history row; tombstone |
| `cm_react(p_actor, p_message, p_reaction, p_on)` | member, can write; not blocked by the author | upsert or delete; returns counts |
| `cm_pin(p_actor, p_message, p_on)` | staff (not probation); max 5 | pins; audit |
| `cm_mark_read(p_channel, p_seq)` (authenticated, `auth.uid()`) | member | upsert `cm_reads` (monotonic) |
| `cm_post_create(...)`, `cm_post_edit`, `cm_post_delete` | member; tier daily cap; flair allowed; poll only trusted or staff; held when new and (account very new or zero plays) or when `p_hold` | insert, poll, counters |
| `cm_comment(..., p_gif)`, `cm_comment_edit`, `cm_comment_delete` | member of the post's space; post visible and not locked; depth rule; the GIF checks of `cm_send` | insert, counts, notification rows |
| `cm_heart`, `cm_poll_vote` | member; once | counts; vote |
| `cm_report(p_actor null, ...)` | one per reporter and target; reporter not paused; public notices carry `notifier` and `ip_hash` | snapshot, priority, auto-hide rule (9.3) which calls `cm_mod_apply` as `system` |
| `cm_block(p_actor, p_other, p_kind, p_on)` | not self | upsert or delete |
| `cm_mod_act(p_actor, p_action, p_space, p_target_type, p_target_id, p_rule, p_reason, p_duration, p_report)` | actor role allows the action (the 6.2 matrix, mirrored in `lib/community/permissions.ts`, a test compares both); probation limits; target is not of equal or higher role; reason present for any restriction | content status, sanction row, report resolved, `cm_mod_actions` row, `cm_mod` notification row; returns the notice id |
| `cm_appeal(p_actor, p_action, p_body)`, `cm_appeal_decide(p_actor, p_appeal, p_outcome, p_note)` | the action targets the actor and is under 6 months old; decider is not the original actor and has the role | appeal row; on reversal: restore, lift, audit |
| `cm_channel_create`, `cm_channel_update`, `cm_space_update` | space admin or above; 4.2 limits; space rules go to `rules_extra_pending` until the owner approves | rows, audit |
| `cm_grant_role`, `cm_revoke_role` | space admin grants moderator (probation 30 days set); only the owner grants space_admin; target is a member, 18+, not Team, at most 2 spaces | `cm_members.role`, audit, `cm_role` notification |
| `cm_event_upsert`, `cm_event_remind` | staff; one open event room per space | rows |
| `cm_vote_request(p_actor, p_site, p_target, p_on, p_would_mod)` | eligible voter; at most 3 active votes per site; target has no open space | upsert or withdraw |
| `cm_apply(p_actor, ...)` | 18+ band, account 30+ days, no sanction in 90 days, one open application | row |
| `cm_gif_gate(p_actor, p_space)` | onboarded, member, no mute or ban, `cm_tier <> 'new'` (17.5) | `ok` or the reason code |
| `cm_gif_media_upsert(p_rows jsonb)` | at most 50 rows, shape and host regex | upsert on (provider, gif_id); a blocked row stays blocked |
| `cm_gif_block(p_actor, p_provider, p_gif_id, p_rule, p_reason, p_report)` | role moderator or above, not probation, aal2 (checked by the route); rule and reason present | inserts `cm_gif_blocks`, tombstones every carrier, one `cm_mod_actions` row and one `cm_mod` notification per affected author; returns `{ places, channels }` |
| `cm_gif_unblock(p_actor, p_block)`, `cm_gif_term_upsert(p_actor, p_term, p_on)` | owner or global admin | lifts a block or a blocked search word; tombstones stay |
| `cm_gif_blocklist()`, `cm_rate_take(p_actor, p_bucket, p_window_s, p_max)` | | the block list; a rate bucket returns 0 or `retry_after` |
| Owner only: `cm_space_create`, `cm_space_set_status`, `cm_staff_set`, `cm_filter_upsert`, `cm_link_upsert`, `cm_rules_extra_approve` | called by `/api/admin/community/*` after `requireAdmin('api')` | rows, audit with `actor_role = 'owner'` |
| Cron: `cm_daily(p_day)`, `cm_daily_thread(p_site, p_quiz, p_day)` | service role | stats, trusted and band recompute, quiet flags, role decay, event archive, retention purge (sets `cm.purge` locally) |

Read RPCs: `cm_history(p_channel, p_before_seq, p_after_seq, p_limit <= 100)`, `cm_around(p_channel, p_seq, p_radius <= 50)`,
`cm_post_comments(p_post, p_cursor, p_limit <= 100)`, `cm_member_search(p_space, p_prefix)` (8 rows, members only, skips
fans who blocked the viewer), `cm_reactors(p_message, p_reaction)` (20 rows), `cm_viewer_state(p_site)` (onboarded, band
allows community, rules current, sanctions, joined spaces with role and unread dot), `cm_request_board(p_site)` (per target:
exact votes, active voters, moderators ready, viewer's vote), `cm_my_notice(p_id)`; staff (service role): `cm_queue`,
`cm_audit`.

Action list of `cm_mod_actions.action`: hide, restore, approve, delete, warn, mute, unmute, ban, unban, community_mute,
community_ban, lift, lock, unlock, pin, unpin, feature, unfeature, move, mark_spoiler, flair, slow_mode, lockdown,
age_hold, channel_create, channel_update, channel_archive, role_grant, role_revoke, space_create, space_open, space_rest,
space_reopen, space_close, rules_update, filter_update, link_update, report_dismiss, appeal_decide, escalate, gif_block,
gif_unblock.

### 11.5 Realtime

**Choice: Broadcast on private topics, sent by the server.** Postgres Changes authorises every change against every
subscriber on a single thread (Supabase docs: use Broadcast above about 3,000 concurrent subscribers on the same changes), and
it would stream rows we must redact. Client-sent Broadcast would skip the filter. The repo already runs the exact pattern
for the Live mode.

| Topic | Who may join (policy `cm_topic_ok`) | Events |
|---|---|---|
| `cm:c:{channel_id}` | `cm_can_read_channel(id, auth.uid())`: active member, no ban, staff room only for staff | `m` new message, `e` edit, `d` removed (deleted or hidden, no text), `r` reaction counts, `p` pins, `s` room state (slow mode, lock), `gif_removed` a GIF was blocked (`{ p, id }`, 17.8) |
| `cm:u:{user_id}` | `auth.uid()` is that user | `n` a notification arrived (toast and dot), `k` kick (ban or mute in a space: leave or close the composer) |

Payload of `m` (under 4 KB): `{id, seq, kind, author:{id, handle, name, avatar, flair}, body, entities, embed, reply:{id,
handle, snippet} | null, at}`. Never an email, never the age band.

Policy (sketch, the worker writes the real file in C02):

```sql
create or replace function public.cm_topic_ok(p_topic text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return false; end if;
  if p_topic ~ '^cm:c:[0-9]{1,18}$' then
    return public.cm_can_read_channel(substring(p_topic from 6)::bigint, v_uid);
  elsif p_topic ~ '^cm:u:[0-9a-f-]{36}$' then
    return substring(p_topic from 6)::uuid = v_uid;
  end if;
  return false;
end $$;
create policy cm_receive on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.cm_topic_ok((select realtime.topic())));
```

The policy ORs with the Live mode's `live_rooms_receive`; each function returns false for the other's topics.

**Server send:** a new module `lib/community/server/send.ts` that posts to `/realtime/v1/api/broadcast` with the service key,
several messages per call (the message plus mention pings), 4-second timeout, never failing the write (the client catches up
by sequence). `lib/live/server.ts` stays untouched.

**Client protocol** (`lib/community/chat-store.ts`, one store per room, unit-tested without a socket):

1. The page renders the last 50 messages (members) and the store keeps `lastSeq`.
2. Load the Supabase browser client lazily (as `components/live/client.ts` does), `realtime.setAuth()`, subscribe to
   `cm:c:{id}` with `private: true`, `broadcast: { self: false }`, and to `cm:u:{me}` once per tab.
3. On SUBSCRIBED: fetch `after_seq = lastSeq` (the gap between render and subscribe).
4. On `m`: `seq == lastSeq + 1` append; `seq > lastSeq + 1` fetch the gap; `seq <= lastSeq` drop (duplicate). Edits and
   deletes for unknown ids wait in a small pending map for 10 s.
5. Own messages: optimistic row keyed by `client_nonce`, replaced by the POST answer; the echo is dropped by id.
6. Socket refused, CHANNEL_ERROR or TIMED_OUT: poll `after_seq` every 4 s while the tab is visible, every 20 s when not;
   retry the socket after 5, 15, 45 s, then every 2 minutes. The header says "Updates every few seconds" instead of "Live".
7. Tab hidden for 2 minutes: unsubscribe (frees a connection). Visible again: subscribe and fill the gap.
8. Token refresh: supabase-js sends the new JWT on the channel, which re-checks the policy. Access is cached per connection
   (Supabase docs), so a ban also sends `k` on the personal topic, and the client leaves at once.
9. Memory: keep at most 500 messages per room; virtualise the list above 200 rows.

**No presence, no typing indicator** at launch: Pro allows 50 presence messages a second, and "2 online" advertises emptiness.

**Limits that matter** (Supabase Realtime limits page): Pro with the spend cap on: 500 concurrent connections, 500 messages a
second, 500 channel joins a second, 100 channels per connection, broadcast payload 3,000 KB. Pro without the spend cap: 10,000
connections, 2,500 messages a second. The owner's org has the spend cap **on** (DECISIONS-LOG 2026-09-22), and the Live mode
shares the same 500. Budget rule: one socket per tab, only on chat pages, freed when hidden. Alert at 350 peak connections
(owner reads the Realtime report weekly); at 2 weeks above 350 the owner decides on the spend cap (K-12).

### 11.6 Cost model (Supabase Realtime only; DB and Vercel at the end)

Prices (Supabase Realtime pricing page): Pro includes 500 peak connections and 5 million messages a month; overage $10 per
1,000 peak connections and $2.50 per million messages. A broadcast counts 1 sent + 1 per receiving client (server REST sends
are not counted as a subscriber).

| Scenario | Peak connections | Sends a month (messages + 30% edits, reactions, pins) | Average receivers | Billed messages | Realtime overage a month |
|---|---|---|---|---|---|
| Launch (expected) | 30 to 80 | 15,000 | 12 | 0.2 M | $0 |
| 1,000 concurrent (spend cap off) | 1,000 | 390,000 (300k chat messages) | 60 | 23.8 M | ~$5 to $10 connections + ~$47 messages = ~$55 |
| 10,000 concurrent (spend cap off) | 10,000 | 3.9 M (3M chat messages) | 250 | 979 M | ~$95 connections + ~$2,435 messages = ~$2,530 |

Reading: at 1,000 concurrent the cost is small. At 10,000 concurrent the message fan-out dominates and the 2,500 messages a second
ceiling is reached at peaks (one 250-viewer room at 10 messages a second is already 2,500 deliveries). The plan for that scale,
written now so nobody is surprised: cap a room's live audience at 500 sockets (beyond: catch-up mode by polling every 10 s),
automatic slow mode 10 s above 300 viewers, reactions sent as one batched count update per message every 2 s, and a review of
the Team plan or a dedicated realtime service. Postgres at 10k concurrent: about 1.2 writes a second on average, 50 at peaks,
well inside a Small compute; history reads on join are index range scans. Vercel: one function call per write (~150 ms); measure
with the usage page before promising a number.

### 11.7 Pagination and reads

- Chat: keyset on `seq` (`before_seq`, `after_seq`, `around`), 50 per page, max 100.
- Boards: keyset on `(created_at, id)` for New, `(hot_score, id)` for Hot, 20 per page; Top uses `heart_count` with a date
  window and keyset `(heart_count, id)`.
- Comments: top-level 50 by keyset, children inline up to 3 per parent with "N more replies".
- Community homes and space overviews: server-rendered with `revalidate = 30` for the public parts; the viewer state
  (joined, unread dots, sanctions) is a client island calling `/api/community/me` (the repo rule: page static or ISR,
  personal bits are client islands).
- The owner console writes from the kpopquiz.org admin build; community pages of the other builds use `revalidate = 30`, so a
  console change (a space opened, a room renamed) shows on OtakuQuiz and the hub within 30 seconds without a cross-site
  revalidation route (the gap ADMIN-2 section 2 points out for other pages).
- Hub reads across sites use an explicit multi-site scope helper (the `check-site-scope` gate stays clean; ADMIN-2 plan
  section 2 already calls for an explicit-site variant of `forSite`).

### 11.8 Rate limiting

- In the RPC, by counting the author's recent rows on `(author_id, created_at desc)`: cheap, transactional, no new store.
  Slow mode reads the author's last message in the room on the same index. Limits are the 6.3 table, mirrored in
  `lib/community/limits.ts` (a test compares the SQL constants and the TS ones).
- GIFs: the cap of 17.3 is counted in `cm_send` and `cm_comment` on the GIF index; searches use `cm_rate_buckets` through `cm_rate_take` (60 s and 24 h windows, 17.4).
- In the route, before any database call: a per-IP limiter for the public notice form (hashed IP with `NET_IP_HASH_SALT`,
  5 an hour).
- At the edge: one Vercel Firewall rate-limit rule on `/api/community/*` (owner click K-11), e.g. 120 requests a minute per IP.

### 11.9 Moderation hooks

- Filter verdicts come into the RPC as `p_hold` (category) or never reach it (block). Every block writes one
  `cm_filter_hits` row (no text) so repeat attempts are visible to staff.
- The auto-hide rule lives in `cm_report` (one transaction).
- Every `cm_mod_act` inserts a `cm_mod` notification row (service notice, bypasses the preference gate like
  `quiz_correction`), returns the notice id; the route sends the email for heavy cases and the `k` kick for bans and mutes.
- GIF blocks write `cm_mod_actions` (`gif_block`) and one `cm_mod` notice per affected author (17.8).
- Account deletion (C07) and the export include `cm_*` content.

### 11.10 Crons (vercel.json)

| Path | Schedule (UTC) | Does |
|---|---|---|
| `/api/cron/community-daily-thread` | `20 0 * * *` | daily threads in open Lounges (after `ensure-daily-quiz` at 00:05) |
| `/api/cron/community-daily` | `35 3 * * *` | `cm_daily`: stats, trusted, bands, quiet, role decay, events archive, retention purge, indexability refresh, IndexNow outbox for changes |
| `/api/cron/community-digest` | `17 8 * * 1` | weekly digest (opt-in only, `NET_COMMUNITY_EMAIL`) |

Sanctions expire lazily (every check compares `ends_at` with `now()`); no cron needed.

### 11.11 Flags (added to `O1_FLAGS` and `docs/o1/contracts/flags-env.md` in the same PR; `contract.test.ts` stays green)

| Flag | Scope | When on | When off (default) |
|---|---|---|---|
| `NET_COMMUNITY` | server | the new community pages, API routes and crons act for the site of the build | kpop and anime `/community` render exactly today's page; the hub `/community` is a 404; every new `/api/community/*` route answers 404 (`/api/community/fans` unchanged); crons answer `disabled` |
| `NEXT_PUBLIC_NET_COMMUNITY` | public | the twin: nav mention dot, entry points (quiz results, comments line, group hub card, hub tab target, Burrow line), client islands | none rendered; quiz and group pages keep their bytes |
| `NET_COMMUNITY_CHAT` | server | chat rooms, Realtime topics, send routes | spaces are boards only; the Chat tab is hidden; chat routes 404 |
| `NET_COMMUNITY_EMAIL` | server | the weekly digest only; safety mails follow `NET_COMMUNITY` (CM-1b MOD1) | no digest |
| `NET_COMMUNITY_INDEXING` | server | eligible featured posts are index, follow, in the sitemap and the IndexNow outbox | every post noindex, no sitemap entry |
| `NET_COMMUNITY_GIFS` | server | the GIF button, picker, the three GIF routes and GIF writes act (needs `NET_COMMUNITY`) | every GIF route answers 404, writes with a GIF answer 404 `gif_off`, existing GIFs render "GIF unavailable" with the alt text, `me.gifs.on` is false |
| `NET_COMMUNITY_GIF_PROVIDER` | server | `klipy` (production) or `fixture` (dev, CI, e2e) picks the adapter | unset or any other value: GIFs act as off |

Set per Vercel project (kpopquiz, otakuquiz, fandomverse): that is the "per site" switch. Inside a site, `cm_spaces.status`
and `access` switch one space at a time. Both UX flags (`NEXT_PUBLIC_UX_V1`, `NEXT_PUBLIC_UX_V12`) stay required.

### 11.12 Migrations (`docs/pending-migrations/community/`, owner-run, in order)

Format of every file (the L27 pattern): a header with What, Why, Rows, Needs, Verify lines (`-- Verify: <query>   expect
<value>`), Undo, `o1-transaction: single`, idempotent; then ONE `do $op$ ... end $op$;` block (safe to paste in the SQL Editor;
function bodies through `execute` with their own dollar tags), `set_config('lock_timeout', '5s', true)`, preconditions that
raise, and a self-check at the end that raises if the result differs. A rollback file each, refused while rows exist. A
`tests/` folder runs on `o1-dev` only through `scripts/o1/migrate-dev.sh` (which refuses production).

| File | Creates | Needs | Key Verify lines |
|---|---|---|---|
| `C01-core.sql` | `cm_staff`, `cm_spaces`, `cm_channels`, `cm_members`, `cm_profiles`, `cm_age`, `cm_mod_actions` (+ append-only trigger), `cm_sanctions`; helpers; policies; RPCs onboard, accept_rules, join, leave, viewer_state, grant and revoke role, channel and space update; owner RPCs space_create, set_status, staff_set | sites, profiles, groups, `is_editorial` | 8 tables with relrowsecurity t; policies listed; `select count(*) from cm_spaces` expect 0; an UPDATE on `cm_mod_actions` raises (tested inside a rolled-back block) |
| `C02-chat.sql` | `cm_messages`, `cm_message_edits`, `cm_reactions`, `cm_pins`, `cm_reads`, `cm_events`, `cm_event_reminders`; chat RPCs; `cm_topic_ok` and the `cm_receive` policy on `realtime.messages` | C01 | 7 tables t; `select policyname from pg_policies where schemaname = 'realtime' and policyname = 'cm_receive'` expect 1 row; `live_rooms_receive` still present |
| `C03-posts.sql` | `cm_posts`, `cm_post_edits`, `cm_comments`, `cm_hearts`, `cm_polls`, `cm_poll_votes`; triggers for counts; post RPCs | C01 | 6 tables t; GIN index on tsv present |
| `C04-safety.sql` | `cm_reports`, `cm_appeals`, `cm_blocks`, `cm_filter_terms` (+ starter rows), `cm_filter_hits`, `cm_link_allow` (+ base domains); report, mod_act, appeal, block, queue, audit, my_notice, filter and link RPCs | C01 to C03 | term rows per category as listed in the header; base domains count |
| `C05-growth.sql` | `cm_space_requests`, `cm_mod_applications`, `cm_invites`, `cm_stats_daily`, `cm_digest_sends`; vote, board, apply, invite RPCs; `cm_daily`, `cm_daily_thread` | C01 to C04 | 5 tables t |
| `C06-notifications.sql` | `creator_notifications_type_check` = the live list + `cm_mention`, `cm_reply`, `cm_comment`, `cm_space`, `cm_role`, `cm_mod`, `cm_appeal`; `gate_notification_prefs()` maps the first four to `community`, lets the last three through like `quiz_correction` | the live definitions (the file refuses if their md5 differs from the one it was written against: the worker reads production's at write time) | constraint text equals the expected list; gate md5 equals the new one |
| `C07-deletion.sql` | the passport deletion function(s) of 016 and 017 extended to tombstone `cm_messages` and `cm_comments`, delete posts (unless kept), sanctions, blocks, requests, applications, `cm_age`, `cm_profiles` | 016, 017 live (md5 guard) | a test deletion of a fixture account inside a rolled-back block leaves 0 rows of that user in `cm_*` except tombstones |
| `launch/LC01-launch-spaces.sql` | the owner's `cm_staff` row (username `mingi`, refused if Team); K-pop Lounge, BTS, Stray Kids, Anime Lounge, Bunnyverse Lounge, all `planned`, `access invite`; their board, #general, and one mod room per site | C01 to C05; `general-kpop`, `bts`, `stray-kids`, `anime-mix` exist | 5 spaces, 5 boards, 5 chats, 3 mod rooms; 1 owner row |
| `C08-legacy-import.sql` (optional) | copies v12 community threads and blogs (`origin = 'community'`, visible or featured) and their visible comments into `cm_posts` and `cm_comments` with `legacy_ref`; the matching space, else the site Lounge; legacy rows untouched | LC01 | count of imported = count of eligible legacy rows (the header prints the dry-run query to run first) |
| `launch/LC02-founding-badge.sql` (optional) | `badge_definitions` rows "Founding member" per site | owner says yes (O-6) | rows per site |

Moderators are never hard-coded in SQL: the owner appoints them in the console.

GIF Verify lines (17.5) join the files above:

- C01: `select column_default from information_schema.columns where table_name = 'cm_profiles' and column_name = 'gif_autoplay'` expect `true`
- C02: `select data_type from information_schema.columns where table_name = 'cm_messages' and column_name = 'gif'` expect `jsonb`; `select count(*) from pg_constraint where conname in ('cm_messages_gif_shape','cm_messages_gif_kind','cm_messages_has_content')` expect 3; `select relrowsecurity from pg_class where relname = 'cm_gif_media'` expect t and `select count(*) from pg_policies where tablename = 'cm_gif_media'` expect 0; inside a rolled-back block an insert with `gif = '{"p":"klipy","id":"a1","w":200,"h":200,"url":"https://x"}'` raises `cm_messages_gif_shape`
- C03: `select count(*) from pg_constraint where conname in ('cm_comments_gif_shape','cm_comments_has_content')` expect 2; inside a rolled-back block `cm_post_create` with 4 gif nodes raises `cm:gif_limit`
- C04: `select count(*) from pg_class where relname in ('cm_gif_blocks','cm_rate_buckets') and relrowsecurity` expect 2; `select has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute')` expect f; `select pg_get_constraintdef(oid) like '%gif_block%' from pg_constraint where conname = 'cm_mod_actions_action_check'` expect t; inside a rolled-back block `cm_gif_block` on a fixture GIF used by 1 message, 1 comment and 1 post returns `places = 3` and leaves 0 rows whose `gif->>'id'` is that id without `removed`

### 11.13 API routes (route handlers, `dynamic = 'force-dynamic'`, Origin check on every POST, PATCH, DELETE)

| Route | Method | Who | Notes |
|---|---|---|---|
| `/api/community/me` | GET | anyone | viewer state for islands |
| `/api/community/onboard` | POST | signed in | age + rules |
| `/api/community/spaces/[id]/join`, `/leave` | POST | signed in | join calls `ensure_membership` first on anime and hub |
| `/api/community/invites/redeem` | POST | signed in | beta |
| `/api/community/channels/[id]/messages` | GET, POST | members | `before`, `after`, `around`; POST runs filters then `cm_send` then broadcast |
| `/api/community/messages/[id]` | PATCH, DELETE | author | |
| `/api/community/messages/[id]/reactions` | GET, POST | members | |
| `/api/community/messages/[id]/pin` | POST | staff | |
| `/api/community/channels/[id]/read` | POST | members | |
| `/api/community/spaces/[id]/members` | GET | members | `q=` mention search |
| `/api/community/spaces/[id]/posts` | GET, POST | GET anyone, POST members | |
| `/api/community/posts/[id]` | GET, PATCH, DELETE | | |
| `/api/community/posts/[id]/comments` | GET, POST | | |
| `/api/community/comments/[id]` | PATCH, DELETE | author | |
| `/api/community/hearts`, `/polls/[id]/vote` | POST | members | |
| `/api/community/share-result` | POST | signed in | from the results screen: play id + space + line |
| `/api/community/cards/quiz` | GET | anyone | resolves a pasted quiz URL of the allowed site |
| `/api/community/reports` | POST | signed in | |
| `/api/community/notice` | POST | anyone | the public form, IP-hash limiter, honeypot |
| `/api/community/blocks` | POST | signed in | |
| `/api/community/requests` | GET, POST | GET anyone, POST eligible | |
| `/api/community/apply` | POST | 18+ | |
| `/api/community/notices/[id]`, `/appeals` | GET, POST | the notice's user | |
| `/api/community/events`, `/events/[id]/remind` | POST | staff, members | |
| `/api/community/mod/queue`, `/mod/actions`, `/mod/log`, `/mod/appeals/[id]`, `/mod/channels`, `/mod/spaces/[id]`, `/mod/roles` | GET, POST, PATCH | staff at aal2 | 404 for everyone else |
| `/api/community/gifs/search`, `/gifs/trending` | POST | member of the space, tier not new | 17.4; flag off = 404 |
| `/api/community/gifs/m/[provider]/[id]/[rendition]` | GET | anyone | the media proxy (17.6); 404 flag off or unknown, 410 blocked or gone |
| `/api/community/mod/gifs/block` | POST | moderator and above, not probation, aal2 | block a GIF everywhere (17.8) |
| `/api/admin/community/gifs` | GET, POST, PATCH | `requireAdmin('api')` | blocked GIFs, blocked search words, the still of a blocked GIF |
| `/api/admin/community/*` | all | `requireAdmin('api')` | spaces, status, staff, applications, requests, filters, links, sanctions, stats |
| `/api/cron/community-*` | GET | cron secret | 11.10 |

### 11.14 Components and modules

Shared components live in `components/community/cm/` and are imported by the kpop pages, their anime twins and the hub pages
(rule 18: no fork, props and tokens only). They use the UX v1 kit (`components/ux-v1/`: sheet, tabs, button, chip, avatar,
person-name, popover, toast, confirm-sheet, segmented, sign-in-sheet, team).

- **Home and spaces:** CommunityHome, HubCommunityHome, SpaceCard, SpaceInitials (colour initials, no logo), SpaceHeader,
  SpaceTabs, SpaceOverview, ChannelList, JoinButton, EventCard, EventEditor, RestingBanner, QuietNotice.
- **Chat:** ChatRoom (client), MessageList (virtualised), MessageRow, MessageBody (tokenizer renderer), ReplyQuote,
  ReactionBar, ReactionPicker, MentionMenu, Composer, SlowModeNotice, PinnedBar, UnreadDivider, JumpToLatest, LiveBadge,
  ConnectionState, SystemLine, QuizCard, ResultCard, ShareScoreSheet, GuestChatWall, HeldMessageNote.
- **Board and posts:** Board, PostCard, SortTabs, FlairChips, PostView, PostBody (doc renderer), SpoilerCover, SpoilerInline,
  PollBlock, CommentTree, CommentRow, CommentComposer, PostEditor, CoverPicker (library or generated), SpoilerLinePicker,
  FeatureBadge.
- **People and safety:** OnboardingFlow (RulesStep, AgeStep, AgeConfirm, LookStep, SpacesStep), AgeLocked, ProfileCard,
  ReportSheet, NoticePage, AppealForm, SanctionBanner, ReadOnlyBanner, SuspendedPage, NoticeForm (public).
- **Growth:** RequestBoard, RequestRow, VoteButton, GoalMeter (real numbers, floors), ApplyForm.
- **Staff:** ModQueue, QueueItem, ContextView, ActionSheet, NoticePreview, MemberManager, AuditLogTable, SpaceSettings,
  RoomEditor, ModStats; owner console pages (Spaces, CreateSpaceWizard, Roles, Applications, UnlockQueue, Filters with
  TermTester, Links, Escalations, Appeals, Sanctions, Stats).

GIFs (17.15): `components/community/cm/gifs/` (GifButton, GifPicker, GifGrid, GifAttachment, GifTile, GifAttribution), the editor `GifBlock`, the console GIFs tab; `lib/community/gifs/` (`provider.ts`, `providers/klipy.ts`, `providers/fixture.ts`, `config.ts`, `autoplay.ts`).

Modules in `lib/community/`: `types.ts`, `contract.types.ts`, `fake-store.ts` (the in-memory store every lane tests
against, like `lib/live/fake.ts`), `flags.ts`, `permissions.ts` (the 6.2 matrix as data, `can()`), `tiers.ts`, `limits.ts`,
`floors.ts`, `unlock.ts`, `quiet.ts`, `indexability.ts`, `slugs.ts` (reserved words), `age.ts` (band from month and year),
`filters/` (`engine.ts`, `normalise.ts` reusing `lib/verse/banned-match.ts`, `proximity.ts`, `contact.ts`, `links.ts`,
`lyrics.ts`), `chat-format.ts` (tokenizer), `doc-schema.ts` (TipTap restricted schema and server validator),
`spoilers.ts`, `chat-store.ts`, `realtime-client.ts`, `server/` (`rpc.ts`, `send.ts`, `notify.ts`, `notices.ts` (statement
of reasons builder), `email.ts`, `cards.ts`, `session.ts` (verified user and aal level)). Copy keys in `copy/kpop`,
`copy/anime`, `copy/hub` (site vocabulary from the registry).

### 11.15 Tests

- **Unit (vitest):** every cell of the 6.2 matrix (table-driven) and the SQL mirror test; tiers and limits; unlock, quiet and
  capacity; floors; indexability (each of the 7 conditions alone); age bands (month boundaries, the birthday month, 1900,
  future dates refused); reserved slugs against the 204 group slugs (fixture); chat tokenizer (XSS payloads, unclosed markers,
  nested spoilers, mention offsets); doc validator (unknown nodes, `javascript:` and `data:` links refused); the filter suite
  (60+ sentences in EN, FR, KO: 30 pass, 30 caught, including "dating sim", "Hotel Del Luna", "Airport Song", "Sexy Love",
  Scunthorpe); contact patterns; link allowlist; chat-store sequences (in order, gap, duplicate, own nonce, edit before
  message); the statement of reasons has its 6 parts for each action; no em or en dash in community copy; flags contract.
- **SQL (o1-dev, rolled-back transactions, `community/tests/*.sql`):** anon and authenticated cannot execute write RPCs; a
  non-member gets nothing from `cm_history`; a muted or banned member is refused by `cm_send`; each Team account is refused by
  every write RPC (a loop); a probation moderator cannot ban; a moderator cannot sanction a moderator; `cm_mod_actions`
  refuses UPDATE and DELETE; one report per reporter; auto-hide when enough reporters agree, faster for sasaeng; slow mode returns
  `retry_after`; `seq` strictly increasing under two concurrent sessions; `cm_topic_ok` true and false cases; under 15 cannot
  join; the second `cm_onboard` raises `age_locked`; the rules version is enforced; every file runs twice without change;
  every rollback runs.
- **E2E (Playwright, `e2e/community/*.spec.ts`, flags on, two browser contexts, writes only with `COMMUNITY_E2E_WRITES=1` in an
  `access invite` test space that exists on o1-dev only):** onboarding (rules, age, look, spaces); the under-15 lock; join and
  send; the second user sees it under 2 s; WebSocket blocked: polling still delivers; reply, reaction, mention, bell; slow
  mode countdown; a new member's link refused; contact details refused; a held sasaeng phrase visible to its author only and
  approved by a moderator; enough reports hide; a moderator action opens a notice with its 6 parts, the appeal is reversed by
  another moderator; ban and mute notices; a guest reads the board and sees the chat wall with no message text in the HTML; a
  spoiler cover follows `series_progress`; share score from a results screen; request vote; a resting space is read-only; the
  mod room is invisible to members; axe on every screen, light and dark, 390 and 1440, keyboard-only send.
- **GIFs (17.14):** unit, route, SQL, e2e (`e2e/community/gifs.spec.ts`) and axe cases listed in 17.14 join the suites above.
- **Parity:** flags off, 40 URLs against kpopquiz.org (`docs/release/snapshot.mjs`), known noise only.
- **Load (`scripts/community-load/chat-load.mts`, modelled on `scripts/live-load`):** 200 subscribers, 5 senders, 10 minutes on
  o1-dev: delivery loss under 0.5% and all recovered by gap fill, delivery p95 under 800 ms, the script refuses above 60% of
  the connection limit (as the Live script does).
- **Existing gates:** `tsc --noEmit`, `test:unit`, `next build` for kpop, anime and hub, `check:routes`, `check:indexability`,
  `check:sitemap-hygiene`, `check:metadata-dupes`, `check:orphans`, twins, `check-site-scope`, `check:docs-secrets`.

### 11.16 Performance budgets

| Measure | Budget |
|---|---|
| Send, own echo (POST answer) | p95 400 ms |
| Delivery to other members | p95 800 ms |
| `cm_history` 50 rows | p95 250 ms server time |
| Every RPC at today's size | p95 20 ms in the database (EXPLAIN ANALYZE attached for `cm_send`, `cm_history`, board lists, `cm_post_comments`, `cm_queue`, `cm_request_board`) |
| Chat island JavaScript | 80 KB gzip, Supabase client loaded lazily (as Live does); route total 170 KB |
| Space overview, board, post | server-rendered; TTFB p75 500 ms; LCP p75 2.5 s on a mid phone over 4G; CLS 0.05 (spoiler covers reserve their space); INP 200 ms |
| Memory | 500 messages per room, virtualised above 200 |
| GIFs (17.12) | picker island 14 KB gzip lazy; `GifTile` 3 KB in the chat island; `GifBlock` 4 KB lazy; search p95 150 ms on a cache hit and 700 ms on a miss; media route TTFB p95 400 ms; at most 3 GIFs play at once per list |

### 11.17 Security checklist (reviewed by a separate reviewer before merge)

No `dangerouslySetInnerHTML` in community code (a static test); every write RPC service-role only; every route uses
`auth.getUser()`; Origin check; no email, age or IP hash in any payload; reporter identity never sent to the reported fan;
link `rel="ugc nofollow noopener"`; staff actions need aal2; owner actions need `requireAdmin`; `cm_age` unreadable by any
client; invite codes stored as hashes; the Realtime policy refuses unknown topics; Team refusal in SQL and in TS. The GIF key is server-only and never in a response; the media route forwards no viewer header and accepts only rows the server resolved; no client-supplied media URL is stored (constraint); `media-src 'self'` on community pages.

---

## 12. The build: one lot, four lanes

The lot is "COMMUNITY-1". Steps, not dates (the owner's rule in `docs/o1/PLAN-LANCEMENT.md`: a step finishes, the next one
starts). At most 4 agents in parallel. The repo laws apply unchanged: RATCHET (never weaken a gate), NO PLACEHOLDER, owner-run
SQL, no push, no em dash, `tsc` green at every stop.

### 12.1 Lanes

| Lane | Owns (files no other lane edits) | Deliverables | Acceptance |
|---|---|---|---|
| **A. Data and contract** | `docs/pending-migrations/community/**`, `docs/community/CONTRACT.md`, `lib/community/contract.types.ts`, `lib/community/fake-store.ts`, `lib/community/server/rpc.ts`, the flag rows of `lib/site/registry.ts` and `docs/o1/contracts/flags-env.md` | 1) CONTRACT.md first: tables, RPC signatures, error codes (`cm:<code>` to JSON), Realtime topics and payloads, limits constants. 2) Types and the fake store implementing the contract in memory. 3) C01 to C07, LC01, C08, LC02 with rollbacks and Verify lines. 4) SQL tests on o1-dev. 5) EXPLAIN ANALYZE for the 6 hot queries. 6) The flags in the code list and the doc table. 7) GIFs (17.15): the C01 to C04 changes with Verify lines and rollbacks; in CONTRACT.md the `gif` shape, the GIF RPCs and error codes, the `gif_removed` event; types; the fake store (GIF columns, blocks, buckets, tombstone pass); the flag and env rows. | Every Verify line passes on o1-dev; SQL tests green; each file idempotent (second run changes nothing); rollbacks run; `contract.test.ts` green; the fake store passes the same contract tests as the SQL (one shared test list) |
| **B. Chat** | `components/community/cm/chat/**`, `lib/community/chat-format.ts`, `chat-store.ts`, `realtime-client.ts`, `server/send.ts`, `server/cards.ts`, `app/api/community/channels/**`, `messages/**`, `share-result`, `cards/**`, `e2e/community/chat-*.spec.ts`, `apps/quiz/scripts/community-load/**` | Chat room UI (desktop 3 panes, phone full screen), composer (formatting, mentions, quiz card paste, spoiler, slow mode, limits, held state), reactions, replies, pins, unread divider, jump to latest, liveness line, connection states and polling fallback, gap fill, share score from the results screen (the button itself is placed by Lane C), the Realtime send helper. GIFs (17.15): `lib/community/gifs/**`, `components/community/cm/gifs/**`, `app/api/community/gifs/**`, the composer and message row integration, ReplyQuote and pin bar text, `gif_removed` handling, the chat parts of `e2e/community/gifs.spec.ts`, the fixture files | e2e chat specs green (including WebSocket blocked); chat-store unit tests; load test within budget; bundle budget |
| **C. Spaces, posts, IA, SEO** | `app/(site)/community/**`, `app/sites/[site]/(anime)/community/**`, hub `app/sites/[site]/(hub)/community/**`, `components/community/cm/{home,space,board,post,editor,onboarding,people,requests,events}/**`, `app/api/community/{me,onboard,spaces,invites,posts,comments,hearts,polls,requests,events,blocks}/**`, `lib/community/{slugs,age,spoilers,doc-schema,indexability,floors}.ts`, `lib/ux-v1/a0/nav.ts` (dot only), `lib/site/registry.ts` (hub route map), TWINS rows, the entry points on quiz results, comments block, group hub and series pages, Burrow line, Settings section, `/u` Spaces row, notification renderers (`lib/notification-types.ts`), sitemap and TARGETS.md row | The 3 community homes, space overview, board, post page, editor (restricted TipTap), comments, hearts, polls, spoilers, events, request board, onboarding with the age step, profile card, block and mute, legacy routing (`[space]/[[...rest]]`, 301 and 410), SEO (metadata, robots, JSON-LD, sitemap, IndexNow outbox, the "From the fans" block on group hubs). GIFs (17.15): the comment composer and row integration, the `gif` node in `doc-schema.ts`, the editor `GifBlock`, `PostBody` rendering, the Settings switch, the excerpt builder in the notification renderers, the CSP header rows of community pages in `next.config.ts` | check:routes, twins, check:indexability, check:sitemap-hygiene, check:metadata-dupes, check:orphans, check-site-scope green; axe clean; flags-off parity 40/40 |
| **D. Safety and admin** | `lib/community/filters/**`, `permissions.ts`, `tiers.ts`, `limits.ts`, `unlock.ts`, `quiet.ts`, `server/{notify,notices,email,session}.ts`, `components/community/cm/{mod,safety,staff}/**`, `app/api/community/{reports,notice,notices,appeals,apply,mod}/**`, `app/(site)/admin/community/**`, `app/api/admin/community/**`, `app/api/cron/community-*/**`, the three `vercel.json` cron rows, `/community/rules` and `/community/report` pages, `docs/community/MOD-HANDBOOK.md`, `docs/community/RISK-ASSESSMENT.md` (draft for the owner), legal text drafts | The filter engine (first, it unblocks B and C), the permission matrix as code, the report sheet and public notice form, the queue, the action sheet with notice preview, sanctions and their banners, notices and appeals, the audit log view, space settings, the apply form, the owner console (spaces, roles, unlock queue, filters with tester, escalations, appeals, sanctions, stats), the crons, emails (digest, notices, P0 alerts), the transparency block, the handbook, the risk assessment draft, the terms and privacy paragraphs as PR text for the owner. GIFs (17.15): `filterGifQuery`, `filterGifMeta` and their suite, the 6.2 rows, the staff menu item and confirm sheet, `/api/community/mod/gifs/block`, the `gif_block` statement of reasons, queue and context rendering, the console GIFs tab and `/api/admin/community/gifs/*`, the purge lines in `cm_daily`, the privacy and R7 texts as PR text | filter suite green (60+ sentences); matrix test green; e2e moderation specs green; the admin lock tests extended to the new admin routes (404 for everyone but an aal2 admin); no email sent unless `NET_COMMUNITY_EMAIL` |

Shared files are owned by one lane each (the table), recorded in `docs/o1/OWNERSHIP.json` style. A lane that needs a change in
another lane's file writes a request (`docs/o1/requests/<lane>.md`), the pattern of run O1.

### 12.2 Steps and gates

| Step | What | Who | Gate to pass |
|---|---|---|---|
| S0 | Owner approves D-01 to D-30, answers O-1 to O-6 | owner | written go |
| S1 | Contract freeze: CONTRACT.md, types, fake store, filter engine signature, permissions data | A (with D for the engine signature) | reviewed by the orchestrator; B, C, D start only after it is merged into the lot branch |
| S2 | Parallel build on the fake store | A, B, C, D | each lane's acceptance |
| S3 | SQL applied to o1-dev; the fake store is switched off; integration e2e | A then all | all e2e green on o1-dev with flags on |
| S4 | Full gate: flags on and flags off, three builds, parity, security review of every RPC and policy, accessibility review, SEO review (rulebook checklist section 14 in the PR body) | orchestrator + reviewers | all green; PR body lists owner clicks |
| S5 | Owner: backup, paste C01 to C07 in order, run each file's Verify lines, paste results in the PR; merge; deploy with flags off; parity | owner | Verify results as expected; parity known-noise only |
| S6 | Owner: LC01; appoint the trained moderators in the console; flags on for the three projects; spaces stay `access invite`; invite codes to the beta group | owner | private beta 7 days without a missed P0, filter false-positive rate under 5% of held items |
| S7 | Soft launch: `access open` on the open spaces; entry points visible | owner | KPIs read weekly (13.3) |
| S8 | Optional: C08 legacy import, LC02 badge; `NET_COMMUNITY_EMAIL` after a clean week; `NET_COMMUNITY_INDEXING` after 4 weeks and 5 eligible featured posts | owner | each its own go |
| S9 | Every week: the unlock queue and rest proposals | owner | |

SQL order is fixed: C01, C02, C03, C04, C05, C06, C07 (S5), then LC01 (S6), then C08 and LC02 (S8). The code is inert
without the SQL (every reader fails closed to "community not live", as the v12 code does with `isMissingTable`), so S5 can
merge before or after the SQL; the safe order is SQL first, then merge.

### 12.3 Owner clicks (the complete list)

| # | Click | When |
|---|---|---|
| K-01 | Approve the decisions, answer O-1 to O-6 | S0 |
| K-02 | Check today's daily backup point exists; check usage is far from quota (the spend cap can freeze the project) | S5 |
| K-03 | Paste C01 to C07 in the Supabase SQL Editor, one by one; run the Verify lines; paste the results in the PR | S5 |
| K-04 | Merge the PR; check the deploy; read the parity report | S5 |
| K-05 | Vercel env on kpopquiz, otakuquiz, fandomverse: `NET_COMMUNITY=1`, `NEXT_PUBLIC_NET_COMMUNITY=1`, `NET_COMMUNITY_CHAT=1`; redeploy | S6 |
| K-06 | Read and sign the UK OSA risk assessment draft (illegal content, children's access) | before S6 |
| K-07 | Approve the terms paragraph (community section), the privacy additions (community content, age band, moderation records, retention), the rules page | before S6 |
| K-08 | Recruit: approve the in-app announcement to the top 100 players, post in the Discord server, interview applicants, appoint in the console | before S6 |
| K-09 | Make sure every appointed moderator turned on TOTP (the console shows it) | S6 |
| K-10 | Paste LC01; create invite codes in the console; send them | S6 |
| K-11 | Vercel Firewall: one rate-limit rule on `/api/community/*` | S6 |
| K-12 | Read the Supabase Realtime report weekly; at 2 weeks above 350 peak connections, decide on the spend cap | from S6 |
| K-13 | Flip `access` to open; later `NET_COMMUNITY_EMAIL`, then `NET_COMMUNITY_INDEXING` | S7, S8 |
| K-14 | Weekly: unlock queue, rest proposals, appeals older than 7 days, escalations | from S7 |
| K-G1 | Create the KLIPY partner account yourself (the "Create API Key" button of https://docs.klipy.com/ opens the Partner Panel; your email, your password). Create a platform "Bunnyverse" and a test API key with "Advertisements" off. Set the content rating to the strictest level offered. | before S2 ends (the fixture provider covers the build until then) |
| K-G2 | Email KLIPY support from that account and ask for a written yes or no on: (1) calling the API only from our server; (2) proxying media through our domain without forwarding the viewer's IP, with browser caching of 24 h; (3) caching search results 10 to 15 minutes and item metadata 24 hours; (4) the exact attribution for a web chat and a web post; (5) their data processing terms under the GDPR and where data is processed; (6) whether a per-user `customer_id` is required. Paste the answer (no key) into `docs/community/GIF-PROVIDER.md` in the PR. A "no" to (2) means GIFs do not ship. | before S6 |
| K-G3 | Vercel, the three projects: add `KLIPY_API_KEY` as a Sensitive env var (Production with the production key, Preview with the test key), and `NET_COMMUNITY_GIF_PROVIDER=klipy`. Redeploy. | S6 |
| K-G4 | In the KLIPY panel, request production access for the key: app category "community chat", monthly active users "under 1,000", a screen recording under 25 MB of the picker on the preview deployment. | during the S6 beta week |
| K-G5 | Vercel Firewall: one rate-limit rule on `/api/community/gifs/m/*`, 600 requests a minute per IP (added next to K-11). | S6 |
| K-G6 | Approve the privacy paragraph of 17.10 and the R7 text of 17.9 with K-07. | before S6 |
| K-G7 | `NET_COMMUNITY_GIFS=1` on the three projects after a clean beta week with GIFs on o1-dev and the preview; redeploy. | S7 |

---

## 13. Launch plan and KPIs

### 13.1 Launch phases

1. **Recruit** (before S6). Target: 2 moderators for BTS, 2 for Stray Kids, 1 for each Lounge besides the owner, at least
   one outside Europe's time zones. Channels: the Discord server (88 bias roles: the ARMY and STAY role holders first), an
   in-app announcement to the 100 most active quiz players of the last 30 days ("We are opening fan spaces. Want to help run
   one?"), quiz creators with the most plays. Never an email to people who did not opt in.
2. **Train.** The handbook, 5 scenario answers, a 20-minute interview, TOTP, a practice run in the o1-dev test space.
3. **Private beta (7 days, `access invite`).** The moderators, the owner and about 30 invited players (the most active
   players of BTS, Stray Kids and General K-pop quizzes, plus Discord members). Daily office hours. Exit criteria: no P0
   missed, held-item false positives under 5%, no crash, the first 10 posts in each space.
4. **Soft launch (`access open`).** Entry points on (results screen, comments line, group hubs, nav dot, hub tab). The
   first Friday "Quiz night in the K-pop Lounge" with the Live mode. No press, no paid promotion. The in-app announcement
   reaches existing players once (category announcements, mutable).
5. **Expansion by rule.** Weekly unlock review. The next K-pop candidates by plays: BLACKPINK, ILLIT, ENHYPEN, SEVENTEEN;
   they open when their four gates are green, not before. Anime series spaces open the same way.

### 13.2 Weekly rituals that create real activity

| Ritual | When | Run by |
|---|---|---|
| Office hours | 2 a week per space, fixed times shown in the viewer's zone | a moderator |
| Friday quiz night | weekly, a Live room linked from an event in the Lounge | the owner or a Lounge moderator |
| Daily thread "Quiz of the day" | every day, automatic, labelled | system |
| Welcome duty | every first post of a new member gets a human reply within 12 hours | the moderators |
| Comeback week room / episode night room | when an official date exists | space admins |
| "Your quiz, our space" | a creator shares their new quiz in the board with the Quiz talk flair | creators |

### 13.3 KPIs (real data, with floors)

| KPI | Definition | Source | Shown publicly? | Target at week 4 | Target at week 12 | If missed |
|---|---|---|---|---|---|---|
| Weekly active posters (WAP, north star) | distinct members with 1+ visible message, post or comment in 7 days, per site | `cm_stats_daily` | never as a headline | 20 (kpop), 5 (anime) | 50 (kpop), 15 (anime) | under 15 network-wide at week 8: freeze expansion, rest fandom spaces into the Lounge, rethink |
| Messages a week | visible chat messages | stats | in the transparency block (complete months) | 300 | 1,200 | more events, fewer rooms |
| Posts a week | visible board posts | stats | same | 10 | 40 | prompts, welcome duty |
| First-reply time | median time from a member's first message or post to a human reply | stats | no | under 1 h (active hours) | under 30 min | staff schedule |
| New member D7 | joiners who post again 2 to 7 days after their first post | stats | no | 25% (from 20 joiners) | 30% | onboarding review |
| Quiz loop | share of WAP who played a quiz in the same week | plays + stats | no | 60% | 60% | entry points review |
| Report handling | median time to resolve; P0 under 1 h | `cm_reports` | median in the transparency block | P0 100% under 1 h in active hours | same | more staff, on-call rota |
| Safety rate | reports per 1,000 messages; removals per 1,000 messages | stats | removals in the transparency block | under 10; under 30 | same | filter and rules review |
| Appeal reversals | reversed / decided | `cm_appeals` | yes (counts) | under 20% (from 5 appeals) | same | coaching |
| Ghost check | open fandom spaces that are quiet | quiet rule | no | 0 | at most 1 | the rest rule |
| Realtime headroom | peak concurrent connections | Supabase report | no | under 350 | under 350 or a decision | K-12 |

**Public floors** (`lib/community/floors.ts`, one place, the repo's MIN_BOARD habit):

| Number | Shown from | Below the floor |
|---|---|---|
| Space member count | 10 | "New space" |
| "Fans posted today" | 3 | nothing |
| "Live now" | 2 distinct writers in 10 minutes | "Last message 3 h ago" (the real time) |
| Poll results | 5 votes | "Results show from 5 votes" |
| Request votes | 5 | "Fewer than 5 fans asked so far. Be one of them." |
| Event reminders | 5 | nothing |
| Hearts, reactions, comments on one item | 1 (exact) | nothing |
| Transparency counts | complete month | "Numbers appear after the first full month." |
| Quiz plays on a card | the site's existing floor | nothing |

Never: an online counter, a "trending" label on a room with under 20 messages in the hour, a typed number, a seeded message,
a placeholder fan.

---

## 14. Screen list for the prototype designer

### 14.1 Ground rules for every screen

- Kit: the UX v1 shell and components of each site; kpop accent pink, OtakuQuiz orange, hub ink on cream (tokens in
  `lib/site/registry.ts` and `styles/sites/*/tokens.css`). Light and dark for every screen. Desktop 1440 and phone 390.
- Space identity: **colour initials** in the group's `display_color` and `text_color` (BTS "BTS", Stray Kids "SK", K-pop
  Lounge and Anime Lounge a lounge glyph drawn by us, Bunnyverse Lounge the rabbit mark). **No group logo, no idol or
  character picture.** Where a post cover appears, draw a grey box labelled "Licensed photo · credit line" or the generated
  cover (colour + title text).
- People: invented handles only (cast below) plus "mingi". No Team account appears inside a space (only the existing labelled
  "From the Team" strip on the kpopquiz.org community home).
- Text: no gossip, no rumours, no private life, no lyrics, no sexual innuendo in sample messages. Song and album titles are
  fine.
- Numbers: every number in a mock is sample data, annotated "sample". For every screen that shows a count, draw the floor
  variant too (14.3). Never draw an online counter.
- Copy: short, plain, no em dash, no en dash.
- GIF tiles are drawn placeholders (soft colour, 'GIF' label, play glyph), never a real GIF, never a provider logo.

**Cast**

| Handle | Display name | Who | Flair |
|---|---|---|---|
| mingi | Mingi | the owner | Owner |
| dawoon | Dawoon | space admin, K-pop Lounge | Admin |
| lucie_stay | Lucie | moderator, Stray Kids | Mod |
| teo_army | Teo | moderator (probation), BTS | Mod |
| kenji_op | Kenji | moderator, Anime Lounge | Mod |
| hanbyul_skz | Hanbyul | trusted member, Stray Kids | |
| mira_reads | Mira | member, writes blog posts | |
| sol_moa | Sol | member | |
| yuna_dive | Yuna | member | |
| noor_once | Noor | member | |
| pablo_atiny | Pablo | member, votes for an ATEEZ space | |
| emi_frieren | Emi | member, Anime Lounge | |
| rin_jjk | Rin | member, Anime Lounge | |
| jae_newbie | Jae | new member (first day) | |
| kai_lee | Kai | member aged 15 to 17 (nothing on screen says so) | |
| lil_bean | Bean | declared 13 (the locked screen) | |

### 14.2 Screens

Each entry: name, surface, devices, content, states, key interactions.

**S01 Hub community home** · hub · desktop, phone
- Content: H1 "Community". A world switch "All · K-pop · Anime". "Your spaces" row (signed in): STAY space (dot: new
  replies), K-pop Lounge, Anime Lounge, each with the site label ("on kpopquiz.org", "on OtakuQuiz"). Two columns: "K-pop on
  kpopquiz.org" (K-pop Lounge, BTS, Stray Kids cards: initials, fandom name, members "1,240 members" sample, "Last message 6
  min ago") and "Anime on OtakuQuiz" (Anime Lounge card; "Coming next: One Piece, 12 of 20 fans asked" request card). The
  Bunnyverse Lounge card: "One room for every fandom. Opens when fans ask for it." with the vote button and the goal meter.
  "Featured posts from both worlds": 3 post cards with site labels. "Coming up": next 2 events. Footer links: Rules, Request
  a space.
- States: guest (no "Your spaces", a "Sign in to join" band), loading (card skeletons), error ("We could not load the spaces.
  Try again."), empty featured ("No featured posts yet."), floor variants of every count.
- Interactions: world switch filters the columns; a kpop card opens kpopquiz.org through the passport jump (show the
  "Opening kpopquiz.org" transition); vote on the Lounge card; tap an event to set a reminder.

**S02 kpopquiz.org community home** · kpop · desktop (sidebar shell), phone (bottom tabs, Community active)
- Content: H1 "Community", line "Fan spaces, live chat and posts for every K-pop fandom." "Your spaces" (joined, dots).
  "Open spaces": K-pop Lounge, BTS (ARMY), Stray Kids (STAY). "Today": the daily debate card (existing) and the "Quiz of the
  day" daily thread card ("Daily thread · Automatic"). "Featured posts" (3). "Events" (Friday 19:00 CET Quiz night with
  @dawoon). "Ask for the next space": top 3 requests with real goal meters (BLACKPINK 22 of 30 sample). "From the Team"
  strip (existing, Team label). Bottom: the single Bunnyverse Lounge card (only when open).
- States: guest, signed in not onboarded ("Join a space to start"), loading, error, a space resting (greyed card "Resting"),
  floors.
- Interactions: Join from a card (opens S12/S13 when needed), open a space, vote, open the daily thread.

**S03 OtakuQuiz community home** · anime · desktop, phone
- Content: same structure with orange accent: Anime Lounge only as an open space; "Ask for a series space" with One Piece,
  Jujutsu Kaisen, Frieren rows (sample progress); the daily thread of the anime quiz of the day; events ("Episode night: not
  scheduled" state).
- States: as S02; "Only the Anime Lounge is open for now. Series spaces open when fans ask." empty state.
- Interactions: as S02.

**S04 Space overview: STAY space** · kpop · desktop, phone
- Content: header with "SK" initials, "Stray Kids", "STAY space", tagline, "1,240 members" (sample), Join button or
  "Joined" menu (notifications: Mentions and replies / Nothing; Leave). Tabs: Overview, Posts, Chat, About. Overview: welcome
  line by the space admin, pinned post "Welcome to STAY space. Read the rules, then say hi.", next event card ("Office hours
  with @lucie_stay, Friday 18:00 CET"), latest 5 posts, chat preview card ("#general · Live now · 8 fans posted today" or
  "Last message 3 h ago"), moderators row (avatars: @lucie_stay Mod, @mingi Owner).
- States: guest (Join prompts sign-in), joined, muted banner, space-banned banner, resting (read-only banner with the
  Lounge link), invite-only beta ("This space is in beta. Have an invite code?" field), loading, error, floors.
- Interactions: Join; tab switch; open chat; open a post; set a reminder.

**S05 Board: STAY space Posts** · kpop · desktop, phone
- Content: sort tabs New, Hot, Top (week, month, all), flair chips (All, Discussion, Blog, Analysis, Question, Quiz talk,
  Comeback, Fan project), search field, "Write a post" button. Post cards: flair, title, author, time, excerpt, hearts,
  comments, "Featured" badge on one, "Locked" icon on one, a held post visible only to its author ("Waiting for a moderator.
  Only you can see it."), a pinned Meta post at the top.
- States: empty board ("No posts yet. Ask the first question." with 3 prompt suggestions the fan writes themself), guest
  (read, Write prompts sign-in), loading, error, search with no result.
- Interactions: sort, filter, search, open a post, write.

**S06 Live chat: STAY space #general** · kpop · desktop 3 panes (rooms list, chat, details panel with the pins and the
  moderators; no online list), phone full screen with a room switcher sheet
- Content: room header "#general", topic "Everything Stray Kids", liveness "Live now", pin bar "Pinned: Welcome to STAY
  space...". Messages (sample): @hanbyul_skz "Just got 9/10 on the Stray Kids title tracks quiz. The 2019 one got me." +
  reactions Fire 3, Haha 1; @lucie_stay (Mod flair) replying with a quote: "Which one tripped you up?"; @sol_moa "@hanbyul_skz
  try the hard mode next" (the mention highlighted for hanbyul); a quiz card "Stray Kids title tracks · 10 questions · Play";
  a result card "@mira_reads scored 8/10 · Stray Kids title tracks · Beat it"; a system line "3 fans joined today: @jae_newbie,
  @noor_once, @kai_lee"; a message with an inline spoiler bar; a "Message deleted" tombstone; a "Removed by a moderator"
  tombstone; the "New messages" divider; "Jump to latest" pill. Composer with placeholder "Message #general".
- States: connected ("Live now" or "Last message 4 min ago"), reconnecting ("Reconnecting..."), polling ("Updates every few
  seconds"), loading history (skeleton rows), history error ("We could not load messages. Try again." never "No messages"),
  empty room ("Quiet in here. Say hi to STAY." with a suggestion), slow mode on (S08), guest wall (S17), not joined ("Join STAY
  space to chat"), muted (S22), locked room ("This room is locked by a moderator."), event room ended ("This room closed on 3
  Dec. Read only.").
- Interactions: send (optimistic row then confirmed), reply (swipe right on phone, hover action on desktop), react (picker
  with the 6 icons), mention autocomplete, tap a name (S18), long-press menu (Reply, React, Copy, Report, Edit and Delete for
  own, staff menu for staff), jump to a quoted message, scroll up loads older.
- GIF variant: see S39 and S40.

**S07 Chat details: reactions, mentions, message menu** · kpop · phone and desktop crops
- Content: the reaction picker with the 6 drawn icons and their names (Love, Haha, Shook, Crying, Fire, Cheer); the
  reactors list sheet ("Fire · @sol_moa, @yuna_dive, @noor_once"); the mention menu filtering "@ha" to @hanbyul_skz; the message
  menu for own message (Edit within 15 min, Delete), for another's (Reply, React, Report, Mute this fan), for staff (Hide, Warn,
  Mute, Ban, Pin).
- States: edit mode with "Editing · Esc to cancel"; edited label; mention limit reached ("You can mention 3 fans per
  message.").
- Interactions: each menu path.

**S08 Composer states** · kpop · phone first
- Content and states, one crop each: slow mode ("Slow mode is on: one message every 30 seconds." + countdown "You can send
  again in 0:18"); new member ("You are new here: links unlock after your first days. One message every 15 seconds.");
  link refused ("This link is not on our list. Ask a moderator to add it."); contact details refused ("Sharing contact details
  is not allowed here. Keep the chat on Bunnyverse."); blocked term ("This has words that are not allowed here. Edit it and try
  again. Nothing was sent."); held ("Waiting for a moderator. Only you can see this message." on the message itself); care card
  after a self-harm phrase (private to the author: "You matter. If you are thinking about hurting yourself, talk to someone now.
  Find a helpline near you." + link, and "A moderator may check in."); too long ("1,000 characters max. 1,120 now."); rate
  limited ("Slow down a little. Try again in 10 seconds."); offline ("You are offline. Your message will wait here.").
- Interactions: countdown, retry, edit.
- GIF variant: see S39 and S40.

**S09 Post page: a blog post** · kpop · desktop (text width), phone
- Content: breadcrumb "Community › STAY space › Posts"; flair "Blog"; title "Why ODDINARY is the turning point of Stray Kids'
  discography"; author @mira_reads, date, "12 min read"; the summary block (40 to 60 words); generated cover; body with an H2,
  a quote, a spoiler block, an embedded quiz card; "Fan post. Opinions are the author's." line; hearts 48, comments 23 (sample);
  Featured badge; actions Heart, Share, Report. Comments: sort Top/New, a 3-level tree (a level-3 reply "replying to @sol_moa"),
  a "Removed by a moderator" comment keeping its replies, "4 more replies", the comment composer.
- States: guest (comment box opens sign-in), locked ("Comments are closed on this post."), held (author view), deleted post
  (410 page design), loading comments, comment error, 0 comments ("Be the first to comment.").
- Interactions: heart, comment, reply, fold a branch, report, author's Edit and Delete, staff menu.
- GIF variant: see S39 and S40.

**S10 Anime post with a spoiler line** · anime · desktop, phone
- Content: Anime Lounge, flair Theory, title "One Piece: what the Egghead arc changes for the final saga", "Spoilers up to:
  Egghead" chip. For a reader whose progress is earlier: the card and body under a cover "Spoilers up to Egghead. Reveal" and
  "Set where you are" link. Comments with inline spoilers.
- States: covered (no progress or behind), revealed, progress set ahead (no cover), guest (covered by default).
- Interactions: Reveal (once per post), "Set where you are" sheet (arc list from the series, "I'm up to Wano").

**S11 Write a post** · kpop (and anime twin) · desktop, phone
- Content: space picker (prefilled), flair picker, title field (counter 8 to 120), the editor toolbar (bold, italic, strike,
  H2, H3, list, numbered list, quote, divider, spoiler, link, quiz card, poll for trusted members), body, cover picker
  ("Licensed photos of Stray Kids" grid with credit lines, or "Generated cover"), anime: spoiler line picker, summary field
  ("Needed if you want the post featured"), preview toggle, Publish.
- States: new member notice ("Your first post may wait for a moderator."), draft saved locally ("Draft saved"), validation
  errors, blocked words, link refused, publish success (toast + open post), held after publish, daily cap reached ("You can
  write 3 posts a day. Try again tomorrow."), poll locked for non-trusted ("Polls unlock for trusted members.").
- Interactions: format, insert quiz card by URL, add poll, pick cover, preview, publish.
- GIF variant: see S39 and S40.

**S12 Join from a space, guest** · kpop · phone, desktop
- Content: S04 with the Join tapped by a guest: the existing sign-in sheet ("Sign in to join STAY space" · Google · Discord ·
  Email on kpopquiz.org), then back on S04.
- States: sign-in error, cancelled.
- Interactions: sign in and return.

**S13 Onboarding 1: rules** · hub, kpop, anime (one shared design) · phone first, desktop centred card
- Content: steps "1 of 4"; title "Welcome to the community"; the 10 rules as short lines with codes (R1 Be kind...); "Read the
  full rules" link (sheet); checkbox (unticked) "I will follow these rules"; Continue (disabled until ticked).
- States: new rules version for a returning fan ("We updated the rules. Here is what changed." with the changed lines marked).
- Interactions: tick, continue, back.

**S14 Onboarding 2: your age** · shared · phone first
- Content: "When were you born?" month select, year select (empty, every year), helper "We ask once. It keeps the community
  safe for younger fans." (neutral, no age named); Continue. Then the confirmation for everyone: "You entered March 2009. Is
  that right? You cannot change it later." Yes / Change.
- States: incomplete, confirming, server error.
- Interactions: select, confirm, change before confirming.

**S15 Onboarding 3 and 4: your look, your spaces and alerts** · shared · phone first
- Content: step 3: the profile card preview (avatar, "Hanbyul", @hanbyul_skz, "Lv 12 · Stan"), "Edit in your passport" link.
  Step 4: suggested spaces from the fan's data ("Because Stray Kids is your bias group: STAY space"; "Because you play BTS
  quizzes: BTS space"; K-pop Lounge), each a checkbox off by default; alerts: "Mentions and replies in the bell" on, "Weekly email
  digest" off; Done.
- States: no suggestion (only the Lounge), already a member of some.
- Interactions: tick spaces, toggle alerts, done lands in #general with the hint.

**S16 Under-15 locked** · shared · phone, desktop
- Content: "The community is for fans 15 and over." "You can keep playing quizzes and daily games." Buttons: "Play the quiz of
  the day", "Back". Small: "Made a mistake? Contact us." For the under-13 variant: "We cannot keep an account for you. Your
  account will be deleted in 7 days. A parent or guardian can contact us." (owner decision O-2).
- States: 13-14 variant, under-13 variant.
- Interactions: links only.

**S17 Guest and not-joined views** · kpop · phone, desktop
- Content: board readable (S05) with sticky "Sign in to post"; chat tab shows the wall: room name, topic, "8 fans posted
  today" (floor), "Sign in and join STAY space to read and chat." No message text at all.
- States: signed in not joined ("Join to read the chat"), invite-only beta wall.
- Interactions: sign in, join.

**S18 Profile card** · all · desktop popover, phone sheet
- Content: avatar, "Lucie", @lucie_stay, Mod flair, "Lv 21 · Superfan", "STAY since Nov 2026", bias group chip, 3 showcase
  badges; actions View passport, Follow, Mute, Block, Report. Variants: a 15-17 member (@kai_lee: no bio, no links), the owner
  (@mingi, Owner flair), a staff viewer's card of a member with "Mod tools: 1 warning in this space".
- States: following, blocked ("You blocked this fan. Unblock"), muted, loading.
- Interactions: follow, mute, block (confirm sheet), report.

**S19 Notifications** · kpop (and twins) · bell dropdown desktop, /notifications phone
- Content: community items mixed with existing ones: "@lucie_stay mentioned you in #general", "@sol_moa and 2 others replied to
  your message", "@mira_reads commented on your post", "STAY space is open. You asked for it.", "A moderator removed your
  message. See why." (service, no mute toggle), "You are now a moderator of STAY space (30-day probation)." Settings link to the
  Community category.
- States: empty ("Nothing new."), loading, grouped, read and unread.
- Interactions: click opens the exact message or comment (highlighted), mark all read.

**S20 Report flow (fan)** · all · phone sheet, desktop modal
- Content: "Report this message"; reasons list (9.3); optional details field; Send. Done: "Thanks. A moderator will look at it.
  You will hear back if we act." Settings view "Your reports: 3 this month, 2 led to action".
- States: already reported ("You already reported this."), report paused ("You can report again in 7 days."), error.
- Interactions: pick, details, send.

**S21 Moderation notice and appeal** · all · phone, desktop
- Content: `/community/notices/123`: "We removed your message in #general of STAY space." Sections: What we did ("Removed. You are
  muted in this space for 24 hours, until 24 Nov 18:40."), Why ("Rule R2: talk about the work, not the private life."), The
  facts ("Your message said that a member was dating someone."), How we decided ("A moderator decided." or "Our filter held it,
  then a moderator decided."), Your message (visible only to you), Your options ("Appeal within 6 months" button; "You can also go
  to court in your country."). Appeal form (1,000 characters). Decided state: "Your appeal was reviewed by another moderator. We
  reversed the decision. Your message is back." or "We kept the decision."
- States: open, appeal sent, upheld, reversed, expired (after 6 months).
- Interactions: appeal, read.

**S22 Mute and ban states** · kpop · phone, desktop
- Content: composer replaced: "You are muted in STAY space until 18:40 (1 hour). Rule R5: fan wars. See the notice · Appeal";
  space-banned view of S04: "You cannot take part in STAY space until 12 Dec 2026. You can still read posts."; community
  suspended page: "Your community access is suspended until 22 Dec 2026." with the notice link; the kick moment in chat ("You
  were muted by a moderator.").
- States: timed, permanent ("permanent" wording), lifted early ("Your mute was lifted.").
- Interactions: notice, appeal.

**S23 Request a new space** · kpop, anime, hub · desktop, phone
- Content: H1 "Ask for a fan space"; how it works in 4 lines (votes, plays, moderators, room for one more); the viewer's 3
  votes ("You have 1 vote left"); search; rows: initials, group, fandom name, goal meter "Votes 22 of 30" (sample), "Moderators
  ready 1 of 2", "Fans active this fortnight 9 of 10", Vote / Voted, "I would help moderate" checkbox; "Ready" badge on a
  row; a resting space row with "Reopen goal 18". Hub version: the Bunnyverse Lounge row only.
- States: below floor ("Fewer than 5 fans asked so far. Be one of them."), not eligible voter ("You can vote once your account
  is 7 days old."), guest, all votes used, error.
- Interactions: vote, withdraw, tick "help moderate" (links to S24).

**S24 Moderator application** · kpop, anime · phone, desktop
- Content: target space, timezone, hours a week, languages, why (300), three scenarios with text answers, "I am 18 or older",
  "I accept the Moderator Code" (expandable), Submit. Submitted: "Thanks. Mingi reads every application. You will hear back
  within 7 days."
- States: not eligible (under 18 band, account under 30 days, recent sanction) with plain reasons, already applied, declined
  (reapply date).
- Interactions: submit, withdraw.

**S25 Moderator queue** · kpop · desktop first, phone usable
- Content: filters (All, Reports, Held, Flags, Appeals, Escalations), priority chips P0 to P3 with SLA timers ("P0 · 22 min
  left"), items: a held sasaeng message ("Do you know which hotel they..." partly blurred for staff, tap to reveal), a report
  cluster "3 reports · Insult · @x in #general", a flagged post (lyrics heuristic), an appeal. Item detail: context (10 messages
  before and after), author panel (account age, new member, sanctions in this space, prior reports), reporters (handles,
  reliability), action buttons.
- States: empty queue ("All clear."), loading, an item taken by another moderator ("Lucie is looking at this"), TOTP missing
  banner (read-only), P0 alert banner.
- Interactions: open item, approve, dismiss, act (S26), escalate, bulk select.

**S26 Mod action sheet** · kpop · desktop side panel, phone sheet
- Content: action (Hide, Warn, Mute 1 h / 24 h / 7 d, Ban 7 d / 30 d / permanent), rule picker (R1 to R10, S1 to S3), reason
  templates per rule with an editable text ("Your message spread a dating rumour about a member."), "Notify by email" auto
  state, the notice preview (S21 as the fan will see it), Confirm. Probation variant: Ban options disabled with "Probation:
  ask a space admin".
- States: missing reason, permission refused, success toast "Done. The fan got a notice."
- Interactions: choose, preview, confirm, undo within 10 s for hide.

**S27 Space admin settings** · kpop · desktop
- Content: tabs Rooms (list with drag order, #general, event room "Comeback week: 1 to 7 Dec", archive, create; slow mode
  select; lock), Welcome (welcome line, pinned post picker), Rules (3 space rules, "Waiting for the owner's approval" state),
  Staff (moderators with probation end dates, "away" markers, appoint from members with search, remove), Notices (join notices
  on or off), Stats (messages, posts, posters this week with floors, quiet status).
- States: validation errors, limit reached ("A space can have 1 open event room."), saved.
- Interactions: create event room, set slow mode, appoint a moderator (confirm, owner notified).

**S28 Audit log** · kpop · desktop
- Content: table: time, staff (handle and role), action, target (link), rule, reason, automated yes or no, duration, linked
  report or appeal. Filters by staff, action, date. Export CSV (owner only).
- States: empty, loading, end of history (24 months).
- Interactions: filter, open target.

**S29 Owner console: spaces** · kpopquiz.org/admin/community · desktop
- Content: table of spaces of all three sites (site, name, status, access, members, WAP, quiet flag, staff count); "Create
  space" wizard: 1 pick a group or series from `groups` (search, shows plays of 90 days from the stats source), 2 slug (auto,
  reserved-word check), name, fandom name, colours (from the group), 3 rooms (board and #general preset), 4 staff (choose from
  accepted applications), 5 checklist (2 moderators, TOTP on, rules, welcome line) and "Create as planned" / "Open".
- States: checklist incomplete (Open disabled with reasons), success, error.
- Interactions: create, open, rest, reopen, close, set access.

**S30 Owner console: roles and applications** · admin · desktop
- Content: applications list (status, target, timezone, hours), application detail with answers, notes, "Invite to interview",
  "Accept and appoint", "Decline" (with a message); staff list (role, spaces, probation end, actions last 30 days, reversal rate,
  TOTP on or off); global admins.
- States: none pending, probation review due.
- Interactions: accept, decline, appoint, revoke, extend probation.

**S31 Owner console: unlock queue** · admin · desktop
- Content: per site: capacity "Open fandom spaces 2 of 2 (WAP 18: next slot at 25)", the request rows with the four gates
  (Demand, Traffic, Supply, Capacity) green or grey with real numbers, "Ready" rows on top, "Open" button; rest proposals
  ("BTS space was quiet twice: 34 posts and 5 posters in 28 days. Rest?").
- States: nothing ready, capacity full.
- Interactions: open, rest, dismiss a proposal.

**S32 Owner console: filters, escalations, appeals, stats** · admin · desktop
- Content: Filters: tabs per category, term list with language and action, add term, a test box ("Paste a sentence: result
  hold · private_life · near a member name"), link
  allowlist. Escalations inbox (P0 first). Appeals older than 7 days. Stats: the 13.3 KPIs with denominators and windows.
- States: empty, saving, test results.
- Interactions: add, remove, test, resolve.
- GIF variant: see S39 and S40.

**S33 Events** · kpop · phone, desktop
- Content: event card on S04 and S02 ("Friday 19:00 CET · Quiz night in the K-pop Lounge · with @dawoon · Remind me"),
  event editor (title, kind, start, end, room, Live room code), the event room header ("Comeback week · until 7 Dec").
- States: reminder set, event live ("Happening now"), ended, cancelled.
- Interactions: remind, open the Live room, edit.

**S34 Empty and cold-start states (no fake activity)** · all · phone
- Content, one crop each: a new space ("New space. Be one of the first to post." with 3 prompts: "Introduce yourself", "Share
  your best quiz score", "Ask a question"); a quiet chat ("Last message 3 h ago. Start something."); a resting space; an
  empty board; a load failure ("We could not load this. Try again." never "No posts"); counts under floors (no number shown);
  the daily thread when the quiz of the day is missing (no thread, nothing drawn).
- Interactions: prompts open the composer with a placeholder, never a prefilled text.

**S35 Entry points in the quiz loop** · kpop, anime · phone, desktop
- Content: the quiz results screen with "Talk about it with STAY" and "Share my score" (sheet: pick the space, add a line,
  preview of the result card, Send); the comments block line "Longer chat? Join the STAY space"; the group hub "Fan space"
  card ("STAY space · 1,240 members · Open") and the "Ask for a BLACKPINK space · 22 of 30 fans asked" card; the Burrow result
  line "Talk about today's Kpopdle in the K-pop Lounge".
- States: no open space (Lounge wording), guest (Share opens sign-in), floors.
- Interactions: share, open.

**S36 Settings, Community** · all · phone, desktop
- Content: notifications per space, weekly digest, blocked fans and muted fans lists with Undo, "Leave all spaces", "Rules
  accepted on 23 Nov 2026", "Age declared on 23 Nov 2026 · Contact us to correct it", "Download my community data".
- States: empty lists, saved.
- Interactions: toggle, unblock, leave.
- GIF variant: see S39 and S40.

**S37 Public notice form** · all (signed out) · phone, desktop
- Content: "Report content to us"; link to the content; what is wrong (rules or illegal content); explanation; name and email
  (optional, "needed if you want an answer"); "I believe this notice is accurate and complete"; Send; acknowledgement page.
- States: validation, rate limited ("Too many notices from this connection. Try again later."), sent.
- Interactions: send.

**S38 Rules page with transparency** · all · desktop, phone (indexable trust page)
- Content: the 10 rules with examples ("OK: 'The MANIAC stage was incredible.' Not OK: 'Is she dating him?'"), how we enforce,
  appeals, who the moderators are (volunteers, the owner), the monthly transparency block (sample "October 2026" figures, or
  "Numbers appear after the first full month."), contact.
- States: no complete month yet.

**S39 GIF picker** · kpop (anime and hub twins share it) · desktop popover from the chat composer, phone sheet, the comment
composer, the editor's GIF block in Write a post
- Content: the GIF button in the composer ("GIF", aria "Add a GIF"); the picker: title "GIFs", search field "Search GIFs",
  chips "Happy", "Love", "Hype", "Wow", "Sad", "Thank you", "Dance", "LOL", heading "Trending" over a 2-column grid of GIF
  tiles (placeholders), the provider attribution in the footer; after a tap, the attachment above the composer (still,
  "Remove GIF", "Describe this GIF" field with "Helps fans who use a screen reader.", "Mark as spoiler"); the comment composer
  with the same button and a popover; Write a post: toolbar "GIF", an inserted GIF block with "Replace GIF", "Remove GIF",
  "Describe this GIF", the counter "2 of 3 GIFs".
- States: loading skeleton ("Loading GIFs"); results ("24 GIFs" in the live region); no result ("No GIFs for that. Try another
  word."); search blocked ("That search is not allowed here. Try another word."); care line after a self-harm search; error
  ("GIFs did not load. Try again." + "Try again"); rate limited ("Too many searches. Try again in 20 seconds."); new member
  locked ("You are new here: GIFs unlock after your first days."); offline ("You are offline. GIFs need a connection.");
  one GIF already attached ("One GIF per message."); post limit ("3 GIFs max in a post.").
- Interactions: tap GIF opens the picker (lazy); type to search (debounce 300 ms, min 1 character); a chip fills the search;
  tap a tile attaches it and closes the picker; Esc or tap outside closes; Remove GIF; edit the description; Send sends text
  and GIF together; in the editor, pick inserts a block at the cursor.

**S40 GIFs in use** · kpop · desktop chat and post, phone chat, crops
- Content: #general of STAY space: @sol_moa sends a GIF only message; @hanbyul_skz replies with text and a GIF, the reply quote
  "@sol_moa · GIF · Happy dance"; a post page comment with a GIF and a comment reply with a GIF; a blog post body with a GIF
  block; the bell list line "@sol_moa sent a GIF".
- States: playing (autoplay allowed); paused under reduced motion with the Play button ("Play GIF: Happy dance"); spoiler GIF
  ("Spoiler GIF. Tap to show."); "GIF removed" tombstone (with and without text); "GIF unavailable"; the Settings crop "Play
  GIFs automatically" with its help line; the staff message menu with "Block this GIF everywhere" and its confirm sheet;
  the toast "GIF blocked. Removed from 4 places." (sample); the owner console Filters, GIFs tab crop ("Blocked GIFs",
  "Blocked search words", "Block a search word", "Test a GIF search", "Unblock").
- Interactions: tap a tile to play or pause; tap a spoiler GIF to reveal; staff menu path to block; console unblock and add a
  word.

### 14.3 Floor variants to draw

Member count under 10, "posted today" under 3, "Live now" absent, poll under 5 votes, request under 5 votes, reminders under
5, transparency before the first full month. Every one of them replaces the number with the wording of 13.3, never with
a zero badge.

---

## 15. Owner questions (the plan has a recommendation for each)

| # | Question | Recommendation |
|---|---|---|
| O-1 | kpopquiz.org terms say 15+, OtakuQuiz terms say 13+, under one passport. | Community 15+ everywhere (this plan). Separately, pick one network age for quiz play; the simplest consistent line is 15 everywhere, which also matches France's age of digital consent. |
| O-2 | A fan declares under 13. | Lock the community and start the existing passport deletion with its 7-day cancel window and a clear notice (COPPA "actual knowledge"). Alternative: lock only and leave the account (weaker legally). |
| O-3 | Launch set and staff. | K-pop Lounge, BTS, Stray Kids, Anime Lounge; you are the owner everywhere and the second person in each Lounge only until a second volunteer is trained. A fandom space never opens without 2 volunteers. |
| O-4 | Realtime spend cap. | Keep it on (500 connections) until 2 weeks above 350 peak; then turn it off with a budget alert. |
| O-5 | Names. | "Space" for a fandom space, "Lounge" for the global rooms ("K-pop Lounge", "Anime Lounge", "Bunnyverse Lounge"), reactions Love, Haha, Shook, Crying, Fire, Cheer. |
| O-6 | Founding member badge and the weekly email digest at launch. | Badge yes (real, earned by joining in a space's first 30 days, no XP). Digest after the first clean week (S8). |

## 16. Sources

External (read for this plan; the dates are those of the pages or decisions):

- Supabase Realtime limits per plan (connections, messages a second, presence, payloads): https://supabase.com/docs/guides/realtime/limits
- Supabase Realtime pricing (included quotas and overage): https://supabase.com/docs/guides/realtime/pricing
- Supabase, how Realtime messages are counted (1 sent + 1 per receiver; REST sends): https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages
- Supabase Postgres Changes, per-subscriber authorisation on one thread, use Broadcast at scale: https://supabase.com/docs/guides/realtime/postgres-changes
- Supabase Realtime Authorization (policies checked at join, cached per connection, `realtime.topic()`): https://supabase.com/docs/guides/realtime/authorization
- DSA Article 19 (micro and small enterprises): https://prighter.com/resources/laws/dsa/articles/article-19
- Micro and small provider exemptions explained by a Digital Services Coordinator (Slovenia, AKOS): https://www.akos-rs.si/en/digital-services/explore/for-service-providers/translate-to-english-izjeme-za-mikro-in-majhne-ponudnike
- European Commission, guidelines on the protection of minors under DSA art. 28 (14 July 2025): https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-protection-minors
- CNIL, Recommendation 4: parental consent under 15 (art. 45 Loi Informatique et Libertés): https://cnil.fr/fr/recommandation-4-rechercher-le-consentement-dun-parent-pour-les-mineurs-de-moins-de-15-ans
- Vie publique, the 7 July 2023 digital majority law: https://www.vie-publique.fr/loi/288274-majorite-numerique-15-ans-reseaux-sociaux-loi-7-juillet-2023
- La Quadrature du Net, Parliament votes the under-15 social network ban (22 July 2026), with the later censure: https://www.laquadrature.net/2026/07/22/le-parlement-vote-linterdiction-des-reseaux-sociaux-aux-jeunes-de-moins-de-15-ans/
- Conseil constitutionnel, decision 2026-911 DC of 14 August 2026 (article 1 censured): https://www.conseil-constitutionnel.fr/actualites/communique/decision-n-2026-911-dc-du-14-aout-2026-communique-de-presse
- FTC, Complying with COPPA: FAQs (neutral age screen, month and year, back-button cookie): https://ftc.gov/tips-advice/business-center/guidance/complying-coppa-frequently-asked-questions
- White and Case, UK Online Safety Act Protection of Children Codes in force (25 July 2025): https://www.whitecase.com/insight-alert/uk-online-safety-act-protection-children-codes-come-force
- Ofcom, statement on protecting children from harms online: https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/statement-protecting-children-from-harms-online
- Discord, verification levels (account age and membership time before chatting): https://support.discord.com/hc/en-us/articles/216679607
- Discord, slowmode: https://support.discord.com/hc/en-us/articles/360016150952
- Weverse, Child and Youth Protection Policy (a fandom platform's minors policy, banned-word lists across services): https://static.weverse.io/weverse/policies/youth-protection/en.html
- Nielsen Norman Group, participation inequality (90-9-1): https://www.nngroup.com/articles/participation-inequality/
- Google Search Central, Discussion forum structured data (`DiscussionForumPosting`): https://developers.google.com/search/docs/appearance/structured-data/discussion-forum

GIF provider and law (section 17, read on 2026-11-24):

- KLIPY docs index (client-rendered; titles of Integration Requirements, Network Requirements, API Usage and Attribution
  Guidelines, Content filtering, Advertisements, Migrate from Tenor, GIF search, trending, items, report, share trigger,
  format sizes): https://docs.klipy.com/ and https://klipy.com/docs (no date shown). The pages https://docs.klipy.com/attribution,
  https://docs.klipy.com/content-filtering, https://docs.klipy.com/integration-requirements and
  https://docs.klipy.com/advertisements returned no text to our reader: K-G2 closes that gap in writing.
- KLIPY, "Your Complete Guide to the KLIPY Partner Panel" (test keys up to 100 calls an hour, production request with app
  category, MAU and a recording under 25 MB, no API limits in production, content rating, blocked search terms globally or per
  country, the "Advertisements" toggle at key creation, CPM revenue, 50 items a page): https://klipy.com/blog/klipy-partner-panel
  (no date shown on the page).
- KLIPY, "Best GIF APIs for Developers in 2025: GIPHY vs Tenor vs KLIPY" (native ads between content, revenue share, ad
  partners, "GDPR compliant" footer badge): https://klipy.com/blog/best-gif-api (no date shown).
- Zuplo, "Exploring the KLIPY API" (third party, used only for the URL shape with the key in the path, `rating` values,
  `per_page` 8 to 50, "lifetime free"), 8 Mar 2025: https://dev.to/zuplo/exploring-the-klipy-api-29po
- Hacker News, "Tell HN: The Google Tenor GIF API has been shut down" (quotes the Tenor notice: sign-ups stop 13 Jan 2026, API
  deprecated 30 Jun 2026; a KLIPY representative confirms G, PG, PG-13, R ratings): https://news.ycombinator.com/item?id=46603473
- 9to5Google, on the Tenor API sunset (30 Jun 2026; the support page quote "the decision to sunset the Tenor API on June 30, 2026"; integrations stop 1 Jul; sign-ups closed since January): https://9to5google.com/2026/06/30/google-tenor-api-gif-updates/
- AlternativeTo news, "Google discontinues Tenor GIF API for developers" (Jul 2026, search result only):
  https://alternativeto.net/news/2026/7/google-discontinues-tenor-gif-api-for-developers-impacting-discord-x-whatsapp-and-bluesky/
- GIPHY API docs (beta keys 100 calls an hour, `rating` g, pg, pg-13, r, "Powered By GIPHY", search and trending from the
  client side, no caching, no proxying): https://developers.giphy.com/docs/api and best practices
  https://developers.giphy.com/docs/api/best-practices/ (no date shown).
- GIPHY support, production key conditions (Terms section 5A attribution, screenshots or video, custom pricing):
  https://support.giphy.com/hc/en-us/articles/360035158592 ; fee: "There is a fee to upgrade to an unlimited Production Key":
  https://support.giphy.com/hc/en-us/articles/10390181572762 (no date shown).
- LG München I, judgment of 20 Jan 2022, Az. 3 O 17493/20 (dynamic Google Fonts, IP to Google without consent, 100 EUR):
  https://www.gesetze-bayern.de/Content/Document/Y-300-Z-GRURRS-B-2022-N-612
- WCAG 2.2, 2.2.2 Pause, Stop, Hide and 2.3.3 Animation from Interactions (general knowledge, W3C).

Repo (main f570abc): every path cited in sections 1 to 12, chiefly `apps/quiz/src/lib/site/registry.ts`,
`apps/quiz/src/app/(site)/community/page.tsx`, `apps/quiz/src/lib/live/server.ts`, `apps/quiz/src/components/live/client.ts`,
`apps/quiz/src/lib/editorial/accounts.ts`, `apps/quiz/src/lib/admin/guard.ts`, `apps/quiz/src/lib/verse/moderation.ts`,
`apps/quiz/src/lib/verse/banned-match.ts`, `apps/quiz/src/lib/verse/visibility.ts`, `docs/VERSE-MASTER-VISION.md`,
`docs/design/growth-v12/run/COMMUNITY-*.md`, `docs/pending-migrations/v12-community-*.sql`, `docs/pending-migrations/multisite/*`,
`docs/o1/contracts/{cookies,flags-env,TWINS}.md`, `docs/o1/admin/PLAN-ADMIN-2.md`, `docs/W5.4-fan-upload-media-risk-brief.md`,
`docs/discord-integration-spec.md`, `docs/design/ux-dashboard-v1/DECISIONS-LOG.md`, `supabase/migrations/122, 125, 132 to 135,
142 to 144`, the rulebook `kpopquiz-seo` sections 0, 6, 9, 12, 15, 16.
