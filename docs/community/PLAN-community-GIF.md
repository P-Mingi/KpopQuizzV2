## 17. GIFs in chat, replies, comments and posts

Version 1, 2026-11-24. Addendum to PLAN-community.md (version 1, 2026-11-23), written before anything is applied or built.
It folds into the existing files (C01 to C04, the lanes of 12.1, the screen list of 14.2) instead of adding a new lot. Same
writing rule: no em dash, no en dash, no ellipsis character, no emoji, short plain copy. Every external claim has a source in
17.17, read on 2026-11-24. Repo facts are from main `f570abc` (read only).

What exists today: no GIF code at all (`grep -rni "giphy\|tenor\|klipy" apps/quiz/src` returns nothing). The only CSP the
app sends is `frame-ancestors 'self'` (`apps/quiz/next.config.ts`, `frameSelfHeaders()`), and `frame-ancestors *` on
`/embed/*`. The blind test plays audio from `cdnt-preview.dzcdn.net` (`components/blind-test/*`), so a site-wide `media-src`
would break it: the GIF CSP is scoped to community routes (17.10). `robots.ts` disallows `/api/` on every site.

### 17.1 Decisions (D-31 onward, same format as section 0)

| # | Decision | Why, in one line |
|---|---|---|
| D-31 | One GIF provider at a time behind one adapter, `lib/community/gifs/` (`provider.ts` interface, `providers/klipy.ts`, `providers/fixture.ts`). The server env var `NET_COMMUNITY_GIF_PROVIDER` picks it: `klipy` (production) or `fixture` (dev, CI, e2e; serves files from `e2e/fixtures/gifs/`). Any other value or unset = the feature acts as off. | Tenor's API closed to outside developers (sign-ups stopped 13 Jan 2026, API shut 30 Jun 2026). KLIPY is free, has a server-side key, a strictest rating, its own term blocklist and ads that are opt-in. GIPHY is not built: its own best practices require every API call and media load to come from the browser, forbid proxying and caching, and its production key costs a fee. That breaks D-15 (every write path through our filter) and 17.1 D-33 (no viewer IP to a third party). |
| D-32 | Search, trending and every media byte go through our server. The browser never calls the provider and never loads a provider URL. The key `KLIPY_API_KEY` exists only as a server env var. | The key cannot leak, our filter (9.2) runs on every query and result, and one place logs and limits. |
| D-33 | Media is proxied through our own origin (`/api/community/gifs/m/...`): the route fetches from the provider's CDN server side, forwards no header of the viewer, and streams the bytes. The viewer's IP never reaches the provider. Condition: KLIPY confirms in writing that server-side calls, media proxying and the caching of 17.4 are allowed (owner click K-G2). Until that answer is filed, `NET_COMMUNITY_GIFS` stays off. If KLIPY refuses proxying, GIFs do not ship: we never load provider media directly (the sites have no consent banner for third-party media). | LG Munich I, 20 Jan 2022 (3 O 17493/20): passing a visitor's IP to Google by loading Google Fonts without consent breached the GDPR, 100 EUR damages. A GIF CDN is the same pattern, on a site used by minors. |
| D-34 | Content safety stacks four layers: (1) the provider's strictest rating, `g`, on every call and as the platform rating in the KLIPY panel; (2) our filter engine (9.2) on the normalised query; (3) the same engine on each result's title and tags, dropping hits; (4) our blocklist `cm_gif_blocks` (blocked GIF ids and blocked search words). Ads stay off: the "Advertisements" toggle is left off when the key is created. | The community is 15+ with minors in it (D-11). Provider ratings miss things; our R2, R3 and R4 proximity rules catch "{member} dating" style searches that a G rating does not. Ads in results would put third-party ad networks in front of minors. |
| D-35 | Where GIFs are allowed: chat messages and chat replies (1 GIF, with or without text), comments and comment replies (1 GIF, with or without text), posts (at most 3 GIF blocks, top level only). Nowhere else: not in the mod rooms (kind `mod`), not in the public notice form, not in profile cards, space welcome lines, rules, events, appeals or reports. A GIF-only message counts for slow mode and rate limits exactly like any message. | One GIF per item keeps chat readable on a 390 px phone; 3 per post stops GIF-wall posts; mod rooms and legal forms stay plain text. |
| D-36 | Tiers: Member, Trusted and staff can post GIFs. New members cannot (the same 72 hours and 5 visible messages or comments of 6.1, the rule links follow in 6.3). Probation moderators can post GIFs as members do. | GIF floods are a raid tool; the new-member window already blocks links for the same reason. |
| D-37 | A GIF renders as a muted, looping, inline video (mp4, webm when the provider has it) over a still poster, in a box with the GIF's aspect ratio reserved before load (no layout shift). It plays by itself only when all hold: the Settings switch "Play GIFs automatically" is on (default on), the device does not ask for reduced motion, data saver is off, and the tile is at least half visible; at most 3 GIFs play at once in a list. Otherwise it shows the still and a play button. Emails and notifications never carry a GIF: text only, "sent a GIF". | WCAG 2.2.2 (pause, stop, hide) and 2.3.3, `prefers-reduced-motion`, data cost on phones, and CLS 0.05 (11.16). |
| D-38 | Staff (moderator and above, not probation) can "Block this GIF everywhere": the GIF id goes into `cm_gif_blocks`, every message, comment and post block that carries it becomes the tombstone "GIF removed" on the three sites, nobody can send it again, the provider is told through its report endpoint, and each affected author gets one statement of reasons (art. 17). | One bad GIF can be pasted in 10 rooms; removing it one by one is slow and leaves copies. The DSA asks a statement of reasons for every removal of a fan's content, automated or not. |
| D-39 | Flag `NET_COMMUNITY_GIFS` (server, per Vercel project). No public twin: the GIF button lives inside client islands that already read `/api/community/me`, which says `gifs.on` and `gifs.can`; the picker is a lazy chunk loaded only on the first tap. | No `NEXT_PUBLIC_` flag means flags off keeps today's bytes and the decision stays server side. |

### 17.2 Provider facts (what the decision stands on)

