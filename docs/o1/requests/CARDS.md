# Requests of lane U (UI) to ORCH and lane C (this file is shared by the Cards lanes: append, do not overwrite)

To ORCH
1. Flags. NET_CARDS is read by lib/cards/ui-flag.ts (the Cards pages) and by lib/cards/flags.ts (lane C). The navigation entry is client code, so it reads the PUBLIC twin `NEXT_PUBLIC_NET_CARDS` (lib/ux-v1/a0/nav.ts): add it to O1_FLAGS and to flags-env.md next to NET_CARDS, and set both together. `CARDS_UI_FIXTURE=1` is a development-only switch (never honoured when NODE_ENV is production); it is not a flag of the table.
2. Route map: hubRouteAllow(features, cards) in lib/site/registry.ts now adds CARDS_PATHS (/cards, /cards/binder, /cards/c/{num}, /cards/report) when NET_CARDS is on. Rows for docs/o1/contracts/routes.md: the four pages, hub only, flag NET_CARDS, noindex, out of the sitemap.
3. twins.json: the new page files under app/sites/[site]/(hub)/cards/ (layout.tsx, page.tsx, binder/page.tsx, c/[num]/page.tsx, report/page.tsx) need their rows; contract.test.ts "naming traps" fails until then.
4. routing.test.ts: I extended "every page file the hub serves is a route of its map" with the Cards family closed by NET_CARDS (asserts 404 with the flag off and the four patterns with it on); nothing weakened.
5. The Fandom/Archivo and Martian Mono fonts of the prototype are not in public/fonts. The sheets use DM Sans and Spline Sans Mono (both in public/fonts) with Archivo and Arial Narrow as the card face fallback. Adding the Archivo variable font (OFL) to public/fonts would give the approved card lettering back; public/ is outside my paths.

