# ADS-CARDS-1 proofs, redone on today's base (2026-12-09, lane ADSC)

Branch o1/adscards1. Proofs ran at head f955f04 (fa39672 plus one test commit). The commit that adds this file changes no code.
Base: origin/main cee6ce8, o1/adskpop1, CARDS-WEEK1 (3f38b17, PR #264), ADS-READY-1-cards.patch (sha256 d9d93e5a, f6392c4 and fa39672).
Logs and screenshots: /Users/louis/kpq-o1/evidence/ads-cards-1/ (outside git). All heavy commands ran through scripts/o1/build-lock.sh (lane id adsc).

## Results

| Step | Command | Result |
| --- | --- | --- |
| tsc | apps/quiz: NODE_OPTIONS=--max-old-space-size=7000 ./node_modules/.bin/tsc --noEmit -p . | rc 0 |
| Unit suite | apps/quiz: ./node_modules/.bin/vitest run (no env.sh offline) | 769 files passed; 13022 tests passed, 2 skipped, 0 failed; no timeout, no rerun needed |
| check:routes | apps/quiz: npm run check:routes | rc 0 |
| docs secrets | apps/quiz: npm run check:docs-secrets | rc 0 |
| Forbidden characters | added lines of git diff o1/adskpop1..HEAD and the commit messages, bytes e2 80 94, e2 80 93, e2 80 a6 | 0 hits |
| Build hub | LANE-RULES offline build command, NEXT_PUBLIC_SITE_ID=hub, flags on | rc 0 |
| Build kpop | same, NEXT_PUBLIC_SITE_ID=kpop | rc 0 |
| PGlite 127 proofs | vitest run trade-provenance-sql, safeupdate, catalog-sql (plus craft-cost-sql, launch-notice-sql which only name the 127 file) | 5 files, 84 tests, all passed. trade-provenance-sql 43, catalog-sql 18, safeupdate 4, craft-cost-sql 11, launch-notice-sql 8 |
| Ads unit tests | vitest run ads-off-state, ads, ads-exclude, ads-rules (with the three SQL files) | 7 files, 140 tests, all passed |
| Playwright KpopCards ads | playwright.ads.config.ts, ads-shards.kc.ts, fixture dev server on 127.0.0.1:3171, both ad flags on, fake publisher id and fake NEXT_PUBLIC_CARDS_BANNER_SLOT=1234567890, offline database | 22/22 passed (A01 to A04 and the binder banner at 1280 and 390; banner gap prev=56 next=56 at 390) |

Notes. The full suite ran at about 21:35 Paris, outside the night window of admin-stats-sql.test.ts. The builds print "fetch failed" lines for the offline database
(fail-closed reads); both exit 0. The first Playwright run found no browser (this Playwright wants chromium_headless_shell-1243); it was rerun with ADS_CHROMIUM pointing at the
cached chromium_headless_shell-1255, as the config comment allows (log cards-playwright-run0-nochromium.log). The dev server was stopped by its PID and port 3171 is free;
apps/quiz/.next, test-results and playwright-report were deleted after every build and run.

## 1. OFF state (NET_CARDS_ADS and NEXT_PUBLIC_NET_CARDS_ADS both unset)

Before this lot's check: no test proved it end to end. Existing tests cover the pieces only: apps/quiz/src/lib/cards/ads.test.ts:13-21 (one flag off, no publisher id, other site: enabled false,
scriptAttributes and cmpSrc null) and ads-exclude.test.ts (readAdsContext, enabled case and admin or Team case). Nothing rendered the components with the flags unset.

Added: apps/quiz/src/components/cards/ads-off-state.test.ts (5 tests, commit f955f04). It unsets both flags while the publisher id and the banner slot id are set, then proves:
- cardsAdsOn() and cardsAdsPublicOn() are false (code: src/lib/cards/flags.ts:67 and :72);
- readAdsContext() gives enabled false for a visitor and for a player, scriptAttributes() and cmpSrc() are null, so no ad script and no CMP script are made (code: src/lib/cards/ads-server.ts:22-37, ads.ts:141-155, :157, :166);
- one flag alone is not enough, on either side (ads.ts:150 requires both flags and a publisher id);
- BinderBanner and RewardedAdButton render an empty string for that context, even with a valid slot id (code: src/components/cards-bridge/ads-client.tsx:195 and :132);
- the BinderView and the LobbyView carry no ad markup: no adsbygoogle, no cards-banner, no ad placeholder, no ad tile, no "Watch an ad" (mounts: src/components/cards/binder-view.tsx:439, lobby-view.tsx:320-342).
Result: 5/5 pass. The "adslot" placeholder at binder-view.tsx:439 and the lobby fixture button draw only when c.fixture is true; fixture comes from cardsFixtureOn() (src/lib/cards/ui-flag.ts:11), which is false in a production build.