| Topic | KLIPY (chosen) | GIPHY (not built) | Tenor |
|---|---|---|---|
| Access | Free API. A test key is created in the KLIPY Partner Panel; test keys allow up to 100 calls an hour. Production access is requested from the key's menu (app category, estimated monthly active users, a screen recording under 25 MB); production keys have no API limits. | Beta key free, 100 calls an hour; production key by application, "There is a fee to upgrade to an unlimited Production Key", price discussed by email. | API shut on 30 Jun 2026, new sign-ups closed since 13 Jan 2026. |
| Key | In the URL path of server calls (`https://api.klipy.com/api/v1/{key}/gifs/...`), so it must stay server side. | Public key used from the client by design. | n/a |
| Calls | Search, trending, categories, items by id, report, share trigger, recents per customer (not used). Up to 50 items a page. | Search and trending "must" be made from the client side. | n/a |
| Rating | Content rating for the audience set in the panel; ratings G, PG, PG-13, R (the `rating` parameter, values g, pg, pg-13, r). Blocked search terms in the panel, global or per country. | `rating`: g, pg, pg-13, r. | n/a |
| Ads | Native ads placed between results, only when the "Advertisements" toggle is on at key creation; CPM revenue. We leave it off. | No ads in the API; SDK pricing on request. | n/a |
| Caching, proxying | Not stated on a page we could read (the docs pages render client side and returned no text). Asked in writing (K-G2) before launch. | "Do not cache API responses or media URLs or cache or store copies of GIPHY's media assets." "Do not proxy requests to GIPHY, either API calls or media URL loads." | n/a |
| Attribution | The docs have an "API Usage & Attribution Guidelines" page (https://docs.klipy.com/attribution) that did not render for us. The worker reads it at build time and the picker footer carries the mark it asks for, from KLIPY's brand kit. | "Powered By GIPHY" marks shown conspicuously (Terms section 5A). | n/a |
| Data | Our server sends: the query, `rating=g`, the page, a locale, a constant `customer_id` per site (`bunnyverse-kpop`, `bunnyverse-anime`, `bunnyverse-hub`). Never a user id, email, IP, cookie or user agent of the viewer. KLIPY's footer shows a "GDPR compliant" badge; its data processing terms are asked in K-G2. | Requests from the browser carry the viewer's IP and a `random_id`; pingbacks on every action are recommended. | n/a |

Consequence written into the build: if K-G2 says per-user `customer_id` is required, the adapter sends a daily-rotating
id (first 16 hex characters of HMAC-SHA256 of `user_id:UTC date` with `NET_IP_HASH_SALT`); if it says results may not be
cached, `GIF_RESULT_TTL_S` in `lib/community/gifs/config.ts` is set to 0 (one constant, no other change).

### 17.3 Where GIFs are allowed and the limits

| Surface | GIFs | Text with it | Who | Limit and counting |
|---|---|---|---|---|
| Chat message (#general, event rooms, spoiler rooms) | 1 | optional (1,000 characters as today) | Member, Trusted, staff | counts as 1 message for slow mode and for the 6.3 message limits; plus a GIF cap: Member 1 GIF message per 30 s and 20 per hour, Trusted 1 per 15 s and 40 per hour, staff soft cap 1 per 10 s (exempt from slow mode as today) |
| Chat reply | 1 | optional | same | same as a message; the quote of a GIF parent shows the "GIF" chip and the alt text |
| Comment and comment reply | 1 | optional (2,000 characters) | same | counts as 1 comment for the 6.3 comment limits |
| Post (any flair) | up to 3 GIF blocks, top level only (not inside a list, quote or spoiler block) | the post body | same; a New member's post cannot hold a GIF | GIF blocks count 0 words: the Blog minimum of 150 words and the 300 words of 10 are text only |
| Mod room (kind `mod`) | 0 | | | the GIF button is not drawn; the RPC refuses `cm:gif_not_here` |
| Public notice form, report sheet, appeal form, profile card, welcome line, space rules, event text, Settings | 0 | | | no GIF input exists |

- Duplicate rule (6.3): the same GIF id sent by the same fan within 60 s anywhere is refused like duplicate text.
- Edits: within the 15-minute window an author can remove the GIF of a message or comment, never swap it or add one (no
  bait and switch). A post's GIF blocks can change at any edit; `cm_post_edits` keeps the old body.
- Spoiler: in chat and comments the attached GIF has a "Mark as spoiler" switch; a spoiler GIF renders covered ("Spoiler GIF.
  Tap to show.") and never autoplays before the tap. Posts use the post's spoiler line (D-19).
- Exports: the community data download (8.11), report snapshots, legal-hold evidence and the mod context view carry a GIF as
  data only: `{ "gif": { "provider": "klipy", "id": "...", "alt": "..." } }` in JSON, "GIF: {alt}" in any text or email.
  Never a media URL, never the file.

New-member wording (6.3, 7.4 and S08 style), shown on the GIF button tap and in the picker: "You are new here: GIFs unlock
after your first days." The button stays visible (so the fan learns the feature exists) with a lock glyph.

### 17.4 Search and trending, through our server only

Routes (added to 11.13; `dynamic = 'force-dynamic'`; flag off = 404):

| Route | Method | Who | Body | Answer |
|---|---|---|---|---|
| `/api/community/gifs/search` | POST | member of `space`, tier not new | `{ space: number, q: string (1 to 50 chars after trim), cursor?: string }` | `{ items: GifItem[], next: string or null }` |
| `/api/community/gifs/trending` | POST | same | `{ space: number, cursor?: string }` | same |
| `/api/community/gifs/m/[provider]/[id]/[rendition]` | GET | anyone (public posts show GIFs to guests) | | the media bytes, or 404 (flag off, unknown), 410 (blocked or gone) |

POST (not GET) for search keeps the query out of URLs, access logs and the browser history, and gives the standard Origin
check of every community POST. `GifItem` = `{ p: 'klipy', id, w, h, alt, thumb, thumbLoop }`, where `thumb` and `thumbLoop`
are our own media paths. The category chips are fixed search words of ours (no category endpoint): "Happy", "Love", "Hype",
"Wow", "Sad", "Thank you", "Dance", "LOL".

Route steps, in order:

1. Flag and provider check (404); Origin equals the site origin (403 `bad_origin`); body shape (zod, strict).
2. Verified user (`auth.getUser()`); `cm_gif_gate(p_actor, p_space)` returns `ok`, `new_member`, `not_member`, `muted`,
   `banned`, `not_onboarded`, or `mod_room`; anything but `ok` = 403 `gif_locked` with `reason`.
3. Rate bucket: `cm_rate_take(p_actor, 'gif_search', 60, 30)` and `(p_actor, 'gif_search_day', 86400, 300)`; trending
   `(p_actor, 'gif_trending', 60, 20)`. Refused = 429 `rate_limited` with `retry_after` (seconds). The Vercel Firewall rule
   K-11 already covers `/api/community/*` per IP.
4. Query filter (search only): `filterGifQuery(q, space)` in `lib/community/filters/engine.ts`: the 9.2 normaliser, then the
   categories abuse, sexual_idol, private_life (near a name of the space), sasaeng, contact and spam, plus the blocked words
   of `cm_gif_blocks` (kind `term`). Block or hold = 422 `term_blocked`, one `cm_filter_hits` row (`channel_kind = 'gif_search'`,
   no text). `self_harm` = 422 `term_blocked` with `care: true` (the picker shows the care line, 17.13; no staff flag:
   a search is not content).
5. Cache read: `unstable_cache` (as the repo does in 130 files), key
   `gif:{provider}:{kind}:{locale}:g:{normalised q}:{cursor}`, TTL `GIF_RESULT_TTL_S` = 600 for search and 900 for trending,
   tag `gif-results`. The cache holds the provider answer after step 7 (filtered, normalised).
6. Provider call on a miss: `adapter.search({ q, cursor, locale: 'en', rating: 'g', perPage: 24 })` or `trending(...)`,
   5 s timeout, one retry on 5xx, `customer_id` constant per site (17.2). Errors = 502 `provider_error`.
7. Result filter: drop any item whose title or tags hit `filterGifMeta()` (same categories as step 4 plus self_harm), whose
   rating is above g when the provider returns one, or whose largest needed rendition is missing or over 2 MB. If fewer than 8
   items remain and the provider has a next page, fetch it once.
8. Blocklist after the cache: drop ids in `cm_gif_blocks` (kind `gif`) so a new block applies at once (the blocklist is read
   through `cm_gif_blocklist()` and kept 60 s in the function instance).
9. Upsert the kept items into `cm_gif_media` (`cm_gif_media_upsert`, one call, up to 50 rows): this is what makes them
   resolvable and servable; send and media routes accept only ids found there.
10. Answer. Locale: `en` for the three sites (D-30 English-first); the adapter maps it to the provider's format and omits the
    parameter if the provider refuses it.

Server validation of a GIF in any write (message, comment, post): the client sends only `{ p, id, alt?, spoiler? }`. The zod
schema is strict: any other key (a URL, width, height) = 400 `bad_shape`. Then: `p` equals the configured provider; `id`
matches `^[A-Za-z0-9_-]{1,64}$`; the row exists in `cm_gif_media`, `blocked = false`, `gone_at is null`, resolved within 24
hours (else the adapter re-reads the item by id and refreshes the row; not found = `cm:gif_invalid`); `filterGifMeta()` on
title and tags passes; the alt text (100 characters, plain, no mention, no link) passes the normal text filter (block =
`blocked_term`). Width and height are copied from the row, never from the client. The database constraint refuses any key
outside the list (17.5), so a URL cannot be stored even by a bug.

### 17.5 Data model (folded into C01 to C04; nothing is applied yet)

| File | Change |
|---|---|
| `C01-core.sql` | `cm_profiles.gif_autoplay bool not null default true` (the Settings switch, synced across devices through the passport). |
| `C02-chat.sql` | `cm_messages.gif jsonb` (null = no GIF). Constraint `cm_messages_gif_shape`: null, or an object whose keys are a subset of `p, id, w, h, alt, spoiler` with `p in ('klipy','fixture')`, `id ~ '^[A-Za-z0-9_-]{1,64}$'`, `w` and `h` integers 16 to 4000, `alt` 0 to 100 characters, `spoiler` boolean; or the tombstone `{"removed": true, "p": ..., "id": ...}` (no other key). Constraint `cm_messages_gif_kind`: `gif is null or kind = 'text'`. Constraint `cm_messages_has_content`: `status in ('deleted','hidden') or kind <> 'text' or body is not null or gif is not null`. New table `cm_gif_media` (below). `cm_send` gains `p_gif jsonb`; `cm_gif_gate`, `cm_gif_media_upsert`. Index `(author_id, created_at desc) where gif is not null` for the GIF cap. |
| `C03-posts.sql` | `cm_comments.gif jsonb` with the same two shape constraints (`cm_comments_gif_shape`, `cm_comments_has_content`). `cm_comment` gains `p_gif jsonb`. `cm_post_create` and `cm_post_edit` re-check the body: `jsonb_array_length(jsonb_path_query_array(p_body, '$.content[*] ? (@.type == "gif")')) <= 3` (else `cm:gif_limit`) and every gif node's attrs pass the same shape test. |
| `C04-safety.sql` | New tables `cm_gif_blocks`, `cm_rate_buckets`. `cm_mod_actions.action` list gains `gif_block`, `gif_unblock`; `target_type` gains `gif`. RPCs `cm_gif_block`, `cm_gif_unblock`, `cm_gif_term_upsert`, `cm_gif_blocklist`, `cm_rate_take`. `cm_daily` purge gains the two GIF lines of 17.12. |

The post doc node, in `lib/community/doc-schema.ts` (TipTap restricted schema and server validator): `gif`, a block node,
atom, top level only, attrs `{ p, id, w, h, alt, spoiler: false }` exactly (unknown attrs refused, no `src`), at most 3 per
doc. The editor's node view and `PostBody` read `w` and `h` for the aspect box.

New tables (RLS on, no policy: service role only; reads through the routes):

| Table | Columns | Indexes and constraints |
|---|---|---|
| `cm_gif_media` | `id`, `provider` (klipy, fixture), `gif_id text` (`^[A-Za-z0-9_-]{1,64}$`), `title text` (200), `tags text[]` (20 max), `rating text`, `w smallint`, `h smallint`, `thumb_url`, `thumb_loop_url`, `still_url`, `loop_url`, `webm_url` (https, host in the provider's media host list, checked by the RPC with a regex built from the same list as `providers/klipy.ts`), `resolved_at`, `sent_count int default 0`, `last_sent_at`, `blocked bool default false`, `gone_at` | unique (provider, gif_id); (resolved_at) where sent_count = 0 |
| `cm_gif_blocks` | `id`, `kind` (gif, term), `provider`, `gif_id`, `term text` (normalised, 50), `rule` (R1 to R10, S1 to S3), `reason` (500), `places_removed int`, `action_id` FK cm_mod_actions, `created_by`, `created_at`, `lifted_at`, `lifted_by` | unique (provider, gif_id) where kind = 'gif' and lifted_at is null; unique (term) where kind = 'term' and lifted_at is null; check kind = 'gif' and gif_id is not null or kind = 'term' and term is not null |
| `cm_rate_buckets` | `id`, `user_id` FK profiles cascade, `bucket text` (gif_search, gif_search_day, gif_trending), `window_start timestamptz`, `hits smallint` | unique (user_id, bucket, window_start) |

RPCs (service role only, the 11.4 preamble first):

| RPC | Checks | Effect |
|---|---|---|
| `cm_gif_gate(p_actor, p_space)` | onboarded, member, no mute or ban, `cm_tier <> 'new'` | `ok` or the reason code |
| `cm_gif_media_upsert(p_rows jsonb)` | at most 50 rows, shape and host regex | upsert on (provider, gif_id); a blocked row stays blocked |
| `cm_send(..., p_gif)` | when `p_gif` is set: kind text, channel kind not `mod`, tier not new (`cm:gif_locked`), the GIF cap of 17.3 (`cm:gif_rate` with `retry_after`), the media row exists and is not blocked (`cm:gif_blocked`), same id from the same author within 60 s (`cm:duplicate`) | stores `gif` with `w`, `h` from `cm_gif_media`; `sent_count + 1`, `last_sent_at` |
| `cm_comment(..., p_gif)` | the same checks, comment limits | same |
| `cm_gif_block(p_actor, p_provider, p_gif_id, p_rule, p_reason, p_report)` | role moderator or above, not probation, aal2 (checked by the route); rule and reason present | inserts `cm_gif_blocks`; sets `cm_gif_media.blocked`; replaces `gif` with the tombstone in every `cm_messages` and `cm_comments` row carrying it, and every top-level gif node in `cm_posts.body`; one `cm_mod_actions` row (`gif_block`, target_type gif) plus one `cm_mod` notification per affected author (grouped: one per author); resolves `p_report`; returns `{ places, channels: [ids] }` |
| `cm_gif_unblock(p_actor, p_block)` | owner or global admin | `lifted_at`; the media row unblocked; tombstones stay tombstones (no silent restore) |
| `cm_gif_term_upsert(p_actor, p_term, p_on)` | owner or global admin (space admins and moderators propose, as for filter terms) | add or lift a blocked search word; audit `filter_update` |
| `cm_gif_blocklist()` | | `{ ids: [provider:id], terms: [...] }` |
| `cm_rate_take(p_actor, p_bucket, p_window_s, p_max)` | | upsert the current window; returns 0 or `retry_after` |

Read RPCs `cm_history`, `cm_around` and `cm_post_comments` return `gif` only for visible rows (null on deleted and hidden
rows, like the text). The Realtime payload of a message carries the same redacted `gif`. Clients build media paths from `p`
and `id`: `/api/community/gifs/m/{p}/{id}/{rendition}`.

**Verify lines to add** (11.12 format):

- C01: `select column_default from information_schema.columns where table_name = 'cm_profiles' and column_name = 'gif_autoplay'` expect `true`
- C02: `select data_type from information_schema.columns where table_name = 'cm_messages' and column_name = 'gif'` expect `jsonb`
- C02: `select count(*) from pg_constraint where conname in ('cm_messages_gif_shape','cm_messages_gif_kind','cm_messages_has_content')` expect 3
- C02: `select relrowsecurity from pg_class where relname = 'cm_gif_media'` expect t; `select count(*) from pg_policies where tablename = 'cm_gif_media'` expect 0
- C02: inside a rolled-back block, an insert with `gif = '{"p":"klipy","id":"a1","w":200,"h":200,"url":"https://x"}'` raises `cm_messages_gif_shape`
- C03: `select count(*) from pg_constraint where conname in ('cm_comments_gif_shape','cm_comments_has_content')` expect 2
- C03: inside a rolled-back block, `cm_post_create` with 4 gif nodes raises `cm:gif_limit`
- C04: `select count(*) from pg_class where relname in ('cm_gif_blocks','cm_rate_buckets') and relrowsecurity` expect 2
- C04: `select has_function_privilege('authenticated', 'public.cm_gif_block(uuid,text,text,text,text,bigint)', 'execute')` expect f
- C04: `select pg_get_constraintdef(oid) like '%gif_block%' from pg_constraint where conname = 'cm_mod_actions_action_check'` expect t
- C04: inside a rolled-back block, `cm_gif_block` on a fixture GIF used by 1 message, 1 comment and 1 post returns `places = 3` and leaves 0 rows whose `gif->>'id'` is that id without `removed`

### 17.6 The media route (the privacy core)

`GET /api/community/gifs/m/[provider]/[id]/[rendition]`, rendition one of `thumb`, `thumb-loop`, `still`, `loop`,
`loop-webm`. Node runtime, region dub1.

1. Flag off = 404. `provider` equals the configured one, `id` matches the pattern, else 404.
2. One service-role read of `cm_gif_media` by (provider, gif_id): missing = 404, `blocked` = 410, `gone_at` set = 410.
3. Upstream URL from the row; https only; host in `KLIPY_MEDIA_HOSTS` (a constant in `providers/klipy.ts`, the hosts KLIPY's
   format docs list); `fetch(url, { redirect: 'error', signal: 5 s, headers: { 'user-agent': 'BunnyverseGifProxy/1' } })`.
   No cookie, no `x-forwarded-for`, no `referer`, no header of the viewer is forwarded.
4. Upstream content type must be `video/mp4`, `video/webm`, `image/jpeg`, `image/webp` or `image/png`; size cap 4 MB (stream
   counted, cut above). Upstream 404 or 410 sets `gone_at` and answers 410.
5. Answer headers: `Cache-Control: private, max-age=86400, immutable` (browser cache only, no shared CDN copy, so a block takes
   effect for every new load at once), `Content-Type` from upstream, `X-Content-Type-Options: nosniff`,
   `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: default-src 'none'; sandbox`,
   `X-Robots-Tag: noindex`. Range requests are passed through (Safari needs them for video).

Cost at today's size: a GIF view is one function invocation of about 100 ms and 100 to 600 KB of transfer; 10,000 views a
day is about 300,000 invocations and under 150 GB a month, inside the Vercel Pro allowances (the owner reads usage in K-12).

### 17.7 Rendering

Component `GifTile` (`components/community/cm/gifs/gif-tile.tsx`, shared by chat, comments, posts, notices, the queue and
the console):

| Aspect | Rule |
|---|---|
| Box | `aspect-ratio: w / h` set from the stored `w` and `h` before any byte loads; chat and comments: width = min(stored w, 320 px, available width), height capped at 320 px (width shrinks to keep the ratio); post block: width = min(100% of the text column, 560 px), height capped at 480 px, centred. Radius 12 px (`--ux-r-md`), background the neutral tile token. CLS stays under 0.05. |
| Server HTML | `<figure>` with `<img src=".../still" width height alt="{alt}" loading="lazy" decoding="async">`; no `<video>` in the server HTML. |
| Client | on hydration a `<video muted loop playsinline preload="none" poster=".../still" aria-hidden="true" tabindex="-1">` with `<source type="video/webm">` (when `webm_url` exists) then `<source type="video/mp4">` replaces the img in the same box. |
| Autoplay | `shouldAutoplay({ setting, reducedMotion, saveData, visibleRatio, playing })` in `lib/community/gifs/autoplay.ts`: true only if the setting is on, `matchMedia('(prefers-reduced-motion: reduce)')` is false, `navigator.connection.saveData` is not true and `(prefers-reduced-data: reduce)` does not match, at least 50% visible (IntersectionObserver), and fewer than 3 tiles already play in this list (the most visible win). Pauses when it leaves the screen or the tab hides. |
| Play control | A real `<button>` over the bottom left corner, 44 px target on phone (32 px drawn, padded): aria-label "Play GIF: {alt}" or "Pause GIF: {alt}", `aria-pressed`. Tap on the tile toggles too. A tap-started GIF plays until paused or off screen, also under reduced motion (it is the fan's own action). |
| Badge | A small "GIF" label, bottom right, 11 px, on a scrim that keeps 4.5:1 in both themes. |
| Alt | The provider title cleaned (drops "GIF", "by {account}", hashtags), filtered, cut at 100 characters; empty = "GIF". The sender can edit it in the attachment ("Describe this GIF"). Screen readers hear "GIF: {alt}". |
| Spoiler | Covered by the spoiler surface with "Spoiler GIF. Tap to show."; no video before the tap. |
| Attribution | The picker footer carries the provider mark from KLIPY's brand kit as its attribution page asks. If that page also asks a mark next to each displayed GIF, `GifTile` adds an 11 px "via KLIPY" label under the box (one prop, drawn as a variant on S40). |
| Text with a GIF | text first, the GIF under it, in the same bubble; the reply quote above both. |
| Unavailable | media 404 or 410 or flag off: the box keeps its size and shows "GIF unavailable" with the alt text. |
| Tombstone | `gif.removed`: a 48 px high line "GIF removed" (no box); the text of the message, if any, stays. |

Quote of a GIF reply (`ReplyQuote`): author, then a "GIF" chip, then the alt text, then the first 80 characters of the text
if any. Pin bar: "Pinned: GIF · {alt}".

Excerpts everywhere a message or comment is summarised (bell list preview, digest "replies you missed", mod queue list,
"Turn this into a post" prefill): GIF only = "sent a GIF" after the handle ("@sol_moa sent a GIF"); text and GIF = the text
excerpt then " · GIF". Emails (digest, notices) never embed media: the notice email says "GIF: {alt}". No push exists.

### 17.8 Moderation

| Action | Who | How |
|---|---|---|
| Report a GIF message, comment or post | any fan who can report (6.2) | the existing report sheet and reasons (9.3); the snapshot stores the `gif` object; auto-hide hides the whole item |
| Hide or restore | staff (6.2 row) | the existing action on the whole item: "Removed by a moderator" covers text and GIF |
| Remove only the GIF | the author | Edit, "Remove GIF" (17.3) |
| Block this GIF everywhere | moderator and above, not probation, aal2 | staff message menu, comment menu, post block menu, queue item: confirm sheet with rule and reason; `POST /api/community/mod/gifs/block`; broadcasts `gif_removed { p, id }` to the `cm:c:{channel}` topics returned (at most 50) so open rooms swap the tile; calls `adapter.report(id)` (no user data) |
| Unblock a GIF, block or lift a search word | owner, global admin; space admins and moderators propose (like filter terms) | owner console, Filters, GIFs tab |
| Filter hits | automatic | query blocks and send refusals write `cm_filter_hits` (no text), visible as counts to staff |

6.2 rows to add: "Post a GIF" (OW Y, GA Y, SA Y, MO Y, MP Y, TR Y, ME Y, NM N, SJ N, GU N, MU N, BA N, U15 N, TM N) and, in
the moderation table, "Block a GIF everywhere" (Y, Y, Y, Y, N) and "Unblock a GIF, edit blocked GIF words" (Y, Y, propose,
propose, N).

Statement of reasons for a block, per author (9.5 parts): "We removed a GIF from your message in #general of STAY space."
(several: "We removed a GIF from 3 of your messages and comments."); facts from the reason; "A moderator decided."; the rule;
"Appeal" open 6 months; the content: the alt text and "GIF removed". An appeal reversed by another staff member lifts the
block (`cm_gif_unblock` by the decider's role or escalation to the owner); the tombstones stay.

Mod queue and context view: a reported GIF shows as `GifTile` (still, tap to play, no autoplay). A blocked GIF shows as text
"GIF removed · {alt} · KLIPY {id}". The owner console can see a blocked GIF's still through
`GET /api/admin/community/gifs/[id]/still` (`requireAdmin('api')`, `Cache-Control: no-store`), so wrong blocks can be judged.

Owner console, Filters gains a tab "GIFs" with two lists: "Blocked GIFs" (still, alt, id, blocked by, rule, when, places
removed, Unblock) and "Blocked search words" (word, added by, when, Remove; an input "Block a search word" and Add), plus a
test box "Test a GIF search" that runs `filterGifQuery` and prints the verdict.

### 17.9 Rules text changes

- R7 becomes: "**R7 Only share what is yours to share.** No lyrics, no leaks, no pirated links, no images or files. GIFs only
  from the GIF button. Links only from the allowed list."
- R4 and R2 apply to GIFs as to words; the "How we enforce" paragraph is unchanged.

### 17.10 Privacy and CSP

- Viewer side: the browser talks to our origin only. The e2e test of 17.14 asserts that no request of a community page goes to
  any KLIPY host.
- Provider side: KLIPY sees our server's IP (Vercel dub1), the search words, `rating=g`, a constant per-site `customer_id`,
  and the media requests of our proxy. No personal data of a fan.
- Stored: `cm_gif_media` (provider metadata, no personal data), the `gif` object on the fan's own message, comment or post
  (deleted and tombstoned with it, C07 unchanged in logic), `cm_rate_buckets` (user id, counts, purged after 1 day),
  `cm_filter_hits` as today. Search words are never stored or logged (the route logs `gif_search` and the verdict, not `q`).
- Privacy policy addition (owner approves with K-07): "GIF search. When you search for a GIF, our server sends your search
  words to our GIF provider, KLIPY, without your name, account or IP address. GIFs are loaded through our own servers, so
  KLIPY does not see who is watching."
- CSP, exact additions to `apps/quiz/next.config.ts` headers (after the general rule, so these values win for their paths):
  - community pages, kpop and hub builds `source: '/community/:path*'` and `source: '/community'`; anime build
    `source: '/anime/community/:path*'` and `source: '/anime/community'`: `Content-Security-Policy: frame-ancestors 'self'; media-src 'self'`
    (replaces the general value on these paths, keeps the frame policy, and forbids any video from another origin).
  - the media route `source: '/api/community/gifs/m/:path*'`: `Content-Security-Policy: default-src 'none'; sandbox` (also
    set by the route itself).
  - No `img-src` change: the still `<img>` is same-origin and the rest of the site's images keep today's sources.
  - Not added anywhere: any KLIPY or GIPHY host, `blob:`, `data:` for media.

### 17.11 SEO

- Indexable featured posts (10) render each GIF block as server HTML `<figure><img alt="{alt}" width height></figure>`; the
  video mounts only on the client. Crawlers see the alt text and a fixed box. The still lives under `/api/`, which robots.txt
  disallows, and answers `X-Robots-Tag: noindex`: GIF images are never indexed (they are not ours).
- GIFs add 0 words (the 300-word rule counts text only), never feed `image` or `associatedMedia` in the JSON-LD, never the
  OG image. The `og:image` of a post stays the cover or the generated card.
- A featured post with GIFs keeps CLS under 0.05 and LCP on text or the cover (GIF stills are `loading="lazy"`).
- Chat stays out of the HTML for guests as today; GIFs change nothing there.

### 17.12 Performance and retention

| Measure | Budget |
|---|---|
| GIF picker island (`gif-picker.tsx` and its grid), lazy, loaded on first tap of the GIF button | 14 KB gzip; no third-party SDK |
| `GifTile` inside the chat island | 3 KB gzip; the chat island stays within 80 KB |
| TipTap `GifBlock` extension and its node view, lazy in the editor | 4 KB gzip |
| `/api/community/gifs/search` | p95 150 ms on a cache hit, 700 ms on a miss |
| Media route | TTFB p95 400 ms |
| Grid renditions | the provider's smallest mp4 at least 120 px tall for `thumb-loop` (target under 150 KB), a still for `thumb` (under 30 KB); the grid paints stills first; at most 8 grid tiles play at once; data saver = stills only |
| Message and post renditions | the smallest mp4 at least 320 px wide for `loop` (target under 600 KB, refused above 2 MB), webm when offered, a still under 60 KB |
| Playing at once | 3 per list (chat, comments, post) |

Retention lines for 9.9 and `cm_daily`: `cm_gif_media` rows never sent (`sent_count = 0`) are deleted 7 days after
`resolved_at`; sent rows are kept (metadata only, under 1 KB each) while blocked or referenced; `cm_rate_buckets` rows older
than 1 day are deleted; `cm_gif_blocks` are kept while active and 24 months after lifting.

### 17.13 Copy strings (English; copy keys in `copy/kpop`, `copy/anime`, `copy/hub`)

| Key | Text |
|---|---|
| `gif.button` (aria-label) | "Add a GIF" |
| `gif.button.label` | "GIF" |
| `gif.picker.title` | "GIFs" |
| `gif.search.label` (visually hidden) and placeholder | "Search GIFs" |
| `gif.trending` | "Trending" |
| `gif.chips` | "Happy", "Love", "Hype", "Wow", "Sad", "Thank you", "Dance", "LOL" |
| `gif.loading` (live region) | "Loading GIFs" |
| `gif.count` (live region) | "{n} GIFs" |
| `gif.empty` | "No GIFs for that. Try another word." |
| `gif.term_blocked` | "That search is not allowed here. Try another word." |
| `gif.care` | "You matter. If you are thinking about hurting yourself, talk to someone now. Find a helpline near you." |
| `gif.error` | "GIFs did not load. Try again." |
| `gif.retry` | "Try again" |
| `gif.rate_limited` | "Too many searches. Try again in {s} seconds." |
| `gif.locked_new` | "You are new here: GIFs unlock after your first days." |
| `gif.offline` | "You are offline. GIFs need a connection." |
| `gif.one_per_message` | "One GIF per message." |
| `gif.attached.remove` (aria-label) | "Remove GIF" |
| `gif.alt.label` | "Describe this GIF" |
| `gif.alt.help` | "Helps fans who use a screen reader." |
| `gif.spoiler.toggle` | "Mark as spoiler" |
| `gif.spoiler.cover` | "Spoiler GIF. Tap to show." |
| `gif.play` / `gif.pause` (aria-label) | "Play GIF: {alt}" / "Pause GIF: {alt}" |
| `gif.badge` | "GIF" |
| `gif.removed` | "GIF removed" |
| `gif.unavailable` | "GIF unavailable" |
| `gif.rate` | "One GIF every 30 seconds. Try again in {m}:{ss}." |
| `gif.post.count` | "{n} of 3 GIFs" |
| `gif.post.limit` | "3 GIFs max in a post." |
| `gif.block.menu` | "Block this GIF everywhere" |
| `gif.block.title` | "Block this GIF everywhere?" |
| `gif.block.body` | "It disappears from every message, comment and post on the three sites, and nobody can send it again." |
| `gif.block.confirm` / `gif.block.cancel` | "Block GIF" / "Cancel" |
| `gif.block.done` (toast) | "GIF blocked. Removed from {n} places." |
| `gif.notice.one` | "We removed a GIF from your message in {room} of {space}." |
| `gif.notice.many` | "We removed a GIF from {n} of your messages and comments." |
| `gif.excerpt` | "sent a GIF" |
| `gif.excerpt.with_text` | "{text} · GIF" |
| `gif.quote.chip` | "GIF" |
| `gif.settings.autoplay` | "Play GIFs automatically" |
| `gif.settings.autoplay.help` | "When off, GIFs show a still image until you tap them. They never play by themselves when your device asks for less motion or to save data." |
| `gif.console.tab` | "GIFs" |
| `gif.console.blocked` / `gif.console.terms` | "Blocked GIFs" / "Blocked search words" |
| `gif.console.empty_gifs` / `gif.console.empty_terms` | "No blocked GIFs yet." / "No blocked search words yet." |
| `gif.console.add_term` | "Block a search word" |
| `gif.console.test` | "Test a GIF search" |
| `gif.console.unblock` | "Unblock" |
| `gif.editor.replace` / `gif.editor.remove` | "Replace GIF" / "Remove GIF" |

Error codes (CONTRACT.md, `cm:<code>` to JSON): `gif_off` 404, `gif_locked` 403 (`reason`), `gif_not_here` 403,
`gif_invalid` 422, `gif_blocked` 422, `gif_rate` 429 (`retry_after`), `gif_limit` 422, `term_blocked` 422 (`care?`),
`rate_limited` 429 (`retry_after`), `provider_error` 502, `bad_shape` 400.

### 17.14 Tests

- **Unit:** KLIPY fixture JSON to `GifItem` (normalisation, rendition choice, the 2 MB refusal); alt cleaning; the strict
  payload schema (a `url`, `src`, `w` key from the client is refused); `filterGifQuery` suite of 40 queries (20 pass: "happy",
  "stray kids dance", "hotel del luna", "airport song", "thank you", "felix laugh", "LOL", Hangul "행복"; 20 caught: "{member}
  dating", "{member} hotel", "nsfw", "kill myself" with care, a phone number, "discord.gg", the 175 abuse terms sampled);
  `filterGifMeta` on titles and tags; blocklist applied after cache; `shouldAutoplay` table (every combination of the 5
  inputs); excerpt builder ("sent a GIF", " · GIF"); doc validator (gif node attrs exact, top level only, 4th refused, `src`
  refused); media host allowlist (other host, http, IP literal, redirect all refused); the constant `customer_id`; the 6.2
  rows in `permissions.ts`; copy scan (no em or en dash, no ellipsis character, no emoji) over the GIF keys.
- **Route (vitest, fake store, fake adapter):** flag off 404 on the three routes; Origin refused; signed out 401; new member
  403 `gif_locked`; mod room `gif_not_here`; bucket 429 with `retry_after`; provider timeout 502; a blocked id never in
  results; the fake key string never appears in any response body, header or log line; the media route forwards no cookie,
  `x-forwarded-for` or `referer` to `fetch` (spy); 410 on blocked; send with a client URL 400; unknown id `gif_invalid`; 2
  GIFs in one message 400; comment with GIF ok; post with 4 GIF nodes `gif_limit`; block everywhere tombstones a message, a
  comment and a post block and creates one notice per author.
- **SQL (o1-dev, rolled back):** the Verify lines of 17.5 as tests; `cm_send` with GIF refused for a new member, in a mod room,
  over the cap; grants (authenticated cannot execute any GIF RPC).
- **E2E (Playwright, `e2e/community/gifs.spec.ts`, `NET_COMMUNITY_GIFS=1`, `NET_COMMUNITY_GIF_PROVIDER=fixture`):** open the
  picker from chat (desktop popover, phone sheet), trending shows, search "happy", attach, add text, send; the second context
  sees the GIF under 2 s; reply to it shows the "GIF" chip and alt; comment and comment reply with a GIF; a post with 2 GIF
  blocks; the new member sees "You are new here: GIFs unlock after your first days."; a blocked search word; staff "Block this
  GIF everywhere" and both contexts see "GIF removed"; `page.emulateMedia({ reducedMotion: 'reduce' })`: video paused, Play
  works; Settings switch off: no autoplay after reload; offline state; the network check: every request of the page goes to
  the site origin (no provider host); CLS: the tile box has the same size before and after the video loads.
- **Axe:** the picker in each state (loading, results, empty, blocked, error, rate limited, locked, offline), tiles (paused,
  playing, spoiler, removed, unavailable), the block sheet, the console tab; light and dark; 390 and 1440; keyboard only:
  open the picker, search, move through results, attach, send, play and pause.

### 17.15 Owner clicks, lanes, and the changes to apply

**Owner clicks** (added to 12.3; no agent creates an account, types a password or handles the key; the key is never printed,
pasted in chat, committed or logged; `check:docs-secrets` covers the docs):

| # | Click | When |
|---|---|---|
| K-G1 | Create the KLIPY partner account yourself (the "Create API Key" button of https://docs.klipy.com/ opens the Partner Panel; your email, your password). Create a platform "Bunnyverse" and a test API key with "Advertisements" off. Set the content rating to the strictest level offered. | before S2 ends (the fixture provider covers the build until then) |
| K-G2 | Email KLIPY support from that account and ask for a written yes or no on: (1) calling the API only from our server; (2) proxying media through our domain without forwarding the viewer's IP, with browser caching of 24 h; (3) caching search results 10 to 15 minutes and item metadata 24 hours; (4) the exact attribution for a web chat and a web post; (5) their data processing terms under the GDPR and where data is processed; (6) whether a per-user `customer_id` is required. Paste the answer (no key) into `docs/community/GIF-PROVIDER.md` in the PR. A "no" to (2) means GIFs do not ship. | before S6 |
| K-G3 | Vercel, the three projects: add `KLIPY_API_KEY` as a Sensitive env var (Production with the production key, Preview with the test key), and `NET_COMMUNITY_GIF_PROVIDER=klipy`. Redeploy. | S6 |
| K-G4 | In the KLIPY panel, request production access for the key: app category "community chat", monthly active users "under 1,000", a screen recording under 25 MB of the picker on the preview deployment. | during the S6 beta week |
| K-G5 | Vercel Firewall: one rate-limit rule on `/api/community/gifs/m/*`, 600 requests a minute per IP (added next to K-11). | S6 |
| K-G6 | Approve the privacy paragraph of 17.10 and the R7 text of 17.9 with K-07. | before S6 |
| K-G7 | `NET_COMMUNITY_GIFS=1` on the three projects after a clean beta week with GIFs on o1-dev and the preview; redeploy. | S7 |

**Flag and env rows** (11.11 and `docs/o1/contracts/flags-env.md`): `NET_COMMUNITY_GIFS` (server, flags table: when on, the
GIF button, picker, the three GIF routes and GIF writes act; when off, every GIF route answers 404, writes with a GIF answer
404 `gif_off`, existing GIFs render "GIF unavailable" with the alt, `me.gifs.on` is false; default off; needs
`NET_COMMUNITY`); `NET_COMMUNITY_GIF_PROVIDER` (site of a build table style row: `klipy`, `fixture`; unset = off);
`KLIPY_API_KEY` in the secret names table (the three Vercel projects, server, same value: yes, use: KLIPY API calls from
`lib/community/gifs/providers/klipy.ts` only). Unit tests use an obviously fake literal built in the test.

**Lanes** (12.1):

| Lane | Builds |
|---|---|
| A. Data and contract | C01, C02, C03, C04 changes of 17.5 with Verify lines and rollbacks; CONTRACT.md: the `gif` shape, the GIF RPCs and error codes, the `gif_removed` Realtime event; types; the fake store (GIF columns, blocks, buckets, the tombstone pass); the flag and env rows |
| B. Chat | `lib/community/gifs/**` (adapter, providers, config, autoplay), `components/community/cm/gifs/**` (GifButton, GifPicker, GifGrid, GifAttachment, GifTile, GifAttribution), `app/api/community/gifs/**` (search, trending, media), the chat composer and message row integration, ReplyQuote and pin bar text, the Realtime `gif_removed` handling, `e2e/community/gifs.spec.ts` chat parts, the fixture files |
| C. Spaces, posts, IA, SEO | the comment composer and comment row integration (imports B's components), the `gif` node in `doc-schema.ts`, the editor `GifBlock` and toolbar button, `PostBody` rendering, the SEO rendering of 17.11, the Settings switch (C owns the Settings section), the excerpt builder in the notification renderers, the CSP header rows in `next.config.ts` (C owns the route map and headers of community pages) |
| D. Safety and admin | `filterGifQuery`, `filterGifMeta` and their suite, the 6.2 rows, the staff menu item and confirm sheet, `/api/community/mod/gifs/block`, the statement of reasons for `gif_block`, queue and context rendering, the console GIFs tab and `/api/admin/community/gifs/*`, the purge lines in `cm_daily`, the privacy and R7 texts as PR text |

**Changes the worker applies to PLAN-community.md** (in this order, one commit with the plan update):

1. Section 0: add D-31 to D-39 from 17.1.
2. 2.2: add a row "EU GDPR, third-party media" (LG Munich I, 3 O 17493/20, 20 Jan 2022) with the consequence "GIF media through our own origin, never from the provider".
3. 6.2: the three rows of 17.8. 6.3: a row "GIFs" (New member: none; Member: 1 per 30 s, 20 per hour; Trusted: 1 per 15 s, 40 per hour; Staff: soft cap 1 per 10 s).
4. 7.4: a line "GIFs unlock with the end of the new-member window (6.3)."
5. 8.1: the chat format line gains "one GIF from the GIF button"; "No images" becomes "No images except one GIF from the picker"; Replies: the GIF quote. 8.2: body nodes gain "GIF block (max 3, top level)". 8.3: "one GIF per comment". 8.9: the excerpt rule of 17.7. 8.11: "Play GIFs automatically".
6. 8.12: D-12 stays (no uploads); a note "GIFs are provider media through our proxy, not uploads (D-33)".
7. 9.1: R7 text of 17.9. 9.2: a row "GIF search and GIF metadata" (categories of 17.4, block, `cm_filter_hits`). 9.3: "the snapshot keeps the GIF object". 9.5: the `gif_block` notice wording. 9.9: the retention lines of 17.12.
8. 10: the GIF rendering bullets of 17.11.
9. 11.2: the columns and tables of 17.5. 11.3: `cm_gif_media`, `cm_gif_blocks`, `cm_rate_buckets` in the "none, none, RPC only" row. 11.4: the RPCs of 17.5 and the two new actions. 11.5: the `gif_removed` event. 11.8: the GIF cap and `cm_rate_buckets`. 11.9: "GIF blocks write `cm_mod_actions` and per-author notices".
10. 11.11: `NET_COMMUNITY_GIFS`. 11.12: the Verify lines of 17.5. 11.13: the routes of 17.4, `/api/community/mod/gifs/block`, `/api/admin/community/gifs`. 11.14: the components and modules of the lanes table. 11.15: the tests of 17.14. 11.16: the budgets of 17.12. 11.17: append "the GIF key is server-only and never in a response; the media route forwards no viewer header and accepts only rows the server resolved; no client-supplied media URL is stored (constraint); `media-src 'self'` on community pages".
11. 12.1: the lane rows of 17.15. 12.3: K-G1 to K-G7.
12. 14.1: "GIF tiles are drawn placeholders (soft colour, 'GIF' label, play glyph), never a real GIF, never a provider logo". 14.2: S39 and S40 below; S06, S08, S09, S11, S32 and S36 gain a line "GIF variant: see S39 and S40".
13. 16: the sources of 17.17.

### 17.16 Screen entries (14.2 style)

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

### 17.17 Sources (read on 2026-11-24)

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