To lane C
- CatalogCard.image: please add (when the owner's script records them) `url2x` (the 640 px file), `fileFocalX`/`fileFocalY` (the focal point the file was cut at) and `sourceUrl` (bucket images/group-photos/<slug>.jpg). lib/cards/ui-catalog.ts maps them when present: the cropped WebP with srcset while the file focal equals the current focal, else the source photo with object-position.
- The odds: ui-odds.ts computes them from the rarities of the catalog with rules.ts ODDS. If you add a server function for it, call it from ui-catalog and delete ui-odds.
- SOURCE_NAMES is a copy in lib/cards/ui-credit.ts of the private map in rules.ts: export it and I drop the copy.
- KIND_RARITIES in rules.ts still says group = C U R SR (amendment 1: C U R UR); the UI uses its own ladderRarities in ui-model.ts.
- Admin: the Cartes tab calls POST /api/admin/cards/photos with action list (status auto|approved|pending) and focal. It needs `file_url` to be the source photo (https address or a path of the `images` bucket).

# Requests of lane C after adversarial review 1 (2026-11-12, docs/o1/reviews/CARDS-REVIEW-1.md)

To ORCH
1. Finding 1, owner decision line for CARDS-DECISIONS.md: "Which plays earn a bonus pack | Kpopdle wins only, until a kpopquiz.org quiz completion is checked on the server. A quiz completion is recorded by POST /api/quiz/[id]/play from a score the browser reports (the route checks only 0 <= score <= max; the questions and their answers are sent to the browser by GET /api/quiz/[id]/questions), and public.plays accepts an anonymous insert, so it cannot earn a pack. A Kpopdle win is decided in the database by dle_guess (019-dle-core.sql; dle_plays has no browser grant). The server route POST /api/cards-bridge/bonus calls cards_bonus_record, which keeps one row per won Kpopdle play of the Paris day in cards_bonus_earned (unique per play); the allowance counts those rows | C, B". It replaces the default of decision 23. The quiz-end "+1 pack" line of kpopquiz.org is removed (results.tsx is back to origin/main); the ranked runs (/api/ranked/run/*) are server-scored but are another game behind their own flag, not a quiz completion.
2. Finding 1, docs/o1/contracts/routes.md, the Cards API line: add `POST /api/cards-bridge/bonus` (kpop and hub builds, 404 while NET_CARDS or NET_CARDS_BRIDGES is off, same-origin only, body `{ source: 'kpopdle' }`, answers `{ signedIn, earned, bonusLeft }`, no-store).
3. Finding 1, schema: 001-schema.sql now creates a ninth table, `cards_bonus_earned` (user_id, paris_day, source 'quiz' or 'kpopdle', play_ref, earned_at; unique (source, play_ref); index (user_id, paris_day)); 002-functions.sql adds `cards_bonus_record(p_user, p_now)` (10 functions). Contract section 2 can list it. No new file.
4. Finding 9, owner decision line: "How young can a rewarded ad ticket be | A ticket opens a pack only from 10 seconds to 1 hour after POST /api/cards/ad/ticket issued it (cards_apply_pack); a refusal for its age does not spend it. Google's rewarded event (adViewed) runs in the browser and cannot be checked by the server: the 10 seconds and the single-use ticket are the server's only checks | C". It completes decision 24.
5. Finding 14, for the owner before NET_CARDS_ADS goes on: three values of lib/cards/ads.ts are NOT confirmed by a Google page and stay isolated there (`UNCONFIRMED_FOR_OWNER`): the child-directed attribute `data-tag-for-child-directed-treatment`, the test-mode attribute `data-adbreak-test`, and the CMP script base `https://fundingchoicesmessages.google.com/i/`. To check against the AdSense console. An unknown country is now treated as child-directed (fail closed), like it already counted as a consent region.
6. Finding 15, the SQL apply order for the owner (and any paste-order list): `001-schema.sql`, `002-functions.sql`, `003-rls.sql`, `101-catalog.sql`; undo in reverse with the `.rollback.sql` of each. `100-bucket-cards.sql` and its rollback are deleted: 003 now creates the bucket `cards` itself (public, WebP only, 2 MB a file) and leaves an existing bucket as it is (it prints its settings). `001-schema.rollback.sql` also refuses while a report is open. The briefs CARDS-D.md and CARDS-D2.md still name the 100 file.
7. Finding 1, account deletion: the new table `cards_bonus_earned` is keyed by `user_id` and cascades on `auth.users` like the other player tables; if the deletion flow lists tables by hand, add it next to `cards_wallets`, `cards_owned`, `cards_packs`, `cards_ad_tickets`.

# Requests of lane UI (c3ui), Bunnyverse Cards lots 3 and 4, 2026-11-13

To ORCH (files outside CARDS' ownership; the owner guard refused them, so the lane kept them as a patch)
1. A new page, `/cards/help` (the Help tab, point A18), needs its twins row or `contract.test.ts` fails ("every screen file under app/sites is the file of a TWINS row"). Row 64 in `docs/o1/contracts/twins.json` (id "64", site hub, route "/cards/help (with the flag)", file `apps/quiz/src/app/sites/[site]/(hub)/cards/help/page.tsx`, twin `apps/quiz/src/app/(site)/[slug]/page.tsx`, renders components/cards/cards-faq.tsx and components/cards/credits-section.tsx, allowed Tn Bf C, owner H1, body local), the same row in `docs/o1/contracts/TWINS.md` after row 63, and ", 64" at the end of the H1 twins list of `docs/o1/contracts/LANES.md` section 2. The ready diff is `/private/tmp/claude-501/-Users-louis-IT/1c194dbf-f1c6-4918-a72e-85a0ed70b346/scratchpad/c3ui/contracts-help-row.patch` (apply with `git apply`); with it `contract.test.ts` passes 96 of 96.
2. `docs/o1/contracts/routes.md`, the Cards API lines: add `POST /api/cards/demo` (hub, 404 while NET_CARDS is off or CARDS_DEMO_SECRET is missing or shorter than 16 characters, 404 for a guest while the private launch is on, same origin only; no sign-in; draws a demo pack on the server and answers `{ token, cards }`; 409 signed_in for a signed-in visitor) and `POST /api/cards/demo/claim` (same guards plus a session and the Team refusal; body `{ token, device }`; adds the five cards through `cards_demo_claim`; answers `{ added, state }`, 409 used or pack, 429 limit, 400 token or bad_request).
3. A new server secret `CARDS_DEMO_SECRET` (at least 16 characters, any random string; never shown). Missing: no demo, the Packs page shows the sign-in call to action only. Add it to the env list of the runbook.
4. SQL apply order for the owner: `106-demo.sql` after `001`, `002`, `003` and the catalog files (it needs cards_owned, cards_catalog, cards_entities); undo with `106-demo.rollback.sql`. If lane ECON's `first_source` column exists on `cards_owned`, its check must allow the word `demo`; if it does not, 106 keeps going and leaves the column as it is.
5. `lib/cards/catalog-sql.test.ts` ("the file set is ...") lists the files of `docs/pending-migrations/cards/`: this lane added `103-catalog-photos.*` (already in the lot branch, the test was failing before this lane) and `106-demo.*`; lanes 104 and 105 add theirs when they merge.

# Requests of lane DLE (lot 3, 2026-11-13)

To ORCH
1. Paths the guard refuses to CARDS. (a) `apps/quiz/scripts/kpopdle-photos/` (the brief's folder): the script, its `common.mjs` and its `.gitignore` are in `apps/quiz/scripts/cards/kpopdle-photos/` instead (CARDS owns `apps/quiz/scripts/cards/**`). To move them: `git mv apps/quiz/scripts/cards/kpopdle-photos apps/quiz/scripts/kpopdle-photos`, then in `common.mjs` drop one `'..'` from the `REPO` line, and in `src/lib/dle/kpopdle-photos-script.test.ts` change the import folder. Left in place, nothing else needs to move. (b) `docs/launch/o1/PRIVATE-LAUNCH.md` ("Ouvrir au public", new line 4, "0 image non libre" with its two Verify queries, expect 0 and 0) and `docs/launch/o1/RUNBOOK.md` (new L3f before L4): `docs/o1/reports/CARDS/DOCS-LAUNCH-LOT3-DLE.patch` holds both edits, `git apply` it. A test of lot 3 holds the SQL of the patch equal to the SQL the button's code uses.
2. Routes (docs/o1/contracts/routes.md): `POST /api/admin/images/non-free` (anime build, requireAdmin, same origin, JSON `{ action: 'preview' | 'delete', confirm, expect }`, no-store); `GET /api/admin/dle-preview` and `GET /api/admin/dle-preview/img?id=&s=tile|full` (hub build only, requireAdmin, 404 unless `PRIVATE_LAUNCH` is exactly `1`, `private, no-store`, never in a sitemap). Hub env: `PRIVATE_LAUNCH=1` and `ADMIN_USER_IDS` on the hub project for the preview.
3. No SQL file was needed (`license_verified` defaults to false, 022's check and trigger keep the rows out of `entity_images_public`, the source views of 023 and 024 filter on it): `src/lib/dle/non-free-pictures.test.ts` proves it on PGlite.

# Requests of CARDS-UPGRADE-1, hour 0 (the contract lane, 2026-12-09, docs/design/cards/upgrade-1/CONTRACT.md section 11)

To ORCH (files outside CARDS' ownership; the owner guard refuses them)
1. `docs/o1/contracts/LANES.md`: the six flags of the lot (flags-env.md section 3, lane CARDS) in section 2 and in the CARDS note of section 3.
   Without it `src/lib/site/contract.test.ts` fails ("section 2: CARDS flags is NET_CARDS_SOCIAL_HIDDEN; the files give" the seven names). With exactly
   this diff the file passes 96 of 96 (checked on the hour-0 tree, then put back):
   ```diff
   -| CARDS | none | none | none | none | none | NET_CARDS_SOCIAL_HIDDEN | none |
   +| CARDS | none | none | none | none | none | NET_CARDS_SOCIAL_HIDDEN, NET_CARDS_V7_OPENING, NET_CARDS_RHYTHM, NET_CARDS_AUTO_SHARDS, NET_CARDS_INVITES, NET_CARDS_COLLECTOR, NET_CARDS_NEW_TYPES | none |
   ```
   and in the CARDS note of section 3, `(the flag NET_CARDS_SOCIAL_HIDDEN, lot CARDS-WEEK1, owner request of 2026-12-08)` becomes
   `(the flag NET_CARDS_SOCIAL_HIDDEN, lot CARDS-WEEK1, and the six flags of lot CARDS-UPGRADE-1, NET_CARDS_V7_OPENING to NET_CARDS_NEW_TYPES, owner request of 2026-12-08)`.
2. `docs/o1/contracts/twins.json` and `TWINS.md`: two rows, the next free ids (75 and 76 on the hour-0 tree), the shape of row 68:
   - site hub, route `/kpopcards/add/[code] (with the flags)`, file `apps/quiz/src/app/sites/[site]/(hub)/kpopcards/add/[code]/page.tsx`,
     twin `apps/quiz/src/app/(site)/[slug]/page.tsx`, mustImport none, renders `components/cards/rhythm-invite-landing.tsx`, allowed `Tn Bf C`,
     body local, notes "The invite link of a player: the inviter and up to 3 cards, Add friend. noindex. A 404 with NET_CARDS or NET_CARDS_INVITES off." (lane C)
   - site hub, route `/kpopcards/wishlist (with the flags)`, file `apps/quiz/src/app/sites/[site]/(hub)/kpopcards/wishlist/page.tsx`,
     twin `apps/quiz/src/app/(site)/[slug]/page.tsx`, mustImport none, renders `components/cards/collector-wishlist-view.tsx`, allowed `Tn Bf C`,
     body local, notes "Looking for: the wished cards and the shards to craft them. noindex. A 404 with NET_CARDS or NET_CARDS_COLLECTOR off." (lane D)
   The owner cell is ORCH's choice (the kpopcards rows say H1).
3. `docs/o1/contracts/routes.md` section 2, the KpopCards lines:
   - pages (noindex, out of the sitemap, 404 while their flag is off): `/kpopcards/open/group` (NET_CARDS_RHYTHM), `/kpopcards/add/{code}`
     (NET_CARDS_INVITES), `/kpopcards/wishlist` (NET_CARDS_COLLECTOR); `/kpopcards/open/{theme}` also takes `?packs=2` to `4` (NET_CARDS_RHYTHM);
   - API, under the same guards, each a 404 while its flag is off: `POST /api/cards/zone`, `GET` and `POST /api/cards/group`,
     `POST /api/cards/group/claim`, `GET /api/cards/welcome`, `POST /api/cards/welcome/claim`, `POST /api/cards/wait/start`,
     `POST /api/cards/wait/answer` (NET_CARDS_RHYTHM); `GET` and `POST /api/cards/invite`, `POST /api/cards/invite/accept` (NET_CARDS_INVITES);
     `GET` and `POST /api/cards/convert` (NET_CARDS_AUTO_SHARDS with NET_CARDS_V7_OPENING); `GET /api/cards/wishlist`, `POST /api/cards/toploaders`,
     `POST /api/cards/pano-star` (NET_CARDS_COLLECTOR); and `GET /api/cards/share/{n}?f=story|og` (NET_CARDS_INVITES, no session, a PNG of a
     Gold or Full Art card in packs, no nickname, `public, max-age=86400`); `POST /api/cards/open` also takes `source: 'focus'` (the group pack)
     and `packs` 1 to 5 (NET_CARDS_RHYTHM).
4. SQL apply order for the owner (lane A will confirm with the md5 of each file): 131, 132, 133, 134, 135, 136, 137, 138, then 141 (lane E) and
   142 (lane F, if any); undo in reverse with each `.rollback.sql`. A flag goes on only after the SQL is applied (CONTRACT.md section 6.2).