## 2. SQL 127 (docs/pending-migrations/cards/127-trade-provenance.sql)

- One DO block: `do $c127$` at line 46, `end $c127$;` at line 778; the file has exactly one DO. It has 12 `-- Verify:` lines (31 to 42) with expected values.
- Rollback file: docs/pending-migrations/cards/127-trade-provenance.rollback.sql, one DO block too, refused once a kept shard, a kept copy or a trade exists.
- The L41 and 128 guard is at lines 93-102, right after the read-only prerequisite and state reads (lines 59-91) and before every change:
  - line 94-96: `if v_craft <> '8fb9c2fd200f12cf8f10e409eff80e59'` then `raise exception '127-trade-provenance: L41 is not applied (cards_craft is not the L41 body, md5 %). Apply docs/pending-migrations/multisite/launch/L41-l1-cards-craft-cost.sql first (it needs 125), then this file. Nothing changed.'`
  - line 97-99: cards_admin_stats missing: `128 is not applied (cards_admin_stats is missing). Apply docs/pending-migrations/cards/128-admin-stats.sql first, then this file. Nothing changed.`
  - line 100-102: cards_admin_stats not the 128 body: same message with the live md5.
- Precision on "first": the guard is not the literal first statement. Before it come only `set_config('lock_timeout')`, existence checks of the tables and functions (lines 61-67, each raising its own message) and the second-run and mixed-state checks (lines 81-91), which only read, raise or return. No column, function or row is touched before line 104. Putting the guard first would break the idempotent second run (a second run sees the 127 bodies, not L41's). With both missing, the L41 message comes first.
- PGlite proofs of the guard (trade-provenance-sql.test.ts:405, :419, :431, :441): without L41, without 128, a wrong 128 body, both missing: each raises the exact message and changes nothing (no column, no function, no body); 128 applied after the refusal, the file runs. All pass.

## 3. UNCONFIRMED_FOR_OWNER (apps/quiz/src/lib/cards/ads.ts:31)

Three entries. They are names and addresses taken from memory of Google's documentation; the pages were not reachable when the lot was written. They sit in constants so one line changes each.
None is used while ads are off. Questions for the owner (to check in the AdSense console before NET_CARDS_ADS goes on):

1. ATTR_UNDER_AGE = 'data-tag-for-under-age-of-consent' (ads.ts:25). Attribute written on the ad script tag when the site knows a player is under 18 (ads.ts:160). Today the site knows no age, so it is never written.
   Question: "Dans ta console AdSense, l'attribut qui marque une demande pour un mineur s'appelle-t-il bien data-tag-for-under-age-of-consent ? Sinon, quel est son nom exact ?"
2. ATTR_TEST = 'data-adbreak-test' (ads.ts:26). Attribute written on the script tag when NEXT_PUBLIC_CARDS_ADS_TEST is on (ads.ts:161), to ask for test ads.
   Question: "L'attribut pour afficher des pubs de test s'appelle-t-il bien data-adbreak-test, avec la valeur on ? Sinon, quel est le bon nom et la bonne valeur ?"
3. CMP_BASE = 'https://fundingchoicesmessages.google.com/i/' (ads.ts:28). The address of Google's consent message for the publisher, loaded as a script (cmpSrc, ads.ts:166-169, ads-client.tsx:39) as CMP_BASE plus the publisher id without "ca-" plus "?ers=1".
   Question: "Ton message de consentement Funding Choices est-il bien servi depuis cette adresse, avec le même identifiant d'éditeur, et l'as-tu publié pour bunnyverse.org ?"

## Requests to ORCH

None for files outside the CARDS ownership. One reminder: SQL 127 runs before the merge, after L41 and 128 (the file stops with a clear message otherwise); the owner keeps both ad flags unset until bunnyverse.org is ready.
